// Is a purely random resource map playable? Run: node resource-maps.mjs
import fs from 'fs';
const T = JSON.parse(fs.readFileSync(new URL('../commcap/data/territories.json', import.meta.url))).territories;
const R = ['grain land', 'fibre', 'timber', 'stone', 'iron', 'coal', 'oil', 'copper', 'rare metals'], N = 20000;
let s = 7; const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const draw = () => T.map(() => new Set(R.filter(() => rnd() < 1 / 3))); // each deposit in a third of territories on average
const checks = {
  'a resource found in fewer than 3 territories': m => R.some(r => m.filter(x => x.has(r)).length < 3),
  'a territory with nothing to sell': m => m.some(x => x.size === 0),
  'a homeland with neither grain land nor 3 deposits': m => m.some((x, i) => T[i].major && !x.has('grain land') && x.size < 3),
  'homelands of one side 3+ deposits richer': m => { const c = k => m.reduce((a, x, i) => a + (T[i].major === k ? x.size : 0), 0); return Math.abs(c('cap') - c('com')) >= 3; },
  'a territory that needs nothing (6+ deposits)': m => m.some(x => x.size >= 6),
};
const hit = {}; let bad = 0;
for (let i = 0; i < N; i++) { const m = draw(); let b = false; for (const k in checks) if (checks[k](m)) { hit[k] = (hit[k] || 0) + 1; b = true; } if (b) bad++; }
for (const k in hit) console.log((100 * hit[k] / N).toFixed(0) + '%', k);
console.log((100 * bad / N).toFixed(1) + '% of random maps break at least one rule; keep drawing until one passes takes', (N / (N - bad)).toFixed(0), 'draws on average');
