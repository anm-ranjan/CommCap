# Households and goods as data

The design for stage 4, approved by Tommie on 27 December 2026. Steps 1 to 5 of the order of work are built in C++, and step 6 is next. Numbers marked "today" come from the game. All others are first guesses.

## What changes for the player

- **People stop being averages.** Today 50 brickworker families share one mood. If the kiln sends ten of them home, all 50 feel a fifth of the loss. With single households, ten families are in trouble and forty are not.
- **You can click any house** and see who lives there, where they work, how they get there and what they lack.
- **Distance counts.** A new factory at the far end of town helps those who can reach it.
- **A new good is a row in a table,** not new code. That makes the six goods of stage 5 affordable to build.

## One household

| Field | Meaning | Today |
| --- | --- | --- |
| `home` | The building it lives in, or an emergency home | Only a district |
| `trade` | What it learned: kiln, farm, mill and so on | Fixed for each group |
| `job` | The building it works in, or none | A count for each group |
| `kids` | Children by age | Counted for each group |
| `school` | Schooling it carries into adult life: basic, trade, degree | Counted for the whole town |
| `savings` | Whole crowns | One purse for each group |
| `standard` | The standard of living it is used to, which drives its wishes | One for each group |
| `trust`, `mood` | What it thinks of you, and how it feels now | One for each group |
| `cares` | How much each need weighs | One set for each group |
| `name` | Only for the twelve characters | The same twelve |

- **One household has one job,** as today. Second earners would change every wage in the game.
- **The twelve characters are twelve of these households.** They live by the same rules as everybody else.
- **Groups become questions:** "all households with this trade in this district". The opponent still campaigns among groups, and the vote counts households.
- **Homes, jobs and moves happen by rule.** People take a free home near their work, and a free job they can reach and have the skill for. You never assign anyone, except to state firms on the communist side.
- **The way to work is measured** along the real roads, with the bridge, the ferry and the tram. It replaces the fixed loss for Quarry Hill.

## One good and one firm

A good, with today's furniture as the example:

| Field | Furniture |
| --- | --- |
| Made in | Furniture works |
| World price | 148 (today) |
| Needs for each piece | 0.16 timber (today) |
| Wanted by | Partners abroad. Later also households |
| Opens in tier | 2 |
| Keeps | For good. Chilled food spoils when the power fails |

A firm, again with today's furniture works:

| Field | Furniture works |
| --- | --- |
| Jobs in one hall | 22 (today) |
| Output for each worker and week | 0.5 (today) |
| Wage | 47 (today) |
| Share of trained people | 25% (today) |
| May settle in | Quarry Hill, Harbour (today) |

- **Stocks have a place.** Goods lie in a yard, a shop or a factory, and a cart moves them. An empty shop can stand next to a full harbour.
- **Special trouble stays in code.** A table can say that coal is needed. That coal dust makes dockers ill is a rule of its own, one for each good.

## Can a browser carry it?

Yes. The needs of all twelve groups now run in C++. In the browser version one check takes 6.5 to 10 microseconds. A large town has about 820 households, so checking everyone costs about 8 milliseconds. Checking a quarter of them each week costs about 2.

This only holds if totals for the whole town are counted once a week. Today every check counts them again.

## Rules that stay

- Money moves only through `pay()`, in whole numbers. Goods change only through `make()` and `use()`. `audit()` counts every household.
- The same start number and the same decisions give the same game.
- The reason shown is the reason calculated.
- Old saves load: each group is split into its households. The totals must be the same before and after.

## Order of work

1. Move the rest of what stays to C++: politics and the opponent, the bank, prices, decisions. **Done.**
2. Split the groups into households. Test: all totals match the groups they came from. **Done.**
3. Give each household a home, a job and a way to work. **Done.**
4. Calculate needs for each household, and let the vote follow. **Done.** How many people work in each trade is still decided for the twelve groups.
5. Move goods and firms into tables, with stocks in real places. **Done.**
6. Connect the screens. **This is the next version you can play.**

## How a household lives since step 4

Tommie agreed on 27 December to the 12 and 24 weeks for losing a home, and to the small worth of the tram (0.1 to 0.5 points of mood) while the town is small. The other numbers are Claude's guesses.

- **Purse:** everybody gets their own wage and pays their own bills. Bread and rent come first, clothes last.
- **Losing a home,** capitalist side: a family that cannot pay falls behind. After 4 unpaid weeks the news warns the player, after 12 the home is lost, and for 24 weeks no owner lets to it. Emergency homes stay open to it.
- **Ways:** 3 minutes cost nothing. Each further minute costs 3 points of the need "getting around" for the way to work, 2 for the school and the clinic, 1.5 for the park.
- **Unfair fortunes** are felt from a gap of 0.15. The old limit of 0.3 was never reached.
- **Families without children** care less about schools (40%).
- **The vote** counts households one by one. What a group feels is the average of its households.

## How goods move since step 5

All numbers here are Claude's guesses.

- **Tables:** every good and every factory is one row in `core/src/goods.cpp`. In a trial, a paper mill and its paper needed two rows and no other code. A new good still needs its place on the screens, and any special trouble needs code.
- **Places:** grain lies at the farms, bricks at the kiln, cloth at the mill, factory goods at the works, imports at the harbour. A shop sells only what lies in it, and each household buys in the nearest shop. Partners and ships take only what lies at the harbour.
- **Carts** move everything once a week. A trip costs time for loading, for the road and for the ferry. Bad roads slow the carts by up to 100%, paved streets speed them up. The ferry costs most.
- **Shares:** if there are too few carts, up to 70% of their time goes to bread and the rest is shared. Nothing stops completely.
- **Who drives:** on the capitalist side carters come within weeks when goods wait, and leave slowly. On the communist side three people at the harbour keep one cart going, so whoever empties the harbour empties the shops. A strike at the port would halve the carts, but so far no event starts one.
- **An empty shop** is a reason of its own when the goods lie elsewhere in town. The answers are the bridge, a second ferry, better roads, people for the harbour, or settling the strike.
- **Private shops order cloth from abroad** when their shelves run empty. The group rules let them run out without telling anyone.
- **Not modelled:** carters are not paid, and materials reach building sites at once. They only use up cart time.

## Decided by Tommie on 27 December

1. **C++ at once,** with no trial in JavaScript. The next playable version comes after step 6.
2. **One job for each household.**
3. **A family can lose its home** on the capitalist side when it cannot pay the rent, after a warning the player can see. On the communist side it waits on the list instead.
4. **All daily ways count,** not only the way to work: also the ways to the clinic, the school and the park. Measured in 12 towns, the way to work alone takes only 2.5 to 3 minutes once the bridge stands, so the tram would be worth almost nothing.
