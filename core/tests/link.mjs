// Two ordinary towns and a way between them, without a player. The same two towns live apart, with the old track, and with a road.
// The first town builds flats in years 2 to 4, the second builds none. In year 5 the first one gets a blow: half of its mill stands still for two years. Prints one line a year, and complains when money, goods or people do not add up.
// Usage: node core/tests/link.mjs native|wasm market|plan [first town] [second town] [apart|track|road] [weeks] [plain|inland] [grain that the harbour sends each week, communist side. Below zero: the inland town sends it]
// inland: both towns have prices of their own. The first one has a harbour, the second one woods and wide fields instead.
const [how = 'native', side = 'market', one = '0', two = '1', way = 'road', weeks = '480', kind = 'plain', send = '0'] = process.argv.slice(2);
process.env.COMMCAP_CORE = how;
const { ask, only, askCountry } = await import('./player/core.mjs'), js = f => import(new URL('../../commcap-town/js/' + f, import.meta.url).href);
const R = await js('rules.js'), { makeTown, roadMap } = await js('town.js'), { SEEDS } = await js('seeds.js');
const make = i => { const seed = SEEDS[+i], T = makeTown(seed), { town, ...open } = R.newGame(T, seed, 'calm', side); return ask({ ...open, map: roadMap(T) }, [{ fn: 'split' }]).state; };
let towns = [make(one), make(two)], link = { rng: 7, road: 0, apart: way === 'apart' };
if (kind === 'inland') towns[0].local = { sea: true }, towns[1].local = { sea: false, fields: 1.6, woods: 12, pile: 60, felled: 60, timber: 60 };
const faults = [], mean = (l, f) => l.reduce((t, x) => t + f(x), 0) / Math.max(1, l.length), r1 = x => Math.round(x * 10) / 10;
/** The town goes on without a player: questions get their first answer, no opponent governs, and the treasury never blocks anything */
const keep = (S, i, _, w) => {
  S.foe.power = false; S.over2 = 0; if (S.bridge.open) S.bridge.cond = 100;
  if (S.money.state < 9000) { S.money.abroad -= 9000 - S.money.state; S.money.state = 9000; }
  if (side === 'plan') S.fx = Math.max(S.fx, 4000);
  const c = [];
  if (side === 'plan' && kind === 'inland' && w === 0) c.push({ fn: 'do', a: { t: 'policy', k: 'grain', v: 200 }, foe: false }); // ships bring some grain, but only to the harbour
  if (S.over) c.push({ fn: 'do', a: { t: 'continue' }, foe: false });
  if (S.ask) c.push({ fn: 'do', a: { t: 'answer', id: S.ask.id, v: 0 }, foe: false });
  for (const [g, n] of [['timber', 40], ['machines', 4]]) if (S.goods[g] < n) c.push({ fn: 'do', a: { t: 'buy', g, n: n / 4 }, foe: false });
  if (i === 0 && w >= 48 && w < 200 && w % 24 === 0 && S.projects.length < 3) { for (const [g, n] of [['timber', 60], ['bricks', 90]]) if (S.goods[g] < n) c.push({ fn: 'do', a: { t: 'buy', g, n: 30 }, foe: false }); S.money.state += 9000, S.money.abroad -= 9000; c.push({ fn: 'do', a: { t: 'build', plan: 'flats', bid: side === 'plan' ? 'state' : 'solid', d: ['quarry', 'old', 'harbour'][(w / 24) % 3] }, foe: false }); }
  return c.length ? ask(S, c).state : S;
};
const abroad = () => towns.reduce((t, S) => t + Object.values(S.money).reduce((a, b) => a + b, 0), 0), sum = abroad();
for (let w = 0; w < +weeks; w++) {
  towns = towns.map((S, i) => keep(S, i, towns, w));
  if (w === 48 && way === 'road') link.road = 48;
  if (w >= 216 && w < 312) { const S = towns[0]; if (side === 'plan') { if (w % 10 < 7) S.jam.mill = 2; } else S.mill.jobs = Math.min(S.mill.jobs, 30); }
  // the player sends grain once the road is there, and the core has to refuse more than the way carries
  if (+send && w === 50) { const i = +send > 0 ? 0 : 1, r = ask(towns[i], [{ fn: 'do', a: { t: 'send', n: Math.abs(+send) }, foe: false }, { fn: 'do', a: { t: 'send', n: 5000 }, foe: false }]); if (r.results[0]) faults.push('refused: ' + r.results[0]); if (!r.results[1]) faults.push('took an impossible order'); towns[i] = r.state; }
  ({ towns, link } = askCountry({ towns, link, own: true }, [{ fn: 'week' }]).country);
  if (abroad() !== sum) faults.push(`week ${w}: ${abroad() - sum} crowns too many`);
  if (w % 8 === 7) towns.forEach((S, i) => { for (const x of [...R.audit(S), ...only(S, { fn: 'mismatches' })]) faults.push(`week ${w}, town ${i}: ${x}`); });
  if (kind === 'inland') for (const S of towns) { const l = S.local; if (l.pile !== l.felled + l.got - l.sold - l.sent || l.pile < 0 || !Number.isInteger(l.pile) || !Number.isInteger(l.parcel) || l.parcel < 0) faults.push(`week ${w}: the pile of timber does not add up`); }
  if (faults.length > 5) break;
  if ((w + 1) % 48) continue;
  console.log(JSON.stringify({ side, way, pair: `${one}-${two}`, year: (w + 1) / 48, left: link.left, towns: towns.map(S => { const H = S.households.list; return { n: H.length, homes: R.homes(S), rent: side === 'plan' ? undefined : r1(mean(Object.values(S.rent), x => x)), idle: H.filter(h => h.job === 'idle').length, homeless: H.filter(h => h.home == null && !h.with).length, mood: r1(mean(H, h => h.mood)), trust: r1(mean(H, h => h.trust)), kids: H.reduce((t, h) => t + h.kids.length, 0), votes: only(S, { fn: 'votes' }), queue: S.queue && Math.round(S.queue.food * 100), bread: r1(S.price.food), farm: r1(S.price.ownFood * 10) / 10, food: S.goods.food, ...(S.local && { grain: r1(S.local.grain * 100), timber: Math.round(S.local.timber), pile: S.local.pile, felled: S.local.felled }), farmers: r1(mean(H.filter(h => h.group === 'baraka'), h => h.mood)) }; }) }));
}
console.log(JSON.stringify({ side, way, pair: `${one}-${two}`, faults, link }));
process.exitCode = faults.length ? 1 : 0;
