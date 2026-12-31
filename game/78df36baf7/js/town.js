// Town generator. Rule: check first, draw later. The whole town, including everything that may be built
// later, gets its ground reserved here. Nothing is ever drawn that has no reserved place.
// One unit is about 6 metres. x runs east, z runs south, the sea is in the south.
import { next, hash } from './rng.js';

export const SIZE = 128, ROAD = 0.75; // ROAD is half the width
export const LIMIT = { slope: 0.09, street: 0.12, fill: 2.2, lot: 1.5 };
export const FOOT = { // width along the street, depth
  cottage: [1.9, 1.9], shop: [2.6, 2.4], flats: [4.4, 2.8], clinic: [4, 3], school: [5, 3.4], vocational: [5, 3.6], hall: [3.6, 4.6],
  park: [5, 4.4], mill: [8, 5], kiln: [7, 5.4], farm: [7, 7.5], harbour: [6, 3.4], works: [5.6, 4], station: [5, 3.8],
};
// What each district must have room for
export const NEED = {
  harbour: { harbour: 1, mill: 1, flats: 2, park: 1, shop: 1, clinic: 1, school: 1, works: 1 },
  old: { hall: 2, school: 1, clinic: 1, vocational: 1, flats: 2, park: 1, shop: 3 },
  quarry: { kiln: 1, farm: 3, flats: 3, clinic: 1, school: 1, park: 1, shop: 1, works: 1 },
};
// New land at the edge of a district: what it has room for beside its cottages, the largest first. Only the flats must fit.
const LAND = ['works', 'flats', 'flats', 'clinic', 'park', 'shop'], LEAST = 8, ACRE = 26; // cottages at least and at most
const ANGLES = [0, 0.3, -0.3, 0.6, -0.6].flatMap(a => [[a, Math.sqrt(1 - a * a)], [a, -Math.sqrt(1 - a * a)]]), AHEAD = [[1, 0], [0.95, 0.312], [0.95, -0.312], [0.8, 0.6], [0.8, -0.6]]; // a new street leaves an old one across it, or runs on from its end
const COTTAGES = { harbour: 20, old: 26, quarry: 24 };

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = t => t * t * (3 - 2 * t), dist = (ax, az, bx, bz) => Math.sqrt((ax - bx) ** 2 + (az - bz) ** 2);
function noise(seed, x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), u = smooth(x - xi), v = smooth(z - zi);
  const a = hash(xi, zi, seed), b = hash(xi + 1, zi, seed), c = hash(xi, zi + 1, seed), d = hash(xi + 1, zi + 1, seed);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
const ramp = (v, a, b) => smooth(clamp((v - a) / (b - a), 0, 1));

function land(seed) {
  const N = SIZE + 1, h = new Float64Array(N * N);
  const river = z => 73 + (noise(seed + 1, 0.5, z / 26) - 0.5) * 20, coast = x => 104 + (noise(seed + 2, x / 22, 0.5) - 0.5) * 11;
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const n = noise(seed + 3, x / 24, z / 24) * 1.7 + noise(seed + 4, x / 9, z / 9) * 0.35;
    const hills = ramp(z, 38, 0) * (5 + 9 * noise(seed + 5, x / 15, z / 15)) + ramp(x, 108, 128) * 6 * noise(seed + 6, x / 14, z / 14) * ramp(z, 100, 70);
    let y = 1.5 + n + hills;
    const bank = Math.abs(x - river(z));
    y = -1.6 + (y + 1.6) * ramp(bank, 2.4, 9);
    y = -2.2 + (y + 2.2) * ramp(coast(x) - z, -7, 7);
    h[z * N + x] = y;
  }
  return { h, river, coast };
}
export function heightAt(h, x, z) {
  const N = SIZE + 1, xi = clamp(Math.floor(x), 0, SIZE - 1), zi = clamp(Math.floor(z), 0, SIZE - 1), u = clamp(x - xi, 0, 1), v = clamp(z - zi, 0, 1);
  const a = h[zi * N + xi], b = h[zi * N + xi + 1], c = h[(zi + 1) * N + xi], d = h[(zi + 1) * N + xi + 1];
  // the same two triangles the ground mesh uses
  return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
}

// Route search on a 2-unit grid. The state holds the direction, so tight turns are never proposed.
const DIR = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
function route(h, from, to, dir0, water) {
  const G = SIZE / 2 + 1, id = (x, z, d) => (z * G + x) * 8 + d, best = new Map(), prev = new Map(), heap = [];
  const push = (f, n) => { let i = heap.push([f, n]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r; };
  const [fx, fz] = from, [tx, tz] = to, est = (x, z) => 2 * dist(x, z, tx, tz);
  for (let d = 0; d < 8; d++) if (dir0 == null || Math.min((d - dir0 + 8) % 8, (dir0 - d + 8) % 8) <= 1) { best.set(id(fx, fz, d), 0); push(est(fx, fz), id(fx, fz, d)); }
  const done = new Set();
  while (heap.length) {
    const [, n] = pop(); if (done.has(n)) continue; done.add(n);
    const d = n % 8, c = (n - d) / 8, x = c % G, z = (c - x) / G, g = best.get(n), y = heightAt(h, x * 2, z * 2);
    if (x === tx && z === tz) { const out = [[x * 2, z * 2]]; let p = n; while (prev.has(p)) { p = prev.get(p); const q = Math.floor(p / 8), qx = q % G; out.push([qx * 2, (q - qx) / G * 2]); } return { pts: out.reverse(), dir: d }; }
    for (let k = -1; k <= 1; k++) {
      const e = (d + k + 8) % 8, nx = x + DIR[e][0], nz = z + DIR[e][1];
      if (nx < 3 || nz < 3 || nx > G - 4 || nz > G - 4) continue;
      const ny = heightAt(h, nx * 2, nz * 2), wet = ny < 0.5 || y < 0.5;
      if (wet && (!water || k)) continue; // no bridge allowed here, or a bend on the bridge
      const len = e % 2 ? 2.828 : 2, cost = len * (wet ? 5 : 1 + 14 * Math.max(0, Math.abs(ny - y) / len - 0.04)) + Math.abs(k) * 1.6;
      const m = id(nx, nz, e), t = g + cost; if (t < (best.get(m) ?? 1e9)) { best.set(m, t); prev.set(m, n); push(t + est(nx, nz), m); }
    }
  }
  return null;
}
// Corner cutting, then even steps of half a unit
function curve(pts) {
  for (let r = 0; r < 3; r++) { const o = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]]; o.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } o.push(pts[pts.length - 1]); pts = o; }
  return even(pts);
}
function even(pts) {
  let L = 0; for (let i = 1; i < pts.length; i++) L += dist(...pts[i - 1], ...pts[i]);
  const n = Math.max(2, Math.round(L / 0.5)), step = L / n, out = [pts[0]]; let i = 1, a = pts[0], need = step;
  while (out.length < n) { const b = pts[i], d = dist(...a, ...b); if (d >= need) { a = [a[0] + (b[0] - a[0]) * need / d, a[1] + (b[1] - a[1]) * need / d]; out.push(a); need = step; } else { need -= d; a = b; if (++i >= pts.length) break; } }
  while (out.length > n) out.pop(); out.push(pts[pts.length - 1]); return out;
}
// Height along a route that can never be steeper than the limit: the mean of the two slope-limited envelopes
function profile(h, pts, limit, fix) {
  const n = pts.length, s = [0]; for (let i = 1; i < n; i++) s.push(s[i - 1] + dist(...pts[i - 1], ...pts[i]));
  const g = pts.map(p => heightAt(h, ...p)), wet = g.map(y => y < 0.45), lim = limit * 0.96;
  const env = (a, sign) => { const o = a.slice(); for (let i = 1; i < n; i++) o[i] = sign > 0 ? Math.max(o[i], o[i - 1] - lim * (s[i] - s[i - 1])) : Math.min(o[i], o[i - 1] + lim * (s[i] - s[i - 1])); for (let i = n - 2; i >= 0; i--) o[i] = sign > 0 ? Math.max(o[i], o[i + 1] - lim * (s[i + 1] - s[i])) : Math.min(o[i], o[i + 1] + lim * (s[i + 1] - s[i])); return o; };
  const base = g.map(y => Math.max(y, 0.7)), up = env(base, 1), lo = env(base, -1);
  let y = base.map((_, i) => (up[i] + lo[i]) / 2);
  y = env(y.map((v, i) => wet[i] ? Math.max(v, 1.7) : v), 1); // a deck stays clear of the water
  if (fix != null) y = y.map((v, i) => clamp(v, fix - lim * s[i], fix + lim * s[i]));
  const core = y.map((v, i) => wet[i] || (v - g[i] > 1.1 && wet.slice(Math.max(0, i - 14), i + 15).some(Boolean)));
  const bridge = core.map((_, i) => core.slice(Math.max(0, i - 5), i + 6).some(Boolean)); // the deck rests on both banks
  return { y, s, bridge, ground: g };
}
const fits = r => r.y.every((v, i) => r.bridge[i] || Math.abs(v - r.ground[i]) <= LIMIT.fill);

// Boxes on the ground: centre, unit direction along the street, half sizes
export const corners = (b, m = 0) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [b.x + b.ux * (b.w / 2 + m) * i - b.uz * (b.d / 2 + m) * j, b.z + b.uz * (b.w / 2 + m) * i + b.ux * (b.d / 2 + m) * j]);
function boxesMeet(a, b, m) {
  if (dist(a.x, a.z, b.x, b.z) > (a.w + a.d + b.w + b.d) / 2 + m) return false;
  const A = corners(a, m), B = corners(b);
  for (const [x, z] of [[a.ux, a.uz], [-a.uz, a.ux], [b.ux, b.uz], [-b.uz, b.ux]]) {
    const p = A.map(c => c[0] * x + c[1] * z), q = B.map(c => c[0] * x + c[1] * z);
    if (Math.max(...p) <= Math.min(...q) || Math.max(...q) <= Math.min(...p)) return false;
  }
  return true;
}
const boxToPoint = (b, x, z) => { const dx = x - b.x, dz = z - b.z, i = Math.max(0, Math.abs(dx * b.ux + dz * b.uz) - b.w / 2), j = Math.max(0, Math.abs(-dx * b.uz + dz * b.ux) - b.d / 2); return Math.sqrt(i * i + j * j); };

function attempt(seed) {
  const o = { rng: seed | 0 }, { h, river, coast } = land(seed), G2 = v => Math.round(v / 2);
  const cx = 36 + next(o) * 12, cz = 60 + next(o) * 8, hx = 34 + next(o) * 20, qx = 103 + next(o) * 9, qz = 50 + next(o) * 14;
  const H = [G2(hx), G2(coast(hx) - 13)], C = [G2(cx), G2(cz)], Q = [G2(qx), G2(qz)];
  const a = route(h, H, C, null, false); if (!a) return 'no road from the harbour';
  const b = route(h, C, Q, a.dir, true); if (!b) return 'no road to the quarry';
  const roads = [];
  const add = (pts, kind, district, limit, fix, parent) => { const p = profile(h, pts, limit, fix), r = { id: roads.length, pts, kind, district, limit, parent, ...p }; if (!fits(r)) return null; roads.push(r); return r; };
  const m1 = add(curve(a.pts), 'main', 'harbour', LIMIT.slope); if (!m1) return 'harbour road too steep';
  // the second road starts at the height where the first one ends
  const m2 = add(curve(b.pts), 'main', 'old', LIMIT.slope, m1.y[m1.y.length - 1], 0); if (!m2) return 'quarry road too steep';
  if (m1.bridge.some(Boolean)) return 'harbour road needs a bridge';
  const wet = m2.bridge.map((v, i) => v ? i : -1).filter(i => i >= 0);
  if (!wet.length) return 'no river to cross';
  const b0 = wet[0], b1 = wet[wet.length - 1];
  if (wet.length !== b1 - b0 + 1) return 'the road crosses water twice';
  const len = m2.s[b1] - m2.s[b0]; if (len > 26) return 'river too wide';
  if (m2.pts.some((p, i) => m1.pts.some((q, j) => dist(...p, ...q) < 5 && (m2.s[i] > 9 || m1.s[m1.s.length - 1] - m1.s[j] > 9)))) return 'main roads too close';
  const link = { from: Math.max(0, b0 - 5), to: Math.min(m2.pts.length - 1, b1 + 5), b0, b1 };

  // The pier runs straight out from the shore, clear of the river mouth. A lane joins it to the harbour road.
  const px = m1.pts[0][0]; let pz = m1.pts[0][1]; while (heightAt(h, px, pz) > 0.75 && pz < SIZE - 20) pz += 0.25;
  const pier = { x: px, z0: pz - 1.2, z1: pz + 9, w: 2.4, y: 1.0 };
  if (Math.abs(px - river(pz)) < 14 || pier.z1 > SIZE - 8) return 'no room for the pier';
  if (pz - m1.pts[0][1] < 3) return 'harbour road too close to the water';
  const wharf = { x: px, z: (pier.z0 + pier.z1) / 2, ux: 1, uz: 0, w: pier.w, d: pier.z1 - pier.z0 };
  const quay = add(even([m1.pts[0], [px, pz - 0.6]]), 'street', 'harbour', LIMIT.street, m1.y[0], 0); if (!quay || quay.bridge.some(Boolean)) return 'no lane to the pier';

  // Side streets: each must stay dry, gentle and clear of every other road
  const clearOf = (pts, parent, gap) => roads.every(r => r.pts.every(q => pts.every((p, i) => dist(...p, ...q) >= gap || (r === parent && i * 0.5 < gap + 1.5))));
  const lay = (r, i, side, max, district) => {
    const p = r.pts[i], q = r.pts[Math.min(i + 3, r.pts.length - 1)], w = r.pts[Math.max(0, i - 3)], l = dist(...q, ...w), nx = -(q[1] - w[1]) / l * side, nz = (q[0] - w[0]) / l * side;
    for (let L = max; L >= 8; L -= 2) {
      const pts = even([p, [p[0] + nx * L, p[1] + nz * L]]);
      if (pts.every(([x, z]) => x > 5 && z > 5 && x < SIZE - 5 && z < SIZE - 5 && heightAt(h, x, z) > 0.7) && clearOf(pts, r, 6.4)) { const s = add(pts, 'street', district, LIMIT.street, r.y[i], r.id); if (s && !s.bridge.some(Boolean)) return s; if (s) roads.pop(); }
    }
    return null;
  };
  const third = m1.pts.length * 0.55;
  for (const r of [m1, m2]) for (let i = 9; i < r.pts.length - 2; i += 15) {
    if (r === m2 && i > link.from - 6 && i < link.to + 6) continue;
    const d = r === m1 ? (i < third ? 'harbour' : 'old') : i < b0 ? 'old' : 'quarry';
    for (const side of [1, -1]) lay(r, i, side, 16 + Math.floor(next(o) * 5) * 2, d);
  }
  // a few lanes off the streets, for depth
  for (const r of roads.slice(3)) if (r.pts.length > 34) for (const side of [1, -1]) lay(r, r.pts.length - 4, side, 12, r.district);

  // Shape the ground under the roads: cut or fill, then blend out. Under a bridge the ground stays.
  const N = SIZE + 1, near = new Float64Array(N * N).fill(1e9), want = new Float64Array(N * N), onBridge = new Uint8Array(N * N);
  for (const r of roads) for (let i = 0; i < r.pts.length; i++) { const [x, z] = r.pts[i]; for (let zi = Math.max(0, Math.floor(z - 5)); zi <= Math.min(SIZE, z + 5); zi++) for (let xi = Math.max(0, Math.floor(x - 5)); xi <= Math.min(SIZE, x + 5); xi++) { const d = dist(x, z, xi, zi), k = zi * N + xi; if (d < near[k]) { near[k] = d; want[k] = r.y[i]; onBridge[k] = r.bridge[i] ? 1 : 0; } } }
  const flat = ROAD + 1.45;
  for (let k = 0; k < h.length; k++) if (near[k] < 5 && !onBridge[k]) h[k] += (want[k] - 0.16 - h[k]) * (1 - ramp(near[k], flat, 5));
  for (let k = 0; k < h.length; k++) if (near[k] < flat && onBridge[k]) h[k] = Math.min(h[k], want[k] - 0.45);

  // Lots. Public buildings choose first, cottages fill the rest.
  const lots = [], all = []; for (const r of roads) r.pts.forEach((p, i) => all.push(p[0], p[1]));
  const place = (r, i, side, kind, others = lots) => {
    const [w, d] = FOOT[kind], p = r.pts[i], q = r.pts[Math.min(i + 2, r.pts.length - 1)], v = r.pts[Math.max(0, i - 2)], l = dist(...q, ...v), ux = (q[0] - v[0]) / l, uz = (q[1] - v[1]) / l, off = ROAD + 0.55 + d / 2;
    const b = { kind, x: p[0] - uz * off * side, z: p[1] + ux * off * side, ux, uz, w, d, side, district: r === m1 ? (i < third ? 'harbour' : 'old') : r === m2 ? (i < b0 ? 'old' : 'quarry') : r.district, road: r.id, at: i };
    const cs = corners(b, 0.3); if (cs.some(([x, z]) => x < 3 || z < 3 || x > SIZE - 3 || z > SIZE - 3)) return null;
    let lo = 1e9, hi = -1e9;
    const sa = 2 / Math.ceil(w / 0.25), sc = 2 / Math.ceil(d / 0.25);
    for (let a = -1; a <= 1.001; a += sa) for (let c = -1; c <= 1.001; c += sc) { const y = heightAt(h, b.x + ux * w / 2 * a - uz * d / 2 * c, b.z + uz * w / 2 * a + ux * d / 2 * c); if (y < lo) lo = y; if (y > hi) hi = y; }
    if (lo < 0.55 || (hi - lo > LIMIT.lot && kind !== 'farm') || hi - lo > 2.6 || Math.abs(hi - r.y[i]) > 1.7) return null;
    if (r.bridge[i] || (r === m2 && i > link.from - 4 && i < link.to + 4)) return null;
    if (boxesMeet(b, wharf, 0.3)) return null;
    for (const c of others) if (boxesMeet(b, c, 0.3)) return null;
    for (let k = 0; k < all.length; k += 2) { const dx = all[k] - b.x, dz = all[k + 1] - b.z; if (dx * dx + dz * dz < 64 && boxToPoint(b, all[k], all[k + 1]) < ROAD + 0.4) return null; }
    b.lo = lo; b.y = hi + 0.04; return b; // the floor lies on the highest point, the foundation reaches below the lowest
  };
  const spots = d => { const out = []; for (const r of roads) for (let i = 2; i < r.pts.length - 1; i++) { const at = r === m1 ? (i < third ? 'harbour' : 'old') : r === m2 ? (i < b0 ? 'old' : 'quarry') : r.district; if (at === d) out.push([r, i, 1], [r, i, -1]); } return out; };
  const heart = { harbour: m1.pts[0], old: m1.pts[m1.pts.length - 1], quarry: m2.pts[m2.pts.length - 1] };
  for (const d of Object.keys(NEED)) {
    const [mx, mz] = heart[d], list = spots(d).map(s => [...s, dist(mx, mz, ...s[0].pts[s[1]])]).sort((p, q) => p[3] - q[3] || p[0].id - q[0].id || p[1] - q[1] || p[2] - q[2]), far = list.slice().reverse();
    const kinds = Object.entries(NEED[d]).flatMap(([k, n]) => Array(n).fill(k)).sort((p, q) => FOOT[q][0] * FOOT[q][1] - FOOT[p][0] * FOOT[p][1]);
    // the shore building first, fields and works at the edge, everything else near the middle
    kinds.sort((p, q) => (q === 'harbour') - (p === 'harbour'));
    for (const k of kinds) { let b = null; for (const s of ['farm', 'kiln', 'mill', 'works'].includes(k) ? far : list) if ((b = place(s[0], s[1], s[2], k))) break; if (!b) return `no room for ${k} in ${d}`; lots.push(b); }
    let n = 0; for (const s of list) { const b = place(s[0], s[1], s[2], 'cottage'); if (b) { lots.push(b); if (++n >= 44) break; } }
    if (n < COTTAGES[d]) return `only ${n} homes fit in ${d}`;
  }
  lots.forEach((b, i) => (b.id = i));
  // The power station comes last, so that towns from before it keep their numbers. Streets are full by now, so it takes
  // the ground of a few spare cottages, never of those that stand at the start. Near the harbour, where its coal lands.
  const count = {}, spare = lots.filter(b => b.kind === 'cottage' && (count[b.district] = (count[b.district] || 0) + 1) > COTTAGES[b.district]), firm = lots.filter(b => !spare.includes(b)), quayside = lots.find(b => b.kind === 'harbour');
  let station = null, least = 1e9;
  for (const d of ['harbour', 'old', 'quarry']) {
    for (const s of spots(d)) {
      const b = place(s[0], s[1], s[2], 'station', firm); if (!b) continue;
      const over = spare.filter(c => boxesMeet(b, c, 0.3)), cost = over.length * 40 + dist(b.x, b.z, quayside.x, quayside.z);
      if (cost < least) { least = cost; station = b; station.over = over.map(c => c.id); }
    }
    if (station) break;
  }
  if (!station) return 'no room for the power station';
  for (const id of station.over) lots[id].taken = true;

  if (lots.some(b => boxesMeet(b, { x: px, z: (pier.z0 + pier.z1) / 2, ux: 1, uz: 0, w: pier.w, d: pier.z1 - pier.z0 }, 0.2))) return 'pier blocked';
  pier.y = Math.max(1, quay.y[quay.y.length - 1] + 0.05);

  // Trees keep clear of roads, lots and water
  const trees = [];
  for (let n = 0; n < 1500; n++) {
    const x = 1 + next(o) * (SIZE - 2), z = 1 + next(o) * (SIZE - 2), y = heightAt(h, x, z), size = 0.7 + next(o) * 0.7;
    if (y < 0.9 || noise(seed + 9, x / 11, z / 11) < 0.42 + 0.2 * ramp(z, 30, 60)) continue;
    if (near[Math.round(z) * N + Math.round(x)] < 2.9 || lots.some(b => boxToPoint(b, x, z) < 0.35 + size * 0.95)) continue;
    trees.push([x, y, z, size, next(o)]);
  }
  station.id = lots.length; lots.push(station);
  for (let i = trees.length - 1; i >= 0; i--) if (boxToPoint(station, trees[i][0], trees[i][2]) < 0.35 + trees[i][3] * 0.95) trees.splice(i, 1);
  const fresh = {}; // the districts with new land
  for (const d of ['harbour', 'old', 'quarry']) if (openLand(d, false) || openLand(d, true)) fresh[d] = true;

  /** New land: a street into empty ground at the edge, side streets, and plots. It uses no chance, and it comes last, so everything above stays as it was.
   * Nothing is there until the player opens it. cross: the street may run over a few spare plots, which then stay empty from the start. */
  function openLand(d, cross) {
    const [mx, mz] = heart.old, tries = [];
    for (const r of roads) {
      if (r === quay || r.land) continue;
      for (let i = 2; i < r.pts.length; i++) {
        const at = r === m1 ? (i < third ? 'harbour' : 'old') : r === m2 ? (i < b0 ? 'old' : 'quarry') : r.district;
        if (at !== d || r.bridge[i] || (r === m2 && i > link.from - 8 && i < link.to + 8)) continue;
        const p = r.pts[i], u = along(r, i);
        for (const [a, b] of i > r.pts.length - 3 ? [...ANGLES, ...AHEAD] : ANGLES) {
          const v = [u[0] * a - u[1] * b, u[1] * a + u[0] * b], L = reach(p, v, r, 46, cross);
          if (L >= 12) tries.push([L + dist(mx, mz, p[0] + v[0] * L, p[1] + v[1] * L) * 0.3, p, v, L, r, i]);
        }
      }
    }
    tries.sort((a, b) => b[0] - a[0]);
    const seen = [];
    for (const [, p, v, L, r, i] of tries) {
      const e = [p[0] + v[0] * L, p[1] + v[1] * L]; if (seen.some(s => dist(...s, ...e) < 6)) continue; // nearly the same street again
      seen.push(e); if (seen.length > 20) return false;
      if (settle(d, p, v, L, r, i)) return true;
    }
    return false;
  }
  function along(r, i) { const q = r.pts[Math.min(i + 3, r.pts.length - 1)], w = r.pts[Math.max(0, i - 3)], l = dist(...q, ...w); return [(q[0] - w[0]) / l, (q[1] - w[1]) / l]; }
  /** How far a straight street can run from here over dry, empty ground, clear of all other streets */
  function reach([x0, z0], [vx, vz], parent, most, cross) {
    const past = roads.map(r => [r === parent, r.pts.filter(q => dist(x0, z0, ...q) < most + 7)]), by = lots.filter(b => dist(x0, z0, b.x, b.z) < most + 9 && !(cross && spare.includes(b) && !b.taken));
    let L = 0;
    for (let s = 0.5; s <= most; s += 0.5) {
      const x = x0 + vx * s, z = z0 + vz * s;
      if (x < 5 || z < 5 || x > SIZE - 5 || z > SIZE - 5 || (s > 2.5 && heightAt(h, x, z) < 0.8) || by.some(b => boxToPoint(b, x, z) < ROAD + 0.4)) break;
      if (past.some(([own, pts]) => (!own || s >= 7.9) && pts.some(q => (q[0] - x) * (q[0] - x) + (q[1] - z) * (q[1] - z) < 40.96))) break;
      L = s;
    }
    return Math.floor(L / 2) * 2;
  }
  function settle(d, p, v, L, parent, i, not = []) {
    const before = { roads: roads.length, lots: lots.length, all: all.length }, ground = h.slice(), mine = [];
    const undo = () => { roads.length = before.roads; lots.length = before.lots; all.length = before.all; h.set(ground); return false; };
    const street = ([x, z], [vx, vz], len, r, j) => { const s = add(even([[x, z], [x + vx * len, z + vz * len]]), 'street', d, LIMIT.street, r.y[j], r.id); if (!s) return null; if (s.bridge.some(Boolean)) { roads.pop(); return null; } s.land = d; mine.push(s); return s; };
    let spine = null; for (let l = L; l >= 12 && !spine; l -= 4) spine = street(p, v, l, parent, i); if (!spine) return undo();
    for (let j = 14; j < spine.pts.length; j += 14) for (const side of [1, -1]) {
      if (not.includes(j * side)) continue;
      const n = [-v[1] * side, v[0] * side]; let s = null;
      for (let l = reach(spine.pts[j], n, spine, 24); l >= 8 && !s; l -= 2) s = street(spine.pts[j], n, l, spine, j);
      if (s) s.from = j * side;
    }
    const gives = lots.filter(b => mine.some(r => r.pts.some(q => boxToPoint(b, ...q) < ROAD + 0.4)));
    if (gives.length > 3) return undo();
    grade(mine, gives);
    const steep = mine.filter(r => r.pts.some(([x, z], j) => { const [ux, uz] = along(r, j); return [-1, -0.5, 0, 0.5, 1].some(k => { const y = heightAt(h, x - uz * ROAD * k, z + ux * ROAD * k); return y > r.y[j] + 0.025 || y < r.y[j] - 0.7; }); }));
    if (steep.length) { undo(); return steep.includes(spine) ? (L > 16 ? settle(d, p, v, L - 6, parent, i, not) : false) : settle(d, p, v, L, parent, i, [...not, ...steep.map(r => r.from)]); }
    for (const r of mine) for (const p of r.pts) all.push(p[0], p[1]);
    const way = (r, j) => j + (r === spine ? 0 : Math.abs(r.from)), spots = mine.flatMap(r => r.pts.flatMap((_, j) => (j < 3 || j > r.pts.length - 2 ? [] : [[r, j, 1], [r, j, -1]]))).sort((p, q) => way(p[0], p[1]) - way(q[0], q[1]) || p[0].id - q[0].id || p[1] - q[1] || p[2] - q[2]), put = b => { b.land = d; b.id = lots.length; lots.push(b); };
    let flats = 0, n = 0;
    for (const k of LAND) for (const s of k === 'works' ? spots.slice().reverse() : spots) { const b = place(...s, k); if (b) { put(b); if (k === 'flats') flats++; break; } }
    for (const s of spots) { const b = place(...s, 'cottage'); if (b) { put(b); if (++n >= ACRE) break; } }
    if (!flats || n < LEAST) return undo();
    const bare = mine.filter(r => r !== spine && lots.slice(before.lots).filter(b => b.road === r.id).length < 3).map(r => r.from); // a side street for one or two houses is not worth its stones
    if (bare.length) { undo(); return settle(d, p, v, L, parent, i, [...not, ...bare]); }
    const last = Math.max(...lots.slice(before.lots).filter(b => b.road === spine.id).map(b => b.at), ...mine.slice(1).map(r => Math.abs(r.from)));
    if (spine.pts.length - 1 - last > 12 && last > 24) { undo(); return settle(d, p, v, Math.ceil(last / 4) * 2 + 4, parent, i, not); } // nor is a road into empty fields
    for (const b of gives) b.taken = true, b.gives = d;
    for (const t of trees) { // trees stand on the new ground, and those in the way go when the land is opened
      t[1] = heightAt(h, t[0], t[2]);
      if (!t[5] && (mine.some(r => r.pts.some(p => dist(...p, t[0], t[2]) < 2.2 + t[3])) || lots.slice(before.lots).some(b => boxToPoint(b, t[0], t[2]) < 0.35 + t[3] * 0.95))) t[5] = d;
    }
    return true;
  }
  /** Cuts and fills under the new streets, but leaves the ground under everything that is there already */
  function grade(list, gives) {
    for (let zi = 0; zi < N; zi++) for (let xi = 0; xi < N; xi++) {
      let best = 5, y = 0; for (const r of list) r.pts.forEach((p, j) => { const q = Math.abs(p[0] - xi) < 5 && Math.abs(p[1] - zi) < 5 ? dist(...p, xi, zi) : 9; if (q < best) best = q, y = r.y[j]; });
      const k = zi * N + xi; if (best >= 5 || near[k] < flat + 0.8 || lots.some(b => !gives.includes(b) && boxToPoint(b, xi, zi) < 1.5)) continue;
      h[k] += (y - 0.16 - h[k]) * (1 - ramp(best, flat, 5));
    }
  }
  const rz = v => river(v);
  return { seed, h, roads, link, lots, pier, trees, river: Array.from({ length: N }, (_, z) => rz(z)), heart, land: fresh };
}
/** A town for this start number. Redraws until every check passes, and says how often it had to. */
export function makeTown(seed, log) {
  for (let i = 0; i < 400; i++) { const t = attempt((seed + i * 7919) | 0); if (typeof t !== 'string') return { ...t, start: seed, draws: i + 1 }; log?.(t); }
  throw new Error('No valid town found for ' + seed);
}
/** How the pictures show a town up the river: dry, wooded ground in place of the sea, and no pier. Lots, roads and the bridge stay exactly where they are. */
export function upRiver(T) {
  const N = SIZE + 1, h = T.h.slice(), trees = T.trees.map(t => t.slice());
  const beside = (x, z) => { // the way to the nearest street or building, and how high the ground may be: below every floor, and rising slowly from there
    let d = 99, y = 99;
    const see = (e, h) => { d = Math.min(d, e), y = Math.min(y, h - 0.2 + Math.max(0, e - 0.8) * 0.6); };
    for (const r of T.roads) r.pts.forEach((p, j) => see(dist(p[0], p[1], x, z) - ROAD, r.y[j]));
    for (const b of T.lots) see(dist(b.x, b.z, x, z) - Math.sqrt(b.w * b.w + b.d * b.d) / 2, b.y);
    return [d, y];
  }, near = (x, z) => beside(x, z)[0];
  for (let z = 80; z < N; z++) for (let x = 0; x < N; x++) {
    const k = z * N + x, y = 1.9 + noise(T.seed + 3, x / 24, z / 24) * 1.7 + noise(T.seed + 4, x / 9, z / 9) * 0.35 + ramp(z, 108, 128) * 2;
    const dry = -1.6 + (y + 1.6) * ramp(Math.abs(x - T.river[z]), 2.4, 9);
    if (dry <= h[k]) continue;
    const to = Math.min(dry, beside(x, z)[1]);
    if (to > h[k]) h[k] += (to - h[k]) * ramp(z, 80, 96);
  }
  for (const t of trees) if (t[2] > 79) t[1] = heightAt(h, t[0], t[2]);
  for (let z = 92; z < SIZE - 1; z += 2) for (let x = 2; x < SIZE - 1; x += 2) {
    const a = hash(x, z, T.seed + 7), px = x + hash(x, z, T.seed + 8) - 0.5, pz = z + hash(x, z, T.seed + 9) - 0.5, y = heightAt(h, px, pz);
    if (a > 0.2 + ramp(z, 96, 116) * 0.4 || y < 1.2 || near(px, pz) < 2.5 || trees.some(t => dist(t[0], t[2], px, pz) < 1.7)) continue;
    trees.push([px, y, pz, 0.8 + hash(x, z, T.seed + 10) * 0.6, hash(x, z, T.seed + 11)]);
  }
  return { ...T, h, trees, pier: null, inland: true };
}
/** The way of a tram line to new land, from the main road outwards: [road, first step, last step]. The new street, and the old side streets that lead to it. */
export function tramWay(town, d) {
  const { roads, lots } = town, spine = roads.find(r => r.land === d);
  if (!spine) return [];
  const from = r => { const at = roads[r.parent].pts.findIndex(p => Math.abs(p[0] - r.pts[0][0]) + Math.abs(p[1] - r.pts[0][1]) < 0.05); if (at < 0) throw new Error(`Street ${r.id} does not begin on another road`); return at; };
  const last = Math.max(...lots.filter(b => b.road === spine.id).map(b => b.at), ...roads.filter(r => r.land && r.parent === spine.id).map(from)); // to the last house or side street
  const way = [[spine.id, 0, Math.min(last, spine.pts.length - 1)]];
  for (let r = spine; r.parent > 1; r = roads[r.parent]) way.unshift([r.parent, 0, from(r)]);
  return way;
}
/** The tracks as points in order: the main road from the harbour over the bridge, or a line from the main road to new land */
export const track = (town, d) => (d ? tramWay(town, d) : town.roads.slice(0, 2).map(r => [r.id, 0, r.pts.length - 1])).flatMap(([r, a, b], i) => town.roads[r].pts.slice(a + (i ? 1 : 0), b + 1).map((p, j) => [p[0], town.roads[r].y[a + (i ? 1 : 0) + j], p[1]]));
/** The streets for the rules in C++, which know no coordinates: whole steps of half a unit, about three metres.
 * roads: [road it leaves, at which step, length]. lots: [road, step]. river: the steps of road 1 on both banks. lines: for each district with new land, the roads of its tram line and how far it follows them. */
export function roadMap(town) {
  const { roads, lots, link } = town;
  return {
    roads: roads.map(r => {
      if (!r.id) return [0, 0, r.pts.length - 1];
      const from = roads[r.parent].pts.map(p => Math.abs(p[0] - r.pts[0][0]) + Math.abs(p[1] - r.pts[0][1])), least = Math.min(...from);
      if (least > 0.05) throw new Error(`Street ${r.id} does not begin on another road`);
      return [r.parent, from.indexOf(least), r.pts.length - 1];
    }),
    lots: lots.map(b => [b.road, b.at]),
    river: [link.from, link.to],
    lines: Object.fromEntries(Object.keys(town.land || {}).map(d => [d, tramWay(town, d).map(([r, , to]) => [r, to])])),
  };
}
