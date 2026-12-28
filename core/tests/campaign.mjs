// One careful player through a whole campaign on the C++ rules. Prints the vote of each term, and how the town and its households did.
// Usage: node core/tests/campaign.mjs native|wasm market|plan [town] [houses|groups] [terms] . With groups the result is the same as with the JavaScript rules.
import { register } from 'node:module';
const [how = 'native', side = 'market', town = '0', mode = 'houses', terms = '4'] = process.argv.slice(2);
process.env.COMMCAP_CORE = how; process.env.COMMCAP_HOUSES = mode === 'groups' ? '0' : '1'; process.argv.length = 2;
register('./player/hooks.mjs', import.meta.url);
const js = f => import(new URL('../../commcap-town/' + f, import.meta.url).href), { makeTown } = await js('js/town.js'), { SEEDS } = await js('js/seeds.js');
const { only } = await import('./player/core.mjs'), t = performance.now(), rows = [], said = {}, seed = SEEDS[+town];
const mean = (l, f) => +(l.reduce((a, x) => a + f(x), 0) / Math.max(1, l.length)).toFixed(1);
let evicted = 0, last = new Map(); const lost = {}, families = new Set();
const watch = S => {
  const H = S.households?.list || [];
  for (const h of H) if (h.barred && h.barred > (last.get(h.id) || 0)) { evicted++; families.add(h.id); const k = h.group + ' ' + h.job; lost[k] = (lost[k] || 0) + 1; }
  last = new Map(H.map(h => [h.id, h.barred || 0]));
  if (S.week % 96) return;
  const bad = H.length ? only(S, { fn: 'mismatches' }) : []; if (bad.length) throw new Error(`week ${S.week}: ${bad[0]}`);
  for (const f of only(S, { fn: 'needs' })) for (const n of f.list) for (const p of n.parts) said[p.why] = (said[p.why] || 0) + 1;
  rows.push({ y: S.week / 48, uses: [S.policy.patrol || 0, S.policy.jobs || 0, Object.values(S.centre || {}).filter(x => x > 0).length, S.policy.spirits || 0], pop: S.groups.reduce((a, g) => a + g.n, 0), cash: Math.round(S.money.state / 1000), out: S.groups.reduce((a, g) => a + g.out, 0), gap: Math.round(only(S, { fn: 'gini' }) * 100), rich: Math.round(S.money.yara / S.groups.at(-1).n), homeless: H.filter(h => h.home == null).length, barred: H.filter(h => h.barred).length, owe: H.filter(h => h.owes).length, unhappy: H.filter(h => h.trust < 24).length, trust: mean(H, h => h.trust), office: S.foe.power ? 'foe' : 'you' });
};
const S = side === 'plan' ? (await js('tools/planner.mjs')).adaptPlan(seed, makeTown(seed), 'normal', watch, +terms) : (await js('tools/recipes.mjs')).adapt(seed, makeTown(seed), watch, 'normal', +terms);
console.log(JSON.stringify({ side, town: +town, mode, votes: S.past.map(p => p.votes + (p.foe ? 'F' : '') + (p.rising ? '!' : '')), evicted, families: families.size, lost, seconds: Math.round((performance.now() - t) / 1000), said, rows }));
