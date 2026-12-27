// Clicks through every screen in a simulated page while a game runs on the C++ rules, and looks for errors and gaps in the text. No picture is drawn.
// Usage: node tools/screens.mjs market 0 (or plan, and a town from 0 to 29). Add old as the last value for a game saved in stage 2.
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
const [side = 'market', nth = '0', how = ''] = process.argv.slice(2), heard = {}, els = {}, faults = new Map(), stub = 'export const makeView = () => new Proxy({ spot: {} }, { get: (t, k) => t[k] ?? (() => null) });';
register('data:text/javascript,' + encodeURIComponent(`export const load = (url, c, next) => /js\\/view\\.js$/.test(url) ? { format: 'module', shortCircuit: true, source: ${JSON.stringify(stub)} } : next(url, c);`));
const node = id => (els[id] ??= { id, innerHTML: '', textContent: '', hidden: false, dataset: {}, children: [], style: { setProperty() {} }, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, contains: () => false, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, append() {}, prepend() {}, remove() {}, setAttribute() {}, focus() {}, scrollIntoView() {} });
Object.assign(globalThis, { window: globalThis, innerHeight: 844, addEventListener() {}, requestAnimationFrame: () => 0, matchMedia: () => ({ matches: false }) });
globalThis.document = { getElementById: node, createElement: () => node('new' + Math.random()), addEventListener: (k, f) => (heard[k] ??= []).push(f), activeElement: {}, body: node('body'), hidden: false };
const Core = await import('../js/core.js'), { makeTown } = await import('../js/town.js'), { SEEDS } = await import('../js/seeds.js');
await Core.ready;
const seed = SEEDS[+nth], old = JSON.parse(readFileSync(new URL(`./saves/stage2-${side}.json`, import.meta.url)));
const begun = how === 'old' ? { ...old, seed: 7 } : Core.newGame(makeTown(seed), seed, 'stormy', side), box = { 'commcap-town-1': JSON.stringify(begun) };
globalThis.localStorage = { getItem: k => box[k] ?? null, setItem: (k, v) => (box[k] = v), removeItem: k => delete box[k] };
const wrong = console.error; console.error = e => faults.set('error: ' + e, e.stack);
await import('../js/ui.js'); await new Promise(r => setTimeout(r, 400));
const S = commcap.S; if (S.seed !== begun.seed) faults.set('the saved game was not loaded', '');
let shown = 0; const kinds = {};
const look = where => { shown++; for (const id of ['panel', 'card', 'when', 'stats', 'lenses']) { const t = els[id].innerHTML.replace(/<[^>]*>/g, ' '), m = t.match(/.{0,70}\b(undefined|NaN|null|Infinity|\[object).{0,40}/); if (m) faults.set(`${where}: ${m[0]}`, ''); } };
const click = (go, v = '') => { try { for (const f of heard.click) f({ target: { closest: () => ({ disabled: false, dataset: { go, v: String(v) } }) } }); look(`${go} ${v} week ${S.week}`); kinds[go] = 1; } catch (e) { faults.set(`${go} ${v} week ${S.week}: ${e.message}`, e.stack.split('\n')[1]); } };
/** Everything that only looks, and the first remedy of each person */
function tour() {
  click('today'); for (const m of [...els.panel.innerHTML.matchAll(/data-go="matter" data-v="([^"]*)"/g)]) click('matter', m[1]); const top = els.panel.innerHTML.match(/data-go="cure" data-v="([^"]*)"/); if (top) click('cure', top[1]); click('today'); click('later', els.panel.innerHTML.match(/data-go="later" data-v="([^"]*)"/)?.[1]); click('hall');
  for (const t of ['people', 'build', 'trade', 'budget', 'rival', 'news', 'trade#market', 'budget#schools']) click('page', t);
  for (const l of ['homes', 'goods', 'power', 'work', 'mood']) click('lens', l); click('lens', 'goods'); for (const m of [...els.panel.innerHTML.matchAll(/data-go="ware" data-v="([^"]*)"/g)]) click('ware', m[1]);
  for (const g of S.groups) click('who', g.id), click('own', g.id);
  const H = S.households.list, some = H.filter((h, i) => i % 40 === S.week % 40 || (h.home == null && i % 9 === 0) || h.owes);
  for (const h of some.slice(0, 25)) { click('fam', h.id); if (h.id % 4 === 0) click('fix', 0); }
  const kind = {}; for (const l of S.lots) if ((l.on || l.rise) && (kind[l.kind] = (kind[l.kind] || 0) + 1) < 4) click('lot', l.id); for (const p of S.projects) if (typeof p.lot === 'number') click('lot', p.lot);
  click('who'); for (const a of ['none', 'quarry', 'old', '']) click('area', a); for (const c of ['idle', 'amara', '']) click('craft', c);
  for (const p of Object.keys(commcap.R.PLANS)) click('plan', p); click('plan', 'industry'); for (const p in commcap.R.PARTNERS) click('partner', p); click('loan', 1);
}
click('resume'); tour();
while (S.week < 420 && (!S.over || commcap.R.goesOn(S))) {
  if (S.over) click('onward');
  if (S.ask) click('answer', S.week % 3);
  if (S.week % 26 === 3) { click('plan', ['bridge', 'flats', 'clinic', 'power', 'school', 'tram'][(S.week / 26 | 0) % 6]); click('fund'); }
  if (S.week === 60) side === 'plan' ? click('found', 'furniture') : click('invite', 'cannery:free');
  Core.step(S); if (S.week % 48 === 0) tour();
}
console.error = wrong; for (const [f, more] of [...faults].slice(0, 12)) console.log('FAULT', f, more || '');
console.log(`${faults.size ? 'FAIL' : 'ok  '} ${side} town ${nth} ${how}: ${shown} screens to week ${S.week}, ${Object.keys(kinds).length} kinds of buttons, ${faults.size} faults`); process.exit(faults.size ? 1 : 0);
