# CommCap

A strategy game about capitalism and communism, and what each system does to ordinary people. It runs in the browser first and moves to a bigger engine last. Unreal or Godot is chosen then.

This file holds the lasting rules for working in this repository. For the current state, open problems and next steps, read `HANDOVER.md`. For the full design, read `docs/concept-plan.md`.

## Repository

| Path | What it is |
| --- | --- |
| `commcap-town/` | The active game: one town, real time, playable under either system. Work happens here. |
| `core/` | The rules in C++, being moved over module by module. `core/README.md` explains how. |
| `commcap/` | The first prototype: a turn-based 3D globe. Kept for its map and territories, which the trading world (stage 7) needs. Do not extend it. |
| `concept-plan/` | Small models behind design decisions. Their numbers are made up. |
| `docs/` | The concept plan and a review of its weak points. |
| `README.md` | The public introduction to the game. Update it when a stage is finished or the way to play changes. |

`commcap-town/README.md` says what each file holds.

## Commands

Run these in `commcap-town/`. Node.js is enough. There is no build step and there are no packages to install.

```bash
python3 -m http.server 8000 --bind 0.0.0.0   # then open http://localhost:8000
node tools/test.mjs             # speed, replay, saves, totals, neglect loses: run after every rule change
node tools/ways.mjs 0 8         # every need has a remedy: run parts 0 to 7
node tools/recipes.mjs 23 0 4 normal   # fixed recipes against an adapting player: parts 0 to 3
node tools/planner.mjs 0 1 normal      # the same for the communist side
node tools/bank.mjs late        # ways of handling the bank
node tools/money.mjs            # sudden jumps in ordinary payments
node tools/foe.mjs market         # the opponent in office and your return: market or plan
node tools/schools.mjs market 0 cut # cutting schools against investing (invest): one line per run
node tools/firms.mjs            # one firm in a slump and a boom, with and without a trade deal
node tools/core.mjs market 0    # the built C++ rules are up to date, and new games and old saves play: market or plan
node tools/screens.mjs market 0 # clicks through every screen in a simulated page: market or plan, add old for an old save
node tools/life.mjs market 0    # visible people and carts match the numbers: market or plan, towns 0 to 29
node tools/towns.mjs 100 1      # faults in generated towns: run after changes to town.js or check.js
```

**Always bind the game server to `0.0.0.0`**, never to `127.0.0.1`, so that Tommie can also open it from other devices on the network.

`ways.mjs`, `foe.mjs` and `schools.mjs` play the old JavaScript rules when started like this. For today's game run them from the root through the C++ rules, for example `node core/tests/tools.mjs wasm ways 0 8`.

`test.mjs`, `ways.mjs`, `recipes.mjs` and `planner.mjs` play whole games and can take minutes. Run the parts of a script side by side.

## Heavy work runs on Jarvis

Tommie's Mac gets too hot from long test runs. Run test campaigns and other heavy computations on Jarvis, not on the Mac.

- This covers whole campaigns, comparisons over many towns, and the full runs of `ways.mjs`, `recipes.mjs`, `planner.mjs`, `schools.mjs` and `foe.mjs`. Short checks of a few seconds can stay on the Mac.
- Sync the code first, as described below, then run the scripts over `ssh Jarvis.local`. Check the free processors with `nproc` and `uptime` before choosing how many to run side by side.
- Write results outside `/archive/CommCap`, so that they do not mix with the code.
- If Jarvis cannot be reached, tell Tommie and ask before running heavy work on the Mac.

## Tests go to a subagent

Tommie's rule of 28 December: a subagent on Sonnet 5.6 with high effort runs the tests and collects the data. The main session plans the test and draws the conclusions.

- Start it with the Agent tool: `model: "sonnet"`, `effort: "high"`, in the background. This rule is the standing permission to do so.
- Use it for test campaigns, comparisons, the long test scripts, and playing on Jarvis. A check of a few seconds needs no subagent.
- Give it everything it needs, because it does not know the conversation: the question, the folder and version to test, the exact commands, towns and terms, where results go, how many runs side by side, and which table to bring back.
- It returns numbers, the paths of the raw results, and every crash, missing run or oddity. It does not explain causes, change the game's code, commit, or delete results.
- The main session checks that the number of runs is complete and looks at some raw results itself before it concludes anything.
- Tests on Jarvis run detached (`setsid -f nohup`), so that a sleeping Mac does not stop them. Wait with short `ssh` checks in a loop, never with one long connection: it hangs when Tommie closes the lid.
- One subagent at a time uses Jarvis for heavy work, so that two campaigns do not compete for the processors.
- **Start with a few towns, and add more only when the result is unclear** (agreed with Tommie on 29 December). About 4 to 6 towns for each side are enough to see a large effect. Small differences in votes need far more, see "Traps in the code" in `HANDOVER.md`. Leave out variants that do not answer the question, and say before a campaign why it needs its number of runs.

## Playing the game to test it

When a test needs somebody to play the game, let Claude play it on Jarvis, and then gather what it did. No need to ask first.

- Claude Code is installed on Jarvis. Start it over `ssh` with `claude -p "<task>" < /dev/null`. Put `~/.nvm/versions/node/v22.22.3/bin` on the `PATH` first.
- Computer use is not enabled by default on the Mac. In the command line it exists only for macOS, so it does not work on Jarvis (checked in December 2026).
- On Jarvis, use `commcap-town/tools/browser.mjs` instead. It plays the game in a real Firefox, in a hidden window, at phone width (390 px): clicks, page errors and screenshots.
- Sync the code first, so that the current version is played, and serve it from `/archive/CommCap/commcap-town`.
- Work in `~/commcap-runs/play`. Ask for a short report and screenshots, copy the screenshots back and look at them yourself.
- Run it in the background with a time limit, and stop the server and browser that you started.

## Copy on Jarvis

Character design in Unreal Engine and Blender will happen on Jarvis, a separate Ubuntu machine. Always keep a copy of this codebase there, in `/archive/CommCap`. After each finished set of changes, run this from the root of this repository:

```bash
rsync -av --exclude .git --exclude core/build --exclude /godot --exclude commcap.zip --exclude .DS_Store ./ Jarvis.local:/archive/CommCap/
```

- If Jarvis cannot be reached, carry on and tell the user that the copy is out of date.
- `/archive/CommCap/godot` exists only on Jarvis. Codex makes the 3D parts there, in a git repository of its own. Claude Code writes only in its `contract/` folder and its handover files.
- Do not add `--delete`. Files made on Jarvis, such as models, may exist only there.
- This folder is the master for code. Before syncing, add `-n` to preview, and do not overwrite code that was edited on Jarvis without asking.

## Domain

Tommie owns `slopgames.stream`, bought through Cloudflare Registrar. Nothing is published there yet. Ask before publishing or changing DNS.

## Progress reports

After each finished step of a stage, and whenever Tommie asks, write a progress report for the current stage:

- Save it as `Progress_Report/Progress_DDMMYY_HHMM.md`, with the local date and time (`date +%d%m%y_%H%M`). Write a new file each time and leave the older ones unchanged.
- Say what is done, what is left, the test results with numbers, the open problems, what was not checked, and what Tommie has to decide.
- **When a new session starts, glance through the reports in `Progress_Report/`.** Read the newest one fully and skim the older ones, so that you know what was tried, what Tommie found and what is still open.
- The folder is in `.gitignore`. Do not commit it. Lasting facts still belong in `HANDOVER.md`.

## Code rules

- **Rules know nothing about graphics.** `rules.js`, `capital.js`, `planned.js`, `people.js`, `politics.js`, `learning.js`, `firms.js`, `arrivals.js`, `wants.js`, `electric.js`, `trade.js`, `town.js` and `rng.js` must not touch the page, the clock or `Math.random`. They are being moved to C++, which must not depend on Unreal or Godot.
- **What moves in the town follows the numbers.** `life.js` decides who walks where. It reads the state, never changes it, and knows no graphics. `view.js` only draws it.
- **The same start number and the same decisions give the same game.** Use `next(S)` from `rng.js` for chance. Use only `+ - * /` on fractions.
- **Money moves only through `pay()`**, in whole numbers, with a payer and a receiver. Goods change only through `make()` and `use()`. Households come and go through `arrive()` and `leave()`, and children are counted too. `audit(S)` must return an empty list after every step.
- **Every player decision goes through `act(S, action)`.** It returns `null` when it worked and a sentence with the reason when it did not. The interface never changes the state itself. The opponent governs through `act(S, action, true)`, which leaves the decision out of the log, because a replay repeats it by itself.
- **One step is one week.** A year has 48 weeks, a term has 8 years and a campaign has 4 terms. At 1× a week takes four seconds.
- **Old saves must keep loading.** Give each new state field a default in `migrate(S)`. Raise `VERSION` only when an old game cannot be carried over.
- **No powers, roots or trigonometry in the rules.** Write `x * x`, not `x ** 2`: JavaScript and C++ may round them differently.
- **The game runs on the C++ rules.** After a change in `core/src/`, build on Jarvis with `core/build.sh wasm` and copy `commcap-town/core/` back. `tools/core.mjs` notices an old copy.
- **While the rules move to C++, both versions must match.** After a change to a ported JavaScript module, change the C++ too and run `core/tests/compare.mjs`.
- **The game must run from a plain web host:** no server code, one thread, relative paths, no secrets in the page.
- **Plain ES modules and the bundled three.js** for the screens. Do not add a framework, a bundler or a package without asking.

## Design rules

These are settled. Do not change them without asking Tommie, the owner.

- The world is fictional, with invented countries on the real map of the Earth. No Cold War references.
- Both systems need real strengths and real failures. The game must not lecture.
- The player never places a building or a road. They set budgets, release funds, invite tenders and sign deals. The town builds itself.
- Private firms cannot be ordered around. The capitalist player uses taxes, tariffs, laws and courts. The communist player commands state firms directly.
- Real time with pause. No changing sides during a game. Characters can die, and the player can lose power.
- **No need without a solution.** Whatever a character complains about, the player can do something about it now.
- **No ignored orders.** If an order has no effect, or only part of one, the screen says why.
- **The reason shown is the reason calculated.** Explanations come from the needs calculation and are never written separately.
- **No fixed recipe always wins**, while a player who watches and adapts usually does.
- **No sudden switches at a limit.** Effects grow gradually. A hard switch at the debt limit once made pay jump up and down every week.

## Working with Tommie

- Be direct. Point out mistakes in logic, and praise only what is truly creative.
- When Tommie reports odd behaviour, reproduce it in a test game first. Then say whether it is a bug, a design flaw or intended, with numbers from before and after.
- Ask Tommie to play only when the interface or the gameplay has changed a lot. Test fixes and small steps yourself, also by playing on Jarvis, and report the result.
- Check changes to screens in a real browser at phone width (390 px).
- Text in the game is plain English in short sentences.
