// Schooling on three levels. Children carry what they really got into adult life, so a cut saves money now and costs later.
// The numbers of educated adults are counted in households, in fractions. They describe people, they do not create any.
import * as R from './rules.js';
import { GROWN, SCHOOL, pupils } from './people.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  mean = (a, from, to) => a.slice(from, to).reduce((t, x) => t + x, 0) / (to - from);
export const COST = { primary: 400, trades: 460, university: 420 }, // a week at 100%, primary for each school
  STATE_COST = { primary: 150, trades: 180, university: 170 },
  STUDY = 4, // years until a student comes home
  FITTERS = 10; // trained people who must be free before an engine works can open

export function setupLearning(S) {
  for (const [k, v] of [
    ['primary', 100],
    ['trades', 100],
    ['university', 0],
  ])
    S.policy[k] ??= v;
  if (S.learn) {
    S.learn.shops ??= 0;
    return;
  }
  const n = R.population(S),
    [a, b] = SCHOOL;
  S.learn = {
    taught: Array.from({ length: GROWN }, (_, y) => 0.75 * clamp((y - a) / (b - a), 0, 1)), // primary schooling by age, 1 is all of it
    skilled: Array.from({ length: GROWN }, () => 0), // share of each age with a trade
    young: { basic: S.young * 0.75, trade: 0, high: 0 }, // grown children who still live with their parents
    adults: { basic: n * 0.7, trade: n * 0.13, high: n * 0.04 },
    shops: 0, // workshops opened by graduates
    known: 0.72, // how well taught the young people are whom employers have met in recent years
    away: Array(STUDY).fill(0), // students abroad, by years left
    n,
    young0: S.young,
    formed: S.folk.formed,
  };
}

/** What a budget buys. Above 100% it still helps, but less. */
const buys = p => (p <= 100 ? p / 100 : 1 + (p - 100) * 0.002);
/** Children who find a place in a primary school, from 0 to 1 */
export const places = S => Math.min(1, (R.count(S, 'school') * R.RULES.serves.school) / Math.max(1, pupils(S)));
export const care = S => buys(S.policy.primary);
export const lessons = S => places(S) * care(S);
export const training = S => (R.count(S, 'vocational') ? buys(S.policy.trades) : 0);
export const basic = S => clamp(S.learn.adults.basic / R.population(S), 0, 1);
export const trained = S => S.learn.adults.trade;
export const graduates = S => S.learn.adults.high;
/** Trained people the machines in town need now */
export const wanted = (S, level = S.mill.level) =>
  10 + (level * 11 * S.mill.jobs) / 82 + S.firms.reduce((t, f) => t + f.hands * { engines: 0.6, furniture: 0.25, cannery: 0.1, appliances: 0.35 }[f.k], 0);
/** How well the machines are looked after: 1 when there are enough trained people */
export const skillFit = (S, level) => clamp(trained(S) / wanted(S, level), 0, 1);
/** What new looms really give. Without trained people, three quarters of the gain is lost. */
export const loomFit = (S, level) => 0.25 + 0.75 * skillFit(S, level);
export const engineFit = S => 0.4 + 0.6 * skillFit(S);
/** People who can read a manual make fewer mistakes. 1 is the town as it was at the start. */
export const reading = S => clamp(0.8 + 0.285 * basic(S), 0.8, 1.06);
/** Graduates improve methods, up to a tenth more */
export const ideas = S => 0.1 * Math.min(1, graduates(S) / 40);
/** Slogans work better where few people have had much schooling, whoever uses them */
export const swayed = S => 1.5 - 0.7 * basic(S);
/** Workshops that graduates have opened, in this order. Each gives work to six households and sells abroad. */
export const SHOPS = ['a workshop for ship instruments', 'a printing house', 'a workshop for electric lamps', 'a laboratory for paints and dyes', 'a clockmaker', 'a drawing office for machines', 'a workshop for radios', 'a maker of medicines'],
  SHOP = { hands: 6, grads: 3, from: 14, earns: 104, extra: 22 }; // a week: what each household earns abroad, and its pay above other small firms
/** How many workshops the town could carry: ideas from graduates, and trained hands to carry them out */
export const shopRoom = S =>
  clamp(Math.floor(Math.min((graduates(S) - SHOP.from) / SHOP.grads, (trained(S) - 0.7 * wanted(S)) / 6)), 0, SHOPS.length);
export const workshops = S => (S.side === 'plan' ? 0 : S.learn.shops * SHOP.hands);
/** Schooling of the teenagers who will soon grow up. Parents and employers notice only later, see known. */
export const leavers = S => mean(S.learn.taught, 14, 18);

/** Once a week, after people have come and gone */
export function learning(S) {
  const L = S.learn,
    A = L.adults,
    Y = L.young,
    n = R.population(S),
    [a, b] = SCHOOL,
    q = lessons(S) / ((b - a) * R.YEAR),
    v = training(S);
  for (let y = a; y < b; y++) L.taught[y] = Math.min(1, L.taught[y] + q);
  for (let y = 15; y < GROWN; y++) L.skilled[y] = Math.min(0.8, L.skilled[y] + (v * (0.35 + 0.65 * L.taught[y]) * 0.65) / (3 * R.YEAR));
  // Couples who found a home bring their schooling along, and so do those who leave
  const formed = S.folk.formed - L.formed,
    gone = L.young0 - S.young;
  if (gone > 0) {
    const part = Math.min(1, gone / L.young0);
    for (const k in Y) {
      if (formed) A[k] += (formed * Y[k]) / L.young0;
      Y[k] *= 1 - part;
    }
  }
  const other = n - L.n - formed;
  if (other < 0) for (const k in A) A[k] *= Math.max(0, 1 + other / L.n);
  else {
    A.basic += other * 0.5;
    A.trade += other * 0.08;
  }
  // Knowledge retires with people, and evening courses train a few adults every year
  A.trade += (A.trade < n * 0.5 ? v * 0.035 : 0) - (A.trade * 0.025) / R.YEAR;
  A.high -= (A.high * 0.025) / R.YEAR;
  for (const k in A) A[k] = clamp(A[k], 0, n);
  L.n = n;
  L.young0 = S.young;
  L.formed = S.folk.formed;
  if (S.side !== 'plan' && S.week % 12 === 4) {
    const can = shopRoom(S);
    if (can > L.shops) {
      R.say(S, `Two graduates have opened ${SHOPS[L.shops]}. It sells abroad and needs six trained households.`, 'good');
      L.shops++;
    } else if (can < L.shops - 1) {
      L.shops--;
      R.say(S, `${SHOPS[L.shops].replace(/^a /, 'A ')} has closed. ${graduates(S) - SHOP.from < SHOP.grads * L.shops ? 'Too few graduates are left to run it' : 'It could not find trained people'}.`, 'bad');
    }
  }
}
/** Once a year, together with the birthdays. up is how many children have just grown up. */
export function schoolYear(S, up) {
  const L = S.learn,
    top = GROWN - 1,
    go = up * 0.3 * Math.min(1, S.policy.university / 100) * L.taught[top];
  L.known += (L.taught[top] - L.known) * 0.25;
  L.young.basic += up * L.taught[top];
  L.young.trade += up * L.skilled[top];
  L.young0 += up;
  const home = L.away.shift() * 0.8; // some never come home
  L.adults.high += home;
  if (Math.round(home) >= 1)
    R.say(S, `${Math.round(home)} ${Math.round(home) === 1 ? 'student has' : 'students have'} come home with a degree. ${S.side === 'plan' ? 'State firms want them as managers.' : 'They look for investors and trained hands.'}`, 'good');
  L.away.push(go);
  for (const k of ['taught', 'skilled']) {
    L[k].pop();
    L[k].unshift(0);
  }
}
/** What schools cost this week */
export function bills(S, cost = S.side === 'plan' ? STATE_COST : COST) {
  const P = S.policy;
  return {
    primary: (R.count(S, 'school') * cost.primary * P.primary) / 100,
    trades: R.count(S, 'vocational') ? (cost.trades * P.trades) / 100 : 0,
    university: (cost.university * P.university) / 100,
  };
}
export function learnNeeds(S, g, L) {
  L('learn', 'crowdedclass', Math.max(0, 1 - care(S)) * 9, { p: S.policy.primary });
  // People stop complaining about lost years once the schools are good again. The missing skills stay missing.
  L('learn', 'untaught', Math.max(0, 0.6 - S.learn.known) * 65 * clamp(1.25 * (1 - lessons(S)), 0, 1), { v: Math.round(S.learn.known * 100) });
  L('learn', 'nodegree', hopes(S) * (1 - clamp(S.policy.university / 60, 0, 1)), {});
}
/** Families come to expect more: from the fourth year on, they want a way to university for their children */
export const hopes = S => clamp((S.week - 240) * 0.016, 0, 14);
/** Remedies both sides share. school opens one more school in the trial town. */
export function learnRemedies(S, x, add, d, school) {
  if (x.why === 'nodegree')
    return add('university', 'Pay for university places abroad', ['budget', 'university'], T => {
      T.policy.university = Math.max(T.policy.university, 60);
    }, 'Gives families hope at once');
  if (S.policy.primary < 150)
    add('primary', 'Spend more on primary schools', ['budget', 'primary'], T => {
      T.policy.primary = Math.min(150, T.policy.primary + 40);
    }, 'Classes get smaller at once');
  if (x.why === 'untaught' && places(S) < 1)
    add('school', `${S.side === 'plan' ? 'Order' : 'Fund'} a primary school in ${R.DISTRICTS[d]}`, ['build', 'school', d], school);
}
