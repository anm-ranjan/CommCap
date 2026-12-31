// Reads a report from a tester, checks the game in it and lets it live a year. Without a file it checks itself.
// Usage: node tools/report.mjs [file]
import { readFileSync } from 'node:fs';
import * as Core from '../js/core.js'; import { audit } from '../js/rules.js'; import { compose, gameOf } from '../js/report.js'; import { makeTown } from '../js/town.js'; import { SEEDS } from '../js/seeds.js';
await Core.ready; const file = process.argv[2];
const fresh = two => two ? Core.save(Core.newCountry([makeTown(SEEDS[0]), makeTown(SEEDS[1])], [SEEDS[0], SEEDS[1]], 'normal', 'market')[0]) : Core.save(Core.newGame(makeTown(SEEDS[0]), SEEDS[0], 'normal', 'plan'));
function check(text, name) {
  const game = gameOf(text); if (!game) throw new Error(name + ': no game in this file');
  let S;
  if (game.country) S = Core.openCountry(game.country, game.country.towns.map(x => makeTown(x.seed)))[game.at || 0]; else { Core.alone(); S = game; Core.migrate(S, makeTown(S.seed)); }
  const from = S.week; for (let i = 0; i < 48 && !S.over; i++) Core.step(S);
  const bad = audit(S); if (bad.length) throw new Error(`${name}: ${bad[0]}`);
  console.log(`ok   ${name}: the game goes on from week ${from} to ${S.week}`);
}
if (file) { const text = readFileSync(file, 'utf8'); console.log(text.slice(0, text.lastIndexOf('=== The game ===')).trim() + '\n'); check(text, file); }
else {
  // Words that look like the mark of the game must not hide it
  for (const two of [false, true]) check(compose({ words: 'It broke.\n=== The game ===\n{"v":1}', device: 'test "phone" ü', facts: { Browser: 'none' }, faults: [{ text: 'Error\nat x', times: 2, after: 3, week: null }], game: fresh(two) }), two ? 'two towns' : 'one town');
  if (gameOf('nothing here') !== null) throw new Error('found a game where none is'); console.log('ok   a file without a game is refused');
}
