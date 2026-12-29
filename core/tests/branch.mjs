// One town, one history, several answers to the same slump. The careful player reaches week 456 once and is saved. Every answer then goes on from that week, so that the towns do not differ before it begins.
// COMMCAP_PIN holds settings from the branch on, COMMCAP_SLUMP=456:528 forces the slump. Capitalist side. Prints one JSON line.
// Usage: node core/tests/branch.mjs wasm open|go [town] <file with the saved town> [last week]
import { register } from 'node:module';
import { writeFileSync } from 'node:fs';
const [how = 'wasm', what = 'open', town = '0', file, end = '624'] = process.argv.slice(2), START = 456;
process.env.COMMCAP_CORE = how; process.env.COMMCAP_HOUSES = '1'; if (what === 'go') process.env.COMMCAP_FROM = file; process.argv.length = 2;
register('./player/hooks.mjs', import.meta.url);
const js = f => import(new URL('../../commcap-town/' + f, import.meta.url).href), { makeTown } = await js('js/town.js'), { SEEDS } = await js('js/seeds.js'), { only } = await import('./player/core.mjs');
const [from, to] = (process.env.COMMCAP_SLUMP || '0:0').split(':').map(Number), seed = SEEDS[+town], track = [], worst = {};
const watch = S => {
  if (what === 'open') { if (S.week === START) { writeFileSync(file, JSON.stringify(S)); process.exit(0); } return; }
  if (S.week >= from && S.week < to) { S.mill.jobs = Math.min(S.mill.jobs, 4); S.portJobs = Math.min(S.portJobs, 12); }
  const H = S.households.list, pct = f => (100 * H.filter(f).length) / H.length, now = { idle: pct(h => h.job === 'idle'), worn: pct(h => h.worn > 25), theft: Math.max(...S.stores.list.map(x => x.theft || 0)) };
  for (const k in now) worst[k] = Math.max(worst[k] || 0, +now[k].toFixed(3));
  if (S.week % 12 === 0) track.push([S.week, only(S, { fn: 'votes' }), Math.round(S.money.state), S.townJobs || 0, S.policy.patrol || 0, Object.keys(S.centre || {}).length]);
  if (S.week >= +end) { console.log(JSON.stringify({ town: +town, pin: process.env.COMMCAP_PIN || '', slump: process.env.COMMCAP_SLUMP || '', worst, foe: !!S.foe.power, track })); process.exit(0); }
};
(await js('tools/recipes.mjs')).adapt(seed, makeTown(seed), watch, 'normal', 2);
