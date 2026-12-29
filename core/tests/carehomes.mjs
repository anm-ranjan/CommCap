// State-run homes for the old, both sides. The pension is low for three years, the town pays for places, and then it cuts them to a third.
// Nobody without a home may wait while a place is free, residents must never pay rent, the cut must empty the homes slowly, and residents who mind need a remedy.
// Usage: node core/tests/carehomes.mjs native|wasm market|plan [first town] [number of towns] [places] [own share] [pension]
process.env.COMMCAP_CORE = process.argv[2] || 'native';
const { ask } = await import('./player/core.mjs'), js = f => import(new URL('../../commcap-town/js/' + f, import.meta.url).href);
const R = await js('rules.js'), { makeTown, roadMap } = await js('town.js'), { SEEDS } = await js('seeds.js');
const side = process.argv[3] || 'market', first = +process.argv[4] || 0, many = +process.argv[5] || 1, places = +(process.argv[6] ?? 30), share = +(process.argv[7] ?? 60), pension = +process.argv[8] || 50, faults = [], rows = [], check = (ok, text) => ok || faults.push(text);
const START = 24, CUT = START + 144, QUIET = CUT + 48, less = Math.floor(places / 3), now = side === 'plan' ? (20 * pension) / 100 : (24 * pension) / 100, able = now * (1 - share / 100) >= 4;
for (const seed of SEEDS.slice(first, first + many)) {
  const { town, ...open } = R.newGame(makeTown(seed), seed, 'calm', side), where = `seed ${seed} ${side}`, row = { seed, side, places, share, pension, most: 0, homeless: 0, empty: 0, out: 0, waited: 0, full: 0, flow: 0, trust: 0, asked: 0 };
  let S = ask({ ...open, map: roadMap(makeTown(seed)) }, [{ fn: 'split' }]).state, weeks = 0, last = -1, stuck = 0;
  while (S.week < QUIET) {
    if (S.week === last && ++stuck > 3) { faults.push(`${where} week ${S.week}: the game stands still: ${JSON.stringify(S.over)} ${JSON.stringify(S.ask)?.slice(0, 120)}`); break; } if (S.week !== last) last = S.week, stuck = 0;
    if (S.over) S = ask(S, [{ fn: 'do', a: { t: 'continue' }, foe: false }]).state; if (S.foe.power) S.foe.power = false;
    Object.assign(S.policy, { pension: S.week >= START ? pension : 100, oldplaces: S.week < START ? 0 : S.week < CUT ? places : less, oldshare: share }); S.money.state = Math.max(S.money.state, 5000); if (side === 'plan') S.over2 = 0; // nobody governs here, and nobody shall rise up
    const was = new Map(S.households.list.map(h => [h.id, h])), r = ask(S, [...(S.ask ? [{ fn: 'do', a: { t: 'answer', id: S.ask.id, v: 0 }, foe: false }] : []), { fn: 'step' }, { fn: 'mismatches' }]); S = r.state;
    if (r.results.at(-1).length) faults.push(`${where} week ${S.week}: ${r.results.at(-1)[0]}`);
    const H = S.households.list, old = H.filter(h => h.group === 'tomas'), care = H.filter(h => h.care === 1), bare = old.filter(h => h.home == null).length, limit = S.policy.oldplaces;
    check(able || !care.length, `${where} week ${S.week}: ${care.length} live there although the own share leaves too little`);
    check(care.every(h => h.home != null && !h.owes), `${where} week ${S.week}: a resident without a room or with debts`);
    const left = [...was.values()].filter(h => h.care && H.some(x => x.id === h.id && !x.care)).length; if (S.week > CUT) row.out = Math.max(row.out, left);
    check(S.week <= CUT || left <= 5, `${where} week ${S.week}: ${left} had to leave in one week`);
    if (S.week > START + 4 && S.week < CUT) { weeks++; row.homeless += bare; row.empty += limit - care.length; const room = R.homes(S) - H.reduce((n, h) => n + (h.with ? 0 : h.care ? 0.5 : 1), 0); if (bare && care.length < limit) able && room >= 1 ? row.waited++ : able && row.full++;  }
    row.most = Math.max(row.most, care.length); if (S.week === CUT) row.flow = -(S.stat.flows['Homes for the old'] || 0) - (S.stat.flows['Residents of the homes for the old'] || 0), row.trust = Math.round(S.groups.find(g => g.id === 'tomas').trust);
    if (S.week === QUIET) check(care.length <= less, `${where}: ${care.length} residents and ${less} places a year after the cut`);
    if (S.week % 24) continue;
    const who = [...care.slice(0, 8), ...old.filter(h => h.home == null).slice(0, 8)]; if (!who.length) continue;
    const all = ask(S, who.map(h => ({ fn: 'needs', house: h.id }))).results, todo = who.map((h, i) => [h, all[i].list.find(n => n.parts.some(p => (h.care ? ['oldhome'] : ['nohome', 'evicted', 'tents']).includes(p.why)))]);
    for (const [h, n] of todo) check(n, `${where} week ${S.week}: household ${h.id} ${h.care ? 'in a home' : 'without a home'} does not mind`);
    const ok = todo.filter(x => x[1]); if (ok.length) ask(S, ok.map(([h, n]) => ({ fn: 'remedies', house: h.id, only: n.k }))).results.forEach((r, i) => { row.asked++; const h = ok[i][0]; check(r.some(x => !x.no), `${where} week ${S.week}: household ${h.id} has no remedy`); const roomy = R.homes(S) - H.reduce((n, h) => n + (h.with ? 0 : h.care ? 0.5 : 1), 0) >= 0.5, full = care.length >= limit; if (!h.care) check(r.some(x => x.id === 'oldplaces') === (roomy && (able ? full : !limit) && limit < 60), `${where} week ${S.week}: wrong advice about homes for the old, roomy ${roomy}: ${r.map(x => x.id)}`); if (!h.care && !able && limit && roomy) check(r.some(x => x.id === 'oldshare'), `${where} week ${S.week}: no advice about the own share`); });
  }
  row.homeless = +(row.homeless / weeks).toFixed(1); row.empty = +(row.empty / weeks).toFixed(1); row.flow = +(row.flow / (CUT - START)).toFixed(0);
  check(row.waited <= 3, `${where}: in ${row.waited} weeks pensioners had no home while a place was free`); rows.push(row);
}
console.log(`${faults.length ? 'FAIL' : 'ok  '} ${process.env.COMMCAP_CORE}: ${rows.length} towns, ${faults.length} faults`);
for (const r of rows) console.log('    ', JSON.stringify(r)); for (const f of faults.slice(0, 6)) console.log('    ', f.slice(0, 300));
process.exit(faults.length ? 1 : 0);
