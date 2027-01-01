// Families who come in waves: from a war, from the villages, or from a rival port. They are announced months ahead,
// and what they will need is counted with the same numbers the needs use, so the forecast cannot disagree with the complaints.
import * as R from './rules.js';
import { arrive, pupils } from './people.js';
import { powerNeed } from './wants.js';
import { capacity, factoryWatts, growth } from './electric.js';
import { next } from './rng.js';

const { round, floor, ceil } = Math,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const CAMP = { homes: 40, weeks: 96 }, // emergency homes: how many families they hold, and for how long
  PARK = 170, // households one park is large enough for
  WEEKS = 12; // a wave arrives over this many weeks
const INTO = ['palesa', 'karel', 'jonah', 'amara', 'themba']; // the trades newcomers look for work in

export function setupArrivals(S) {
  S.camp ??= { harbour: 0, old: 0, quarry: 0 };
  S.wave ??= null;
  S.flow ??= { next: S.week + 84 + floor(next(S) * 40), h: [], last: null };
}
/** Households who came in the last two years, in waves or one by one */
export const newcomers = S => S.folk.arrived - (S.flow.h[0] ?? 0);

/** What a town with so many more households needs, has, and lacks. Building sites count as finished. power: how many want electricity */
export function forecast(S, extra = 0, power = powerNeed(S)) {
  const n = R.population(S) + extra,
    soon = plan => S.projects.filter(p => p.plan === plan).length,
    rows = [],
    add = (k, name, need, have, unit, plan) => {
      const short = Math.max(0, ceil(need - have));
      rows.push({ k, name, need: ceil(need), have: round(have), short, units: ceil(short / unit), plan });
    },
    rising = S.lots.filter(l => l.kind === 'cottage' && l.rise).length;
  const r = R.RULES;
  add('home', 'homes', n + S.young / 2, R.homes(S) + soon('flats') * r.perFlats + rising * r.perHome + soon('camp') * CAMP.homes, r.perFlats, 'flats');
  add('health', 'places at a clinic', n, (R.count(S, 'clinic') + soon('clinic')) * r.serves.clinic, r.serves.clinic, 'clinic');
  add('learn', 'school places', pupils(S) + extra * 0.37, (R.count(S, 'school') + soon('school')) * r.serves.school, r.serves.school, 'school');
  add('rest', 'households with a park', n, (R.count(S, 'park') + soon('park')) * PARK, PARK, 'park');
  const watts = (power * n) / R.population(S) + factoryWatts(S);
  if (watts >= 10) add('more', "homes' worth of electric power", watts, capacity(S) + (soon('power') + soon('turbines')) * R.POWER, R.POWER, growth(S));
  return rows;
}
/** Homes that stand empty now */
export const free = S => Math.max(0, floor(R.homes(S) - R.population(S) - S.young / 2));

function announce(S) {
  const F = S.flow,
    mood = R.approval(S),
    list = [['war', 2]];
  if (mood > 48) list.push(['village', 3]);
  if (mood > S.rival.life + 3) list.push(['rival', 2]);
  let x = next(S) * list.reduce((t, l) => t + l[1], 0);
  const k = (list.find(l => (x -= l[1]) <= 0) || list[0])[0],
    pace = { calm: 0.7, normal: 1, stormy: 1.3 }[S.pace],
    n = round(R.population(S) * (0.05 + 0.07 * next(S)) * pace * (1 + 0.15 * (S.term - 1)));
  S.wave = { k, n, left: n, came: 0, at: S.week + round(R.PACE[S.pace].lead * 0.7), gate: null, asked: false };
  F.next = S.wave.at + 72 + floor(next(S) * 60);
}
/** Once a week, on both sides */
export function arrivals(S) {
  const F = S.flow;
  for (const d in S.camp)
    if (S.camp[d] > 0 && --S.camp[d] === 0) R.say(S, `The emergency homes in ${R.DISTRICTS[d]} have fallen apart. Whoever still lived there needs another roof.`, 'bad');
  if (S.week % 12 === 0) {
    F.h.push(S.folk.arrived);
    if (F.h.length > 8) F.h.shift();
  }
  if (!S.wave) {
    if (S.week >= F.next && !S.closed) announce(S);
    return;
  }
  const W = S.wave;
  if (!W.asked) {
    if (S.ask || S.todo || S.over) return;
    W.asked = true;
    W.at = Math.max(W.at, S.week + 8);
    S.ask = { id: 'wave', w: S.week };
    S.lastAsk = S.week;
    return;
  }
  if (!W.gate && S.ask?.id === 'wave') return; // the question is still open
  if (W.gate === 'shut' || S.closed) {
    S.wave = null;
    return;
  }
  if (!W.gate || S.week < W.at) return;
  const rest = Math.max(1, W.at + WEEKS - S.week),
    k = Math.min(ceil(W.left / rest), W.gate === 'room' ? free(S) : 1e9);
  for (let i = 0; i < k; i++) {
    const g = S.groups.find(g => g.id === INTO[W.came % INTO.length]);
    arrive(S, g);
    if (S.side !== 'plan') g.out++;
    W.left--;
    W.came++;
  }
  if (W.left > 0 && rest > 1) return;
  const f = forecast(S)
    .filter(r => r.short > r.need * 0.03)
    .sort((a, b) => b.short / b.need - a.short / a.need)[0];
  R.say(
    S,
    `${W.came} new families live here now${W.left ? `, and ${W.left} found no home and moved on` : ''}. ${f ? `The town is short of ${f.short} ${f.name}.` : 'There is room for all of them.'}`,
    f ? 'bad' : 'good',
  );
  F.last = { k: W.k, n: W.came, w: S.week };
  S.wave = null;
}
/** Change your mind while families are still on the way. Returns the reason when that is not possible. */
export function gate(S, v) {
  const W = S.wave;
  if (!W || !W.gate) return 'Nobody is on the way now.';
  if (!['open', 'room', 'shut'].includes(v)) return 'Unknown order.';
  if (W.gate === v) return 'This is already your order.';
  if (v === 'shut') for (const g of S.groups) if (['nandi', 'rosa', 'jonah'].includes(g.id)) g.trust = clamp(g.trust - 6, 0, 100);
  W.gate = v;
  return null;
}
