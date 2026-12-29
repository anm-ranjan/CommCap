// A slump forced on purpose, capitalist side: the mill and the harbour send people home for a year and a half. Families are worn down, goods are stolen and shutters close.
// Everybody who minds must have a remedy that can be used now, all numbers stay within their limits, and the town must recover without any help. How it does is an average of the last two years, because an abandoned town goes up and down.
// Usage: node core/tests/street.mjs native|wasm [first town] [number of towns]
process.env.COMMCAP_CORE = process.argv[2] || 'native';
const { ask } = await import('./player/core.mjs'), js = f => import(new URL('../../commcap-town/js/' + f, import.meta.url).href);
const R = await js('rules.js'), { makeTown, roadMap } = await js('town.js'), { SEEDS } = await js('seeds.js');
const first = +process.argv[3] || 0, many = +process.argv[4] || 1, faults = [], rows = [], check = (ok, text) => ok || faults.push(text), MINDED = ['unsafe', 'shutters', 'drink', 'ignored'];
const START = 24, END = START + 72, QUIET = END + 192;
for (const seed of SEEDS.slice(first, first + many)) {
  const { town, ...open } = R.newGame(makeTown(seed), seed, 'calm', 'market'), where = `seed ${seed}`, row = { seed, out: 0, worn: 0, theft: 0, shut: 0, asked: 0, without: 0 };
  let S = ask({ ...open, map: roadMap(makeTown(seed)) }, [{ fn: 'split' }]).state;
  while (S.week < QUIET) {
    if (S.over) S = ask(S, [{ fn: 'do', a: { t: 'continue' }, foe: false }]).state; if (S.foe.power) S.foe.power = false;
    if (S.week >= START && S.week < END) { S.mill.jobs = Math.min(S.mill.jobs, 4); S.portJobs = Math.min(S.portJobs, 12); }
    const calls = [...(S.ask ? [{ fn: 'do', a: { t: 'answer', id: S.ask.id, v: 0 }, foe: false }] : []), { fn: 'step' }, { fn: 'mismatches' }], r = ask(S, calls), was = S; S = r.state;
    if (r.results.at(-1).length) faults.push(`${where} week ${S.week}: ${r.results.at(-1)[0]}`);
    const shops = S.stores.list.filter(x => x.shelves), H = S.households.list, share = f => (100 * H.filter(f).length) / H.length, top = k => Math.max(...shops.map(x => x[k] || 0));
    for (const x of shops) { const o = was.stores.list.find(y => y.lot === x.lot); check(Math.abs((x.theft || 0) - (o.theft || 0)) < 0.061 && Math.abs((x.shut || 0) - (o.shut || 0)) < 0.016, `${where} week ${S.week}: theft or shutters jump`); }
    row.out = Math.max(row.out, share(h => h.job === 'idle')); row.worn = Math.max(row.worn, share(h => h.worn > 25)); row.theft = Math.max(row.theft, top('theft')); row.shut = Math.max(row.shut, top('shut'));
    row.end = { out: share(h => h.job === 'idle'), worn: share(h => h.worn > 25), theft: top('theft'), shut: top('shut') };
    if (S.week > QUIET - 96) { const L = (row.last ??= [0, 0, 0]); [row.end.out, row.end.worn, row.end.theft].forEach((x, i) => (L[i] += x / 96)); }
    if (S.week % 24) continue;
    const who = H.filter((h, i) => i % 5 === 0), all = ask(S, who.map(h => ({ fn: 'needs', house: h.id }))).results, todo = who.flatMap((h, i) => all[i].list.filter(n => n.parts.some(p => MINDED.includes(p.why))).map(n => [h, n]));
    if (todo.length) ask(S, todo.map(([h, n]) => ({ fn: 'remedies', house: h.id, only: n.k }))).results.forEach((r, i) => { row.asked++; if (!r.some(x => !x.no)) row.without++, check(row.without > 1, `${where} week ${S.week}: household ${todo[i][0].id} has no remedy for ${todo[i][1].parts.map(p => p.why)}`); });
  }
  check(row.worn > 5, `${where}: the slump wore nobody down`); check(row.theft > 0.2 && row.shut > 0.08, `${where}: the street did not notice: theft ${row.theft}, shutters ${row.shut}`);
  check(row.last[0] < row.out / 2 && row.last[1] < row.worn * 0.6 && row.last[2] < row.theft * 0.9, `${where}: the town did not recover, on average over the last two years`); check(row.asked > 20, `${where}: hardly anybody minds`);
  rows.push(row);
}
console.log(`${faults.length ? 'FAIL' : 'ok  '} ${process.env.COMMCAP_CORE}: ${rows.length} towns, ${faults.length} faults`);
for (const r of rows) console.log('    ', JSON.stringify(r, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
for (const f of faults.slice(0, 8)) console.log('    ', f.slice(0, 300));
process.exit(faults.length ? 1 : 0);
