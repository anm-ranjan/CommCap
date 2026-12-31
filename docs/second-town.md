# The second town

Starting notes for stage 6, written on 29 December 2026, with the decisions of 30 December. **Only the section "Decided" is agreed with Tommie. Everything else is a proposal by Claude, and only the link and local prices are built (see "Built").**

## Decided

- Tommie wants the second town sooner (29 December). The rest of stage 5 is kept short.
- Order until then: finish the tests of centre and suburbs (done), fix the schools (measured: the rules work, only the test players need a change), then the second town.
- Culture, press and most of the new goods come after the second town. There they gain a purpose: towns can trade, specialise and compete for people.
- Water is postponed until the second town exists (30 December). A town upstream gives it its best reason.
- One treasury and one set of laws for both towns, with the building works chosen for each town (30 December).
- One vote for the whole country, with the result of each town shown (30 December).
- The second town is there from the start but hard to reach, so that the road is a decision (30 December).
- It is an inland town up the river from Port Selwa, with timber and grain, without a harbour or a mill (30 December).
- The screen: zoomed out, the player sees the country. Two buttons under the numbers switch town, each with its own vote (30 December, picture in `Progress_Report/two_towns_idea.png`).
- The towns are called Port Selwa and Kestrel Ford. The player can rename both (30 December).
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
- What belongs to the country has to exist only once. There is one treasury and one set of laws. They are the hard part, because nearly every rule reads them. Decide how two states share them before writing code.
- `audit(S)` must balance over both towns: what leaves one arrives in the other or is on the road.
- One log of decisions with the town in each, so that a replay still gives the same game.
- Old saves keep loading as a country with one town.
- New modules are written in C++ only. The JavaScript rules are a reference for what was ported.
- First step, before any screen: two ordinary towns with a link, run without a player, and measure whether prices, homes and wages at both ends move, gradually and in both directions.

## Built: families between two towns (30 December)

`core/src/link.*`. The game does not use it yet. One request to the core takes two towns, the way between them and a number of weeks.

- Each household looks at its own trade in the other town: how much better life is there, how many are out of work, how short homes are. A family without a home is also drawn by a free one there. On the track 15% as many move as on a road. The strengths are Claude's guesses.
- It takes its purse, savings for old age, children and schooling along. Money goes through the purse `abroad` of both towns, so each town still adds up alone.
- Characters, pensioners and owners stay. So does everybody while a border is closed, a harbour is in quarantine or a term is over.
- **Measured** in three pairs of ordinary towns on each side, ten years, no player (`core/tests/link.mjs`). The first town built flats in years 2 to 4, and its mill was hit in years 5 and 6.

| Families that moved with a road, to the first town / away from it | By year 4 | By year 10 |
| --- | --- | --- |
| Capitalist, three pairs | 21/5, 20/10, 23/5 | 30/38, 34/63, 35/40 |
| Communist, three pairs | 25/0, 13/1, 16/0 | 58/0, 27/15, 31/2 |

- Money, goods and people added up in all 18 runs.

## Built: local prices for timber and grain (30 December)

`core/src/local.*`, and the trade in `link.cpp`. A town only has them when its state holds a part called `local`. Without it everything stays as it was: the same weeks, tested on both sides.

- **Grain:** its price follows the weeks of food in store, from half to 1.6 times the usual. On the capitalist side bread and the pay of farmers both follow it.
- **Timber:** the merchants have a pile of their own, apart from the yard of the town. A full pile is cheap. People fell more when timber is dear, and nothing below 24 crowns. A harbour ships what is left over abroad for 52. Orders of the town and builders of houses take from the pile first: merchants leave what the building sites of the town still need, and 12 loads for houses.
- **The way:** goods only move when the prices differ by more than the cost of the way: 10 crowns a load and 0.5 a unit of grain on a road, 70 and 4 on the track. The larger the gap, the more is sent.
- `fields`, `woods` and `sea` make a town inland: wide fields, woods, no ships.
- **Measured** (three pairs, averages of years 3 to 10, capitalist side, no player):

| | Port: apart, track, road | Inland: apart, track, road |
| --- | --- | --- |
| Timber | 144, 116, 63 | 22, 24, 43 |
| Bread | 9.7, 9.7, 8.5 | 6.8, 7.1, 7.8 |
| What farmers get, against the usual | 1.01, 1.03, 0.88 | 0.61, 0.66, 0.74 |
| Mood of farmers | 57, 54, 46 | 52, 52, 53 |

- Communist side: timber 144 to 63 in the port and 20 to 42 inland.
- Not included yet: furniture works still buy from the yard of the town, felling needs no workers of its own, and the page shows none of these prices. All numbers are Claude's guesses.

## Built: the communist player orders the grain (30 December)

Decided by Tommie on 30 December. The decision is `{ t: 'send', n: 60 }` in the town that gives: so much grain leaves every week before the shops open, and arrives for the next week.

- A road carries 180 a week, the track 15. A larger order is refused with that reason. When there is less grain than ordered, everything goes, and the town is told.
- On the capitalist side the order is refused: merchants decide there.
- **Measured** (three pairs, averages of years 3 to 8, no player, 200 grain a week from abroad to the port only):

| Grain the port sends each week | Bread queue in the port | Bread queue inland |
| --- | --- | --- |
| 60 the other way | 34% | 86% |
| 0 | 47% | 72% |
| 60 | 58% | 56% |
| 120 | 70% | 40% |
| 180 | 83% | 25% |

- The mood hardly changed in this test. The cost of life was already at its worst in these towns without a player, so a longer queue could not lower it. In the same kind of town without a queue for cloth, the mood falls from 57.5 without a bread queue to 47.5 at 45%, and hardly further. The effect on votes has to be measured with a player.

## Built: one government for both towns (30 December)

`core/src/country.*`. A request with `country` instead of `state` holds both towns, the way between them and one list of decisions.

- **The purse travels.** Whichever town lives its week or decides something holds the whole treasury, the foreign money, the loans and the laws, and then hands them on. So no rule had to change how it reads them. In between they lie in the first town, the seat.
- **Laws** are the same in both towns: taxes, tariffs, pay, prices, pensions, schools, reforms, the border. A decision about one is felt in both.
- **Chosen for each town:** building works, buying, public works places, places in homes for the old, patrols, and on the communist side grain from abroad, coal, targets, managers and repairs.
- **One vote.** Every citizen counts the same, wherever they live. One opponent, one party mood, and a change of government concerns both towns. On the communist side an uprising follows the trust of the whole country.
- The opponent changes laws only from the seat. On the capitalist side it counts the income and the building costs of both towns, and it orders the road when the treasury holds more than 60,000. It does not yet see what the second town would need from the laws.
- A trade deal can only be signed in the town with the harbour. Goods from the open market can be ordered in both. The way inland costs nothing extra yet.
- Still separate in each town: the bank, the big firms and court cases, and how much lenders trust you.
- **Not measured:** whether a player who governs both towns well can win. All test players so far decide at random or very simply.

## Built: the inland town and the road (30 December)

A new country gives its first town a harbour and makes the second one inland. How the same twelve groups live there is Claude's proposal.

- **A sawmill in place of the weaving mill.** Each worker makes 1.5 loads a week. On the capitalist side it hires while a load earns more than the wage. New looms are new saws there. This replaces the felling described above under local prices, and `woods` is gone.
- **A carters' yard in place of the harbour.** It lives from what crosses the way.
- **All cloth comes from the port.** Capitalist shops buy it from the port's mill, or from a ship there, with the tariff. The communist player orders it: `{ t: 'send', g: 'cloth', n: 250 }`, and 250 is the order at the start.
- **The river.** Without a road, up to 60 loads of timber a week float down, and boats bring up to 200 pieces of cloth. With a road it is 130 and 540.
- **The road** is a decision of the country: `{ t: 'road' }`, 1,500 a week for 32 weeks, 48,000 in all. Half of the crew comes from each town. The work waits while the treasury is empty.
- No cannery inland, no questions about looms, cloth and ships, and remedies that fit: the road, new saws, more cloth or grain from the other town.
- **Measured** on the capitalist side (two pairs, averages of years 7 and 8, no player, treasury kept above zero):

| | Inland, track | Inland, road | Port, track | Port, road |
| --- | --- | --- | --- | --- |
| Jobs in the mill | 17, 5 | 54, 54 | 42, 23 | 24, 23 |
| Price of cloth | 21.1, 17.8 | 10.2, 10.8 | 13.7, 11.2 | 9.8, 10.4 |
| Price of bread | 5.6, 5.6 | 9.0, 9.3 | 9.9, 9.5 | 9.8, 9.3 |
| Mood | 49, 52 | 60, 62 | 50, 49 | 52, 54 |
| Trust | 19, 21 | 36, 37 | 20, 22 | 28, 31 |
| Mood of the weavers' group | 47, 50 | 62, 65 | 50, 47 | 41, 44 |

- On the communist side the same runs say little: without a player both towns decay, with or without a road.
- Not included yet: texts in which people speak of weaving and the quay, sending factory goods from an inland town, and strikes and the mill owner's question inland.

## Built: renaming a town (30 December)

`{ t: 'name', v: 'New Harbour' }`, at any time, also in opposition. Up to 20 letters. Signs that mean something in HTML are refused, and the page strips them again when it shows a name. The name is part of the saved game, and a town without one is called Port Selwa. The field is in the town hall under "What happened". The same decision works for either town of a country.

## Built: the page for two towns (30 December)

The player chooses one town or two on the first card. Two towns are marked there as new and unfinished.

- **Two buttons under the numbers** switch town. Each shows its name and its own vote. The numbers above show the shared treasury and the vote of the whole country. A tap on the town that is already shown opens the page about both.
- **"The country"**, also in the town hall: both towns side by side, the road, and on the communist side what each town sends every week.
- The other town goes on. Its bad news arrives with its name, and a question there turns the page to it. Today ends with one line about it.
- **In the code:** `js/core.js` holds the country and keeps one state object for each town, so the screens still work with one `S`. Every question and decision says which town it means. `turnTo()` in `ui.js` changes town through `start()`, with one picture at a time. The saved game holds the whole country, and saves with one town are unchanged.
- **The picture up the river:** `upRiver(town)` in `town.js` returns the same town with dry, wooded ground instead of the sea, without a pier, and with `inland: true`. Streets, buildings and the bridge stay where they are. Port workers load in the carters' yard, and no ships come. The picture for Godot (`townOf`) leaves out `pier` and has `inland`.
- **Tests:** `node tools/screens.mjs market 0 two` and `node tools/life.mjs market 0 inland`.

## Built: words for the town up the river (30 December)

- `js/inland.js` is one table that turns the words of the port into those of Kestrel Ford: looms into saws, dockers into carters, the harbour into the carters' yard, and the district "Harbour" into "Riverside". It changes only what the player reads, never a key, a tag or a town's name.
- The section "your mill against the ships" and the price of weaving are left out there, because the sawmill makes no cloth.
- **An ignored order is gone:** the capitalist player could order cloth exports in Kestrel Ford, and nothing happened. Now the rules refuse it with a reason, and the page does not offer it.
- `tools/screens.mjs ... two` fails when a word of the coast shows up in the inland town. New texts about the mill or the harbour need a line in the table.

## Built: grain for the town up the river (31 December)

- **Why:** a drought cuts the harvest inland to 45% for 44 weeks. No ship comes there, and a port of more than about 500 families kept all its bread. Food went from 8 to 20 crowns, and support fell below 25% in most second terms.
- **Now, capitalist side:** when bread runs short, merchants bring foreign grain from the port on the carts that are still free. In a drought no merchant takes the last four weeks of bread away, otherwise the last two.
- **A grain deal counts in both towns**, fully by road and a little by the old track. So the mayor's plea for one is worth following.
- **Measured** over 4 pairs, with a mayor and with a second player: lowest support inland in the second term 13% before and 55% now on average, second vote 63 and 77%.
- **In the code:** `bringGrain()` and `shareDeal()` in `link.cpp`, `kept()` in `local.cpp`, the price in `food()` in `week.cpp`.

## Still open

- **Solved on 30 December: under communism the road could empty Kestrel Ford.** Before, in 2 of 4 games it ended with 168 and 186 families, against 422 at the start. Without the road it kept 403 to 557. Cause: the shops there lose their staff, and no remedy says "Move people to the shops". Built on 30 December: the remedy, a card in Today with the numbers, a hint on the plan page, and a test player who staffs the shops. Repeated in four games (`~/commcap-runs/two2-out`): the inland town keeps its families, 554, 620, 571 and 567 at the end against 168, 617, 510 and 186 before. So the way sent-away workers are counted stays as it is. A second way to empty shops showed for a while in towns 6-7, year 20: too few cart drivers, 243% of the work they can do. The game names it first.
- The sawmill and the carters' yard still look like the mill and the harbour building. The 3D session plans new models as its step 5.
- (Built on 30 December: "One year of the road" on the country page. `link.before` and `link.after` keep both towns' numbers from the opening week and 48 weeks later; no rule reads them. A road finished in an older save has no comparison. The zoomed-out country is built since 30 December: `js/countrymap.js` draws it, one house for 12 families, and it opens with the page "The country" or by zooming out beyond the limit. The carts show the loads of the last weeks that the page has seen.)
- **A run on the bank is never answered by a mayor.** It can cost a hundred times a mayor's weekly budget, so the question waits for the player. The warning about land names the bank and the way out: following it from the first warning lifted the second vote of pair 6-7 from 62 to 79% over 20 redrawn games.
