// Two towns under one government: a player who decides something in either town nearly every week, without any sense. Checks after every step that money,
// goods and people add up over both, that there is one treasury and one set of laws, and that a saved country and a replay give the same game.
// Usage: node core/tests/country.mjs native|wasm market|plan [first town] [second town] [weeks]
const [how = 'native', side = 'market', one = '0', two = '1', weeks = '480'] = process.argv.slice(2);
process.env.COMMCAP_CORE = how;
const { ask, askCountry } = await import('./player/core.mjs'), js = f => import(new URL('../../commcap-town/js/' + f, import.meta.url).href);
const R = await js('rules.js'), { makeTown, roadMap } = await js('town.js'), { SEEDS } = await js('seeds.js');
const make = i => { const seed = SEEDS[+i], T = makeTown(seed), { town, ...open } = R.newGame(T, seed, 'calm', side); return ask({ ...open, map: roadMap(T) }, [{ fn: 'split' }]).state; };
const start = () => { const towns = [make(one), make(two)]; return { towns, link: { rng: 7 } }; };
const faults = [], fault = x => { if (faults.length < 8) faults.push(x); }, sum = C => C.towns.reduce((t, S) => t + Object.values(S.money).reduce((a, b) => a + b, 0), 0);
let C = start(), r = 11; const rnd = n => Math.floor((r = (r * 48271) % 2147483647) / 2147483647 * n), pick = a => a[rnd(a.length)], all = sum(C), made = {}, refused = {};
const D = ['harbour', 'old', 'quarry'], plan = side === 'plan', pol = (k, v) => ({ t: 'policy', k, v });
const IDEAS = [() => ({ t: 'build', plan: pick(['flats', 'clinic', 'school', 'park', 'looms', 'vocational', 'hall']), bid: plan ? 'state' : 'solid', d: pick(D) }), () => ({ t: 'build', plan: pick(['flats', 'park']), bid: plan ? 'state' : 'solid', d: pick(D) }), () => ({ t: 'buy', g: pick(['timber', 'machines', 'bricks']), n: 5 + rnd(30) }),
  () => pol(pick(['pension', 'primary', 'upkeep', 'trades']), 60 + rnd(60)), () => pol(pick(['patrol', 'jobs', 'oldplaces']), rnd(40)), () => ({ t: 'deal', who: pick(['norrhaven', 'haelin', 'maluwa', 'umbeya']), good: pick(['timber', 'food', 'machines']), size: pick([6, 1, 120]), offer: pick(['premium', 'cloth', 'bricks', 'access10']) }),
  ...(plan ? [() => ({ t: 'reform', k: pick(['plots', 'shops', 'councils', 'press']) }), () => ({ t: 'print', n: 5000 }), () => ({ t: 'road' }), () => ({ t: 'send', n: rnd(150) }), () => ({ t: 'send', g: 'cloth', n: rnd(500) }), () => pol(pick(['wage', 'foodPrice', 'clothPrice']), 6 + rnd(30)), () => ({ t: 'move', from: 'port', to: 'farm', n: 4 }), () => (rnd(6) ? pol('grain', rnd(250)) : { t: 'border' })]
    : [() => ({ t: 'road' }), () => ({ t: 'borrow', who: pick(['bank', 'bonds']), size: pick([5000, 10000, 15000]) }), () => ({ t: 'repay', who: 'bank' }), () => pol(pick(['tax', 'tariff', 'tarFood', 'dole']), 10 + rnd(25)), () => pol('stalls', !!rnd(2)), () => ({ t: 'law' })])];
// Mayors come and go, get more and less money, and are overruled
const office = i => C.mayors?.town[i], both = f => () => { const i = rnd(2); return { town: i, a: { t: 'mayor', ...f(office(i)) } }; };
const MAYORS = [both(o => ({ do: 'hire', n: o?.pool.length ? pick(o.pool).id : 0 })), both(() => ({ do: 'budget', n: rnd(8) * 250 })), both(o => ({ do: 'veto', n: o?.mayor?.plans[0]?.id ?? 0 })), both(() => ({ do: 'wish', k: pick(['', 'home', 'food', 'work']) })), both(() => (rnd(4) ? { do: 'budget', n: 900 } : { do: 'fire' }))];
/** Keys in one order, and a zero like a number that is missing */
const sorted = x => Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).filter(k => x[k] !== 0).sort().map(k => [k, sorted(x[k])])) : x;
const plain = X => JSON.stringify(sorted({ towns: X.towns.map(({ log, ...S }) => S), link: X.link, mayors: X.mayors }));
let last = null, ms = 0; const seen = [];
/** What has to hold after every single call */
const check = (what, C) => { if (sum(C) !== all) fault(`${what}: ${sum(C) - all} crowns too many`); C.towns.forEach((S, i) => { const l = S.local; if (l.pile !== l.felled + l.got - l.sold - l.sent || l.pile < 0 || [l.pile, l.parcel, l.bales].some(x => !Number.isInteger(x) || x < 0)) fault(`${what}, town ${i}: the pile of timber`); for (const x of R.audit(S)) fault(`${what}, town ${i}: ${x}`); }); };
for (let w = 0; w < +weeks; w++) {
  const calls = [];
  for (const i of [0, 1]) if (C.towns[i].ask) calls.push({ fn: 'do', town: i, a: { t: 'answer', id: C.towns[i].ask.id, v: rnd(2) } });
  if (C.towns[0].over && C.towns[1].over) calls.push({ fn: 'do', a: { t: 'continue' } });
  for (let k = rnd(3); k > 0; k--) calls.push({ fn: 'do', town: rnd(2), a: pick(IDEAS)() });
  if (!rnd(4)) calls.push({ fn: 'do', ...pick(MAYORS)() });
  for (const c of calls) { // one at a time, so that a fault names its decision
    const x = askCountry(C, [c, { fn: 'country' }]), t = c.a.t + (c.a.t === 'policy' ? ' ' + c.a.k : ''); if (x.results[0] && plain(C) !== plain(x.country)) { fault(`week ${w}, ${JSON.stringify(c.a)} was refused and changed something: ${x.results[0]}`); if (process.env.SHOW) { const d = (a, b, p) => { if (a && b && typeof a === 'object' && typeof b === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) d(a[k], b[k], p + '.' + k); } else if (a !== b) console.log(w, t, p, a, b); }; d(C.towns, x.country.towns, ''); } } C = x.country;
    (x.results[0] ? refused : made)[t] = ((x.results[0] ? refused : made)[t] || 0) + 1;
    for (const y of x.results[1]) fault(`week ${w}, ${JSON.stringify(c.a)}: ${y}`);
    check(`week ${w}, ${JSON.stringify(c.a)}`, C);
  }
  if (C.towns.some(S => S.over?.rising)) { last = `uprising in week ${C.towns[0].week}`; break; }
  const t = performance.now(), x = askCountry(C, [{ fn: 'week' }, { fn: 'country' }, { fn: 'mismatches', town: 0 }, { fn: 'mismatches', town: 1 }]); ms += performance.now() - t; C = x.country;
  for (const y of x.results.slice(1).flat()) fault(`week ${w}: ${y}`);
  check(`week ${w}`, C); if (w % 48 === 47) seen.push(C);
  if (faults.length >= 8) break;
}
// The same decisions in the same weeks, many weeks in one call and without saving in between
const end = C.towns[0].week;
let again = start(), at = 0, i = 0;
for (const was of [...seen, C]) { // year by year, so that a difference is found where it begins
  const calls = [], to = was.log.length, stop = was.towns[0].week;
  for (; i < to; i++) { const [w, town, a] = was.log[i]; if (w > at) calls.push({ fn: 'week', n: w - at }), at = w; calls.push({ fn: 'do', town, a }); }
  if (stop > at) calls.push({ fn: 'week', n: stop - at }), at = stop;
  again = askCountry(again, calls).country;
  if (plain(again) === plain(was)) continue;
  fault(`a replay gives another game before week ${stop}`);
  for (const t of [0, 1]) for (const k in was.towns[t]) if (JSON.stringify(sorted(was.towns[t][k])) !== JSON.stringify(sorted(again.towns[t][k]))) fault(`town ${t}: ${k} differs: ${JSON.stringify(was.towns[t][k])?.slice(0, 80)} and ${JSON.stringify(again.towns[t][k])?.slice(0, 80)}`);
  break;
}
const T = C.towns;
console.log(JSON.stringify({ side, pair: `${one}-${two}`, weeks: end, last, ms: +(ms / Math.max(1, end)).toFixed(1), size: Math.round(JSON.stringify(C).length / 1024), treasury: T[0].money.state, loans: T[0].loans.length, term: T.map(S => S.term), foe: T.map(S => S.foe.power), past: T.map(S => S.past.map(p => p.votes)), moved: C.link.left, made, refused, faults }));
process.exitCode = faults.length ? 1 : 0;
