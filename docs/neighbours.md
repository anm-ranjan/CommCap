# When a slump should cost votes

A briefing of 29 December 2026 for the next step of stage 5. Tommie said yes to the direction: theft and long joblessness should matter more, so that ignoring a slump costs votes and answering it wins some back. Background: `docs/unemployment.md`.

## Built on 29 December

Tommie chose way A with visible help easing the blame, the capitalist side first, the targets below, and shopkeepers who mind theft more. The rest of this file is the briefing from before.

- **Reason `ignored`** (need Faith, `core/src/street.cpp`): `BLAME * (theft + worn neighbours still without work) / 2 * (1 - help)`. Worn families who work again do not count: counting them kept abandoned towns down through the bank's confidence.
- **Help** eases it: up to 50% each for public works (share of the long jobless who have a place there), patrols and a known centre.
- **Shopkeepers** (trade `shop`) and big owners mind theft and shutters 1.5 times as much. The communist side is unchanged: 6 campaigns gave the same votes with the first version, and no communist rule changed after that.
- **`BLAME` 100, `MIND` 0.02.** 160 met the slump targets better, but cost 7.5 points in campaigns without a forced slump, mostly in terms 3 and 4, and one town fell from 91% to 1%. Do not raise it again without that test.

| 30 towns, all branched from the same week 456 (standard error) | Old | Now | Target |
| --- | --- | --- | --- |
| Ignored against no slump, week 528 | -8.0 (1.6) | -11.1 (1.7) | -12 to -15 |
| Careful player against no slump, week 528 | -6.4 (1.5) | -7.8 (1.7) | -5 to -7 |
| Careful player against ignored, week 528 / 552 | +1.6 / +1.4 | +3.3 (0.9) / +5.8 (1.4) | at least +5 |
| Votes won without a forced slump, 60 campaigns | 218 of 240 | 204 of 240, vote -2.1 (1.7) | about the same |

Each answer alone against ignoring, average of weeks 480 to 624: public works 20 +3.9 (1.4), centre +1.3 (0.7), patrols from week 504 +0.4 (0.5), with a peak of +3.0 (1.0) at week 552. **Open:** centres and patrols still earn little.

**Known failure:** `street.mjs` fails for town 183 (16th in the list from 0): 11.7% badly worn in the last two years against a limit of 10.8%.

**Test with `core/tests/branch.mjs`, not with whole campaigns.** Settings held from week 0 made paired towns differ by up to 39 points before the slump began.

## The problem

Patrols, public works and youth centres help people, but a player who looks only at votes can ignore them. Tommie played with patrols at 0 and no youth centre and missed neither.

| Careful player, capitalist, 30 towns, 4 terms | Votes won of 120 |
| --- | --- |
| Free choice | 109 |
| Never public works, never patrols | 112 |
| Free choice, forced slump in term 2 | 113 |
| Never public works, never patrols, forced slump | 114 |

These differences are within chance. In the slump both answers together cut the typical worst theft from 0.36 to 0.14 and badly worn families from 7% to 5%.

## Why it costs no votes: measured

20 saved capitalist slump towns, played 48 slump weeks further without any help. The vote is the one that trust would settle at if life stayed as it is in that week. It is not a played election.

| Family | Share of its vote you get |
| --- | --- |
| Out of work, not badly worn | 0% |
| Badly worn (over 25) | 6% |
| Badly worn, if the wear were taken away | 7% |
| All others | 47% |

| Change to the town | Vote (standard error) |
| --- | --- |
| No theft and no closed shutters | +1.9 (0.2) |
| Nobody worn down, health only | +0.1 (0.0) |
| Patrols at 100%, before theft falls | -0.2 (0.0) |
| Worst street at theft 1, shutters 0.5 | -2.5 (0.4) |
| Every street at theft 1, shutters 0.5 | -13.7 (0.9) |

What follows from this:

1. **The families who suffer have no votes left to take away.** More pain for them changes nothing. Votes can only come from the neighbours who still have work.
2. **Theft and shutters together are worth about 2 points**, although theft in the worst street was at 0.4 to 0.9. Patrols prevent at most 65% of theft, so they can win back about 1 point, and they cost money.
3. **Only one street is hit.** The worst street had 0.39 to 0.90, the average of the five shops 0.10 to 0.36.
4. **The mood formula hides small worries.** Mood is `100 - 0.62 * average pain - 0.36 * worst pain / 1.4`. Theft counts under Rest and shutters under Cost, so both are averaged with all other needs.

Not measured: the communist side, public works and youth centres one by one, and real elections with stronger effects.

## Where it is calculated

| What | Where |
| --- | --- |
| Theft, fear, shutters, patrols | `core/src/street.cpp`. `FEAR` 35, `CLOSED` 40, `TRACE` 0.05, `HALF` 0.07, `DETER` 0.65, `INDOORS` 0.2, `STOPPED` 10, `BEAT` 0.6 |
| Wear on the capitalist side, centres | `core/src/hardship.cpp` |
| Drinking and wear on the communist side | `core/src/spirits.cpp` |
| Reasons `unsafe`, `shutters`, `watched`, `drink` | `core/src/needs.cpp`, `feel()`, just before `reach()` |
| Mood from the needs | `core/src/needs.cpp`, end of `feel()` |
| Trust from mood: falls 0.034 a week, rises 0.026 | `core/src/week.cpp`, `peopleWeek()` |
| Vote from trust: 0% at 22, 100% at 78, less the pull of the opponent | `core/src/politics.cpp`, `share()`. On the communist side the street is 60% of the result and the party 40% |
| Remedies | `core/src/remedies.cpp`, search for `unsafe` and `watched` |
| Sentences for the reasons | `commcap-town/js/stories.js`, search for `unsafe`. Setting text: `PATROL` in `ui.js` |
| When the test player uses each answer | `commcap-town/tools/recipes.mjs`: works from 4% out of work, patrols from theft 0.2, centres from 10% badly worn in a district |

These street rules exist only for single households, so only in C++. A change there needs a build on Jarvis (`core/build.sh wasm`) and a copy of `commcap-town/core/` back to the Mac. A change to a formula that both versions share, such as trust or mood, must be made in JavaScript too and checked with `compare.mjs`.

## Ways to do it

| Way | For | Against |
| --- | --- | --- |
| A. **Neighbours blame the government.** Seeing badly worn families and theft in one's own street costs trust in the state (need Faith), growing gradually | Reaches the people who still vote. Public works and centres win votes back too, because they reduce the cause | One more reason to explain. Needs an upper limit |
| B. Raise `FEAR` and `CLOSED` | Smallest change | Helps patrols most, not the answers to the cause. Makes a bad street harsher |
| C. Theft reaches neighbouring streets, or the whole town a little | More people notice | Risk of a downward spiral |
| D. Change the mood formula | Would help every small worry | Shifts the balance of the whole game. Not advised |

**Proposal: A, with a small part of B if patrols still bring too little.** A shopkeeper should mind theft more than others: today owners feel only half of `unsafe` and a quarter of `shutters`. That needs a decision by Tommie.

A should use the street of the household (`neighbours()` already counts its families and the badly worn ones) and not a town average, so that the reason shown is the reason calculated. Visible help could soften it: people see that something is done. That is an idea, not a decision.

## Limits to keep

- No sudden switch at a limit, and a highest loss. One closed factory once took the vote from 85% to 2%.
- In good times (2 to 4% out of work) almost nothing should change.
- Every new reason needs a remedy that can be used now (`ways.mjs`, `remedies.mjs`).
- The communist side is harder in the late terms already. There, worn families come from drinking. Decide whether the new reason applies there, and measure it separately.
- Old saves must keep loading. Way A needs no new state field.

## Suggested targets, to be agreed with Tommie

| | Today | Target |
| --- | --- | --- |
| Slump in term 2, no works or patrols: vote at its lowest, against no slump | about -7 | about -12 to -15 |
| The same slump, answered well | about -5 | about -5 to -7 |
| Answered against ignored, during the slump | -3 to +2, not clear | at least +5, clearly above chance |
| Free choice without a slump, votes won of 120 | 109 | about the same |
| Public works, patrols or centres held all game | not too good | still not too good |

Then the test by leaving out: in a slump, a careful player without public works, without patrols or without centres must do clearly worse than one with all three. Leave each out by itself. An answer that nobody misses is changed or dropped.

## Test tools

- `Progress_Report/voice.mjs` (not in git, also `~/commcap-runs/voice.mjs` on Jarvis): the measurement above, in under two minutes. `node ~/commcap-runs/voice.mjs <code folder with core/build> ~/commcap-runs/idle-out/snap`. The saves are from before the theft rules, so it plays 48 weeks first.
- `core/tests/campaign.mjs` with `COMMCAP_PIN=jobs=0,patrol=0` and `COMMCAP_SLUMP=456:528`. The setting for "no youth centres" does not exist yet and must be added.
- `~/commcap-runs/step7-run.sh`, `step7-sum.mjs` and `step7-chk.mjs` on Jarvis: queue, summary and check of the 400 runs in `step7-out/`. They are the "before" numbers: the rules have not changed since.
- `core/tests/street.mjs`: the town must still recover without help.

## Questions for Tommie

1. Way A, or another one?
2. Does it apply to both sides, or first only to the capitalist one?
3. Are the targets above right?
