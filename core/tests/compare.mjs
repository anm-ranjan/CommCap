// Plays games with the JavaScript rules and gives the same states to the C++ core. Every field must match in every digit.
// Usage: node core/tests/compare.mjs native|wasm [first seed index] [number of seeds]
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = f => new URL(f, import.meta.url), js = f => import(here('../../commcap-town/js/' + f).href);
const R = await js('rules.js'), P = await js('people.js'), E = await js('learning.js'), W = await js('wants.js'), { makeTown } = await js('town.js'), { SEEDS } = await js('seeds.js');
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
};
const jobs = [], hits = {}, reasons = {};
const one = (...list) => list[roll(list.length)];
function trouble(T) {
  const P = T.policy, F = (n, by = 100) => roll(n) / by;
  Object.assign(T, { fever: one(0, 6, 20), ward: one(0, 0, 30), roads: roll(101), roadShut: one(0, 3), ferry2: !!roll(2), tram: !!roll(2), clean: !!roll(2), paved: !!roll(2), power: roll(4), quarantine: one(0, 4), broke: !!roll(2), part: 0.4 + F(60), young: roll(120) });
  Object.assign(T.bridge, { open: !!roll(3), shut: one(0, 0, 4) });
  for (const d in T.camp) T.camp[d] = one(0, 40);
  for (const g of T.groups) { T.money[g.id] = roll(g.n * 1500); T.life.std[g.id] = 0.4 + F(110); }
  Object.assign(T.life, { ship: F(101), ware: F(101), own: F(101), leaf: F(101), drive: F(80) });
  T.heat.tea = 0.6 + F(100); P.pension = roll(151); P.tarGoods = roll(81);
  T.deals = T.deals.filter(d => roll(2)); if (roll(2)) T.deals.push({ who: 'umbeya', good: 'tea', size: 40 + roll(120), offer: one('premium', 'bricks'), price: 10 + roll(12) });
  if (roll(4) === 0) T.shut.umbeya = 5;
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
  for (let i = roll(3); i > 0; i--) calls.push({ fn: 'arrive', group: group(), k: 1 + roll(4) });
  for (let i = roll(3); i > 0; i--) { const g = group(); if (T.groups[g].n > 20) calls.push({ fn: 'leave', group: g, k: 1 + roll(3) }); }
  calls.push({ fn: 'bills' }, { fn: 'learning' }); if (roll(2)) calls.push({ fn: 'birthdays' }, { fn: 'learning' });
  calls.push({ fn: 'needs' }, { fn: 'driving' }, { fn: 'measure' }); if (S.side !== 'plan') calls.push({ fn: 'gini' });
  const request = JSON.stringify({ state: T, calls }), results = calls.map(c => CALLS[c.fn](T, c) ?? null);
  for (const c of calls) hits[c.fn] = (hits[c.fn] || 0) + 1;
  for (const g of results[calls.findIndex(c => c.fn === 'needs')]) for (const r of g.list) for (const x of r.parts) reasons[x.why] = (reasons[x.why] || 0) + 1;
  for (const n of T.news.slice(0, 6)) for (const w of ['opened a', 'has closed', 'come home', 'has died', 'stops working']) if (n.text.includes(w)) hits[w] = (hits[w] || 0) + 1;
  jobs.push({ request, want: JSON.parse(JSON.stringify({ state: T, results })), where: `${S.side} seed ${S.seed} week ${S.week}` });
}
for (const side of ['market', 'plan']) for (const seed of SEEDS.slice(first, first + many)) {
  const S = R.newGame(makeTown(seed), seed, 'normal', side), plans = Object.keys(R.PLANS);
  for (let w = 0; w < 1536; w++) {
    if (S.ask) R.act(S, { t: 'answer', id: S.ask.id, v: roll(R.ASKS[S.ask.id].opts.length) });
    if (w % 9 === 0) R.act(S, { t: 'build', plan: plans[roll(plans.length)], bid: side === 'plan' ? 'state' : Object.keys(R.BIDS)[roll(3)], d: ['harbour', 'old', 'quarry'][roll(3)] });
    if (w % 7 === 0) sample(S);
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
let answers, t = performance.now();
if (how === 'wasm') {
  const core = await (await import(here('../build/commcap.mjs').href)).default();
  t = performance.now();
  answers = jobs.map(j => core.ccall('commcap_run', 'string', ['string'], [j.request]));
} else {
  const r = spawnSync(fileURLToPath(here('../build/commcap-native')), { input: jobs.map(j => j.request).join('\n') + '\n', maxBuffer: 2 ** 31 - 1, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`The native core stopped: ${r.error || r.signal || r.status} ${r.stderr}`);
  answers = r.stdout.trimEnd().split('\n');
}
const ALL = ['crowded', 'list', 'tents', 'rent', 'land', 'pension', 'profit', 'idle', 'cheapfood', 'broke', 'strike', 'tax', 'wealthtax', 'suit', 'bust', 'squeeze', 'tight', 'worn', 'pace', 'flatpay', 'lowwage', 'moved', 'cloth', 'food', 'dear', 'bigshop', 'nothing', 'queuefood', 'queuecloth', 'rentup', 'noclinic', 'noclinicfar', 'fever', 'cold', 'noschool', 'noschoolfar', 'crowdedclass', 'untaught', 'nodegree', 'ferry', 'bridgeshut', 'far', 'roads', 'roadshut', 'nohall', 'unfair', 'perks', 'closed', 'nopark', 'fullpark', 'smoke', 'smell', 'noservice', 'noperks', 'notea', 'deartea', 'nopower', 'nostreets', 'nowares', 'dearwares'];
const ms = performance.now() - t;
if (answers.length !== jobs.length) throw new Error(`${jobs.length} requests, ${answers.length} answers`);
const bad = jobs.map((j, i) => [j.where, differ(j.want, JSON.parse(answers[i]))]).filter(x => x[1]);
console.log(`${bad.length ? 'FAIL' : 'ok  '} ${how}: ${jobs.length} states, ${bad.length} differ, ${(ms / jobs.length).toFixed(2)} ms each`, JSON.stringify(hits));
const never = ALL.filter(w => !reasons[w]), extra = Object.keys(reasons).filter(w => !ALL.includes(w));
console.log(`     ${ALL.length - never.length} of ${ALL.length} reasons came up${never.length ? '. Never: ' + never.join(', ') : ''}${extra.length ? '. Not in the list: ' + extra.join(', ') : ''}`);
for (const [w, d] of bad.slice(0, 8)) console.log('    ', w, d);
process.exit(bad.length ? 1 : 0);
