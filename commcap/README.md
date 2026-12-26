# CommCap, first playable version

Turn-based strategy on a 3D globe: real coastlines, invented countries.

| File | What it holds | Needed for Unreal |
| --- | --- | --- |
| `js/rules.js` | Every rule. Plain JSON state in, state and events out. All tuning numbers are in `RULES`. | Port this |
| `js/ai.js` | The opponent. Uses only the public moves in the rules. | Port this |
| `data/territories.json` | Territories, homelands, sea links, starting lives, residents. | Import as is |
| `data/cells.json` | 4,700 land tiles with latitude, longitude, height and territory. | Import as is |
| `js/stories.js` | What residents say, and their portraits. | Text only |
| `js/globe.js`, `js/ui.js`, `css/`, `index.html` | Web graphics and screens. | Replace |

Run it locally from this folder with `python3 -m http.server`, then open http://localhost:8000.

Check the balance after changing a number: `node tools/simulate.mjs 200`.

Rebuild the map after changing territory `seeds`: install `world-atlas` and `topojson-client`, then run `node tools/build-map.cjs node_modules`.
