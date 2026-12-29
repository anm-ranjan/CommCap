// Pensioners who can no longer pay for a home, capitalist side. The pension falls to a level for three years and then goes back to 100. Then flats stand on every free plot, so that there are homes to go back to.
// They must not all go in the same week, whoever lives with family is fed and housed there, everybody who minds has a remedy, and with a good pension they get homes of their own again.
// Usage: node core/tests/oldage.mjs native|wasm [first town] [number of towns] [pension]
process.env.COMMCAP_CORE = process.argv[2] || 'native';
const { ask } = await import('./player/core.mjs'), js = f => import(new URL('../../commcap-town/js/' + f, import.meta.url).href);
const R = await js('rules.js'), { makeTown, roadMap } = await js('town.js'), { SEEDS } = await js('seeds.js');
const first = +process.argv[3] || 0, many = +process.argv[4] || 1, pension = +process.argv[5] || 50, faults = [], rows = [], check = (ok, text) => ok || faults.push(text);
const START = 24, END = START + 144, QUIET = END + 96;
for (const seed of SEEDS.slice(first, first + many)) {
  const { town, ...open } = R.newGame(makeTown(seed), seed, 'calm', 'market'), where = `seed ${seed}`, row = { seed, pension, flats: 0, in: 0, out: 0, evicted: 0, others: 0, week: 0, live: 0, end: 0, homeless: 0, trust: 0, asked: 0 };
  let S = ask({ ...open, map: roadMap(makeTown(seed)) }, [{ fn: 'split' }]).state;
  while (S.week < QUIET) {
    if (S.over) S = ask(S, [{ fn: 'do', a: { t: 'continue' }, foe: false }]).state; if (S.foe.power) S.foe.power = false;
    S.policy.pension = S.week >= START && S.week < END ? pension : 100; S.money.state = Math.max(S.money.state, 5000);
    if (S.week === END) for (const l of S.lots) if (l.kind === 'flats' && !l.on) l.on = S.week;
    const was = new Map(S.households.list.map(h => [h.id, h])), r = ask(S, [...(S.ask ? [{ fn: 'do', a: { t: 'answer', id: S.ask.id, v: 0 }, foe: false }] : []), { fn: 'step' }, { fn: 'mismatches' }]); S = r.state;
    if (r.results.at(-1).length) faults.push(`${where} week ${S.week}: ${r.results.at(-1)[0]}`);
    const H = S.households.list, old = H.filter(h => h.group === 'tomas'); let went = 0;
    for (const h of H) { const o = was.get(h.id); if (!o) continue; if (h.with && !o.with) row.in++, went++; if (!h.with && o.with) row.out++; if ((h.barred || 0) > (o.barred || 0)) { h.group === 'tomas' ? (row.evicted++, went++) : row.others++; } }
    row.week = Math.max(row.week, +(went / old.length).toFixed(2)); const live = old.filter(h => h.with).length / old.length;
    if (S.week === END) row.live = +live.toFixed(2), row.homeless = +(old.filter(h => h.home == null).length / old.length).toFixed(2), row.trust = Math.round(S.groups.find(g => g.id === 'tomas').trust); row.end = +live.toFixed(2); row.flats = S.lots.filter(l => l.kind === 'flats' && l.on).length;
    if (S.week % 24) continue;
    const who = H.filter(h => h.with || h.guest).slice(0, 20), all = ask(S, who.map(h => ({ fn: 'needs', house: h.id }))).results, todo = who.map((h, i) => [h, all[i].list.find(n => n.parts.some(p => p.why === (h.with ? 'withkin' : 'lodger')))]);
    for (const [h, n] of todo) check(n, `${where} week ${S.week}: household ${h.id} does not mind`);
    const ok = todo.filter(x => x[1]); if (ok.length) ask(S, ok.map(([h, n]) => ({ fn: 'remedies', house: h.id, only: n.k }))).results.forEach((r, i) => { row.asked++; check(r.some(x => !x.no), `${where} week ${S.week}: household ${ok[i][0].id} has no remedy`); });
  }
  check(row.week <= 0.25, `${where}: ${row.week * 100}% of the pensioners lost their homes in one week`); if (pension <= 50) check(row.in > 0, `${where}: nobody moved in with family`);
  if (row.live > 0.1) check(row.end < row.live * 0.6, `${where}: they stay with family although the pension is good again: ${row.live} and ${row.end}`);
  rows.push(row);
}
console.log(`${faults.length ? 'FAIL' : 'ok  '} ${process.env.COMMCAP_CORE}: ${rows.length} towns, ${faults.length} faults`);
for (const r of rows) console.log('    ', JSON.stringify(r)); for (const f of faults.slice(0, 8)) console.log('    ', f.slice(0, 300));
process.exit(faults.length ? 1 : 0);
