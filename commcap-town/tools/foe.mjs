// Can the opponent govern, and can you come back? You govern the first term with a fixed plan, badly enough to lose, then sit in opposition.
// Usage: node tools/foe.mjs <market|plan> [first town] [towns]
import { makeTown } from '../js/town.js'; import { SEEDS } from '../js/seeds.js'; import * as R from '../js/rules.js'; import { campaign } from './campaign.mjs'; import { FOES } from '../js/politics.js';
const side = process.argv[2] || 'market', from = +process.argv[3] || 0, n = +process.argv[4] || 4;
for (const seed of SEEDS.slice(from, from + n)) for (const k in FOES) { if (FOES[k].side !== side) continue;
  for (const active of [false, true]) {
    const S = R.newGame(makeTown(seed), seed, 'normal', side); S.foe.k = k;
    const B = (plan, d) => ({ t: 'build', plan, bid: side === 'plan' ? 'state' : 'solid', d }), todo = [B('bridge'), B('flats', 'quarry'), B('looms'), B('clinic', 'quarry'), B('school', 'quarry'), B('flats', 'old')];
    while (!S.over) { if (S.week % 4 === 0) { for (const g of ['timber', 'machines']) if (S.goods[g] < 6) R.act(S, { t: 'buy', g, n: g === 'timber' ? 12 : 2 }); if (todo.length && S.projects.length < 2 && !R.act(S, todo[0])) todo.shift(); if (side === 'plan' && S.week === 12) { R.act(S, { t: 'move', from: 'port', to: 'farm', n: 12 }); R.act(S, { t: 'policy', k: 'grain', v: 180 }); } } if (S.ask) R.act(S, { t: 'answer', id: S.ask.id, v: 0 }); R.step(S); }
    const first = S.over.votes; if (S.over.won || R.act(S, { t: 'continue' })) { console.log(side, seed, k, 'first term', first, S.over?.rising ? 'uprising' : 'won'); break; }
    const a0 = Math.round(R.approval(S)), m0 = S.money.state, w0 = S.week; let low = m0, back = null;
    while (!S.over && back == null) { if (active) campaign(S); if (!S.foe.power) { back = S.week - w0; break; } R.step(S); low = Math.min(low, S.money.state); const e = R.audit(S); if (e.length) throw new Error(e); if (!S.foe.power && !S.over) { back = S.week - w0; } }
    console.log(JSON.stringify({ side, seed, k, first, active, back, you: S.over?.votes ?? null, approval: [a0, Math.round(R.approval(S))], money: [m0, low, S.money.state], debt: R.debt(S), built: S.lots.filter(l => l.on > 1).length, party: S.party && Math.round(S.party), done: [...new Set(S.foe.done.map(d => d.text))].slice(0, 5) }));
  } }
