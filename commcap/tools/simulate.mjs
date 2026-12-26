// Plays many full games without graphics. Usage: node tools/simulate.mjs [games per pairing] [part/of]
import fs from 'fs';
import { createGame, act, sendAid, endTurn, landsOf, wellbeing, RULES } from '../js/rules.js';
import { STYLES, chooseMove, chooseAid, chooseCourse } from '../js/ai.js';
const dir = new URL('../data/', import.meta.url);
const data = JSON.parse(fs.readFileSync(new URL('territories.json', dir))), { borders } = JSON.parse(fs.readFileSync(new URL('cells.json', dir)));
export function play(cap, com, seed, first) {
  const g = createGame(data, borders, { human: first, seed }), st = { cap, com }, c = { moves: 0, force: 0, called: 0, won: 0, revolt: 0 };
  let guard = 0;
  while (!g.over) {
    if (++guard > 200) throw new Error('game never ends');
    chooseCourse(g);
    for (let m; (m = chooseMove(g, STYLES[st[g.side]]));) {
      const ev = act(g, m); if (g.pending) ev.push(...sendAid(g, chooseAid(g)));
      c.moves++; c[m.type] = (c[m.type] || 0) + 1;
      for (const e of ev) { if (e.e === 'attack' && e.ally) c.called++; if (e.e === 'battle' && e.won) c.won++; }
    }
    c.revolt += endTurn(g).filter(e => e.e === 'revolt').length;
    for (const s of ['cap', 'com']) { const b = g.blocs[s]; if (!(b.funds >= 0 && b.army >= 0)) throw new Error('bad state ' + JSON.stringify(b)); }
    for (const t of g.lands) if (t.lives.some(x => !(x >= 0 && x <= 100)) || !(t.unrest >= 0 && t.unrest <= 100)) throw new Error('bad land ' + JSON.stringify(t));
  }
  return { g, c };
}
const N = +process.argv[2] || 300, pct = x => (100 * x).toFixed(0).padStart(3) + '%';
const row = (a, b) => {
  let cap = 0, first = 0, turns = 0; const why = {}, c = {};
  for (let i = 0; i < N; i++) {
    const f = i % 2 ? 'cap' : 'com', r = play(a, b, i * 7919 + 13, f);
    if (r.g.over.winner === 'cap') cap++; if (r.g.over.winner === f) first++;
    turns += r.g.turn; why[r.g.over.why] = (why[r.g.over.why] || 0) + 1;
    for (const k in r.c) c[k] = (c[k] || 0) + r.c[k] / N;
  }
  console.log(`${a} cap v ${b} com: cap wins ${pct(cap / N)}, first mover ${pct(first / N)}, ${(turns / N).toFixed(1)} turns`, JSON.stringify(why), Object.entries(c).map(([k, v]) => k + ' ' + v.toFixed(1)).join(', '));
};
const all = [['balanced', 'balanced'], ...['peaceful', 'warlike', 'careless', 'random'].flatMap(x => [[x, 'balanced'], ['balanced', x]])];
const [part, of] = (process.argv[3] || '0/1').split('/').map(Number); // e.g. 1/3 runs the second third
if (process.argv[1].endsWith('simulate.mjs')) all.filter((_, i) => i % of === part).forEach(p => row(...p));
