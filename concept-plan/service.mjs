// Fourth version: adds willingness to serve (falls with higher education), rare military breakthroughs and Lanchester's square law.
// Made-up numbers. Run: node schooling.mjs [games]
const G = +process.argv[2] || 600;
const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// Share of tax needed to serve everyone at each level. University is dearest and useless without the levels below.
export const COST = { primary: .06, vocational: .08, university: .14 };
const L = { none: [.4, 0, 0], primary: [1, 0, 0], middle: [1, 1, 0], elite: [.6, .1, .9], all: [1, 1, 1] };
const S = {};
for (const [k, n] of [['none', 'little schooling'], ['primary', 'primary only'], ['middle', 'primary + vocational'], ['elite', 'university first'], ['all', 'all three levels']])
  for (const a of [.06, .18]) S[n + (a > .1 ? ', strong army' : ', small army')] = { lv: L[k], army: a };
export function play(p, seed, c, levels = true) {
  const r = rng(seed); let P = .35, V = .05, U = .02, T = c.start, F = 1, K = .7, D = .3, kids = .33, work = .59, old = .08, peace = 0, sup = 55, away = 0, used = 0, sum = 0, wars = 0, B = 1, field = 0;
  for (let y = 1; y <= 150; y++) {
    F *= 1.012; const gap = Math.min(1.1, T / F), lv = away ? L.primary : p.step ? [1, y > 8 ? 1 : 0, gap * (.5 + .5 * K) > p.step ? 1 : 0] : p.lv, armyWish = away ? .1 : p.step && p.army === 'watch' ? (c.rival > .7 ? .18 : .1) : p.army;
    // Without levels: one school budget lifts everything together, as in the earlier model.
    let cost = levels ? COST.primary * lv[0] + COST.vocational * lv[1] + COST.university * (c.dear ? 1 + 1.2 * (1 - Math.min(1, gap)) : 1) * lv[2] : .28 * (lv[0] + lv[1] + lv[2]) / 3;
    const g = levels ? lv : Array(3).fill((lv[0] + lv[1] + lv[2]) / 3);
    P += .08 * (g[0] - P); V += .06 * (Math.min(g[1], P) - V); U += .04 * (Math.min(g[2], .3 + .7 * P) - U);
    const jobs = Math.min(1, Math.max(.05, gap * 1.1) * (.5 + .5 * K)), used4 = Math.min(U, jobs), idle = U - used4; // graduates need advanced firms
    const Y = 100 * T * (.6 + .2 * P + .2 * V) * (.5 + .5 * K) * work / .6, tax = .3 * Y;
    const interest = Math.min(tax * .5, (.03 + .05 * Math.max(0, D - .6)) * D * Y), welfare = Math.min(tax * .45, tax * .9 * Math.max(0, old / work - .14));
    const army = armyWish * (1 - .5 * (P + U) / 2 * Math.min(1, peace / 40)), upkeep = .12, health = .13;
    const cash = Math.max(0, tax * (1 - cost - army - upkeep - health) - interest - welfare);
    D = Math.max(0, D + Math.max(0, cost + army + .25 + (interest + welfare) / tax - 1) * .3 - .002);
    K = Math.min(1, K + .02 * (1 - K));
    // Copying what others know needs broad skills; inventing at the frontier needs universities.
    T *= 1 + .035 * Math.max(0, 1 - gap) * (.25 * P + .75 * V) * c.trade + .002 + .013 * used4 * gap;
    if (T > F) F = T;
    const born = work * (3.3 - .9 * P - .3 * V - .6 * U) / 60, grown = kids / 20, retire = work / 45, die = old / 15, leave = .012 * idle + .004 * U * (1 - gap);
    kids += born - grown; work += grown - retire - leave * work; old += retire - die; U = Math.max(0, U - leave * .6);
    peace++; const strength = army / .1 * (work / .6) * Math.sqrt(T) * (.7 + .3 * P + .3 * used4), prize = Math.sqrt(Y / 100) * (.5 + c.rival);
    let danger = Math.max(0, prize - strength);
    if (c.mil) {
      const funded = army / .1 * (work / .6), willing = 1.7 * (work / .6) * (1 - (c.mil > 1 ? (c.mil - 2 || .75) * U + .1 * P : 0)); // people who would serve
      const N = Math.min(funded, willing); field += N;
      if (r() < .025 * used4) B *= 1.6; B += (1 - B) * .06; // a breakthrough about every 40 years at best; rivals catch up
      const R = .5 + c.rival; danger = Math.min(1.5, Math.max(0, Math.sqrt(Y / 100) * R * R - gap / .7 * B * N * N));
    }
    if (r() < .06 * danger) { wars++; peace = 0; K = Math.max(.2, K - .3); D += .25; T *= .96; work *= .97; sup -= 8; }
    if (r() < .06) K = Math.max(.2, K - .1 * r());
    const lives = (Y * .7 + cash) / (kids + work + old); if (!used) used = lives * 1.03;
    const policy = Math.max(0, Math.min(100, 50 + 250 * (lives / used - 1.004) - 40 * idle)); used += .15 * (lives - used);
    sup += .4 * ((.4 + .4 * P) * policy + (.6 - .4 * P) * 42 - sup); sum += lives;
    if (away) away--; else if (y % 5 === 0 && sup < 41) { away = 5; sup = 50; }
  }
  return { lives: sum / 150, wars, field: field / 150 };
}
const STEP = {};
for (const [n, v] of [['early', .35], ['middle', .55], ['late', .75]]) for (const [a, m] of [['small', .06], ['strong', .18], ['adjusted', 'watch']]) STEP['in steps, university ' + n + ', ' + a + ' army'] = { step: v, army: m };
if (process.argv[1].endsWith('service.mjs')) for (const [title, levels, dear, steps, mil] of [['BEFORE (strength grows evenly with numbers)', true, 1, 0, 0], ['SQUARE LAW + rare breakthroughs', true, 1, 0, 1], ['SAME + higher education lowers willingness to serve', true, 1, 0, 2]]) {
  console.log('\n' + title); const S0 = S; { } const MIL = {}, win = {}, by = {}, tot = {}, gapSum = [0, 0];
  for (let i = 0; i < G; i++) { const q = rng(i * 77 + 3), c = { start: .15 + .85 * q(), rival: 1.4 * q(), trade: .3 + .9 * q() }, res = [];
    const SS = steps ? { ...S0, ...STEP } : S0; c.dear = dear; c.mil = mil; for (const k in SS) { const x = play(SS[k], i * 31 + 5, c, levels); res.push([k, x.lives]); tot[k] = (tot[k] || 0) + x.lives; const m = MIL[k] = MIL[k] || [0, 0]; m[0] += x.wars; m[1] += x.field; }
    res.sort((a, b) => b[1] - a[1]); win[res[0][0]] = (win[res[0][0]] || 0) + 1; gapSum[0] += res[0][1] / res[1][1] - 1;
    const kind = (c.start < .45 ? 'poor start' : c.start > .75 ? 'rich start' : 'middle start') + (c.rival > .7 ? ', hostile' : ', calm'); by[kind] = by[kind] || {}; by[kind][res[0][0]] = (by[kind][res[0][0]] || 0) + 1; }
  for (const [k, n] of Object.entries(win).sort((a, b) => b[1] - a[1]).slice(0, 7)) console.log((100 * n / G).toFixed(0).padStart(4) + '%', k, '| average lives', (tot[k] / G).toFixed(0));
  if (mil) for (const k in MIL) if (/all three|vocational/.test(k)) console.log('     ', k, 'soldiers', (MIL[k][1] / G).toFixed(2), 'attacks', (MIL[k][0] / G).toFixed(1), 'lives', (tot[k] / G).toFixed(0));
  console.log('winner leads the second by', (100 * gapSum[0] / G).toFixed(1) + '% on average');
  if (levels) for (const k of Object.keys(by).sort()) { const n = Object.values(by[k]).reduce((a, b) => a + b); console.log(' ', k, '(' + n + '):', Object.entries(by[k]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([a, b]) => a + ' ' + (100 * b / n).toFixed(0) + '%').join(' | ')); }
}
