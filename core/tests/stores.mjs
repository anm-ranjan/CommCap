// Goods in places and the carts: a quiet town lacks nothing, shocks empty the shops for a while, and the answers the player gets do help.
// Usage: node core/tests/stores.mjs native|wasm [first town] [number of towns]
process.env.COMMCAP_CORE = process.argv[2] || 'native';
const { ask } = await import('./player/core.mjs'), js = f => import(new URL('../../commcap-town/js/' + f, import.meta.url).href);
const R = await js('rules.js'), { makeTown, roadMap } = await js('town.js'), { SEEDS } = await js('seeds.js');
const first = +process.argv[3] || 0, many = +process.argv[4] || 1, faults = [], rows = [], steps = n => Array.from({ length: n }, () => ({ fn: 'step' }));
const check = (ok, text) => ok || faults.push(text);
/** The part of what people want that lies elsewhere in town, in % */
const late = S => { let l = 0, n = 0; for (const x of S.stores.list) for (const g of ['food', 'cloth']) if (x.shelves) (l += x.shelves[g].late * x.shelves[g].want), (n += x.shelves[g].want); return (l / n) * 100; };
const run = (S, n) => ask(S, steps(n)).state;
for (const seed of SEEDS.slice(first, first + many)) for (const side of ['market', 'plan']) {
  const { town, ...open } = R.newGame(makeTown(seed), seed, 'calm', side), river = !open.bridge.open, where = `${side} seed ${seed}`;
  const S = run(ask({ ...open, map: roadMap(makeTown(seed)) }, [{ fn: 'split' }]).state, 10), row = { where, river, quiet: late(run(S, 6)) };
  check(row.quiet < 1, `${where}: ${row.quiet.toFixed(1)}% is late in a quiet town`);
  // Half the carts stand still, or nearly everybody has left the harbour
  let hit;
  if (side === 'market') hit = run({ ...S, strike: { at: 'port', left: 9 } }, 8);
  else { const r = ask(S, [{ fn: 'do', foe: false, a: { t: 'move', from: 'port', to: 'build', n: 22 } }, { fn: 'do', foe: false, a: { t: 'move', from: 'port', to: 'service', n: 17 } }, ...steps(8)]); check(!r.results[0] && !r.results[1], `${where}: ${r.results.slice(0, 2)}`); hit = r.state; }
  row.hit = late(hit);
  if (river || side === 'market') check(row.hit > 5, `${where}: only ${row.hit.toFixed(1)}% is late after the shock`);
  // Those who feel it get an answer that helps, and it helps for real
  if (row.hit > 5) {
    const H = hit.households.list.filter((h, i) => h.home != null && i % 25 === 0), all = ask(hit, H.map(h => ({ fn: 'needs', house: h.id }))).results;
    const sad = H.find((h, i) => all[i].list.some(n => n.parts.some(p => p.why === 'emptyshop')));
    check(sad, `${where}: nobody feels the empty shops`);
    if (sad) {
      const help = ask(hit, [{ fn: 'remedies', house: sad.id, only: 'cost' }]).results[0], id = side === 'market' ? 'settle' : 'carters', mine = help.find(r => r.id === id);
      row.answer = mine ? `${id} +${mine.gain}` : 'none';
      check(mine && !mine.no && (mine.gain > 0 || mine.slow), `${where}: ${id} is missing or helps nobody: ${help.map(r => r.id + ' ' + r.gain)}`);
    }
    const back = side === 'plan' && ask(hit, [{ fn: 'do', foe: false, a: { t: 'move', from: 'build', to: 'port', n: 22 } }, { fn: 'do', foe: false, a: { t: 'move', from: 'service', to: 'port', n: 12 } }]);
    if (back) check(!back.results[0] && !back.results[1], `${where}: ${back.results}`);
    const better = back ? back.state : { ...hit, strike: null };
    row.after = late(run(better, 16)); check(row.after < row.hit / 2, `${where}: still ${row.after.toFixed(1)}% late 16 weeks after the remedy`);
  }
  // Cloth from abroad has to be paid. With empty shelves the shops order more of it.
  if (side === 'market') {
    const bare = structuredClone(S), gone = bare.goods.cloth; for (const x of bare.stores.list) if (x.goods.cloth) x.goods.cloth = 0; bare.goods.cloth = 0; bare.used.cloth += gone; bare.money.shop += 20000; const full = structuredClone(S); full.money.shop += 20000;
    const a = run(full, 1), b = run(bare, 1), more = b.made.cloth - a.made.cloth, paid = b.money.abroad - a.money.abroad;
    row.ordered = more; check(more > 100 && paid > more * 4.5, `${where}: ${more} more pieces of cloth came, and abroad got only ${paid} for them`);
  }
  // A new bridge can bring another shop closer. The answer must be the same with and without a saved game in between.
  if (river) {
    const at = ask(S, [{ fn: 'stores' }, { fn: 'do', foe: false, a: { t: 'policy', k: 'upkeep', v: 100 } }]).state; at.bridge.open = true;
    const fresh = ask(at, [{ fn: 'stores' }]).results[0].shops, bricks = structuredClone(S);
    bricks.projects = [{ id: 900, plan: 'bridge', d: null, bid: side === 'plan' ? 'state' : 'solid', lot: 'bridge', since: 1, paid: 4, done: 3.98, parts: [100, 100, 100, 100], wait: null }];
    const r = ask(bricks, [{ fn: 'stores' }, ...steps(12), { fn: 'stores' }]), again = ask(r.state, [{ fn: 'stores' }]).results[0].shops;
    check(r.state.bridge.open, `${where}: the bridge did not open`); row.moved = fresh.filter((l, i) => l !== r.results[0].shops[i]).length;
    check(JSON.stringify(r.results.at(-1).shops) === JSON.stringify(again), `${where}: people go to other shops after the game is saved`);
  }
  rows.push(row);
}
console.log(`${faults.length ? 'FAIL' : 'ok  '} ${process.env.COMMCAP_CORE}: ${rows.length} towns, ${faults.length} faults`);
for (const r of rows) console.log('    ', JSON.stringify(r, (k, v) => (typeof v === 'number' ? +v.toFixed(1) : v)));
for (const f of faults) console.log('    ', f);
process.exit(faults.length ? 1 : 0);
