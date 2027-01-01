# CommCap

A strategy game about capitalism and communism, and what each system does to ordinary people.

You lead Port Selwa, a small harbour town in an invented country, for 32 years. You choose one of the two systems at the start and stay with it. You never place a building or a road. You decide what gets paid for, what you trade and which rules apply, and the town builds itself. Then twelve characters tell you what your decisions did to them.

It runs in the browser, in real time, with a 3D town.

> **Early version.** Stage 4 of 9 is finished. Graphics are simple, and the balance still changes. The final version will move to a bigger engine, Unreal or Godot.

## Play

You need Python 3 and a current browser. There is nothing to install or build.

```bash
git clone https://github.com/anm-ranjan/CommCap.git
cd CommCap/commcap-town
python3 -m http.server
```

Then open <http://localhost:8000>. The newest version is on the branch `stage-3` until that stage is finished: run `git checkout stage-3` first.

The game saves itself in your browser. The space bar pauses. At normal speed a week takes four seconds and a campaign about 100 minutes, and there are one slower and three faster speeds. If you like, the clock also stops when something important happens.

## How it works

**Two systems, two ways to govern**

| | Capitalism | Communism |
| --- | --- | --- |
| Your tools | Taxes, tariffs, laws, courts, loans | Prices, wages, targets, moving people between firms |
| Who produces | Private firms that you can invite but not command | State firms that follow your orders |
| What goes wrong | Bank crises, monopolies, firms that leave | Queues, false reports, worn-out machines, hidden trade |
| Who judges you | Voters, every eight years | A party congress, every eight years |

**People.** Click any of the twelve characters to see what they need, why they lack it and what you can do about it now. Their families have children, grow old, and hand over to the next generation. Behind them stand about 400 households, each with its own home, work, savings, needs and vote. Tap a house to meet the people who live there.

**Trade.** Your hills have clay and grain, but no timber and no machines. Four partner towns sell and want different things, and that changes over the years. You can sign deals, or buy and sell on a market with booms and slumps.

**Firms with a mind of their own.** Private firms weigh prices, deals, skills and taxes. Confident ones hire and build. Worried ones send people home and finally leave. A trade deal in a bad year can save one. Factories share electric power with people's homes, and make less when there is too little. The power station burns coal from abroad, so a miners' strike far away can dim your lamps. You decide how much to keep in store, and who gets power first. A station at full size can still get new turbines, which give more power and burn more coal.

**Schools.** You fund primary schools, a vocational school and university places. Cutting them saves money at once. The bill comes years later, when those children start work.

**People arrive, and want more.** War, hope and a rival port send families your way. You decide how many may stay, and the town needs homes, clinics, schools and parks for them. As people earn and learn more, they want tea and coffee, then household machines, then cars, and those need power stations and paved streets.

**A town you can read.** The people in the streets follow the real numbers. Factories change shift, farmers work the fields, and carts carry what was made. Goods lie in real buildings, and you can look at the shelves of every shop. People without work stand at the quay, and without a bridge, anyone who has to cross waits for the ferry.

**An opponent.** Somebody else wants your job. They campaign where people are unhappy. If you lose the vote, they govern and you go into opposition, until people want you back.

Both systems have real strengths and real failures. The game does not tell you which one is better.

## Where it is going

| Stage | Content | State |
| --- | --- | --- |
| 1. One town | Trade, building, twelve characters | Done |
| 2. Two economies | The same town under either system | Done |
| 3. People and power | Families, opponents, schools, newcomers, growing wishes | Done |
| 4. A living town | Homes, jobs and ways to work for every household, goods on the move | Done |
| 5. A growing town | A town that spreads, coal and power, unemployment, homes for the old, better schools | In progress |
| 6. A country | Two towns first, then several, joined by roads, rail and ports. After the second town: more goods, culture and tourism, the press. Favours and scandals | Next |
| 7. A trading world | 15 territories, visas, flights, currencies, research, climate | Planned |
| 8. The contest | Diplomacy, security deals, war | Planned |
| 9. Dynasty | 150 years, passed down through a family | Planned |

Better graphics come last, in Unreal Engine or Godot. That choice is still open.

## In this repository

| Path | What it is |
| --- | --- |
| [`commcap-town/`](commcap-town/) | The game. Its [README](commcap-town/README.md) explains the files |
| [`commcap/`](commcap/) | The first prototype, a turn-based 3D globe |
| [`concept-plan/`](concept-plan/) | Small models behind design decisions |
| [`docs/`](docs/) | The [concept plan](docs/concept-plan.md), a review of its weak points, and ideas for [water, telephone and internet](docs/networks.md) |

The rules are plain JavaScript modules without graphics, so they can be tested without a browser. With Node.js installed, run `node tools/test.mjs` in `commcap-town/`.

## License

[MIT](LICENSE)
