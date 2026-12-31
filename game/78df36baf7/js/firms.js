// The confidence of private firms, and what they do with it. Nobody orders them: they hire, build, shrink and leave by themselves.
// The reasons on the screen are the parts of the sum below, never written separately.
import * as R from './rules.js';
import * as E from './learning.js';
import { workShare } from './electric.js';

const { round } = Math,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const HALLS = 4,
  MOOD = { start: 55, build: 61, warn: 34, shrink: 24, leave: 15 }; // steps on the scale from 0 to 100
/** Finished goods and cloth a town can buy, and how many of each its warehouse holds */
export const STORE = { fish: 80, furniture: 40, engines: 16, appliances: 60 };

export function setupFirms(S) {
  S.own ??= { fish: 0, furniture: 0, engines: 0 }; // goods the town itself has bought. The rest in the warehouse belongs to the makers.
  S.own.appliances ??= 0;
  for (const g of ['fish', 'furniture', 'engines', 'appliances', 'cloth']) S.heat[g] ??= 1;
  if (S.side === 'plan') return;
  S.mill.mood ??= MOOD.start;
  S.mill.sour ??= 0;
  S.mill.glad ??= 0;
  for (const f of S.firms) newFirm(S, f);
}
/** Every new firm starts with some hope */
export function newFirm(S, f) {
  f.mood ??= MOOD.start;
  f.glad ??= 0;
  f.sour ??= 0;
  f.built ??= S.week;
  return f;
}
/** What part of a firm's normal output is promised to partners */
export const promised = (S, f) => {
  const g = R.makes(f.k),
    full = R.FIRMS[f.k].jobs * f.size * R.PRODUCTS[g].rate * 4;
  return clamp(S.deals.reduce((t, d) => t + (d.give === g ? d.amount : 0), 0) / full, 0, 1);
};

/** Everything a firm weighs, as [points, reason]. 50 is a firm that neither hopes nor fears. */
export function weighs(S, f) {
  const o = [],
    g = R.makes(f.k),
    n = R.GOODS[g],
    d = S.px[g].d,
    e = R.edge(S, g),
    c = promised(S, f),
    add = (x, why) => round(x) && o.push([round(x), why]);
  add(clamp((d - 1) * (1 - c) * 70, -34, 24), d < 1 ? `The world pays little for ${n}` : `The world pays well for ${n}`);
  if (c > 0) {
    add(14 * c, `Partners have ordered ${round(c * 100)}% of what it can make`);
    if (d > 1.1) add(-(d - 1) * c * 45, 'Its deals pay less than the market does now');
  }
  add((e - 1) * 45, 'Others copy its product, and its machines are getting old');
  for (const [x, why] of R.place(S, f.k).bad) add(-x * 0.45, why);
  if (S.roads >= 75) add(3, 'Good roads');
  if (S.tram) add(4, 'The tram brings its people to work');
  add(9 * workShare(S), 'Electric power runs its machines');
  add(E.ideas(S) * 130, 'Graduates improve its products');
  add((E.skillFit(S) - 1) * 14, 'Too few people here have a trade');
  const cash = S.money[f.k],
    pay = Math.max(1, f.hands) * R.FIRMS[f.k].wage;
  if (cash < pay * 4) add(-14 * (1 - cash / (pay * 4)), 'It hardly has the money for wages');
  else if (cash > 5000) add(6, 'It earns well');
  if (S.bank.bust) add(-10 * (S.bank.hit || 1), 'The bank crisis');
  if (f.stake) add(4, 'The town owns half of it and will not let it fall');
  return o.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]));
}
/** How much surer or less sure a new deal for its goods would make a firm */
export function dealHelp(S, g, amount) {
  const f = S.firms.find(f => R.makes(f.k) === g);
  if (!f || f.mood == null) return 0;
  const sum = T => weighs(T, f).reduce((t, x) => t + x[0], 0);
  return sum({ ...S, deals: [...S.deals, { give: g, amount }] }) - sum(S);
}
/** The same for the mill, which has always been here */
export function millWeighs(S) {
  const M = S.mill,
    o = [],
    q = M.price / (R.RULES.mill.world * S.world * (1 + S.policy.tariff / 100)),
    add = (x, why) => round(x) && o.push([round(x), why]),
    c = S.deals.filter(d => d.give === 'cloth').length;
  add(clamp((1.35 - q) * 45, -34, 24), q > 1.35 ? 'Foreign cloth is much cheaper' : 'Its cloth can compete with the ships');
  add(c * 9, c > 1 ? 'Partners have ordered cloth' : 'A partner has ordered cloth');
  add((E.skillFit(S) - 1) * 14, 'Too few people here can look after the looms');
  if (M.level) {
    const grid = workShare(S);
    add(7 * grid, 'Electric power runs its looms');
    add(-6 * (1 - grid), 'Its looms get too little electric power');
  }
  add(E.ideas(S) * 100, 'Graduates improve its patterns');
  if (S.money.mill < 2500) add(-12 * (1 - clamp(S.money.mill / 2500, 0, 1)), 'It hardly has the money for wages');
  if (S.policy.tax > 24) add(-4, 'High taxes');
  if (S.strike && S.strike.at === 'mill') add(-10, 'The strike');
  if (S.aid) add(8, 'The town pays part of its costs');
  if (S.bank.bust) add(-10 * (S.bank.hit || 1), 'The bank crisis');
  return o.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]));
}
const follow = (f, list) => {
  f.goal = clamp(50 + list.reduce((t, x) => t + x[0], 0), 0, 100);
  f.mood += (f.goal - f.mood) * 0.035;
  f.glad = f.mood > MOOD.build ? f.glad + 1 : 0;
};
/** The worst thing a firm sees here, as one sentence */
export const because = (list, other = 'It sees no good future here') => (list.find(x => x[0] < 0)?.[1] || other).replace(/\.?$/, '.');
/** The part of its jobs a firm dares to fill. A worried firm sends people home before it closes anything. */
export const dares = f => clamp(0.45 + (f.mood ?? MOOD.start) / 75, 0.45, 1);
export const moodWord = v =>
  v > MOOD.build ? 'wants to grow' : v > 48 ? 'content' : v > MOOD.warn ? 'careful' : v > MOOD.shrink ? 'worried' : 'thinks of closing';
/** Why a hopeful firm does not build yet. Null when it is ready. */
export function waits(S, f) {
  if (f.size >= HALLS) return 'Its ground is full.';
  if (f.grow) return 'It is building.';
  if (f.mood <= MOOD.build) return 'It is not sure enough of its future.';
  if (f.hands < R.FIRMS[f.k].jobs * f.size * 0.85) return 'It still has empty places in its halls.';
  if (R.jobless(S) < 6) return 'It cannot find people. Nearly everybody has work.';
  if (S.week - f.built < 48) return 'It built only a short while ago.';
  return null;
}

/** Once a week, for a firm that is open. Hands come later, from the hiring in rules.js. */
export function confidence(S, f) {
  const F = R.FIRMS[f.k],
    n = F.name.toLowerCase(),
    list = weighs(S, f),
    l = S.lots.find(l => l.id === f.lot);
  follow(f, list);
  if (f.mood < MOOD.warn)
    R.tell(
      S,
      'worry' + f.k,
      `The ${n} is worried and hires nobody. ${because(list)} A trade deal for its ${R.GOODS[R.makes(f.k)]} would calm it.`,
      'bad',
      null,
      60,
    );
  if (f.glad > 8 && !waits(S, f)) {
    R.pay(S, 'abroad', f.k, 9000);
    R.pay(S, f.k, 'build', 6000);
    S.build.work += 160;
    f.grow = 16;
    f.built = S.week;
    f.glad = 0;
    R.say(S, `The ${n} trusts its future and builds another hall with its own money.`, 'good');
  }
  f.sour = f.mood < (f.size > 1 ? MOOD.shrink : MOOD.leave) && !f.grow ? f.sour + 1 : 0;
  if (f.size > 1 && f.sour >= 16) {
    f.size--;
    f.sour = 0;
    l.up = f.size - 1;
    R.say(S, `The ${n} closes one of its halls. ${because(list, 'It has lost confidence')}`, 'bad');
  } else if (f.size === 1 && f.sour >= 20 && !f.leaves) {
    f.leaves = S.week + 28;
    f.sad = true;
    R.say(S, `The ${n} has lost confidence and plans to close in seven months. ${because(list)}`, 'bad');
  }
  if (f.leaves && f.sad && f.mood > MOOD.shrink) {
    f.leaves = 0;
    f.sad = false;
    R.say(S, `The ${n} stays after all. It has found some hope again.`, 'good');
  }
}
/** The mill adds or sells looms. Its walls stay the same, so it can only grow by half. */
export function millConfidence(S) {
  const M = S.mill,
    list = millWeighs(S);
  follow(M, list);
  M.sour = M.mood < MOOD.shrink && M.jobs < M.cap - 12 ? M.sour + 1 : 0;
  if (M.glad >= 36 && M.jobs > M.cap * 0.95 && M.cap < 122 && R.jobless(S) > 5) {
    M.cap += 10;
    M.glad = 0;
    R.say(S, 'The mill trusts its future and sets up looms for ten more weavers.', 'good');
  }
  if (M.sour >= 24 && M.cap > 36) {
    M.cap -= 10;
    M.sour = 0;
    R.say(S, `The mill sells ten of its looms. ${because(list)}`, 'bad');
  }
  if (M.mood < MOOD.warn)
    R.tell(S, 'worrymill', `The owners of the mill are worried. ${because(list)}`, 'bad', 'yara', 96);
}

// ---------- One market for every good ----------
/** Goods the town can buy and sell on its own account */
export const YARD = ['timber', 'machines', 'bricks'];
export const BACK = { timber: 0.4, machines: 0.4, coal: 0.4, fish: 0.9, furniture: 0.9, engines: 0.9, appliances: 0.9 }; // what a seller in a hurry gets, as part of the price
/** What the town may sell: goods nobody waits for */
export function mine(S, g) {
  if (g in STORE) return S.own[g];
  const need = R.needed(S, g);
  return Math.max(0, S.goods[g] - need);
}
export function sellPrice(S, g, n = 1) {
  const p = g in STORE ? R.worldPrice(S, g) * (1 - 0.12 * Math.min(1, n / STORE[g])) : R.OPEN[g].price * S.heat[g] * (1 - (R.OPEN[g].heat * Math.min(n, 60)) / 2);
  return round(p * BACK[g]);
}
