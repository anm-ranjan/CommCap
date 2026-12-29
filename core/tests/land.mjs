// New land at the edge: the same town with it (opened in year 3) and without it. Nobody governs otherwise.
// Its plots are closed before, old plots keep their numbers, houses go up by themselves, money adds up, homes there are cheaper and further away, and an old save can open land, too.
// Usage: node core/tests/land.mjs native|wasm market|plan [first town] [number of towns] [weeks]
process.env.COMMCAP_CORE = process.argv[2] || 'native';
const { ask } = await import('./player/core.mjs'), js = f => import(new URL('../../commcap-town/js/' + f, import.meta.url).href);
const R = await js('rules.js'), { makeTown, roadMap } = await js('town.js'), { SEEDS } = await js('seeds.js');
const side = process.argv[3] || 'market', first = +process.argv[4] || 0, many = +process.argv[5] || 1, weeks = +process.argv[6] || 480, faults = [], check = (ok, text) => ok || faults.push(text), mean = l => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0), OPEN = 120;
for (const seed of SEEDS.slice(first, first + many)) {
  const T = makeTown(seed), { town, ...open } = R.newGame(T, seed, 'calm', side), base = ask({ ...open, map: roadMap(T) }, [{ fn: 'split' }]).state, areas = Object.keys(T.land), plots = T.lots.filter(b => b.land);
  check(areas.length > 0, `seed ${seed}: no land`); check(base.lots.every(l => !l.land || (l.kind === 'taken' && l.as && !l.on)), `seed ${seed}: land is open at the start`);
  for (const d of ['harbour', 'old', 'quarry']) { const no = ask(base, [{ fn: 'block', plan: 'land', d }]).results[0]; check(areas.includes(d) ? !no : no, `seed ${seed} ${d}: ${no}`); }
  const run = land => {
    let S = structuredClone(base), waited = {}, orders = 0, before = null; const sum = { homeless: 0, way: 0, approval: 0, n: 0 };
    for (let last = -1, stuck = 0; S.week < weeks && stuck < 4; ) {
      stuck = S.week === last ? stuck + 1 : 0; last = S.week; if (S.over) S = ask(S, [{ fn: 'do', a: { t: 'continue' }, foe: false }]).state;
      S.foe.power = false; S.over2 = 0; if (S.money.state < 9000) { S.money.abroad -= 9000 - S.money.state; S.money.state = 9000; }
      const calls = S.ask ? [{ fn: 'do', a: { t: 'answer', id: S.ask.id, v: 0 }, foe: false }] : [];
      if (S.goods.timber < 40) calls.push({ fn: 'do', a: { t: 'buy', g: 'timber', n: 10 }, foe: false }); // without imported timber nobody builds, in the old streets either
      if (land && S.week === OPEN && !orders) { before = S.lots.map(l => l.kind); for (const d of areas) calls.push({ fn: 'do', a: { t: 'build', plan: 'land', bid: side === 'plan' ? 'state' : 'solid', d }, foe: false }), orders++; }
      const r = ask(S, [...calls, { fn: 'step' }, { fn: 'mismatches' }, ...areas.map(d => ({ fn: 'land', d }))]); S = r.state;
      const bad = r.results.at(-1 - areas.length); if (bad.length) faults.push(`seed ${seed} week ${S.week}: ${bad[0]}`); if (R.audit(S).length) faults.push(`seed ${seed} week ${S.week}: ${R.audit(S)[0]}`);
      if (land) areas.forEach((d, i) => { const x = r.results.at(i - areas.length); if (x.open) { const k = x.why || 'building'; waited[k] = (waited[k] || 0) + 1; } });
      if (S.week > OPEN + 96 && S.week % 24 === 0) { const H = S.households.list; sum.n++; sum.homeless += H.filter(h => h.home == null).length; sum.approval += R.approval(S); sum.way += mean(ask(S, H.map(h => ({ fn: 'needs', house: h.id }))).results.map(x => x.list.flatMap(n => n.parts).find(p => p.why === 'waywork')?.loss ?? 0)); }
    }
    check(S.week >= weeks, `seed ${seed}: stands still in week ${S.week}`);
    if (land) { check(S.lots.every((l, i) => l.land || l.kind === before[i]), `seed ${seed}: an old plot changed`); check(!S.lots.some(l => l.as), `seed ${seed}: land is still closed: ${S.projects.map(p => p.plan + ' ' + p.wait)}`); check(S.households.list.some(h => h.home != null && S.lots[h.home].land), `seed ${seed}: nobody lives on the new land`); }
    for (const k of ['homeless', 'way', 'approval']) sum[k] = +(sum[k] / sum.n).toFixed(1);
    const on = S.lots.filter(l => l.land && l.on), rent = l => S.rent[l.d] * (l.worth ?? 1), home = l => ['cottage', 'flats'].includes(l.kind), live = S.households.list.filter(h => h.home != null && S.lots[h.home].land);
    return { ...sum, pop: R.population(S), homes: R.homes(S), built: on.reduce((o, l) => ((o[l.kind] = (o[l.kind] || 0) + 1), o), {}), living: live.length, ...(side === 'market' && on.length && { rentNew: +mean(on.filter(home).map(rent)).toFixed(1), rentOld: +mean(on.filter(home).map(x => mean(S.lots.filter(l => l.on && !l.land && home(l) && l.d === x.d).map(rent)))).toFixed(1) /* each new home against the old ones of its own district */ }), waited };
  };
  const without = run(false), withLand = run(true); check(withLand.homes >= without.homes, `seed ${seed}: fewer homes with land: ${withLand.homes} and ${without.homes}`);
  if (withLand.rentNew) check(withLand.rentNew < withLand.rentOld * 1.03, `seed ${seed}: new land is dearer than the old streets: ${withLand.rentNew} and ${withLand.rentOld}`);
  console.log(`seed ${seed} ${side} ${areas} ${plots.length} plots`); for (const [k, { n, ...x }] of [['without', without], ['with', withLand]]) console.log('    ', k, JSON.stringify(x));
}
// An old save gets the plots, closed, and keeps its houses. Both files are from town 7, whatever number they name.
if (!first) {
  const Core = await js('core.js'), { readFileSync } = await import('node:fs'); await Core.ready;
  const old = JSON.parse(readFileSync(new URL(`../../commcap-town/tools/saves/stage2-${side}.json`, import.meta.url))), T = makeTown(7), was = old.lots.filter(l => l.on).map(l => l.id), S = Core.migrate(structuredClone(old), T);
  check(S.lots.length === T.lots.length && S.lots.every((l, i) => l.id === i), 'old save: plots are missing'); check(was.every(id => S.lots[id].on), 'old save: a house is gone'); check(S.map.lots.length === S.lots.length, 'old save: no streets to the new land');
  const d = Object.keys(T.land).find(d => S.lots.some(l => l.as && l.d === d)); S.money.state = 20000; S.goods.timber += 0; const no = d ? Core.act(S, { t: 'build', plan: 'land', bid: side === 'plan' ? 'state' : 'solid', d }) : 'no land'; check(!no, `old save: ${no}`);
  for (let i = 0; i < 12; i++) Core.step(S); console.log('     old save:', d, S.projects.map(p => `${p.plan} ${p.done.toFixed(1)}`).join());
}
console.log(`${faults.length ? 'FAIL' : 'ok  '} ${process.env.COMMCAP_CORE} ${side}: ${faults.length} faults`); for (const f of faults.slice(0, 6)) console.log('    ', f.slice(0, 300)); process.exit(faults.length ? 1 : 0);
