// What the computer players see instead of js/rules.js: everything that decides or lives runs in the core, the rest only reads the state.
import * as R from '../../../commcap-town/js/rules.js';
import { roadMap } from '../../../commcap-town/js/town.js';
import { ask, become, only } from './core.mjs';
import { readFileSync } from 'node:fs';
export * from '../../../commcap-town/js/rules.js';
const houses = process.env.COMMCAP_HOUSES !== '0';
/** COMMCAP_FROM: a saved game to go on from, instead of a new one */
export function newGame(town, seed, pace, side) {
  if (process.env.COMMCAP_FROM) { const S = JSON.parse(readFileSync(process.env.COMMCAP_FROM, 'utf8')); hold(S); return S; }
  const { town: _, ...open } = R.newGame(town, seed, pace, side); let S = JSON.parse(JSON.stringify({ ...open, map: roadMap(town) }));
  if (houses) S = ask(S, [{ fn: 'split' }]).state;
  hold(S);
  return S;
}
/** Settings that stay as they are all game, such as COMMCAP_PIN=jobs=40,dole=80. The player cannot change them, and after an opponent they are set again. patrol=100@504 means 0 until week 504. centre=0 forbids youth centres, centre=1 builds one where most families are worn down, from 3 on. land=0 forbids new land, tramline=0 the trams to it. vocational=0 forbids the vocational school, vocational=1 orders it as soon as the money is there. tram=1 and tramline=1 order the main tram and the lines from year 8 on, as soon as they are possible and the money is there. */
const PIN = Object.fromEntries((process.env.COMMCAP_PIN || '').split(',').filter(Boolean).map(x => [x.split('=')[0], parseFloat(x.split('=')[1])])), LATER = Object.fromEntries((process.env.COMMCAP_PIN || '').split(',').filter(x => x.includes('@')).map(x => [x.split('=')[0], +x.split('@')[1]]));
const held = (S, k) => (S.week < (LATER[k] || 0) ? 0 : PIN[k]);
function hold(S) {
  if (S.foe.power || S.over) return;
  if (PIN.centre === 1 && S.households && !Object.keys(S.centre || {}).length && !S.projects.some(p => p.plan === 'centre')) {
    const n = {}; for (const h of S.households.list) if (h.worn > 25 && h.home != null) { const d = S.lots[h.home].d; n[d] = (n[d] || 0) + 1; }
    const d = Object.keys(n).sort((a, b) => n[b] - n[a])[0]; if (n[d] > 2) { const r = ask(S, [{ fn: 'do', a: { t: 'build', plan: 'centre', bid: 'solid', d }, foe: false }]); if (!r.results[0]) become(S, r.state); }
  }
  if (PIN.vocational === 1 && S.week % 6 === 0 && S.money.state > 12000 && !S.lots.some(l => l.kind === 'vocational' && l.on) && !S.projects.some(p => p.plan === 'vocational')) { const r = ask(S, [{ fn: 'do', a: { t: 'build', plan: 'vocational', bid: S.side === 'plan' ? 'state' : 'solid' }, foe: false }]); if (!r.results[0]) become(S, r.state); }
  // Trams that are ordered whatever the player thinks of them, so that their effect can be measured
  if (S.week >= 384 && S.week % 6 === 0 && S.projects.length < 3) {
    const wish = [...(PIN.tram === 1 && !S.tram && S.money.state > 22000 ? [['tram']] : []), ...(PIN.tramline === 1 && S.tram && S.money.state > 8000 ? Object.keys(R.DISTRICTS).filter(d => !S.lines?.[d]).map(d => ['tramline', d]) : [])];
    for (const [plan, d] of wish) {
      if (S.projects.some(p => p.plan === plan && p.d === d)) continue;
      const r = ask(S, [{ fn: 'do', a: { t: 'build', plan, bid: S.side === 'plan' ? 'state' : 'solid', ...(d && { d }) }, foe: false }]);
      if (!r.results[0]) { become(S, r.state); break; }
    }
  }
  for (const k in PIN) if (!['centre', 'land', 'tram', 'tramline', 'vocational'].includes(k) && S.policy[k] !== held(S, k)) { const r = ask(S, [{ fn: 'do', a: { t: 'policy', k, v: held(S, k) }, foe: false }]); if (r.results[0]) throw new Error(`cannot hold ${k}: ${r.results[0]}`); become(S, r.state); }
}
export const site = (S, plan, d) => (PIN[plan] === 0 ? null : R.site(S, plan, d));
export const step = S => { hold(S); steps(S, 1); };
export const steps = (S, n) => become(S, ask(S, Array(n).fill({ fn: 'step' })).state);
export function act(S, a) { if ((a.t === 'policy' && a.k in PIN) || (a.t === 'build' && a.plan === 'centre' && 'centre' in PIN)) return 'This setting is held.'; const r = ask(S, [{ fn: 'do', a, foe: false }]); if (r.results[0]) return r.results[0]; become(S, r.state); return null; }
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
