# CommCap handover

State on 27 December 2026. This file describes where the project stands and what comes next, so it goes out of date. Update it when a stage or an open problem is finished. Lasting rules for working here are in `CLAUDE.md`.

## Goal

The player leads a country under capitalism or communism and tries to win other territories by diplomacy, trade and security deals, or force. What matters is how each system changes the lives of single people, whom the player can select and listen to. The finished game covers 150 years, passed down through a family. It should feel like Transport Fever and The Sims.

The plan has seven stages. Each one must be playable and pass its test before the next begins.

| Stage | Content | State |
| --- | --- | --- |
| 1. One town | Trade, building, twelve characters | Done |
| 2. Two economies | The same town under capitalism or communism | Done, last fixes not yet played by Tommie |
| 3. People and power | Families, schooling, press, elections, opposition | **In progress on branch `stage-3`: families, the opponent and schooling are built. The press and polls are next** |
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

## Stage 3, step 1: families and a longer game

- Each group of households has children by age. They are born, go to school, grow up and found households of their own. If they find no home or work, they leave. Pensioners now die of old age. The rules are in `js/people.js`.
- The twelve characters age. They stop working at 65 and a son, daughter or nephew takes over. When the pensioners' speaker dies, a character who has retired takes that place.
- A campaign has four terms. After a lost vote the opponent governs, see below. An uprising on the communist side still ends the game.
- The clock runs at half the old speed: 1× is four seconds a week. The old speeds are now 2×, 6× and 16×. A campaign takes about 100 minutes at 1×.
- Expectations on the capitalist side rise a little faster (22 instead of 19), because families had made it easier.

- The communist side used to fade after two terms, for two reasons. Savings piled up with nothing to buy, and work settled into a routine that nothing could undo. The player can now sell factory goods at home instead of abroad, which costs foreign money. Better pay for skill together with a say for workers now reverses the routine.

- Every need now has a remedy in all test games. A fever ward halves the length of a fever, which the game had promised without doing it. Doctors from abroad cost 2,500 and end a fever six weeks sooner.

## Stage 3, step 2: the opponent and opposition

Tommie played step 1 and found it no big leap from stage 2, because the player's decisions had hardly changed. So the opponent came forward, ahead of schooling. The rules are in `js/politics.js`.

- **Four opponents:** Corin Ashby (low taxes) and Edda Marlow (services on credit) on the capitalist side, Bruno Tarn (order) and Selma Idris (reform) inside the party. The start number decides which one you meet.
- **The campaign:** the opponent picks a large group with a great need and wins support there. Support is kept apart from trust and counts against it in a vote. The player can solve the problem, promise to solve it within a year, or answer in public. Answering needs facts, and the screen lists them.
- **Losing the vote:** the opponent governs through the same `act()` and the same remedies the player sees, for the rest of the term or until a vote of no confidence. That needs three years in office and 65% for you.
- **In opposition:** visit people, expose what got worse, and publish a programme of up to three promises, which are due within two years of returning. Years pass three times as fast.
- **In the town:** rallies, posters, strikers at the gate and a crowd at the town hall.

The computer player on the communist side now follows two pieces of advice from the screen that it used to ignore: order a factory when savings are useless, and print a little money when wages are only partly paid. Without them, about half of its long campaigns collapsed.

## Stage 3, step 3: schooling

The rules are in `js/learning.js`.

- **Three budgets**, each from 0 to 150%: primary schools, the vocational school, and university places abroad. They are under Budget on the capitalist side and under Plan on the communist side.
- **Children carry what they really got into adult life.** Parents and employers notice bad schooling only years later, when those children start work.
- **Trained people are counted.** New looms and the engine works run below their capacity when too few people have a trade, and the loss grows gradually. The yes-or-no check for a vocational school is gone.
- **Graduates** come home after four years, and one in five stays away. They improve the machines. On the capitalist side they attract firms and open workshops, and on the communist side they make better managers.
- **Repairing the schools ends the complaints at once**, but the missing skills take years to come back.
- **Little schooling makes people easier to win with promises**, whoever makes them. The opponents set school budgets too: Corin Ashby cuts them, Edda Marlow raises them.

The comparison of investing and cutting is under step 3b, because the rules changed there.

## Stage 3, step 3b: one market, and firms with confidence

Tommie played the capitalist side after step 3. There was always enough money, so cutting schools never tempted. Universities did not seem to help. The market treated goods differently for no reason, and firms did not react to prices or deals. The rules are in `js/firms.js`.

- **One market:** one row for each good, with price, stock, buying and selling. The town can buy fish, furniture and engines to fill a deal its factory cannot meet, or to wait for a better price. Goods the town has bought are counted in `S.own` and never mix with the factory's.
- **Confidence:** each private firm and the mill weighs prices, deals, machines, skill, taxes, roads and cash. The screen shows the points. A hopeful firm hires and builds halls with its own money, up to four. A worried one warns, sends people home, closes halls and finally leaves.
- **A deal pays the usual price.** In a slump it can save a firm. In a boom it costs the firm confidence.
- **Work draws people:** when a firm has many open places, families move in faster if there are homes.
- **Universities:** graduates open named workshops that pay well, sell abroad and pay taxes. Their return is announced. From the fourth year on, families expect a way to university.
- **Schools cost more** on the capitalist side: 400 a week for a primary school, 460 for the vocational school and 420 for full university places.
- State factories still follow orders and have no confidence. They can grow to four halls, too.

Two careful computer players were compared in 20 towns on each side, over four terms. One invests in schools. The other cuts primary schools to 20% and closes the other two. The table shows the average vote, and how often the cutter had more votes.

| Term | Capitalist: invest / cut | Cutter ahead | Communist: invest / cut | Cutter ahead |
| --- | --- | --- | --- | --- |
| 1 | 77 / 87 | 16 of 20 | 84 / 84 | 11 of 20 |
| 2 | 73 / 58 | 3 of 20 | 78 / 58 | 0 of 20 |
| 3 | 77 / 38 | 0 of 20 | 72 / 43 | 1 of 20 |
| 4 | 75 / 47 | 1 of 20 | 68 / 41 | 0 of 20 |

The investor lost 3 of 160 votes and the cutter 68. Most cutters lose office in term 3.

Universities, full funding against none, 10 capitalist towns: 80% against 78% in term 1 and 81% against 63% in term 4, ahead in 7 of 10.

## Stage 3, step 3c: newcomers and growing wishes

Tommie found the game one-dimensional after step 3b: people who arrived caused no chain of problems, and demand never changed as society progressed. This step answers both. Tommie played the first three to four years and liked them. What came out of it: buildings and goods should open in tiers with people, skills and graduates, and there should be many more goods, each with its own supply problem that a government can act on.

- **Newcomers** (`js/arrivals.js`): waves come from war, villages or the rival port, announced months ahead. The People screen forecasts homes, clinic places, school places, parks and power. The player takes everyone, only as many as there are homes for, or nobody. Without homes people live in tents. Emergency homes are cheap and last two years.
- **Wishes** (`js/wants.js`): tea and coffee first, then household machines, then cars. They grow with pay, savings, schooling and the years. Machines need a power station and cars need paved streets. Cars wear out the roads.
- **New goods and firms:** tea as a deal, and a firm that makes household machines. On the communist side, the state orders machines and cars with foreign money.
- **Signed deals are paid first** on the communist side: other orders from abroad leave that foreign money alone (`promisedFx`). A ship unloads part of its load when there is too little for all of it.
- **Hopes** still rise by themselves in the first term. After that they rise only through wishes, which the player can see and meet. The hidden increase of 3 points a term is gone.

## Earlier changes

Tommie played the capitalist side on 25 December. These points came out of it, and all are fixed:

- The bank setting hardly mattered. A stricter rule now takes months to work, braking hard in a boom can cause the crash, and a rescued bank takes more risks.
- The treasury jumped during a crisis. Two bugs caused it: pay switched between half and full at the debt limit, and the player could buy the same half of a firm again and again.
- The Budget screen now separates an ordinary week from one-time payments.

## Test results

Measured on 27 December with computer players on the Normal level. The samples are small. The same code gives the same numbers every time, but small rule changes can shift them a lot.

| Check | Result |
| --- | --- |
| `test.mjs` | All checks pass, including whole campaigns and two games saved in stage 2 |
| Adapting capitalist player | Wins 10 of 10 towns, 59% to 92% of the vote |
| Adapting communist player | Wins 8 of 8 towns, 52% to 87% |
| Best fixed recipe, capitalist | Wins 0 of 10 towns |
| Four terms, capitalist, adapting player | Wins 32 of 40 votes in 10 towns. By term: 10, 9, 6, 7 |
| Four terms, communist, adapting player | Wins 35 of 40 votes in 10 towns. By term: 10, 10, 8, 7 |
| Best fixed recipe, communist | Wins 0 of 8 towns |
| Return from opposition, capitalist (step 3b, not repeated) | An active player returns early in 4 of 6 cases and wins the next vote in the other 2. A passive one loses all 6 |
| Return from opposition, communist (step 3b, not repeated) | An active player returns after 3 years in 6 of 6 cases, the earliest moment allowed. A passive one also returns every time, by the next vote at the latest |

## Open problems

1. **Later terms are harder since step 3c.** A careful player now loses about one vote in six, mostly in terms 3 and 4. Before it was 3 of 160. Tommie has to say whether that feels right. Some capitalist towns also get rich late in the campaign, mostly through profit taxes.
2. **The bridge is still the best opening** in the town that starts with a river in the way. In the other three starts it has no real advantage.
3. **Cutting schools hardly tempts the communist player.** In term 1 the cutter is about level, probably because money is seldom scarce there. Charging schools in foreign money and sending pupils to the harvest were both tried, and neither helped.
4. **Some files are still dense.** `rules.js` and `ui.js` were split into short lines on 26 December without changing behaviour. The other files in `commcap-town/js/` still have very long lines.
5. **No outside player has tested stage 1's goal**, that a newcomer can say why a character is unhappy and fix it without help.
6. **One strategy leads in the long-term models.** Schools for all with a strong army won too often. A mild drop in volunteers among the highly educated (25%) gave the best balance. Details are in `docs/strength-check.md`.
7. **The communist opponents govern worse than the capitalist ones.** Life declines slowly under them, so returning is too easy on that side: even a player who does nothing comes back.

8. **From Tommie's playtest of step 3b, still open:** raising taxes hurts too little (six points cost about 2 points of the vote). The vocational budget changes little (47 trained at 0%, 57 at 150%, after nearly four years). Graduates rarely open workshops before year 9. A university budget above 100% costs money and sends no more students. Grain hardly matters and is missing from the market screen. Firms show too little about their confidence.
9. **The comparison of investing in schools and cutting them** was measured in step 3b and has not been repeated since.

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
- A campaign lasts four terms, 32 years. Losing a vote no longer ends the game.
- New looms run below their capacity without trained people.
- The campaign ends with an open question. The player sees their own fortune beside how the twelve characters live, and says whether they consider themselves the winner. The game gives no verdict.

**Order, changed on 27 December after Tommie's playtest**

1. Families: ages, births, deaths, and children who later become workers and voters. Done.
2. An opponent, then opposition and return. Done.
3. Schooling levels, with trained people required for new machines. Done, with one market and confident firms (3b), newcomers and growing wishes (3c).
4. Press freedom and polls.
5. Favours and scandals.

**The stage passes when** players feel tempted to cut schools and regret it later. Schooling pays back after ten years or more, and the campaign of four terms leaves room for that.

## Later stages

- **Stage 4:** use the partner and tariff rules in `trade.js` for every territory. Add research budgets, discoveries, patents and licences. A town that is behind copies or licenses technology, and only a town at the front has to invent. The map data is in `commcap/data/`.
- **Stage 5:** wars need causes, such as scarce resources, hostile neighbours or a leader who needs a distraction. The player sets goals and commanders fight.
- **Stage 6:** a majority must last 25 years to win. The budget comes every year, and last year's plan carries over unless changed.
- **Stage 7:** translate the rule files once and prove it with recorded games that both versions must reproduce.

## Traps in the code

- **Names in `rules.js`:** `B` is a local variable inside `step`. The firms module is therefore imported as `Firm`, and learning as `E`.
- **Order inside a week:** the confidence of firms must be calculated before the weekly reset of hands. In the wrong order no firm ever builds.
- **A remedy must have a visible effect.** A gain that rounds to 0 drops out of the list, and the need then has no remedy. Run `ways.mjs` after every change to needs.
- **Saves loaded in a script** must go through `migrate(S)` first.
- **Goods the town bought** are in `S.own`. Selling must never empty the factory's own stock by accident.

- **Read stocks over time.** A need that looks at a store in one single week swings with every monthly ship. Tea did this.
- **Reserve foreign money for signed deals** with `promisedFx(S)` before any new order from abroad spends it.

## How to start

1. The code is at https://github.com/anm-ranjan/CommCap, which is public. `main` holds stages 1 and 2, and stage 3 is built on the branch `stage-3`. `stage-3-js-only-old` keeps the last version with JavaScript rules only, before the move to C++.
2. Read `CLAUDE.md`, this file and `commcap-town/README.md`.
3. Run `node tools/test.mjs` in `commcap-town/`, then play one term on each side.
4. Ask for Tommie's feedback on step 3c and deal with it first. Then finish moving the rules to C++, which Tommie decided on 27 December: `core/README.md` says how, and the newest progress report says what is left. After that come tiers and more goods as data, then continue with the next step of stage 3. Let Tommie play each step before starting the next.

The copies in `docs/` were exported on 26 December 2026. The originals are private online documents: [concept plan](https://claude.ai/artifact/CDernu7jwdsfyvcKjSXNto) and [strength check](https://claude.ai/artifact/7xTDydynmf4DAygQBZ9fep). The [game online](https://claude.ai/artifact/9mJGqYdZByZEB5EPgz4CjT) does not change when you edit the files here.
