// Writes a town and its state the way another engine draws it, for example Godot. Reads the game, never changes a rule.
// town.json never changes during a game. Each state file is one moment. The format is described in /archive/CommCap/godot/3D_Godot_Handover.md on Jarvis.
// Usage: node tools/snapshot.mjs <folder> [seed ...]     three towns if no seed is given
import { mkdirSync, writeFileSync } from 'node:fs';
import { makeTown, track, SIZE, ROAD, LIMIT, FOOT } from '../js/town.js';
import { SEEDS } from '../js/seeds.js';
import * as R from '../js/rules.js';
import * as Core from '../js/core.js';
import { coalNeed, output, gridShare } from '../js/electric.js';
import { makeLife, neglect, shutters, rooms, idling } from '../js/life.js';

export const FORMAT = 1;
const r3 = v => Math.round(v * 1000) / 1000, turn = b => r3(Math.atan2(b.uz * b.side, -b.ux * b.side));
export function townOf(T) {
  return {
    format: FORMAT, seed: T.seed, size: SIZE, roadHalfWidth: ROAD, waterY: 0, heights: Array.from(T.h, r3), river: T.river.map(r3), heart: T.heart, pier: T.pier,
    roads: T.roads.map((r, i) => ({ id: r.id, kind: r.kind, bridge: i === 1 ? T.link : null, land: r.land ?? null, points: r.pts.map(([x, z], j) => [r3(x), r3(r.y[j]), r3(z)]) })),
    lots: T.lots.map(b => ({ id: b.id, kind: b.kind, district: b.district, x: r3(b.x), y: r3(b.y), z: r3(b.z), ry: turn(b), width: b.w, depth: b.d, groundLow: r3(b.lo), land: b.land ?? null, unused: !!b.taken })),
    trees: T.trees.map(([x, y, z, scale, mix, land]) => ({ x: r3(x), y: r3(y), z: r3(z), scale: r3(scale), mix: r3(mix), land: land ?? null, kind: mix < 0.45 ? 'conifer' : 'broadleaf' })),
  };
}
export function stateOf(T, S, life) {
  const clubs = Object.keys(S.centre || {}).map(d => rooms(S, T, d)), bridge = S.projects.find(p => p.plan === 'bridge');
  const site = new Map(S.projects.map(p => [R.siteOf(S, p), p.done / 4]));
  const smoke = l => (l.kind === 'station' ? (output(S) > 0 ? Math.min(1, coalNeed(S) / 60) : 0) : l.kind === 'mill' ? (S.mill.jobs / 82) * (1 - idling(S, 'mill')) : l.kind === 'kiln' ? (S.kiln.jobs / 86) * (1 - idling(S, 'kiln')) : 0);
  const lots = S.lots.map(l => {
    const shop = S.stores?.list.find(x => x.lot === l.id), work = site.get(l.id) ?? (l.rise ? 1 - l.rise / (l.kind === 'works' ? 20 : 10) : null), built = !!l.on && !l.rise;
    return { id: l.id, built, site: work == null ? null : r3(work), level: l.up || 0, firm: S.firms.find(f => f.lot === l.id)?.k ?? null, shutters: shop ? shutters(shop.shut) : 0, neglect: shop ? neglect(shop.theft) : 0, centre: clubs.includes(l.id), smoke: built ? r3(Math.max(0, Math.min(1, smoke(l)))) : 0, goods: shop?.goods ?? {} };
  });
  const people = [...life.people, ...life.guards].filter(f => !f.hide).map(f => ({ id: f.guard ? 100000 + life.guards.indexOf(f) : f.i /* stays with the figure, also while it is indoors and missing here */, job: f.key ?? null, act: f.mode === 'spot' ? f.at.act : 'walk', kid: !!f.kid, guard: !!f.guard, carry: !!f.carry, x: r3(f.x), y: r3(f.y), z: r3(f.z) }));
  const carts = life.carts.map(c => ({ good: c.full ? c.good : null, x: r3(c.x), y: r3(c.y), z: r3(c.z), ry: r3(c.ry) }));
  return { format: FORMAT, seed: T.seed, side: S.side, week: S.week, season: Math.floor((S.week % 48) / 12), highWater: !!S.water, land: Object.fromEntries(Object.keys(T.land).map(d => { const p = S.projects.find(p => p.plan === 'land' && p.d === d); return [d, S.lots.some(l => l.land && l.d === d && l.kind !== 'taken') ? 1 : p ? r3(p.done / 4) : 0]; })), tram: !!S.tram, tramLines: S.tram ? [null, ...Object.keys(S.lines || {}).filter(d => S.lines[d])].map(d => track(T, d).map(p => p.map(r3))) : [], homeLight: S.power ? r3(0.3 + 0.7 * gridShare(S)) : 0.3 /* oil lamps, and what electric power adds */, secondFerry: !!S.ferry2, bridge: { built: S.bridge.open ? 1 : bridge ? r3(bridge.done / 4) : 0, broken: S.bridge.shut > 0 }, lots, people, carts, boats: life.boats.filter(b => b.on).map(b => ({ x: r3(b.x), z: r3(b.z), ry: r3(b.ry) })) };
}
if (process.argv[1] && import.meta.url.endsWith('tools/snapshot.mjs') && process.argv[1].endsWith('snapshot.mjs')) {
  const [dir, ...seeds] = process.argv.slice(2);
  if (!dir) { console.error('Usage: node tools/snapshot.mjs <folder> [seed ...]'); process.exit(1); }
  await Core.ready;
  for (const seed of seeds.length ? seeds.map(Number) : [SEEDS[0], SEEDS[1], SEEDS[6]]) {
    const T = makeTown(seed), out = `${dir}/town-${seed}`, put = (f, x) => writeFileSync(`${out}/${f}.json`, JSON.stringify(x)); mkdirSync(out, { recursive: true });
    const look = S => { const life = makeLife(T); life.sync(S); for (let i = 0; i < 400; i++) life.tick(0.05, 0); return stateOf(T, S, life); };
    const first = Core.newGame(T, seed, 'calm', 'market'); for (let i = 0; i < 6; i++) Core.step(first); // with households and goods in their places, and carts under way
    put('town', townOf(T)); put('state-start', look(first));
    // Not a real game: every site is built and every variant shows, so that each asset can be seen in its place
    const full = structuredClone(first), firms = ['cannery', 'furniture', 'engines', 'appliances']; let n = 0;
    for (const l of full.lots) { if (l.as) l.kind = l.as, delete l.as; if (l.kind === 'taken') continue; l.on = 1; const most = { works: 3, station: 2, ...R.GROW }[l.kind]; if (most) l.up = l.id % (most + 1); }
    const x = look({ ...full, tram: true, lines: Object.fromEntries(Object.keys(T.land).map(d => [d, 1])), bridge: { ...full.bridge, open: true, shut: 0 } }); x.homeLight = 1; x.example = 'made up: everything built'; // the tram runs from the start, so that carts keep to the edges
    for (const l of x.lots) { const kind = full.lots[l.id].kind; if (kind === 'works') l.firm = firms[n++ % 4]; if (kind === 'shop') { l.shutters = l.id % 3; l.neglect = l.id % 5; } if (['mill', 'kiln', 'station'].includes(kind)) l.smoke = 1; if (kind === 'cottage' && l.id % 17 === 0) /* a few building sites, too */ { l.built = false; l.site = 0.5; } }
    put('state-full', x); console.log(`town ${seed}: ${x.lots.length} lots, ${T.trees.length} trees, ${x.people.length} people, ${x.carts.length} carts`);
  }
}
