// Upkeep spending -> condition -> accidents. Made-up index numbers. Run: node upkeep.mjs
// 50 structures. Condition 1 = as new. Unrepaired wear adds up; risk grows steeply as condition falls.
const N = 50, WEAR = 0.03, BASE = 0.0005, K = 6;
for (const spend of [1, 0.75, 0.5, 0.25]) {
  let c = 0.95, sum = 0; const at = {};
  for (let t = 1; t <= 40; t++) {
    c = Math.max(0.05, c - WEAR * (1 - spend));
    sum += N * BASE * Math.exp(K * (1 - c)); // expected accidents this season
    if ([10, 20, 30, 40].includes(t)) at[t] = `${(100 * c).toFixed(0)}% cond, ${sum.toFixed(1)} accidents`;
  }
  console.log(`spend ${spend * 100}%`, JSON.stringify(at));
}
