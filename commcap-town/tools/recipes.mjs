// Is there one recipe that always wins? Plays many fixed recipes, then a player who looks and adapts.
// Usage: node tools/recipes.mjs [recipes] [part] [parts] [calm|normal|stormy]
import { campaign } from './campaign.mjs'; import { promised } from '../js/firms.js'; import { makeTown } from '../js/town.js'; import { SEEDS } from '../js/seeds.js'; import * as R from '../js/rules.js';
const PACE = process.argv[5] || 'normal';
const N = +process.argv[2] || 40, part = +process.argv[3] || 0, parts = +process.argv[4] || 1, towns = SEEDS.slice(0, 10).map(s => [s, makeTown(s)]);
const B = (plan, d, bid = 'solid') => ({ t: 'build', plan, bid, d });
const tommie = { name: 'your recipe: 10% tariff, sell cloth, keep building', tariff: 10, tax: 20, upkeep: 100, pension: 100, deals: [['norrhaven', 6, 'cloth'], ['haelin', 1, 'premium'], ['maluwa', 12, 'access10']], order: [B('bridge'), B('flats', 'quarry'), B('looms'), B('clinic', 'quarry'), B('school', 'quarry'), B('park', 'quarry'), B('park', 'harbour'), B('park', 'old'), B('hall'), B('flats', 'quarry'), B('vocational'), B('looms'), B('flats', 'old'), B('school', 'harbour')], answers: 0 };
const list = [tommie, ...[1, 2].map(a => ({ ...tommie, name: `your recipe, always answer ${a + 1}`, answers: a })), { ...tommie, name: 'high tariff', tariff: 60, deals: [['norrhaven', 6, 'cloth'], ['haelin', 1, 'premium']] }];
for (const lender of ['bank', 'bonds', 'fund']) for (const c of [tommie, list[2], list[3]]) list.push({ ...c, name: c.name + ', borrow from ' + lender, lender });
for (const c of list.slice(0, 13)) if (/fund|bank/.test(c.name) || !c.lender) list.push({ ...c, name: c.name + ', always invite firms', firms: ['furniture', 'cannery'] });
for (const c of list.slice(0, 23)) if (!/bonds|answer 2/.test(c.name)) list.push({ ...c, name: c.name + ', buys what is missing', buys: true });
let r = 77; const rnd = n => (r = (r * 1103515245 + 12345) % 2147483648) % n, pick = a => a[rnd(a.length)];
while (list.length < N) { const o = tommie.order.concat([B('dredge'), B('looms'), B('clinic', 'harbour'), B('flats', 'harbour')]); const head = o.shift(); for (let i = o.length - 1; i; i--) { const j = rnd(i + 1); [o[i], o[j]] = [o[j], o[i]]; } list.push({ name: 'random ' + list.length, tariff: pick([10, 30, 60]), tax: pick([16, 20, 24]), upkeep: pick([80, 100, 120]), pension: pick([90, 110, 130]), answers: rnd(3), deals: [['norrhaven', 6, pick(['cloth', 'premium'])], ['haelin', 1, 'premium'], ['umbeya', 120, pick(['bricks', 'premium'])], ['maluwa', 12, pick(['access10', 'access30', 'premium'])]].filter(() => rnd(4)), order: [head, ...o] }); }
const buyMissing = S => { for (const p of S.projects) if (p.wait && p.wait !== 'money') for (const [g, n] of Object.entries(R.shortfall(S, p))) R.act(S, { t: 'buy', g, n }); };
export function recipe(c, seed, town) {
  const S = R.newGame(town, seed, PACE), todo = c.order.slice(); for (const k of ['tariff', 'tax', 'upkeep', 'pension']) R.act(S, { t: 'policy', k, v: c[k] });
  while (!S.over) { if (c.lender && S.money.state < 5000 && S.week < 320) { const z = R.LENDERS[c.lender].sizes; R.act(S, { t: 'borrow', who: c.lender, size: z[Math.min(1, z.length - 1)][0] }); } if (c.buys && S.week % 4 === 1) buyMissing(S); if (c.firms && S.week % 6 === 0) for (const k of c.firms) R.act(S, { t: 'invite', k, pull: 'free' }); if (S.ask) R.act(S, { t: 'answer', id: S.ask.id, v: Math.min(c.answers, R.ASKS[S.ask.id].opts.length - 1) }); if (S.week % 4 === 0) { for (const [who, size, offer] of c.deals) if (!S.deals.some(d => d.who === who)) R.act(S, { t: 'deal', who, size, offer }); if (todo.length && S.projects.length < 3 && S.money.state > 4000 && (!R.act(S, todo[0]) || S.week > 340)) todo.shift(); } R.step(S); const e = R.audit(S); if (e.length) throw new Error(S.week + ' ' + e); }
  return S;
}
const copy = S => structuredClone({ ...S, hist: [], log: [], news: [] }), look = (S, a, w) => { const T = copy(S); if (a && R.act(T, a)) return -1e9; for (let i = 0; i < w && !T.over; i++) R.step(T); return R.approval(T) + Math.min(0, T.money.state) / 4000 + Math.min(15000, T.money.state) / 9000; };
/** Looks at the people, tries each option a little ahead and takes the best. Knows nothing a player cannot see or try. */
export function adapt(seed, town, watch, pace = PACE, terms = 1, lender = null) {
  const S = R.newGame(town, seed, pace);
  while (!S.over || (S.term < terms && !R.act(S, { t: 'continue' }))) {
    if (campaign(S)) { R.step(S); const e = R.audit(S); if (e.length) throw new Error(S.week + ' ' + e); watch?.(S); continue; }
    if (S.ask) { const id = S.ask.id, o = R.ASKS[id].opts.map((_, v) => [look(S, { t: 'answer', id, v }, 45), v]).sort((a, b) => b[0] - a[0]); R.act(S, { t: 'answer', id, v: o[0][1] }); }
    if (lender && S.week > 20 && S.week % 6 === 0 && S.money.state < 9000 && S.week < 320 * terms) { const z = R.LENDERS[lender].sizes; R.act(S, { t: 'borrow', who: lender, size: z[Math.min(1, z.length - 1)][0] }); }
    if (lender === 'fund') for (const l of S.loans) for (const o of l.open) if (o.c && !R.meets(S, o.c)) { if (o.c.k === 'build') { if (!S.projects.some(p => p.plan === o.c.plan && p.d === o.c.d)) R.act(S, { t: 'build', plan: o.c.plan, bid: 'solid', d: o.c.d }); } else if (l.open[0] === o) R.act(S, { t: 'policy', k: o.c.k, v: o.c.max ?? o.c.min }); }
    if (S.week % 6 === 0) {
      const supply = (good, need) => { if (S.goods[good] >= need || S.deals.some(d => d.good === good)) return; const c = []; for (const who in R.PARTNERS) if (S.sells[who].includes(good) && !S.deals.some(d => d.who === who)) for (const offer of ['cloth', 'bricks', 'fish', 'furniture', 'engines', 'premium', 'access30']) for (const size of [R.SIZES[good][good === 'timber' && S.firms.some(f => f.k === 'furniture') ? 1 : 0]]) if (R.judge(S, who, size, offer, good).ok) c.push([R.quote(S, who, good) * (offer === 'premium' ? 1.25 : offer === 'access30' ? 1.3 : 0.9), { t: 'deal', who, good, size, offer }]); c.sort((a, b) => a[0] - b[0]); if (c[0]) R.act(S, c[0][1]); };
      supply('timber', 90); supply('machines', 8); supply('food', 1500); if (S.money.state > 9000) buyMissing(S);
      if (S.projects.length < 3 && S.money.state > 7000 && S.projects.reduce((t, p) => t + p.parts.slice(p.paid).reduce((a, b) => a + b, 0), 0) < S.money.state + 9000) { const c = []; for (const plan in R.PLANS) for (const d of R.PLANS[plan].where ? Object.keys(R.DISTRICTS) : [undefined]) { const lot = R.site(S, plan, d); if (lot == null) continue; let v = 0; if (plan === 'looms') v = S.mill.level < Math.min(6, Math.floor(S.week / 110) + 1) ? 900 : 0; else if (plan === 'dredge') v = S.news.some(n => S.week - n.w < 40 && /river stands/.test(n.text)) ? 3000 : 250; else if (plan === 'vocational') v = 300; else { const f = R.preview(plan, d); for (const g of S.groups) v += R.whatIf(S, g, f) * g.n; if (plan === 'bridge') v += 6000; } if (S.projects.some(p => p.plan === plan)) v *= 0.3; c.push([v / (R.PLANS[plan].cost + 60 * R.PLANS[plan].staff), { t: 'build', plan, bid: 'solid', d }, v]); } c.sort((a, b) => b[0] - a[0]); if (c[0] && c[0][2] > 200) R.act(S, c[0][1]); }
    }
    if (S.week % 4 === 2) for (const g in R.PRODUCTS) { const d = S.px[g].d, v = g === 'cloth' ? R.worldPrice(S, g) > S.mill.price * 1.05 : d > 0.85; if (S.sell[g] !== v) R.act(S, { t: 'export', g, v }); if (g !== 'cloth' && d > 1.25 && R.spare(S, g) > 10) R.act(S, { t: 'sellall', g }); }
    if (S.week % 6 === 1) for (const f of S.firms) if (S.week - f.born > 110) { const n = R.RENEW * f.size, lack = n - S.goods.machines - R.ordered(S, 'machines'); if (S.goods.machines >= n) R.act(S, { t: 'renew', k: f.k }); else if (lack > 0 && S.money.state > 14000) R.act(S, { t: 'buy', g: 'machines', n: lack }); }
    // a worried firm needs orders: a small deal for whatever a partner sells
    if (S.week % 6 === 5) for (const f of S.firms) if (f.mood < 48 && promised(S, f) < 0.5) { const give = R.makes(f.k); find: for (const who in R.PARTNERS) if (S.likes[who].includes(give) && !S.deals.some(d => d.who === who)) for (const good of S.sells[who]) if (!R.act(S, { t: 'deal', who, good, size: R.SIZES[good][0], offer: give })) break find; }
    if (S.week === 8) R.act(S, { t: 'policy', k: 'stalls', v: 1 }); if (S.week % 24 === 10 && S.money.state > 8000) { if (!S.law) R.act(S, { t: 'law' }); else if (S.mono > 0.35) R.act(S, { t: 'sue' }); }
    if (S.week % 6 === 3 && R.jobless(S) > 12) for (const k of ['engines', 'furniture', 'cannery']) { const pull = ['none', 'free'].find(x => R.courts(S, k, x).ok); if (pull) { R.act(S, { t: 'invite', k, pull }); break; } }
    if (S.week % 48 === 4) for (const [k, step] of [['tax', 2], ['pension', 20], ['tariff', 20], ['upkeep', 20], ['reserve', 10], ['tarFood', 15], ['tarGoods', 15]]) { if (S.loans.some(l => l.kept.some(c => c.k === k))) continue; const v = S.policy[k], o = [v, v - step, v + step].filter(x => !S.deals.some(d => d.cap != null && R.FEELS[d.who] === k && x > d.cap)).map(x => [look(S, { t: 'policy', k, v: x }, 60), x]).sort((a, b) => b[0] - a[0]); if (o[0][1] !== v) R.act(S, { t: 'policy', k, v: o[0][1] }); }
    R.step(S); const e = R.audit(S); if (e.length) throw new Error(S.week + ' ' + e); watch?.(S);
  }
  return S;
}
if (process.argv[1]?.endsWith('recipes.mjs')) {
  const line = (n, v) => console.log(JSON.stringify({ n, mean: Math.round(v.reduce((a, b) => a + b) / v.length), wins: v.filter(x => x >= 50).length, v }));
  list.forEach((c, i) => { if (i % parts === part) line(c.name, towns.map(([s, t]) => recipe(c, s, t).over.votes)); });
  if (part === 0) line('adapting player', towns.slice(0, 5).map(([s, t]) => adapt(s, t).over.votes)); if (part === 1 % parts) line('adapting player', towns.slice(5).map(([s, t]) => adapt(s, t).over.votes));
}
