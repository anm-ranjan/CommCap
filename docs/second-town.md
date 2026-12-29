# The second town

Starting notes for stage 6, written on 29 December 2026. **Only the section "Decided" is agreed with Tommie. Everything else is a proposal by Claude, and nothing is built.**

## Decided

- Tommie wants the second town sooner (29 December). The rest of stage 5 is kept short.
- Order until then: finish the tests of centre and suburbs (done), fix the schools (measured: the rules work, only the test players need a change), then the second town.
- Culture, press and most of the new goods come after the second town. There they gain a purpose: towns can trade, specialise and compete for people.
- Water: Claude recommended a simple version or postponing it. Tommie agreed without choosing between the two, see question 1.
- From before: the country starts with two towns of different strengths, joined by roads, rail and ports that the player funds. Dams wait for a second town that can be hurt by them (`networks.md`). Favours and scandals belong to this stage. The world map with 15 territories is stage 7.

## Why now

- After the unemployment step Tommie said the game was still mostly the same one, and far from the planned one.
- The latest step shows the limit of one town: in 24 capitalist towns the tram lines to new land changed no votes that could be measured.
- Nothing playable shows yet that places compete for people and depend on each other. That is the idea of the whole game.

## The test this stage must pass

From the concept plan: **a new line changes life at both ends, for better and worse.** Proposed in addition: a player who treats both towns alike does worse than one who looks at what each of them needs.

## Proposal: the smallest version worth playing

1. **An inland town up the river from Port Selwa.** It has what the port lacks today, such as timber and grain, and lacks what the port has: a harbour, a mill and sea trade.
2. **One road between them**, paid for by the player. Before it exists, the towns hardly know each other.
3. **Three things cross it:** goods, families looking for work or a home, and commuters or money only if the first two are not enough.
4. **Both ends feel it.** Timber gets cheaper in the port and dearer inland. Young families move to the better town, and the other one loses hands, pupils and customers.
5. **The player leads both** and looks at one town at a time. The other goes on, and Today brings its pressing matters.
6. Rail, more towns, dams, and favours and scandals come after this version has been played.

Show Tommie a picture of the screen with two towns before building it, as with the new interface.

## What the code assumes today

Looked up on 29 December. It has not been tried out.

- **One `State` is one town** (`core/src/state.hpp`). It mixes three things:
  - of the town: lots, groups, households, stores, streets, firms, mill, projects, schools
  - of the country: side, week, term, treasury, policy, loans, bank, opponent, votes, foreign money
  - of the world: partners, world prices, deals, the rival port
- **The rival port** (`S.rival`, `R.RIVAL`) is only a number for how good life is there. Families already come from it and leave for it (`js/arrivals.js`, `core/src/arrivals.cpp`). It is not simulated.
- **The river, the harbour and the three districts** (`harbour`, `old`, `quarry`) are fixed in `js/town.js`, and the names of districts stand in many rules. So do the twelve groups with their trades (`core/src/profile.cpp`). An inland town without a harbour touches both.
- **"Port Selwa"** stands in texts in `ui.js`, `rules.js` and `stories.js`.
- **The page** holds one `S` and one `town` (`ui.js`), and one view. The core gets one state and returns one state (`js/core.js`).
- **Size:** a week takes about 5 to 9 ms in `tools/life.mjs`, a saved state is about 63 KB. Two complete towns should be affordable in the browser. Not measured, especially not on a phone.
- **Test time doubles.** Campaigns of four terms took about 4 minutes on the capitalist side and 15 on the communist side, for one town, with 18 side by side on Jarvis.

## Proposal: how to build it

- **Two states and a link between them.** Each town stays a complete `State`, and a new C++ module moves goods, families and money between the two once a week. The existing rules and tests stay valid for one town.
- What belongs to the country has to exist only once. The treasury and the policy are the hard part, because nearly every rule reads them. Decide this before writing code.
- `audit(S)` must balance over both towns: what leaves one arrives in the other or is on the road.
- One log of decisions with the town in each, so that a replay still gives the same game.
- Old saves keep loading as a country with one town.
- New modules are written in C++ only. The JavaScript rules are a reference for what was ported.
- First step, before any screen: two ordinary towns with a link, run without a player, and measure whether prices, homes and wages at both ends move, gradually and in both directions.

## Questions for Tommie

Asked on 29 December, not answered yet. Ask again before building the link between the towns.

1. **Water:** postpone it until the second town exists, or build river, pumping station, pipes and drains first? Claude recommends postponing: a town upstream gives water its best reason.
2. **One treasury and one set of laws for both towns, or one for each?** Claude recommends one treasury and one set of laws, with the building works chosen for each town.
3. **One vote for the whole country, or one in each town?** Claude recommends one vote, with the result of each town shown.
4. **Is the second town there from the start, or does it join later?** Claude recommends that it is there from the start but hard to reach, so that the road is a decision.
5. **Name and character of the second town.**
