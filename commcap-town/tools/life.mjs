// What moves in the town must match the numbers. 
// Usage: node tools/life.mjs market 0 (or plan, and a town from 0 to 29). Run the parts side by side.
import { makeTown, ROAD } from '../js/town.js';
import { SEEDS } from '../js/seeds.js';
import * as R from '../js/rules.js';
import { hands } from '../js/planned.js';
import { makeLife, crews, shares, UNIT, MOST } from '../js/life.js';
import { adapt } from './recipes.mjs';
import { adaptPlan } from './planner.mjs';

const side = process.argv[2] || 'market', i = +process.argv[3] || 0, terms = +process.argv[4] || 1, faults = {}, seen = {}, sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
const bad = (k, text) => { (faults[k] ??= { n: 0, text }).n++; };
const boxed = (b, f, m) => { const x = f.x - b.x, z = f.z - b.z; return Math.abs(x * b.ux + z * b.uz) < b.w / 2 - m && Math.abs(-x * b.uz + z * b.ux) < b.d / 2 - m; };
let slow = 0, frames = 0, time = 0, sync = 0, syncs = 0, most = 0, through = 0, looked = 0;

{
  const town = makeTown(SEEDS[i]), life = makeLife(town), name = `town ${i} ${side}`;
  const link = town.link, net = life.net, was = new Map();
  const watch = S => {
    const w = `${name} week ${S.week}`, before = JSON.stringify(S);
    let t = performance.now(); life.sync(S); sync += performance.now() - t; syncs++;
    // Numbers: every job of every group, within one figure
    const now = crews(S), unit = Math.max(UNIT, R.population(S) / MOST);
    for (const g of S.groups) {
      const mine = life.people.filter(f => f.g === g.id);
      if (sum(Object.values(now[g.id]), x => x) !== g.n) bad('crew total', `${w} ${g.id}: ${JSON.stringify(now[g.id])} is not ${g.n}`);
      if (Math.abs(mine.length - g.n / unit) > 1) bad('group size', `${w} ${g.id}: ${mine.length} figures for ${g.n}`);
      for (const k in now[g.id]) if (Math.abs(mine.filter(f => f.key === k).length * unit - now[g.id][k]) > unit * 1.6) bad('job size', `${w} ${g.id} ${k}: ${mine.filter(f => f.key === k).length} figures for ${now[g.id][k]}`);
    }
    if (side === 'plan') { const h = hands(structuredClone(S)), t = {}; for (const g in now) for (const k in now[g]) t[k] = (t[k] || 0) + now[g][k]; for (const k in h) if ((t[k] || 0) !== h[k]) bad('state hands', `${w} ${k}: ${t[k]} is not ${h[k]}`); }
    else { const out = sum(Object.values(now), x => x.out || 0); if (out !== R.jobless(S)) bad('jobless', `${w}: ${out} is not ${R.jobless(S)}`); }
    // Places: valid, on the road, never over a missing bridge, never faster than a tram
    const open = R.linked(S), dt = 1 / 30;
    for (let k = 0; k < 120; k++) {
      t = performance.now(); life.tick(dt * (k % 3 + 1)); const ms = performance.now() - t; time += ms; frames++; slow = Math.max(slow, ms);
      for (const f of [...life.people, ...life.carts]) {
        if (![f.x, f.y, f.z].every(Number.isFinite)) bad('position', `${w} ${f.g || f.id} ${f.mode}`);
        const p = was.get(f), id = `${w} ${f.g || f.id} ${f.key || ''} ${f.mode}`;
        if (p && k && Math.hypot(f.x - p[0], f.z - p[1]) > 0.75) bad('jump', `${id}: ${Math.hypot(f.x - p[0], f.z - p[1]).toFixed(2)} from ${p[2]}`);
        if (k === 60 || k === 119) {
          seen[f.key || 'cart'] = (seen[f.key || 'cart'] || 0) + !f.hide;
          if (f.mode === 'road') {
            const n = [f.node, f.next ?? f.node], a = n[0], b = n[1], l = Math.hypot(net.X[b] - net.X[a], net.Z[b] - net.Z[a]) || 1;
            if (Math.hypot(f.x - net.X[a], f.z - net.Z[a]) - l > ROAD + 0.7) bad('off the road', id);
            if (!open && n.some(q => net.deck.has(q))) bad('missing bridge', id);
          }
          if (!f.hide && f.mode === 'spot') { looked++; const b = town.lots.find(b => boxed(b, f, 0.3) && S.lots[b.id].on && b.id !== f.at.lot); if (b) { through++; bad('inside a building', `${id} in ${b.kind}`); } }
          if (f.mode === 'boat' && open) bad('boat', id);
        }
        was.set(f, [f.x, f.z, f.mode]);
      }
    }
    if (JSON.stringify(S) !== before) bad('state changed', w);
    most = Math.max(most, life.people.length);
  };
  let left = 0; const some = S => { if (S.week < 60 ? S.week % 2 === 0 : S.week % 11 === 0) { watch(S); left++; } else if (S.week % 3 === 0) life.sync(S); };
  const S = side === 'plan' ? adaptPlan(SEEDS[i], town, 'normal', some, terms) : adapt(SEEDS[i], town, some, 'normal', terms);
  console.log(name, 'weeks', S.week, 'looked at', left, 'figures', life.people.length, 'carts', life.carts.length, 'riders', life.riders(), 'waiting', life.lines.map(l => l.length).join('+'));
}
console.log('seen outside', Object.entries(seen).map(([k, n]) => `${k} ${n}`).join(', '));
console.log(`most figures ${most}. A frame takes ${(time / frames).toFixed(3)} ms, the slowest ${slow.toFixed(1)}. A week takes ${(sync / syncs).toFixed(2)} ms.`);
for (const [k, f] of Object.entries(faults)) console.log('FAULT', k, f.n, 'times. First:', f.text);
console.log(Object.keys(faults).length ? 'Faults found' : 'All checks pass');
if (Object.keys(faults).length) process.exitCode = 1;
