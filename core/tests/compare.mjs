// Plays games with the JavaScript rules and gives the same states to the C++ core. Every field must match in every digit.
// Usage: node core/tests/compare.mjs native|wasm [first seed index] [number of seeds]
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = f => new URL(f, import.meta.url), js = f => import(here('../../commcap-town/js/' + f).href);
const R = await js('rules.js'), P = await js('people.js'), E = await js('learning.js'), { makeTown } = await js('town.js'), { SEEDS } = await js('seeds.js');
const how = process.argv[2] || 'native', first = +process.argv[3] || 0, many = +process.argv[4] || 4;

// Other random numbers than the game's own, so that the tests do not disturb it
let dice = 12345;
const roll = n => (dice = (Math.imul(dice, 1103515245) + 12345) >>> 0, Math.floor((dice / 4294967296) * n));
const CALLS = {
  arrive: (S, c) => void P.arrive(S, S.groups[c.group], c.k),
  leave: (S, c) => void P.leave(S, S.groups[c.group], c.k),
  learning: S => void E.learning(S),
  birthdays: S => void P.birthdays(S),
  bills: S => E.bills(S),
};
const jobs = [], hits = {};
function sample(S) {
  const { town, ...open } = S, T = JSON.parse(JSON.stringify(open)), group = () => roll(T.groups.length), calls = [];
  // Half of the states are pushed to unusual places
  if (roll(2)) {
    T.policy.primary = roll(16) * 10; T.policy.trades = roll(16) * 10; T.policy.university = roll(16) * 10;
    T.young = roll(60); T.folk.formed += roll(4); T.week += roll(48);
    T.learn.adults.high = roll(90); T.learn.adults.trade = roll(300); T.learn.shops = roll(9);
    T.learn.away = T.learn.away.map(() => roll(80) / 7);
  }
  for (let i = roll(3); i > 0; i--) calls.push({ fn: 'arrive', group: group(), k: 1 + roll(4) });
  for (let i = roll(3); i > 0; i--) { const g = group(); if (T.groups[g].n > 20) calls.push({ fn: 'leave', group: g, k: 1 + roll(3) }); }
  calls.push({ fn: 'bills' }, { fn: 'learning' }); if (roll(2)) calls.push({ fn: 'birthdays' }, { fn: 'learning' });
  const request = JSON.stringify({ state: T, calls }), results = calls.map(c => CALLS[c.fn](T, c) ?? null);
  for (const c of calls) hits[c.fn] = (hits[c.fn] || 0) + 1;
  for (const n of T.news.slice(0, 6)) for (const w of ['opened a', 'has closed', 'come home', 'has died', 'stops working']) if (n.text.includes(w)) hits[w] = (hits[w] || 0) + 1;
  jobs.push({ request, want: JSON.parse(JSON.stringify({ state: T, results })), where: `${S.side} seed ${S.seed} week ${S.week}` });
}
for (const side of ['market', 'plan']) for (const seed of SEEDS.slice(first, first + many)) {
  const S = R.newGame(makeTown(seed), seed, 'normal', side), plans = Object.keys(R.PLANS);
  for (let w = 0; w < 1536; w++) {
    if (S.ask) R.act(S, { t: 'answer', id: S.ask.id, v: roll(R.ASKS[S.ask.id].opts.length) });
    if (w % 9 === 0) R.act(S, { t: 'build', plan: plans[roll(plans.length)], bid: side === 'plan' ? 'state' : Object.keys(R.BIDS)[roll(3)], d: ['harbour', 'old', 'quarry'][roll(3)] });
    if (w % 7 === 0) sample(S);
    R.step(S);
    if (S.over && R.act(S, { t: 'continue' })) break;
  }
}
const differ = (a, b, path = '') => {
  if (Object.is(a, b) || (a === 0 && b === 0)) return null;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return `${path}: JavaScript ${JSON.stringify(a)}, C++ ${JSON.stringify(b)}`;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = differ(a[k], b[k], `${path}.${k}`); if (d) return d; }
  return null;
};
let answers, t = performance.now();
if (how === 'wasm') {
  const core = await (await import(here('../build/commcap.mjs').href)).default();
  t = performance.now();
  answers = jobs.map(j => core.ccall('commcap_run', 'string', ['string'], [j.request]));
} else {
  const r = spawnSync(fileURLToPath(here('../build/commcap-native')), { input: jobs.map(j => j.request).join('\n') + '\n', maxBuffer: 2 ** 31 - 1, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`The native core stopped: ${r.error || r.signal || r.status} ${r.stderr}`);
  answers = r.stdout.trimEnd().split('\n');
}
const ms = performance.now() - t;
if (answers.length !== jobs.length) throw new Error(`${jobs.length} requests, ${answers.length} answers`);
const bad = jobs.map((j, i) => [j.where, differ(j.want, JSON.parse(answers[i]))]).filter(x => x[1]);
console.log(`${bad.length ? 'FAIL' : 'ok  '} ${how}: ${jobs.length} states, ${bad.length} differ, ${(ms / jobs.length).toFixed(2)} ms each`, JSON.stringify(hits));
for (const [w, d] of bad.slice(0, 8)) console.log('    ', w, d);
process.exit(bad.length ? 1 : 0);
