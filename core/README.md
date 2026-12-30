# CommCap core

The rules of the game in C++. The browser uses them through WebAssembly, and Unreal or Godot will use the same files later. Every rule that stays has been moved. The game runs on it since 27 December 2026, through `commcap-town/js/core.js`.

**The core plays in two ways.** Without the field `households` the twelve groups decide, exactly as in JavaScript, and `compare.mjs` guards that. With it, every household has its own purse, needs, trust and vote. Both use the same formulas: a `Who` is a group or one household.

| Path | What it holds |
| --- | --- |
| `src/api.cpp` | The only door into the core: `commcap_run`, JSON in and JSON out |
| `src/state.*` | The state of one game |
| `src/people.*`, `src/learning.*` | Ported rules, one file for each JavaScript module |
| `src/needs.*`, `src/wants.*` | What people lack and why, on both sides, and their wishes for a better life |
| `src/politics.*`, `src/foe.*` | The opponent's campaign, promises, debates, votes, and your work in opposition. |
| `src/households.*` | Single households: who comes, leaves, retires, and changes work. How many work in each trade is still decided for the groups |
| `src/hardship.*` | How long each household has been out of work, and how far that has worn it down: its health, and how often employers pass it over |
| `src/street.*` | What worn-down households do to their neighbours: theft, fear, blame for the town, and shops that close shutters and open them again. A street is a shop and its customers |
| `src/kin.*` | Pensioners who cannot pay for a home: family first, then a state-run home for the old, then the street, and the way back |
| `src/retire.*` | Savings for old age, owners who retire, and private homes for the wealthy |
| `src/site.*` | Rent by place, and what a home is worth to a household: the way to work, the rent and the centre |
| `src/allot.*` | The rule for homes on the communist side: closest to work, longest wait, or officials first |
| `src/land.*` | New land at the edge of a district: who opens it, who builds there, and why nobody does |
| `src/spirits.*` | The communist side: hours at work with nothing to do, what makes people drink, the price of spirits, and what drinking costs at work and at the machines |
| `src/who.*` | Whose needs or purse are meant, a group or a household. Shares payments among households, collects bills, and changes trust |
| `src/link.*` | The way between two towns: which families move, what merchants send, and that nothing gets lost on it. The first part of the second town, not in the game yet |
| `src/local.*` | What grain and timber cost in a town that is not alone |
| `src/roads.*` | The streets as whole steps, and the minutes between two lots on foot, by ferry or by tram, also on the lines to new land |
| `src/places.*` | Where each household lives and works. People look for a free home near their work |
| `src/remedies.*` | What the player can do about each need. Each remedy is tried on a copy of the town, and the gain is measured |
| `src/govern.*` | The opponent in office: the first orders, and two remedies a month |
| `src/economy.*`, `src/ledger.*` | Money, goods, credit and prices as the state remembers them, and the only functions that move money and goods |
| `src/bank.*`, `src/loans.*` | The town bank, small businesses, big firms and the court. Loans from abroad and from citizens |
| `src/prices.*`, `src/deals.*` | World prices, the open market, partners and their tariffs. Trade deals and ships |
| `src/goods.*` | One table for all goods and one for all factories. A new good is a new row |
| `src/stores.*` | Where goods lie, and the carts that move them. Only with households |
| `src/works.*`, `src/firms.*` | Building sites, wear and accidents. Private firms: when they come, grow, shrink and leave |
| `src/week.*` | `step()`: one week of the whole game. Holds the capitalist week and what both sides share |
| `src/planning.*` | The communist week: state firms, targets and reports, queues, worn machines, the party, and its own decisions |
| `src/questions.*` | Warnings, disasters, partners who change, and what every answer does |
| `src/arrivals.*` | Families who come in waves |
| `src/decisions.*` | `act()`: every decision of the player, answers and the next term included. |
| `src/facts.*` | What the town is like this week: roads, strikes, fever, prices, wages and every setting of the player |
| `src/profile.*` | What each kind of household is like, as a table |
| `api.cpp`: `look`, `families` | What the screens ask for: the whole town in one call, and one line for each household |
| `src/json.hpp`, `src/num.hpp` | JSON, rounding and random numbers |
| `tests/compare.mjs` | Gives the same states to both versions and compares every field |
| `tests/households.mjs` | Plays whole campaigns with households. Counts goods, purses, trust, the vote, homes, places of work and ways again, and saves and loads every week |
| `tests/remedies.mjs` | Asks single households what they lack, and whether the player can do something about it now |
| `tests/stores.mjs` | Goods in places: a quiet town lacks nothing, shocks empty the shops, and the answers the player gets do help |
| `tests/street.mjs` | A slump forced on purpose: people are worn down, goods are stolen, shutters close, everybody who minds has a remedy, and the town recovers |
| `tests/oldage.mjs` | The pension falls for three years and recovers: pensioners move in with family in different weeks, everybody who minds has a remedy, and they get homes of their own again |
| `tests/carehomes.mjs` | State-run homes for the old on both sides: nobody waits while a place and a room are free, the advice would help, and a cut empties them slowly |
| `tests/retire.mjs` | Twenty years of savings for old age: no money appears or gets lost, private homes are used, and no wealthy pensioner lives in a state-run home |
| `tests/site.mjs` | Rent by place over years: the average stays, no rent jumps, few families move, and the homes near the centre fill with money |
| `tests/allot.mjs` | The same town under each of the three rules for homes: each has its strength and its price, and whoever minds the favours has a remedy |
| `tests/tram.mjs` | Tram lines to new land: every way is counted again step by step, whoever has a long way is offered the line, and the same town with and without it |
| `tests/land.mjs` | The same town with and without new land, on both sides, and new land in an old save |
| `tests/spirits.mjs` | Machines that break down again and again, at three prices of spirits: people stand around and drink, everybody who minds has a remedy, it passes after the repairs, and no extreme price earns the most |
| `tests/answers.mjs` | Patrols, public works and the youth centre, each tried alone in the same town in trouble: they do what the screen says, cost money, and stop when the money does |
| `tests/branch.mjs` | One town, one history, several answers to the same slump: every answer goes on from the same saved week. The fair way to compare answers |
| `tests/tools.mjs` | Runs `ways`, `foe` and `schools` from `commcap-town/tools` on the core |
| `tests/campaign.mjs` | Lets the careful players from `commcap-town/tools` play on the core, with households or with groups. `tests/player/` puts the core in the place of `rules.js` |
| `tests/link.mjs` | Two towns apart, with a track and with a road, without a player: who moves, and whether money, goods and people add up over both |
| `tests/country.mjs` | Two towns under one government, with a player who decides at random: one treasury, one set of laws, one vote, no trace of refused decisions, and the same game in a replay |
| `tests/speed.mjs` | How long the needs take in C++ and in JavaScript |

## Commands

```bash
core/build.sh native                      # any C++20 compiler
. ~/tools/emsdk/emsdk_env.sh              # on Jarvis, before building for the browser
core/build.sh wasm                        # also puts a copy into commcap-town/core, which the game loads. Commit that copy
node core/tests/compare.mjs native 0 2    # native or wasm, first town, number of towns. Run the parts side by side
node core/tests/households.mjs native 0 1 # native or wasm, first town, number of towns
node core/tests/remedies.mjs native 0 1   # native or wasm, first town, number of towns
node core/tests/stores.mjs native 0 1     # native or wasm, first town, number of towns
node core/tests/street.mjs native 0 1     # native or wasm, first town, number of towns
node core/tests/oldage.mjs native 0 1 50  # first town, number of towns, pension
node core/tests/carehomes.mjs native market 0 1 30 60 50  # market or plan, first town, number of towns, places, own share, pension
node core/tests/retire.mjs native 0 1 960   # first town, number of towns, weeks
node core/tests/site.mjs native 0 1 720     # first town, number of towns, weeks
node core/tests/allot.mjs native 0 1 288    # first town, number of towns, weeks
node core/tests/tram.mjs native market 0 1 432    # the same
node core/tests/land.mjs native market 0 1 480    # side, first town, number of towns, weeks
node core/tests/spirits.mjs native 0 1    # the same
node core/tests/link.mjs wasm market 0 1 road 480   # side, two towns, apart|track|road, weeks, plain|inland
node core/tests/country.mjs wasm market 0 1 1540     # side, two towns, weeks
node core/tests/answers.mjs native market 0 1  # market or plan, first town, number of towns
node core/tests/campaign.mjs wasm market 0 houses 4 # market or plan, town, houses or groups, terms. Takes minutes, so run it on Jarvis
node core/tests/branch.mjs wasm open 0 /tmp/town.json # then: COMMCAP_PIN=jobs=20 COMMCAP_SLUMP=456:528 node core/tests/branch.mjs wasm go 0 /tmp/town.json
node core/tests/speed.mjs native
```

## How a module is ported

1. Translate it without changing any rule. Fields it uses move from `rest` to typed fields in `state.hpp`.
2. Add its calls to `api.cpp` and to `compare.mjs`.
3. Every field must match in every digit, natively and in WebAssembly.

It also lets one C++ state live for two years at a time, with orders and answers on the way. Add `each` as the last value to compare every week by itself, which shows where a long run goes wrong first.

`compare.mjs` also counts the reasons that came up. All 60 should appear across the towns you run, or a part of the needs was not tested. Add `all` as the last value to list every answer to a political decision.

The whole port matches since 27 December 2026, and households decide for themselves since the same day. The design for them is in `docs/households-and-goods.md`.

## Rules for hosting

The game must run from any plain web host, such as Cloudflare Pages.

- **No server code.** Games are calculated and saved in the browser, so more players cost nothing.
- **One thread.** Threads in WebAssembly need special headers that some hosts cannot send.
- **Small files.** Watch the size of `commcap.wasm`. A phone should start the game in seconds.
- **Relative paths only**, so that the game also works in a subfolder.
- **No keys or secrets** in the page. Everybody can read what the browser loads.

## Keeping it fast

A week is calculated thousands of times when a computer player looks ahead, so a slow week makes every test slow.

- **What is the same for the whole town is worked out once.** `survey()` in `needs.cpp` and `offer()` in `wants.cpp` collect it, and every household only reads it. Do not call `hands()`, `carts()` or `factoryWatts()` for each household.
- **A household knows its group** through `kind`. Change the group only with `join()`.
- **Errors stay inside WebAssembly** (`-fwasm-exceptions`). The game needs Chrome 95, Firefox 100, Safari 15.2 or newer for it, all from 2022 or before.
- **Find slow places** with a web build linked with `--profiling-funcs` and `node --cpu-prof`. It shows the C++ functions by name.
- **A faster version must give the same results to the last digit.** Compare whole campaigns with the version before.
