// Plays games with the JavaScript rules and gives the same states to the C++ core. Every field must match in every digit.
// Usage: node core/tests/compare.mjs native|wasm [first seed index] [number of seeds] [all | each]
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = f => new URL(f, import.meta.url), js = f => import(here('../../commcap-town/js/' + f).href);
const R = await js('rules.js'), P = await js('people.js'), E = await js('learning.js'), W = await js('wants.js'), O = await js('politics.js'), C = await js('capital.js'), X = await js('trade.js'), Fi = await js('firms.js'), L = await js('planned.js'), { makeTown } = await js('town.js'), { SEEDS } = await js('seeds.js');
const how = process.argv[2] || 'native', first = +process.argv[3] || 0, many = +process.argv[4] || 4;

// Other random numbers than the game's own, so that the tests do not disturb it
let dice = 12345;
const roll = n => (dice = (Math.imul(dice, 1103515245) + 12345) >>> 0, Math.floor((dice / 4294967296) * n));
const CALLS = {
  arrive: (S, c) => void P.arrive(S, S.groups[c.group], c.k),
  leave: (S, c) => void P.leave(S, S.groups[c.group], c.k),
  learning: S => void E.learning(S),
  birthdays: S => void P.birthdays(S),
  bills: S => E.bills(S),
  needs: S => S.groups.map(g => R.needs(S, g)),
  measure: S => void R.measure(S),
  gini: S => R.gini(S),
  driving: S => W.driving(S),
  politics: S => void O.politics(S),
  votes: S => R.votes(S),
  facts: S => O.facts(S),
  failures: S => O.failures(S),
  noRecall: S => O.noRecall(S),
  handOver: (S, c) => O.handOver(S, c.won),
  do: (S, c) => R.act(S, c.a, c.foe),
  works: S => void R.works(S),
  accidents: (S, c) => void R.accidents(S, c.keep),
  industry: S => R.industry(S, (from, g, hands, wage) => { const w = hands * wage, a = Math.min(w, Math.max(0, S.money[from])), t = Math.round(a * (S.policy.tax / 100)); R.pay(S, from, g.id, a - t); R.pay(S, from, 'state', t, 'Income tax'); return a === w; }),
  millConfidence: S => void Fi.millConfidence(S),
  ships: S => R.ships(S),
  block: (S, c) => R.block(S, c.plan, c.d),
  judge: (S, c) => R.judge(S, c.who, c.size, c.offer, c.good),
  courts: (S, c) => R.courts(S, c.k, c.pull),
  services: S => void C.services(S),
  bank: S => void C.bank(S),
  bigFirms: S => void C.bigFirms(S),
  bankrun: (S, c) => void C.CAPITAL_ASKS.bankrun.opts[c.v](S),
  gift: (S, c) => void C.CAPITAL_ASKS.gift.opts[c.v](S),
  court: (S, c) => { const no = C.actCapital(S, { t: c.t }); return no === undefined ? 'not mine' : no; },
  risk: S => C.risk(S),
  loans: S => void R.loans(S),
  terms: S => R.terms(S),
  debt: S => R.debt(S),
  mayBorrow: (S, c) => R.mayBorrow(S, c.who, c.size),
  worldPrices: S => void R.worldPrices(S),
  worldPrice: (S, c) => R.worldPrice(S, c.g),
  openPrice: (S, c) => R.openPrice(S, c.g, c.n),
  exportSale: (S, c) => R.exportSale(S, c.g, c.n),
  market: S => void R.market(S),
  quote: (S, c) => R.quote(S, c.who, c.g),
  develop: S => void X.develop(S),
  homeMarket: S => X.homeMarket(S),
  sellHome: (S, c) => X.sellHome(S, c.g, c.cash),
  step: S => void R.step(S),
  govern: S => void O.govern(S),
  remedies: (S, c) => R.remedies(S, S.groups[c.group], c.only),
  preview: (S, c) => R.whatIf(S, S.groups[c.group], R.preview(c.plan, c.d)),
  dealHelp: (S, c) => Fi.dealHelp(S, c.g, c.amount),
  act: (S, c) => { const no = O.actFoe(S, c.a); return no === undefined ? 'not mine' : no; },
};
const NEED = Object.keys(R.NEEDS), told = {};
/** Puts the campaign anywhere between a quiet start and a lost office */
function contest(T) {
  const F = T.foe, id = () => one(...T.groups).id, k = () => one(...NEED), some = n => Array.from({ length: roll(n + 1) }, () => ({ id: id(), k: k() }));
  T.week = Math.max(8, T.week - (T.week % 4)); T.term = Math.min(4, Math.floor(T.week / 384) + 1);
  const ago = n => Math.max(0, T.week - roll(n));
  Object.assign(F, { k: one(...Object.keys(O.FOES).filter(x => O.FOES[x].side === T.side)), power: !roll(3), since: ago(260), rest: T.week + roll(30) - 20, quiet: one(0, T.week + 9), debated: T.week - roll(80), broken: roll(4), busy: T.week + one(0, 0, 1, 3), inner: F2(120) / 10, said: some(3), told: {} });
  for (const g of T.groups) { g.trust = F2(1000) / 10; F.pull[g.id] = F2(200) / 10; F.then.trust[g.id] = F2(1000) / 10; for (const n of NEED) F.then.v[g.id][n] = roll(101); }
  F.then.approval = F2(1000) / 10; F.record = one(null, { from: roll(100), to: roll(100), years: 3 });
  const subject = () => ({ id: id(), k: k(), why: 'x', v: roll(75), since: ago(60) }); F.focus = one(null, subject(), subject()); if (roll(2)) F.last = subject(); else delete F.last;
  F.vows = []; for (const g of T.groups) if (!roll(8)) F.vows.push(F.power ? { id: g.id, k: k() } : { id: g.id, k: k(), v: roll(80), by: T.week + roll(20) - 8 });
  if (T.side === 'plan') { T.party = roll(101); T.over2 = roll(5); }
  if (roll(2)) T.projects = T.projects.concat({ plan: one(...Object.keys(R.PLANS)), bid: 'solid', parts: [0, 0, 0, 0], paid: 0, done: 0, wait: null, lot: null });
  if (F.power && !roll(3)) { for (const g of T.groups) { g.trust = 10; F.pull[g.id] = 5; } F.since = Math.max(0, T.week - 200); }
}
/** Bank, court, loans, prices and partners in unusual places */
function money(T, calls) {
  const go = (fn, more) => calls.push({ fn, ...more }), good = () => one('cloth', 'fish', 'furniture', 'engines', 'appliances'), any = () => one(...Object.keys(R.OPEN)), who = one(...Object.keys(X.CAN)), market = T.side !== 'plan';
  T.week = roll(2) ? T.week - (T.week % 4) : roll(2) ? Math.max(72, T.week - (T.week % 36)) : T.week; T.credit = roll(91); T.missed = roll(5) / 2; T.frozen = one(0, 0, 0, 1, 90); T.quarantine = one(0, 0, 0, 3); T.world = 0.6 + F2(8) / 10;
  T.ask = one(null, null, { id: 'gift', w: T.week }); T.lastAsk = T.week - roll(20); T.money.state = roll(60000) - 12000; T.told = {}; T.policy.duty = roll(31);
  for (const g in T.px) Object.assign(T.px[g], { d: 0.4 + F2(130) / 100, bust: T.week + roll(80) - 60, boom: T.week + roll(80) - 60 });
  for (const f of T.firms) f.born = Math.max(0, T.week - roll(600));
  T.orders = Array.from({ length: roll(4) }, () => ({ g: any(), n: 1 + roll(3) * roll(20), w: T.week + roll(5) - 2 }));
  for (const g in T.goods) { const n = roll(400); T.made[g] += n; T.goods[g] += n; }
  for (const k in T.walls) { T.walls[k] = roll(40); T.sells[k] = Object.keys(X.CAN[k]).filter(() => roll(2)); if (!T.sells[k].length) T.sells[k] = [Object.keys(X.CAN[k])[0]]; T.likes[k] = one(['fish'], ['engines', 'fish'], ['furniture', 'appliances']); T.quote[k] = 0.7 + F2(60) / 100; T.depend[k] = roll(4); }
  if (!Object.values(T.sells).some(x => x.includes('tea'))) T.sells[one(...Object.keys(X.CAN).filter(k => 'tea' in X.CAN[k]))].push('tea'); // somebody always sells tea in a real game
  if (market) Object.assign(T.policy, { tariff: roll(101), tarFood: roll(81), tarGoods: roll(81), stalls: !!roll(2) });
  if (roll(2)) T.deals = T.deals.concat({ who, good: 'timber', size: 6, offer: 'access30', price: 60, give: one(null, 'cloth'), amount: 0, cap: one(null, 30), left: 9, ship: null });
  const part = { k: one('pension', 'tariff', 'dole', 'upkeep') }; part[part.k === 'upkeep' ? 'min' : 'max'] = 40 + roll(60);
  const cond = () => one({ k: 'build', plan: one('clinic', 'school'), d: one('quarry', 'harbour', 'old'), n: 1 + roll(2) }, part);
  T.loans = Object.keys(R.LENDERS).filter(k => roll(2) && (market || k === 'bank')).map(k => { const first = roll(4) ? 6000 + roll(30000) : 0; return { who: k, left: roll(4) ? roll(first + 1) : one(0, 3), first, rate: 3 + roll(140) / 10, weeks: 144, start: T.week - roll(60), next: T.week - one(0, 72, roll(80)), open: k === 'fund' ? one([], [{ a: 12000, c: cond() }], [{ a: 12000 }, { a: 12000, c: cond() }]) : one([], [], [{ a: 6000 }]), kept: k === 'fund' && roll(2) ? [part] : [] }; });
  go('debt'); if (market) go('terms'); for (const k of Object.keys(R.LENDERS)) go('mayBorrow', { who: k, size: one(...R.LENDERS[k].sizes)[0] }); go('mayBorrow', { who: 'bank', size: 7 });
  go('worldPrices'); go('market'); go('develop'); go('quote', { who, g: one(...Object.keys(X.CAN[who])) }); go('worldPrice', { g: good() }); go('openPrice', { g: any(), n: roll(60) }); go('exportSale', { g: good(), n: roll(120) }); go('loans');
  if (market) {
    T.law = one(0, T.week, T.week + 9, Math.max(1, T.week - 60)); T.suit = one(null, null, { w: T.week + roll(9) - 4, p: roll(100) / 100 }); T.sued = T.week - roll(90); T.serv.jobs = roll(60); T.serv.hands = 0; for (const g of T.groups) { g.serv = roll(5); T.serv.hands += g.serv; } T.learn.shops = roll(9);
    T.money.service = roll(9000); T.money.yara = roll(20000); T.money.shop = roll(20000); Object.assign(T.bank, { mood: roll(100), lend: roll(900) });
    go('court', { t: one('law', 'sue', 'sue', 'drop', 'policy') }); go('homeMarket'); go('sellHome', { g: one('cars', 'appliances', good()), cash: roll(3000) }); go('services'); go('risk'); go('bank'); go('bigFirms');
    if (roll(3) === 0) go('bankrun', { v: roll(3) }); go('bank');
  }
}
/** Building sites, firms, deals and every shared decision, in towns where they can succeed as well as fail */
function business(T, calls) {
  const go = (fn, more) => calls.push({ fn, ...more }), market = T.side !== 'plan', d = () => one('harbour', 'old', 'quarry'), good = () => one('cloth', 'fish', 'furniture', 'engines', 'appliances'), who = () => one(...Object.keys(X.CAN)), firm = () => one(...Object.keys(R.FIRMS));
  T.told = {}; T.over = null; T.fever = one(0, 4, 20); T.doctors = one(0, 0, 3); T.quarantine = one(0, 0, 0, 3); T.roads = roll(101); T.roadShut = one(0, 0, 3); T.power = roll(5); T.turbines = T.power === 4 ? roll(4) : 0; T.dredged = !!roll(2); T.ward = one(0, 0, 9); T.tram = !!roll(2); T.part = one(1, 0.7); T.broke = !roll(6);
  Object.assign(T.bridge, { open: !!roll(3), shut: one(0, 0, 1, 4), cond: roll(101), quality: one(0.5, 1) }); T.mill.level = roll(7); for (const k in T.camp) T.camp[k] = one(0, 0, 40);
  T.money.state = one(roll(9000) - 8000, roll(20000), 30000 + roll(60000)); if (!market) T.fx = one(roll(4000) - 1000, roll(20000), 30000);
  for (const g in T.goods) { const n = roll(3) * roll(200); T.made[g] += n; T.goods[g] += n; }
  for (const g in T.px) T.px[g].d = 0.4 + F2(130) / 100; for (const k in T.trust) { T.trust[k] = roll(101); T.walls[k] = roll(40); T.wants[k] = one('access', 'cloth', 'bricks'); T.likes[k] = one(['fish'], ['engines', 'fish'], ['furniture', 'appliances']); if (!roll(5)) T.shut[k] = 5; if (!roll(4)) T.rival.taken[k] = 9; }
  T.projects = T.projects.filter(p => p.id != null && roll(3)); for (const p of T.projects) if (roll(2)) { p.paid = roll(5); p.done = p.paid === 4 ? 3.98 : one(p.paid, Math.max(0, p.paid - 0.02)); }
  if (roll(2)) T.wave = one(null, { k: 'war', n: 20, left: 20, came: 0, at: T.week + 9, gate: one('open', 'room', 'shut', null), asked: true });
  T.deals = Object.keys(X.CAN).filter(() => !roll(3)).map(k => { const offer = one('premium', 'cloth', 'bricks', 'fish', 'furniture', 'engines', 'appliances', ...(market ? ['access10', 'access30'] : [])), g = one(...Object.keys(X.CAN[k])); return { who: k, good: g, size: one(...X.SIZES[g]), offer, price: 5 + roll(700), give: R.AMOUNT[offer] ? offer : null, amount: R.AMOUNT[offer] || 0, cap: offer === 'access10' ? 10 : offer === 'access30' ? 30 : null, left: one(1, 9), ship: null }; }); T.promised = one(null, 30);
  if (market) {
    Object.assign(T.policy, { tax: 10 + roll(25), tariff: roll(101), duty: roll(31), dept: !!roll(2), upkeep: roll(131) }); T.strike = one(null, null, { at: one('mill', 'kiln'), left: 3 }); T.aid = one(0, 0, 9); T.bank.bust = one(0, 0, 0, 9); T.learn.adults.trade = roll(200);
    T.world = 0.5 + F2(8) / 10; T.money.mill = roll(9000); Object.assign(T.mill, { price: 4 + F2(14), mood: roll(101), glad: roll(40), sour: one(roll(20), 23, 24), cap: 30 + roll(100) }); T.mill.jobs = Math.floor((T.mill.cap * (50 + roll(51))) / 100);
    for (const g of T.groups) { g.moved = roll(Math.floor(g.n / 2)); g.out = one(0, roll(g.n - g.moved)); }
    if (roll(3)) for (const l of T.lots.filter(l => l.kind === 'works')) if (!T.firms.some(f => f.lot === l.id) && roll(4)) { const k = Object.keys(R.FIRMS).find(k => !T.firms.some(f => f.k === k) && roll(2)); if (k) { l.on = Math.max(1, T.week - 60); T.firms.push({ k, lot: l.id, size: 1, want: 0, hands: 0, free: 0, low: 0, leaves: 0, grow: 0, rest: 0, stake: false, born: T.week, mood: 55, glad: 0, sour: 0, built: 0 }); } }
    for (const f of T.firms) { const size = 1 + roll(4); Object.assign(f, { size, hands: roll(R.FIRMS[f.k].jobs * size + 1), mood: one(roll(30), roll(101)), glad: one(0, 8, 20), sour: one(0, 15, 19), grow: size === 4 ? 0 : one(0, 0, 0, 1, 9), leaves: one(0, 0, T.week, T.week + 12, T.week + 20), free: one(0, T.week, T.week + 9), low: one(0, 4, 16), born: T.week - one(96, roll(400)), built: T.week - roll(90), stake: !roll(4), sad: !!roll(2), cushion: roll(3000) }); T.money[f.k] = one(roll(300), roll(20000)); T.sell[MAKES[f.k]] = !!roll(2); T.lots.find(l => l.id === f.lot).up = f.size - 1; }
  } else T.buildPace = 0.1 + F2(15) / 10;
  if (roll(3)) for (const k of ['fish', 'furniture', 'engines', 'appliances']) { T.own[k] = roll(20); T.goods[k] += T.own[k]; T.made[k] += T.own[k]; }
  const project = () => one(...T.projects.map(p => p.id), 99999), p = who(), g = one(...Object.keys(X.SIZES)), offer = () => one(...Object.keys(R.OFFERS));
  const list = [
    { t: 'doctors' }, { t: 'borrow', who: one('bank', 'bonds', 'fund'), size: one(15000, 6000, 36000) }, { t: 'repay', who: one('bank', 'bonds', 'fund') }, { t: 'pace', v: one('calm', 'stormy', 'normal', 'mad') }, { t: 'gate', v: one('open', 'shut', 'room', 'half') },
    ...Array.from({ length: 5 }, () => ({ t: 'build', plan: one(...Object.keys(R.PLANS)), bid: market ? one('cheap', 'solid', 'foreign', 'own', 'own') : one('state', 'state', 'state', 'solid'), d: d() })), { t: 'build', plan: 'castle', bid: 'solid' }, { t: 'stop', id: project() },
    { t: 'buy', g: one(...Object.keys(R.OPEN)), n: one(1, 10, 30, 1.5, 500) }, { t: 'buy', g: one('timber', 'machines', 'tea', good()), n: 1 + roll(20) }, { t: 'resell', g: one('timber', 'machines', 'bricks', good()), n: 1 + roll(12) }, { t: 'resell', g: one('timber', good()), n: 1 + roll(6) }, { t: 'renew', k: firm() }, { t: 'export', g: one('tea', good()), v: roll(2) }, { t: 'sellall', g: one('tea', good()) },
    { t: 'invite', k: firm(), pull: one('none', 'grant', 'free', 'love') }, { t: 'invite', k: firm(), pull: 'free' }, { t: 'settle' }, { t: 'dance' }, { t: 'cancel', who: who() },
    { t: 'deal', who: p, size: one(...X.SIZES[T.sells[p][0]]), offer: offer() }, { t: 'deal', who: who(), good: g, size: one(...X.SIZES[g]), offer: offer() }, { t: 'deal', who: who(), size: 7, offer: 'premium' },
    ...(market ? [{ t: 'policy', k: one('tax', 'tariff', 'tarFood', 'tarGoods', 'duty', 'primary', 'wage', 'coal', 'first'), v: one(0, 20, 45, 200, 1.5) }, { t: 'policy', k: 'tariff', v: roll(101) }, { t: 'policy', k: one('dept', 'stalls'), v: roll(2) }] : []),
  ];
  for (let i = list.length - 1; i; i--) { const j = roll(i + 1); [list[i], list[j]] = [list[j], list[i]]; }
  for (const a of list.slice(0, 12)) go('do', { a, foe: T.foe.power || !roll(5) });
  go('judge', { who: p, size: one(...X.SIZES[g]), offer: offer(), good: g }); { const s = one(...T.sells[p]); go('judge', { who: p, size: one(...X.SIZES[s]), offer: offer(), good: s }); } go('block', { plan: one(...Object.keys(R.PLANS)), d: d() });
  if (market) { go('courts', { k: firm(), pull: one('none', 'free') }); go('millConfidence'); go('industry'); if (roll(2)) go('industry'); }
  go('works'); go('ships'); go('works'); go('accidents', { keep: roll(11) / 10 });
}
/** Whole weeks, after orders and answers. In a third of them the opponent governs. */
function weeks(T, calls) {
  const go = (fn, more) => calls.push({ fn, ...more }), plan = T.side === 'plan', state = () => one(...Object.keys(L.STATE)), made = () => one(...L.TARGETED);
  T.foe.power = !roll(3); if (T.foe.power) { T.foe.since = Math.max(0, T.week - roll(200)); T.foe.said = Array.from({ length: roll(4) }, () => ({ id: one(...T.groups).id, k: one(...NEED) })); if (roll(2)) T.projects = []; } T.told = {}; T.over = null; T.term = Math.min(4, Math.floor(T.week / 384) + 1); T.hard = roll(4);
  if (roll(3)) T.week = Math.max(1, T.week - (T.week % one(4, 8, 12, 24, 48)) + one(-1, -1, 0)); if (!roll(12)) T.week = T.term * 384 - 1;
  T.lastAsk = T.week - roll(40); T.nextAsk = T.week + roll(12) - 9; for (const k in T.asks) if (roll(2) && typeof T.asks[k] === 'number') T.asks[k] = 0;
  if (roll(2)) T.plan = Array.from({ length: roll(3) }, () => ({ id: one('flood', 'drought', 'fever', 'war'), w: T.week + one(0, 1, 2, 13, 25, 33, 60) }));
  T.todo = one(null, null, null, { id: 'flood', w: T.week + one(0, 1, 5), part: one(0.4, 1) }); T.wave = one(null, null, { k: one('war', 'village', 'rival'), n: 30, left: one(1, 9, 30), came: roll(9), at: T.week + one(-11, -9, 0, 1, 7), gate: one('open', 'room', 'shut', null), asked: !!roll(5) }); T.flow.next = T.week + one(0, 1, 50);
  Object.assign(T.due, { wed: F2(3), go: F2(3), old: F2(3), retire: F2(3) }); T.young = roll(60); T.folk.grown = T.young + 2 * T.folk.formed + T.folk.gone;
  T.drought = one(0, 0, 1, 20); T.dump = one(0, 0, 1, 20); T.water = one(0, 5); T.rival.life = 30 + roll(39); T.shut = roll(3) ? {} : { umbeya: one(1, 2), haelin: 1 }; if (T.strike) T.strike.left = 1 + roll(3);
  if (roll(3) === 0) { const trust = roll(100); for (const g of T.groups) g.trust = clamp100(trust + roll(20) - 10); }
  const last = !roll(5); if (last) { T.week = T.term * 384 - 1 - roll(2); T.party = 95; for (const g of T.groups) { g.trust = 75 + roll(20); T.foe.pull[g.id] = 0; } } // a term that ends with a won vote
  if (!roll(4)) { const old = T.groups.find(g => g.id === 'tomas'); old.n = 9 + roll(4); T.due.old = 1 + roll(3); T.week -= T.week % 8 ? T.week % 8 - 7 : 1; } // few pensioners
  if (!roll(4)) { T.power = 9; T.wave = { k: 'war', n: 30, left: 1, came: 6, at: T.week - 11, gate: 'open', asked: true }; const full = kind => { for (const l of T.lots) if (l.kind === kind && !l.on && roll(6)) l.on = 1; }; for (const k of ['cottage', 'clinic', 'school', 'park']) full(k); for (const l of T.lots) if (['clinic', 'school', 'park'].includes(l.kind) && l.on) l.up = roll(3); } // small shortages
  if (roll(3) === 0) T.missed = 10; Object.assign(T, { relief: !!roll(2), stake: !roll(3), pledged: !roll(4) }); T.mill.grip = F2(40) / 100; T.firms = T.firms.filter(f => T.lots.some(l => l.id === f.lot));
  const firms = T.firms.map(f => f.k);
  if (plan) {
    for (const k of [...Object.keys(T.bosses), ...firms]) if (k in L.STATE) T.bosses[k] ??= { name: 'Oskar Lind', skill: 1, honest: 0.5, since: 0 };
    T.over2 = one(0, 3, 26, 27); T.printed = one(0, 100, 30000); T.black = F2(90) / 100; T.stale = F2(29) / 100; T.reformAt = T.week - one(9, 39, 40, 99); T.raid = one(0, 1, 9); for (const b of Object.values(T.bosses)) Object.assign(b, { honest: 0.1 + F2(80) / 100, since: one(0, T.week - 3, T.week - 20) });
    for (const g in T.book) T.book[g] = roll(900); for (const k in T.wear) T.wear[k] = roll(101); if (roll(2)) T.jam[made()] = 1 + roll(4); T.reforms = {}; for (const k of Object.keys(L.REFORMS)) if (!roll(3)) T.reforms[k] = 1 + roll(T.week); T.sell.cloth = !!roll(2); T.policy.home = one(0, 50, 100);
    const orders = [{ t: 'policy', k: one('wage', 'perks', 'grain', 'spread', 'home', 'wares', 'treats', 'tax'), v: one(0, 25, 40, 90, 1.5) }, { t: 'policy', k: 'wage', v: 20 + roll(31) }, { t: 'target', k: one(made(), 'shop'), v: one(60, 95, 120, 150, 2.5) }, { t: 'move', from: state(), to: state(), n: one(1, 5, 20, 1.5) }, { t: 'move', from: 'farm', to: one('shop', 'service', 'mill'), n: 1 + roll(9) }, { t: 'boss', k: state() }, { t: 'boss', k: 'mill' }, { t: 'repair', k: made() }, { t: 'repair', k: made(), patch: true }, { t: 'inspect', k: one('farm', 'mill', state()) }, { t: 'reform', k: one('plots', 'shops', 'councils', 'press', 'crown') }, { t: 'print', n: one(5000, 10000, 20000, 7) }, { t: 'border' }, { t: 'found', k: one(...Object.keys(R.FIRMS), 'castle') }, { t: 'found', k: one('cannery', 'appliances') }];
    if (roll(3) === 0) { T.goods.machines += 9; T.made.machines += 9; T.goods.bricks += 90; T.made.bricks += 90; T.money.state = 60000; T.fx = 30000; T.learn.adults.trade = 200; }
    for (let i = 5; i--;) go('do', { a: orders.splice(roll(orders.length), 1)[0], foe: T.foe.power });
  }
  const all = Object.keys(R.ASKS).filter(k => (plan ? !['bankrun', 'gift', 'strike', 'kilnpay', 'owner', 'dump', 'wall', 'closing', 'default'].includes(k) : !(k in L.PLAN_ASKS)) && (k !== 'gift' || T.suit) && (k !== 'war')), id = one(...all, ...(T.deals.length ? ['war'] : []));
  if (id === 'war') T.asks.warAt = T.deals[0].who; if (id === 'closing') T.asks.firm = one(...firms, 'cannery'); if (id === 'books') T.asks.firm = one('farm', 'mill', 'kiln'); if (id === 'wave') T.wave = { k: one('war', 'village'), n: 30, left: 30, came: 0, at: T.week + 9, gate: null, asked: true };
  if (roll(3)) { T.ask = { id, w: T.week - roll(5) }; if (roll(2)) go('do', { a: { t: 'answer', id: roll(9) ? id : 'nobody', v: roll(R.ASKS[id].opts.length + (roll(9) ? 0 : 1)) }, foe: false }); } else T.ask = null;
  if (T.foe.power && roll(2)) { T.week += (6 - (T.week % 4)) % 4; go('govern'); } // the week it decides
  go('step'); go('step'); if (last || roll(2)) go('do', { a: { t: 'continue' }, foe: false }); if (last) go('step');
}
/** The opponent in office, rich or poor, with settings close to where each decision changes */
function office(S) {
  const { town, ...open } = S, T = JSON.parse(JSON.stringify(open)), plan = T.side === 'plan', P = T.policy, calls = [], near = (v, d = 3) => v + roll(2 * d + 1) - d;
  if (roll(2)) trouble(T);
  T.over = null; T.week += (6 - (T.week % 4)) % 4; T.told = {}; T.quarantine = 0; T.broke = !roll(4);
  Object.assign(T.foe, { k: one(...Object.keys(O.FOES).filter(x => O.FOES[x].side === T.side)), power: true, since: Math.max(0, T.week - one(30, near(60), 200)), done: [], said: T.groups.flatMap(g => (roll(3) ? [] : [{ id: g.id, k: R.worst(T, g)[0]?.k || 'home' }])).slice(-3) });
  T.projects = roll(3) ? [] : T.projects; for (const p of T.projects) if (p.paid < 4) p.wait = one('money', 'timber', 'bricks', 'machines');
  T.money.state = one(roll(9000) - 5000, 5800 + roll(400), 8800 + roll(900), 11800 + roll(400), 15800 + roll(400), 30000 + roll(40000));
  T.stat.weeks = Array.from({ length: 1 + roll(8) }, () => ({ Wages: one(near(60, 20), near(140, 30), near(-400, 30), roll(900) - 450), Loans: roll(900) }));
  for (const g of ['timber', 'machines']) { const n = roll(9); T.made[g] += n; T.goods[g] += n; } if (roll(2)) T.deals = [];
  T.ask = roll(3) ? null : { id: one(...['wave', 'fever', 'drought', 'flood', ...(plan ? ['breadline', 'more', 'border'] : ['strike', 'dump', 'owner', 'wall'])]), w: T.week }; if (T.ask?.id === 'wave') T.wave = { k: 'war', n: 30, left: 30, came: 0, at: T.week + 9, gate: null, asked: true };
  P.upkeep = one(50, 60, 70, 80, 90); T.roads = near(80, 5);
  if (plan) {
    T.fx = one(near(5000, 300), near(11500, 700), near(20000, 300), roll(30000)); T.sell.cloth = !!roll(2); T.queue = { food: F2(12) / 100, cloth: F2(18) / 100 };
    Object.assign(P, { foodPrice: near(9), clothPrice: near(13, 4), rentPrice: near(5, 2), perks: one(0, 40, 60, 80), treats: one(0, 40, 60, 100), spread: one(10, 24, 26, 40), wares: one(0, 40), grain: one(60, 80, 120, 240, 270), home: one(0, 50), wage: near(34, 6) });
    for (const g of T.groups) T.money[g.id] = g.n * one(near(630, 90), near(580, 60)); for (const k in T.wear) T.wear[k] = one(near(60, 4), roll(101)); T.rival.life = near(R.approval(T) + 6, 3); T.closed = !roll(4);
  } else { T.mill.level = Math.min(6, Math.max(0, Math.floor(T.week / 120) - roll(2))); P.tax = one(12, 20, 33); T.sell.cloth = !!roll(2); }
  calls.push({ fn: 'remedies', group: roll(T.groups.length), only: one('more', 'cost', 'faith', 'work') }, { fn: 'govern' });
  const request = JSON.stringify({ state: T, calls }), results = calls.map(c => CALLS[c.fn](T, c) ?? null);
  for (const c of calls) hits[c.fn] = (hits[c.fn] || 0) + 1; for (const x of results[0]) helped[x.id] = (helped[x.id] || 0) + 1; for (const x of T.foe.done) governs[x.text] = (governs[x.text] || 0) + 1;
  jobs.push({ request, want: JSON.parse(JSON.stringify({ state: T, results })), where: `${S.side} seed ${S.seed} week ${S.week}, in office` });
}
const clamp100 = v => Math.max(0, Math.min(100, v));
const MAKES = { cannery: 'fish', furniture: 'furniture', engines: 'engines', appliances: 'appliances' };
const F2 = n => roll(n) + roll(8) / 8;
function moves(T, calls) {
  const F = T.foe, id = one(...T.groups).id, k = one(...NEED), act = a => calls.push({ fn: 'act', a });
  calls.push({ fn: 'votes' }, { fn: 'facts' }, { fn: 'failures' }, { fn: 'noRecall' });
  act(one({ t: 'debate' }, { t: 'debate' }, { t: 'vow', id, k }, { t: 'vow', id, k }, { t: 'recall' }, { t: 'policy', k: 'tax' }, { t: 'vow', id: 'nobody', k }));
  const bad = F.power && O.failures(T)[0];
  act(bad && roll(2) ? { t: 'expose', id: bad.id, k: bad.k } : one({ t: 'visit', id }, { t: 'visit', id: 'party' }, { t: 'expose', id, k }, { t: 'plank', id, k }, { t: 'plank', id, k }));
  calls.push({ fn: 'politics' }); if (roll(3) === 0) calls.push({ fn: 'handOver', won: true }); else if (F.power && roll(2)) act({ t: 'recall' });
  calls.push({ fn: 'votes' });
}
const jobs = [], hits = {}, reasons = {}, helped = {}, governs = {};
const one = (...list) => list[roll(list.length)];
function trouble(T) {
  const P = T.policy, F = (n, by = 100) => roll(n) / by;
  Object.assign(T, { fever: one(0, 6, 20), ward: one(0, 0, 30), roads: roll(101), roadShut: one(0, 3), ferry2: !!roll(2), tram: !!roll(2), clean: !!roll(2), paved: !!roll(2), power: one(0, 1, 2, 3, 4), turbines: one(0, 0, 1, 2, 3), quarantine: one(0, 4), broke: !!roll(2), part: 0.4 + F(60), young: roll(120) });
  Object.assign(T.bridge, { open: !!roll(3), shut: one(0, 0, 4) });
  for (const d in T.camp) T.camp[d] = one(0, 40);
  for (const g of T.groups) { T.money[g.id] = roll(g.n * 1500); T.life.std[g.id] = 0.4 + F(110); }
  Object.assign(T.life, { ship: F(101), ware: F(101), own: F(101), leaf: F(101), drive: F(80) });
  T.heat.tea = 0.6 + F(100); P.pension = 50 + roll(101); P.tarGoods = roll(81);
  T.deals = T.deals.filter(d => roll(2)); if (roll(2)) T.deals.push({ who: 'umbeya', good: 'tea', size: 40 + roll(120), offer: one('premium', 'bricks'), price: 10 + roll(12), give: null, amount: 0, cap: null, left: 9, ship: null });
  if (roll(4) === 0) T.shut.umbeya = 5;
  P.coal = roll(13); P.first = roll(3); T.pits = one(0, 0, 1, 7); T.heat.coal = 0.6 + F(180); if (roll(2)) { const n = roll(one(10, 400)); T.made.coal += n - T.goods.coal; T.goods.coal = n; }
  if (roll(3) === 0) T.deals.push({ who: 'haelin', good: 'coal', size: one(60, 240), offer: 'premium', price: 2, give: null, amount: 0, cap: null, left: 9, ship: null });
  T.learn.known = F(101);
  for (const l of T.lots) if (['school', 'clinic', 'park'].includes(l.kind) && l.on && roll(2)) l.on = 0;
  if (roll(2)) for (const g of T.groups) g.n += roll(90);
  if (T.firms.length) for (const f of T.firms) f.hands = roll(30);
  if (T.side === 'plan') {
    Object.assign(P, { wage: 20 + roll(31), spread: roll(41), foodPrice: 3 + roll(14), clothPrice: 4 + roll(14), rentPrice: 2 + roll(12), perks: roll(101), treats: roll(101), wares: roll(101) });
    Object.assign(T, { cold: F(101), tired: F(101), closed: !!roll(2) }); T.queue = { food: F(80), cloth: F(80) };
    for (const k in T.wear) T.wear[k] = roll(101); for (const k in T.target) T.target[k] = 80 + roll(60);
    for (const k in T.shift) T.shift[k] = roll(3) ? 0 : roll(60) - 45; for (const k in T.pay) T.pay[k] = 15 + roll(50); if (roll(2)) T.reforms.press = 1;
  } else {
    for (const g of T.groups) g.out = roll(g.n); // moved does not matter here
    Object.assign(P, { tax: roll(41), dole: roll(101), bread: roll(61), tariff: roll(101), wealth: one(0, 5, 20), reserve: roll(61) });
    Object.assign(T.bank, { credit: roll(90000), land: 0.7 + F(120), held: roll(61), saved: roll(4), bust: one(0, 0, 9), hit: one(0, 0.5, 2) });
    T.mono = F(90); T.suit = one(null, { w: T.week + 9, p: 0.5 }); T.strike = one(null, { at: one('mill', 'kiln', 'port'), left: 3 });
    T.price.cloth = 5 + roll(20); T.price.food = 4 + roll(16); T.price.ownFood = 0.5 + F(60); T.money.mill = roll(20000);
    for (const d in T.rent) T.rent[d] = 5 + roll(25);
  }
}
/** Two years in one go: the core carries its own state from week to week, with orders and answers on the way */
function run(S) {
  const { town, ...open } = S, T = JSON.parse(JSON.stringify(open)), plan = T.side === 'plan', request = JSON.stringify({ state: T, calls: null }), calls = [], results = [];
  // With "each" every call is compared by itself, which shows where a long run goes wrong first
  const go = c => { const before = each && JSON.stringify({ state: T, calls: [c] }), r = CALLS[c.fn](T, c) ?? null; calls.push(c); results.push(r); if (each) jobs.push({ request: before, want: JSON.parse(JSON.stringify({ state: T, results: [r] })), where: `${S.side} seed ${S.seed} week ${T.week} ${JSON.stringify(c)}` }); };
  for (let w = 0; w < 96; w++) {
    if (T.over) { if (T.over.rising || T.term > 3) break; go({ fn: 'do', a: { t: 'continue' }, foe: false }); }
    if (T.foe.power) { if (!roll(4)) { const id = one(...T.groups).id, k = one(...NEED), bad = O.failures(T)[0]; go({ fn: 'do', foe: false, a: one({ t: 'visit', id }, { t: 'plank', id, k }, { t: 'recall' }, bad ? { t: 'expose', id: bad.id, k: bad.k } : { t: 'visit', id: 'party' }) }); } governed++; go({ fn: 'step' }); lived++; continue; }
    if (T.ask) go({ fn: 'do', a: { t: 'answer', id: T.ask.id, v: roll(R.ASKS[T.ask.id].opts.length) }, foe: false });
    if (!roll(4)) { const who = one(...Object.keys(X.CAN)), good = one(...Object.keys(T.px)); go({ fn: 'do', foe: false, a: one({ t: 'build', plan: one(...Object.keys(R.PLANS)), bid: plan ? 'state' : one('cheap', 'solid', 'foreign'), d: one('harbour', 'old', 'quarry') }, { t: 'deal', who, size: one(...X.SIZES[T.sells[who][0]]), offer: one(...Object.keys(R.OFFERS)) }, { t: 'borrow', who: 'bank', size: 15000 }, { t: plan ? 'found' : 'invite', k: one(...Object.keys(R.FIRMS)), pull: 'free' }, { t: 'export', g: good, v: !!roll(2) }, { t: 'buy', g: one('timber', 'machines', 'bricks'), n: 1 + roll(20) },
      plan ? { t: 'policy', k: one('wage', 'perks', 'grain', 'home', 'wares', 'treats', 'foodPrice'), v: 20 + roll(40) } : { t: 'policy', k: one('tax', 'tariff', 'dole', 'upkeep', 'reserve', 'wealth'), v: roll(60) }, { t: 'reform', k: one(...Object.keys(L.REFORMS)) }, { t: 'repair', k: 'mill', patch: true }) }); }
    go({ fn: 'step' }); lived++;
  }
  const want = JSON.parse(JSON.stringify({ state: T, results }));
  jobs.push({ request: request.replace(/"calls":null}$/, `"calls":${JSON.stringify(calls)}}`), want, where: `${S.side} seed ${S.seed}, ${calls.length} calls from week ${S.week}` });
}
let lived = 0, governed = 0;
const each = process.argv[5] === 'each';
function sample(S) {
  const { town, ...open } = S, T = JSON.parse(JSON.stringify(open)), group = () => roll(T.groups.length), calls = [];
  // Half of the states are pushed to unusual places
  if (roll(2)) {
    T.policy.primary = roll(16) * 10; T.policy.trades = roll(16) * 10; T.policy.university = roll(16) * 10;
    T.young = roll(60); T.folk.formed += roll(4); T.week += roll(48);
    T.learn.adults.high = roll(90); T.learn.adults.trade = roll(300); T.learn.shops = roll(9);
    T.learn.away = T.learn.away.map(() => roll(80) / 7);
  }
  // Half of them get trouble as well, so that every reason comes up
  if (roll(2)) trouble(T);
  const fight = roll(3) > 0; if (fight) contest(T);
  for (let i = roll(3); i > 0; i--) calls.push({ fn: 'arrive', group: group(), k: 1 + roll(4) });
  for (let i = roll(3); i > 0; i--) { const g = group(); if (T.groups[g].n > 20) calls.push({ fn: 'leave', group: g, k: 1 + roll(3) }); }
  calls.push({ fn: 'bills' }, { fn: 'learning' }); if (roll(2)) calls.push({ fn: 'birthdays' }, { fn: 'learning' });
  calls.push({ fn: 'needs' }, { fn: 'driving' }, { fn: 'measure' }); if (S.side !== 'plan') calls.push({ fn: 'gini' });
  for (let i = 3; i--;) calls.push({ fn: 'remedies', group: group(), ...(roll(2) ? { only: one(...NEED) } : {}) });
  calls.push({ fn: 'preview', group: group(), plan: one(...Object.keys(R.PLANS)), d: one('harbour', 'old', 'quarry') }); if (S.side !== 'plan') calls.push({ fn: 'dealHelp', g: one(...Object.values(MAKES)), amount: roll(50) });
  if (fight) moves(T, calls);
  if (roll(2)) money(T, calls);
  if (roll(2)) { const own = []; business(T, own); calls.splice(roll(2) ? 0 : calls.length, 0, ...own); }
  if (roll(3) === 0) { const own = []; weeks(T, own); calls.push(...own); }
  if (T.suit && roll(3) === 0) calls.unshift({ fn: 'gift', v: roll(3) });
  const start = JSON.stringify(T), results = [];
  for (let i = 0; i < calls.length; i++) {
    const c = calls[i], before = each && c.fn === 'step' && JSON.stringify({ state: T, calls: [c] });
    const r = CALLS[c.fn](T, c) ?? null; results.push(r);
    if (before) jobs.push({ request: before, want: JSON.parse(JSON.stringify({ state: T, results: [r] })), where: `${S.side} seed ${S.seed} week ${S.week}, call ${i} ${JSON.stringify(c)}` });
  }
  const request = `{"state":${start},"calls":${JSON.stringify(calls)}}`;
  for (const c of calls) hits[c.fn] = (hits[c.fn] || 0) + 1;
  for (const g of results[calls.findIndex(c => c.fn === 'needs')]) for (const r of g.list) for (const x of r.parts) reasons[x.why] = (reasons[x.why] || 0) + 1;
  calls.forEach((c, i) => { if (c.fn === 'remedies') for (const x of results[i]) helped[x.id] = (helped[x.id] || 0) + 1; });
  for (const x of T.foe.done) governs[x.text] = (governs[x.text] || 0) + 1;
  calls.forEach((c, i) => { if (c.fn === 'act' || c.fn === 'court' || c.fn === 'mayBorrow' || c.fn === 'do' || c.fn === 'courts' || c.fn === 'judge' || c.fn === 'block') { const k = `${c.a?.t || c.t || c.fn}: ${(results[i]?.why ?? results[i] ?? 'done').replace(/\d+/g, 'N').replace(/^(Corin Ashby|Edda Marlow|Bruno Tarn|Selma Idris)/, 'X')}`; told[k] = (told[k] || 0) + 1; } });
  for (const n of T.news.slice(0, 20)) for (const w of ['opened a', 'has closed', 'come home', 'has died', 'stops working', 'lost a subject', 'spoke to', 'kept your promise', 'nothing came of it', 'back in office', 'has arrived', 'has paid', 'lost patience', 'broke your promise to the fund', 'missed a loan', 'is paid back', 'buying less', 'Everyone wants', 'A ship has brought', 'answers your tariff', 'dropped its tariff', 'learned a new trade', 'felled', 'at home and sells no more', 'would rather buy', 'court has split', 'finds no proof', 'in force', 'calling in loans', 'sold three times', 'watch the prices', 'opened its', 'have copied', 'few orders', 'too little timber', 'sell part of its stock', 'tax break', 'stays. The town', 'closed its gates', 'with a suitcase', 'worried and hires', 'another hall with', 'closes one of its halls', 'plans to close', 'stays after all', 'ten more weavers', 'ten of its looms', 'owners of the mill are worried', 'left again', 'unloaded only', 'delivered too little', 'has ended', 'needs a', 'more for the next part', 'new floor', 'is larger now', 'finished in', 'The bridge is open again', 'has collapsed', 'broken harbour road', 'undefined', 'broke the deal']) if (n.text.includes(w)) hits[w] = (hits[w] || 0) + 1;
  jobs.push({ request, want: JSON.parse(JSON.stringify({ state: T, results })), where: `${S.side} seed ${S.seed} week ${S.week}` });
}
for (const side of ['market', 'plan']) for (const seed of SEEDS.slice(first, first + many)) {
  const S = R.newGame(makeTown(seed), seed, 'normal', side), plans = Object.keys(R.PLANS);
  for (let w = 0; w < 1536; w++) {
    if (S.ask) R.act(S, { t: 'answer', id: S.ask.id, v: roll(R.ASKS[S.ask.id].opts.length) });
    if (w % 9 === 0) R.act(S, { t: 'build', plan: plans[roll(plans.length)], bid: side === 'plan' ? 'state' : Object.keys(R.BIDS)[roll(3)], d: ['harbour', 'old', 'quarry'][roll(3)] });
    if (w % 7 === 0) sample(S);
    if (w % 3 === 0) office(S);
    if (w % 48 === 0 && !S.over) run(S);
    if (side === 'plan') { S.over2 = 0; for (const g of S.groups) g.trust = Math.max(g.trust, 45); } // random orders would end most planned towns early
    R.step(S);
    if (S.over && R.act(S, { t: 'continue' })) break;
  }
}
const differ = (a, b, path = '') => {
  if (Object.is(a, b) || (a === 0 && b === 0)) return null;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return `${path}: JavaScript ${JSON.stringify(a)}, C++ ${JSON.stringify(b)}`;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = differ(a[k], b[k], `${path}.${k}`); if (d) return d; }
  return null;
};
const every = (a, b, path = '', out = []) => { // all differences, for looking closer
  if (typeof a === 'object' && typeof b === 'object' && a && b) for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) every(a[k], b[k], `${path}.${k}`, out);
  else { const d = differ(a, b, path.replace(/^\.state/, '')); if (d) out.push(d.replace('JavaScript ', '').replace(' C++ ', ' ')); }
  return out;
};
let answers, t = performance.now();
if (how === 'wasm') {
  const core = await (await import(here('../build/commcap.mjs').href)).default();
  t = performance.now();
  answers = jobs.map(j => core.ccall('commcap_run', 'string', ['string'], [j.request]));
} else {
  answers = [];
  for (let i = 0; i < jobs.length; i += 400) { // in parts, because one text can only be so long
    const r = spawnSync(fileURLToPath(here('../build/commcap-native')), { input: jobs.slice(i, i + 400).map(j => j.request).join('\n') + '\n', maxBuffer: 2 ** 31 - 1, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`The native core stopped: ${r.error || r.signal || r.status} ${r.stderr}`);
    answers.push(...r.stdout.trimEnd().split('\n'));
  }
}
const ALL = ['crowded', 'list', 'tents', 'rent', 'land', 'pension', 'profit', 'idle', 'cheapfood', 'broke', 'strike', 'tax', 'wealthtax', 'suit', 'bust', 'squeeze', 'tight', 'worn', 'pace', 'flatpay', 'lowwage', 'moved', 'cloth', 'food', 'dear', 'bigshop', 'nothing', 'queuefood', 'queuecloth', 'rentup', 'noclinic', 'noclinicfar', 'fever', 'cold', 'noschool', 'noschoolfar', 'crowdedclass', 'untaught', 'nodegree', 'ferry', 'bridgeshut', 'far', 'roads', 'roadshut', 'nohall', 'unfair', 'perks', 'closed', 'nopark', 'fullpark', 'smoke', 'coalsmoke', 'smell', 'noservice', 'noperks', 'notea', 'deartea', 'nopower', 'nocoal', 'nostreets', 'nowares', 'dearwares'];
const ms = performance.now() - t;
if (answers.length !== jobs.length) throw new Error(`${jobs.length} requests, ${answers.length} answers`);
const bad = jobs.map((j, i) => { const got = JSON.parse(answers[i]); return [j.where, got.error ? `the core stopped: ${got.error}` : each && differ(j.want, got) ? every(j.want, got).join(' | ') : differ(j.want, got)]; }).filter(x => x[1]);
console.log(`${bad.length ? 'FAIL' : 'ok  '} ${how}: ${jobs.length} states, ${bad.length} differ, ${(ms / jobs.length).toFixed(2)} ms each`, JSON.stringify(hits));
const never = ALL.filter(w => !reasons[w]), extra = Object.keys(reasons).filter(w => !ALL.includes(w));
console.log(`     ${ALL.length - never.length} of ${ALL.length} reasons came up${never.length ? '. Never: ' + never.join(', ') : ''}${extra.length ? '. Not in the list: ' + extra.join(', ') : ''}`);
if (process.argv[5] === 'all') console.log(told);
else console.log(`     ${Object.keys(told).length} different answers to decisions, ${lived} weeks lived in long runs, ${governed} of them under the opponent`);
console.log(`     ${Object.keys(helped).length} different remedies, ${Object.keys(governs).length} different orders by the opponent`);
if (process.argv[5] === 'all') console.log(helped, governs);
for (const [w, d] of bad.slice(0, 8)) console.log('    ', w, d.slice(0, each ? 900 : 300));
process.exit(bad.length ? 1 : 0);
