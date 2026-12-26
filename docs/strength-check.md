# CommCap strength check

Dec 24, 2026

The plan holds together well inside each topic. The weak points lay between topics: one strategy wins too often, four things that drive real societies were missing, and a few rules contradicted each other. The missing factors and most fixes are now in the concept plan. The balance between strategies is still open.

This review covers the [concept plan](https://claude.ai/artifact/CDernu7jwdsfyvcKjSXNto). The tests use made-up numbers, so they show how the rules behave, not how the real world does.

## The biggest problem: one strategy wins too often

I turned the main rules into a small model and played 400 games of 150 years with seven fixed strategies.

The first model left out an important chain: schooling lowers births, workers become scarce and dear, welfare grows, and long peace makes voters cut defence until a rival attacks. Including it changes the winner.

| Version of the model | Schools and free press, small army | Schools and strong defence |
| --- | --- | --- |
| Without the chain | Best in 100% of games | 0% |
| With the chain, and rivals from calm to aggressive | 11% | 83% |
| Also with drawbacks of openness and unequal starts | 7% | 73% |

With the chain and mixed rivals, the country with a small army was attacked about five times in 150 years, the well-defended one almost never.

### With three levels of education

A newly built model with 600 games splits schooling into primary, vocational and university. Its numbers cannot be compared directly with the table above.

| Version | Leading strategy | Best in |
| --- | --- | --- |
| One school budget | Full schooling, strong army | 92% |
| Three levels | All three levels, strong army | 79% |
| Three levels, university dearer in poor countries | All three levels, strong army | 73% |
| The same, poor countries with a hostile neighbour only | Primary and vocational, strong army | 56% |

Levels make the choice depend on the situation, mainly for poor countries.

### With willingness to serve

The next version adds three rules: numbers count squared in battle, military breakthroughs are rare, and higher education lowers the number of volunteers. How strongly it does so decides the result:

| Fewer volunteers if everyone has higher education | University for all, strong army | Vocational schools, strong army |
| --- | --- | --- |
| 25% fewer | Best in 49% | Best in 47% |
| 50% fewer | 37% | 59% |
| 75% fewer | 8% | 79% |

The mild version gives the best balance so far. With it, calm and richer countries do better with universities, while countries with a hostile neighbour do better with vocational schools and more soldiers. The proposal is to start the game there. Leaders in the test cannot raise pay, order a draft or find allies, which would soften the effect further.

All costs and effects in the models are assumptions, so further tuning belongs in the playable game.

The chain removes the first winner, but a new one takes its place. If the right answer is always the same, there is no struggle between systems. What the right answer is must depend on the situation, so these fixes remain:

- **Unequal starts:** a hostile neighbour, a poor harvest region, or graduates with no jobs to go to.
- **Costs of openness:** rivals can meddle through a free press, rich owners can buy it, and decisions take longer.
- **Limits to schooling:** without firms and power to match, educated people emigrate or protest.

The model used fixed strategies that never adapt, and it does not compare the two systems with each other. That balance still has to be tested in the game itself.

## Contradictions in the plan

| Problem | Proposed fix |
| --- | --- |
| A year lasts 4 minutes, so 150 yearly budgets and deals that settle every season could interrupt you constantly. | Keep the yearly budget, but last year’s plan carries over unless you change it. Deals run for years. |
| You could win in year 40, long before the 150-year dynasty has played out. | A majority must last 25 years to win. Otherwise the result is judged at year 150 by how people lived. |
| Rare metals, oil and electronics matter from the start, but the game begins with the first railways. | A resource gains value when its technology arrives. A poor desert can become the richest place on the map. |
| All debt works the same way, although the plan has home and foreign money. | Debt in home money leads to inflation. Debt in foreign money leads to default. |
| Communist failures are mostly the player’s own cheating, while capitalist failures are mostly someone else’s fault. | Give the capitalist player temptations too: donors, cheap sales of state property to friends, tax gifts before elections. Give the communist side real strengths, such as housing everyone and rebuilding fast. |
| Corporate tax is the only tax. | Add taxes on income, wealth and shopping. Who pays becomes a political choice. |

## Dependencies

I listed every cause and effect in the plan: 66 quantities and 110 links.

- **War has no cause.** The plan says what war does, but not what starts it. Links are needed from scarce resources, hostile neighbours, nationalism and leaders who need a distraction.
- **Conquest and influence lead nowhere.** Winning a territory should bring resources and people, and also the cost of keeping its trust.
- **Growth feeds itself in many ways.** Schools, health, upkeep and research each raise output, which pays for more of the same. An early leader keeps winning.
- **Brakes to strengthen:** rising wages, ageing, higher expectations, expiring patents, pollution, and rivals who copy you.

## Compared with today’s world

| Topic | Today | In the plan | Suggestion |
| --- | --- | --- | --- |
| Systems | Most countries mix markets and state ownership | Two clear sides, with reforms | Keep. Contrast makes the game readable. |
| Inequality | The richest 10% own 75% of all wealth, the poorer half 2% ([Al Jazeera on the World Inequality Report 2026](https://aljazeera.com/news/2025/12/10/where-in-the-world-are-wealth-and-income-most-unequal)) | Mentioned, but not measured | **Add** |
| Private debt | Under 143% of world output, more than public debt at nearly 93% ([IMF, 2025](https://www.imf.org/en/blogs/articles/2025/09/17/global-debt-remains-above-235-of-world-gdp)) | Only the state borrows | **Add** banks and credit |
| Public debt | Nearly 94% of world output in 2025, heading for 100% by 2029 ([IMF, 2026](https://www.imf.org/-/media/files/publications/fiscal-monitor/2026/april/english/execsum.pdf.md)) | Lenders grow nervous above 60% | Raise the limit for trusted countries |
| Work | Most jobs in rich countries are in services | Mostly farms and factories | **Add** offices, shops, care and software |
| Births | 2.3 per woman; more than half of countries are below the 2.1 needed to stay level ([UN, 2024](https://population.un.org/WPP/Publications/Files/WPP2024_Key-Messages.pdf)) | Ageing included | Keep |
| Defence | 2.5% of world output in 2025 ([SIPRI](https://www.sipri.org/publications/2026/sipri-fact-sheets/trends-world-military-expenditure-2025)) | Included | Keep |
| Technology | Software, data and AI spread worldwide within years | Machines and patents | Add in the late game |

The services row and the systems row are general knowledge, not looked-up figures.

## Factors to add

Each new factor makes the game harder to learn, so I would add only the first four.

**Add now, because other rules depend on them:**

1. **Inequality:** the gap between rich and poor, by district. It drives unrest, crime, health and votes.
2. **Banks and credit:** loans build homes and firms, then cause bubbles and crashes. This is the missing engine behind the capitalist crisis. The communist counterpart is state firms that never repay.
3. **Service jobs:** where weavers go when the mills close.
4. **Causes of war:** as listed above.

**Add later, as events or late-game technology:** epidemics, automation and AI, water disputes, organised lobbies and unions, crime, social media.

**Leave out for now:** world institutions, space, and detailed law. They add rules without changing what happens to a character.
