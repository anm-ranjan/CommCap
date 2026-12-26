// Plays whole games without graphics. Usage: node tools/play.mjs
import { makeTown } from '../js/town.js'; import * as R from '../js/rules.js';
const B = (plan, bid, d) => ({ t: 'build', plan, bid, d }), P = (k, v) => ({ t: 'policy', k, v }), D = (who, size, offer) => ({ t: 'deal', who, size, offer });
const town1 = q => [B('flats', q, 'quarry'), B('clinic', q, 'quarry'), B('school', q, 'quarry'), B('park', q, 'quarry'), B('hall', q), B('park', q, 'harbour'), B('flats', q, 'old')];
export const STYLES = {
  'do nothing': [],
  'tax cuts only': [P('tax', 12)],
  'parks and festivals only': [D('maluwa', 6, 'access30'), B('park', 'solid', 'old'), B('park', 'solid', 'quarry'), B('park', 'solid', 'harbour'), B('hall', 'solid')],
  'cheap timber, forget the mill': [D('maluwa', 20, 'access10'), B('bridge', 'solid'), D('haelin', 1, 'premium'), ...town1('solid')],
  'cheap timber, then new looms': [D('maluwa', 12, 'access30'), B('bridge', 'solid'), D('haelin', 1, 'premium'), B('looms', 'solid'), B('vocational', 'solid'), ...town1('solid')],
  'keep the tariff, sell cloth': [D('norrhaven', 6, 'cloth'), D('haelin', 1, 'premium'), B('bridge', 'solid'), B('looms', 'solid'), ...town1('solid')],
  'homes first, bridge last': [D('norrhaven', 6, 'cloth'), D('haelin', 1, 'premium'), ...town1('solid'), B('bridge', 'solid')],
  'cheapest bids, no upkeep': [P('upkeep', 0), D('maluwa', 12, 'access30'), D('haelin', 1, 'premium'), B('bridge', 'cheap'), ...town1('cheap')],
  'cheapest bids, good upkeep': [P('upkeep', 120), D('maluwa', 12, 'access30'), D('haelin', 1, 'premium'), B('bridge', 'cheap'), ...town1('cheap')],
  'own works department': [P('dept', true), D('maluwa', 12, 'access30'), D('haelin', 1, 'premium'), B('bridge', 'own'), ...town1('own')],
};
export function play(town, seed, plan, watch) {
  const S = R.newGame(town, seed), todo = plan.slice();
  while (!S.over) {
    if (todo.length && S.week % 4 === 0) { const a = todo[0], free = a.t !== 'build' || (S.projects.length < 2 && S.money.state > 5000); if (free) { const e = R.act(S, a); if (!e || S.week > 330) todo.shift(); else if (a.t === 'deal') todo.push(todo.shift()); } }
    for (const d of plan) if (d.t === 'deal' && !todo.includes(d) && S.week % 12 === 0 && !S.deals.some(x => x.who === d.who)) R.act(S, d);
    if (S.ask) R.act(S, { t: 'answer', id: S.ask.id, v: 0 });
    R.step(S); const e = R.audit(S); if (e.length) throw new Error(`week ${S.week}: ${e.join(', ')}`); watch?.(S);
  }
  return S;
}
if (process.argv[1]?.endsWith('play.mjs')) {
  const town = makeTown(+process.argv[2] || 1);
  for (const [name, plan] of Object.entries(STYLES)) {
    const S = play(town, 5, plan), g = id => S.groups.find(g => g.id === id);
    console.log(name.padEnd(30), 'votes', String(S.over.votes).padStart(3), 'approval', Math.round(R.approval(S)), 'treasury', S.money.state, 'mill', S.mill.jobs, 'cloth', S.price.cloth.toFixed(1), 'pop', R.population(S), 'built', S.lots.filter(l => l.on > 1).length, 'weak', S.groups.filter(g => g.trust < 40).map(g => g.id).join(' '));
    if (process.argv[3]) { console.log(S.hist.filter((_, i) => i % 12 === 11).map(h => h.join('/')).join('  ')); console.log(S.year, S.money); }
  }
}
