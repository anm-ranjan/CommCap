// The communist side of joblessness: machines at the mill and the farm break down again and again for a year and a half. People stand around, drink more and are worn down, and it passes once the machines run.
// Everybody who minds must have a remedy that can be used now. Three towns are played alike except for the price of spirits: a cheap price must lead to more drinking, and neither a very low nor a very high one may earn the most.
// Usage: node core/tests/spirits.mjs native|wasm [first town] [number of towns]
process.env.COMMCAP_CORE = process.argv[2] || 'native';
const { ask } = await import('./player/core.mjs'), js = f => import(new URL('../../commcap-town/js/' + f, import.meta.url).href);
const R = await js('rules.js'), { makeTown, roadMap } = await js('town.js'), { SEEDS } = await js('seeds.js');
const first = +process.argv[3] || 0, many = +process.argv[4] || 1, faults = [], rows = [], check = (ok, text) => ok || faults.push(text), MINDED = ['drink', 'standstill', 'dearspirits'];
const START = 24, END = START + 72, QUIET = END + 144;
for (const seed of SEEDS.slice(first, first + many)) {
  const { town, ...open } = R.newGame(makeTown(seed), seed, 'calm', 'plan'), made = {};
  for (const price of [3, 8, 20]) {
    const where = `seed ${seed}, price ${price}`, row = (made[price] = { seed, price, before: 0, still: 0, worn: 0, sold: 0, asked: 0, without: 0 });
    let S = ask({ ...open, map: roadMap(makeTown(seed)) }, [{ fn: 'split' }]).state; S.policy.spirits = price;
    while (S.week < QUIET) {
      if (S.over) S = ask(S, [{ fn: 'do', a: { t: 'continue' }, foe: false }]).state; if (S.over) { faults.push(`${where}: the game ended in week ${S.week}`); break; } S.over2 = 0; if (S.foe.power) S.foe.power = false;
      if (S.week >= START && S.week < END && S.week % 10 < 7) for (const k of ['mill', 'farm']) S.jam[k] = 2;
      if (S.week >= END) for (const k in S.wear) S.wear[k] = Math.max(S.wear[k], 90); // somebody looks after the machines from here on
      const was = S, r = ask(S, [...(S.ask ? [{ fn: 'do', a: { t: 'answer', id: S.ask.id, v: 0 }, foe: false }] : []), { fn: 'step' }, { fn: 'mismatches' }]); S = r.state;
      if (r.results.at(-1).length) faults.push(`${where} week ${S.week}: ${r.results.at(-1)[0]}`);
      const H = S.households.list, mean = H.reduce((a, h) => a + (h.worn || 0), 0) / H.length, still = Math.max(S.still.mill?.[0] || 0, S.still.farm?.[0] || 0);
      for (const k in S.still) check(S.still[k][0] >= 0 && S.still[k][0] <= 1 && Math.abs(S.still[k][0] - (was.still?.[k]?.[0] || 0)) < 0.26, `${where} week ${S.week}: the idle hours at ${k} jump`);
      row.sold += S.stat.weeks.at(-1)['Spirits sold'] || 0; if (S.week === START) row.before = mean; if (S.week <= END) row.still = Math.max(row.still, still); if (S.week === END) row.worn = mean; row.end = { still, worn: mean };
      if (S.week % 24) continue;
      const who = H.filter((h, i) => i % 5 === 0), all = ask(S, who.map(h => ({ fn: 'needs', house: h.id }))).results, todo = who.flatMap((h, i) => all[i].list.filter(n => n.parts.some(p => MINDED.includes(p.why))).map(n => [h, n]));
      if (todo.length) ask(S, todo.map(([h, n]) => ({ fn: 'remedies', house: h.id, only: n.k }))).results.forEach((r, i) => { row.asked++; if (!r.some(x => !x.no)) row.without++, faults.push(`${where} week ${S.week}: household ${todo[i][0].id} has no remedy for ${todo[i][1].parts.map(p => p.why)}`); });
    }
    check(row.still > 0.3, `${where}: broken machines, but hardly any idle hours: ${row.still}`); check(row.end.still < row.still / 2, `${where}: people still stand around: ${row.end.still}`); check(row.asked > 10, `${where}: hardly anybody minds`);
    rows.push(row);
  }
  check(made[8].worn > made[8].before + 1, `seed ${seed}: standing around wore nobody down`); check(made[3].worn > made[8].worn && made[8].worn > made[20].worn, `seed ${seed}: the price does not change how much is drunk`);
  check(made[8].sold > made[3].sold && made[8].sold > made[20].sold, `seed ${seed}: an extreme price earns the most`);
}
console.log(`${faults.length ? 'FAIL' : 'ok  '} ${process.env.COMMCAP_CORE}: ${rows.length} games, ${faults.length} faults`);
for (const r of rows) console.log('    ', JSON.stringify(r, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
for (const f of faults.slice(0, 8)) console.log('    ', f.slice(0, 300));
process.exit(faults.length ? 1 : 0);
