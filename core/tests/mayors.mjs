// Mayors govern both towns, and nobody else decides anything. Compares them with towns that nobody looks after.
// Usage: node core/tests/mayors.mjs native|wasm market|plan [first town] [second town] [stars, 0: no mayors] [budget] [terms]
const [how = 'native', side = 'market', one = '0', two = '1', stars = '3', budget = '600', terms = '1'] = process.argv.slice(2);
process.env.COMMCAP_CORE = how;
const { ask, askCountry } = await import('./player/core.mjs'), js = f => import(new URL('../../commcap-town/js/' + f, import.meta.url).href);
const R = await js('rules.js'), { makeTown, roadMap } = await js('town.js'), { SEEDS } = await js('seeds.js');
const make = i => { const seed = SEEDS[+i], T = makeTown(seed), { town, ...open } = R.newGame(T, seed, 'calm', side); return ask({ ...open, map: roadMap(T) }, [{ fn: 'split' }]).state; };
let C = askCountry({ towns: [make(one), make(two)], link: { rng: 7 } }, []).country;
const pools = C.mayors.town.map(o => o.pool.map(p => p.stars));
if (+stars) { for (const o of C.mayors.town) o.pool[0].stars = +stars; for (const town of [0, 1]) for (const a of [{ do: 'hire', n: C.mayors.town[town].pool[0].id }, { do: 'budget', n: +budget }]) { const x = askCountry(C, [{ fn: 'do', town, a: { t: 'mayor', ...a } }]); if (x.results[0]) throw new Error(x.results[0]); C = x.country; } }
const rows = [], done = {}, faults = []; let low = 1e9, warned = 0, alert = [null, null], plans = 0, ids = new Set();
for (let w = 0; w < 384 * +terms; w++) {
  for (const i of [0, 1]) if (C.towns[i].ask) C = askCountry(C, [{ fn: 'do', town: i, a: { t: 'answer', id: C.towns[i].ask.id, v: 0 } }]).country;
  if (C.towns[0].over) { if (C.towns[0].over.rising) break; C = askCountry(C, [{ fn: 'do', a: { t: 'continue' } }]).country; }
  const x = askCountry(C, [{ fn: 'week' }, { fn: 'country' }, { fn: 'mismatches', town: 0 }, { fn: 'mismatches', town: 1 }]); C = x.country;
  for (const y of x.results.slice(1).flat()) if (faults.length < 5) faults.push(`week ${w}: ${y}`);
  low = Math.min(low, C.towns[0].money.state);
  C.mayors.town.forEach((o, i) => { if (o.alert && o.alert.w !== alert[i]) alert[i] = o.alert.w, warned++; for (const p of o.mayor?.plans || []) if (!ids.has(p.id)) ids.add(p.id), plans++; for (const d of o.mayor?.done || []) if (d.w === C.towns[0].week || d.w === C.towns[0].week - 1) { const k = d.text.replace(/ in (Old Town|Quarry Hill|Harbour)/, ''); if (d.w === C.towns[0].week) done[k] = (done[k] || 0) + 1; } });
  if (w % 96 === 95) rows.push(askCountry(C, [{ fn: 'glance' }]).results[0].map(g => [g.here, g.families, g.homeless, g.out]));
}
console.log(JSON.stringify({ side, pair: `${one}-${two}`, stars: +stars, budget: +budget, votes: C.towns[0].past.map(p => p.votes), rising: !!C.towns[0].over?.rising, week: C.towns[0].week, rows, cash: Math.round(C.towns[0].money.state), low: Math.round(low), pools, plans, warned, mayor: C.mayors.town.map(o => o.mayor && [o.mayor.who.stars, Math.round(o.mayor.fund)]), done, faults }));
if (faults.length) process.exitCode = 1;
