# CommCap core

The rules of the game in C++. The browser uses them through WebAssembly, and Unreal or Godot will use the same files later. Every rule that stays has been moved. The game still runs on the JavaScript rules in `commcap-town/js/`, and those are the reference until the new households are built here.

| Path | What it holds |
| --- | --- |
| `src/api.cpp` | The only door into the core: `commcap_run`, JSON in and JSON out |
| `src/state.*` | The state of one game |
| `src/people.*`, `src/learning.*` | Ported rules, one file for each JavaScript module |
| `src/needs.*`, `src/wants.*` | What people lack and why, on both sides, and their wishes for a better life |
| `src/politics.*`, `src/foe.*` | The opponent's campaign, promises, debates, votes, and your work in opposition. |
| `src/households.*` | Single households. For now they follow the twelve groups, and all totals stay the same |
| `src/roads.*` | The streets as whole steps, and the minutes between two lots on foot, by ferry or by tram |
| `src/places.*` | Where each household lives and works. People look for a free home near their work |
| `src/remedies.*` | What the player can do about each need. Each remedy is tried on a copy of the town, and the gain is measured |
| `src/govern.*` | The opponent in office: the first orders, and two remedies a month |
| `src/economy.*`, `src/ledger.*` | Money, goods, credit and prices as the state remembers them, and the only functions that move money and goods |
| `src/bank.*`, `src/loans.*` | The town bank, small businesses, big firms and the court. Loans from abroad and from citizens |
| `src/prices.*`, `src/deals.*` | World prices, the open market, partners and their tariffs. Trade deals and ships |
| `src/works.*`, `src/firms.*` | Building sites, wear and accidents. Private firms: when they come, grow, shrink and leave |
| `src/week.*` | `step()`: one week of the whole game. Holds the capitalist week and what both sides share |
| `src/planning.*` | The communist week: state firms, targets and reports, queues, worn machines, the party, and its own decisions |
| `src/questions.*` | Warnings, disasters, partners who change, and what every answer does |
| `src/arrivals.*` | Families who come in waves |
| `src/decisions.*` | `act()`: every decision of the player, answers and the next term included. |
| `src/facts.*` | What the town is like this week: roads, strikes, fever, prices, wages and every setting of the player |
| `src/profile.*` | What each kind of household is like, as a table |
| `src/json.hpp`, `src/num.hpp` | JSON, rounding and random numbers |
| `tests/compare.mjs` | Gives the same states to both versions and compares every field |
| `tests/households.mjs` | Splits the groups into households, plays whole campaigns, and compares all totals, homes, places of work and ways |
| `tests/speed.mjs` | How long the needs take in C++ and in JavaScript |

## Commands

```bash
core/build.sh native                      # any C++20 compiler
. ~/tools/emsdk/emsdk_env.sh              # on Jarvis, before building for the browser
core/build.sh wasm
node core/tests/compare.mjs native 0 2    # native or wasm, first town, number of towns. Run the parts side by side
node core/tests/households.mjs native 0 1 # native or wasm, first town, number of towns
node core/tests/speed.mjs native
```

## How a module is ported

1. Translate it without changing any rule. Fields it uses move from `rest` to typed fields in `state.hpp`.
2. Add its calls to `api.cpp` and to `compare.mjs`.
3. Every field must match in every digit, natively and in WebAssembly.

It also lets one C++ state live for two years at a time, with orders and answers on the way. Add `each` as the last value to compare every week by itself, which shows where a long run goes wrong first.

`compare.mjs` also counts the reasons that came up. All 60 should appear across the towns you run, or a part of the needs was not tested. Add `all` as the last value to list every answer to a political decision.

The whole port matches since 27 December 2026. New rules come next. The design for them is in `docs/households-and-goods.md`.

## Rules for hosting

The game must run from any plain web host, such as Cloudflare Pages.

- **No server code.** Games are calculated and saved in the browser, so more players cost nothing.
- **One thread.** Threads in WebAssembly need special headers that some hosts cannot send.
- **Small files.** Watch the size of `commcap.wasm`. A phone should start the game in seconds.
- **Relative paths only**, so that the game also works in a subfolder.
- **No keys or secrets** in the page. Everybody can read what the browser loads.
