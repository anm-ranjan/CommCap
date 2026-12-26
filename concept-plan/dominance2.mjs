// Second version: adds Tommie's chain (schooling -> fewer births, dear labour, more welfare, long peace -> weak army -> attack).
// Does one strategy always win under the plan's rules? 150 years, random shocks, made-up numbers.
// Run: node dominance.mjs [games]
const G = +process.argv[2] || 400;
const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// shares of tax income; open = press freedom; the rest of the money reaches citizens directly
const S = {
  'schools + free press':      { school: .20, health: .15, upkeep: .12, research: .08, army: .08, charm: 0,   open: .9 },
  'balanced, half-open':       { school: .13, health: .15, upkeep: .12, research: .05, army: .10, charm: .04, open: .5 },
  'propaganda + closed':       { school: .05, health: .12, upkeep: .10, research: .04, army: .12, charm: .12, open: .1 },
  'schools + closed':          { school: .20, health: .15, upkeep: .12, research: .08, army: .08, charm: .06, open: .1 },
  'strong army first':       { school: .10, health: .12, upkeep: .12, research: .05, army: .22, charm: .03, open: .4 },
  'schools, then defence':  { school: .16, health: .13, upkeep: .12, research: .08, army: .20, charm: 0,   open: .7 },
  'give people money now':     { school: .06, health: .15, upkeep: .05, research: .01, army: .06, charm: .02, open: .5 },
};
function play(p, seed, start, fix, chain) {
  let kids = .3, work = .6, old = .1, peace = 0, wars = 0;
  const r = rng(seed); let E = .3, K = .8, T = 1, D = .3, H = .6, used = 0, sup = 55, away = 0, inOffice = 0, sum = 0, late = 0, Q = .35;
  const threat = fix === 2 ? r() * r() * 1.6 : 0, skilled = fix === 2 ? .15 + .85 * r() : 1; // hostile neighbour; share of graduates the local economy can use at first
  let use = skilled, army = .5; const weak = S['balanced, half-open'];
  for (let y = 1; y <= 150; y++) {
    const s = away > 0 ? weak : p, open = away > 0 ? .5 : p.open;
    const Y = 100 * start * T * (.6 + .4 * E) * (.4 + .6 * K) * (.7 + .3 * H) * (chain ? work / .6 : 1), tax = .3 * Y;
    const interest = Math.min(tax * .6, (.03 + .05 * Math.max(0, D - .6)) * D * Y), welfare = chain ? Math.min(tax * .45, tax * .9 * Math.max(0, old / work - .167)) : 0, cash = tax - interest - welfare;
    if (chain) { // schooling and city life cut births; open countries attract some migrants
      const perWoman = 2.9 - 1.5 * E, born = work * perWoman / 60, grown = kids / 20, retire = work / 45, die = old / 15, come = chain.migrants * open * .004;
      kids += born - grown; work += grown - retire + come; old += retire - die;
      // long peace makes voters move defence money elsewhere, more so where they have a say
      peace++; const spend = s.army * (1 - chain.lazy * open * Math.min(1, peace / 40));
      const strength = (spend / .1) * (work / .6) * Math.sqrt(T), prize = Math.sqrt(Y / 100) * (1.0 + .5 * chain.rival);
      if (r() < .06 * Math.max(0, prize - strength)) { wars++; peace = 0; K = Math.max(.2, K - .3); D += .25; work *= .97; T *= .96; sup -= 8; }
      T *= 1 - .002 * Math.max(0, 1 - work / .6) - .002 * Math.max(0, E - .6); // scarce, dear labour drives simple industry abroad
    }
    E += .05 * (Math.min(1, s.school / .2) - E); H += .1 * (Math.min(1, s.health / .15) - H);
    K = Math.max(.2, Math.min(1, K - .03 + .03 * Math.min(1.2, s.upkeep / .12)));
    use += .012 * (Math.min(1, K) - use); army += .15 * (s.army / .1 - army);
    T *= 1 + .003 + .009 * E * use * (.6 + .4 * open) + .05 * s.research * E * use;
    if (threat && r() < .05 * Math.max(0, threat - army * .5)) { K = Math.max(.2, K - .35); D += .25; T *= .94; sup -= 8; } // attacked while weakly defended
    const steal = .25 * (1 - open), shock = r() < .08 ? .05 + .15 * r() : 0;
    D = Math.max(0, D + shock * .3 - .002); if (r() < .12 * (1 - K)) K -= .08;
    let lives = Y * .7 + cash * (1 - s.school * .5 - s.research - s.army - s.charm) * (1 - steal); lives *= 1 - shock;
    if (chain) lives /= kids + work + old; // per person, so a bigger population does not count as a better life
    if (fix) { // counterweights: machines widen the gap unless money is shared; free press lets rivals meddle; closed states act faster in a shock
      Q = Math.max(.2, Math.min(.8, Q + .004 * E * open - .02 * Math.max(0, 1 - s.school - s.health - s.upkeep - s.research - s.army - s.charm - .33)));
      lives *= 1.12 - .35 * Q; if (open > .6 && r() < .10) sup -= 6 * (1 + Q); if (shock && open < .3) lives *= 1 + shock * .5;
    }
    if (!used) used = fix === 2 ? lives * (1 + .5 * (s.school + s.research - .1)) : lives; // people remember what they had before the money went to schools
    const policy = Math.max(0, Math.min(100, 50 + 250 * (lives / used - 1.004))); used += .15 * (lives - used);
    const w = .25 + .65 * (E + open) / 2, now = w * policy + (1 - w) * (35 + 250 * s.charm);
    sup += .4 * (now - sup); sum += lives; if (y > 100) late += lives;
    if (away > 0) away--; else { inOffice++; if (y % 5 === 0 && sup < 42) { away = 5; sup = 50; } }
  }
  return { wars, old: old / work, lives: sum / 150 / (chain ? 1 : 1), late: late / 50, office: inOffice / 150 };
}
const print = (title, fix, mk) => {
  console.log('\n' + title); const win = {}, tot = {};
  for (let i = 0; i < G; i++) { const q = rng(i + 9), start = .7 + .6 * q(), chain = mk(q); let b = null;
    for (const k in S) { const x = play(S[k], i * 31 + 5, start, fix, chain); const t = tot[k] = tot[k] || [0, 0, 0, 0]; t[0] += x.lives; t[1] += x.office; t[2] += x.wars; t[3] += x.old; if (!b || x.lives > b[1]) b = [k, x.lives]; }
    win[b[0]] = (win[b[0]] || 0) + 1; }
  for (const k in S) console.log(k.padEnd(24), 'lives', (tot[k][0] / G).toFixed(0).padStart(4), '| office', (100 * tot[k][1] / G).toFixed(0) + '%', '| wars', (tot[k][2] / G).toFixed(1), '| old per 100 workers', (100 * tot[k][3] / G).toFixed(0), '| best in', (100 * (win[k] || 0) / G).toFixed(0) + '%');
};
print('A. first model, nothing added', 0, () => null);
print('B. + the chain, few migrants, calm rivals', 0, () => ({ migrants: .5, lazy: .6, rival: 0 }));
print('C. + the chain, rivals from calm to aggressive', 0, q => ({ migrants: q(), lazy: .6, rival: 2 * q() }));
print('D. as C, plus drawbacks of openness and unequal starts', 2, q => ({ migrants: q(), lazy: .6, rival: 2 * q() }));
