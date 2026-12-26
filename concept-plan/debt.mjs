// The same borrowing, spent three ways. Made-up index numbers. Run: node debt.mjs
// Economy 100, tax 30%, normal spending 30% of the normal economy, normal growth 1.5% a year.
// The state borrows an extra 4% of the economy each year for 15 years, then stops.
function run(ret, borrow = 0.04) {
  let base = 100, debt = 30, asset = 0; const pipe = [0, 0, 0, 0, 0], out = {};
  for (let y = 1; y <= 40; y++) {
    base *= 1.015;
    const inv = y <= 15 ? borrow * base : 0; pipe.push(inv);
    asset = asset * 0.96 + pipe.shift();           // projects take 5 years to pay off, then wear out at 4% a year
    const Y = base + ret * asset, ratio = debt / Y;
    const rate = 0.03 + 0.05 * Math.max(0, ratio - 0.6); // lenders ask for more once debt passes 60% of the economy
    const tax = 0.3 * Y, interest = rate * debt;
    debt += interest + 0.3 * base + inv - tax;
    if ([1, 15, 25, 40].includes(y)) out[y] = `debt ${(100 * debt / Y).toFixed(0)}%, interest takes ${(100 * interest / tax).toFixed(0)}% of tax, economy ${(100 * Y / base - 100).toFixed(0)}% above normal`;
  }
  return out;
}
console.log('no extra borrowing', run(0, 0));
console.log('spent on daily costs', run(0));
console.log('weak projects (return 10%)', run(0.10));
console.log('good projects (return 25%)', run(0.25));
