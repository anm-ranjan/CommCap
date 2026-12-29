// Can the opponent govern, and can you come back?
// lost: you govern the first term with a fixed plan, badly enough to lose. handed: a careful player governs it, and then the opponent gets the town whatever the vote was.
// Alone it plays the old JavaScript rules, with core/tests/tools.mjs the rules of the game.
// Usage: node tools/foe.mjs <market|plan> [first town] [towns] [lost|handed] [cutter|spender|hard|reform]
import { makeTown } from '../js/town.js'; import { SEEDS } from '../js/seeds.js'; import * as R from '../js/rules.js'; import { campaign } from './campaign.mjs'; import { FOES } from '../js/politics.js'; import { adapt } from './recipes.mjs'; import { adaptPlan } from './planner.mjs';
const side = process.argv[2] || 'market', from = +process.argv[3] || 0, n = +process.argv[4] || 4, how = process.argv[5] || 'lost';
/** What one can see of the town */
const view = S => { const H = S.households?.list || [], on = f => S.lots.filter(l => l.on && f(l)).length; return { life: Math.round(R.approval(S)), money: S.money.state, debt: R.debt(S), out: Math.round(R.jobless(S)), pop: R.population(S), homes: R.homes(S), homeless: H.filter(h => h.home == null).length, areas: new Set(S.lots.filter(l => l.land && l.kind !== 'taken').map(l => l.d)).size, onLand: on(l => l.land), lines: Object.keys(S.lines || {}).length, trained: Math.round(S.learn.adults.trade), party: S.party && Math.round(S.party) }; };
function first(seed, k) {
  if (how === 'handed') { const name = S => { if (S.week === 1) S.foe.k = k; }, S = side === 'plan' ? adaptPlan(seed, makeTown(seed), 'normal', name, 1) : adapt(seed, makeTown(seed), name, 'normal', 1); if (!S.over.rising) S.over.won = false; return S; }
  const S = R.newGame(makeTown(seed), seed, 'normal', side), B = (plan, d) => ({ t: 'build', plan, bid: side === 'plan' ? 'state' : 'solid', d }), todo = [B('bridge'), B('flats', 'quarry'), B('looms'), B('clinic', 'quarry'), B('school', 'quarry'), B('flats', 'old')]; S.foe.k = k;
  while (!S.over) { if (S.week % 4 === 0) { for (const g of ['timber', 'machines']) if (S.goods[g] < 6) R.act(S, { t: 'buy', g, n: g === 'timber' ? 12 : 2 }); if (todo.length && S.projects.length < 2 && !R.act(S, todo[0])) todo.shift(); if (side === 'plan' && S.week === 12) { R.act(S, { t: 'move', from: 'port', to: 'farm', n: 12 }); R.act(S, { t: 'policy', k: 'grain', v: 180 }); } } if (S.ask) R.act(S, { t: 'answer', id: S.ask.id, v: 0 }); R.step(S); }
  return S;
}
for (const seed of SEEDS.slice(from, from + n)) for (const k in FOES) { if (FOES[k].side !== side || (process.argv[6] && process.argv[6] !== k)) continue;
  const start = first(seed, k), votes = start.over.votes;
  if (start.over.won || R.act(start, { t: 'continue' })) { console.log(JSON.stringify({ side, seed, k, how, first: votes, ended: start.over?.rising ? 'uprising' : 'won' })); continue; }
  for (const active of [false, true]) {
    const S = structuredClone(start), w0 = S.week, before = view(S), years = [], orders = {}, seen = new Set(); let back = null, low = S.money.state;
    while (!S.over && back == null) {
      if (active) campaign(S);
      if (S.foe.power) { R.step(S); low = Math.min(low, S.money.state); const e = R.audit(S); if (e.length) throw new Error(e); for (const d of S.foe.done) { const id = d.w + d.text; if (!seen.has(id)) { seen.add(id); orders[d.text] = (orders[d.text] || 0) + 1; } } if ((S.week - w0) % 48 === 0) years.push(view(S)); }
      if (!S.foe.power && !S.over) back = S.week - w0;
    }
    console.log(JSON.stringify({ side, seed, k, how, first: votes, active, back, you: S.over?.votes ?? null, rising: !!S.over?.rising, before, after: view(S), low, orders, years }));
  } }
