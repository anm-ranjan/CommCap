// Which way of selling pays best? None should always win. One factory runs at full strength; only the way of selling differs.
// Usage: node tools/selling.mjs
import { makeTown } from '../js/town.js'; import * as R from '../js/rules.js';
const town = makeTown(7), ways = { 'every week on the market': () => {}, 'deal with a partner': S => { for (const who of ['maluwa', 'umbeya']) if (!S.deals.some(d => d.who === who)) S.deals.push({ who, good: 'timber', size: 0, offer: 'fish', price: 0, give: 'fish', amount: 40, cap: null, left: 24, ship: null }); }, 'wait for a good price': S => { const d = S.px.fish.d; R.act(S, { t: 'export', g: 'fish', v: d > 0.95 }); if (d > 1.2) R.act(S, { t: 'sellall', g: 'fish' }); }, 'sell only in a boom': S => { const d = S.px.fish.d; R.act(S, { t: 'export', g: 'fish', v: false }); if (d > 1.35) R.act(S, { t: 'sellall', g: 'fish' }); } };
const res = {}; for (const [n, f] of Object.entries(ways)) res[n] = [];
for (let seed = 1; seed <= 12; seed++) for (const [n, f] of Object.entries(ways)) {
  const S = R.newGame(town, seed, 'calm'), lot = S.lots.find(l => l.kind === 'works'); lot.on = 1; S.firms.push({ k: 'cannery', lot: lot.id, size: 1, want: 0, hands: 0, free: 0, low: 0, leaves: 0, grow: 0, rest: 0, stake: true, born: 0 });
  let got = 0; for (let i = 0; i < 240; i++) { S.ask = null; S.policy.upkeep = 130; for (const f of S.firms) { f.born = S.week; f.low = 0; } f(S); const o = S.stat.flows['Export duty'] || 0; R.step(S); const e = R.audit(S); if (e.length) throw e; got += Math.max(0, (S.stat.flows['Export duty'] || 0) - (S.week % 48 ? o : 0)); if (S.over) break; }
  res[n].push(Math.round(got * 10 / 1000));
}
const best = Object.keys(ways).map(n => [n, 0]); for (let i = 0; i < 12; i++) { const m = Object.keys(ways).map(n => res[n][i]); best[m.indexOf(Math.max(...m))][1]++; }
for (const [n, k] of best) console.log(n.padEnd(26), 'sold for, thousand crowns in five years:', String(Math.round(res[n].reduce((a, b) => a + b) / 12)).padStart(4), ' worst', Math.min(...res[n]), ' best', Math.max(...res[n]), ' won', k, 'of 12');
