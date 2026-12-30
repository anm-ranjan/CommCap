// Clicks through every screen in a simulated page while a game runs on the C++ rules, and looks for errors and gaps in the text. No picture is drawn.
// Usage: node tools/screens.mjs market 0 (or plan, and a town from 0 to 29). Add old as the last value for a game saved in stage 2, or two for a country with two towns.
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
const second = SEEDS[(+nth + 7) % SEEDS.length];
const begun = how === 'old' ? { ...old, seed: 7 } : how === 'two' ? Core.save(Core.newCountry([makeTown(seed), makeTown(second)], [seed, second], 'stormy', side)[0]) : Core.newGame(makeTown(seed), seed, 'stormy', side), box = { 'commcap-town-1': JSON.stringify(begun) };
globalThis.localStorage = { getItem: k => box[k] ?? null, setItem: (k, v) => (box[k] = v), removeItem: k => delete box[k] };
const wrong = console.error; console.error = e => faults.set('error: ' + e, e.stack);
await import('../js/ui.js'); await new Promise(r => setTimeout(r, 400));
let S = commcap.S; if (S.seed !== begun.seed) faults.set('the saved game was not loaded', '');
let shown = 0; const kinds = {};
/** Up the river nobody may read about looms, docks or a harbour. The words that are left out here are right: partners have harbours, and goods land in the port. */
const COAST = /\b(the harbour|Harbour|quay|pier|docks?|dockers?|looms?|weav\w*|cranes?)\b/;
const look = where => { shown++; if (how === 'two' && commcap.S.local?.sea === false && els.title.textContent !== 'The country' && !/^page country/.test(where) && S.week) for (const id of ['panel', 'card']) for (const t of els[id].innerHTML.split(/<[^>]*>/)) if (COAST.test(t) && !t.startsWith('A second town lies up the river')) faults.set(`words of the coast, ${where}: ${t.trim().slice(0, 120)}`, ''); for (const id of ['towns', 'panel', 'card', 'when', 'stats', 'lenses']) { const t = els[id].innerHTML.replace(/<[^>]*>/g, ' '), m = t.match(/.{0,70}\b(undefined|NaN|null|Infinity|\[object).{0,40}/); if (m) faults.set(`${where}: ${m[0]}`, ''); } };
const click = (go, v = '') => { try { for (const f of heard.click) f({ target: { closest: () => ({ disabled: false, dataset: { go, v: String(v) } }) } }); look(`${go} ${v} week ${S.week}`); kinds[go] = 1; } catch (e) { faults.set(`${go} ${v} week ${S.week}: ${e.message}`, e.stack.split('\n')[1]); } };
/** Everything that only looks, and the first remedy of each person */
function tour() {
  if (how === 'two') { // the mayors: hired, asked, overruled and dismissed
    const at = commcap.R.country().towns.indexOf(S); click('mayorof', at); const o = () => commcap.R.country().mayors.town[at];
    if (!o().mayor && !S.foe.power && o().pool[0]) click('hire', o().pool[0].id);
    if (o().mayor) { click('mayorof', at); click('wish', ['', 'home', 'cost'][S.week % 3]); if (o().mayor?.plans[0] && S.week % 2) click('veto', o().mayor.plans[0].id); click('plea'); click('pleaof', at); click('mayorof', at); click('carryon', at); if (S.week % 5 === 0) click('takeover', at); }
    S = commcap.S;
  }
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
  if (how === 'two') {
    if (S.week === 20) click('road');
    if (S.week % 13 === 5) { click('page', 'country'); click('town', Core.country().towns.indexOf(S)); click('town', 1 - Core.country().towns.indexOf(S)); S = commcap.S; }
    if (S.week % 48 === 0) { const C = JSON.parse(box['commcap-town-1'] || 'null'); if (C && !C.country) faults.set('the saved game holds one town only', ''); }
  }
  Core.step(S); if (S.week % 48 === 0) tour();
}
console.error = wrong; for (const [f, more] of [...faults].slice(0, 12)) console.log('FAULT', f, more || '');
console.log(`${faults.size ? 'FAIL' : 'ok  '} ${side} town ${nth} ${how}: ${shown} screens to week ${S.week}, ${Object.keys(kinds).length} kinds of buttons, ${faults.size} faults`); process.exit(faults.size ? 1 : 0);
