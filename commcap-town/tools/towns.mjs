// Grows many towns without graphics and counts every fault. Usage: node tools/towns.mjs 250 1   (how many, first start number)
import { makeTown } from '../js/town.js'; import { inspect } from '../js/check.js';
const n = +process.argv[2] || 100, from = +process.argv[3] || 1, why = {}, faults = {}, first = {}; let draws = 0, worst = 0, broken = 0, lots = 0, t0 = Date.now();
for (let s = from; s < from + n; s++) { const t = makeTown(s, w => (why[w] = (why[w] || 0) + 1)); draws += t.draws; worst = Math.max(worst, t.draws); lots += t.lots.length; const b = inspect(t); if (b.length) broken++; for (const f of b) { faults[f.k] = (faults[f.k] || 0) + 1; first[f.k] ??= `town ${s}: ${f.d}`; } }
console.log({ towns: n, broken, faults, first, meanDraws: draws / n, worst, meanLots: lots / n, ms: (Date.now() - t0) / n, rejected: Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 12) });
// The inspector must also find faults when there are some: damage a good town on purpose.
if (from === 1) {
  const t = makeTown(1), hit = (name, f) => { const c = structuredClone(t); f(c); console.log(inspect(c).length ? 'caught' : 'MISSED', name); };
  hit('house moved onto the road', c => { const b = c.lots.find(b => b.kind === 'cottage'), p = c.roads[b.road].pts[b.at]; b.x = p[0]; b.z = p[1]; });
  hit('two houses in one place', c => { const [a, b] = c.lots.filter(b => b.kind === 'cottage'); b.x = a.x + 0.8; b.z = a.z; });
  hit('house lifted off the ground', c => { c.lots[3].lo += 1; });
  hit('hill pushed through a road', c => { const [x, z] = c.roads[0].pts[20]; c.h[Math.round(z) * 129 + Math.round(x)] += 1; });
  hit('steep step in a road', c => { c.roads[1].y[12] += 0.4; });
}
