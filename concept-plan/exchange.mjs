// The state makes its money 20% cheaper in season 1. Made-up index numbers. Run: node exchange.mjs
// Prices change at once; buyers abroad and shoppers at home adjust 20% of the way each season.
function run({ inputs, debt }) {       // inputs = imported share of factory costs, debt = foreign loan payments per season
  const e = 0.8, price = e * (1 - inputs) + inputs;      // export price abroad
  const xGoal = Math.pow(price, -2.5), mGoal = Math.pow(1 / e, -0.7); let x = 1, m = 1, total = 0; const out = [];
  for (let t = 1; t <= 12; t++) {
    const before = 100 - 90, now = 100 * x * price - 90 * m;
    total += now - before; out.push(Math.round(now - debt));
    x += (xGoal - x) * 0.2; m += (mGoal - m) * 0.2;
  }
  return { before: 10 - debt, foreignMoneyPerSeason: out.join(' '), extraAfter12: Math.round(total), shopPrices: '+' + (100 * 0.3 * (1 / e - 1)).toFixed(1) + '% if 30% of goods are imported', loanCostAtHome: '+' + (100 * (1 / e - 1)).toFixed(0) + '%' };
}
console.log('own materials (10% imported inputs)', run({ inputs: 0.1, debt: 5 }));
console.log('imported materials (60%)', run({ inputs: 0.6, debt: 5 }));
