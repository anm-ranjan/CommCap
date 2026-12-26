// A share market with 300 households of different risk appetite, 150 years in quarters. Made-up numbers.
// Appetite falls after a crash and slowly returns; households young enough to forget return faster. Run: node market.mjs
const G = +process.argv[2] || 200;
const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function run({ bold, loans, tax, backstop }, seed) {
  const r = rng(seed), n = () => r() + r() + r() + r() + r() + r() - 3, H = 300;
  const risk = Array.from({ length: H }, () => Math.max(0, Math.min(1, bold + .22 * n()))), mood = Array(H).fill(1);
  const cash = Array.from({ length: H }, () => Math.exp(.6 * n()) * 10), wealth = cash.slice();
  let F = 1, P = 1, trend = 0, peak = 1, crashes = 0, worst = 0, cool = 0, rich = 0; const hist = [];
  for (let q = 0; q < 600; q++) {
    F *= 1 + .004 + .012 * n();
    // Chasers buy what has just risen; tax on quick gains makes chasing less worthwhile. Loans multiply it.
    let chase = 0; for (let i = 0; i < H; i++) chase += risk[i] * mood[i]; chase /= H;
    const push = 2.1 * chase * (1 + loans) * (1 - tax * .6) * trend, pull = .06 * Math.log(F / P);
    let step = push + pull + .025 * n(); if (loans && step < -.08) step *= 1 + .6 * loans; // forced sales when loans are called in
    if (backstop && step < -.05) step = -.05 + (step + .05) * .3;
    step = Math.max(-.45, Math.min(.25, step)); P *= Math.exp(step); trend = .7 * trend + .3 * step;
    hist.push(P); const top = Math.max(...hist.slice(-12)), fall = 1 - P / top; worst = Math.max(worst, fall); cool--;
    const crash = fall > .35 && cool <= 0; if (crash) { crashes++; cool = 20; }
    for (let i = 0; i < H; i++) { mood[i] += (1.0 - mood[i]) * .02; if (crash) mood[i] *= .55; const s = risk[i] * mood[i]; wealth[i] = wealth[i] * (1 + s * (Math.exp(step) - 1 + .008) * (step > 0 ? 1 - tax * .5 : 1)) + .1; }
  }
  const w = wealth.slice().sort((a, b) => b - a), sum = w.reduce((a, b) => a + b); rich = w.slice(0, H / 10).reduce((a, b) => a + b) / sum;
  return { crashes, worst, rich };
}
const cases = {
  'cautious people': { bold: .25, loans: 0, tax: 0 }, 'bold people': { bold: .6, loans: 0, tax: 0 },
  'bold people buying with loans': { bold: .6, loans: .4, tax: 0 }, 'the same, 30% tax on gains': { bold: .6, loans: .4, tax: .3 },
  'the same, no loans allowed, 30% tax': { bold: .6, loans: 0, tax: .3 }, 'state buys in every fall': { bold: .6, loans: .4, tax: 0, backstop: 1 },
};
for (const [k, c] of Object.entries(cases)) { const t = [0, 0, 0]; for (let i = 0; i < G; i++) { const x = run(c, i * 101 + 7); t[0] += x.crashes; t[1] += x.worst; t[2] += x.rich; }
  console.log(k.padEnd(38), 'crashes in 150 years', (t[0] / G).toFixed(1).padStart(5), '| worst fall', (100 * t[1] / G).toFixed(0) + '%', '| richest 10% own', (100 * t[2] / G).toFixed(0) + '%'); }
