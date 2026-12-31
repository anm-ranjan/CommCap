# CommCap, first town (stages 1 to 3)

Real-time town and trade game in the browser. The player funds and signs; the town builds itself.

**The game runs on the C++ rules** in `../core/`, built to WebAssembly and kept in `core/`. The rule files in `js/` still hold the tables and texts for the screens, and `core/tests/compare.mjs` uses them as the reference.

| File | What it holds | Needed for Unreal |
| --- | --- | --- |
| `js/rules.js` | Every rule. Plain JSON state in and out, one step is one week. Whole-number money, own random numbers. | Port this |
| `js/capital.js` | The capitalist side only: small businesses, bank credit, big firms and the court. | Port this |
| `js/people.js` | Children by age, births, growing up, old age, and the characters who retire, hand over or die. | Port this |
| `js/politics.js` | The opponent on both sides: campaign, promises, taking office, governing, and your work in opposition. | Port this |
| `js/learning.js` | Three levels of schooling, trained people, graduates, and what they are worth. | Port this |
| `js/firms.js` | What private firms weigh, their confidence, and how it makes them hire, build, shrink and leave. What a town may buy and sell on its own account. | Port this |
| `js/arrivals.js` | Families who come in waves, and the forecast of homes, clinics, school places, parks and power they need. | Port this |
| `js/wants.js` | What people want beyond the basics: tea and coffee, household machines, cars, and what stands in the way. | Port this |
| `js/trade.js` | What partners make and how that changes, tariffs on both sides, the home market for factory goods, and the four starting towns. | Port this |
| `js/planned.js` | The communist side: its weekly step, needs, events and orders. Shares the rest with `rules.js`. | Port this |
| `js/town.js`, `js/rng.js` | Town generator. Reserves the ground for everything first, including future buildings. | Port this |
| `js/electric.js` | Electric power: what homes and factories ask for, the coal it takes, and what a shortage does. | Port, done as `core/src/electric.*` |
| `js/core.js` | The way to the C++ rules: every week, every decision and every question of the screens goes through it. | Replace |
| `core/` | The built rules and `source.txt`, which names the sources they came from. Made by `core/build.sh wasm` on Jarvis. Copy it back and commit it. | Not needed |
| `js/check.js` | Independent inspector: overlaps, floating parts, slopes, access, crossings. | Port for tests |
| `js/seeds.js` | Start numbers that pass at the first draw. Made by `tools/seeds.mjs`. | Import |
| `js/stories.js` | What people say, the reasons in words, portraits. | Text only |
| `js/life.js` | Who walks where, what the carts carry and who waits for the ferry. Reads the state, never changes it, and knows no graphics. | Port or replace |
| `js/matters.js` | What needs the player today, most pressing first. Reads the state, knows no page. | Replace |
| `js/lenses.js` | What the five lenses show on the town: colours, labels, ways of goods. Reads the state, knows no page. | Replace |
| `js/report.js` | "Report a problem": one text file with the tester's words, the device, faults of the page and the saved game. Sends nothing by itself, and works when the game does not start. | Replace |
| `js/view.js`, `js/ui.js`, `css/`, `index.html` | Web graphics and screens. | Replace |
| `js/godot.js`, `engine/` | The normal town picture, drawn by Godot inside the page. The engine is not in git. Without it, or with `?view=old`, the page shows the simple picture from `view.js`. | Keep |
| `js/crowd.js` | Turns people, carts, trams and ships into one block of numbers for Godot. Knows neither the page nor Godot. | Replace |
| `js/engine_loader.js`, `js/view_choice.js`, `js/ratio.js` | Load the packed engine, choose the picture, and save on shadows and resolution on slow devices. | Replace |

Run locally: `python3 -m http.server`, then open http://localhost:8000.

`node tools/report.mjs <file>` reads a tester's report and checks that its game plays on. To play it yourself, open the game with `?reports` in the address, press "Report a problem" and choose the file. It replaces the game in that browser.

`node tools/snapshot.mjs <folder>` writes towns and their state as JSON for another engine. The 3D work in Godot reads these files.

After a change: `node tools/test.mjs` (speed, replay, money totals, balance) and `node tools/towns.mjs 1000` (faults in towns). `node tools/recipes.mjs 90` checks that no fixed recipe wins every time, while an adapting player does.
`node tools/ways.mjs` checks that every need has something the player can do about it, and `node tools/lenders.mjs bank` compares the lenders. `node tools/planner.mjs 0 1 normal` plays the communist side. `node tools/selling.mjs` compares four ways of selling.
`node tools/bank.mjs late` compares ways of handling the bank, and `node tools/money.mjs` counts sudden jumps in ordinary payments. `node tools/schools.mjs market 0 cut` plays four terms with schools cut, and `invest` in its place plays them with schools paid for.
`node tools/life.mjs market 0` checks that the people and carts you see match the numbers, stay on the roads and never use a missing bridge. The second value is a town from 0 to 29. Run it for `plan` too, and with `slump` as the last value to force one.

`node tools/core.mjs market 0` checks that the built rules are up to date, that every reason has a sentence, and that new games and old saves play on. `node tools/screens.mjs market 0` clicks through every screen in a simulated page. Run both for `plan` too.

`tools/browser.mjs` is not a test by itself. It lets a script play the game in a real Firefox on Jarvis, in a hidden window at phone width.
New fields in the state get a default in `migrate(S)`, so old saved games still load. Raise `VERSION` only when an old game cannot be carried over.
