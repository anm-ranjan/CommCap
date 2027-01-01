// Electric power: what homes and factories ask for, how much of it there is, and the coal it takes. One unit is what one home needs.
import * as R from './rules.js';

export const HALL = 60, // one hall of a factory
  LOOM = 40, // each generation of looms, with a full crew
  PRICE = 0.4, // a week and unit
  COAL = 30 / 260, // coal for one unit in a week: a busy station burns 30
  FIRST = 300, // coal that comes with a new station
  SAVE = 4, // with coal for fewer weeks than this, the stations save
  SEA = 4, // weeks an order is at sea
  PITS = 8, // weeks the miners stay out
  FULL = 4, // the largest station
  TURBINES = 3; // how often it can get new turbines. Each set gives as much as one enlargement.
export const STRIKE = 1.8, CALM = 0.12; // how dear coal gets during a strike, and how fast the price comes down again, each week
const { round, min, max } = Math;
/** What one factory, the mill, and all of them ask for */
export const watts = (S, f) => (S.lots.find(l => l.id === f.lot).on ? HALL * f.size : 0);
export const millWatts = S => (LOOM * S.mill.level * S.mill.jobs) / 82;
export const factoryWatts = S => S.firms.reduce((t, f) => t + watts(S, f), millWatts(S));
/** What the station can give at most */
export const capacity = S => (S.power + S.turbines) * R.POWER;
/** The project that gives more power now: a larger station, and at full size new turbines */
export const growth = S => (S.power < FULL ? 'power' : 'turbines');
/** How many homes want power, last week's number */
const last = S => S.life?.all?.appliances || 0;
/** What the stations can give with the coal in store. With less than four weeks of it they save, so the lights never go out at once. */
export const output = S => min(capacity(S), S.goods.coal / (SAVE * COAL));
/** What the stations would burn in a week if there were always enough coal */
export const coalNeed = (S, homes = last(S)) => COAL * min(capacity(S), homes + factoryWatts(S));
/** Coal, and not the size of the stations, holds the power back */
export const coalShort = (S, homes = last(S)) => S.power > 0 && S.goods.coal / (SAVE * COAL) < min(capacity(S), homes + factoryWatts(S));
/** The share that homes get of what they ask for, 0 to 1. policy.first: 0 everybody alike, 1 homes first, 2 factories first */
export function gridShare(S, homes = last(S)) {
  const has = output(S), works = factoryWatts(S);
  if (S.policy.first === 1) return min(1, has / max(1, homes));
  if (S.policy.first === 2) return min(1, max(0, has - works) / max(1, homes));
  return min(1, has / max(1, homes + works));
}
/** The same for the mill and the factories */
export function workShare(S) {
  const has = output(S), works = factoryWatts(S), homes = last(S);
  if (S.policy.first === 1) return min(1, max(0, has - homes) / max(1, works));
  if (S.policy.first === 2) return min(1, has / max(1, works));
  return min(1, has / max(1, homes + works));
}
/** Machines with power make more. Without a station every factory runs its own small steam engine. */
export const powered = S => 0.85 + 0.3 * workShare(S);
/** Where the smoke of the stations comes down, and how much of it there is */
export const smokeAt = S => S.lots.find(l => l.kind === 'station')?.d || 'harbour';
export const smoke = S => min(14 + 2 * S.turbines, 0.15 * COAL * min(output(S), last(S) + factoryWatts(S)));

/** Coal that is in store, at sea, or comes with the next ship of a deal */
export const coalComing = S => S.goods.coal + R.ordered(S, 'coal') + (S.pits ? 0 : S.deals.reduce((t, d) => t + (d.good === 'coal' && !S.shut[d.who] ? d.size : 0), 0));
/** Once a week the stations burn coal, and the town orders what its store will lack */
export function coalWeek(S) {
  if (S.pits > 0) {
    S.heat.coal = max(S.heat.coal, STRIKE);
    if (--S.pits === 0) R.say(S, 'The miners abroad are back at work. Coal is for sale again at a fair price soon.', 'good');
  } else if (S.heat.coal > 1) S.heat.coal += (1 - S.heat.coal) * CALM;
  if (!S.power) return;
  const asks = last(S) + factoryWatts(S), need = coalNeed(S);
  if (S.goods.coal < SAVE * need * 0.9) R.tell(S, 'nocoal', 'The power station is short of coal and saves it. Lamps are dim, and machines run slowly.', 'bad', 'davi', 24);
  R.use(S, 'coal', round(COAL * min(output(S), asks)));
  if (!S.policy.coal || S.pits > 0) return;
  let n = min(Math.ceil(need * (S.policy.coal + SEA) - coalComing(S)), Math.ceil(need * 6));
  if (n < max(1, need * 0.5)) return;
  // Foreign money for signed deals stays untouched, except for the coal that keeps the lights on: a few weeks of it cost little, and dim machines cost much more
  const each = R.openPrice(S, 'coal', n), bare = max(0, Math.ceil(need * (SAVE + SEA + 1) - coalComing(S)));
  const has = min(S.money.state - R.RULES.limitDebt, S.side === 'plan' ? max(S.fx - R.promisedFx(S), min(S.fx, bare * each)) : 1e9);
  if (n * each > has) {
    n = Math.floor(max(0, has) / each);
    if (n < bare) R.tell(S, 'coalbill', S.side === 'plan' ? 'There is too little foreign money for coal. The store of the power station shrinks.' : 'The town cannot pay for coal. The store of the power station shrinks.', 'bad', 'jonah', 24);
    if (n < 1) return;
  }
  R.pay(S, 'state', 'abroad', n * each, 'Coal for electric power');
  S.heat.coal = min(2.5, S.heat.coal * (1 + R.OPEN.coal.heat * n));
  S.orders.push({ g: 'coal', n, w: S.week + SEA });
}
