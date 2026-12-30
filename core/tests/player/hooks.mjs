// Gives the players in commcap-town/tools the core instead of the JavaScript rules, and lets them look ahead in one call
const PLAYERS = /commcap-town\/tools\/(recipes|planner|campaign|ways|foe|schools)\.mjs$/;
export async function resolve(what, from, next) {
  // COMMCAP_COUNTRY: the players govern one town each in a country of two, see country.mjs
  const m = from.parentURL && PLAYERS.test(from.parentURL) && /js\/(rules|politics)\.js$/.exec(what);
  return m ? { url: new URL(`./${process.env.COMMCAP_COUNTRY && m[1] === 'rules' ? 'country' : m[1]}.mjs`, import.meta.url).href, shortCircuit: true } : next(what, from);
}
export async function load(url, from, next) {
  const r = await next(url, from);
  if (!/tools\/(recipes|planner)\.mjs$/.test(url)) return r;
  const old = 'for (let i = 0; i < w && !T.over; i++) R.step(T);', source = r.source.toString();
  if (!source.includes(old)) throw new Error('the players look ahead in another way now');
  let text = source.replace(old, 'R.steps(T, w);');
  // Two players take turns: each one stops where it would let a week pass, and the week passes for both towns together
  if (process.env.COMMCAP_COUNTRY) text = text.replace(/export function (adapt|adaptPlan)\(/, 'export function* $1(').replace(/(\n    if \(campaign\(S\)\) \{ |\n    )R\.step\(S\);/g, '$1yield;');
  return { ...r, source: text };
}
