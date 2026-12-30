// Trams with their riders, cars, ships, and politics in the street: where they are. Knows no graphics, reads the state, never changes it.
// view.js and godot.js draw the same traffic. Who walks where comes from life.js.
import { SIZE, track } from './town.js';
import { linked } from './rules.js';

const SIDE = { cutter: '#2f5f9a', spender: '#8a4a9a', hard: '#a82a24', reform: '#2f8a5a' }, PROTEST = '#e0a02f';
/** Colours of cars, and of the clothes at a rally */
export const PAINT = ['#c8452f', '#2d6f8a', '#edb33c', '#4d7a4a', '#f3e8d2', '#7b5a8c'];

/** Where each of the twelve stands: at their work or home, each at a different building */
export function makeSpots(town) {
  const used = new Set(), spot = {};
  const W = { themba: ['kiln'], palesa: ['cottage', 'quarry', 6], baraka: ['farm', 'quarry'], ines: ['shop', 'old'], tomas: ['cottage', 'old', 9], nandi: ['clinic', 'old'], rosa: ['school', 'old'], karel: ['cottage', 'old', 24], amara: ['mill'], davi: ['cottage', 'harbour', 15], jonah: ['harbour'], yara: ['cottage', 'harbour', 3] };
  for (const id in W) {
    const [kind, d, n = 0] = W[id], l = town.lots.filter(b => b.kind === kind && (!d || b.district === d) && !used.has(b.id));
    spot[id] = l[n % l.length];
    used.add(spot[id].id);
  }
  return spot;
}

export function makeTraffic(town, life) {
  const link = town.link, [m1, m2] = town.roads;
  /** The main road from the harbour over the bridge, as [x, y, z] */
  const trunk = [...m1.pts.map((p, i) => [p[0], m1.y[i], p[1]]), ...m2.pts.slice(1).map((p, i) => [p[0], m2.y[i + 1], p[1]])];
  const cut0 = m1.pts.length + link.from - 4, cut1 = m1.pts.length + link.to + 3;
  const drives = Array.from({ length: 16 }, (_, i) => ({ s: ((i * 1.7 + 0.5) * trunk.length) / 28, v: (2.6 + (i % 4) * 0.3) * (i % 2 ? 1 : -1) }));
  const rides = [{ s: 4, v: 3 }, { s: trunk.length * 0.6, v: -3 }];
  const LINES = Object.keys(town.land || {}), shuttles = Object.fromEntries(LINES.map((d, i) => [d, { pts: track(town, d), s: 5, v: 3, i }])); // one tram goes to and fro on each line to new land
  const fleet = Array.from({ length: 3 }, () => ({ t: -1 }));
  const P = town.pier, end = SIZE, sea = [[P.x + 34 > end - 6 ? P.x - 30 : P.x + 34, end - 3], [P.x + 14, end - 5], [P.x + 2.6, P.z1 - 3]];
  const route = t => { const [a, b, c] = sea, u = 1 - t; return [0, 1].map(q => u * u * a[q] + 2 * u * t * b[q] + t * t * c[q]); };
  const along = (pts, s) => { s = Math.max(0, Math.min(pts.length - 1.001, s)); const j = Math.floor(s), f = s - j, a = pts[j], b = pts[j + 1]; return [0, 1, 2].map(q => a[q] + (b[q] - a[q]) * f); };
  /** A tram at s on a line: its place, its direction, and where its steps are */
  const tram = (id, pts, s, line) => { const p = along(pts, s), a = along(pts, s - 0.7), b = along(pts, s + 0.7); return { id, line, pts, s, x: p[0], y: p[1], z: p[2], ry: Math.atan2(b[0] - a[0], b[2] - a[2]) }; };

  /** k: seconds of picture time, 0 when paused */
  function tick(S, k) {
    const open = linked(S), last = trunk.length - 2;
    for (const c of drives.slice(0, count(S))) {
      c.s += c.v * k * 2;
      if (c.s < 1 || c.s > last) { c.v = -c.v; c.s = c.s < 1 ? 1 : last; }
      if (!open && c.s > cut0 && c.s < cut1) { c.s = c.s < (cut0 + cut1) / 2 ? cut0 : cut1; c.v = -c.v; }
    }
    if (S.tram) {
      const L = trunk.length - 3, [a, b] = rides;
      if (Math.abs(a.s - b.s) < 5 && (b.s - a.s) * (a.v - b.v) > 0) for (const r of rides) r.v = -r.v;
      for (const r of rides) {
        r.s += r.v * k * (S.bridge.shut ? 0 : 2);
        if (r.s < 2) { r.s = 2; r.v = Math.abs(r.v); }
        if (r.s > L) { r.s = L; r.v = -Math.abs(r.v); }
      }
    }
    for (const d of LINES) {
      const r = shuttles[d], L = r.pts.length - 2;
      if (!S.lines?.[d]) continue;
      r.s += r.v * k * 2;
      if (r.s < 5) { r.s = 5; r.v = Math.abs(r.v); } // it stops short of the main road, where the other trams pass
      if (r.s > L - 1) { r.s = L - 1; r.v = -Math.abs(r.v); }
    }
    for (const f of fleet) if (f.t >= 0 && (f.t += k * 0.085) > 2.6) f.t = -1;
  }
  const count = S => Math.min(16, Math.ceil((S.life?.drive || 0) * 40)); // cars appear one by one as families buy them
  function cars(S) {
    const lane = S.tram ? 0.5 : 0.33;
    return drives.slice(0, count(S)).map((c, i) => {
      const j = Math.floor(c.s), f = c.s - j, a = trunk[j], b = trunk[j + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, g = c.v > 0 ? 1 : -1;
      return { x: a[0] + dx * f - (dz / l) * lane * g, y: a[1] + (b[1] - a[1]) * f + 0.05, z: a[2] + dz * f + (dx / l) * lane * g, ry: Math.atan2(dx * g, dz * g), look: (i * 5) % 6 };
    });
  }
  const trams = S => [...(S.tram ? rides.map((r, i) => tram(i, trunk, r.s, 'main')) : []), ...LINES.filter(d => S.lines?.[d]).map(d => tram(2 + shuttles[d].i, shuttles[d].pts, shuttles[d].s, d))];
  /** The figures on each tram: as many as are really on their way. Two trams share those on the main road. */
  function riders(list) {
    return list.map(t => { const all = life.people.filter(f => f.mode === 'road' && f.ride === t.line); return (t.line === 'main' ? all.filter(f => f.i % 2 === t.id) : all).slice(0, 8); });
  }
  /** Where a rider stands on the steps, for a picture that places them itself */
  function step(t, j) {
    const s = t.s + (Math.floor(j / 2) - 1.5) * 0.7, p = along(t.pts, s), a = along(t.pts, s - 0.7), b = along(t.pts, s + 0.7), l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, o = j % 2 ? 0.25 : -0.25;
    return [p[0] - ((b[2] - a[2]) / l) * o, p[1] + 0.2, p[2] + ((b[0] - a[0]) / l) * o];
  }
  /** A ship comes in, lies at the pier and leaves again */
  function sail() { const f = fleet.find(f => f.t < 0); if (f) f.t = 0; }
  const ships = () => fleet.flatMap((f, i) => {
    if (f.t < 0) return [];
    const t = f.t < 1 ? f.t : f.t < 1.6 ? 1 : 2.6 - f.t, q = 1 - (1 - t) * (1 - t), a = route(q), b = route(Math.min(1, q + 0.01)), c = route(Math.max(0, q - 0.01));
    return [{ i, x: a[0], z: a[1], ry: Math.atan2(b[0] - c[0], b[1] - c[1]) }];
  });

  const street = (x, z) => { let r = null, j = 0, d = 1e9; for (const q of town.roads) q.pts.forEach((p, i) => { const e = Math.hypot(p[0] - x, p[1] - z); if (e < d) { d = e; r = q; j = i; } }); return [r, j]; };
  const spot = makeSpots(town), hall = town.lots.find(b => b.kind === 'hall'), mill = town.lots.find(b => b.kind === 'mill');
  let key = '', shown = { people: [], boards: [] };
  /** A rally where the opponent campaigns, pickets at the gate, a crowd at the town hall, posters. The same object while nothing changes. */
  function rally(S) {
    const F = S.foe, at = [], pulls = Object.values(F.pull), sum = pulls.reduce((a, b) => a + b, 0) / 12;
    if (F.focus && !F.power) { const b = spot[F.focus.id]; at.push([b.x, b.z, 8 + Math.min(20, Math.round(F.pull[F.focus.id])), SIDE[F.k], 3]); }
    if (S.strike) { const b = S.strike.at === 'mill' ? mill : town.lots.find(l => l.kind === S.strike.at) || mill; at.push([b.x, b.z, 18, PROTEST, 4]); }
    if (S.over2 > 4 && hall) at.push([hall.x, hall.z, 24, PROTEST, 5]);
    if (F.power && S.week < F.busy) { const g = S.groups.find(g => F.pull[g.id] === Math.max(...pulls)); if (g) at.push([spot[g.id].x, spot[g.id].z, 12, '#edb33c', 2]); }
    const posters = F.power ? 3 : Math.min(6, Math.round(sum * 0.6)), now = JSON.stringify([at, posters, F.k]);
    if (now === key) return shown;
    key = now;
    const people = [], boards = [];
    const put = (r, j, o, turn, color, more) => { const q = Math.max(0, Math.min(r.pts.length - 2, j)), a = r.pts[q], b = r.pts[q + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return { x: a[0] - (dz / l) * o, y: r.y[q] + 0.05, z: a[1] + (dx / l) * o, ry: Math.atan2(dx, dz) + turn, color, ...more }; };
    for (const [x, z, size, color, signs] of at) {
      const [r, j] = street(x, z), w = Math.ceil(size / 4);
      for (let i = 0; i < size && people.length < 72; i++) people.push(put(r, j + Math.floor(i / 4) - (w >> 1), ((i % 4) - 1.5) * 0.26 + (((i * 7) % 5) - 2) * 0.03, i, i % 3 ? PAINT[i % 6] : color));
      for (let i = 0; i < signs && boards.length < 24; i++) boards.push(put(r, j + Math.round(((i + 0.5) * w) / signs) - (w >> 1), i % 2 ? 0.3 : -0.3, 1.57, color, { held: true }));
    }
    ['harbour', 'old', 'quarry'].forEach((d, q) => { const [r, j] = street(...town.heart[d]); for (let i = 0; i < Math.ceil((posters - q) / 3) && boards.length < 24; i++) boards.push(put(r, j + 4 + i * 5 - (j > r.pts.length / 2 ? 14 : 0), 0.85, 0, SIDE[F.k], { held: false })); });
    return (shown = { people, boards });
  }
  return { tick, cars, trams, riders, step, sail, ships, rally, spot, trunk, shuttles, LINES };
}
