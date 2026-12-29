// Fixed recipes through a whole campaign on the C++ rules: a list of buildings, a few deals, and answers to unemployment that never change. No looking ahead and no reacting.
// A lost vote brings the opponent, and the recipe goes on when the player is back. The careful player to compare with is core/tests/campaign.mjs.
// Usage: node core/tests/recipes.mjs native|wasm market|plan [first town] [number of towns] [one recipe by name]
import { register } from 'node:module';
const [how = 'native', side = 'market', first = '0', many = '1', one = ''] = process.argv.slice(2);
process.env.COMMCAP_CORE = how; process.argv.length = 2;
register('./player/hooks.mjs', import.meta.url);
const js = f => import(new URL('../../commcap-town/' + f, import.meta.url).href), { makeTown } = await js('js/town.js'), { SEEDS } = await js('js/seeds.js'), R = await import('./player/rules.mjs'), { campaign } = await js('tools/campaign.mjs'), { only } = await import('./player/core.mjs');
const plan = side === 'plan', B = (p, d) => ({ t: 'build', plan: p, bid: plan ? 'state' : 'solid', d }), each = p => ['harbour', 'old', 'quarry'].map(d => B(p, d)), centres = each('centre');
const ANSWER = plan ? 0 : 1, FIRMS = ['furniture', 'cannery', 'engines', 'appliances'], KEEP = plan ? 5000 : 14000, SET = plan ? { foodPrice: 8, wage: 30 } : { tax: 26 }; // with these the plain recipe did best in 16 towns
const base = [B('bridge'), B('flats', 'quarry'), B('looms'), B('clinic', 'quarry'), B('school', 'quarry'), B('flats', 'old'), B('park', 'quarry'), B('hall'), B('park', 'harbour'), B('park', 'old'), B('power'), B('looms'), B('flats', 'harbour'), B('vocational'), B('flats', 'quarry'), B('clinic', 'harbour'), B('school', 'harbour'), B('streets'), B('dredge'), B('roads'), B('tram')];
export const RECIPES = plan
  ? { 'just build': {}, 'new land first': { early: each('land') }, 'new land and trams': { early: each('land'), late: each('tramline') }, 'spirits at 4': { spirits: 4 }, 'spirits at 12': { spirits: 12 }, 'spirits at 20': { spirits: 20 }, 'always patrols': { patrol: 100 }, 'centres first': { early: centres }, 'spirits at 12, patrols, centres': { spirits: 12, patrol: 100, early: centres } }
  : { 'just build': {}, 'new land first': { early: each('land') }, 'new land and trams': { early: each('land'), late: each('tramline') }, 'always public works': { jobs: 40 }, 'always patrols': { patrol: 100 }, 'highest jobless pay': { dole: 80 }, 'no jobless pay': { dole: 0 }, 'centres first': { early: centres }, 'works and highest pay': { jobs: 40, dole: 80 }, 'everything at once': { jobs: 40, dole: 80, patrol: 100, early: centres } };
function play({ early = [], late = [], ...own }, seed) {
  const set = { ...SET, ...own };
  const S = R.newGame(makeTown(seed), seed, 'normal', side); let todo = [...early, ...base, ...late], tried = 0;
  if (plan) for (const a of [{ t: 'move', from: 'port', to: 'farm', n: 12 }, { t: 'move', from: 'kiln', to: 'farm', n: 12 }]) R.act(S, a);
  while (!S.over || (S.term < 4 && !R.act(S, { t: 'continue' }))) {
    if (!campaign(S)) {
      if (S.ask) R.act(S, { t: 'answer', id: S.ask.id, v: Math.min(ANSWER, R.ASKS[S.ask.id].opts.length - 1) });
      if (!plan && S.week % 6 === 0) for (const k of FIRMS) R.act(S, { t: 'invite', k, pull: 'free' });
      if (S.week % 12 === 0) for (const k in set) if (S.policy[k] !== set[k]) { const no = R.act(S, { t: 'policy', k, v: set[k] }); if (no) throw new Error(`${k}: ${no}`); }
      if (S.week % 4 === 0) {
        const deals = plan ? [['norrhaven', 6, 'cloth', 'timber'], ['haelin', 1, 'bricks', 'machines']] : [['norrhaven', 6, 'cloth'], ['haelin', 1, 'premium'], ['maluwa', 12, 'access10']];
        for (const [who, size, offer, good] of deals) if (!S.deals.some(d => d.who === who)) R.act(S, { t: 'deal', who, size, offer, ...(good && { good }) });
        if (plan) { R.act(S, { t: 'reform', k: 'plots' }); for (const k in S.wear) if (S.wear[k] < 62) { if (S.goods.machines < 2 && !R.ordered(S, 'machines')) R.act(S, { t: 'buy', g: 'machines', n: 2 }); R.act(S, { t: 'repair', k }); } if (S.money.state < -2500 && S.week % 16 === 0) R.act(S, { t: 'print', n: 10000 }); }
        if (S.money.state > 9000) for (const p of S.projects) if (p.wait && p.wait !== 'money') for (const [g, n] of Object.entries(R.shortfall(S, p))) R.act(S, { t: 'buy', g, n });
        // one try a month, and what cannot be built now goes to the end of the list
        if (todo.length && S.projects.length < 3 && S.money.state > KEEP) { const a = todo.shift(); if (R.act(S, a) && ++tried < 400) todo.push(a); else if (a.plan === 'flats' || a.plan === 'looms') todo.push(a); }
      }
    }
    R.step(S);
  }
  return S;
}
for (const seed of SEEDS.slice(+first, +first + +many)) for (const [name, c] of Object.entries(RECIPES).filter(([k]) => !one || k === one)) {
  const t = performance.now(), S = play(c, seed), bad = only(S, { fn: 'mismatches' });
  console.log(JSON.stringify({ side, seed, name, votes: S.past.map(p => p.votes + (p.foe ? 'F' : '') + (p.rising ? '!' : '')), over: S.over && { votes: S.over.votes, rising: S.over.rising }, term: S.term, bad: bad.length, built: S.lots.filter(l => l.on > 1).length, cash: Math.round(S.money.state), tram: !!S.tram, lines: Object.keys(S.lines || {}).length, land: new Set(S.lots.filter(l => l.land && !l.as).map(l => l.d)).size, seconds: Math.round((performance.now() - t) / 1000) }));
}
