// Splits the groups into households and plays on. All totals must match, everybody has the right home and place of work, and the households must not change the game.
// Usage: node core/tests/households.mjs native|wasm [first town] [number of towns]
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = f => new URL(f, import.meta.url), js = f => import(here('../../commcap-town/js/' + f).href);
const R = await js('rules.js'), { makeTown, roadMap } = await js('town.js'), { network } = await js('life.js'), { SEEDS } = await js('seeds.js');
const how = process.argv[2] || 'native', first = +process.argv[3] || 0, many = +process.argv[4] || 1, YEARS = 32;
const core = how === 'wasm' && (await (await import(here('../build/commcap.mjs').href)).default());
const ask = (state, calls) => {
  const input = JSON.stringify({ state, calls }), out = core ? core.ccall('commcap_run', 'string', ['string'], [input]) : spawnSync(fileURLToPath(here('../build/commcap-native')), { input: input + '\n', maxBuffer: 2 ** 30, encoding: 'utf8' }).stdout;
  const r = JSON.parse(out);
  if (r.error) throw new Error(r.error);
  return r;
};
let dice = 99; const roll = n => (dice = (Math.imul(dice, 1103515245) + 12345) >>> 0, Math.floor((dice / 4294967296) * n)), one = (...l) => l[roll(l.length)];
/** Every way must be as long as the path search says that moves the figures on the screen */
const full = {};
function roads(town, state, where) {
  const net = network(town), node = l => net.ids[l.road][l.at], pairs = Array.from({ length: 300 }, () => [one(...town.lots), one(...town.lots)]);
  const r = ask(state, pairs.map(([a, b]) => ({ fn: 'ways', from: a.id, to: b.id }))).results; ways += r.length;
  const bad = pairs.filter(([a, b], i) => net.field(node(b), true)[node(a)] !== r[i][0]).length, across = pairs.filter(([a, b], i) => (a.district === 'quarry') !== (b.district === 'quarry') !== r[i][2] > 0).length;
  // The part on the two main roads, which a tram covers, counted step by step
  const main = (a, b) => { const d = net.field(node(b), true); let at = node(a), n = 0; while (d[at]) { const to = net.near[at].find(k => d[k] === d[at] - 1); if (net.road[at] < 2 && net.road[to] < 2) n++; at = to; } return n; };
  const tram = pairs.filter(([a, b], i) => main(a, b) !== r[i][1]).length; if (tram) faults.push(`${where}: ${tram} ways have the wrong part for the tram`);
  if (bad || across) faults.push(`${where}: ${bad} ways have the wrong length, ${across} the wrong side of the river`);
}
const tally = {}, note = (side, k, v) => { const t = ((tally[side] ??= {})[k] ??= [0, 0]); t[0] += v; t[1]++; };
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
  const homes = {}, tents = {}, KINDS = { kiln: ['kiln'], farm: ['farm'], mill: ['mill'], owner: ['mill'], shop: ['shop'], service: ['shop'], port: ['harbour'], clinic: ['clinic'], school: ['school', 'vocational'] };
  for (const h of H) {
    if (h.home != null) homes[h.home] = (homes[h.home] || 0) + 1; if (h.camp) tents[h.camp] = (tents[h.camp] || 0) + 1;
    const l = S.lots[h.at], f = S.firms.find(f => f.k === h.work);
    if (h.at != null && h.work !== 'build' && !(l.on && (f ? f.lot === l.id : KINDS[h.work]?.includes(l.kind)))) bad.push(`household ${h.id} works as ${h.work} in a ${l.kind}`);
  }
  for (const id in homes) { const l = S.lots[id], most = !l.on ? 0 : l.kind === 'cottage' ? R.RULES.perHome : l.kind === 'flats' ? R.RULES.perFlats * (1 + (l.up || 0)) : 0; if (homes[id] > most) bad.push(`lot ${id} (${l.kind}) holds ${homes[id]} instead of ${most}`); if (homes[id] === most) full[l.kind] = (full[l.kind] || 0) + 1; }
  for (const d in tents) if (tents[d] > (S.camp[d] > 0 ? 40 : 0)) bad.push(`${tents[d]} families in tents in ${d}`);
  return bad;
}
let faults = [], weeks = 0, splits = 0, saves = 0, retired = 0, stayed = 0, most = 0, bytes = 0; const jobs = {}, t = performance.now(); let ways = 0;
for (const side of ['market', 'plan']) for (const seed of SEEDS.slice(first, first + many)) {
  const { town, ...open } = R.newGame(makeTown(seed), seed, 'normal', side), map = roadMap(makeTown(seed)), where = y => `${side} seed ${seed} year ${y}`;
  let S = JSON.parse(JSON.stringify({ ...open, map })), old = null; // S without households, old the same game with them
  roads(makeTown(seed), S, where(0));
  for (let y = 0; y < YEARS; y++) {
    if (!old || y % 8 === 3) { old = ask(S, [{ fn: 'split' }]).state; splits++; const bad = count(old); if (bad.length) faults.push(`${where(y)} split: ${bad.join(', ')}`); }
    const calls = []; let last = -1;
    if (S.over) calls.push({ fn: 'do', a: { t: 'continue' }, foe: false }, { fn: 'mismatches' });
    for (let w = 0; w < 48; w++) {
      if (roll(6) === 0) calls.push({ fn: 'do', foe: false, a: one({ t: 'answer', id: one('wave', 'fever', 'drought', 'strike', 'breadline', 'boats'), v: roll(3) }, { t: 'build', plan: one('flats', 'clinic', 'school', 'park', 'bridge', 'looms', 'power'), bid: side === 'plan' ? 'state' : 'solid', d: one('harbour', 'old', 'quarry') }, { t: side === 'plan' ? 'found' : 'invite', k: one('cannery', 'furniture', 'appliances'), pull: 'free' }, { t: 'policy', k: 'pension', v: 100 + roll(40) }, ...(side === 'plan' ? [1, 2, 3].map(() => ({ t: 'move', from: one('farm', 'mill', 'kiln', 'port', 'shop'), to: one('build', 'service', 'shop', 'farm', 'cannery', 'furniture', 'appliances'), n: 1 + roll(12) })) : [])) }, { fn: 'mismatches' });
      calls.push({ fn: 'step' }, { fn: 'mismatches' }); weeks++;
    }
    const a = ask(S, calls.filter(c => c.fn !== 'mismatches')).state, b = ask(old, calls);
    b.results.forEach((r, i) => { if (calls[i].fn === 'mismatches' && r.length && last < 0) { last = i; faults.push(`${where(y)} call ${i} after ${JSON.stringify(calls[i - 1])}: ${r.slice(0, 5).join(', ')}`); } });
    const { households, ...rest } = b.state;
    if (JSON.stringify(rest) !== JSON.stringify(a)) faults.push(`${where(y)}: the households changed the game`);
    const bad = count(b.state); if (bad.length) faults.push(`${where(y)}: ${bad.slice(0, 5).join(', ')}`);
    const now = ask(b.state, [{ fn: 'ways' }]).results[0], river = S.bridge.open ? 'bridge' : 'ferry';
    households.list.forEach((h, i) => { note(side, 'lives in another part of town %', h.home != null && S.lots[h.home].d !== { themba: 'quarry', palesa: 'quarry', baraka: 'quarry', amara: 'harbour', davi: 'harbour', jonah: 'harbour', yara: 'harbour' }[h.group] && !(S.lots[h.home].d === 'old' && ['ines', 'tomas', 'nandi', 'rosa', 'karel'].includes(h.group)) ? 100 : 0); note(side, 'homeless %', h.home == null && !h.camp ? 100 : 0); if (h.job === 'factory' && side === 'market') note(side, 'factory without a place %', h.work ? 0 : 100); if (now[i] != null) { note(side, `minutes, ${river}`, now[i]); note(side, `over 20 minutes %, ${river}`, now[i] > 20 ? 100 : 0); } });
    const before = new Map(old.households.list.map(h => [h.id, h]));
    for (const h of households.list) { jobs[h.job] = (jobs[h.job] || 0) + 1; const was = before.get(h.id); if (was) { stayed++; note(side, 'new home in a year %', was.home !== h.home ? 100 : 0); if (h.work !== 'build' && was.work === h.work) note(side, 'other building, same work in a year %', was.at !== h.at ? 100 : 0); if (side === 'plan') note(side, 'other work in a year %', was.work !== h.work && was.group === h.group ? 100 : 0); } if (was && was.group !== h.group) retired++; most = Math.max(most, h.kids.length); }
    bytes = Math.max(bytes, JSON.stringify(households).length); S = a; old = b.state;
    if (S.over?.rising || (S.over && S.term > 3)) break;
  }
}
// Games saved in stage 2, both in town 7, are split when they are loaded, and played on for two years
if (!first) for (const side of ['market', 'plan']) {
  const { town, ...S } = R.migrate(JSON.parse(readFileSync(here(`../../commcap-town/tools/saves/stage2-${side}.json`)))); S.map = roadMap(makeTown(7)); const calls = Array.from({ length: 96 }, () => [{ fn: 'step' }, { fn: 'mismatches' }]).flat();
  const r = ask(S, [{ fn: 'split' }, { fn: 'mismatches' }, ...calls]), bad = [...r.results.flatMap(x => x || []), ...count(r.state)]; saves++;
  if (bad.length || r.state.week <= S.week) faults.push(`stage 2 save, ${side}: ${bad.slice(0, 5).join(', ')}`);
}
console.log(`${faults.length ? 'FAIL' : 'ok  '} ${how}: ${weeks} weeks, ${splits} splits, ${saves} old saves, ${faults.length} faults, ${((performance.now() - t) / weeks).toFixed(2)} ms a week for both games`, JSON.stringify({ full, stayed, retired, most, kilobytes: Math.round(bytes / 1000), jobs }));
console.log(`     ${ways} ways measured`, JSON.stringify(Object.fromEntries(Object.entries(tally).map(([s, t]) => [s, Object.fromEntries(Object.entries(t).map(([k, [a, n]]) => [k, +(a / n).toFixed(1)]))])), null, 1));
for (const f of faults.slice(0, 8)) console.log('    ', f.slice(0, 400));
process.exit(faults.length ? 1 : 0);
