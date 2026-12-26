// Stay in power by schooling people or by propaganda? Made-up index numbers. Run: node power.mjs
// weight = how much people judge you by their own lives; it rises with schooling. The rest is propaganda.
function run({ school, propaganda, oil, corrupt = 0 }) {
  let E = 0.4, skill = 1, used = 60; const out = {};
  for (let y = 1; y <= 40; y++) {
    E += 0.05 * (Math.min(1, school / 0.15) - E);
    skill *= 1 + 0.003 + 0.022 * E;                              // schooled countries take up new technology faster
    const wells = oil ? (y <= 25 ? 35 : Math.max(0, 35 - 7 * (y - 25))) : 0; // oil runs out from year 25
    const income = 100 * skill + wells;
    const lives = income * (1 - school - propaganda) * (1 - corrupt); // what reaches citizens
    const policy = Math.max(0, Math.min(100, 50 + 0.9 * (lives - used)));  // judged against what they are used to
    used += 0.12 * (lives - used); if (y === 1) used = lives * 0.97;
    const w = 0.3 + 0.6 * E, support = w * policy + (1 - w) * (30 + 400 * propaganda);
    if ([1, 10, 20, 30, 40].includes(y)) out[y] = `school ${(100 * E).toFixed(0)} income ${income.toFixed(0)} lives ${lives.toFixed(0)} support ${support.toFixed(0)}`;
  }
  return out;
}
for (const oil of [false, true]) {
  console.log('educate, oil', oil, run({ school: .15, propaganda: 0, oil }));
  console.log('propaganda, oil', oil, run({ school: .05, propaganda: .1, oil }));
}
console.log('propaganda, oil, corrupt', run({ school: .05, propaganda: .1, oil: true, corrupt: .25 }));
