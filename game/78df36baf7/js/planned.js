// The communist side. The state owns every firm: you set prices, wages, targets and where people work.
// What a market shows as a price, a planned town shows as a queue. Managers report what you want to hear, so your figures can be wrong.
import { eats, leave } from './people.js';
import { next } from './rng.js';
import { change } from './politics.js'; import * as E from './learning.js'; import { wantsWeek } from './wants.js'; import { powered } from './electric.js';
import * as R from './rules.js';

const { round } = Math, sum = (a, f) => a.reduce((t, x) => t + f(x), 0), clamp = (v, a, b) => v < a ? a : v > b ? b : v, all = S => sum(S.groups, g => g.n), G = (S, id) => S.groups.find(g => g.id === id);
const like = (S, ids, v) => { for (const g of S.groups) if (ids === '*' || ids.includes(g.id)) g.trust = clamp(g.trust + v, 0, 100); };
const party = (S, v) => { S.party = clamp(S.party + v, 0, 100); };

/** State firms. rate: units one worker makes in a week at normal effort. */
export const STATE = {
  farm: { name: 'Collective farm', good: 'food', rate: 9 }, mill: { name: 'State weaving mill', good: 'cloth', rate: 5.5 }, kiln: { name: 'State brickworks', good: 'bricks', rate: 0.5 },
  build: { name: 'State building firm' }, port: { name: 'Harbour' }, shop: { name: 'State shops' }, service: { name: 'Canteens, laundries and repairs' },
  cannery: { name: 'State cannery', good: 'fish', rate: 1 }, furniture: { name: 'State furniture works', good: 'furniture', rate: 0.5 }, engines: { name: 'State engine works', good: 'engines', rate: 0.25 },
  appliances: { name: 'State household works', good: 'appliances', rate: 0.8 },
};
export const ROLES = { ines: 'Shop manager', yara: 'Mill director', baraka: 'Farm worker' };
const TEAMS = { yara: 'party officials and directors', ines: 'shop staff', baraka: 'farm workers' };
export const TARGETED = ['farm', 'mill', 'kiln', 'cannery', 'furniture', 'engines', 'appliances'];
export const REFORMS = {
  plots: { name: 'Allow private plots', gain: 'Farm families keep what they grow in their own gardens. Much more food.', cost: 'Officials call it the first step back.', party: 9 },
  shops: { name: 'Allow small private shops', gain: 'Shorter queues, and the black market loses its customers.', cost: 'Some people get richer than others.', party: 11 },
  councils: { name: 'Give workers a say', gain: 'People work better, and managers find it harder to lie.', cost: 'Targets above 110% are no longer possible.', party: 8 },
  press: { name: 'Open the press', gain: 'Reports become honest, and officials steal less.', cost: 'Every failure is on the front page.', party: 13 },
};
const NAMES = ['Oskar Lind', 'Mirela Dorn', 'Tomo Hale', 'Vera Pasko', 'Idris Kane', 'Lena Moor', 'Joao Brandt', 'Sela Quist', 'Anton Reeve', 'Dalia Fenn'];
const manager = S => ({ name: NAMES[Math.floor(next(S) * NAMES.length)], skill: 0.82 + next(S) * 0.36 + (S.learn ? E.ideas(S) : 0), honest: 0.25 + next(S) * 0.65, since: S.week });

export function setupPlan(S) {
  const M = S.money; for (const k of ['mill', 'kiln', 'farm', 'shop', 'build', 'port', 'owners']) M[k] = 0; M.state = 68000; M.bank = 0; for (const g of S.groups) M[g.id] = g.n * 90;
  Object.assign(S.policy, { tax: 0, tariff: 0, dole: 0, wage: 30, spread: 10, foodPrice: 8, clothPrice: 9, rentPrice: 5, grain: 120, perks: 20, treats: 0, home: 0, spirits: 8 }); S.fx = 20000; S.wear = { farm: 92, mill: 88, kiln: 90 }; S.jam = {}; S.cold = 0; S.bricksOut = 0;
  Object.assign(S, { party: 56, buildPace: 1, closed: false, printed: 0, over2: 0, queue: { food: 0, cloth: 0 }, shelf: {}, landed: 0, part: 1, black: 0.05, reforms: {}, reformAt: -99, shift: Object.fromEntries(Object.keys(STATE).map(k => [k, 0])), target: Object.fromEntries(TARGETED.map(k => [k, 100])), tired: 0, stale: 0, book: { food: 0, cloth: 0 }, last: {}, seen: {}, bosses: {}, raid: 0, pay: {} });
  for (const k of ['farm', 'mill', 'kiln', 'build']) S.bosses[k] = manager(S); S.wants.maluwa = 'bricks'; S.rent = { harbour: 5, old: 5, quarry: 5 }; wagesOf(S);
}
const SKILLED = ['nandi', 'rosa', 'davi', 'karel'];
function wagesOf(S) { const P = S.policy; for (const g of S.groups) S.pay[g.id] = g.id === 'tomas' ? 20 * P.pension / 100 : g.id === 'yara' ? P.wage * (1.2 + P.perks / 100) : P.wage * (1 + (SKILLED.includes(g.id) ? P.spread / 100 : 0)); }

/** Who works where: the trade each group belongs to, plus everybody you have moved. Nobody is ever without work. */
export function hands(S) {
  const h = Object.fromEntries(Object.keys(STATE).map(k => [k, 0])); for (const g of S.groups) { const w = R.person(g.id).work; if (h[w] != null) h[w] += g.n; } for (const k in h) h[k] += S.shift[k];
  for (const k in h) if (h[k] < 0) { const big = Object.keys(h).sort((a, b) => h[b] - h[a])[0]; S.shift[big] += h[k]; S.shift[k] -= h[k]; h[big] += h[k]; h[k] = 0; } return h;
}
/** How hard people work. Pay, trust and full shops raise it; tiredness and empty shops wear it down. */
/** The part of the work at a firm that is lost through drinking. The same as hangover() in core/src/spirits.cpp. */
export const hangover = (S, k) => { const l = S.households ? S.households.list.filter(h => h.work === k) : []; return l.length ? 0.45 * sum(l, h => h.worn || 0) / l.length / 100 : 0; };
export function effort(S, k) {
  const P = S.policy, q = (S.queue.food + S.queue.cloth) / 2, t = S.target[k] ? S.target[k] / 100 : 1, b = S.bosses[k];
  return clamp((0.93 + (R.approval(S) - 45) * 0.0015 + (P.wage - 30) * 0.008 + (S.reforms.councils ? 0.08 : 0) - q * 0.12 - S.tired * (S.households ? 0.27 : 0.35) - S.stale - idleCash(S) * (S.households ? 0.08 : 0.22) - hangover(S, k) + (t - 1) * 0.55) * (b ? (S.week - b.since < 6 && b.since > 0 ? 0.88 : b.skill) : 1), 0.35, 1.5);
}
const open = (S, k) => { const f = S.firms.find(f => f.k === k); return !!f && !!S.lots.find(l => l.id === f.lot).on; };
/** Money saved because there is nothing to buy with it. 0: normal savings, 1: pay has lost its meaning. */
export const idleCash = S => clamp((sum(S.groups, g => S.money[g.id]) / all(S) - 450) / 1100, 0, 1);
/** How much of its normal output a firm still reaches with the machines it has */
export const fit = (S, k) => S.jam[k] ? 0.25 : clamp(0.45 + (S.wear[k] ?? 100) / 100 * 0.65, 0.45, 1);
export const REPAIR = { machines: 2, cost: 1500, patch: 1000 };
/** A plan that counts pieces gets pieces. Buyers abroad pay less for them than for goods that had to please a customer. */
export const quality = S => S.reforms.councils ? 0.8 : 0.65;
/** What the world pays for a brick once this many go abroad each week */
export const brickPrice = S => round(80 * clamp(1.3 - S.bricksOut * 0.013, 0.3, 1));
/** How many people a firm can use. Beyond that, more hands change nothing, so the order is refused. */
export const room = (S, k) => (['shop', 'service'].includes(k) ? round({ shop: 60, service: 50 }[k] * Math.max(1, all(S) / S.folk.start)) : { farm: 110, mill: 120, kiln: 86, build: 66, port: 60 }[k]) || R.FIRMS[k].jobs * (S.firms.find(f => f.k === k)?.size || 1);
/** What a pair of hands makes at the looms of today, with the skill there is */
export const loomLevel = S => (1 + 0.45 * S.mill.level * E.loomFit(S) * powered(S)) * S.mill.skill;
/** Shops need one household for about 18 that they serve */
export const clerks = S => Math.ceil(all(S) / 18);
/** How many more people the state shops need to hand out everything that people want to buy */
export const shopsLack = S => Math.max(0, Math.ceil(clerks(S) / (S.reforms.shops ? 1.3 : 1)) - hands({ groups: S.groups, shift: { ...S.shift } }).shop);
export const exists = (S, k) => !R.FIRMS[k] || open(S, k);

export function stepPlan(S) {
  S.week++; const P = S.policy, n = all(S), pay = (a, b, x, w) => R.pay(S, a, b, x, w), take = (g, x, why) => pay(g.id, 'state', Math.min(S.money[g.id], x), why); wagesOf(S);
  let traffic = 0; R.events(S); R.market(S); R.worldPrices(S); if (S.week % 4 === 0 && !S.quarantine) traffic += R.ships(S);
  for (const k of ['dump', 'aid', 'quarantine', 'drought', 'water', 'ward', 'raid']) if (S[k] > 0) S[k]--; R.feverWeek(S); for (const k in S.shut) if (--S.shut[k] <= 0) { delete S.shut[k]; R.say(S, `${R.PARTNERS[k].name} trades again.`, 'good'); }
  const h = hands(S), part = S.part += (clamp(1 + (S.money.state + 5500) / 12000, 0.5, 1) - S.part) * 0.3, broke = S.broke = part < 0.97; S.mill.jobs = Math.min(82, h.mill); { const top = 1 + (count(S, 'vocational') ? 0.12 * E.skillFit(S) : 0) + E.ideas(S); S.mill.skill = clamp(S.mill.skill + clamp(top - S.mill.skill, -0.002, 0.0012 * E.training(S)), 0.7, 1.22); }

  // Production. What is made, and what the managers write down.
  const made = {}, norm = {}; for (const k of TARGETED) {
    if (!exists(S, k)) continue; const F = STATE[k], cap = room(S, k), w = Math.min(h[k], cap), level = (k === 'farm' ? 1 : E.reading(S)) * (k === 'mill' ? loomLevel(S) : k === 'engines' ? E.engineFit(S) : 1) * (R.FIRMS[k] ? powered(S) : 1);
    norm[k] = w * F.rate * level; let x = norm[k] * effort(S, k) * fit(S, k); if (k === 'farm') x = x * (S.drought ? 0.5 : 1) + (S.reforms.plots ? 95 * (S.drought ? 0.6 : 1) : 0); if (k === 'kiln') x = Math.min(x, linked(S) ? 60 : S.ferry2 ? 36 : 26);
    const use1 = k === 'furniture' ? Math.ceil(w * 0.08) : 0; if (use1) { if (S.goods.timber < use1 + 36) x /= 3; else R.use(S, 'timber', use1); }
    const got = x + (S.last[k]?.rest || 0), whole = Math.floor(got); made[k] = whole; R.make(S, F.good, whole);
    const b = S.bosses[k], lie = S.reforms.press ? 0.05 : clamp((1 - (b ? b.honest : 0.6)) * (S.reforms.councils ? 0.5 : 1), 0, 1), goal = norm[k] * S.target[k] / 100, said = Math.max(whole, whole + (goal - whole) * lie);
    S.last[k] = { rest: got - whole, made: whole, said: round(said), goal: round(goal) }; if (F.good in S.book) S.book[F.good] = clamp(S.book[F.good] + (said - whole), 0, 4000);
  }
  const spareBricks = Math.max(0, S.goods.bricks - 170); S.bricksOut += (spareBricks - S.bricksOut) * 0.1; if (spareBricks) { R.use(S, 'bricks', spareBricks); pay('abroad', 'state', spareBricks * brickPrice(S), 'Bricks sold abroad'); traffic += spareBricks; }
  // Machines wear out, faster under high targets. Nobody reports it, because repairs stop the work and the plan does not wait.
  for (const k in S.jam) if (--S.jam[k] <= 0) delete S.jam[k];
  for (const k of TARGETED) if (exists(S, k)) { S.wear[k] = clamp((S.wear[k] ?? 100) - 0.34 * (S.target[k] / 100) * (S.target[k] / 100), 0, 100); if (!S.jam[k] && S.wear[k] < 45 && next(S) < (45 - S.wear[k]) / 45 * 0.06) { S.jam[k] = 5; R.say(S, `${STATE[k].name}: a worn-out machine has broken, and most of the work stops for five weeks. The manager says nobody warned him.`, 'bad'); } }
  const push = sum(TARGETED.filter(k => exists(S, k)), k => (S.target[k] - 100) * h[k]) / Math.max(1, sum(TARGETED.filter(k => exists(S, k)), k => h[k])) / 100; S.tired = clamp(S.tired + push * 0.03 - 0.005, 0, 1);

  // Without rivals or reward, work slowly settles into routine
  // Better pay for skill and a say for workers slow it, and both together reverse it
  S.stale = clamp(S.stale + 0.0009 - Math.min(P.spread, 40) * 0.00002 - (S.reforms.councils ? 0.0005 : 0), 0, 0.3); if (S.week % 96 === 0 && S.stale > 0.05) R.say(S, 'Davi Santor: "Whether I do it well or badly, I am paid the same. So people stop asking."', 'bad', 'davi');

  // Grain from abroad, on your order
  const grain = S.quarantine ? 0 : Math.min(broke ? Math.min(P.grain, 120) : P.grain, Math.max(0, Math.floor((S.fx - (S.queue.food > 0.1 ? 0 : 2000)) / R.RULES.food.abroad))); S.landed = grain; if (grain < P.grain && !S.quarantine) R.tell(S, 'nograin', 'The grain ships want foreign money, and we have none left.', 'bad', null, 40); if (grain) { R.make(S, 'food', grain); pay('state', 'abroad', grain * R.RULES.food.abroad, 'Grain from abroad'); traffic += grain; }
  if (S.goods.food > 2200) R.use(S, 'food', S.goods.food - 2200);

  // Goods that never reach the shops. The emptier the shelves and the fuller the pockets, the better the hidden trade pays.
  const purse = sum(S.groups, g => S.money[g.id]) / n, loose = clamp((purse - 140) / 500, 0, 1), q = S.queue;
  const pull = clamp((q.food + q.cloth) * 0.5 + loose * 0.25 + idleCash(S) * 0.3 + P.perks / 500, 0, 1) * (S.reforms.shops ? 0.3 : 1) * (S.reforms.press ? 0.7 : 1) * (S.raid ? 0.35 : 1); S.black += (pull - S.black) * 0.08; const gone = {};
  for (const [g, price] of [['food', 20], ['cloth', 24]]) { const lost = R.use(S, g, Math.floor((made[g === 'food' ? 'farm' : 'mill'] || 0) * (0.02 + S.black * 0.12))); gone[g] = lost; if (!lost) continue; S.book[g] = clamp(S.book[g] + lost * (S.reforms.press ? 0.1 : 0.7), 0, 4000); for (const b of S.groups) if (b.id !== 'yara' && b.id !== 'ines') { const x = Math.min(S.money[b.id] * 0.05, lost * price * b.n / n); pay(b.id, 'ines', x * 0.4); pay(b.id, 'yara', x * 0.6); } }

  // The shops sell at your prices. If there is not enough, people queue, and their money stays in the drawer.
  const wantCloth = round(n * clamp(1.46 - P.clothPrice * 0.05, 0.4, 1.3) * (1 + loose * 0.5)), mouths = sum(S.groups, eats), wantFood = round(mouths * (1.06 - P.foodPrice * 0.008) * (1 + loose * 0.12)), staff = clamp(h.shop / clerks(S) * (S.reforms.shops ? 1.3 : 1), 0.4, 1);
  // What you promise abroad leaves before the shops open
  let sent = 0; if (S.sell.cloth) { const had = S.goods.cloth; traffic += R.exportSale(S, 'cloth', Math.min(40, S.goods.cloth)); sent = had - S.goods.cloth; }
  for (const [g, want, price, why] of [['food', wantFood, P.foodPrice, 'Food sold'], ['cloth', wantCloth, P.clothPrice, 'Cloth sold']]) {
    const got = R.use(S, g, Math.min(Math.ceil(want * staff), S.goods[g])); for (const b of S.groups) take(b, got * price * (g === 'food' ? eats(b) / mouths : b.n / n), why);
    const lack = clamp(1 - got / want, 0, 1) * (S.reforms.shops ? 0.7 : 1); q[g] += (lack - q[g]) * 0.16; S.shelf[g] = { want, got, gone: gone[g] || 0, sent: g === 'cloth' ? sent : 0, left: S.goods[g], staff }; if (S.week % 4 === 0) S.shelf[g + 'Was'] = [S.shelf[g + 'Was']?.[1] ?? q[g], q[g]];
    if (S.goods[g] < 20 && S.book[g] > 250) { R.tell(S, 'empty' + g, `The books say there are ${round(S.book[g]).toLocaleString('en')} ${g} in store. The shelves are empty. Somebody has been writing down what you wanted to read.`, 'bad', 'ines', 70); S.book[g] = 0; S.seen[g] = S.week; }
  }
  // Coffee, soap and shoes from abroad: they cost foreign money, and bring in the crowns that people cannot spend otherwise
  { const can = P.treats && !S.quarantine && !broke ? clamp((S.fx - R.promisedFx(S)) / (n * P.treats / 100 * 7), 0, 1) : P.treats ? 0 : 1; S.life.ship += (can - S.life.ship) * 0.2; }
  if (P.treats && !S.quarantine && S.fx > 3000 && !broke) { const x = Math.min(S.fx - 3000, n * P.treats / 100 * 7); pay('state', 'abroad', x, 'Goods from abroad'); for (const g of S.groups) take(g, Math.min(Math.max(0, S.money[g.id] - g.n * 120) * 0.08, x * 1.6 * g.n / n), 'Goods from abroad sold'); }

  // Things worth saving for: a wardrobe, an engine for the boat, good fish. What is sold at home cannot earn foreign money.
  S.homeSold = 0;
  if (P.home)
    for (const f of S.firms) {
      const g = R.makes(f.k), price = round(R.PRODUCTS[g].base * 1.5);
      if (!S.last[f.k]) continue;
      const spare = S.groups.map(b => Math.max(0, S.money[b.id] - b.n * 200)), purse = sum(spare, x => x);
      const sold = R.use(S, g, Math.min(R.spare(S, g), Math.ceil(S.last[f.k].made * P.home / 100), Math.floor(purse * 0.04 / price)));
      if (sold) S.groups.forEach((b, i) => take(b, sold * price * spare[i] / purse, 'Factory goods sold at home'));
      S.homeSold += sold * price;
      if (g === 'appliances') S.life.sold = sold;
    }
  traffic += wantsWeek(S);

  // Factories for export
  for (const f of S.firms) { const F = R.FIRMS[f.k], l = S.lots.find(l => l.id === f.lot), g = R.makes(f.k); f.hands = f.want = l.on ? Math.min(h[f.k], F.jobs * f.size) : 0; if (f.grow && --f.grow === 0) { f.size++; l.up = f.size - 1; R.say(S, `The ${F.name.toLowerCase()} has opened another hall.`, 'good'); } if (l.on && S.week - f.born === 96) R.say(S, `Others have copied what the ${F.name.toLowerCase()} makes, and its price is slipping. New machines would put it ahead again.`, 'bad'); if (l.on && S.sell[g]) traffic += R.exportSale(S, g, Math.min(R.spare(S, g), Math.floor(F.jobs * f.size * STATE[f.k].rate * 1.5))); if (S.goods[g] > 500) R.exportSale(S, g, S.goods[g] - 500); }
  for (const l of S.lots) if (l.rise && --l.rise === 0) { delete l.rise; l.on = S.week; }
  pay('abroad', 'state', S.quarantine ? 500 : clamp(h.port / 44, 0.3, 1.15) * 1400 + traffic * 6 + S.deals.length * 220, 'Harbour');

  // Canteens and laundries take in crowns that would otherwise lie in a drawer, and need nothing from abroad
  { const x = Math.min(h.service, room(S, 'service')) * 30; for (const g of S.groups) take(g, Math.min(Math.max(0, S.money[g.id] - g.n * 90) * 0.08, x * g.n / n), 'Canteens and laundries'); }
  // Everybody is paid by the state, whether there is anything to do or not
  // An empty treasury pays the share it can afford, so every crown you find shows up in people's pay
  for (const g of S.groups) pay('state', g.id, g.n * S.pay[g.id] * part, g.id === 'tomas' ? 'Pensions' : 'Wages');
  for (const g of S.groups) { take(g, g.n * P.rentPrice, 'Rent'); take(g, g.n * 4.4, 'Fees and services'); } { const bill = n * 0.8 + P.perks * 9 + sum(TARGETED.filter(k => k !== 'farm' && exists(S, k)), k => h[k]) * 2.2, x = Math.min(bill, Math.max(bill * 0.4, S.fx)); pay('state', 'abroad', x, 'Coal, medicine and other imports'); S.cold += (1 - x / bill - S.cold) * 0.15; if (S.cold > 0.2) R.tell(S, 'cold', 'The coal ship did not unload. Without foreign money the stoves stay cold and the clinic runs out of medicine.', 'bad', 'nandi', 60); }
  for (const id of ['yara', 'ines']) pay(id, 'abroad', Math.max(0, S.money[id] - G(S, id).n * 260) * 0.12); // hidden money goes into things from abroad
  for (const d in R.DISTRICTS) S.rent[d] = P.rentPrice;
  const keep = P.upkeep / 100 * (broke ? part * 0.6 : 1), built = count(S, 'clinic') + count(S, 'school') + count(S, 'vocational'); pay('state', 'abroad', (130 + count(S, 'flats') * 95 + (S.bridge.open ? 60 : 0) + (S.tram ? 80 : 0)) * keep, 'Upkeep');
  { const staff = Math.max(0, count(S, 'clinic') - 1) * 180 * part, bill = E.bills(S); pay('state', 'nandi', staff * 0.7, 'Clinics'); pay('state', 'abroad', staff * 0.3, 'Clinics'); pay('state', 'rosa', bill.primary * part * 0.8, 'Primary schools'); pay('state', 'abroad', bill.primary * part * 0.2, 'Primary schools'); pay('state', 'rosa', bill.trades * part, 'Vocational school'); pay('state', 'abroad', Math.min(bill.university, Math.max(0, S.fx)), 'University places abroad'); R.centres(S, part); }
  const real = keep * (S.reforms.press ? 1 : 0.86 + 0.14 * (S.bosses.build ? S.bosses.build.honest : 1)); S.roads = clamp(S.roads - 0.42 - R.carWear(S) + 0.46 * real, 0, 100); R.accidents(S, real);
  S.buildPace = clamp(h.build / 38, 0.1, 1.7) * effort(S, 'build') * 1.15; R.works(S); if (S.money.state < 0) pay('state', 'abroad', -S.money.state * 0.2 / R.YEAR, 'Interest'); R.loans(S);
  // Firms keep no money of their own: exports come to you, and what is spent on sites buys materials abroad
  for (const k of ['mill', 'kiln', 'farm', 'shop', 'port', 'cannery', 'furniture', 'engines', 'appliances']) if (S.money[k]) pay(k, 'state', S.money[k], 'Exports'); if (S.money.build) pay('build', 'abroad', S.money.build);

  // The party watches two things: whether the plan is met on paper, and whether its own people live well
  const met = sum(Object.values(S.last), l => l.goal ? Math.min(1.1, l.said / l.goal) : 1) / Math.max(1, Object.keys(S.last).length), nref = Object.keys(S.reforms).length;
  const goal = clamp(12 + met * 30 + P.perks * 0.22 + (R.approval(S) - 40) * 0.5 + (S.money.state > 0 ? 5 : -10) - nref * 3 + (sum(TARGETED, k => S.target[k]) / TARGETED.length - 100) * 0.15 - Math.min(12, S.printed / 8000), 0, 100); S.party += (goal - S.party) * 0.02;
  if (S.printed > 0) S.printed = Math.max(0, S.printed - 120); if (S.closed && S.week % 4 === 0) like(S, '*', -0.35);
  R.people(S); if (S.week % 12 === 0 && !S.closed && S.policy.spread < 15 && S.rival.life > 46 && G(S, 'davi').n > 12) { const g = G(S, S.week % 24 ? 'davi' : 'nandi'); if (g.n > 12) { leave(S, g); R.tell(S, 'drain', 'Skilled people are leaving. Elsewhere, their work earns twice as much.', 'bad', g.id, 72); } }
  for (const g of Object.keys(q)) if (q[g] > 0.2) R.tell(S, 'queue' + g, g === 'food' ? 'The queue for bread starts at four in the morning.' : 'There is a queue at the cloth shop. Nobody knows what is being sold, but everybody has joined it.', 'bad', g === 'food' ? 'tomas' : 'rosa', 60);
  if (S.black > 0.35) R.tell(S, 'black', 'On the quay you can buy anything, at three times the price.', 'bad', 'jonah', 70); if (S.tired > 0.4) R.tell(S, 'tired', 'Amara Tobin: "We run the looms until somebody faints. Then we run them faster."', 'bad', 'amara', 60);
  if (S.broke) R.tell(S, 'broke', `The treasury is empty. Wages are paid at ${round(part * 100)}%.`, 'bad', null, 24);
  // If the streets have had enough, no congress can save you
  S.over2 = R.approval(S) < 23 ? S.over2 + 1 : Math.max(0, S.over2 - 1); if (S.over2 === 4) R.say(S, 'Crowds stand in front of the town hall every evening. If life does not improve soon, they will not go home.', 'bad');
  R.finishWeek(S); if (!S.over && S.over2 > 26 && S.foe.power) { R.say(S, `The square is full. ${R.foe(S).name} has resigned, and you are called back.`, 'good'); change(S, false); } if (!S.over && S.over2 > 26) { S.over = { votes: congress(S), won: false, rising: true }; S.past.push({ term: S.term, ...S.over }); } return S;
}
/** Other countries do not take the town's own money. What is earned abroad can be spent abroad, and nothing else. */
export const FOREIGN = { Upkeep: 0.4, 'Bricks sold abroad': 0.75, Repairs: 0.5, Clinics: 0.5, 'Primary schools': 0.4, 'State factories': 0.5, Inspections: 0, Harbour: 0.2 };
const count = (S, k, d) => R.count(S, k, d), linked = S => R.linked(S);
/** The congress weighs the mood in the streets a little more than its own comfort */
export const congress = S => round(0.6 * R.streets(S) + 0.4 * clamp((S.party - (S.foe?.inner || 0) - 25) * 2, 0, 100));

// ---------- Needs that only a planned town knows ----------
/** How many had to leave the trade they knew. Newcomers never had one here, so they do not count. */
const sentAway = (S, w) => { const own = S.groups.filter(g => R.person(g.id).work === w); return Math.max(0, -(S.shift[w] || 0) - Math.max(0, sum(own, g => g.n - R.person(g.id).n))); };
export function planNeeds(S, g, L, net) {
  const p = R.person(g.id), P = S.policy, q = S.queue; L('health', 'cold', S.cold * 75, {}); if (p.work !== 'owner' && p.work !== 'pension') L('cost', 'nothing', idleCash(S) * 38 * (1 - P.treats / 160), { save: round(S.money[g.id] / g.n) }); if (S.wear[p.work] != null) L('work', 'worn', Math.max(0, 65 - S.wear[p.work]) * 0.7, { k: p.work });
  if (p.work === 'pension') L('work', 'pension', clamp(18 + (100 - P.pension) * 0.5, 0, 60), {}); else {
    L('work', 'pace', S.tired * 55 + Math.max(0, (S.target[p.work] || 100) - 105) * 0.5, { t: S.target[p.work] || 100 }); L('work', 'flatpay', SKILLED.includes(g.id) ? Math.max(0, 22 - P.spread) * 1.1 : 0, {}); L('work', 'lowwage', Math.max(0, 34 - P.wage) * 2.2, { wage: P.wage });
    if (p.work !== 'owner') L('work', 'moved', Math.min(24, sentAway(S, p.work) * 0.5), { n: sentAway(S, p.work) });
  }
  if (S.broke) L('work', 'broke', 10 + (1 - S.part) * 60, {}); if (p.work !== 'owner') L('rest', 'noservice', Math.max(0, 1 - hands(S).service / (all(S) * 0.055)) * 16, {}); const own = p.work === 'owner' ? 0.25 : 1; // special shops
  L('cost', 'queuefood', q.food * 120 * own, { q: round(q.food * 100) }); L('cost', 'queuecloth', q.cloth * 75 * own, { q: round(q.cloth * 100) });
  L('cost', 'food', Math.max(0, P.foodPrice * eats(g) / g.n / net - 0.2) * 210, { price: P.foodPrice, set: 1 }); if (p.work !== 'owner') L('cost', 'rentup', Math.max(0, P.rentPrice - 5) * 7, { rent: P.rentPrice }); L('cost', 'cloth', Math.max(0, P.clothPrice / net - 0.24) * 170, { price: P.clothPrice, set: 1 });
  if (p.work !== 'owner') L('faith', 'perks', P.perks * (S.reforms.press ? 0.42 : 0.24), {}); else L('rest', 'noperks', Math.max(0, 40 - P.perks) * 0.8, {}); L('faith', 'closed', S.closed ? 30 : 0, {});
}
export function planRemedies(S, g, add, only, { plus }) {
  const p = R.person(g.id), d = p.home, P = S.policy, set = (id, text, k, v, f) => { if (S.policy[k] !== v) add(id, text, ['budget', k], f || (T => { T.policy[k] = v; wagesOf(T); })); };
  const less = (k, x) => T => { T.queue[k] *= x; }, clerk = () => add('clerks', 'Move people to the shops, because the goods are there', ['budget', 'shop'], T => { less('food', 0.2)(T); less('cloth', 0.2)(T); });
  for (const n of R.worst(S, g).filter(n => !only || n.k === only).slice(0, only ? 9 : 4)) for (const x of n.parts) switch (x.why) {
    case 'list': add('flats', `Order flats in ${R.DISTRICTS[d]}`, ['build', 'flats', d], plus('flats', d)); add('crews', 'Move more people to the building firm', ['budget', 'build'], null, true); break;
    case 'queuefood': if (S.goods.food > 20 && shopsLack(S) > 0) clerk(); add('grain', 'Order more grain from abroad', ['budget', 'grain'], less('food', 0.5), true); add('farmhands', 'Move people to the farm', ['budget', 'farm'], less('food', 0.6)); if (!S.reforms.plots) add('plots', 'Allow private plots', ['budget', 'reforms'], less('food', 0.35)); break;
    case 'queuecloth': if (S.goods.cloth > 20 && shopsLack(S) > 0) clerk(); add('millhands', 'Move people to the mill', ['budget', 'mill'], less('cloth', 0.6), true); if (S.mill.level < 6) add('looms', 'Order new looms for the mill', ['build', 'looms'], less('cloth', 0.4)); if (P.clothPrice < 16) add('clothup', 'Raise the price of cloth, so fewer people queue', ['budget', 'clothPrice'], less('cloth', 0.7)); if (!S.reforms.shops) add('shops', 'Allow small private shops', ['budget', 'reforms'], less('cloth', 0.5)); break;
    case 'food': set('fooddown', 'Lower the price of food', 'foodPrice', Math.max(3, P.foodPrice - 2)); if (p.work === 'pension') set('pension', 'Raise the pensions', 'pension', Math.min(150, P.pension + 30)); else set('wage', 'Raise wages', 'wage', Math.min(50, P.wage + 4)); break; case 'cloth': set('clothdown', 'Lower the price of cloth', 'clothPrice', Math.max(3, P.clothPrice - 2)); break;
    case 'rent': case 'rentup': set('rentdown', 'Lower the rent', 'rentPrice', Math.max(1, P.rentPrice - 2), T => { T.policy.rentPrice = Math.max(1, P.rentPrice - 2); for (const k in T.rent) T.rent[k] = T.policy.rentPrice; }); break;
    case 'lowwage': set('wage', 'Raise wages', 'wage', Math.min(50, P.wage + 4)); break; case 'flatpay': set('spread', 'Pay skilled work better', 'spread', 30); break; case 'pension': set('pension', 'Raise the pensions', 'pension', Math.min(150, P.pension + 30)); break;
    case 'pace': add('target', 'Lower the targets, and let people rest', ['budget', 'targets'], T => { T.tired *= 0.4; for (const k in T.target) T.target[k] = Math.min(100, T.target[k]); }); break;
    case 'moved': add('back', 'Let people return to the work they know', ['budget', p.work], T => { T.shift[p.work] = 0; }); break;
    case 'perks': set('perks', 'Close the special shops for officials', 'perks', 0); break; case 'noperks': set('perksup', 'Give officials more', 'perks', 40); break; case 'closed': add('exits', 'Open the border again', ['act', 'border'], T => { T.closed = false; }); break;
    case 'cold': add('sellcloth', 'Sell cloth abroad for foreign money', ['trade', 'sell'], S.sell.cloth ? null : T => { T.cold = 0; }, true); if (P.grain > 0) add('lessgrain', 'Order less grain, so coal can be paid', ['budget', 'grain'], T => { T.cold *= 0.4; }); if (P.treats) set('lesstreats', 'Bring in fewer goods from abroad', 'treats', 0, T => { T.cold *= 0.4; }); add('loan', 'Borrow foreign money', ['budget', 'loan'], T => { T.cold = 0; }); break;
    case 'nothing': set('treats', 'Bring in coffee, soap and shoes from abroad', 'treats', Math.min(100, P.treats + 40)); if (!S.firms.length) add('found', 'Order a factory that makes things worth saving for', ['build', 'industry'], null, true); else if (P.home < 100) add('home', 'Sell more factory goods in your own shops', ['budget', 'home'], null, true); add('clothup', 'Raise the price of cloth, so savings return to the state', ['budget', 'clothPrice'], null, true); break;
    case 'worn': add('repair', 'Stop hoping, and replace the worn machines', ['budget', p.work], T => { T.wear[p.work] = 100; }); break;
    case 'broke': add('print', 'Print money, and pay for it with longer queues', ['budget', 'print'], T => { T.broke = false; }, true); break; case 'crowdedclass': case 'untaught': case 'nodegree': E.learnRemedies(S, x, add, d, plus('school', d)); break; case 'fever': add('ward', 'Set up a fever ward in the festival hall', ['build', 'ward'], T => { plus('ward')(T); T.fever = round(T.fever / 2); }, 'Halves the fever'); add('doctors', R.DOCTOR_TEXT, ['act', 'doctors'], R.doctorsHelp, 'Works at once'); add('clinic', `Order a clinic in ${R.DISTRICTS[d]}`, ['build', 'clinic', d], plus('clinic', d)); break;
    case 'noclinic': case 'noclinicfar': case 'noschool': case 'noschoolfar': { const k = x.why.startsWith('noclinic') ? 'clinic' : 'school'; add(k, `Order a ${k === 'school' ? 'primary school' : k} in ${R.DISTRICTS[d]}`, ['build', k, d], plus(k, d)); if (x.why.endsWith('far') && !S.bridge.open) add('bridge', 'Order the bridge', ['build', 'bridge'], plus('bridge')); break; }
    case 'ferry': add('bridge', 'Order the bridge over the river', ['build', 'bridge'], plus('bridge'), true); add('ferry', 'Order a second ferry, quick and cheap', ['build', 'ferry'], plus('ferry')); break; case 'far': add('tram', 'Order a tram line over the bridge', ['build', 'tram'], plus('tram')); break;
    case 'roads': case 'roadshut': case 'bridgeshut': if (x.why === 'bridgeshut') add('ferry', 'Order a second ferry until the bridge is repaired', ['build', 'ferry'], plus('ferry')); else add('roads', 'Resurface the roads', ['build', 'roads'], plus('roads')); if (P.upkeep < 130) add('upkeep', 'Spend more on upkeep', ['budget', 'upkeep'], T => { T.roads = 90; T.roadShut = 0; T.bridge.shut = 0; }); break;
    case 'noservice': add('service', 'Send people to run canteens and laundries', ['budget', 'service'], T => { T.shift.service += 16; T.shift.port -= 16; }, true); break;
    case 'nohall': add('hall', 'Order a larger festival hall', ['build', 'hall'], plus('hall')); break; case 'nopark': add('park', `Order a park in ${R.DISTRICTS[d]}`, ['build', 'park', d], plus('park', d)); break; case 'smoke': case 'coalsmoke': case 'smell': add('clean', 'Order tall chimneys and drains', ['build', 'clean'], plus('clean')); break;
  }
}

/** Why the shelves are not full, in the player's words, largest loss first. The screen shows these with the number of pieces each one costs. */
export function shelfWhy(S, g) {
  const s = S.shelf[g], P = S.policy, k = g === 'food' ? 'farm' : 'mill', o = [], h = hands({ groups: S.groups, shift: { ...S.shift } }); if (!s) return o; const need = s.want - s.got; if (need < s.want * 0.03) return o;
  const idle = STATE[k].rate * (g === 'cloth' ? loomLevel(S) * E.reading(S) : 1) * Math.min(h[k], room(S, k));
  if (g === 'food' && P.grain > S.landed) o.push([P.grain - S.landed, S.quarantine ? 'The harbour is closed, so no grain can land.' : S.broke && S.landed >= Math.min(P.grain, 120) ? 'The treasury is empty, so only emergency grain is bought.' : `You ordered ${P.grain} grain, but the foreign money paid for only ${S.landed}.`]);
  if (s.staff < 1 && s.left > 20) o.push([s.want * (1 - s.staff), `There are goods in store, but the shops have too few people to hand them out: ${h.shop}, and they need about ${clerks(S)}.`]);
  if (S.stores) { const late = sum(S.stores.list, x => (x.shelves?.[g] ? x.shelves[g].late * x.shelves[g].want : 0)); if (late > 5) o.push([late, `About ${round(late)} a week lie somewhere else in town, because there are too few carts. People at the harbour drive them.`]); }
  if (s.sent) o.push([s.sent, `${s.sent} pieces a week go abroad before your shops open.`]);
  if (s.gone > 5) o.push([s.gone, `About ${s.gone} a week vanish into the hidden trade on the quay.`]);
  if (S.jam[k]) o.push([idle * 0.7, `${STATE[k].name}: the machines stand still for ${S.jam[k]} more weeks.`]); else if (fit(S, k) < 0.93) o.push([idle * (1 - fit(S, k)), `Worn machines cost about ${round(idle * (1 - fit(S, k)))} a week.`]);
  if (g === 'cloth' && S.mill.level && E.skillFit(S) < 0.95) { const x = idle * (1 - (1 + 0.45 * S.mill.level * E.loomFit(S)) / (1 + 0.45 * S.mill.level)); o.push([x, `The looms need ${round(E.wanted(S))} trained people and have ${round(E.trained(S))}. That costs about ${round(x)} a week.`]); }
  const e = effort(S, k); if (e < 0.9) o.push([idle * (1 - e), `People work at ${round(e * 100)}% of a normal pace. ${hangover(S, k) > 0.06 ? 'Many of them drink.' : S.tired > 0.3 ? 'They are tired.' : S.bosses[k]?.skill < 0.9 ? 'A better manager would help most.' : S.stale > 0.12 ? 'Work has become routine. Better pay for skill and a say for workers would change that.' : idleCash(S) > 0.3 ? 'Their savings are useless to them.' : 'Better pay and full shops would help.'}`]);
  if (S.drought && g === 'food') o.push([idle * 0.5, 'The drought has halved the harvest.']);
  if (h[k] < room(S, k)) o.push([1, `The ${k} has room for ${room(S, k) - h[k]} more households. Each makes about ${Math.max(1, round(STATE[k].rate * (g === 'cloth' ? loomLevel(S) * E.reading(S) : 1) * e * fit(S, k)))} a week.`]);
  return o.sort((a, b) => b[0] - a[0]).slice(0, 4).map(x => x[1]);
}

// ---------- Questions only this side is asked. The words are in stories.js. ----------
const lied = S => TARGETED.filter(k => S.last[k] && S.last[k].said - S.last[k].made > S.last[k].goal * 0.12 && S.bosses[k]).sort((a, b) => S.last[b].said / S.last[b].goal - S.last[a].said / S.last[a].goal)[0];
export const PLAN_ASKS = {
  breadline: { side: 'plan', can: S => S.week > 40 && S.queue.food > 0.13, weight: S => 3 + S.queue.food * 10, gap: 90, opts: [
    S => { R.pay(S, 'state', 'abroad', 7000, 'Grain from abroad'); R.make(S, 'food', 900); like(S, ['tomas', 'rosa', 'palesa'], 5); }, S => { S.policy.foodPrice = Math.min(14, S.policy.foodPrice + 3); like(S, '*', -4); party(S, -3); }, S => { like(S, '*', -5); party(S, 5); }] },
  books: { side: 'plan', can: S => S.week > 50 && !!lied(S), weight: () => 3, gap: 100, before: S => { S.asks.firm = lied(S); }, opts: [
    S => { const k = S.asks.firm; S.bosses[k] = { ...manager(S), honest: 0.85 }; S.book = { food: 0, cloth: 0 }; party(S, -8); like(S, '*', 3); }, S => { const b = S.bosses[S.asks.firm]; if (b) b.honest = Math.min(0.9, b.honest + 0.25); S.target[S.asks.firm] = Math.min(100, S.target[S.asks.firm]); party(S, -2); }, S => { const b = S.bosses[S.asks.firm]; if (b) b.honest = Math.max(0.05, b.honest - 0.3); party(S, 6); like(S, ['rosa', 'amara', 'davi'], -6); }] },
  more: { side: 'plan', can: S => S.week > 60 && S.target.mill <= 110 && !S.reforms.councils, weight: () => 2, gap: 130, opts: [
    S => { S.target.mill = Math.min(140, S.target.mill + 20); S.target.kiln = Math.min(140, S.target.kiln + 20); party(S, 7); like(S, ['amara', 'davi', 'themba', 'palesa'], -5); }, S => { party(S, -7); like(S, ['amara', 'themba'], 5); }, S => { for (const k in S.bosses) S.bosses[k].honest = Math.max(0.05, S.bosses[k].honest - 0.2); party(S, 4); }] },
  nephew: { side: 'plan', can: S => S.week > 45, weight: () => 2, gap: 140, opts: [
    S => { party(S, 7); like(S, ['palesa', 'themba', 'amara', 'karel'], -7); S.policy.perks = Math.min(100, S.policy.perks + 10); }, S => { party(S, -5); }, S => { party(S, -10); like(S, '*', 5); S.policy.perks = Math.max(0, S.policy.perks - 10); }] },
  border: { side: 'plan', can: S => S.week > 70 && !S.closed && S.rival.life > R.approval(S) - 6, weight: () => 3, gap: 130, opts: [
    S => { for (const id of ['nandi', 'davi']) { const g = G(S, id), k = Math.min(3, g.n - 9); if (k > 0) leave(S, g, k); } like(S, '*', 3); party(S, -4); }, S => { S.policy.spread = Math.min(60, S.policy.spread + 20); like(S, ['nandi', 'davi', 'rosa', 'karel'], 8); like(S, ['themba', 'amara', 'baraka'], -3); }, S => { S.closed = true; like(S, '*', -7); party(S, 6); }] },
  quay: { side: 'plan', can: S => S.week > 60 && S.black > 0.16 && !S.reforms.shops, weight: S => 2 + S.black * 8, gap: 110, opts: [
    S => { S.raid = 60; like(S, ['jonah', 'ines', 'palesa'], -7); party(S, 3); }, S => { S.black = Math.min(1, S.black + 0.1); like(S, ['jonah', 'ines'], 3); }, S => { S.reforms.shops = S.week; S.reformAt = S.week; party(S, -REFORMS.shops.party); like(S, ['ines', 'jonah'], 6); }] },
};

// ---------- Decisions only this side has. undefined means: not mine, ask the shared rules. ----------
export function actPlan(S, a) {
  switch (a.t) {
    case 'borrow': if (a.who === 'bank') return undefined; return 'No lender like this deals with a planned town.';
    case 'invite': return 'Private firms cannot settle here. You can found a state factory yourself.'; case 'settle': return 'Nobody is on strike.'; case 'cancel': case 'deal': case 'buy': case 'export': case 'sellall': case 'renew': return undefined;
    case 'policy': { const lim = { wage: [20, 50], spread: [0, 60], foodPrice: [3, 16], clothPrice: [3, 20], rentPrice: [1, 10], grain: [0, 300], perks: [0, 100], treats: [0, 100], wares: [0, 100], home: [0, 100], upkeep: [0, 130], pension: [50, 150], primary: [0, 150], trades: [0, 150], university: [0, 150], coal: [0, 12], first: [0, 2], spirits: [2, 20], patrol: [0, 100], oldplaces: [0, 60], oldshare: [0, 90], allot: [0, 2] }; if (!lim[a.k] || !Number.isInteger(a.v)) return 'Unknown setting.'; const v = clamp(a.v, ...lim[a.k]); if (a.k === 'wage' && v < S.policy.wage) like(S, '*', -(S.policy.wage - v) * 0.8); if (a.k === 'perks') party(S, (v - S.policy.perks) * 0.06); S.policy[a.k] = v; wagesOf(S); return null; }
    case 'target': { if (!TARGETED.includes(a.k) || !Number.isInteger(a.v)) return 'Unknown firm.'; S.target[a.k] = clamp(a.v, 70, S.reforms.councils ? 110 : 140); return null; }
    case 'move': { if (!STATE[a.from] || !STATE[a.to] || a.from === a.to || !exists(S, a.to) || !Number.isInteger(a.n) || a.n < 1) return 'Unknown order.'; const h = hands(S); if (h[a.to] + a.n > room(S, a.to)) return `${STATE[a.to].name}: there is work for ${room(S, a.to)} households at most, and ${h[a.to]} are there. More people would only stand around.`; if (h[a.from] - a.n < 4) return 'A few people have to stay, or the place falls apart.'; S.shift[a.from] -= a.n; S.shift[a.to] += a.n; for (const g of S.groups) if (R.person(g.id).work === a.from) g.trust = Math.max(0, g.trust - a.n * 0.12); return null; }
    case 'boss': { if (!S.bosses[a.k]) return 'Unknown firm.'; if (S.week - S.bosses[a.k].since < 12 && S.bosses[a.k].since) return 'The new manager has only just started.'; const old = S.bosses[a.k].name; S.bosses[a.k] = { ...manager(S), since: S.week }; party(S, -2.5); R.say(S, `${STATE[a.k].name}: ${old} is out, ${S.bosses[a.k].name} takes over. It needs a few weeks to settle.`, 'note'); return null; }
    case 'repair': { const k = a.k; if (S.wear[k] == null || !exists(S, k)) return 'Unknown firm.'; if (a.patch) { if (S.wear[k] >= 60) return 'It still runs well enough without this.'; if (S.money.state < REPAIR.patch) return 'The town does not have that much money.'; R.pay(S, 'state', 'karel', REPAIR.patch, 'Repairs'); S.wear[k] = Math.min(62, S.wear[k] + 24); S.jam[k] = 2; R.say(S, `${STATE[k].name}: the mechanics take old machines apart to keep the others running.`, 'note'); return null; } if (S.wear[k] > 80) return 'These machines are still good.'; if (S.goods.machines < REPAIR.machines) return `This needs ${REPAIR.machines} machines in your yard. They come from abroad.`; if (S.money.state < REPAIR.cost) return 'The town does not have that much money.'; R.use(S, 'machines', REPAIR.machines); R.pay(S, 'state', 'abroad', REPAIR.cost, 'Repairs'); S.wear[k] = 100; S.jam[k] = 2; R.say(S, `${STATE[k].name}: new machines are going in. Most of the work stops for two weeks.`, 'good'); return null; }
    case 'inspect': { const b = S.bosses[a.k], l = S.last[a.k]; if (!b || !l) return 'Unknown firm.'; if (S.money.state < 600) return 'The town does not have that much money.'; R.pay(S, 'state', 'abroad', 600, 'Inspections'); S.seen[a.k] = S.week; const g = STATE[a.k].good; if (g in S.book) S.book[g] = 0; const x = l.said - l.made; R.say(S, x > l.goal * 0.05 ? `Your inspectors counted. The ${STATE[a.k].name.toLowerCase()} made ${l.made}, not ${l.said}.` : `Your inspectors counted. The ${STATE[a.k].name.toLowerCase()} reports the truth.`, x > l.goal * 0.05 ? 'bad' : 'good'); b.honest = Math.min(0.92, b.honest + 0.06); return null; }
    case 'reform': { const r = REFORMS[a.k]; if (!r) return 'Unknown reform.'; if (S.reforms[a.k]) return 'You have already done this.'; if (S.week - S.reformAt < 40) return `The party will not hear of another reform yet. Wait ${Math.ceil((40 - S.week + S.reformAt) / 4)} more months.`; S.reforms[a.k] = S.week; S.reformAt = S.week; party(S, -r.party); like(S, '*', 3); if (a.k === 'plots') like(S, ['baraka'], 10); if (a.k === 'councils') for (const k in S.target) S.target[k] = Math.min(110, S.target[k]); R.say(S, `Reform: ${r.name.toLowerCase()}. People are talking about it in every kitchen.`, 'good'); return null; }
    case 'print': { if (![5000, 10000, 20000].includes(a.n)) return 'Unknown sum.'; R.pay(S, 'bank', 'state', a.n, 'Printed money'); for (const g of S.groups) R.pay(S, 'state', g.id, a.n * 0.35 * g.n / all(S), 'Bonuses'); S.printed += a.n; return null; }
    case 'border': { S.closed = !S.closed; like(S, '*', S.closed ? -7 : 6); party(S, S.closed ? 5 : -5); R.say(S, S.closed ? 'The border is closed. Nobody leaves without a permit.' : 'The border is open again.', S.closed ? 'bad' : 'good'); return null; }
    case 'found': { const F = R.FIRMS[a.k]; if (!F) return 'Unknown factory.'; const own = S.firms.find(f => f.k === a.k), lot = R.plot(S, a.k); if (lot == null) return own ? 'It cannot grow any further now.' : 'Both factory sites are taken.'; if (F.skilled && E.trained(S) - E.wanted(S) < E.FITTERS) return `This needs ${E.FITTERS} trained people who are not needed elsewhere. Train about ${Math.ceil(E.FITTERS - E.trained(S) + E.wanted(S))} more first.`; if (S.goods.machines < 2 || S.goods.bricks < 30) return 'This needs 2 machines and 30 bricks in the yard.'; if (S.money.state < 12000) return 'The town does not have 12,000 for this.'; if (S.fx < 6000) return 'Half of this has to be paid in foreign money, and you have less than 6,000.'; R.use(S, 'machines', 2); R.use(S, 'bricks', 30); R.pay(S, 'state', 'abroad', 12000, 'State factories'); if (own) own.grow = 16; else { S.firms.push({ k: a.k, lot, size: 1, want: 0, hands: 0, free: 0, low: 0, leaves: 0, grow: 0, rest: 0, stake: true, born: S.week + 20 }); S.lots.find(l => l.id === lot).rise = 20; S.bosses[a.k] = manager(S); S.wear[a.k] = 100; } R.say(S, `Order given: ${own ? 'another hall for the ' + F.name.toLowerCase() : 'a state ' + F.name.toLowerCase()}. Move people there once it is finished.`, 'good'); return null; }
  }
  return undefined;
}

/** What one more step of each setting brings the state in a week, as things stand. Shown beside the sliders. */
export function worth(S) {
  const n = all(S), sh = k => S.shelf[k]?.got || 0, paid = sum(S.groups, g => g.id === 'tomas' ? 0 : g.n * S.pay[g.id]) / S.policy.wage;
  return { rentPrice: n, foodPrice: sh('food'), clothPrice: sh('cloth'), wage: -paid, pension: -G(S, 'tomas').n * 2, grain: -100, perks: -round(90 + G(S, 'yara').n * S.policy.wage * 0.1) };
}
/** Pay the state still owes people each week */
export const owed = S => round(sum(S.groups, g => g.n * S.pay[g.id]) * (1 - S.part));
