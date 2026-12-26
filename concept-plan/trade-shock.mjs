// One good (cloth), one territory. What happens to its mills when the tariff goes? Run: node trade-shock.mjs
// Index numbers, all chosen for the test: demand 100, home cost 10, foreign price 7, 40 seasons.
export const P = { demand: 100, cost: 10, foreign: 7, scale: 0.3, choosy: 8, shrink: 0.25, grow: 0.06, squeeze: 0.35 };
export function run(tariffAt, { modernise = 0, plan = false } = {}, seasons = 40) {
  let cap = 80, skill = 1, squeeze = 0, revenue = 0, support = 0; const out = [];
  for (let t = 0; t <= seasons; t++) {
    const tariff = tariffAt(t);
    // Small mills cost more per bolt: this is what makes a lost industry hard to win back.
    const cost = P.cost * skill * Math.pow(80 / Math.max(cap, 4), P.scale);
    const world = P.foreign * (1 + squeeze), imp = world * (1 + tariff);
    const share = 1 / (1 + Math.pow(cost / imp, P.choosy));
    const wanted = P.demand * share, home = plan ? 80 : Math.min(cap, wanted), imports = P.demand - home;
    const price = (home * (plan ? Math.min(cost, imp) : cost) + imports * imp) / P.demand;
    revenue += imports * world * tariff;
    if (plan) support += Math.max(0, cost - imp) * home;
    out.push({ t, jobs: Math.round(home / 0.8), price: +price.toFixed(2), tariff });
    if (plan) skill *= 1.004; // protected mills with no rival slowly fall behind
    else {
      cap += wanted < cap ? (wanted - cap) * P.shrink : Math.min(wanted - cap, cap * P.grow);
      if (modernise && t >= 4 && t < 4 + modernise) { skill *= 0.96; support += 25; }
    }
    // Once the home rival is gone, the foreign seller raises its price over time.
    squeeze += (P.squeeze * Math.max(0, imports / P.demand - 0.5) * 2 - squeeze) * 0.12;
  }
  return { out, revenue: Math.round(revenue), support: Math.round(support) };
}
const cut = 4, T = 0.7;
export const cases = {
  'Keep the tariff': run(() => T),
  'Drop it at once': run(t => t < cut ? T : 0),
  'Drop it, restore at season 16': run(t => t < cut || t >= 16 ? T : 0),
  'Lower it over 12 seasons and modernise': run(t => t < cut ? T : Math.max(0, T * (1 - (t - cut) / 12)), { modernise: 12 }),
  'Drop it, state keeps every mill open': run(t => t < cut ? T : 0, { plan: true }),
};
for (const [k, r] of Object.entries(cases)) console.log(k.padEnd(40), 'jobs', [0, 4, 8, 12, 16, 20, 28, 40].map(t => r.out[t].jobs).join(' '), '| price', [0, 5, 12, 20, 40].map(t => r.out[t].price).join(' '), '| tariff income', r.revenue, 'support', r.support);
