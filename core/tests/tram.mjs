// Tram lines to new land. First the ways: every minute the core gives is worked out again here, step by step along the streets.
// Then the same town with lines (ordered in week OPEN) and without. Nobody governs otherwise. Bridge, tram and new land are there from the start.
// Usage: node core/tests/tram.mjs native|wasm market|plan [first town] [number of towns] [weeks]
process.env.COMMCAP_CORE = process.argv[2] || 'native';
const { ask } = await import('./player/core.mjs'), js = f => import(new URL('../../commcap-town/js/' + f, import.meta.url).href);
const R = await js('rules.js'), { makeTown, roadMap, tramWay, track } = await js('town.js'), { SEEDS } = await js('seeds.js'), { network } = await js('life.js');
const side = process.argv[3] || 'market', first = +process.argv[4] || 0, many = +process.argv[5] || 1, weeks = +process.argv[6] || 480, OPEN = 240, bid = side === 'plan' ? 'state' : 'solid';
const faults = [], check = (ok, text) => ok || faults.push(text), mean = l => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
let dice = 7; const roll = n => (dice = (Math.imul(dice, 1103515245) + 12345) >>> 0, Math.floor((dice / 4294967296) * n));

for (const seed of SEEDS.slice(first, first + many)) {
  const T = makeTown(seed), net = network(T), areas = Object.keys(T.land), { town, ...open } = R.newGame(T, seed, 'calm', side), base = ask({ ...open, map: roadMap(T) }, [{ fn: 'split' }]).state;
  const block = (S, d) => ask(S, [{ fn: 'block', plan: 'tramline', d }]).results[0];
  // What the screen says, in this order: no land, land still closed, no tram on the main road
  for (const d of ['harbour', 'old', 'quarry']) check((areas.includes(d) ? /Open the new land/ : /no new land/).test(block(base, d)), `seed ${seed} ${d}: ${block(base, d)}`);
  for (const l of base.lots) if (l.as) l.kind = l.as, delete l.as;
  for (const d of areas) check(/main road/.test(block(base, d)), `seed ${seed} ${d}: ${block(base, d)}`);
  Object.assign(base.bridge, { open: true, shut: 0 }); base.tram = true;
  for (const d of areas) check(!block(base, d), `seed ${seed} ${d}: ${block(base, d)}`);
  // The track is one unbroken line from the main road
  for (const d of areas) { const p = track(T, d), way = tramWay(T, d); check(T.roads[way[0][0]].parent < 2 && p.every((q, i) => !i || Math.hypot(q[0] - p[i - 1][0], q[2] - p[i - 1][2]) < 0.8), `seed ${seed} ${d}: the track is broken`); }

  // Ways, counted again: walk 25 steps a minute, ride 100, one minute for each tram
  const rails = Object.fromEntries(areas.map(d => [d, new Set(tramWay(T, d).flatMap(([r, a, b]) => net.ids[r].slice(a, b + 1)))])), node = l => net.ids[l.road][l.at], land = T.lots.filter(b => b.land);
  const pairs = Array.from({ length: 200 }, (_, i) => [land[roll(land.length)], i % 4 ? T.lots[roll(T.lots.length)] : land[roll(land.length)]]);
  const expect = (a, b, lines) => {
    const d = net.field(node(b), true), on = { main: 0 }; let at = node(a), steps = 0;
    while (d[at]) { const to = net.near[at].find(k => d[k] === d[at] - 1), k = net.road[at] < 2 && net.road[to] < 2 ? 'main' : lines.find(k => rails[k].has(at) && rails[k].has(to)); if (k) on[k] = (on[k] || 0) + 1; steps++; at = to; }
    return Object.values(on).reduce((t, n) => t - Math.max(0, n / 25 - n / 100 - 1), steps / 25);
  };
  const saved = [];
  for (const lines of [[], areas.slice(0, 1), areas]) {
    const S = { ...base, lines: Object.fromEntries(lines.map(d => [d, 1])) }, r = ask(S, pairs.map(([a, b]) => ({ fn: 'ways', from: a.id, to: b.id }))).results.map(x => x[3]);
    const bad = pairs.filter(([a, b], i) => Math.abs(expect(a, b, lines) - r[i]) > 1e-9).length; check(!bad, `seed ${seed}: ${bad} of ${pairs.length} ways are wrong with lines to ${lines}`); saved.push(mean(r));
  }
  check(saved[2] < saved[0], `seed ${seed}: the lines save no time`);

  const run = lines => {
    let S = structuredClone(base), offered = 0, late = 0; const sum = { way: 0, loss: 0, approval: 0, n: 0 };
    for (let last = -1, stuck = 0; S.week < weeks && stuck < 4; ) {
      stuck = S.week === last ? stuck + 1 : 0; last = S.week; if (S.over) S = ask(S, [{ fn: 'do', a: { t: 'continue' }, foe: false }]).state;
      S.foe.power = false; S.over2 = 0; if (S.money.state < 9000) { S.money.abroad -= 9000 - S.money.state; S.money.state = 9000; }
      S.bridge.cond = 100; if (side === 'plan') S.fx = Math.max(S.fx, 4000); // the test is about the lines, not about repairs or foreign money
      const calls = S.ask ? [{ fn: 'do', a: { t: 'answer', id: S.ask.id, v: 0 }, foe: false }] : [];
      for (const [g, n] of [['timber', 40], ['machines', 4]]) if (S.goods[g] < n) calls.push({ fn: 'do', a: { t: 'buy', g, n: n / 4 }, foe: false });
      if (S.week === OPEN) {
        // Whoever lives out there and has a long way is offered the line, and it helps
        const H = S.households.list.filter(h => h.home != null && S.lots[h.home].land && h.at != null), go = H.map(h => ({ fn: 'ways', from: h.home, to: h.at })), now = ask(S, go).results, then = ask({ ...S, lines: Object.fromEntries(areas.map(d => [d, 1])) }, go).results, far = H.filter((h, i) => then[i][3] >= 3 && now[i][3] - then[i][3] > 0.5 || (now[i][3] > 4 && then[i][3] < 3)).slice(0, 12);
        for (const x of ask(S, far.map(h => ({ fn: 'remedies', house: h.id, only: 'reach' }))).results) { late++; if (x.some(r => r.id === 'tramline')) offered++; }
        if (lines) for (const d of areas) calls.push({ fn: 'do', a: { t: 'build', plan: 'tramline', bid, d }, foe: false });
      }
      const r = ask(S, [...calls, { fn: 'step' }, { fn: 'mismatches' }]); S = r.state;
      const bad = r.results.at(-1); if (bad.length) faults.push(`seed ${seed} week ${S.week}: ${bad[0]}`); if (R.audit(S).length) faults.push(`seed ${seed} week ${S.week}: ${R.audit(S)[0]}`);
      if (S.week > OPEN + 48 && S.week % 24 === 0) {
        const H = S.households.list.filter(h => h.home != null && S.lots[h.home].land && h.at != null); sum.n++; sum.approval += R.approval(S);
        if (H.length) sum.way += mean(ask(S, H.map(h => ({ fn: 'ways', from: h.home, to: h.at }))).results.map(x => x[3])), sum.loss += mean(ask(S, H.map(h => ({ fn: 'needs', house: h.id }))).results.map(x => x.list.flatMap(n => n.parts).filter(p => /^way/.test(p.why)).reduce((t, p) => t + p.loss, 0)));
      }
    }
    check(S.week >= weeks, `seed ${seed}: stands still in week ${S.week}`); if (lines) check(areas.every(d => S.lines?.[d]), `seed ${seed}: a line is not finished: ${S.projects.map(p => p.plan + ' ' + p.wait)}`);
    const homes = S.lots.filter(l => l.land && l.on && ['cottage', 'flats'].includes(l.kind));
    return { way: +(sum.way / sum.n).toFixed(2), loss: +(sum.loss / sum.n).toFixed(1), approval: +(sum.approval / sum.n).toFixed(1), living: S.households.list.filter(h => h.home != null && S.lots[h.home].land).length, homeless: S.households.list.filter(h => h.home == null).length, ...(side === 'market' && { rent: +mean(homes.map(l => S.rent[l.d] * (l.worth ?? 1))).toFixed(1) }), offered: `${offered} of ${late}` };
  };
  const without = run(false), withLines = run(true);
  check(+without.offered.split(' ')[0] === +without.offered.split(' ')[2], `seed ${seed}: the line is offered to ${without.offered}`);
  if (withLines.living > 20) check(withLines.loss < without.loss, `seed ${seed}: long ways hurt as much as before: ${withLines.loss} and ${without.loss}`);
  console.log(`seed ${seed} ${side} ${areas}: ways ${saved.map(x => x.toFixed(1)).join(', ')} minutes with no, one and all lines`); for (const [k, x] of [['without', without], ['with', withLines]]) console.log('    ', k, JSON.stringify(x));
}
console.log(`${faults.length ? 'FAIL' : 'ok  '} ${process.env.COMMCAP_CORE} ${side}: ${faults.length} faults`); for (const f of faults.slice(0, 6)) console.log('    ', f.slice(0, 300)); process.exit(faults.length ? 1 : 0);
