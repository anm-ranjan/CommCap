// Players for the communist side: fixed recipes, and one who looks ahead and adapts.
// Usage: node tools/planner.mjs [part] [parts] [calm|normal|stormy] [towns]
import { campaign } from './campaign.mjs'; import { makeTown } from '../js/town.js'; import { SEEDS } from '../js/seeds.js'; import * as R from '../js/rules.js'; import { hands, exists, room, idleCash, shopsLack, TARGETED } from '../js/planned.js'; import { wanting } from '../js/wants.js'; import { trained, wanted } from '../js/learning.js';
const B = (plan, d) => ({ t: 'build', plan, bid: 'state', d }), P = (k, v) => ({ t: 'policy', k, v });
const base = [B('bridge'), B('flats', 'quarry'), B('looms'), B('clinic', 'quarry'), B('school', 'quarry'), B('flats', 'old'), B('park', 'quarry'), B('hall'), B('park', 'harbour'), B('park', 'old'), B('looms'), B('flats', 'harbour'), B('flats', 'quarry'), B('vocational'), B('looms'), B('flats', 'quarry'), B('clinic', 'harbour'), B('school', 'harbour')];
const RF = k => ({ t: 'reform', k }), MV = (from, to, n) => ({ t: 'move', from, to, n });
export const RECIPES = {
  'do nothing': { first: [], build: [] },
  'just build': { first: [], build: base },
  'please the party': { first: [P('perks', 90), ...TARGETED.slice(0, 3).map(k => ({ t: 'target', k, v: 130 }))], build: base },
  'cheap everything': { first: [P('foodPrice', 5), P('clothPrice', 5), P('rentPrice', 2), P('wage', 38)], build: base, print: 1 },
  'all reforms at once': { first: [], reforms: ['plots', 'shops', 'councils', 'press'], build: base },
  'more farmers and weavers, then build': { first: [MV('port', 'farm', 14), MV('kiln', 'mill', 12)], build: base },
  'more farmers, plots, build': { first: [MV('port', 'farm', 12), MV('kiln', 'farm', 12)], reforms: ['plots'], build: base },
  'grain and dear cloth': { first: [P('grain', 200), P('clothPrice', 13)], reforms: ['plots', 'shops'], build: base },
};
const supply = S => { for (const [good, need] of [['timber', 90], ['machines', 8]]) { if (S.goods[good] >= need || S.deals.some(d => d.good === good)) continue; for (const who in R.PARTNERS) if (S.sells[who].includes(good)) for (const offer of ['bricks', 'cloth', 'furniture', 'engines', 'fish', 'premium']) if (!S.deals.some(d => d.good === good) && !(offer === 'cloth' && S.queue.cloth > 0.1)) R.act(S, { t: 'deal', who, good, size: R.SIZES[good][0], offer }); }
  for (const k in S.wear || {}) if (S.wear[k] < 62 && exists(S, k)) { if (S.goods.machines < 2 && !R.ordered(S, 'machines')) R.act(S, { t: 'buy', g: 'machines', n: 2 }); R.act(S, { t: 'repair', k }); }
  if (S.money.state > 9000) for (const p of S.projects) if (p.wait && p.wait !== 'money') for (const [g, n] of Object.entries(R.shortfall(S, p))) R.act(S, { t: 'buy', g, n }); };
export function recipe(c, seed, town, pace, answer = 0) {
  const S = R.newGame(town, seed, pace, 'plan'), todo = c.build.slice(), ref = (c.reforms || []).slice(); for (const a of c.first) R.act(S, a);
  while (!S.over) { if (S.ask) R.act(S, { t: 'answer', id: S.ask.id, v: Math.min(answer, R.ASKS[S.ask.id].opts.length - 1) }); if (S.week % 4 === 0) { supply(S); if (c.print && S.money.state < 3000) R.act(S, { t: 'print', n: 10000 }); if (ref.length && !R.act(S, RF(ref[0]))) ref.shift(); if (todo.length && S.projects.length < 3 && S.money.state > 5000 && (!R.act(S, todo[0]) || S.week > 340)) todo.shift(); } R.step(S); const e = R.audit(S); if (e.length) throw new Error(S.week + ' ' + e); }
  return S;
}
const copy = S => structuredClone({ ...S, hist: [], log: [], news: [] }), look = (S, a, w) => { const T = copy(S); if (a && R.act(T, a)) return -1e9; for (let i = 0; i < w && !T.over; i++) R.step(T); return 0.7 * R.approval(T) + 0.3 * T.party + Math.min(0, T.money.state) / 1500 + Math.min(20000, T.money.state) / 5000 - T.tired * 10 + Math.min(0, T.fx - 4000) / 700 + Math.min(12000, T.fx) / 6000; };
/** Tries each order a little ahead on a copy and takes the best, like a careful player with the inspectors' figures */
export function adaptPlan(seed, town, pace = 'normal', watch, terms = 1) {
  const S = R.newGame(town, seed, pace, 'plan');
  while (!S.over || (S.term < terms && !R.act(S, { t: 'continue' }))) {
    if (campaign(S)) { R.step(S); const e = R.audit(S); if (e.length) throw new Error(S.week + ' ' + e); watch?.(S); continue; }
    if (S.ask) { const id = S.ask.id, o = R.ASKS[id].opts.map((_, v) => [look(S, { t: 'answer', id, v }, 40), v]).sort((a, b) => b[0] - a[0]); R.act(S, { t: 'answer', id, v: o[0][1] }); }
    if (S.week % 4 === 0) supply(S);
    if (S.closed && S.week % 24 === 0) R.act(S, { t: 'border' }); // the first remedy the screen shows for a closed border
    // Signs for cheap tea once people want it, and gives idle hands a place: first in the factories, then in a new hall
    if (S.week % 8 === 4 && wanting(S).tea > 120 && !S.deals.some(d => d.good === 'tea')) for (const who in R.PARTNERS) if (S.sells[who].includes('tea') && !S.deals.some(d => d.who === who)) for (const size of [240, 120, 60]) for (const offer of ['bricks', 'furniture', 'engines', 'fish', 'appliances', 'cloth', 'premium']) if (!S.deals.some(d => d.good === 'tea')) R.act(S, { t: 'deal', who, good: 'tea', size, offer });
    if (S.week % 8 === 5) { const w = hands(S), over = ['kiln', 'mill', 'port', 'build'].map(k => [w[k] - room(S, k), k]).sort((a, b) => b[0] - a[0])[0]; if (over[0] > 2) { const to = [...S.firms.map(f => f.k), 'farm', 'service'].find(k => exists(S, k) && w[k] < room(S, k)); if (to) R.act(S, MV(over[1], to, Math.min(over[0], room(S, to) - w[to]))); else if (S.money.state > 20000 && S.fx > 9000) { const f = S.firms.find(f => f.size < 4 && !f.grow); if (f) R.act(S, { t: 'found', k: f.k }); } } }
    // places in homes for the old, once pensioners have lost their homes or families wait for one
    if (S.week % 12 === 6 && S.households && (S.policy.oldplaces || S.households.list.some(h => h.group === 'tomas' && (h.home == null || h.with) || h.home == null))) { const n = S.households.list.filter(h => h.care === 1).length, o = (S.money.state < 2000 ? [0, n] : [0, n, n + 5, n + 15]).filter(v => v <= 60).map(v => [look(S, { t: 'policy', k: 'oldplaces', v }, 48), v]).sort((a, b) => b[0] - a[0]); R.act(S, { t: 'policy', k: 'oldplaces', v: o[0][1] }); }
    if (S.week % 8 === 1) { const h = hands(S), c = [null], p = S.policy; for (const [k, st] of [['wage', 3], ['foodPrice', 1], ['clothPrice', 2], ['rentPrice', 1], ['grain', 50], ['perks', 20], ['treats', 20], ['wares', 20], ['spread', 15], ['upkeep', 20], ['pension', 20], ['spirits', 2], ['patrol', 25], ['allot', 1]]) for (const d of [-1, 1]) c.push(P(k, p[k] + d * st));
      const big = Object.keys(h).filter(k => h[k] > 14).sort((a, b) => h[b] - h[a]); for (const from of big) for (const to of ['farm', 'mill', 'build', ...S.firms.map(f => f.k)]) if (from !== to && exists(S, to)) c.push(MV(from, to, 8)); for (const k of ['plots', 'shops', 'councils', 'press']) c.push(RF(k)); for (const k of ['farm', 'mill']) for (const d of [-10, 10]) c.push({ t: 'target', k, v: S.target[k] + d }); if (S.closed) c.push({ t: 'border' }); c.push({ t: 'export', g: 'cloth', v: !S.sell.cloth });
      const o = c.map(a => [look(S, a, 30), a]).sort((a, b) => b[0] - a[0]); if (o[0][1]) R.act(S, o[0][1]); for (const k in S.bosses) if (S.bosses[k].skill < 0.95 && S.week > 12) R.act(S, { t: 'boss', k }); }
    if (S.week % 6 === 0 && S.projects.length < 3 && S.money.state > 6000) { const c = []; for (const plan in R.PLANS) for (const d of R.PLANS[plan].where ? Object.keys(R.DISTRICTS) : [undefined]) { if (R.site(S, plan, d) == null) continue; let v = 0; if (plan === 'looms') v = S.mill.level < Math.min(6, Math.floor(S.week / 90) + 1) ? 2500 : 0; else if (plan === 'dredge') v = R.signs(S).some(x => x.id === 'flood') ? 3000 : 250; else if (plan === 'vocational') v = 300 + 100 * Math.max(0, wanted(S) - trained(S)); else if (plan === 'land') v = 100 * Math.max(0, R.population(S) + (S.young || 0) / 2 - R.homes(S)); else if (plan === 'centre') v = S.households ? 60 * S.households.list.filter(h => h.worn > 25 && (h.home != null ? S.lots[h.home].d : h.camp) === d).length : 0; else { const f = R.preview(plan, d); for (const g of S.groups) v += R.whatIf(S, g, f) * g.n; if (plan === 'bridge') v += 6000; } if (S.projects.some(q => q.plan === plan)) v *= 0.3; c.push([v / R.PLANS[plan].cost, B(plan, d), v]); } c.sort((a, b) => b[0] - a[0]); if (c[0] && c[0][2] > 200) R.act(S, c[0][1]); }
    // The screen's way out when wages are only partly paid: print a little, wait, and look again
    if (S.week % 16 === 3 && S.money.state < -2500) R.act(S, { t: 'print', n: 10000 });
    // Does what the screen proposes against useless savings, missing canteens and routine
    if (S.week % 24 === 9) { const h = S.policy.home, v = S.fx < 5000 ? h - 25 : idleCash(S) > 0.05 && S.fx > 8000 ? h + 25 : h; if (v !== h) R.act(S, P('home', Math.max(0, Math.min(100, v)))); if (S.stale > 0.1 && S.policy.spread < 40) R.act(S, P('spread', 40));
      const w = hands(S), want = Math.round(R.population(S) * 0.055); if (w.service < want) for (const from of ['port', 'kiln', 'farm', 'mill']) if (w[from] > 34 && !R.act(S, MV(from, 'service', Math.min(10, want - w.service)))) break; }
    if (S.week % 12 === 5 && S.week > 90 && S.money.state > (idleCash(S) > 0.12 && !S.firms.length ? 13500 : 26000) && S.goods.machines >= 2) for (const k of ['engines', 'appliances', 'furniture', 'cannery']) if (!S.firms.some(f => f.k === k) && !R.act(S, { t: 'found', k })) break;
    // Too few people hand out the goods: the card in Today says so, and names the number
    if (S.week % 8 === 3 && shopsLack(S) > 0) { const w = hands(S), n = shopsLack(S), from = ['port', 'kiln', 'farm', 'mill', 'build', 'service'].filter(k => w[k] - n > 14).sort((a, b) => w[b] - w[a])[0]; if (from) R.act(S, MV(from, 'shop', n)); }
    R.step(S); const e = R.audit(S); if (e.length) throw new Error(S.week + ' ' + e); watch?.(S);
  }
  return S;
}
if (process.argv[1]?.endsWith('planner.mjs')) {
  const part = +process.argv[2] || 0, parts = +process.argv[3] || 1, pace = process.argv[4] || 'normal', N = +process.argv[5] || 8, list = SEEDS.slice(0, N).map(s => [s, makeTown(s)]), line = (n, l) => console.log(JSON.stringify({ n, mean: Math.round(l.reduce((t, S) => t + S.over.votes, 0) / l.length), wins: l.filter(S => S.over.won).length, v: l.map(S => S.over.votes + (S.over.rising ? '!' : '')) }));
  let i = 0; for (const [n, c] of Object.entries(RECIPES)) for (const a of [0, 1, 2]) if (i++ % parts === part) line(`${n}, answer ${a + 1}`, list.map(([s, t]) => recipe(c, s, t, pace, a)));
  line('adapting player', list.filter((_, k) => k % parts === part).map(([s, t]) => adaptPlan(s, t, pace)));
}
