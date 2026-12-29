# Unemployment that changes the town

A proposal of 28 December 2026. Tommie agreed to it the same day, see the end. Built so far, on the capitalist side: weeks without work and wear, their effect on health, harder hiring (`core/src/hardship.*`), theft, fear and closing shops (`core/src/street.*`). Measured numbers are marked as measured. All others are guesses until a test town has shown them.

## Where the game stands

**Capitalist side.** Without work a household lives on jobless pay, its mood falls, it may lose its home, and at very low trust it moves away. The town around it does not change. Measured with a careful computer player:

| | |
| --- | --- |
| Out of work, 20 towns, 32 years | 4% of households on average, 14% in the worst year |
| How long it lasts (10 towns, 16 years) | Half find work within 15 weeks. One in ten is out for longer than a year |
| Of all weeks without work | 38% belong to people who have been out for more than half a year |
| Where | Mostly at the harbour, then in Quarry Hill |

**Communist side.** Nobody is ever out of work, and hardly anybody stands at a firm without a place: under 1% in 160 saved towns. Idleness has another form there, and the game knows half of it already: people work less when they are tired, when shops are empty, or when they have money and nothing to buy.

## The main idea: time, not numbers

**A month without work is bad luck. A year without work changes a person, and many such people change a street.** So the game should count how long each household has been out, and not only how many are out.

It fits what we have. Every household is already single, so it needs only one more number: how worn down it is, from 0 to 100.

- It starts to rise after about three months and grows slowly. There is no day on which everything tips.
- It falls again in work, more slowly than it rose. Somebody who finds work is not healed the next morning.
- Jobless pay, savings and a home of its own slow it down. Lost homes and debts speed it up.
- **The town would remember a slump** for a year or two after the jobs have come back. Today a slump is over when the numbers are.

## What it does

| Step | Whom it touches | What happens |
| --- | --- | --- |
| 1. The household | Itself | Savings go, then drinking and illness begin. Its children learn less. Employers prefer those who have been out for a short time, so finding work gets harder, but never impossible |
| 2. The street | Neighbours | Shops sell less there. Some goods are stolen from shops and carts. Neighbours feel unsafe, also those who have work |
| 3. The town | Everybody | Firms trust the place less, families with a choice leave, and fewer come |

**Most people without work never steal anything.** The game should show that too. Theft comes from a few, and grows with how many worn-down people live close together. The characters speak for themselves, and one of them can be the person it happens to.

## What you can do

Every answer has a price, and the fast ones do not remove the cause.

| Answer | Works after | Price | Side |
| --- | --- | --- | --- |
| Police patrols | Weeks | Costs money every week. Theft falls, the people stay as they are, and trust in that district falls | Both |
| Public works: roads, parks, drains | At once | Dear. The jobs end with the money | Capitalist |
| Help for firms that hire people who were out long | Months | Some firms take the money for people they would have hired anyway | Capitalist |
| More jobless pay (exists) | Slows the fall | Dear in a slump, when money is short | Capitalist |
| Trade school (exists) | A year | Teaches a new trade, if there are jobs in it | Both |
| Treatment at the clinic | A year or more | Needs doctors who are then missing elsewhere | Both |
| Youth and family centre | Half a year to a year | A building and its staff. It protects the children first | Both |
| New firms, deals, better roads (exist) | A year or more | The real cure, and the slowest | Both |

**Built on 28 December:**

- **Patrols** (both sides, `core/src/street.*`): one setting for the whole town, 0 to 100%. Patrols prevent up to 65% of theft and heal nobody. Everybody feels watched a little, and badly worn people, whom they stop, feel it most.
- **Public works** (capitalist side, `townJobs()` in `core/src/week.cpp`): up to 40 places at 60 crowns a week. At most five people start in a week, and those who have been out for longest go first. They leave for ordinary work as soon as there is some. They also mend the roads a little.
- **Youth and family centre** (both sides, `helped()` in `core/src/hardship.cpp`): one in each district, in rented rooms, so it needs no land and old saves can have it. It takes half a year to become known (a year until 29 December) and helps families with children most. It also prevents a little theft. A building of its own can come later.
- **Theft on the communist side**, as agreed with Tommie. Shutters stay on the capitalist side: a state shop has no owner who gives up.

Still open from the table: help for firms that hire people who were out long, and treatment as its own programme.

## The communist side: everybody has a job, not everybody has work

Officially nobody is idle. The books say so. The trouble shows in other places:

- **Standing around:** a machine is broken, a site waits for bricks, power is short. People come to work and there is nothing to do. The game knows all three cases already and could count these hours.
- **Pay without use:** money piles up because the shops have nothing to sell. Both together lead to drinking.
- **Drinking** plays the part that long joblessness plays on the other side. It wears people down, slows work and causes accidents at the machines.
- **Hidden trade** (exists) is where the time and the money go. It brings goods to people and takes them from the shops.

**The hard question of this side: the state sells the spirits itself.** Sales bring in crowns and take idle money out of people's pockets, which looks like a solution in every report. The price shows later, in the workshops and the clinic. The player sets the price. Cheap: income now, wear later. Dear: less drinking, less income, and more home-made spirits in the hidden trade.

Real remedies: repair machines, bring material in time, fill the shops, shorten the week where there is nothing to do, move people to where they are needed (exists), treatment, youth centres.

**Built on 28 December, rules in `core/src/spirits.*`:** standing around, drinking, wear, slower work, faster wear of machines, and the price of spirits from 2 to 20. The state earns most between 8 and 12. Home-made spirits are part of it already: they replace some of what becomes too dear, and feed the hidden trade. Not built on this side yet: families breaking up, a shorter week and a state distillery.

**So each side has a real strength here.** The communist side lets nobody fall, but hides the problem from its own leader. The capitalist side shows it openly and finds new work faster, but lets single families fall far.

## What you would see

**Built on 28 December** as step 6. How it works is in `HANDOVER.md`, "Stage 5, step 3".

- **Figures:** some of those at the quay sit instead of stand, and stay into the evening. On the communist side a crew stands beside its silent machine.
- **Shops** in a poor street close a shutter, one at a time, and open it again later.
- **Lamps and walls:** a neglected street looks it. Patrols walk there if you pay for them.
- **Lens "At work":** homes are coloured by how long people have been out. A touch on a household says "Out of work for 31 weeks".
- **Today's matters:** a card such as "14 families at the harbour have been without work for over half a year", with the answers as buttons.
- On the communist side the card first says only "All plans are met". What is really going on shows in the streets, or after press reform.

## Dangers

1. **A downward spiral.** Fewer shops, fewer jobs, more people out of work. In a test town on 27 December one closed factory already took the vote from 85% to 2%. So every effect on the town has an upper limit, and the test has to show that a town can recover from its worst year.
2. **The communist side is already the harder one** in the later terms (57% in term 4). Drinking must not simply come on top. Part of what tiredness and idle money cost today should move over to it.
3. **Too little to notice.** With 4% out of work a careful player may hardly see it. That is right in good times. It has to be plain in a slump.
4. **Preaching.** Neither jobless pay nor police may be the right answer in every town.

## Where it stands

All seven steps are built and tested (28 December). In step 7 no answer held all game was too good: public works all the time costs 13 points of the vote, spirits at 12 and constant patrols make no clear difference. Towns recover: joblessness is normal again half a year after a slump, worn families after about two years. **Open:** public works and patrols help people in a slump, but bring no votes. Tommie played on 29 December and could ignore them. Since then neighbours blame the town for it: `docs/neighbours.md`.

## First version

1. The weeks without work and the wear of each household, on both sides. On the communist side it comes from standing around and drinking.
2. Effects on the household and the street: health, finding work, theft, feeling safe, shops that close and reopen.
3. Four new answers: patrols, public works, the youth and family centre, and the price of spirits.
4. What you see: figures, shutters, the lens, the card.

**Later:** treatment as its own programme, help for firms that hire, patrols you can see, one story of a character.

**How it will be tested:** the same saved towns with and without the new rules, then a slump forced on purpose: how deep does the town fall, and how long until it is back? After that whole campaigns, and the check that no fixed recipe wins, now also with "always police" and "always the highest jobless pay".

## Decided by Tommie on 28 December

1. **The first version is built as listed above.**
2. **Spirits on the communist side are sold by the state or by state-run companies**, in Tommie's words. So it can be a state firm of its own and not only a price in the state shops. Who makes them, and out of what, is still open. The first version can begin with the price and the sale in the state shops, as long as a state distillery can be added later without changing old saves.
3. **How dark it may get:** drinking, illness, theft and families breaking up. No violence and no drugs in the first version.
