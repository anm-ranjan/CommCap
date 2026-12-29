// The three answers to worn-down streets: patrols, public works and the youth and family centre. Each is tried alone in the same town in trouble and compared with doing nothing.
// Public works must take people within weeks, the longest out first, and let them go when the money stops. Patrols must lower theft, cost money and be felt, and heal nobody. A centre must help in its own district.
// Usage: node core/tests/answers.mjs native|wasm market|plan [first town] [number of towns]
process.env.COMMCAP_CORE = process.argv[2] || 'native';
const { ask, only } = await import('./player/core.mjs'), js = f => import(new URL('../../commcap-town/js/' + f, import.meta.url).href);
const R = await js('rules.js'), { makeTown, roadMap } = await js('town.js'), { SEEDS } = await js('seeds.js');
const side = process.argv[3] || 'market', first = +process.argv[4] || 0, many = +process.argv[5] || 1, faults = [], rows = [], check = (ok, text) => ok || faults.push(text), plan = side === 'plan';
const START = 24, TROUBLE = 60, LATER = 72, MINDED = ['unsafe', 'watched', 'drink', 'ignored'];
const order = (S, a) => { const r = ask(S, [{ fn: 'do', a, foe: false }]); return [r.state, r.results[0]]; };
for (const seed of SEEDS.slice(first, first + many)) {
  const { town, ...open } = R.newGame(makeTown(seed), seed, 'calm', side), where = `seed ${seed}`; let S0 = ask({ ...open, map: roadMap(makeTown(seed)) }, [{ fn: 'split' }]).state;
  const live = (S, weeks, trouble, each) => { for (let i = 0; i < weeks; i++) {
    if (S.over) S = order(S, { t: 'continue' })[0]; if (S.foe.power) S.foe.power = false; if (S.ask) S = order(S, { t: 'answer', id: S.ask.id, v: 0 })[0]; if (plan) S.over2 = 0;
    S.money.state = Math.max(S.money.state, 20000); // so that an empty treasury does not hide what the answers do
    if (trouble) { if (plan) { if (S.week % 10 < 7) for (const k of ['mill', 'farm']) S.jam[k] = 2; } else { S.mill.jobs = Math.min(S.mill.jobs, 4); S.portJobs = Math.min(S.portJobs, 12); } }
    const was = S, r = ask(S, [{ fn: 'step' }, { fn: 'mismatches' }]); S = r.state; if (r.results[1].length) faults.push(`${where} week ${S.week}: ${r.results[1][0]}`); each?.(S, was); } return S; };
  if (plan) S0.policy.spirits = 3; // cheap spirits, so that there is something to answer
  S0 = live(live(S0, START, false), TROUBLE, true);
  const at = h => (h.home != null ? S0.lots[h.home].d : h.camp), share = (S, d) => { const l = S.households.list.filter(h => !d || (h.home != null ? S.lots[h.home].d : h.camp) === d); return l.reduce((a, h) => a + (h.worn || 0), 0) / Math.max(1, l.length); };
  const theft = S => { const l = S.stores.list.filter(x => x.shelves); return l.reduce((a, x) => a + (x.theft || 0), 0) / l.length; }, idle = S => S.households.list.filter(h => h.job === 'idle').length, paid = (S, k) => -(S.stat.weeks.at(-1)[k] || 0);
  const copy = () => structuredClone(S0), none = live(copy(), LATER, true), row = { seed, side, none: [theft(none), share(none), idle(none)] };
  // Patrols
  { let [S, no] = order(copy(), { t: 'policy', k: 'patrol', v: 100 }); check(!no, `${where}: patrols refused: ${no}`); S = live(S, LATER, true); row.patrol = [theft(S), share(S), paid(S, 'Patrols')];
    check(theft(S) < theft(none) * 0.75, `${where}: patrols do not lower theft: ${theft(S)} against ${theft(none)}`); check(share(S) > share(none) * 0.8, `${where}: patrols heal people, which they must not`); check(paid(S, 'Patrols') > 50, `${where}: patrols cost nothing`);
    const who = S.households.list.filter((h, i) => i % 4 === 0), all = ask(S, who.map(h => ({ fn: 'needs', house: h.id }))).results, todo = who.flatMap((h, i) => all[i].list.filter(n => n.parts.some(p => MINDED.includes(p.why))).map(n => [h, n]));
    check(todo.some(x => x[1].parts.some(p => p.why === 'watched')), `${where}: nobody feels watched`); ask(S, todo.map(([h, n]) => ({ fn: 'remedies', house: h.id, only: n.k }))).results.forEach((r, i) => check(r.some(x => !x.no), `${where}: household ${todo[i][0].id} has no remedy for ${todo[i][1].parts.map(p => p.why)}`)); }
  // A centre in the district that has it worst, looked at a year after the trouble has passed, because it needs half a year to become known
  { const d = ['harbour', 'old', 'quarry'].sort((a, b) => share(S0, b) - share(S0, a))[0]; let S = copy(); (S.centre ??= {})[d] = 1; S = live(live(S, LATER, true), 48, false); const without = live(none, 48, false); row.centre = [share(S, d), share(without, d), S.centre[d], paid(S, 'Youth and family centres')];
    check(share(S, d) < share(without, d) * 0.92, `${where}: the centre in ${d} does not help: ${share(S, d)} against ${share(without, d)}`); check(S.centre[d] === 24, `${where}: the centre is not known after half a year`);
    check(only(S, { fn: 'block', plan: 'centre', d }) !== null, `${where}: a second centre can be built in ${d}`); }
  // Public works, on the capitalist side only
  { let [S, no] = order(copy(), { t: 'policy', k: 'jobs', v: 40 }); if (plan) check(no, `${where}: public works on the communist side`); else {
    let long = 0, others = 0; S = live(S, 12, true, (now, was) => { const o = new Map(was.households.list.map(h => [h.id, h])); for (const h of now.households.list) { const b = o.get(h.id); if (b?.job !== 'idle') continue; if (h.job === 'other') long += b.weeks || 0, row.took = (row.took || 0) + 1; else if (h.job === 'idle') others += 1; } check((now.townJobs || 0) <= 40 && Math.abs((now.townJobs || 0) - (was.townJobs || 0)) <= 6, `${where} week ${now.week}: public works jump`); });
    row.jobs = [S.townJobs || 0, idle(S0), idle(S), paid(S, 'Public works jobs')]; check(S.townJobs > 15 || idle(S) < 3, `${where}: public works took only ${S.townJobs} in twelve weeks`); check(row.took > 0 && long / row.took > 12, `${where}: public works do not take those who are out for long: ${long / row.took} weeks`);
    S = live(S, 60, true); check(share(S) < share(none), `${where}: public works wear people down`); S = order(S, { t: 'policy', k: 'jobs', v: 0 })[0]; S = live(S, 12, true); row.after = S.townJobs || 0; check(row.after === 0, `${where}: ${row.after} still work after the money stopped`); } }
  rows.push(row);
}
console.log(`${faults.length ? 'FAIL' : 'ok  '} ${process.env.COMMCAP_CORE} ${side}: ${rows.length} towns, ${faults.length} faults`);
for (const r of rows) console.log('    ', JSON.stringify(r, (k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
for (const f of faults.slice(0, 8)) console.log('    ', f.slice(0, 300));
process.exit(faults.length ? 1 : 0);
