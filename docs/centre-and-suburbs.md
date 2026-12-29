# The centre and the suburbs

Proposed by Tommie on 29 December 2026. Steps 1 to 4 of the order below are built and tested. Tommie decided the order the same day: after the homes for the old, together with new land, and before the water network.

## The idea

- Wealthy pensioners and wealthy workers want to live near the centre. Homes there get dearer, and the less wealthy move outwards.
- The suburbs then need flats, roads and transport, because the work stays in town.
- The longer the way to work, the more frustrated people are.
- Culture and entertainment in the centre make the people who live near it happier.

## What the rules have already

- Minutes to work, clinic, school, shop and park over real streets, by foot, ferry or tram. A long way to work costs mood (`waywork`).
- Rent for each of the three districts. It climbs where homes are short.
- Households move closer to work if it saves at least 6 minutes. They do not look at the price.

## What is missing

- Homes near the centre are not dearer than others, and money does not decide who gets them.
- There are no suburbs. The town has to spread onto new land first (stage 5).
- There is no culture yet (stage 5).

## Decided on 29 December

- **New land:** the player opens one of two or three areas at the edge and pays for the road to it. The town then builds homes, shops and small firms there by itself.
- **Capitalist side:** homes near the centre cost more. When rent takes too much of the income, a family looks for a cheaper home further out, a few each month. It saves rent and loses time.
- **Communist side:** the player chooses who gets a home in the centre: officials, whoever has waited longest, or whoever works closest. Each rule has its own cost.
- **No culture in this step.** It comes later as its own step, so that its effect can be measured.

## Measured before the work (6 towns, year 10)

- Rents hardly differ: 8.3 to 9.2 crowns, and at most 0.4 between the districts of one town.
- Money does not decide who lives where. In 5 of 6 towns the homes further out have the richer households (447 to 525 crowns against 386 to 442).
- The longest way to work is 9 or 10 minutes. 131 to 233 households walk more than 3 minutes.
- Of 7 plots for flats, 1 to 6 are still empty, and 2 to 46 plots for cottages. A suburb only makes sense once these fill up, or if land there is cheaper.

## Step 1 as built on 29 December: rent by place, capitalist side

Code: `core/src/site.cpp`, and `changeHomes()` in `core/src/places.cpp`. Test: `core/tests/site.mjs`.

- **The centre** is the crossing in the Old Town where both main roads meet. Each minute further away makes a home about 7% cheaper, between 60% and 150% of the average. The average rent stays the same.
- **Slowly:** rents catch up 2% of the difference in a week, so a bridge or a tram changes them over a year or two.
- **Who wants what:** the more of the income the rent takes, the more a family looks at the price and the less at the way to work. From 200 crowns of savings on the centre begins to matter, from 1,000 fully.
- **Changing homes:** nearly all homes are taken, so two families change with each other if both gain. At most four pairs a month.
- **Result without a player** (8 towns, 15 years): in all 8 the quarter of the homes nearest to the centre has more money than the quarter furthest out. Evictions stay the same (103 against 107). Between 1 and 4 families move in a month.

**Whole campaigns** (60, against the version before): votes -0.2 (2.2), evicted households of working age 15.2 to 7.0 a game, evicted pensioners 8.4 to 12.4 (difference 3.9, error 3.3). More complaints about rent: 150 instead of 126 a game.

## Step 2 as built on 29 December: the rule for homes, communist side

Code: `core/src/allot.cpp` and `assignHomes()` in `core/src/places.cpp`. Test: `core/tests/allot.mjs`. The setting is called `allot`.

| Rule | What the state does | Strength | Price |
| --- | --- | --- | --- |
| Closest to work (the start, and old saves) | Gives homes by the way to work, and lets families change homes, at most 4 pairs a month | Short ways | Pensioners wait 6 places further back |
| Longest wait | Gives the next free home nearest to the centre. Nobody changes homes | Waiting hurts a third less | Longer ways, and the party is less happy |
| Officials first | Officials and the most loyal, 12% of all households, get the centre. Others have to make room, at most 2 pairs a month | The party is happier | Everybody sees it (`favours`), more so with a free press |

- In 14 towns without a player, officials first against closest to work: party 30.9 instead of 29.1, approval 15.3 instead of 16.9, loss from long ways 5.2 instead of 3.4.
- **First version too strong:** with 6 points from the party, officials first won all 48 votes in 12 campaigns, 5.4 points (error 3.4) above closest to work. The party's mood makes up 40% of a vote, so the gain came at once, and the lost trust only by the fourth term. The bonus is 3 now. With it, 24 towns: 1.9 points (error 2.4) above closest to work, better in 14 of 24 towns, 91 against 88 of 96 votes won.
- Longest wait came out level with closest to work: 1.2 points (error 2.9).
- **The automatic player hardly ever changes this rule**, so its campaigns say nothing about switching during a game.
- A hard-line opponent gives homes to officials, a reformer to whoever has waited longest.

## Step 3 as built on 29 December: new land

Code: `openLand()` in `commcap-town/js/town.js` reserves the plots, `core/src/land.cpp` holds the rules. Test: `core/tests/land.mjs`.

- **Where:** each district can have one area at its edge, with a street, side streets of at least three buildings each, 8 to 26 plots for houses, two for flats, and mostly a shop, a clinic, a park and works. Of the 30 towns 10 have one area, 17 have two and 3 have three. Where plots fence a district in, the new street runs over up to three spare plots, which stay empty from the start.
- **Opening it:** a public work for about 8,000 crowns, 10 timber and 40 bricks. Before that its plots are closed and its trees stand.
- **The town builds by itself:** one house at a time in each area, a new one every six weeks at most, and a shop after four houses. On the capitalist side owners pay, on the communist side the treasury. They build while the town has less than 4% more homes than it needs.
- **The screen says why nobody builds:** enough homes, no timber, no bricks, no money, or every plot taken.
- **Flats, clinics, parks and schools** there are ordered as everywhere. Any industry may settle on the works plot.
- **Old saves** get the plots, closed. If houses stand where the street has to go, that area is not offered.
- **Without a player** (6 towns, 10 years, opened in year 3, timber bought in both cases): on the capitalist side 1.6 to 16.5 homeless households became 0 to 1.1. On the communist side building often waits for timber.

76 campaigns of four terms, before the side streets were tidied up:

| With new land against without | Capitalist, 30 towns | Communist, 8 towns |
| --- | --- | --- |
| Votes, all terms | +3.9 (3.5) | -3.0 (2.2) |
| Votes, last term | +17.7 (8.4), 81.5 against 63.8 | **-16.5 (6.9), 50.8 against 67.3** |
| Votes won | 108 of 120 against 107 | 29 of 32 against 30 |
| People, last term | +36 (12) | +120 (14) |
| Homeless households, terms 1 to 4 | 23.3, 2.1, 1.4, 1.4 against 41.3, 9.1, 3.4, 1.6 | 27.4, 0.4, 3.9, 7.6 against 28.7, 6.7, 0.9, 0.3 |
| Evictions a game | 21.1 against 13.1, difference 8.0 (12.4) | none |

Standard errors are in brackets.

**The loss of the communist towns in the last term was most likely chance.** 32 more campaigns with the final streets, 16 communist towns with and without new land: -3.6 (3.7) in the last term, +2.2 (1.3) over all terms, 62 against 61 of 64 votes won. The eight towns that were not in the first test gave +3.1 (4.4) in the last term.

## Step 4 as built on 29 December: tram lines to new land

Code: `core/src/roads.cpp` for the minutes, `tramWay()` in `commcap-town/js/town.js` for the route. Test: `core/tests/tram.mjs`. The project is called `tramline`, the state field `lines`.

- **One line for each area**, from the main road over the old side streets to its last house. About 3,000 crowns (6,000 at first), 10 timber, 12 bricks and a machine, and 14 weeks. Staff cost 50 a week on the capitalist side, upkeep 30 on the communist side.
- **It needs** the tram on the main road and the opened land. The screen says which one is missing.
- **People change** at the main road, which costs another minute. It runs when the bridge is broken, too.
- **Before building it** (30 towns, 53 areas): from new land the average way to the big workplaces took 7.7 minutes on foot and 6.2 with the tram on the main road.
- **Rents out there rise**, because rent follows the minutes to the centre: from about 6.9 to 7.6 crowns in 8 towns.
- **Without a player** (8 towns on each side): the loss from long ways on new land falls by about half, for example from 20.3 to 9.6 in town 0. More people with distant jobs move there, so the average way falls less.
- Whoever lives or works on new land gets the line offered as a remedy, and the reason says that the tram does not come this far.
- **Shops, clinics and work** needed nothing new: a shop comes after four houses, clinics and parks are ordered, and any industry may settle on the works plot.

**At first nobody needed them.** In 33 pairs of campaigns the careful player never built a line. One need among nine moves the mood by only 0.07 for each point of loss, and a line gave 1 to 5 mood points (households times lift) for each 1,000 crowns, where schools give about 30 and clinics about 50. Tommie agreed to two changes on 29 December:

- **A long way to work also costs free time** (`wayrest`, need Rest, both sides). It takes up to 40 points and half of that at 5 minutes above the 3 that nobody minds. The first minutes count most, and a ferry does not take everything at once. A line now lifts the mood two to three times as much, for half the money.
- **The nearest shop is chosen on foot** (`onFoot()` in `core/src/roads.cpp`). The shop also says to which street a family belongs. Before, a new line could move families into the troubled street of another shop: in town 1 it lowered the mood by 70 points in total, now it lifts it by 66.

**Whole campaigns with these changes** (24 capitalist and 16 communist towns, four terms each, difference in points of the vote, standard error in brackets):

| Compared town by town | Capitalist | Communist |
| --- | --- | --- |
| New rules against old, all terms | +7.3 (3.3) | +0.6 (1.3) |
| New rules against old, last term | +14.4 (5.5) | +3.4 (4.2) |
| Votes won, new against old | 94 against 85 of 96 | 62 against 62 of 64 |
| Main tram ordered, against the free player | +0.3 (2.0) | -1.3 (1.4) |
| Lines ordered as well, against the main tram only | -0.2 (2.3) | +2.6 (1.0) |

So the changes do not make the game harder. The careful player now builds the main tram in 18 of 24 capitalist towns instead of 5, and lines in 1 of 24 capitalist and 3 of 16 communist towns. On the capitalist side the lines change no votes that could be measured.

**Fixed recipes with new land** (16 towns on each side, before these two changes): opening land first won term 1 in 5 of 16 capitalist and 1 of 16 communist towns, exactly like just building, and no later term. So it is no recipe that always wins.

## Order of work, suggested

1. **Rent by place, and moving for the price** (capitalist side). It works on today's map and shows whether the idea holds before any land is added.
2. **The rule for homes** on the communist side.
3. **New land:** areas at the edge, with their own road and plots. Numbers of old plots stay the same, so that old saves keep loading.
4. **Ways into the suburbs:** the tram line reaches them, and shops, clinics and work follow.
5. Whole campaigns on both sides, with and without suburbs.

- **Every need has an answer:** cheaper homes through more flats near the centre, a tram, or work and a clinic in the suburb.
- **Nobody is moved in one week.** Rents change slowly, and households move one by one.
