// Rent by place, capitalist side: homes near the centre are dearer, and money decides more and more who lives there. Nobody governs this town.
// The average rent must stay what the district asks, nobody pays a rent that jumps, few families move in a month, and nobody gets lost.
// Usage: node core/tests/site.mjs native|wasm [first town] [number of towns] [weeks]
process.env.COMMCAP_CORE = process.argv[2] || 'native';
const { ask } = await import('./player/core.mjs'), js = f => import(new URL('../../commcap-town/js/' + f, import.meta.url).href);
const R = await js('rules.js'), { makeTown, roadMap } = await js('town.js'), { SEEDS } = await js('seeds.js');
const first = +process.argv[3] || 0, many = +process.argv[4] || 1, weeks = +process.argv[5] || 960, faults = [], check = (ok, text) => ok || faults.push(text), mean = l => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
for (const seed of SEEDS.slice(first, first + many)) {
  const T = makeTown(seed), { town, ...open } = R.newGame(T, seed, 'calm', 'market'), where = `seed ${seed}`, far = T.lots.map(l => Math.hypot(l.x - T.heart.old[0], l.z - T.heart.old[1])), rows = [];
  let S = ask({ ...open, map: roadMap(T) }, [{ fn: 'split' }]).state, moved = 0, lost = 0, old = 0, jump = 0, drift = 0, sorted = 0;
  const rent = (S, h) => S.rent[S.lots[h.home].d] * (S.lots[h.home].worth ?? 1);
  for (let last = -1, stuck = 0; S.week < weeks && stuck < 4; ) {
    stuck = S.week === last ? stuck + 1 : 0; last = S.week;
    if (S.over) S = ask(S, [{ fn: 'do', a: { t: 'continue' }, foe: false }]).state; S.foe.power = false; if (S.money.state < 5000) { S.money.abroad -= 5000 - S.money.state; S.money.state = 5000; }
    const was = new Map(S.households.list.map(h => [h.id, h])), before = S, r = ask(S, [...(S.ask ? [{ fn: 'do', a: { t: 'answer', id: S.ask.id, v: 0 }, foe: false }] : []), { fn: 'step' }, { fn: 'mismatches' }]); S = r.state;
    if (r.results.at(-1).length) faults.push(`${where} week ${S.week}: ${r.results.at(-1)[0]}`);
    const H = S.households.list; for (const h of H) { const o = was.get(h.id); if (!o) continue; if (o.home != null && h.home != null && o.home !== h.home) moved++; else if (h.home != null && o.home != null && S.lots[h.home].worth) jump = Math.max(jump, Math.abs(rent(S, h) / rent(before, o) - 1)); if ((h.barred || 0) > (o.barred || 0)) h.group === 'tomas' ? old++ : lost++; }
    const pays = H.filter(h => h.home != null && !h.with && !h.care); drift = Math.max(drift, S.week < 24 ? 0 : Math.abs(mean(pays.map(h => S.lots[h.home].worth ?? 1)) - 1));
    if (S.week % 240 === 0) {
      const list = pays.map(h => ({ d: far[h.home], m: h.savings + (h.nest || 0), r: rent(S, h), g: h.group })).sort((a, b) => a.d - b.d), q = Math.floor(list.length / 4), near = list.slice(0, q), out = list.slice(-q), rich = list.filter(x => !['baraka', 'tomas'].includes(x.g)).sort((a, b) => b.m - a.m), w = ask(S, H.map(h => ({ fn: 'needs', house: h.id }))).results.map(r => r.list.flatMap(n => n.parts).find(p => p.why === 'waywork')?.v.min ?? 0);
      sorted += mean(near.map(x => x.m)) > mean(out.map(x => x.m)) ? 1 : -1;
      rows.push(`w${S.week} rent near ${mean(near.map(x => x.r)).toFixed(1)} far ${mean(out.map(x => x.r)).toFixed(1)}; money near ${Math.round(mean(near.map(x => x.m)))} far ${Math.round(mean(out.map(x => x.m)))}; distance richest quarter without farmers and pensioners ${mean(rich.slice(0, q).map(x => x.d)).toFixed(0)} poorest ${mean(rich.slice(-q).map(x => x.d)).toFixed(0)}, pensioners ${mean(list.filter(x => x.g === 'tomas').map(x => x.d)).toFixed(0)}; long ways ${w.filter(x => x > 3).length}, sum ${w.reduce((a, b) => a + b, 0)}; jobless ${S.groups.reduce((a, g) => a + g.out, 0)}; approval ${R.approval(S).toFixed(0)}`);
    }
  }
  if (S.lots.some(l => l.worth)) { check(jump < 0.08, `${where}: a rent changed by ${(jump * 100).toFixed(0)}% in one week`); check(sorted > 0, `${where}: homes near the centre have no more money than those far out`); check(drift < 0.06, `${where}: places change the average rent by ${(drift * 100).toFixed(0)}%`); }
  console.log(`${where} moves a month ${(moved / (weeks / 4)).toFixed(1)}, evicted: working age ${lost}, pensioners ${old}, largest change of a rent in a week ${(jump * 100).toFixed(1)}%, drift ${(drift * 100).toFixed(1)}%`); for (const r of rows) console.log('    ', r);
}
console.log(`${faults.length ? 'FAIL' : 'ok  '} ${process.env.COMMCAP_CORE}: ${faults.length} faults`); for (const f of faults.slice(0, 6)) console.log('    ', f.slice(0, 300)); process.exit(faults.length ? 1 : 0);
