# CommCap core

The rules of the game in C++. The browser uses them through WebAssembly, and Unreal will use the same files later. Until the move is finished, the game still runs on the JavaScript rules in `commcap-town/js/`, and those are the reference.

| Path | What it holds |
| --- | --- |
| `src/api.cpp` | The only door into the core: `commcap_run`, JSON in and JSON out |
| `src/state.*` | The state of one game |
| `src/people.*`, `src/learning.*` | Ported rules, one file for each JavaScript module |
| `src/json.hpp`, `src/num.hpp` | JSON, rounding and random numbers |
| `tests/compare.mjs` | Gives the same states to both versions and compares every field |

## Commands

```bash
core/build.sh native                      # any C++20 compiler
. ~/tools/emsdk/emsdk_env.sh              # on Jarvis, before building for the browser
core/build.sh wasm
node core/tests/compare.mjs native 0 3    # native or wasm, first town, number of towns
```

## How a module is ported

1. Translate it without changing any rule. Fields it uses move from `rest` to typed fields in `state.hpp`.
2. Add its calls to `api.cpp` and to `compare.mjs`.
3. Every field must match in every digit, natively and in WebAssembly.

New rules wait until the whole port matches.

## Rules for hosting

The game must run from any plain web host, such as Cloudflare Pages.

- **No server code.** Games are calculated and saved in the browser, so more players cost nothing.
- **One thread.** Threads in WebAssembly need special headers that some hosts cannot send.
- **Small files.** Watch the size of `commcap.wasm`. A phone should start the game in seconds.
- **Relative paths only**, so that the game also works in a subfolder.
- **No keys or secrets** in the page. Everybody can read what the browser loads.
