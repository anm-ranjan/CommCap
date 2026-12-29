// The rule for homes on the communist side: closest to work (0), longest wait (1), officials first (2). The same town under each rule, and nobody governs it.
// Each rule needs its own strength and its own price, few families move in a month, and whoever minds the favours has a remedy.
// Usage: node core/tests/allot.mjs native|wasm [first town] [number of towns] [weeks]
process.env.COMMCAP_CORE = process.argv[2] || 'native';
const { ask } = await import('./player/core.mjs'), js = f => import(new URL('../../commcap-town/js/' + f, import.meta.url).href);
const R = await js('rules.js'), { makeTown, roadMap } = await js('town.js'), { SEEDS } = await js('seeds.js');
const first = +process.argv[3] || 0, many = +process.argv[4] || 1, weeks = +process.argv[5] || 336, faults = [], check = (ok, text) => ok || faults.push(text), mean = l => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0), START = 48;
for (const seed of SEEDS.slice(first, first + many)) {
  const T = makeTown(seed), { town, ...open } = R.newGame(T, seed, 'calm', 'plan'), far = T.lots.map(l => Math.hypot(l.x - T.heart.old[0], l.z - T.heart.old[1])), out = [];
  const base = ask({ ...open, map: roadMap(T) }, [{ fn: 'split' }]).state;
  for (const rule of [0, 1, 2]) {
    const where = `seed ${seed} rule ${rule}`, sum = { way: 0, list: 0, favours: 0, approval: 0, party: 0, official: 0, others: 0, bare: 0, old: 0 }; let S = structuredClone(base), moved = 0, n = 0, most = 0, asked = 0;
    for (let last = -1, stuck = 0; S.week < weeks && stuck < 4; ) {
      stuck = S.week === last ? stuck + 1 : 0; last = S.week; if (S.over) S = ask(S, [{ fn: 'do', a: { t: 'continue' }, foe: false }]).state;
      S.foe.power = false; S.over2 = 0; if (S.money.state < 5000) { S.money.abroad -= 5000 - S.money.state; S.money.state = 5000; } S.policy.allot = S.week < START ? 0 : rule;
      const was = new Map(S.households.list.map(h => [h.id, h.home])), r = ask(S, [...(S.ask ? [{ fn: 'do', a: { t: 'answer', id: S.ask.id, v: 0 }, foe: false }] : []), { fn: 'step' }, { fn: 'mismatches' }]); S = r.state;
      if (r.results.at(-1).length) faults.push(`${where} week ${S.week}: ${r.results.at(-1)[0]}`);
      const H = S.households.list, now = H.filter(h => was.get(h.id) != null && h.home != null && was.get(h.id) !== h.home).length; moved += now; if (S.week > START + 1) most = Math.max(most, now);
      if (S.week <= START + 48 || S.week % 24) continue;
      const N = ask(S, H.map(h => ({ fn: 'needs', house: h.id }))).results.map(r => r.list), part = (l, why) => l.flatMap(n => n.parts).find(p => p.why === why), housed = H.filter(h => h.home != null);
      n++; sum.way += mean(N.map(l => part(l, 'waywork')?.loss ?? 0)); sum.list += mean(N.map(l => part(l, 'list')?.loss ?? 0)); sum.favours += mean(N.map(l => part(l, 'favours')?.loss ?? 0)); sum.approval += R.approval(S); sum.party += S.party;
      sum.official += mean(H.filter(h => h.group === 'yara').map(h => (h.home == null ? 60 : far[h.home]))); sum.others += mean(housed.filter(h => h.group !== 'yara').map(h => far[h.home])); sum.bare += H.filter(h => h.home == null).length; sum.old += H.filter(h => h.group === 'tomas' && h.home == null).length;
      const i = N.findIndex(l => part(l, 'favours')); if (i >= 0) { asked++; const k = N[i].find(n => n.parts.some(p => p.why === 'favours')).k, list = ask(S, [{ fn: 'remedies', house: H[i].id, only: k }]).results[0]; check(list.some(x => ['bywait', 'bywork'].includes(x.id) && !x.no), `${where} week ${S.week}: no remedy against favours: ${list.map(x => x.id)}`); }
    }
    for (const k in sum) sum[k] = +(sum[k] / n).toFixed(1); out.push({ rule, ...sum, moves: +((moved / weeks) * 4).toFixed(1), most, asked }); check(S.week >= weeks, `${where}: stands still in week ${S.week}`);
  }
  const [work, wait, fav] = out;
  check(fav.moves < 5, `seed ${seed}: ${fav.moves} families move in a month under favours`); check(work.old < 15 || work.old < wait.old * 3, `seed ${seed}: ${work.old} pensioners without a home`); check(wait.way >= work.way, `seed ${seed}: the longest wait costs no time: ${wait.way} and ${work.way}`); check(fav.favours > 1 && fav.official < work.official, `seed ${seed}: officials gain nothing: ${fav.official} and ${work.official}, favours ${fav.favours}`); // The party's mood also follows approval, at half its size, and favours cost approval. So both are compared at equal approval.
  check(fav.party + (work.approval - fav.approval) / 2 > work.party, `seed ${seed}: the party does not like favours: ${fav.party} and ${work.party}`);
  console.log(`seed ${seed}`); for (const x of out) console.log('    ', JSON.stringify(x));
}
console.log(`${faults.length ? 'FAIL' : 'ok  '} ${process.env.COMMCAP_CORE}: ${faults.length} faults`); for (const f of faults.slice(0, 6)) console.log('    ', f.slice(0, 300)); process.exit(faults.length ? 1 : 0);
