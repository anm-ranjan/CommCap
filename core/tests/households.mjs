// Splits the groups into households and plays on. All totals must match, and the households must not change the game.
// Usage: node core/tests/households.mjs native|wasm [first town] [number of towns]
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = f => new URL(f, import.meta.url), js = f => import(here('../../commcap-town/js/' + f).href);
const R = await js('rules.js'), { makeTown } = await js('town.js'), { SEEDS } = await js('seeds.js');
const how = process.argv[2] || 'native', first = +process.argv[3] || 0, many = +process.argv[4] || 1, YEARS = 32;
const core = how === 'wasm' && (await (await import(here('../build/commcap.mjs').href)).default());
const ask = (state, calls) => {
  const input = JSON.stringify({ state, calls }), out = core ? core.ccall('commcap_run', 'string', ['string'], [input]) : spawnSync(fileURLToPath(here('../build/commcap-native')), { input: input + '\n', maxBuffer: 2 ** 30, encoding: 'utf8' }).stdout;
  const r = JSON.parse(out);
  if (r.error) throw new Error(r.error);
  return r;
};
let dice = 99; const roll = n => (dice = (Math.imul(dice, 1103515245) + 12345) >>> 0, Math.floor((dice / 4294967296) * n)), one = (...l) => l[roll(l.length)];
const sum = (l, f) => l.reduce((t, x) => t + f(x), 0);
/** The same totals once more, counted here and not in the core */
function count(S) {
  const bad = [], H = S.households.list;
  for (const g of S.groups) {
    const own = H.filter(h => h.group === g.id), is = (what, a, b) => a !== b && bad.push(`${g.id} ${what}: ${a} instead of ${b}`);
    is('households', own.length, g.n); is('savings', sum(own, h => h.savings), S.money[g.id]); is('characters', own.filter(h => h.speaks).length, 1);
    is('idle', own.filter(h => h.job === 'idle').length, Math.min(g.out, g.n - g.moved)); is('moved', own.filter(h => ['factory', 'service', 'other'].includes(h.job)).length, g.moved);
    g.kids.forEach((n, age) => is(`children of ${age}`, sum(own, h => h.kids.filter(a => a === age).length), n));
  }
  return bad;
}
let faults = [], weeks = 0, splits = 0, saves = 0, retired = 0, stayed = 0, most = 0, bytes = 0; const jobs = {}, t = performance.now();
for (const side of ['market', 'plan']) for (const seed of SEEDS.slice(first, first + many)) {
  const { town, ...open } = R.newGame(makeTown(seed), seed, 'normal', side), where = y => `${side} seed ${seed} year ${y}`;
  let S = JSON.parse(JSON.stringify(open)), old = null; // S without households, old the same game with them
  for (let y = 0; y < YEARS; y++) {
    if (!old || y % 8 === 3) { old = ask(S, [{ fn: 'split' }]).state; splits++; const bad = count(old); if (bad.length) faults.push(`${where(y)} split: ${bad.join(', ')}`); }
    const calls = []; let last = -1;
    if (S.over) calls.push({ fn: 'do', a: { t: 'continue' }, foe: false }, { fn: 'mismatches' });
    for (let w = 0; w < 48; w++) {
      if (roll(6) === 0) calls.push({ fn: 'do', foe: false, a: one({ t: 'answer', id: one('wave', 'fever', 'drought', 'strike', 'breadline', 'boats'), v: roll(3) }, { t: 'build', plan: one('flats', 'clinic', 'school', 'park', 'bridge', 'looms', 'power'), bid: side === 'plan' ? 'state' : 'solid', d: one('harbour', 'old', 'quarry') }, { t: side === 'plan' ? 'found' : 'invite', k: one('cannery', 'furniture', 'appliances'), pull: 'free' }, { t: 'policy', k: 'pension', v: 100 + roll(40) }) }, { fn: 'mismatches' });
      calls.push({ fn: 'step' }, { fn: 'mismatches' }); weeks++;
    }
    const a = ask(S, calls.filter(c => c.fn !== 'mismatches')).state, b = ask(old, calls);
    b.results.forEach((r, i) => { if (calls[i].fn === 'mismatches' && r.length && last < 0) { last = i; faults.push(`${where(y)} call ${i} after ${JSON.stringify(calls[i - 1])}: ${r.slice(0, 5).join(', ')}`); } });
    const { households, ...rest } = b.state;
    if (JSON.stringify(rest) !== JSON.stringify(a)) faults.push(`${where(y)}: the households changed the game`);
    const bad = count(b.state); if (bad.length) faults.push(`${where(y)}: ${bad.slice(0, 5).join(', ')}`);
    const before = new Map(old.households.list.map(h => [h.id, h]));
    for (const h of households.list) { jobs[h.job] = (jobs[h.job] || 0) + 1; const was = before.get(h.id); if (was) stayed++; if (was && was.group !== h.group) retired++; most = Math.max(most, h.kids.length); }
    bytes = Math.max(bytes, JSON.stringify(households).length); S = a; old = b.state;
    if (S.over?.rising || (S.over && S.term > 3)) break;
  }
}
// Games saved in stage 2 are split when they are loaded, and played on for two years
if (!first) for (const side of ['market', 'plan']) {
  const { town, ...S } = R.migrate(JSON.parse(readFileSync(here(`../../commcap-town/tools/saves/stage2-${side}.json`)))), calls = Array.from({ length: 96 }, () => [{ fn: 'step' }, { fn: 'mismatches' }]).flat();
  const r = ask(S, [{ fn: 'split' }, { fn: 'mismatches' }, ...calls]), bad = [...r.results.flatMap(x => x || []), ...count(r.state)]; saves++;
  if (bad.length || r.state.week <= S.week) faults.push(`stage 2 save, ${side}: ${bad.slice(0, 5).join(', ')}`);
}
console.log(`${faults.length ? 'FAIL' : 'ok  '} ${how}: ${weeks} weeks, ${splits} splits, ${saves} old saves, ${faults.length} faults, ${((performance.now() - t) / weeks).toFixed(2)} ms a week for both games`, JSON.stringify({ stayed, retired, most, kilobytes: Math.round(bytes / 1000), jobs }));
for (const f of faults.slice(0, 8)) console.log('    ', f.slice(0, 400));
process.exit(faults.length ? 1 : 0);
