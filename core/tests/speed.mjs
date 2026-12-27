// How long the core needs to work out what all twelve groups lack. Usage: node core/tests/speed.mjs native|wasm
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = f => new URL(f, import.meta.url), js = f => import(here('../../commcap-town/js/' + f).href);
const R = await js('rules.js'), { makeTown } = await js('town.js'), how = process.argv[2] || 'native', N = 20000;
const core = how === 'wasm' && (await (await import(here('../build/commcap.mjs').href)).default());
for (const side of ['market', 'plan']) {
  const S = R.newGame(makeTown(7), 7, 'normal', side);
  for (let w = 0; w < 200; w++) { if (S.ask) R.act(S, { t: 'answer', id: S.ask.id, v: 0 }); R.step(S); }
  const ask = n => JSON.stringify({ state: S, calls: Array.from({ length: n }, () => ({ fn: 'measure' })) }), run = n => {
    const q = ask(n), t = performance.now();
    if (core) core.ccall('commcap_run', 'string', ['string'], [q]); else spawnSync(fileURLToPath(here('../build/commcap-native')), { input: q + '\n', maxBuffer: 2 ** 30 });
    return performance.now() - t;
  };
  run(10); const ms = run(N) - run(1);
  const t = performance.now(); for (let i = 0; i < 2000; i++) R.measure(S); const old = (performance.now() - t) / 2000;
  console.log(`${side}: one group takes ${((ms / N / 12) * 1000).toFixed(1)} microseconds in C++ (${how}), ${((old / 12) * 1000).toFixed(1)} in JavaScript`);
}
