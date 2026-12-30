// Writes a town and its state the way another engine draws it, for example Godot. Reads the game, never changes a rule.
// town.json never changes during a game. Each state file is one moment. The format is described in /archive/CommCap/godot/3D_Godot_Handover.md on Jarvis.
// Usage: node tools/snapshot.mjs <folder> [seed ...]     three towns if no seed is given
import { mkdirSync, writeFileSync } from 'node:fs';
import { makeTown } from '../js/town.js';
import { SEEDS } from '../js/seeds.js';
import * as R from '../js/rules.js';
import * as Core from '../js/core.js';
import { makeLife } from '../js/life.js';
import { makeTraffic } from '../js/traffic.js';
import { FORMAT, townOf, stateOf } from '../js/scene.js';
export { FORMAT, townOf, stateOf };

if (process.argv[1] && import.meta.url.endsWith('tools/snapshot.mjs') && process.argv[1].endsWith('snapshot.mjs')) {
  const [dir, ...seeds] = process.argv.slice(2);
  if (!dir) { console.error('Usage: node tools/snapshot.mjs <folder> [seed ...]'); process.exit(1); }
  await Core.ready;
  for (const seed of seeds.length ? seeds.map(Number) : [SEEDS[0], SEEDS[1], SEEDS[6]]) {
    const T = makeTown(seed), out = `${dir}/town-${seed}`, put = (f, x) => writeFileSync(`${out}/${f}.json`, JSON.stringify(x)); mkdirSync(out, { recursive: true });
    const look = S => { const life = makeLife(T), traffic = makeTraffic(T, life); life.sync(S); traffic.sail(); for (let i = 0; i < 400; i++) { life.tick(0.05, 0); traffic.tick(S, 0.05); } return stateOf(T, S, life, traffic); };
    const first = Core.newGame(T, seed, 'calm', 'market'); for (let i = 0; i < 6; i++) Core.step(first); // with households and goods in their places, and carts under way
    put('town', townOf(T)); put('state-start', look(first));
    // Not a real game: every site is built and every variant shows, so that each asset can be seen in its place
    const full = structuredClone(first), firms = ['cannery', 'furniture', 'engines', 'appliances']; let n = 0;
    for (const l of full.lots) { if (l.as) l.kind = l.as, delete l.as; if (l.kind === 'taken') continue; l.on = 1; const most = { works: 3, station: 2, ...R.GROW }[l.kind]; if (most) l.up = l.id % (most + 1); }
    const x = look({ ...full, tram: true, life: { ...full.life, drive: 0.4 } /* 16 cars */, strike: { at: 'mill' } /* a crowd with boards */, lines: Object.fromEntries(Object.keys(T.land).map(d => [d, 1])), bridge: { ...full.bridge, open: true, shut: 0 } }); x.homeLight = 1; x.example = 'made up: everything built'; // the tram runs from the start, so that carts keep to the edges
    for (const l of x.lots) { const kind = full.lots[l.id].kind; if (kind === 'works') l.firm = firms[n++ % 4]; if (kind === 'shop') { l.shutters = l.id % 3; l.neglect = l.id % 5; } if (['mill', 'kiln', 'station'].includes(kind)) l.smoke = 1; if (kind === 'cottage' && l.id % 17 === 0) /* a few building sites, too */ { l.built = false; l.site = 0.5; } }
    put('state-full', x); console.log(`town ${seed}: ${x.lots.length} lots, ${T.trees.length} trees, ${x.people.length} people, ${x.carts.length} carts`);
  }
}
