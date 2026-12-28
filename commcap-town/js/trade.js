// Partners that change over the years, tariffs on both sides, and the home market for factory goods.
import { next } from './rng.js';
import * as R from './rules.js';
import { standing } from './wants.js';

const { round } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, pick = (S, a) => a[Math.floor(next(S) * a.length)];
/** What each partner can make, in the order it learns to. price: for one unit, before the mood of the day. */
export const CAN = {
  maluwa: { timber: 62, food: 7.6, tea: 16, bricks: 104 }, norrhaven: { timber: 84, coal: 2.2, machines: 700, bricks: 98 }, haelin: { machines: 620, timber: 92, coal: 2, bricks: 110 }, umbeya: { food: 7, tea: 14, timber: 78, machines: 760 },
};
export const SIZES = { timber: [6, 12, 20], machines: [1, 2, 3], food: [120, 240, 400], bricks: [15, 30, 50], tea: [60, 120, 240], coal: [60, 120, 240] };
/** Which of your tariffs each partner feels */
export const FEELS = { maluwa: 'tariff', norrhaven: 'tarGoods', haelin: 'tarGoods', umbeya: 'tarFood' };
export const TARIFFS = { tariff: 'foreign cloth', tarFood: 'foreign grain', tarGoods: 'foreign factory goods' };
const ASKS_FOR = { tariff: 'It needs buyers for its cheap cloth.', tarFood: 'It wants to sell its grain here without high duties.', tarGoods: 'It wants to sell its factory goods in your shops.' };
export const wantText = (S, who) => S.wants[who] === 'access' ? ASKS_FOR[FEELS[who]] : R.WANTS[S.wants[who]];
export const offerText = (who, offer) => offer.startsWith('access') ? `Lower the tariff on ${TARIFFS[FEELS[who]]} to ${offer === 'access10' ? 10 : 30}%` : R.OFFERS[offer];
/** Partners who sell this good today */
export const sellers = (S, good) => Object.keys(S.sells).filter(k => S.sells[k].includes(good));

export function setupTrade(S) {
  S.sells ??= { maluwa: ['timber'], norrhaven: ['timber', 'coal'], haelin: ['machines'], umbeya: ['food', 'tea'] }; S.likes ??= { maluwa: ['fish'], norrhaven: ['engines'], haelin: ['furniture'], umbeya: ['engines', 'fish'] };
  if (!sellers(S, 'coal').length) S.sells.norrhaven.push('coal'); // older games know no coal
  S.policy.coal ??= 6; S.policy.first ??= 0; S.pits ??= 0; // weeks of coal to keep, who gets power first, and weeks of a miners' strike
  S.walls ??= { maluwa: 0, norrhaven: 0, haelin: 0, umbeya: 0 }; S.policy.tarFood ??= 10; S.policy.tarGoods ??= 20; S.home ??= { fish: 0, furniture: 0, engines: 0, own: 0, foreign: 0 }; S.start ??= 'river';
}

const NOTE = { timber: 'timber', machines: 'machines', food: 'grain', bricks: 'bricks', tea: 'tea', coal: 'coal' };
/** Once a year or so somebody learns a new trade, runs out of the old one, or wants something else from you */
export function develop(S) {
  if (S.week % 12 === 0) for (const k in S.walls) {
    const mine = S.side === 'plan' ? 0 : S.policy[FEELS[k]], tied = S.deals.some(d => d.who === k && d.cap != null), goal = tied ? 0 : clamp((mine - (FEELS[k] === 'tariff' ? 35 : 20)) * 0.9, 0, 50), was = S.walls[k]; S.walls[k] = round(was + clamp(goal - was, -10, 10));
    if (S.walls[k] >= 10 && was < 10) R.say(S, `${R.PARTNERS[k].name} answers your tariff on ${TARIFFS[FEELS[k]]} with one of its own. It takes ${S.walls[k]}% of what your goods earn there.`, 'bad'); else if (S.walls[k] < 5 && was >= 5) R.say(S, `${R.PARTNERS[k].name} has dropped its tariff on your goods.`, 'good');
  }
  if (S.week < 60 || S.week % 36) return; const k = pick(S, Object.keys(S.sells)), own = S.sells[k], name = R.PARTNERS[k].name, more = Object.keys(CAN[k]).filter(g => !own.includes(g)), free = own.filter(g => sellers(S, g).length > 1 && !S.deals.some(d => d.who === k && d.good === g));
  if (own.length < 2 && more.length) { const g = pick(S, more); own.push(g); return R.say(S, `${name} has learned a new trade. It now sells ${NOTE[g]}, too.`, 'good'); }
  if (free.length) { const g = pick(S, free); S.sells[k] = own.filter(x => x !== g); return R.say(S, `${name} ${g === 'timber' ? 'has felled its forests and sells no more timber' : `needs its ${NOTE[g]} at home and sells no more`}.`, 'bad'); }
  const all = ['fish', 'furniture', 'engines', 'appliances'], had = S.likes[k], g = pick(S, all.filter(x => !had.includes(x))); if (g) { const lost = had[0]; S.likes[k] = [...had.slice(1), g]; R.say(S, `${name} makes its own ${R.GOODS[lost]} now. It would rather buy ${R.GOODS[g]}.`, 'note'); }
}
/** The share of an export's price that is left after the partner's tariff */
export const passes = (S, who) => 1 - S.walls[who] / 100;

/** Families buy fish, furniture and small engines from your factories or from the ships, whichever is cheaper after your tariff. */
export function homeMarket(S) {
  let purse = 0; for (const g of S.groups) purse += R.pay(S, g.id, 'shop', Math.min(Math.max(0, S.money[g.id] - g.n * 150) * 0.012, g.n * 3.2)); const H = S.home; H.own = H.foreign = 0; let ships = 0;
  // Richer and better schooled families spend less of it on fish, and more on furniture and motors
  const up = clamp((S.groups.reduce((x, g) => x + standing(S, g) * g.n, 0) / R.population(S) - 0.55) / 0.7, 0, 1);
  for (const [g, part] of [['fish', 0.45 - 0.2 * up], ['furniture', 0.35 + 0.05 * up], ['engines', 0.2 + 0.15 * up]]) ships += sellHome(S, g, purse * part);
  return ships;
}
/** Shops spend this money on one kind of goods: from your factory or from the ships, whichever is cheaper after your tariff. Cars only come by ship. */
export function sellHome(S, g, cash) {
  const t = S.policy.tarGoods / 100, H = S.home, P = R.PRODUCTS[g], base = P ? P.base : 900, f = P && S.firms.find(f => R.makes(f.k) === g), here = f && f.hands > 0, sea = base * 0.82 * (1 + t), ours = base * 0.98, m = ours / sea, q = m * m * m * m, share = here ? q / (1 + q) : 1;
  const w = here ? (H[g] || 0) + cash * (1 - share) / ours : 0, k = P ? R.use(S, g, Math.min(Math.floor(w), S.goods[g] - (S.own[g] || 0))) : 0; if (P) H[g] = here ? Math.min(3, w - k) : 0; const v = round(k * ours); if (v) { R.pay(S, 'shop', P.by, Math.min(S.money.shop, v)); H.own += v; }
  const from = cash * share * 0.85; R.pay(S, 'shop', 'abroad', Math.min(S.money.shop, from / (1 + t))); R.pay(S, 'shop', 'state', Math.min(S.money.shop, from - from / (1 + t)), 'Tariff on factory goods'); H.foreign += round(from); return from / base;
}

// ---------- Four different mornings. Each town starts with another strength and another hole. ----------
export const STARTS = {
  river: { name: 'A river in the way', text: 'One small ferry joins the two banks. The brickworks can hardly ship anything, but the mill is busy and the treasury is full.' },
  bridge: { name: 'An old bridge', text: 'A bridge stands, and it shakes. Bricks can leave the hill, but homes are missing and the treasury is thin.' },
  mill: { name: 'A tired mill', text: 'Two ferries run, and the hill has its own clinic. But the looms are the oldest on the coast, and it has already lost weavers.' },
  debt: { name: 'Somebody else’s debt', text: 'The last council built a school, a park and two ferries on borrowed money. You inherit all of it, and the bill.' },
};
export function applyStart(S, id) {
  S.start = id; const on = (k, d) => { const l = S.lots.find(l => l.kind === k && l.d === d && !l.on); if (l) l.on = 1; }, off = (d, n) => S.lots.filter(l => l.kind === 'cottage' && l.d === d && l.on).slice(-n).forEach(l => { l.on = 0; });
  if (id === 'bridge') { Object.assign(S.bridge, { open: true, cond: 66, quality: 0.8 }); off('quarry', 4); off('harbour', 4); off('old', 2); S.money.state -= 20000; S.roads = 74; }
  if (id === 'mill') { S.ferry2 = true; on('clinic', 'quarry'); S.mill.skill = 0.86; S.mill.jobs = Math.min(S.mill.jobs, 64); S.goods.machines = 2; S.money.state -= 6000; if (S.wear) S.wear.mill = 55; }
  if (id === 'debt') { S.ferry2 = true; on('school', 'quarry'); on('park', 'quarry'); S.money.state -= 14000; S.loans.push({ who: 'bank', left: 20000, first: 20000, rate: 11, weeks: 144, start: 0, next: 0, open: [], kept: [] }); }
}
