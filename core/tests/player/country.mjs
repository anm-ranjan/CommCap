// The rules as the computer players see them when two of them share a country. Each one looks after one town and sees the whole treasury.
// Laws are left to the player in the seat. Looking ahead plays both towns, and judges by the people of both.
import * as R from '../../../commcap-town/js/rules.js';
import { roadMap } from '../../../commcap-town/js/town.js';
import { ask, askCountry, become } from './core.mjs';
export * from '../../../commcap-town/js/rules.js';
export const world = { C: null, S: [null, null], turn: 0 };
const trial = new WeakMap(), OWN = ['jobs', 'oldplaces', 'patrol', 'grain', 'coal'];
const law = a => a.t === 'reform' || a.t === 'border' || (a.t === 'policy' && !OWN.includes(a.k));
/** The town as its player sees it. The treasury lies in the seat, and the second player has to see it too. */
function view(C, i) {
  const S = { ...C.towns[i] }, seat = C.towns[0];
  if (i) { const x = seat.money.state; S.money = { ...S.money, state: x, abroad: S.money.abroad - x }; S.loans = seat.loans; if ('fx' in seat) S.fx = seat.fx; }
  return S;
}
const refresh = () => world.S.forEach((S, i) => S && become(S, structuredClone(view(world.C, i))));
const of = S => trial.get(S) || (S === world.S[0] ? { C: world.C, i: 0 } : S === world.S[1] ? { C: world.C, i: 1 } : { C: lean(), i: world.turn });
/** Without the parts that only a reader needs, so that looking ahead is quick */
let last = {};
const lean = () => (last.of === world.C ? last.C : (last = { of: world.C, C: { ...world.C, log: [], towns: world.C.towns.map(S => ({ ...S, hist: [], log: [], news: [] })) } }).C);
export function begin(towns, side) {
  const make = ([seed, town]) => { const { town: _, ...open } = R.newGame(town, seed, 'normal', side); return ask({ ...open, map: roadMap(town) }, [{ fn: 'split' }]).state; };
  world.C = askCountry({ towns: towns.map(make), link: { rng: towns[0][0] % 1000 + 1 } }, []).country;
  world.S = [{}, {}]; refresh();
}
export function newGame() { return world.S[world.turn]; } // begin() has made both
export function act(S, a) {
  const { C, i } = of(S);
  if (i && law(a)) return 'The player in the other town decides the laws.';
  if (i && a.t === 'deal') return 'No ship comes here.';
  const r = askCountry(C, [{ fn: 'do', town: i, a }]);
  if (r.results[0]) return r.results[0];
  if (C === world.C) world.C = r.country, refresh();
  else trial.set(S, { C: r.country, i }), become(S, structuredClone(view(r.country, i)));
  return null;
}
export function steps(S, n) {
  const { C, i } = of(S), r = askCountry(C, [{ fn: 'week', n }]).country;
  if (C === world.C) { world.C = r; return refresh(); }
  trial.set(S, { C: r, i }); become(S, view(r, i));
  S.groups = r.towns.flatMap(T => T.groups); // approval() now speaks for both towns
}
/** One week for everybody, with all that has to add up */
export function week() {
  const r = askCountry(world.C, [{ fn: 'week' }, { fn: 'country' }, { fn: 'mismatches', town: 0 }, { fn: 'mismatches', town: 1 }]), bad = r.results.slice(1).flat();
  world.C = r.country;
  for (const S of r.country.towns) bad.push(...R.audit(S));
  if (bad.length) throw new Error(`week ${r.country.towns[0].week}: ${bad[0]}`);
  refresh();
}
const query = (S, call) => { const { C, i } = of(S); return askCountry(C, [{ ...call, town: i }]).results[0]; };
export const only = query;
export const preview = (plan, d) => ({ plan, d });
let seen = {};
export function whatIf(S, g, { plan, d }) {
  const key = [S.week, S.rng, S.money.state, S.projects.length, plan, d].join();
  if (seen.key !== key || seen.S !== S) seen = { key, S, gains: query(S, { fn: 'lifts', plan, d: d || '' }) };
  return seen.gains[S.groups.indexOf(g)];
}
export const remedies = (S, g, k) => query(S, { fn: 'remedies', group: S.groups.indexOf(g), only: k || '' });
export const worst = (S, g) => query(S, { fn: 'needs' })[S.groups.indexOf(g)].list.filter(n => n.parts.length).sort((a, b) => b.pain - a.pain);
export const votes = S => query(S, { fn: 'votes' });
