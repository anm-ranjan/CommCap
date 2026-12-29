# The centre and the suburbs

Proposed by Tommie on 29 December 2026. Steps 1 and 2 of the order below are built. Tommie decided the order the same day: after the homes for the old, together with new land, and before the water network.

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

## Order of work, suggested

1. **Rent by place, and moving for the price** (capitalist side). It works on today's map and shows whether the idea holds before any land is added.
2. **The rule for homes** on the communist side.
3. **New land:** areas at the edge, with their own road and plots. Numbers of old plots stay the same, so that old saves keep loading.
4. **Ways into the suburbs:** the tram line reaches them, and shops, clinics and work follow.
5. Whole campaigns on both sides, with and without suburbs.

- **Every need has an answer:** cheaper homes through more flats near the centre, a tram, or work and a clinic in the suburb.
- **Nobody is moved in one week.** Rents change slowly, and households move one by one.
