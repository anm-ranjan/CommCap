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
/** The same for a country with two towns: { towns, link }. Calls go to towns[c.town], and "week" to both. */
export function askCountry(C, calls) {
  const input = JSON.stringify({ country: C, calls }), out = wasm ? wasm.ccall('commcap_run', 'string', ['string'], [input]) : spawnSync(fileURLToPath(here('../../build/commcap-native')), { input: input + '\n', maxBuffer: 2 ** 30, encoding: 'utf8' }).stdout;
  const r = JSON.parse(out); if (r.error) throw new Error(r.error); return r;
}
