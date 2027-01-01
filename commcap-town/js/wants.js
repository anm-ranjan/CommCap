// What people want once they have a roof, bread and a coat: first tea and coffee, then machines for the house, then a car.
// Wishes grow with pay, savings, schooling and the years. Each step needs goods from somewhere, and the later ones need public works.
import * as R from './rules.js';
import * as E from './learning.js';
import { eats } from './people.js';
import { sellHome } from './trade.js';
import { markup } from './capital.js';

const { round } = Math,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  sum = (a, f) => a.reduce((t, x) => t + f(x), 0),
  ramp = (x, a, b) => clamp((x - a) / (b - a), 0, 1);
/** from, to: the standard of living at which the first and the last households want it. w: how much it matters. cost: a week. */
import { FULL, gridShare, coalShort, coalNeed, coalWeek } from './electric.js';
export const LADDER = {
  tea: { name: 'Tea and coffee', from: 0.64, to: 0.8, w: 0.35 },
  appliances: { name: 'Household machines', from: 0.76, to: 1, w: 0.4, cost: 2.6 },
  cars: { name: 'Bicycles and cars', from: 1, to: 1.3, w: 0.4, cost: 4.4 },
};
export const CHEST = 0.08, // chests of tea a household drinks in a week
  TEA = 22; // what the shops pay for one without a deal
const TRAINED = ['nandi', 'rosa', 'davi', 'yara'];

export function setupWants(S) {
  S.life ??= { ship: 1, ware: 1, own: 0, tea: 0, sold: 0 };
  S.life.std ??= {};
  S.life.leaf ??= 0; // how much of the wish for tea the store has covered lately, planned side
  S.power ??= 0;
  S.turbines ??= 0;
  S.paved ??= false;
  if (S.side === 'plan') S.policy.wares ??= 0;
  if (!Object.values(S.sells).some(l => l.includes('tea'))) S.sells.umbeya.push('tea');
  for (const g of S.groups) S.life.std[g.id] ??= goal(S, g);
}
const net = (S, g) => R.income(S, g) * (1 - (S.side === 'plan' ? 0 : S.policy.tax / 100));

/** How far a group has come. People get used to better pay only slowly, so a raise pleases first and makes them wish for more later. */
export const standing = (S, g) => S.life.std[g.id] ?? goal(S, g);
/** Where it is heading. About 0.55 at the start of the game. Behind a planned shop window, the years count for a little less. */
export const goal = (S, g) =>
  0.3 * clamp(net(S, g) / 40, 0, 1.3) +
  0.35 * E.basic(S) +
  0.6 * clamp(E.graduates(S) / R.population(S), 0, 0.3) +
  0.15 * clamp(S.money[g.id] / g.n / 300, 0, 1) +
  ((S.side === 'plan' ? 0.018 : 0.025) * S.week) / R.YEAR +
  (TRAINED.includes(g.id) ? 0.06 : g.id === 'tomas' ? -0.1 : 0);
/** The share of a group that wants each thing, from 0 to 1 */
export function wishes(S, g) {
  const x = standing(S, g),
    o = {};
  for (const k in LADDER) o[k] = ramp(x, LADDER[k].from, LADDER[k].to);
  if (S.tram) o.cars *= 0.75; // where the tram runs, fewer need a car
  return o;
}
/** Households that want each thing, in the whole town */
export function wanting(S) {
  const o = { tea: 0, appliances: 0, cars: 0 };
  for (const g of S.groups) {
    const w = wishes(S, g);
    for (const k in o) o[k] += w[k] * g.n;
  }
  return o;
}
export const powerNeed = S => wanting(S).appliances;
/** What a chest of tea costs in the shops: a deal covers part of it, the open market the rest */
export function teaPrice(S) {
  const d = S.deals.find(d => d.good === 'tea' && !S.shut[d.who]),
    need = Math.max(1, wanting(S).tea * CHEST * 4),
    cover = d ? Math.min(1, d.size / need) : 0,
    paid = d ? d.price * (d.offer === 'premium' ? 1.25 : 1) : 0;
  return (cover * paid + (1 - cover) * TEA * S.heat.tea) * (S.side === 'plan' ? 1 : markup(S));
}
const works = (S, k) => S.firms.some(f => f.k === k && f.hands > 0);
/** The price of factory goods in the shops, against the world: your tariff makes foreign ones dearer, a factory at home softens that */
export function goodsPrice(S, k) {
  if (S.side === 'plan') return 1.3;
  const sea = 0.85 * (1 + S.policy.tarGoods / 100);
  return works(S, k === 'cars' ? 'engines' : 'appliances') ? Math.min(sea, 0.5 * sea + 0.49) : sea;
}
/** Crowns a household can spend each week on more than it needs */
export function spareCash(S, g) {
  const plan = S.side === 'plan',
    idle = plan ? 0 : g.out / g.n,
    has = net(S, g),
    rent = g.id === 'yara' ? 0 : plan ? S.policy.rentPrice : S.rent[R.person(g.id).home],
    food = ((plan ? S.policy.foodPrice : S.price.food) * eats(g) * (1 - (plan ? 0 : S.policy.bread / 100))) / g.n,
    cloth = (plan ? S.policy.clothPrice : S.price.cloth) * 0.9;
  return (
    Math.max(0, has * (1 - idle) + ((R.income(S, g) * (S.policy.dole || 0)) / 100) * idle - rent - food - cloth - 4.5) * 0.6 +
    Math.max(0, S.money[g.id] / g.n - 60) * 0.025
  );
}
/** The part of the wish for tea that regular orders from abroad cover on the planned side */
const shipped = S => Math.min(1, (S.policy.treats / 25) * S.life.ship);
/** For each thing: the share of a group that wants it, the part of them who can pay for it, and the part who could get it */
export function supply(S, g, all = wanting(S)) {
  const plan = S.side === 'plan',
    w = wishes(S, g),
    price = { tea: CHEST * teaPrice(S), appliances: LADDER.appliances.cost * goodsPrice(S, 'appliances'), cars: LADDER.cars.cost * goodsPrice(S, 'cars') },
    ware = plan ? (S.policy.wares / 100) * S.life.ware : 1,
    got = {
      // what the state ships in every week, and what the store has covered lately. Shops spread a monthly ship over the weeks.
      tea: plan ? Math.min(1, shipped(S) + S.life.leaf) : S.quarantine ? 0.5 : 1,
      appliances: Math.min(1, ware + (plan ? S.life.own : 0)),
      cars: ware,
    },
    works = {
      tea: 1,
      appliances: gridShare(S, all.appliances),
      cars: (S.paved ? 1 : 0.3) * clamp(S.roads / 60, 0.3, 1),
    },
    o = {};
  let cash = spareCash(S, g);
  for (const k in LADDER) {
    const need = w[k] * price[k],
      pays = need > 0 ? clamp(cash / need, 0, 1) : 1;
    o[k] = { want: w[k], pays, got: got[k], works: works[k], has: Math.min(pays, got[k], works[k]), price: price[k] };
    cash = Math.max(0, cash - need * o[k].has);
  }
  return o;
}
/** How much a better life weighs for this group: nothing at first, as much as any other need once they want it all */
export const weight = (S, g, w = wishes(S, g)) => 1.15 * Math.min(1, sum(Object.keys(LADDER), k => LADDER[k].w * w[k]));

/** The need itself. Its value is simply the share of their wishes that people can fulfil. */
export function wantNeeds(S, g, L) {
  const s = supply(S, g),
    tot = sum(Object.keys(LADDER), k => LADDER[k].w * s[k].want);
  if (tot <= 0) return;
  const plan = S.side === 'plan',
    miss = (k, x) => (100 * LADDER[k].w * s[k].want * x) / tot;
  for (const k in LADDER) {
    const q = s[k],
      lack = 1 - q.has;
    if (lack <= 0) continue;
    const why = q.works <= q.pays && q.works <= q.got ? { appliances: coalShort(S, wanting(S).appliances) ? 'nocoal' : 'nopower', cars: 'nostreets' }[k] : q.got < q.pays ? (k === 'tea' ? 'notea' : 'nowares') : k === 'tea' ? 'deartea' : 'dearwares';
    L('more', why, miss(k, lack), { k, plan, want: round(q.want * 100), has: round(q.has * 100), power: S.power, tar: S.policy.tarGoods });
  }
}
/** The share of all households that own a car. Cars wear out the roads and shorten the way to work. */
export const driving = S => sum(S.groups, g => { const c = supply(S, g).cars; return g.n * c.want * c.has; }) / R.population(S);

/** Once a week: families buy, shops order abroad or from your factories. Returns the ships this brings. */
export function wantsWeek(S) {
  const all = wanting(S),
    plan = S.side === 'plan',
    L = S.life,
    spend = { tea: 0, appliances: 0, cars: 0 },
    have = { tea: 0, appliances: 0, cars: 0 };
  S.heat.tea += (1 - S.heat.tea) * 0.03;
  for (const g of S.groups) L.std[g.id] += (goal(S, g) - L.std[g.id]) * 0.02;
  const list = S.groups.map(g => [g, supply(S, g, all)]);
  for (const [g, s] of list)
    for (const k in LADDER) {
      const x = g.n * s[k].want * s[k].has;
      have[k] += x;
      if (!plan) spend[k] += R.pay(S, g.id, 'shop', Math.min(S.money[g.id], x * s[k].price));
    }
  S.life.have = have;
  S.life.all = all;
  let t = 0;
  // Electric power: a small fee from every household that uses it, and the coal it takes
  if (S.power) {
    for (const [g, s] of list) R.pay(S, g.id, 'state', Math.min(S.money[g.id], g.n * s.appliances.want * s.appliances.has * 0.4), 'Electric power sold');
  }
  coalWeek(S);
  if (plan) return wares(S, all, list);
  // Tea: what a deal has brought first, and the shops order the rest themselves
  const chests = round(have.tea * CHEST),
    lack = Math.max(0, chests - S.goods.tea);
  if (lack) {
    R.make(S, 'tea', lack);
    R.pay(S, 'shop', 'abroad', Math.min(S.money.shop, lack * TEA * S.heat.tea * 0.9));
    t += lack;
  }
  R.use(S, 'tea', chests);
  if (S.goods.tea > 400) R.use(S, 'tea', S.goods.tea - 400); // it loses its taste
  t += sellHome(S, 'appliances', spend.appliances * 0.9);
  // An engine works at home builds the motors, the rest of a car comes by ship
  const motors = works(S, 'engines') ? 0.4 : 0;
  if (motors) t += sellHome(S, 'engines', spend.cars * 0.9 * motors);
  t += sellHome(S, 'cars', spend.cars * 0.9 * (1 - motors));
  return t;
}
/** The planned side: the state orders these goods and sells them, for foreign money on one side and crowns on the other */
function wares(S, all, list) {
  const L = S.life,
    n = R.population(S),
    share = S.policy.wares / 100,
    // The state buys in bulk, and its own factories build part of what is wanted
    motors = works(S, 'engines') ? 0.6 : 1,
    bill = (all.appliances * LADDER.appliances.cost * Math.max(0, 1 - L.own) + all.cars * LADDER.cars.cost * motors) * 0.55 * share,
    can = S.quarantine || S.broke ? 0 : clamp(S.fx - R.promisedFx(S), 0, bill);
  if (bill > 0) L.ware += (can / bill - L.ware) * 0.2;
  if (bill > 0 && L.ware < 0.6) R.tell(S, 'noware', 'The ship with washing machines sailed on. It wanted foreign money, and there is not enough.', 'bad', 'ines', 60);
  R.pay(S, 'state', 'abroad', can, 'Household goods from abroad');
  L.leaf += (Math.min(1, S.goods.tea / Math.max(4, all.tea * CHEST)) - L.leaf) * 0.15;
  const chests = R.use(S, 'tea', Math.min(S.goods.tea, round(all.tea * CHEST * (1 - shipped(S)))));
  if (S.goods.tea > 1200) R.use(S, 'tea', S.goods.tea - 1200); // it loses its taste
  for (const [g, s] of list) {
    const x = can * 2.4 * (g.n / n) + chests * TEA * 1.2 * (g.n / n);
    R.pay(S, g.id, 'state', Math.min(Math.max(0, S.money[g.id] - g.n * 40), x), 'Goods from abroad sold');
  }
  // What your own factory sold at home, against what people want. Set in stepPlan.
  L.own += (clamp((L.sold * R.PRODUCTS.appliances.base) / Math.max(1, all.appliances * LADDER.appliances.cost), 0, 1) - L.own) * 0.2;
  L.sold = 0;
  return round(can / 100) + chests;
}

/** What the player can do about each reason, on both sides */
export function wantRemedies(S, g, x, add, plus) {
  const plan = S.side === 'plan',
    P = S.policy,
    k = x.v.k,
    set = (id, text, key, v, slow) => P[key] !== v && add(id, text, ['budget', key], T => { T.policy[key] = v; }, slow);
  const lightsFirst = () => { if (P.first !== 1) set('first', 'Give homes their power first, and factories the rest', 'first', 1); };
  if (x.why === 'nocoal') {
    const n = Math.max(20, Math.min(200, Math.ceil(coalNeed(S) * 4))), from = R.sellers(S, 'coal');
    add('coalbuy', 'Buy coal on the open market', ['trade', 'sell'], T => { T.goods.coal += n; }, 'A ship needs a month');
    lightsFirst();
    if (P.coal < 12) set('coal', 'Keep a larger store of coal', 'coal', Math.min(12, P.coal + 3), true);
    if (!S.deals.some(d => d.good === 'coal') && from.length) add('coaldeal', `Buy coal from ${R.PARTNERS[from[0]].name}, for less than on the market`, ['trade', from[0]], null, true);
    return;
  }
  if (x.why === 'nopower' && S.power) lightsFirst();
  if (x.why === 'nopower' && S.power >= FULL) return add('turbines', `${plan ? 'Order' : 'Fund'} new turbines for the power station`, ['build', 'turbines'], plus('turbines'), 'They need more coal');
  if (x.why === 'nopower') return add('power', `${plan ? 'Order' : 'Fund'} ${S.power ? 'a larger' : 'a'} power station`, ['build', 'power'], plus('power'), 'Every home can use it from the first day');
  if (x.why === 'nostreets') {
    if (!S.paved) add('streets', `${plan ? 'Order' : 'Fund'} paved streets`, ['build', 'streets'], plus('streets'), 'Cars and carts stop sinking into the mud');
    if (S.roads < 82) add('roads', 'Resurface the roads', ['build', 'roads'], plus('roads'));
    if (P.upkeep < 130) add('upkeep', 'Spend more on upkeep', ['budget', 'upkeep'], T => { T.roads = 90; }, true);
    return;
  }
  if (plan) {
    if (k === 'tea') {
      if (P.treats < 100) set('treats', 'Bring in more coffee, soap and shoes from abroad', 'treats', Math.min(100, P.treats + 20), 'Costs foreign money');
      add('teabuy', 'Buy tea from a partner or on the market', ['trade', 'sell'], T => { T.goods.tea += 80; T.life.leaf = Math.min(1, T.life.leaf + 0.5); }, 'Costs foreign money');
    } else {
      if (P.wares < 100) set('wares', 'Bring in household machines and cars from abroad', 'wares', Math.min(100, P.wares + 20), 'Costs foreign money');
      if (k === 'appliances' && !S.firms.some(f => f.k === 'appliances')) add('ownworks', 'Order a factory for household machines', ['build', 'industry'], null, true);
      if (k === 'appliances' && P.home < 100) add('home', 'Sell more factory goods in your own shops', ['budget', 'home'], null, true);
    }
    if (g.id === 'tomas') { if (P.pension < 150) set('pension', 'Raise the pensions', 'pension', Math.min(150, P.pension + 20), true); }
    else if (P.wage < 50) set('wage', 'Raise wages', 'wage', Math.min(50, P.wage + 4), true);
    if (P.foodPrice > 3) set('fooddown', 'Lower the price of food, so more is left', 'foodPrice', Math.max(3, P.foodPrice - 2), true);
    return;
  }
  if (k === 'tea' && !S.deals.some(d => d.good === 'tea')) {
    const who = R.sellers(S, 'tea').find(p => !S.deals.some(d => d.who === p)) || R.sellers(S, 'tea')[0];
    add('teadeal', `Buy tea from ${R.PARTNERS[who].name}, for less than the shops pay now`, ['trade', who], T => {
      T.deals.push({ who, good: 'tea', size: 120, offer: 'bricks', price: R.quote(S, who, 'tea'), give: null, amount: 0, cap: null, left: 24, ship: null });
    }, true);
  }
  if (k !== 'tea') {
    if (P.tarGoods > 0) set('tarGoods', 'Lower the tariff on factory goods', 'tarGoods', Math.max(0, P.tarGoods - 20), true);
    if (k === 'appliances' && !S.firms.some(f => f.k === 'appliances')) add('ownworks', 'Invite a works that makes household machines', ['build', 'industry'], null, true);
  }
  if (g.id === 'tomas') { if (P.pension < 150) set('pension', 'Raise the pensions', 'pension', Math.min(150, P.pension + 30), true); }
  if (P.tax > 10) set('tax', 'Lower the income tax, so more is left', 'tax', Math.max(10, P.tax - 4), true);
  if (P.bread < 50) set('bread', 'Pay part of everyone’s bread, so more is left', 'bread', Math.min(50, P.bread + 20), true);
}
