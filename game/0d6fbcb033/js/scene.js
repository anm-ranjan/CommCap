// The town and its state the way another engine draws it, for example Godot. Knows no graphics and never changes the game.
// The town never changes during a game. A state is one moment. The format is described in /archive/CommCap/godot/3D_Godot_Handover.md on Jarvis.
import { track, SIZE, ROAD } from './town.js';
import * as R from './rules.js';
import { coalNeed, output, gridShare } from './electric.js';
import { neglect, shutters, rooms, idling } from './life.js';

export const FORMAT = 1;
const r3 = v => Math.round(v * 1000) / 1000, turn = b => r3(Math.atan2(b.uz * b.side, -b.ux * b.side));
export function townOf(T) {
  return {
    format: FORMAT, seed: T.seed, size: SIZE, roadHalfWidth: ROAD, waterY: 0, heights: Array.from(T.h, r3), river: T.river.map(r3), heart: T.heart, ...(T.pier ? { pier: T.pier } : {}), ...(T.inland ? { inland: true } : {}),
    roads: T.roads.map((r, i) => ({ id: r.id, kind: r.kind, bridge: i === 1 ? T.link : null, land: r.land ?? null, points: r.pts.map(([x, z], j) => [r3(x), r3(r.y[j]), r3(z)]) })),
    lots: T.lots.map(b => ({ id: b.id, kind: b.kind, district: b.district, x: r3(b.x), y: r3(b.y), z: r3(b.z), ry: turn(b), width: b.w, depth: b.d, groundLow: r3(b.lo), land: b.land ?? null, unused: !!b.taken })),
    trees: T.trees.map(([x, y, z, scale, mix, land]) => ({ x: r3(x), y: r3(y), z: r3(z), scale: r3(scale), mix: r3(mix), land: land ?? null, kind: mix < 0.45 ? 'conifer' : 'broadleaf' })),
  };
}
/** One moment. traffic is from traffic.js. Without it Godot moves the trams itself, and there are no cars, ships or rallies. */
export function stateOf(T, S, life, traffic) {
  const clubs = Object.keys(S.centre || {}).map(d => rooms(S, T, d)), bridge = S.projects.find(p => p.plan === 'bridge');
  const site = new Map(S.projects.map(p => [R.siteOf(S, p), p.done / 4]));
  const smoke = l => (l.kind === 'station' ? (output(S) > 0 ? Math.min(1, coalNeed(S) / 60) : 0) : l.kind === 'mill' ? (S.mill.jobs / 82) * (1 - idling(S, 'mill')) : l.kind === 'kiln' ? (S.kiln.jobs / 86) * (1 - idling(S, 'kiln')) : 0);
  const lots = S.lots.map(l => {
    const shop = S.stores?.list.find(x => x.lot === l.id), work = site.get(l.id) ?? (l.rise ? 1 - l.rise / (l.kind === 'works' ? 20 : 10) : null), built = !!l.on && !l.rise;
    return { id: l.id, built, site: work == null ? null : r3(work), level: l.up || 0, firm: S.firms.find(f => f.lot === l.id)?.k ?? null, shutters: shop ? shutters(shop.shut) : 0, neglect: shop ? neglect(shop.theft) : 0, centre: clubs.includes(l.id), smoke: built ? r3(Math.max(0, Math.min(1, smoke(l)))) : 0, goods: shop?.goods ?? {} };
  });
  return { format: FORMAT, seed: T.seed, side: S.side, week: S.week, season: Math.floor((S.week % 48) / 12), highWater: !!S.water, land: Object.fromEntries(Object.keys(T.land).map(d => { const p = S.projects.find(p => p.plan === 'land' && p.d === d); return [d, S.lots.some(l => l.land && l.d === d && l.kind !== 'taken') ? 1 : p ? r3(p.done / 4) : 0]; })), tram: !!S.tram, tramLines: S.tram ? [null, ...Object.keys(S.lines || {}).filter(d => S.lines[d])].map(d => track(T, d).map(p => p.map(r3))) : [], homeLight: S.power ? r3(0.3 + 0.7 * gridShare(S)) : 0.3 /* oil lamps, and what electric power adds */, secondFerry: !!S.ferry2, bridge: { built: S.bridge.open ? 1 : bridge ? r3(bridge.done / 4) : 0, broken: S.bridge.shut > 0 }, lots, ...movingOf(S, life, traffic), ...(traffic ? { rally: traffic.rally(S) } : {}) };
}
// life.js identifies each route and wagon with a string.
function cartId(name) {
  let n = 0;
  for (const ch of String(name)) n = (Math.imul(n, 31) + ch.charCodeAt(0)) >>> 0;
  return n;
}
/** What changes its place in every picture */
export function movingOf(S, life, traffic) {
  const people = [...life.people, ...life.guards].filter(f => !f.hide).map(f => ({ id: f.guard ? 100000 + life.guards.indexOf(f) : f.i /* stays with the figure, also while it is indoors and missing here */, job: f.key ?? null, act: f.mode === 'spot' ? f.at.act : 'walk', kid: !!f.kid, guard: !!f.guard, carry: !!f.carry, x: r3(f.x), y: r3(f.y), z: r3(f.z) }));
  const carts = life.carts.map((c, i) => ({ id: c.id == null ? i : cartId(c.id), good: c.full ? c.good : null, x: r3(c.x), y: r3(c.y), z: r3(c.z), ry: r3(c.ry) }));
  const out = { people, carts, boats: life.boats.filter(b => b.on).map(b => ({ x: r3(b.x), z: r3(b.z), ry: r3(b.ry) })) };
  if (traffic) {
    const at = traffic.trams(S), on = traffic.riders(at), shut = !R.linked(S);
    out.trams = at.flatMap((t, i) => (t.line === 'main' && shut ? [] /* no rails over a broken bridge */ : [{ x: r3(t.x), y: r3(t.y), z: r3(t.z), ry: r3(t.ry), riders: on[i].map(f => ({ id: f.i, job: f.key ?? null, kid: !!f.kid })) }]));
    out.cars = traffic.cars(S).map(c => ({ ...c, x: r3(c.x), y: r3(c.y), z: r3(c.z), ry: r3(c.ry) }));
    out.ships = traffic.ships().map(s => ({ x: r3(s.x), z: r3(s.z), ry: r3(s.ry) }));
    const rf = traffic.rafts ? traffic.rafts(S) : [];
    if (rf.length) out.rafts = rf.map(r => ({ id: r.id, x: r3(r.x), y: r3(r.y), z: r3(r.z), ry: r3(r.ry), load: r.load }));
  }
  return out;
}
