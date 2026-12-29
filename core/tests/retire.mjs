// Savings for old age and private homes, capitalist side: a whole game that nobody governs, with places in state-run homes on offer.
// No money appears or gets lost, no wealthy pensioner lives in a state-run home, private homes are used, and whoever runs out of money leaves them.
// Usage: node core/tests/retire.mjs native|wasm [first town] [number of towns] [weeks]
process.env.COMMCAP_CORE = process.argv[2] || 'native';
const { ask } = await import('./player/core.mjs'), js = f => import(new URL('../../commcap-town/js/' + f, import.meta.url).href);
const R = await js('rules.js'), { makeTown, roadMap } = await js('town.js'), { SEEDS } = await js('seeds.js');
const first = +process.argv[3] || 0, many = +process.argv[4] || 1, weeks = +process.argv[5] || 1200, faults = [], check = (ok, text) => ok || faults.push(text), mid = l => l.sort((a, b) => a - b)[l.length >> 1] ?? 0;
for (const seed of SEEDS.slice(first, first + many)) {
  const { town, ...open } = R.newGame(makeTown(seed), seed, 'calm', 'market'), where = `seed ${seed}`; let S = ask({ ...open, map: roadMap(makeTown(seed)) }, [{ fn: 'split' }]).state, most = 0, used = 0, out = 0, owners = 0;
  const sum = () => Object.values(S.money).reduce((a, b) => a + b, 0), extra = () => Math.max(0, 40 - ((24 * S.policy.pension) / 100) * S.part), rows = [];
  for (let last = -1, stuck = 0; S.week < weeks && stuck < 4; ) {
    stuck = S.week === last ? stuck + 1 : 0; last = S.week;
    if (S.over) S = ask(S, [{ fn: 'do', a: { t: 'continue' }, foe: false }]).state; S.foe.power = false; S.policy.oldplaces = 20; if (S.money.state < 5000) { S.money.abroad -= 5000 - S.money.state; S.money.state = 5000; }
    const was = new Map(S.households.list.map(h => [h.id, h])), r = ask(S, [...(S.ask ? [{ fn: 'do', a: { t: 'answer', id: S.ask.id, v: 0 }, foe: false }] : []), { fn: 'step' }, { fn: 'mismatches' }]), before = sum(); S = r.state;
    if (r.results.at(-1).length) faults.push(`${where} week ${S.week}: ${r.results.at(-1)[0]}`); check(sum() === before, `${where} week ${S.week}: money changed by ${sum() - before}`);
    const H = S.households.list, rich = H.filter(h => h.care === 2); most = Math.max(most, rich.length); used += rich.length;
    for (const h of H) { const o = was.get(h.id); if (!o) continue; if (o.care === 2 && h.care !== 2) out++; if (o.group === 'yara' && h.group === 'tomas') owners++; if (o.care !== 1 && h.care === 1) check(Math.min(o.savings + (o.nest || 0), h.savings + (h.nest || 0)) < extra() * 48 + 240, `${where} week ${S.week}: a wealthy pensioner went into a state-run home`); }
    if (S.week % 240 === 0) { const old = H.filter(h => h.group === 'tomas'); rows.push(`w${S.week} old ${old.length}, with money put aside ${old.filter(h => h.nest).length}: savings ${mid(old.map(h => h.savings))}, for old age ${mid(old.map(h => h.nest || 0))}, most ${Math.max(...old.map(h => h.nest || 0))}; private ${rich.length} state ${H.filter(h => h.care === 1).length} family ${H.filter(h => h.with).length}; workers' ${mid(H.filter(h => h.group !== 'tomas' && h.group !== 'yara').map(h => h.nest || 0))} purse ${S.money.nest} of ${S.groups.reduce((a, g) => a + S.money[g.id], 0)} jobless ${S.groups.reduce((a, g) => a + g.out, 0)}`); }
  }
  check(S.week >= weeks, `${where}: the game stands still in week ${S.week}`); check(most > 0, `${where}: private homes were never used`);
  console.log(`${where} private: most ${most}, on average ${(used / weeks).toFixed(1)}, left ${out}, owners retired ${owners}`); for (const r of rows) console.log('    ', r);
}
console.log(`${faults.length ? 'FAIL' : 'ok  '} ${process.env.COMMCAP_CORE}: ${faults.length} faults`); for (const f of faults.slice(0, 6)) console.log('    ', f.slice(0, 300)); process.exit(faults.length ? 1 : 0);
