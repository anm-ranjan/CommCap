// Is what a single household feels true, counted again here? And can the player do something now about whatever a single household lacks? Asks the unluckiest and some others, in towns with a careless player.
// Usage: node core/tests/remedies.mjs native|wasm [first town] [number of towns]
const [how = 'native', first = '0', many = '1'] = process.argv.slice(2);
process.env.COMMCAP_CORE = how;
const { ask } = await import('./player/core.mjs'), js = f => import(new URL('../../commcap-town/js/' + f, import.meta.url).href);
const R = await js('rules.js'), { makeTown, roadMap } = await js('town.js'), { SEEDS } = await js('seeds.js');
let dice = 3 + +first; const roll = n => (dice = (Math.imul(dice, 1103515245) + 12345) >>> 0, Math.floor((dice / 4294967296) * n)), one = (...l) => l[roll(l.length)];
const seen = {}, stuck = {}, example = {}, helped = {}; let asked = 0, slow = 0, times = 0, checked = 0, empty = 0; const wrong = [];
/** Reasons must fit the life of the household: its work, its home, and the minutes to the nearest clinic, school and park */
function truth(S, who, needs, where) {
  const stands = k => S.lots.filter(l => l.on && l.kind === k), KINDS = { wayclinic: 'clinic', wayschool: 'school', waypark: 'park' }, homes = who.filter(h => h.home != null), calls = [];
  for (const h of homes) for (const why in KINDS) for (const l of stands(KINDS[why])) calls.push({ fn: 'ways', from: h.home, to: l.id });
  const all = ask(S, calls).results; let at = 0; const near = new Map(homes.map(h => [h, Object.fromEntries(Object.entries(KINDS).map(([why, k]) => { const n = stands(k).length, m = all.slice(at, (at += n)).map(r => r[3]); return [why, n ? Math.min(...m) : 0]; }))]));
  const mine = ask(S, [{ fn: 'stores' }]).results[0].shops, EACH = { food: 120, cloth: 75, tea: 25 };
  who.forEach((h, i) => {
    checked++; const parts = needs[i].list.flatMap(n => n.parts), has = w => parts.find(p => p.why === w), is = (w, yes) => !!has(w) !== !!yes && wrong.push(`${where} household ${h.id} (${h.group} ${h.job}): ${w} is ${yes ? 'missing' : 'not true'}`), rich = h.group === 'yara';
    if (S.side === 'market' && !rich && h.group !== 'tomas') is('idle', h.job === 'idle');
    if (!rich) { is('tents', h.camp); is('withkin', h.with); is('lodger', h.guest); is('evicted', h.home == null && !h.camp && h.barred); is('nohome', h.home == null && !h.camp && !h.barred); }
    is('drink', ((h.worn || 0) - 10) * 0.75 > 0.5);
    const keen = less => S.side === 'plan' ? (rich ? less : 1) : rich || (h.group === 'ines' && h.job === 'own') ? 1.5 : 1;
    { const x = S.stores.list.find(x => x.lot === mine[S.households.list.findIndex(y => y.id === h.id)]) || {}; is('unsafe', Math.max(0, (x.theft || 0) - 0.05) / 0.95 * 35 * keen(0.5) > 0.5); is('shutters', Math.max(0, (x.shut || 0) - 0.05) / 0.95 * 40 * keen(0.25) > 0.5); }
    // An empty shop is felt by those who buy there, and only as far as it is empty
    const q = S.stores.list.find(x => x.lot === mine[S.households.list.findIndex(x => x.id === h.id)])?.shelves || {}, short = Object.keys(EACH).reduce((a, g) => a + EACH[g] * (q[g] ? (S.side === 'plan' ? q[g].late : q[g].lack) : 0), 0) * (rich ? 0.25 : 1), felt = has('emptyshop')?.loss || 0;
    if (Math.abs(short - felt) > 1e-6 && short > 0.5) wrong.push(`${where} household ${h.id}: an empty shop costs ${felt} instead of ${short}`); if (felt) empty++;
    { const p = has('waywork'), r = has('wayrest'); if (p && (!r || r.v.min !== p.v.min)) wrong.push(`${where} household ${h.id}: a long way to work costs no free time`); }
    if (h.home == null) return;
    const m = near.get(h), pupil = h.kids.some(a => a >= 6 && a < 14);
    for (const w in KINDS) { const p = has(w); if (p && p.v.min !== Math.round(m[w])) wrong.push(`${where} household ${h.id}: ${w} says ${p.v.min} minutes, and it is ${m[w]}`); if (m[w] > 5 && (w !== 'wayschool' || pupil) && (w !== 'waypark' || !rich)) is(w, true); if (m[w] <= 3 || (w === 'wayschool' && !pupil)) is(w, false); }
  });
}
/** What a group lacks is the average of its households */
function averages(S, where) {
  const H = S.households.list, r = ask(S, [{ fn: 'needs' }, ...H.map(h => ({ fn: 'needs', house: h.id }))]).results, one = r.slice(1);
  S.groups.forEach((g, i) => { const mine = one.filter((_, j) => H[j].group === g.id), mean = f => mine.reduce((a, x) => a + f(x), 0) / mine.length; if (Math.abs(mean(x => x.mood) - r[0][i].mood) > 1e-6) wrong.push(`${where} ${g.id}: the mood is not the average`); r[0][i].list.forEach((n, k) => { if (Math.abs(mean(x => x.list[k].v) - n.v) > 1e-6) wrong.push(`${where} ${g.id}: ${n.k} is not the average`); }); });
}
for (const side of ['market', 'plan']) for (const seed of SEEDS.slice(+first, +first + +many)) for (const luck of [0, 1, 2]) {
  const { town, ...open } = R.newGame(makeTown(seed), seed + luck, 'stormy', side);
  let S = ask(JSON.parse(JSON.stringify({ ...open, map: roadMap(makeTown(seed)) })), [{ fn: 'split' }]).state;
  for (let part = 0; part < 48; part++) {
    const calls = [];
    if (S.over) { if (S.over.rising || S.term > 1) break; calls.push({ fn: 'do', foe: false, a: { t: 'continue' } }); }
    for (let w = 0; w < 16; w++) {
      if (roll(9) === 0) calls.push({ fn: 'do', foe: false, a: { t: 'build', plan: one(...Object.keys(R.PLANS)), bid: side === 'plan' ? 'state' : 'solid', d: one('harbour', 'old', 'quarry') } });
      if (roll(40) === 0) calls.push({ fn: 'do', foe: false, a: { t: 'policy', k: one('tax', 'tariff', 'tarFood', 'tarGoods', 'upkeep', 'pension', 'dole', 'wage', 'rentPrice', 'foodPrice'), v: roll(130) } });
      if (roll(20) === 0) for (const id of ['wave', 'fever', 'drought', 'strike', 'boats', 'breadline']) calls.push({ fn: 'do', foe: false, a: { t: 'answer', id, v: roll(3) } });
      calls.push({ fn: 'step' });
    }
    S = ask(S, calls).state; if (S.foe.power) S.foe.power = false; // the player keeps the office here
    const H = S.households.list, hard = H.filter(h => h.barred || h.home == null || h.owes || h.job === 'idle' || h.worn > 10), who = [...Array.from({ length: 8 }, () => one(...H)), ...(hard.length ? Array.from({ length: 8 }, () => one(...hard)) : [])];
    const needs = ask(S, who.map(h => ({ fn: 'needs', house: h.id }))).results, todo = [];
    truth(S, who, needs, `${side} ${seed} week ${S.week}`); if (part === 5) averages(S, `${side} ${seed} week ${S.week}`);
    who.forEach((h, i) => { for (const n of needs[i].list.filter(n => n.parts.length).sort((a, b) => b.pain - a.pain).slice(0, 3)) if (n.parts[0].loss >= 8) todo.push([h, n]); });
    const t = performance.now(), found = ask(S, todo.map(([h, n]) => ({ fn: 'remedies', house: h.id, only: n.k }))).results; slow += performance.now() - t; times += todo.length;
    todo.forEach(([h, n], i) => {
      const why = n.parts[0].why; asked++; seen[why] = (seen[why] || 0) + 1; for (const r of found[i]) helped[r.id] = (helped[r.id] || 0) + 1;
      if (found[i].some(r => !r.no) || (why === 'fever' && S.ward)) return;
      stuck[why] = (stuck[why] || 0) + 1; example[why] ??= `${side} ${seed} week ${S.week}, ${h.group} ${h.job}: ${found[i].map(r => r.text + ' / ' + r.no).join('; ') || 'nothing listed'}`;
    });
  }
}
const n = Object.values(stuck).reduce((a, b) => a + b, 0);
console.log(`${n || wrong.length ? 'FAIL' : 'ok  '} ${how}: ${checked} households felt the truth except for ${wrong.length} reasons, ${empty} of them have an empty shop, ${asked} needs of single households, ${n} without a remedy, ${(slow / times).toFixed(1)} ms for each list`, JSON.stringify({ stuck, seen, helped }));
for (const k in example) console.log('    ', k, example[k].slice(0, 400));
for (const w of wrong.slice(0, 6)) console.log('    ', w);
process.exit(n || wrong.length ? 1 : 0);
