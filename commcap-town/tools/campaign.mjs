// How the adapting players deal with the opponent: answer in office, campaign in opposition.
import * as R from '../js/rules.js'; import { facts, failures, noRecall, PLANKS } from '../js/politics.js';
/** What the adapting players spend on schools. tools/schools.mjs changes this to compare. */
export const SCHOOLS = { primary: 100, trades: 100, university: 40 };
export function school(S) {
  if (S.week % 24 !== 6 || S.foe.power) return;
  for (const k in SCHOOLS) { const v = k === 'university' && (S.week < 96 || S.money.state < 9000) ? S.policy[k] : SCHOOLS[k]; if (S.policy[k] !== v) R.act(S, { t: 'policy', k, v }); }
}
/** Returns true while the other side governs, because then there is nothing else to decide */
export function campaign(S) {
  const F = S.foe; school(S);
  if (!F.power) {
    if (S.week % 4 === 3 && F.focus) {
      if (facts(S).reduce((t, f) => t + f.w, 0) >= 2) R.act(S, { t: 'debate' });
      // promises only what is already being built, or what it has kept before
      const g = S.groups.find(g => g.id === F.focus.id);
      if (!F.broken && R.remedies(S, g, F.focus.k).some(x => x.busy || (!x.no && x.gain > 3))) R.act(S, { t: 'vow', id: F.focus.id, k: F.focus.k });
    }
    return false;
  }
  if (!noRecall(S)) { R.act(S, { t: 'recall' }); return !!F.power; }
  if (S.week < F.busy) return true;
  const f = failures(S)[0], open = S.groups.slice().sort((a, b) => (20 - F.pull[b.id]) * b.n - (20 - F.pull[a.id]) * a.n);
  if (f && !R.act(S, { t: 'expose', id: f.id, k: f.k })) return true;
  if (F.vows.length < PLANKS) for (const g of open) { const n = R.worst(S, g)[0]; if (n && !R.act(S, { t: 'plank', id: g.id, k: n.k })) return true; }
  if (S.side === 'plan' && F.inner < 8 && S.week % 3 === 0) R.act(S, { t: 'visit', id: 'party' }); else R.act(S, { t: 'visit', id: open[0].id });
  return true;
}
