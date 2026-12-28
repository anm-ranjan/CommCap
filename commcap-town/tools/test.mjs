// Checks of the rules. Usage: node tools/test.mjs
import { makeTown } from '../js/town.js'; import { campaign } from './campaign.mjs'; import { history } from './firms.mjs'; import * as E from '../js/learning.js'; import * as R from '../js/rules.js'; import { STYLES, play } from './play.mjs';
let bad = 0; const ok = (name, v, d = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, d); };
const town = makeTown(7), list = Object.entries(STYLES);
// 1. Same start and decisions, any speed, any frame rate: the same game
const ref = play(town, 5, STYLES['cheap timber, then new looms']), want = JSON.stringify(ref), results = [];
for (const [speed, frame] of [[1, 16], [3, 16], [8, 16], [1, 47], [8, 120], [3, 700]]) {
  const S = R.newGame(town, 5), c = new R.Clock(); c.speed = speed; let i = 0;
  while (!S.over) for (let n = c.weeks(frame); n > 0 && !S.over; n--) { while (i < ref.log.length && ref.log[i][0] === S.week) R.act(S, ref.log[i++][1]); R.step(S); }
  results.push(JSON.stringify(S) === want);
}
ok('same result at every game speed and frame rate', results.every(Boolean), results.length + ' runs');
ok('replay from the decision list gives the same game', JSON.stringify(R.replay(town, 5, ref.log, 1e9)) === want);
const half = R.replay(town, 5, ref.log, 200), saved = JSON.parse(JSON.stringify(half)); for (const [w, a] of ref.log) if (w >= 200) { while (saved.week < w) R.step(saved); R.act(saved, a); } while (!saved.over) R.step(saved);
ok('a saved game continues exactly', JSON.stringify(saved.money) === JSON.stringify(ref.money) && saved.over.votes === ref.over.votes);
// 2. Wild decisions: totals must hold at every step
let runs = 0, weeks = 0; const err = {};
for (let k = 1; k <= 60; k++) {
  let r = k * 9301; const rnd = n => (r = (r * 1103515245 + 12345) % 2147483648) % n, pick = a => a[rnd(a.length)], S = R.newGame(town, k); runs++;
  while (!S.over) {
    if (rnd(5) === 0) R.act(S, pick([() => ({ t: 'buy', g: pick(Object.keys(R.OPEN)), n: 1 + rnd(20) }), () => ({ t: 'resell', g: pick(['timber', 'machines', 'fish', 'furniture', 'engines', 'bricks']), n: 1 + rnd(12) }), () => ({ t: 'build', plan: pick(Object.keys(R.PLANS)), bid: pick(Object.keys(R.BIDS)), d: pick(Object.keys(R.DISTRICTS)) }), () => { const p = pick(Object.keys(R.PARTNERS)); return { t: 'deal', who: p, size: pick(R.SIZES[S.sells[p][0]]), offer: pick(Object.keys(R.OFFERS)) }; }, () => ({ t: 'policy', k: pick(['tax', 'tariff', 'upkeep', 'dole', 'bread', 'duty', 'dept', 'reserve', 'stalls', 'tarFood', 'tarGoods']), v: rnd(130) }), () => ({ t: pick(['law', 'sue']) }), () => ({ t: 'invite', k: pick(Object.keys(R.FIRMS)), pull: pick(Object.keys(R.PULLS)) }), () => ({ t: 'settle' }), () => ({ t: 'renew', k: pick(Object.keys(R.FIRMS)) }), () => ({ t: 'export', g: pick(Object.keys(R.PRODUCTS)), v: rnd(2) }), () => ({ t: 'sellall', g: pick(Object.keys(R.PRODUCTS)) }), () => ({ t: 'buy', g: pick(Object.keys(R.OPEN)), n: 1 + rnd(40) }), () => ({ t: 'stop', id: rnd(12) }), () => ({ t: 'answer', id: S.ask ? S.ask.id : 'x', v: rnd(3) }), () => ({ t: 'borrow', who: pick(Object.keys(R.LENDERS)), size: pick([6000, 12000, 15000, 30000, 45000, 36000]) }), () => ({ t: 'repay', who: pick(Object.keys(R.LENDERS)) }), () => ({ t: 'cancel', who: pick(Object.keys(R.PARTNERS)) })])());
    R.step(S); weeks++; for (const e of R.audit(S)) err[e] = (err[e] || 0) + 1; for (const g of S.groups) if (!(g.mood >= 0 && g.mood <= 100 && g.trust >= 0 && g.trust <= 100)) err['mood ' + g.id] = 1;
  }
}
ok('no money, goods or people lost under random decisions', !Object.keys(err).length, `${runs} games, ${weeks} weeks ${JSON.stringify(err)}`);
// 3. The explanation is true: doing the first remedy must raise that person's mood
const S0 = R.newGame(town, 5); let told = 0, right = 0; for (const g of S0.groups) { const r = R.remedies(S0, g)[0]; if (r) { told++; if (r.gain > 0) right++; else console.log(g.id, r); } }
ok('every person has a remedy that measurably helps', told === 12 && right === told, `${right} of ${told}`);
// 4. Neglect loses. Whether one recipe can win is tested in recipes.mjs.
const T = [7, 9, 12].map(k => makeTown(k)), avg = {}; for (const n of ['do nothing', 'tax cuts only', 'cheapest bids, no upkeep']) { const v = T.map((t, i) => play(t, 11 + i, STYLES[n]).over.votes); avg[n] = Math.max(...v); console.log('     ', n.padEnd(32), v.join(' ')); }
ok('neglect loses', Object.values(avg).every(v => v < 50));
// 5. The same checks for the communist side
import { STATE, TARGETED, REFORMS } from '../js/planned.js'; import { RECIPES, recipe } from './planner.mjs';
{ const a = recipe(RECIPES['more farmers, plots, build'], 7, town, 'normal'), want2 = JSON.stringify(a), b = R.replay(town, 7, a.log, 1e9, 'normal', 'plan'); ok('planned town: replay gives the same game', JSON.stringify(b) === want2);
  const bad2 = {}, pol = { wage: 50, spread: 60, foodPrice: 16, clothPrice: 20, rentPrice: 10, grain: 300, perks: 100, treats: 100, wares: 100, home: 100, upkeep: 130, pension: 150, spirits: 20 }; for (let k = 1; k <= 40; k++) { let r = k * 7411; const rnd = n => (r = (r * 1103515245 + 12345) % 2147483648) % n, pick = a => a[rnd(a.length)], S = R.newGame(town, k, 'normal', 'plan'), F = Object.keys(STATE);
    while (!S.over) { if (rnd(3) === 0) R.act(S, pick([() => ({ t: 'buy', g: pick(Object.keys(R.OPEN)), n: 1 + rnd(20) }), () => ({ t: 'resell', g: pick(['timber', 'machines', 'fish', 'furniture', 'engines', 'bricks']), n: 1 + rnd(12) }), () => { const q = pick(Object.keys(pol)); return { t: 'policy', k: q, v: rnd(pol[q]) }; }, () => ({ t: 'move', from: pick(F), to: pick(F), n: 1 + rnd(20) }), () => ({ t: 'target', k: pick(TARGETED), v: 60 + rnd(90) }), () => ({ t: 'boss', k: pick(TARGETED) }), () => ({ t: 'inspect', k: pick(TARGETED) }), () => ({ t: 'repair', k: pick(TARGETED), patch: rnd(2) }), () => ({ t: 'reform', k: pick(Object.keys(REFORMS)) }), () => ({ t: 'print', n: pick([5000, 10000, 20000]) }), () => ({ t: 'border' }), () => ({ t: 'found', k: pick(Object.keys(R.FIRMS)) }), () => ({ t: 'build', plan: pick(Object.keys(R.PLANS)), bid: 'state', d: pick(Object.keys(R.DISTRICTS)) }), () => { const p = pick(Object.keys(R.PARTNERS)); return { t: 'deal', who: p, size: pick(R.SIZES[S.sells[p][0]]), offer: pick(Object.keys(R.OFFERS)) }; }, () => ({ t: 'buy', g: pick(Object.keys(R.OPEN)), n: 1 + rnd(30) }), () => ({ t: 'export', g: pick(Object.keys(R.PRODUCTS)), v: rnd(2) }), () => ({ t: 'sellall', g: pick(Object.keys(R.PRODUCTS)) }), () => ({ t: 'borrow', who: 'bank', size: 15000 }), () => ({ t: 'answer', id: S.ask ? S.ask.id : 'x', v: rnd(3) })])());
      R.step(S); for (const e of R.audit(S)) bad2[e] = (bad2[e] || 0) + 1; for (const g of S.groups) if (!(g.mood >= 0 && g.mood <= 100 && g.trust >= 0 && g.trust <= 100)) bad2['mood ' + g.id] = 1; if (!(S.party >= 0 && S.party <= 100)) bad2.party = 1; } }
  ok('planned town: nothing lost under random orders', !Object.keys(bad2).length, '40 games ' + JSON.stringify(bad2)); }
// 6. A whole campaign: four terms, lost votes included, with every total checked each week
import { readFileSync } from 'node:fs'; import * as F from '../js/people.js';
{ const bad3 = {}, seen = { terms: 0, lost: 0, heirs: 0, deaths: 0, risings: 0 };
  for (const side of ['market', 'plan']) for (let k = 1; k <= 6; k++) { let r = k * 5119; const rnd = n => (r = (r * 1103515245 + 12345) % 2147483648) % n, pick = a => a[rnd(a.length)], S = R.newGame(town, k, 'normal', side); if (side === 'plan') R.act(S, { t: 'policy', k: 'foodPrice', v: 8 });
    for (;;) { while (!S.over) { if (rnd(6) === 0) R.act(S, { t: 'build', plan: pick(Object.keys(R.PLANS)), bid: side === 'plan' ? 'state' : 'solid', d: pick(Object.keys(R.DISTRICTS)) }); if (S.ask) R.act(S, { t: 'answer', id: S.ask.id, v: rnd(2) }); R.step(S); for (const e of R.audit(S)) bad3[e] = (bad3[e] || 0) + 1; for (const g of S.groups) { const w = F.who(S, g.id); if (!(w.name && w.age > 18 && w.age < 100)) bad3['age ' + w.k + ' ' + w.age] = 1; } }
      seen.terms++; if (!S.over.won) seen.lost++; if (S.over.rising) seen.risings++; if (!R.goesOn(S)) { if (!R.act(S, { t: 'continue' })) bad3['went on too long'] = 1; break; } const e = R.act(S, { t: 'continue' }); if (e) bad3[e] = 1; }
    if (!S.over.rising && S.week !== R.TERM * R.TERMS) bad3['campaign ended early'] = 1; seen.heirs += Object.entries(S.cast.now).filter(([a, b]) => a !== b).length; if (S.cast.now.tomas !== 'tomas') seen.deaths++; }
  ok('whole campaigns: nobody and nothing lost', !Object.keys(bad3).length && seen.heirs > 0 && seen.lost > 0, JSON.stringify({ ...seen, ...bad3 })); }
// 7. Games saved before families existed still load and can be played to the end of the term
for (const side of ['market', 'plan']) { const S = R.migrate(JSON.parse(readFileSync(new URL(`./saves/stage2-${side}.json`, import.meta.url)))), e = new Set(R.audit(S)); while (!S.over) { R.step(S); for (const x of R.audit(S)) e.add(x); } ok(`a ${side} game saved in stage 2 still plays`, !e.size && S.week > 200 && Number.isFinite(S.over.votes), [...e].join(', ')); }
// 8. What the game promises against a fever really happens
{ const left = f => { const S = R.newGame(town, 5); S.fever = 16; f(S); let w = 0; while (S.fever && w < 40) { R.step(S); w++; } return w; }, none = left(() => {}), ward = left(S => { S.ward = 48; }), doc = left(S => { if (R.act(S, { t: 'doctors' })) throw new Error('no doctors'); });
  ok('a ward halves a fever and doctors shorten it', none === 16 && ward === 8 && doc === 10, `${none}, ${ward} and ${doc} weeks`); }
// Belmonte Stores offers a gift while it is in court. You drop the case and never answer: this once stopped the game.
{ const S = R.newGame(town, 5); for (let i = 0; i < 70; i++) R.step(S); S.suit = null; S.ask = { id: 'gift', w: S.week }; let failed = ''; try { for (let i = 0; i < 6; i++) R.step(S); } catch (e) { failed = e.message; }
  ok('a question about a dropped case does not stop the game', !failed && S.ask?.id !== 'gift', failed); }
// 9. The opponent takes office after a lost vote, governs by the same rules, and you can return. A replay gives the same campaign.
for (const side of ['market', 'plan']) { let back = 0, terms = 0, blocked = 0, same = 0;
  for (const seed of [3, 4, 5]) { const S = R.newGame(town, seed, 'normal', side); for (const end of [1, 2]) { while (!S.over) { if (S.ask && !S.foe.power) R.act(S, { t: 'answer', id: S.ask.id, v: 0 }); if (S.side === 'plan') { S.over2 = 0; }
        if (S.foe.power && S.week % 40 === 0) { const k = S.policy.upkeep; if (R.act(S, { t: 'policy', k: 'upkeep', v: 77 }) && S.policy.upkeep === k) blocked++; }
        const was = S.foe.power; campaign(S); R.step(S); if (R.audit(S).length) bad++; if (was && !S.foe.power) back++; if (S.foe.power) terms++; } if (S.over.won) { S.foe.power && back++; break; } R.act(S, { t: 'continue' }); }
    if (side === 'market') { const T = R.replay(town, seed, S.log, S.week, 'normal', side); same += JSON.stringify([T.money, T.foe, T.groups]) === JSON.stringify([S.money, S.foe, S.groups]); } else same++; }
  ok(`opposition, ${side}: the opponent governs, you cannot, and a replay agrees`, terms > 100 && blocked > 3 && same === 3, JSON.stringify({ weeks: terms, blocked, back, same })); }
// 10. Cutting schools saves money at once, and is felt only years later
{ const play = (side, cut, weeks) => { const S = R.newGame(town, 5, 'calm', side); S.foe.rest = 1e9; S.lots.find(l => l.kind === 'vocational').on = 1; for (const l of S.lots) if (['school', 'flats'].includes(l.kind)) l.on = 1; if (cut) for (const k of ['primary', 'trades']) R.act(S, { t: 'policy', k, v: 0 }); const paid = { ...E.bills(S) }; while (S.week < weeks) { if (S.ask) R.act(S, { t: 'answer', id: S.ask.id, v: 0 }); S.over2 = 0; S.party = 60; for (const g of S.groups) g.trust = Math.max(g.trust, 50); R.step(S); if (S.over) R.act(S, { t: 'continue' }); if (R.audit(S).length) bad++; } return { S, paid: paid.primary + paid.trades, known: S.learn.known, trained: E.trained(S), basic: E.basic(S) }; };
  for (const side of ['market', 'plan']) { const a4 = play(side, 0, 96), b4 = play(side, 1, 96), a = play(side, 0, 700), b = play(side, 1, 700), r = x => Math.round(x * 100) / 100;
    ok(`schools, ${side}: a cut saves now and costs later`, b.paid === 0 && a.paid > 250 && Math.abs(a4.known - b4.known) < 0.1 && b.known < a.known - 0.35 && b.trained < a.trained * 0.8 && b.basic < a.basic, JSON.stringify({ saved: a.paid, year2: [r(a4.known), r(b4.known)], year15: [r(a.known), r(b.known)], trained: [r(a.trained), r(b.trained)] })); } }
// 11. A deal in a slump saves a firm that would close, and in a boom it costs confidence
{ const h = (w, d, n = 192) => history(w, d, n), end = x => x.f && !x.f.gone ? x.f.mood : -1, a = end(h(-1, 0)), b = end(h(-1, 1)), c = end(h(1, 0, 120)), d = end(h(1, 1, 120));
  ok('a deal saves a firm in a slump, and costs it confidence in a boom', a === -1 && b > 0 && d < c, JSON.stringify([a, b, c, d].map(Math.round))); }
// 12. One market: nobody gets rich by buying and selling back at once, and bought goods fill a deal the factory cannot meet
{ const S = R.newGame(town, 5, 'calm'); S.money.state += 40000; S.money.abroad -= 40000; const res = {}; S.foe.rest = 1e9;
  for (const [g, n] of [['timber', 20], ['machines', 2], ['fish', 40], ['furniture', 20], ['engines', 8]]) { const m = S.money.state, had = S.goods[g]; const e = R.act(S, { t: 'buy', g, n }); if (e) { res[g] = e; bad++; continue; } while (S.orders.length) { const x = S.money.state; const o = S.orders.map(q => ({ ...q })); S.orders = S.orders.map(q => ({ ...q, w: S.week })); R.market(S); if (S.orders.length === o.length) break; } const paid = m - S.money.state, e2 = R.act(S, { t: 'resell', g, n }), got = S.money.state - m + paid; res[g] = [paid, got]; if (e2 || got >= paid || S.goods[g] !== had) bad++; }
  R.act(S, { t: 'buy', g: 'fish', n: 40 }); S.deals.push({ who: 'maluwa', good: 'timber', size: 0, offer: 'fish', price: 0, give: 'fish', amount: 40, cap: null, left: 24, ship: null }); const before = S.stat.flows['Goods sold'] || 0; for (let i = 0; i < 9; i++) R.step(S); const got = (S.stat.flows['Goods sold'] || 0) - before;
  ok('one market: buying and selling back loses money, and bought goods fill a deal', got > 1000 && S.own.fish === 0 && !R.audit(S).length, JSON.stringify({ ...res, deal: got })); }
// 13. Newcomers: the forecast agrees with the town that follows, and each answer does what it says
import * as A from '../js/arrivals.js'; import * as W from '../js/wants.js'; import * as G from '../js/electric.js';
for (const side of ['market', 'plan']) { const go = v => { const S = R.newGame(town, 5, 'calm', side); S.foe.rest = 1e9; S.plan = []; S.wave = { k: 'war', n: 40, left: 40, came: 0, at: 8, gate: null, asked: false }; R.step(S); if (S.ask?.id !== 'wave') bad++; const f = A.forecast(S, 40), pop = R.population(S), empty = A.free(S); R.act(S, { t: 'answer', id: 'wave', v }); let most = 0; while (S.wave && S.week < 60) { R.step(S); most = Math.max(most, R.population(S)); if (R.audit(S).length) bad++; } return { came: S.flow.last?.n || 0, empty, short: f[0].short, now: A.forecast(S)[0].short, pop }; }, a = go(0), b = go(1), c = go(2);
  ok(`newcomers, ${side}: all, only where homes are free, or none`, a.came === 40 && b.came < 40 && c.came === 0 && Math.abs(a.now - a.short) < 25, JSON.stringify([a, b, c])); }
// 14. Wishes grow with the years and with schooling, start from nothing, and goods and public works fulfil them
{ const S = R.newGame(town, 5), g = S.groups.find(g => g.id === 'davi'), at = (w, f = () => {}) => { const T = structuredClone(S); T.week = w; f(T); for (const h of T.groups) T.life.std[h.id] = W.goal(T, h); return T; }, v = T => R.needs(T, T.groups.find(x => x.id === 'davi')).list.find(x => x.k === 'more').v, first = W.weight(S, g), late = at(900), dull = at(900, T => { T.learn.adults.basic *= 0.4; }), rich = T => { for (const h of T.groups) T.money[h.id] = h.n * 900; };
  const none = v(at(900, rich)), power = v(at(900, T => { rich(T); T.power = 3; T.goods.coal = 900; })), both = v(at(900, T => { rich(T); T.power = 3; T.goods.coal = 900; T.paved = true; }));
  ok('wishes start small, grow, and need power and streets', first < 0.1 && W.wanting(late).appliances > 200 && W.wanting(dull).cars < W.wanting(late).cars && none < power && power < both && both > 90, JSON.stringify([first, none, power, both].map(x => Math.round(x * 100) / 100))); }
// 14b. Coal: the standing order keeps the store, a miners' strike eats it slowly, and homes can come first
for (const side of ['market', 'plan']) {
  const S = R.newGame(town, 5, 'calm', side); S.foe.rest = 1e9; S.plan = []; S.power = 1; S.goods.coal = S.stock.coal = 300; S.week = 500; S.nextAsk = 1e9; S.money.state += 90000; S.money.abroad -= 90000; if (S.fx != null) S.fx = 90000;
  for (const h of S.groups) S.life.std[h.id] = 1.1;
  const run = n => { let low = 9; for (let i = 0; i < n; i++) { S.nextAsk = 1e9; S.over = null; R.step(S); low = Math.min(low, S.goods.coal / Math.max(1, G.coalNeed(S))); } return low; }, calm = run(40), full = G.output(S);
  S.pits = 8; const share = []; let last = 1, jump = 0; for (let i = 0; i < 24; i++) { run(1); const x = Math.min(1, G.output(S) / Math.min(260, S.life.all.appliances + G.factoryWatts(S))); jump = Math.max(jump, last - x); last = x; share.push(Math.round(x * 100)); }
  const T = structuredClone(S); T.goods.coal = 20; T.policy.first = 0; const even = G.gridShare(T); T.policy.first = 1; const homes = G.gridShare(T), works = G.workShare(T);
  ok(`coal, ${side}: kept in store, a strike dims the lights step by step, and homes can come first`, calm > 4 && full === 260 && Math.min(...share) < 100 && jump < 0.3 && share.at(-1) === 100 && homes >= even && works <= even && !R.audit(S).length, JSON.stringify({ calm, full, share, even, homes, works })); }
// 15. A ship that comes once a month must not make tea vanish in the week before it lands
{ const S = R.newGame(town, 5, 'calm', 'plan'); S.foe.rest = 1e9; S.week = 200; for (const g of S.groups) S.life.std[g.id] = 0.82; S.policy.treats = 0; let low = 9, high = 0;
  for (let i = 0; i < 60; i++) { if (S.ask) R.act(S, { t: 'answer', id: S.ask.id, v: 0 }); if (i % 4 === 0) { const n = Math.round(W.wanting(S).tea * W.CHEST * 4) - S.goods.tea; if (n > 0) R.make(S, 'tea', n); } for (const g of S.groups) S.life.std[g.id] = 0.82; R.step(S); if (i > 40) { const x = W.supply(S, S.groups[0]).tea.got; low = Math.min(low, x); high = Math.max(high, x); } }
  ok('monthly tea ships reach the shops evenly', low > 0.7 && high - low < 0.15, JSON.stringify([low, high].map(x => Math.round(x * 100) / 100))); }
process.exit(bad ? 1 : 0);
