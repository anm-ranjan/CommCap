// The inspector. It shares no placing code with the generator: it fills fine cells and looks for trouble.
import { SIZE, ROAD, heightAt } from './town.js';
export function inspect(t) {
  const bad = [], C = 0.25, W = SIZE / C, cell = new Map(), say = (k, d) => bad.push({ k, d });
  for (const b of t.lots) {
    if (b.taken) continue; // the power station stands on this ground
    let floor = 0, ground = 0;
    for (let i = -b.w / 2 + 0.05; i <= b.w / 2 - 0.05; i += 0.12) for (let j = -b.d / 2 + 0.05; j <= b.d / 2 - 0.05; j += 0.12) {
      const x = b.x + b.ux * i - b.uz * j, z = b.z + b.uz * i + b.ux * j, k = Math.floor(z / C) * W + Math.floor(x / C), y = heightAt(t.h, x, z);
      if (y > b.y + 0.02) floor = 1; if (y < b.lo - 0.35) ground = 1; if (y < 0.4) ground = 2;
      const o = cell.get(k); if (o != null && o !== b.id) { const c = t.lots[o]; if (inside(c, x, z)) say('overlap', `${b.kind} and ${c.kind}`); } else cell.set(k, b.id);
    }
    if (floor && b.kind !== 'farm') say('ground through floor', b.kind); if (ground) say('floating or wet', b.kind);
    const fx = b.x + b.uz * b.d / 2 * b.side, fz = b.z - b.ux * b.d / 2 * b.side, r = t.roads[b.road];
    if (!r.pts.some(p => Math.hypot(p[0] - fx, p[1] - fz) < ROAD + 0.8)) say('no access', b.kind);
  }
  for (const r of t.roads) r.pts.forEach((p, i) => {
    const q = r.pts[i + 1]; if (q) {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]), g = Math.abs(r.y[i + 1] - r.y[i]) / d; if (g > r.limit + 1e-6) say('too steep', `${r.kind} ${g.toFixed(3)}`);
      const n = r.pts[i + 2]; if (n) { const e = Math.hypot(n[0] - q[0], n[1] - q[1]), cos = ((q[0] - p[0]) * (n[0] - q[0]) + (q[1] - p[1]) * (n[1] - q[1])) / d / e; if (cos < 0.9) say('turn too tight', r.kind); }
      const nx = -(q[1] - p[1]) / d, nz = (q[0] - p[0]) / d;
      for (let k = -ROAD; k <= ROAD; k += ROAD / 3) {
        const x = p[0] + nx * k, z = p[1] + nz * k, y = heightAt(t.h, x, z), o = cell.get(Math.floor(z / C) * W + Math.floor(x / C));
        if (o != null && inside(t.lots[o], x, z)) say('road through building', t.lots[o].kind);
        if (y > r.y[i] + 0.03) say('ground over road', `${r.kind} ${(y - r.y[i]).toFixed(2)}`);
        if (!r.bridge[i] && y < r.y[i] - 0.75) say('floating road', `${r.kind} ${(r.y[i] - y).toFixed(2)}`);
        if (r.bridge[i] && y < 0 && r.y[i] < 1.2) say('bridge too low', r.y[i]);
      }
    }
    for (const s of t.roads) if (s.id < r.id) s.pts.forEach((o, j) => { if (Math.hypot(o[0] - p[0], o[1] - p[1]) < 2 * ROAD) { const known = (r.parent === s.id && r.s[i] < 3.5) || (r.parent === s.parent && r.s[i] < 3.5 && s.s[j] < 3.5); if (!known) say('unknown crossing', `${r.kind} ${s.kind}`); else if (Math.abs(s.y[j] - r.y[i]) > 0.5) say('step at junction', (s.y[j] - r.y[i]).toFixed(2)); } });
  });
  for (const [tx, , tz, size, , land] of t.trees) if (!land) for (let a = 0; a < 8; a++) { const x = tx + Math.cos(a * 0.785) * size * 0.75, z = tz + Math.sin(a * 0.785) * size * 0.75, o = cell.get(Math.floor(z / C) * W + Math.floor(x / C)); if (o != null) say('tree in building', ''); }
  return bad;
}
const inside = (c, x, z) => Math.abs((x - c.x) * c.ux + (z - c.z) * c.uz) < c.w / 2 - 0.03 && Math.abs(-(x - c.x) * c.uz + (z - c.z) * c.ux) < c.d / 2 - 0.03;
