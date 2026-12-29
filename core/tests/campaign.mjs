// One careful player through a whole campaign on the C++ rules. Prints the vote of each term, and how the town and its households did.
// COMMCAP_PIN=jobs=40 holds settings all game. COMMCAP_SLUMP=456:528 forces a slump between two weeks: people lose their work, or machines break.
// COMMCAP_LUCK=1 plays the same town with other dice.
// Usage: node core/tests/campaign.mjs native|wasm market|plan [town] [houses|groups] [terms] . With groups the result is the same as with the JavaScript rules.
import { register } from 'node:module';
const [how = 'native', side = 'market', town = '0', mode = 'houses', terms = '4'] = process.argv.slice(2);
process.env.COMMCAP_CORE = how; process.env.COMMCAP_HOUSES = mode === 'groups' ? '0' : '1'; process.argv.length = 2;
register('./player/hooks.mjs', import.meta.url);
const js = f => import(new URL('../../commcap-town/' + f, import.meta.url).href), { makeTown } = await js('js/town.js'), { SEEDS } = await js('js/seeds.js');
const { only } = await import('./player/core.mjs'), t = performance.now(), rows = [], said = {}, seed = SEEDS[+town], luck = +process.env.COMMCAP_LUCK || 0;
const mean = (l, f) => +(l.reduce((a, x) => a + f(x), 0) / Math.max(1, l.length)).toFixed(1);
const [from, to] = (process.env.COMMCAP_SLUMP || '0:0').split(':').map(Number), track = [];
let evicted = 0, last = new Map(); const lost = {}, families = new Set();
const watch = S => {
  const H = S.households?.list || [];
  for (const h of H) if (h.barred && h.barred > (last.get(h.id) || 0)) { evicted++; families.add(h.id); const k = h.group + ' ' + h.job; lost[k] = (lost[k] || 0) + 1; }
  last = new Map(H.map(h => [h.id, h.barred || 0]));
  if (S.week >= from && S.week < to) { if (side === 'plan') { if (S.week % 10 < 7) for (const k of ['mill', 'kiln']) S.jam[k] = 2; } else { S.mill.jobs = Math.min(S.mill.jobs, 4); S.portJobs = Math.min(S.portJobs, 12); } }
  if (S.week % 12 === 0 && H.length) { const shops = S.stores.list.filter(x => x.shelves), top = k => +Math.max(...shops.map(x => x[k] || 0)).toFixed(3), pct = f => +((100 * H.filter(f).length) / H.length).toFixed(1); track.push([S.week, pct(h => h.job === 'idle'), pct(h => h.job === 'idle' && h.weeks > 24), pct(h => h.worn > 25), top('theft'), top('shut'), only(S, { fn: 'votes' }), Math.round(S.money.state), H.length, S.policy.jobs || 0, S.townJobs || 0, S.policy.patrol || 0, S.policy.dole ?? 0, S.policy.spirits || 0, S.foe.power ? 1 : 0]); }
  if (S.week % 96) return;
  const bad = H.length ? only(S, { fn: 'mismatches' }) : []; if (bad.length) throw new Error(`week ${S.week}: ${bad[0]}`);
  for (const f of only(S, { fn: 'needs' })) for (const n of f.list) for (const p of n.parts) said[p.why] = (said[p.why] || 0) + 1;
  rows.push({ y: S.week / 48, uses: [S.policy.patrol || 0, S.policy.jobs || 0, Object.values(S.centre || {}).filter(x => x > 0).length, S.policy.spirits || 0], pop: S.groups.reduce((a, g) => a + g.n, 0), cash: Math.round(S.money.state / 1000), out: S.groups.reduce((a, g) => a + g.out, 0), gap: Math.round(only(S, { fn: 'gini' }) * 100), rich: Math.round(S.money.yara / S.groups.at(-1).n), homeless: H.filter(h => h.home == null).length, places: S.policy.oldplaces || 0, allot: S.policy.allot, land: S.lots.filter(l => l.land && l.on).length, suburb: H.filter(h => h.home != null && S.lots[h.home].land).length, trams: S.tram ? 1 + Object.keys(S.lines || {}).length : 0, open: new Set(S.lots.filter(l => l.land && l.kind !== 'taken').map(l => l.d)).size, state: H.filter(h => h.care === 1).length, private: H.filter(h => h.care === 2).length, family: H.filter(h => h.with).length, nest: Math.round((S.money.nest || 0) / 1000), barred: H.filter(h => h.barred).length, owe: H.filter(h => h.owes).length, unhappy: H.filter(h => h.trust < 24).length, trust: mean(H, h => h.trust), office: S.foe.power ? 'foe' : 'you' });
};
const S = side === 'plan' ? (await js('tools/planner.mjs')).adaptPlan(seed + luck, makeTown(seed), 'normal', watch, +terms) : (await js('tools/recipes.mjs')).adapt(seed + luck, makeTown(seed), watch, 'normal', +terms);
console.log(JSON.stringify({ side, town: +town, mode, pin: process.env.COMMCAP_PIN || '', slump: process.env.COMMCAP_SLUMP || '', votes: S.past.map(p => p.votes + (p.foe ? 'F' : '') + (p.rising ? '!' : '')), evicted, families: families.size, lost, seconds: Math.round((performance.now() - t) / 1000), said, rows, track }));
