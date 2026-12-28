// What the computer players see instead of js/rules.js: everything that decides or lives runs in the core, the rest only reads the state.
import * as R from '../../../commcap-town/js/rules.js';
import { roadMap } from '../../../commcap-town/js/town.js';
import { ask, become, only } from './core.mjs';
export * from '../../../commcap-town/js/rules.js';
const houses = process.env.COMMCAP_HOUSES !== '0';
export function newGame(town, seed, pace, side) {
  const { town: _, ...open } = R.newGame(town, seed, pace, side); let S = JSON.parse(JSON.stringify({ ...open, map: roadMap(town) }));
  if (houses) S = ask(S, [{ fn: 'split' }]).state;
  hold(S);
  return S;
}
/** Settings that stay as they are all game, such as COMMCAP_PIN=jobs=40,dole=80. The player cannot change them, and after an opponent they are set again. */
const PIN = Object.fromEntries((process.env.COMMCAP_PIN || '').split(',').filter(Boolean).map(x => [x.split('=')[0], +x.split('=')[1]]));
function hold(S) {
  if (S.foe.power || S.over) return;
  for (const k in PIN) if (S.policy[k] !== PIN[k]) { const r = ask(S, [{ fn: 'do', a: { t: 'policy', k, v: PIN[k] }, foe: false }]); if (r.results[0]) throw new Error(`cannot hold ${k}: ${r.results[0]}`); become(S, r.state); }
}
export const step = S => { hold(S); steps(S, 1); };
export const steps = (S, n) => become(S, ask(S, Array(n).fill({ fn: 'step' })).state);
export function act(S, a) { if (a.t === 'policy' && a.k in PIN) return 'This setting is held.'; const r = ask(S, [{ fn: 'do', a, foe: false }]); if (r.results[0]) return r.results[0]; become(S, r.state); return null; }
export const preview = (plan, d) => ({ plan, d });
let seen = {};
/** One question for all groups, because the players ask for each of them */
export function whatIf(S, g, { plan, d }) {
  const key = [S.week, S.rng, S.money.state, S.projects.length, plan, d].join();
  if (seen.key !== key || seen.S !== S) seen = { key, S, gains: only(S, { fn: 'lifts', plan, d: d || '' }) };
  const x = seen.gains[S.groups.indexOf(g)];
  return houses ? x : Math.round(x);
}
export const remedies = (S, g, k) => only(S, { fn: 'remedies', group: S.groups.indexOf(g), only: k || '' });
export const worst = (S, g) => only(S, { fn: 'needs' })[S.groups.indexOf(g)].list.filter(n => n.parts.length).sort((a, b) => b.pain - a.pain);
export const votes = S => only(S, { fn: 'votes' });
