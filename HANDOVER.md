# CommCap handover

State on 26 December 2026. This file describes where the project stands and what comes next, so it goes out of date. Update it when a stage or an open problem is finished. Lasting rules for working here are in `CLAUDE.md`.

## Goal

The player leads a country under capitalism or communism and tries to win other territories by diplomacy, trade and security deals, or force. What matters is how each system changes the lives of single people, whom the player can select and listen to. The finished game covers 150 years, passed down through a family. It should feel like Transport Fever and The Sims.

The plan has seven stages. Each one must be playable and pass its test before the next begins.

| Stage | Content | State |
| --- | --- | --- |
| 1. One town | Trade, building, twelve characters | Done |
| 2. Two economies | The same town under capitalism or communism | Done, last fixes not yet played by Tommie |
| 3. People and power | Families, schooling, press, elections, opposition | **Next, waits for Tommie's go** |
| 4. A trading world | 15 territories, exchange rates, research, stock market, climate | Planned |
| 5. The contest | Diplomacy, security deals, war | Planned |
| 6. Dynasty | 150 years, succession | Planned |
| 7. Unreal Engine | Better graphics, same rules | Planned |

## What works today

The game in `commcap-town/` is one port town, Port Selwa, played over eight-year terms.

- **Both sides:** a generated 3D town, twelve characters with needs and reasons, building projects, floods, drought and fever, three crisis levels, saved games.
- **Trade:** four partners who change what they sell and want, deals, an open market with booms and slumps, a rival port.
- **Capitalist side:** three tariffs that partners answer with their own, private firms to invite, loans from three lenders, a bank that can crash, one retail chain that grows into a monopoly, competition law and a court, four different starting towns.
- **Communist side:** set prices, wages and targets, queues, managers who overstate output, foreign money, worn machines, hidden trade, four reforms, and a party congress that judges the player.

## Latest changes

Tommie played the capitalist side on 25 December. These points came out of it, and all are fixed:

- The bank setting hardly mattered. A stricter rule now takes months to work, braking hard in a boom can cause the crash, and a rescued bank takes more risks.
- The treasury jumped during a crisis. Two bugs caused it: pay switched between half and full at the debt limit, and the player could buy the same half of a firm again and again.
- The Budget screen now separates an ordinary week from one-time payments.

## Test results

Measured on 26 December from a fresh copy of this folder, with computer players on the Normal level. The samples are small. The same code gives the same numbers every time, but small rule changes can shift them a lot.

| Check | Result |
| --- | --- |
| `test.mjs` | All checks pass |
| Adapting capitalist player | Wins 10 of 10 towns, 51% to 92% of the vote |
| Adapting communist player | Wins 8 of 8 towns, 68% to 86% |
| Best fixed recipe, capitalist | Wins 2 of 10 towns |
| Best fixed recipe, communist | Wins 0 of 8 towns |

## Open problems

1. **Careful play is still easy.** An adapting player wins every town tested. Stage 3 should help, because schooling costs money now and pays back years later.
2. **The bridge is still the best opening** in the town that starts with a river in the way. In the other three starts it has no real advantage.
3. **New looms need only money, machines and time.** Tommie finds this too simple. See stages 3 and 4 below.
4. **Fever sometimes shows no remedy.** `ways.mjs` reports a few such cases, all with severe fever.
5. **The code is dense.** `rules.js` and `ui.js` have very long lines with several statements each. Reformatting them before stage 3 would make reviews easier. Do it as a separate step without changing behaviour, and run `test.mjs` before and after.
6. **No outside player has tested stage 1's goal**, that a newcomer can say why a character is unhappy and fix it without help.
7. **One strategy leads in the long-term models.** Schools for all with a strong army won too often. A mild drop in volunteers among the highly educated (25%) gave the best balance. Details are in `docs/strength-check.md`.

Most numbers in the game, such as prices, the eight-year term and the 60/40 weight of streets and party in the congress, are Claude's guesses. Tommie has not confirmed them.

## Next: stage 3, people and power

Design sections to read in `docs/concept-plan.md`: "Winning and holding power", "Population", "Characters", "Your own wealth".

**Decided by Tommie**

- Educated people judge policy. Persuasion works better where schooling is low, and it costs innovation.
- Press freedom is a second dial beside education.
- Schooling has three levels, from cheap primary schools to expensive universities.
- The loser goes into opposition and can return.
- Favours for one person or a whole community are possible. A free press may report them.
- Opinion polls exist, and the communist side can tamper with them.
- Leaders can grow rich and use it to keep power. Capitalist firms trade gifts for tax benefits, and communist officials take money directly.

**Proposed by Claude, not yet confirmed**

- New looms run below their capacity without trained people.
- A leader's own wealth never counts toward winning.

**Suggested order**

1. Families: ages, births, deaths, and children who later become workers and voters.
2. Schooling levels, with trained people required for new machines.
3. Press freedom and polls.
4. Elections against an opponent, then opposition and return.
5. Favours and scandals.

**The stage passes when** players feel tempted to cut schools and regret it later. A term lasts eight years and schooling pays back after ten or more, so the test needs at least two terms. Decide early how the game carries a player that far.

## Later stages

- **Stage 4:** use the partner and tariff rules in `trade.js` for every territory. Add research budgets, discoveries, patents and licences. A town that is behind copies or licenses technology, and only a town at the front has to invent. The map data is in `commcap/data/`.
- **Stage 5:** wars need causes, such as scarce resources, hostile neighbours or a leader who needs a distraction. The player sets goals and commanders fight.
- **Stage 6:** a majority must last 25 years to win. The budget comes every year, and last year's plan carries over unless changed.
- **Stage 7:** translate the rule files once and prove it with recorded games that both versions must reproduce.

## How to start

1. Put this folder under Git and commit it unchanged. It has no version history yet.
2. Read `CLAUDE.md`, this file and `commcap-town/README.md`.
3. Run `node tools/test.mjs` in `commcap-town/`, then play one term on each side.
4. Ask Tommie whether stage 3 can start and whether the suggested order is right.

The copies in `docs/` were exported on 26 December 2026. The originals are private online documents: [concept plan](https://claude.ai/artifact/CDernu7jwdsfyvcKjSXNto) and [strength check](https://claude.ai/artifact/7xTDydynmf4DAygQBZ9fep). The [game online](https://claude.ai/artifact/9mJGqYdZByZEB5EPgz4CjT) does not change when you edit the files here.
