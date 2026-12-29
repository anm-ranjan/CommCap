// Gives the players in commcap-town/tools the core instead of the JavaScript rules, and lets them look ahead in one call
const PLAYERS = /commcap-town\/tools\/(recipes|planner|campaign|ways|foe|schools)\.mjs$/;
export async function resolve(what, from, next) {
  const m = from.parentURL && PLAYERS.test(from.parentURL) && /js\/(rules|politics)\.js$/.exec(what);
  return m ? { url: new URL(`./${m[1]}.mjs`, import.meta.url).href, shortCircuit: true } : next(what, from);
}
export async function load(url, from, next) {
  const r = await next(url, from);
  if (!/tools\/(recipes|planner)\.mjs$/.test(url)) return r;
  const old = 'for (let i = 0; i < w && !T.over; i++) R.step(T);', source = r.source.toString();
  if (!source.includes(old)) throw new Error('the players look ahead in another way now');
  return { ...r, source: source.replace(old, 'R.steps(T, w);') };
}
