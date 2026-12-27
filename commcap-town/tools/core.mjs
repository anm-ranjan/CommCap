// The game as the screens see it: the C++ rules in WebAssembly through js/core.js. A short check that takes seconds. The long tests are in core/tests.
// Usage: node tools/core.mjs market 0 (or plan, and a town from 0 to 29). Run both sides at the same time.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import * as Core from '../js/core.js';
import { makeTown } from '../js/town.js';
import { SEEDS } from '../js/seeds.js';
import { WHY, QUOTE, reason, voice, family } from '../js/stories.js';
await Core.ready;
const side = process.argv[2] || 'market', seed = SEEDS[+process.argv[3] || 0], T = makeTown(seed), here = f => new URL(f, import.meta.url);
let bad = 0;
const ok = (name, yes, more = '') => {
  if (!yes) bad++;
  console.log(yes ? 'ok  ' : 'FAIL', name, yes ? '' : more);
};

// 1. The built rules belong to the sources beside them
const src = here('../../core/src/'), files = readdirSync(src), hash = createHash('sha256');
for (const end of ['.cpp', '.hpp']) for (const f of files.filter(f => f.endsWith(end)).sort()) hash.update(readFileSync(new URL(f, src)));
ok('the built rules are as new as core/src', hash.digest('hex') === readFileSync(here('../core/source.txt'), 'utf8').trim(), 'run core/build.sh wasm on Jarvis and copy commcap-town/core back');

// 2. Every reason the core can give has a sentence and a voice
const [needs, wants] = ['needs.cpp', 'wants.cpp'].map(f => readFileSync(new URL(f, src), 'utf8')), whys = new Set();
for (const m of needs.matchAll(/\bL\(\s*\w+,\s*([^,]+),/g)) for (const w of m[1].matchAll(/"([a-z]+)"/g)) whys.add(w[1]);
for (const m of needs.matchAll(/\bway\("([a-z]+)"/g)) whys.add(m[1]);
for (const m of wants.matchAll(/\{"[a-z]+", "([a-z]+)", "([a-z]+)", "([a-z]+)"/g)) for (const w of m.slice(1)) whys.add(w);
const mute = [...whys].filter(w => !WHY[w] || !QUOTE[w]);
ok(`all ${whys.size} reasons have a sentence and a voice`, whys.size >= 60 && !mute.length, mute.join(', '));

// 3. New games and old saves play on, everything adds up, and every sentence is whole
const said = new Set(), broken = new Set();
function check(S, where) {
  for (const x of Core.mismatches(S)) broken.add(`${where}: ${x}`);
  if (Core.lives(S).size !== S.households.list.length) broken.add(`${where}: not every household has a line`);
  const some = S.households.list.filter((h, i) => i % 60 === S.week % 60);
  for (const x of [...S.groups, ...some])
    for (const n of Core.worst(S, x))
      for (const p of n.parts) {
        const one = x.group != null, t = reason(p, one ? null : x) + voice(one ? { id: x.group, n: 1 } : x, { pain: 99, parts: [p] }, family(one ? x : some[0] || S.households.list[0]));
        said.add(p.why);
        if (/undefined|NaN|null|\[object/.test(t)) broken.add(`${where} ${p.why}: ${t}`);
      }
  for (const [g, from, to, n] of S.stores.loads) if (!(n > 0) || !S.lots[from] || !S.lots[to] || from === to) broken.add(`${where}: a cart with ${n} ${g} from ${from} to ${to}`);
}
// both were saved in the town of start number 7
const saved = JSON.parse(readFileSync(here(`saves/stage2-${side}.json`)));
for (const [name, S] of [['new game', Core.newGame(T, seed, 'stormy', side)], ['old save', Core.migrate(saved, makeTown(7))]]) {
  const first = S.week, where = `${side} ${name}`;
  for (let w = 0; w < 160 && !S.over; w++) {
    if (S.ask) Core.act(S, { t: 'answer', id: S.ask.id, v: w % 3 });
    if (w % 25 === 3) Core.act(S, { t: 'build', plan: ['bridge', 'flats', 'clinic', 'school', 'tram'][(w / 25) | 0] || 'park', bid: side === 'plan' ? 'state' : 'solid', d: 'quarry' });
    Core.step(S);
    if (w % 10 === 0) check(S, `${where} week ${S.week}`);
  }
  ok(`a ${where} plays`, (S.week > first + 100 || S.over) && Number.isFinite(Core.votes(S)), `stopped in week ${S.week}`);
  const before = JSON.stringify(S), no = Core.act(S, { t: 'build', plan: 'park', bid: 'nobody', d: 'nowhere' });
  ok(`a ${where} refuses nonsense and stays as it was`, no && JSON.stringify(S) === before, String(no));
  const a = JSON.parse(before), b = JSON.parse(before);
  if (!S.over) Core.step(a), Core.step(b);
  ok(`a ${where} goes on the same after loading`, JSON.stringify(a) === JSON.stringify(b));
}
ok('everything adds up, and no sentence has a gap', !broken.size, [...broken].slice(0, 5).join('\n     '));
console.log(`     ${said.size} different reasons came up`);
if (bad) process.exitCode = 1;
