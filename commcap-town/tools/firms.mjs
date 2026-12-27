// Do firms hope and despair for good reasons? One town, one firm, four histories: a slump or a boom, with and without a trade deal.
// Usage: node tools/firms.mjs
import { makeTown } from '../js/town.js'; import * as R from '../js/rules.js'; import * as F from '../js/firms.js';
const town = makeTown(7);
export function history(world, deal, weeks = 288, k = 'furniture') {
  const S = R.newGame(town, 5, 'calm'); S.foe.rest = 1e9; S.lots.find(l => l.kind === 'vocational').on = 1; const g = R.makes(k), lot = R.plot(S, k); S.lots.find(l => l.id === lot).on = 1;
  S.firms.push(F.newFirm(S, { k, lot, size: 2, want: 0, hands: 0, free: 0, low: 0, leaves: 0, grow: 0, rest: 0, stake: false, born: 0 })); S.lots.find(l => l.id === lot).up = 1; R.pay(S, 'abroad', k, 9000); const o = [];
  while (S.week < weeks) { const f = S.firms[0]; S.goods.timber < 200 && R.make(S, 'timber', 100); S.roads = 80; S.px[g].bust = world < 0 ? 1e9 : 0; S.px[g].boom = world > 0 ? 1e9 : 0; if (f) f.born = S.week; if (S.ask) R.act(S, { t: 'answer', id: S.ask.id, v: R.ASKS[S.ask.id].opts.length - 1 }); for (const x of S.groups) x.trust = Math.max(x.trust, 45);
    if (deal) for (const who of ['haelin', 'norrhaven']) if (!S.deals.some(d => d.who === who)) S.deals.push({ who, good: 'timber', size: 0, offer: g, price: 0, give: g, amount: 20, cap: null, left: 24, ship: null });
    R.step(S); if (R.audit(S).length) throw new Error(R.audit(S)); if (S.week % 24 === 0) o.push(f && !f.gone ? `${Math.round(f.mood)}/${f.size}/${f.hands}` : '-'); }
  return { S, o, f: S.firms[0] };
}
if (process.argv[1].endsWith('firms.mjs')) for (const [w, n] of [[-1, 'slump'], [0, 'normal'], [1, 'boom']]) for (const d of [0, 1]) { const h = history(w, d); console.log(n.padEnd(7), d ? 'deal   ' : 'no deal', 'confidence/halls/people:', h.o.join(' ')); if (h.f) console.log('   ', F.weighs(h.S, h.f).slice(0, 4).map(x => x.join(' ')).join(' | ')); }
