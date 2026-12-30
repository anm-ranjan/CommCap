// The core for the computer players: one state in, one state out. The players keep their state object, and its contents are replaced.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = f => new URL(f, import.meta.url), wasm = process.env.COMMCAP_CORE === 'wasm' && (await (await import(here('../../build/commcap.mjs').href)).default());
export function ask(S, calls) {
  const input = JSON.stringify({ state: S, calls }), out = wasm ? wasm.ccall('commcap_run', 'string', ['string'], [input]) : spawnSync(fileURLToPath(here('../../build/commcap-native')), { input: input + '\n', maxBuffer: 2 ** 30, encoding: 'utf8' }).stdout;
  const r = JSON.parse(out); if (r.error) throw new Error(r.error); return r;
}
export function become(S, next) { for (const k in S) delete S[k]; Object.assign(S, next); }
export const only = (S, call) => ask(S, [call]).results[0];
/** Two towns and the way between them, some weeks further */
export function country(towns, link, weeks) {
  const input = JSON.stringify({ towns, link, weeks }), out = wasm ? wasm.ccall('commcap_run', 'string', ['string'], [input]) : spawnSync(fileURLToPath(here('../../build/commcap-native')), { input: input + '\n', maxBuffer: 2 ** 30, encoding: 'utf8' }).stdout;
  const r = JSON.parse(out); if (r.error) throw new Error(r.error); return r;
}
