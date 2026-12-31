// What each lens shows on the town: a colour for buildings, a few labels and the ways of goods. It only reads the state.
import * as Core from './core.js';
import * as Rules from './rules.js';
import * as Plan from './planned.js';
import { idling, longOut } from './life.js';
import { watts, millWatts, factoryWatts, gridShare, workShare, coalNeed, output } from './electric.js';
const R = { ...Rules, ...Core },
  num = v => Math.round(v).toLocaleString('en');
export const LENSES = { homes: 'Homes', goods: 'Goods', power: 'Power', work: 'Work', mood: 'Mood' };
export const FREE = '#4fa3c7'; // room for more
/** From red through yellow to green, without steps */
export function shade(v) {
  const x = Math.max(0, Math.min(100, v)) / 50,
    [a, b, t] = x < 1 ? [[208, 70, 46], [240, 186, 62], x] : [[240, 186, 62], [98, 158, 66], x - 1];
  return '#' + a.map((c, i) => Math.round(c + (b[i] - c) * t).toString(16).padStart(2, '0')).join('');
}
/** What the town itself buys. It is listed even when none is here, because then it is needed most. */
const BUYS = ['timber', 'machines', 'bricks', 'coal'];
/** Every good that lies somewhere, on a shelf, in a store or on a cart */
export const goodsHere = S => [...new Set([...BUYS, ...S.stores.list.flatMap(x => Object.keys(x.goods).filter(g => x.goods[g] > 0)), ...S.stores.loads.map(t => t[0])])].sort((a, b) => (b === 'food') - (a === 'food') || (a < b ? -1 : 1));
/** The district a household lives in, or an empty text without a home */
export const where = (S, h) => (h.home != null ? S.lots[h.home].d : h.camp || '');
export function lens(S, k, good) {
  const paint = {}, // building: colour
    labels = [], // { lot or d, head, small, bad }
    ways = [], // { from, to, n }
    H = S.households.list,
    home = new Map(),
    name = l => (l.kind === 'works' ? R.FIRMS[S.firms.find(f => f.lot === l.id)?.k]?.name || 'Empty works' : { mill: 'Cloth mill', kiln: 'Brickworks', farm: 'Farm', shop: 'Shop', harbour: S.local?.sea === false ? 'Carters’ yard' : 'Harbour', station: 'Power station' }[l.kind] || '');
  for (const h of H) if (h.home != null) home.set(h.home, [...(home.get(h.home) || []), h]);
  const share = (list, f) => (list.filter(f).length / list.length) * 100;
  if (k === 'homes') {
    const by = R.lives(S);
    const rents = d => { const all = S.side === 'plan' ? [] : S.lots.filter(l => l.on && l.d === d && ['cottage', 'flats'].includes(l.kind) && l.worth).map(l => S.rent[d] * l.worth); return all.length ? `, rent ${Math.round(Math.min(...all))} to ${Math.round(Math.max(...all))}` : ''; };
    for (const l of S.lots) if (l.on && ['cottage', 'flats'].includes(l.kind)) paint[l.id] = home.has(l.id) ? shade(100 - share(home.get(l.id), h => by.get(h.id)?.k === 'home')) : FREE;
    for (const d in R.DISTRICTS) {
      const free = Math.floor(R.homes(S, d) - H.filter(h => (h.home != null ? S.lots[h.home].d : h.camp) === d).reduce((n, h) => n + (h.with ? 0 : h.care ? 0.5 : 1), 0));
      labels.push({ d, head: R.DISTRICTS[d], small: `${free >= 1 ? `${num(free)} homes free` : 'every home taken'}${rents(d)}`, bad: free < 1 });
    }
  }
  if (k === 'goods') {
    for (const x of S.stores.list) {
      const n = x.goods[good] || 0,
        q = x.shelves?.[good],
        l = S.lots[x.lot];
      if (q?.want > 0) paint[l.id] = shade(100 - q.lack * 200);
      else if (n > 0) paint[l.id] = FREE;
      if (q?.want > 0 ? q.lack > 0.03 : n > 0) labels.push({ lot: l.id, head: name(l), small: q?.want > 0 ? (q.lack > 0.03 ? `${Math.round(q.lack * 100)}% missing` : 'nobody goes without') : `${num(n)} in store`, bad: q?.lack > 0.1, n: q?.want > 0 ? q.lack * 1e4 + 500 : n });
    }
    labels.sort((a, b) => b.n - a.n).splice(5);
    for (const [g, from, to, n] of S.stores.loads) if (g === good) ways.push({ from, to, n });
    ways.sort((a, b) => b.n - a.n).splice(12);
  }
  if (k === 'power') {
    const asks = R.wanting(S).appliances,
      got = gridShare(S, asks) * 100,
      busy = workShare(S) * 100,
      at = (l, w) => {
        paint[l.id] = shade(busy);
        labels.push({ lot: l.id, head: name(l), small: `asks for ${num(w)}, gets ${num((w * busy) / 100)}`, bad: busy < 50 });
      };
    if (asks > H.length / 2) for (const l of S.lots) if (l.on && home.has(l.id)) paint[l.id] = shade(got);
    const plant = S.lots.find(l => l.kind === 'station' && l.on);
    if (plant) {
      const need = coalNeed(S),
        weeks = need > 0 ? S.goods.coal / need : 99;
      paint[plant.id] = shade(weeks * 25);
      labels.push({ lot: plant.id, head: name(plant), small: `gives up to ${num(output(S))}, ${weeks < 52 ? `coal for ${Math.floor(weeks)} weeks` : 'coal for a year'}`, bad: weeks < 4 });
      for (const [g, from, to, n] of S.stores.loads) if (g === 'coal') ways.push({ from, to, n });
    }
    const mill = S.lots.find(l => l.kind === 'mill' && l.on);
    if (mill && millWatts(S) >= 1) at(mill, millWatts(S));
    for (const f of S.firms) if (watts(S, f)) at(S.lots.find(l => l.id === f.lot), watts(S, f));
  }
  if (k === 'work') {
    // Out of work: the longer, the redder, up to a year. On the communist side: the part of the week in which there is nothing to do.
    const worry = h => (h.job === 'idle' ? 0.4 + 0.6 * Math.min(1, (h.weeks || 0) / 48) : h.work && h.group !== 'tomas' ? idling(S, h.work) : 0);
    for (const [id, list] of home) paint[id] = shade(100 - (list.reduce((t, h) => t + worry(h), 0) / list.length) * 150);
    for (const d in R.DISTRICTS) {
      const out = H.filter(h => h.job === 'idle' && where(S, h) === d),
        long = out.filter(longOut).length;
      if (long > 2) labels.push({ d, head: `${num(out.length)} without work`, small: `${num(long)} for over half a year`, bad: true });
    }
    const hands = S.side === 'plan' ? Plan.hands({ groups: S.groups, shift: { ...S.shift } }) : null,
      at = (l, n, room, k) => {
        const lost = idling(S, k);
        paint[l.id] = shade((n / Math.max(1, room)) * 100 * (1 - lost));
        labels.push({ lot: l.id, head: name(l), small: lost >= 0.1 ? `${num(n)} here, idle ${Math.round(lost * 100)}% of the time` : `${num(n)} at work${room - n >= 1 ? `, ${num(room - n)} ${Math.round(room - n) === 1 ? 'place' : 'places'} empty` : ''}`, bad: n < room * 0.6 || lost > 0.25 });
      };
    for (const kind of ['mill', 'kiln']) {
      const l = S.lots.find(l => l.kind === kind && l.on);
      if (l) hands ? at(l, hands[kind], Plan.room(S, kind), kind) : at(l, S[kind].jobs, kind === 'mill' ? S.mill.cap : Math.max(86, S.kiln.jobs), kind);
    }
    for (const f of S.firms) {
      const l = S.lots.find(l => l.id === f.lot);
      if (l?.on) at(l, hands ? hands[f.k] : f.hands, R.FIRMS[f.k].jobs * f.size, f.k);
    }
  }
  if (k === 'work') labels.sort((a, b) => !!b.bad - !!a.bad); // only six fit on the town
  if (k === 'mood') for (const [id, list] of home) paint[id] = shade(((list.reduce((t, h) => t + h.trust, 0) / list.length) - 25) * 2);
  return { paint, labels, ways };
}
