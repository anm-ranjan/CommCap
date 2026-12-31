// Two careful players govern a country with two towns through a whole campaign: one in the port, who also decides the laws, and one inland.
// Prints the votes, and every two years how both towns do.
// Usage: node core/tests/two.mjs native|wasm market|plan [first town] [second town] [road: the week in which the player wants it, -1 never] [terms] [inland: player, none, or mayor:stars:budget, and :listen when the player in the port follows the mayor's plea for goods]
import { register } from 'node:module';
const [how = 'native', side = 'market', one = '0', two = '1', road = '24', terms = '4', inland = 'player'] = process.argv.slice(2);
process.env.COMMCAP_CORE = how; process.env.COMMCAP_COUNTRY = '1'; process.argv.length = 2;
register('./player/hooks.mjs', import.meta.url);
const js = f => import(new URL('../../commcap-town/' + f, import.meta.url).href), { makeTown } = await js('js/town.js'), { SEEDS } = await js('js/seeds.js');
const P = await import('./player/country.mjs'), { world } = P, plan = side === 'plan', t0 = performance.now(), rows = [];
const { adapt } = await js('tools/recipes.mjs'), { adaptPlan } = await js('tools/planner.mjs'), towns = [one, two].map(i => [SEEDS[+i], makeTown(SEEDS[+i])]);
P.begin(towns, side);
const [kind, stars, budget, listen] = inland.split(':');
if (kind === 'mayor') { // whoever applies, the test decides how good the mayor is
  world.turn = 1;
  const p = world.C.mayors.town[1].pool[0]; p.stars = +stars;
  for (const a of [{ t: 'mayor', do: 'hire', n: p.id }, { t: 'mayor', do: 'budget', n: +budget }]) { const no = P.act(world.S[1], a); if (no) throw new Error(no); }
  world.turn = 0;
}
const players = towns.map(([seed, town], i) => { world.turn = i; return plan ? adaptPlan(seed, town, 'normal', null, +terms) : adapt(seed, town, null, 'normal', +terms); });
const { askCountry } = await import('./player/core.mjs'), glance = () => askCountry(world.C, [{ fn: 'glance' }]).results[0];
const mean = (l, f) => +(l.reduce((a, x) => a + f(x), 0) / Math.max(1, l.length)).toFixed(1);
let heard = 0; // pleas for goods that were followed
/** What a careful player does about the way between the towns: the road, and on the communist side what each town sends */
function country() {
  const [S] = world.S; world.turn = 0;
  if (S.foe.power || S.over) return;
  if (+road >= 0 && S.week >= +road && !world.C.link.road && !world.C.link.building && S.money.state > 12000 && S.week % 4 === 0) P.act(S, { t: 'road' });
  const go = listen && S.week % 8 === 2 && world.C.mayors.town[1].mayor?.plea;
  if (go && go.go[1] === 'send') { const g = /cloth/.test(go.text) ? 'cloth' : 'food', L = world.C.towns[0].local, k = g === 'cloth' ? 'sendCloth' : 'send'; heard++; P.act(S, { t: 'send', g, n: (L[k] || 0) + 30 }); }
  if (!plan || S.week % 8 !== 6) return;
  const good = T => { P.steps(T, 24); return 0.7 * P.approval(T) + 0.3 * T.party; }, now = g => world.C.towns.map(x => x.local[g] || 0);
  const tries = [[0, null]];
  for (const by of [-120, -60, 60, 120]) tries.push([0, { t: 'send', g: 'cloth', n: Math.max(0, now('sendCloth')[0] + by) }]);
  for (const i of [0, 1]) for (const by of [-60, -30, 30, 60]) tries.push([i, { t: 'send', n: Math.max(0, now('send')[i] + by) }]);
  let best = [-1e9];
  for (const [i, a] of tries) { world.turn = i; const T = structuredClone(world.S[i]); if (a && P.act(T, a)) continue; const v = good(T); if (v > best[0] + 0.05) best = [v, i, a]; }
  if (best[2]) P.act(world.S[best[1]], best[2]);
  world.turn = 0;
}
/** A mayor leaves a run on the bank to the player, who tries every answer a little ahead */
function bankRun() {
  const S = world.S[1];
  if (S.ask?.id !== 'bankrun' || S.foe.power || S.over) return;
  const tried = [0, 1, 2].map(v => { const T = structuredClone(S); if (P.act(T, { t: 'answer', id: 'bankrun', v })) return [-1e9, v]; P.steps(T, 45); return [P.approval(T) + Math.min(0, T.money.state) / 4000 + Math.min(15000, T.money.state) / 9000, v]; });
  P.act(S, { t: 'answer', id: 'bankrun', v: tried.sort((a, b) => b[0] - a[0])[0][1] });
}
for (let done = false; !done;) {
  players.forEach((p, i) => {
    world.turn = i;
    if (i && kind !== 'player') { if (kind === 'none' && world.S[1].ask) P.act(world.S[1], { t: 'answer', id: world.S[1].ask.id, v: 0 }); if (kind === 'mayor') bankRun(); return; }
    done = p.next().done || done; });
  if (done) break;
  country(); P.week();
  const { towns: T, link } = world.C;
  if (T[0].week % 96 === 0) rows.push({ y: T[0].week / 48, here: glance().map(g => g.here), votes: P.votes(world.S[0]), cash: Math.round(T[0].money.state / 1000), foe: T[0].foe.power, road: link.road, towns: T.map(S => { const H = S.households.list; return { n: H.length, mood: mean(H, h => h.mood), trust: mean(H, h => h.trust), out: S.groups.reduce((a, g) => a + g.out, 0), homeless: H.filter(h => h.home == null && !h.with).length, mill: S.mill.jobs, cloth: +S.price.cloth.toFixed(1), food: +S.price.food.toFixed(1), queues: S.queue && [S.queue.food, S.queue.cloth].map(x => Math.round(x * 100)), timber: Math.round(S.local.timber), sends: [S.local.send, S.local.sendCloth], built: S.lots.filter(l => l.on > 1).length }; }) });
}
const S = world.C.towns[0];
const m = S && world.C.mayors.town[1].mayor;
console.log(JSON.stringify({ side, inland, heard, here: glance().map(g => g.here), mayor: m && { stars: m.who.stars, fund: Math.round(m.fund), runs: m.runs, plea: m.plea?.text, done: m.done.map(d => d.text) }, pair: `${one}-${two}`, road: world.C.link.road, votes: S.past.map(p => p.votes + (p.foe ? 'F' : '') + (p.rising ? '!' : '')), moved: world.C.link.left, seconds: Math.round((performance.now() - t0) / 1000), week: S.week, rows }));
