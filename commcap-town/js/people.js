// Families: children by age, births, growing up, old age, and the named characters who grow old with them.
// Adults are counted as households, children and grown children as single people.
import * as R from './rules.js';
import { next } from './rng.js';
import { schoolYear } from './learning.js';

const { floor, round } = Math,
  sum = (a, f) => a.reduce((t, x) => t + f(x), 0),
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const all = S => sum(S.groups, g => g.n),
  works = g => !['pension', 'owner'].includes(R.person(g.id).work);

export const GROWN = 18,
  SCHOOL = [6, 14], // ages from and up to, for the primary school
  BIRTHS = 0.03, // a year for each household in ordinary times
  RETIRE = 125, // one working household in so many retires each year
  STOP = 65; // the age at which a character stops working
// Children for each household at the start. Everyone else has the usual number.
const USUAL = 0.65,
  LARGE = { palesa: 0.3, nandi: 0.5, tomas: 0, amara: 0.8, baraka: 0.9, yara: 0.6 };

// Everyone who can speak for a group. age and child: years at the start of the game, below zero if not born yet.
// kin is the person named in quotes. Once a child is grown, the quotes speak of the youngest one instead.
const C = (name, age, kin, child, heir, tie, stop = STOP) => ({ name, age, kin, child, heir, tie, stop });
export const CAST = {
  themba: C('Themba Nkosane', 44, 'my daughter Lindi', 8, 'lindi'),
  palesa: C('Palesa Dune', 24, 'my flatmate Oona'),
  baraka: C('Baraka Mosi', 52, 'my two boys', 11, 'kito'),
  ines: C('Ines Falcato', 38, 'my wife Bea', null, 'marta'),
  tomas: C('Tomas Reyk', 70, 'my sister'),
  nandi: C('Nandi Marule', 36, 'my mother', null, 'thandi'),
  rosa: C('Rosa Quill', 44, 'my son Emil', 10, 'emil'),
  karel: C('Karel Voss', 48, 'my daughters', 12, 'mila'),
  amara: C('Amara Tobin', 30, 'my little girl Suri', 6),
  davi: C('Davi Santor', 29, 'my husband Rui'),
  jonah: C('Jonah Reef', 50, 'my brother', null, 'milo'),
  yara: C('Yara Belmonte', 55, 'my family', null, 'clara', null, 70),
  lindi: C('Lindi Nkosane', 8, 'my daughter Zola', -17, null, 'daughter'),
  kito: C('Kito Mosi', 11, 'my little girl Ada', -9, null, 'son'),
  marta: C('Marta Falcato', 6, 'my son Teo', -22, null, 'daughter'),
  thandi: C('Thandi Marule', 3, 'my mother', null, null, 'daughter'),
  emil: C('Emil Quill', 10, 'my son Jon', -18, null, 'son'),
  mila: C('Mila Voss', 12, 'my little boy Ott', -13, null, 'daughter'),
  milo: C('Milo Reef', 13, 'my uncle', null, null, 'nephew'),
  clara: C('Clara Belmonte', 24, 'my family', null, null, 'daughter'),
  hanne: C('Hanne Reyk', 66, 'my neighbour', null, null, 'sister'),
};

export function setupPeople(S) {
  if (S.folk.born != null) return;
  Object.assign(S.folk, { born: 0, came: 0, went: 0, grown: 0, formed: 0, gone: 0, aged: 0 });
  for (const g of S.groups) {
    const k = round(g.n * (LARGE[g.id] ?? USUAL));
    g.kids = Array.from({ length: GROWN }, (_, a) => floor(((a + 1) * k) / GROWN) - floor((a * k) / GROWN));
  }
  S.folk.kids = children(S);
  S.young = 0;
  S.due = { wed: 0, go: 0, old: 0, retire: 0, born: Object.fromEntries(S.groups.map(g => [g.id, 0])) };
  S.cast = { now: Object.fromEntries(S.groups.map(g => [g.id, g.id])), retired: [] };
  S.folkWas = { ...S.folk };
  S.vital = null;
}

// ---------- Who speaks for a group today ----------
export const years = S => floor(S.week / R.YEAR);
/** The character now in this place: name, age, and the person they talk about */
export function who(S, id) {
  const k = S.cast.now[id],
    c = CAST[k],
    age = c.age + years(S);
  return { k, name: c.name, age, kin: c.child != null && c.child + years(S) >= 17 ? 'my youngest' : c.kin };
}
/** Texts are written with the first names. This puts in whoever holds the place today. */
export function named(S, text) {
  for (const id in S.cast?.now || {})
    if (S.cast.now[id] !== id) text = text.replaceAll(CAST[id].name, CAST[S.cast.now[id]].name);
  return text;
}

// ---------- Children ----------
export const kidsOf = (g, from = 0, to = GROWN) => sum(g.kids.slice(from, to), x => x),
  children = S => sum(S.groups, g => kidsOf(g));
/** Children of primary school age, in the whole town or on one bank of the river */
export const pupils = (S, fits = () => true) => sum(S.groups, g => (fits(g) ? kidsOf(g, ...SCHOOL) : 0));
/** How much a group eats, counted in ordinary households. More children than usual means dearer meals. */
export const eats = g => g.n + 0.25 * (kidsOf(g) - g.n * (LARGE[g.id] ?? USUAL));

/** How ready a group is to have children. 1 is usual. The reason shown is the part that holds it back most. */
export function wish(S, g, needs = R.needs) {
  const v = Object.fromEntries(needs(S, g).list.map(x => [x.k, x.v])),
    parts = [
      ['home', v.home * 0.4],
      ['cost', v.cost * 0.3],
      ['trust', g.trust * 0.45],
    ],
    lost = { home: 40 - parts[0][1], cost: 30 - parts[1][1], trust: 45 - parts[2][1] };
  return {
    v: clamp(0.3 + sum(parts, p => p[1]) / 100, 0.3, 1.5),
    why: Object.keys(lost).sort((a, b) => lost[b] - lost[a])[0],
  };
}
/** The same for the whole town, weighed by households */
export function wishes(S, needs = R.needs) {
  const by = {},
    list = S.groups.filter(g => g.id !== 'tomas');
  let v = 0;
  for (const g of list) {
    const w = wish(S, g, needs);
    v += w.v * g.n;
    by[w.why] = (by[w.why] || 0) + g.n;
  }
  return { v: v / sum(list, g => g.n), why: Object.keys(by).sort((a, b) => by[b] - by[a])[0] };
}

// ---------- Moving in and out. Every household that comes or goes passes through here. ----------
export function arrive(S, g, k = 1, family = true) {
  g.n += k;
  S.folk.arrived += k;
  if (family)
    for (let i = 0; i < k; i++)
      if (next(S) < USUAL) {
        g.kids[floor(next(S) * 14)]++;
        S.folk.came++;
      }
}
export function leave(S, g, k = 1) {
  for (let i = 0; i < k; i++) {
    let take = kidsOf(g) / g.n;
    take = floor(take) + (next(S) < take - floor(take) ? 1 : 0);
    for (; take > 0; take--) {
      g.kids[g.kids.indexOf(Math.max(...g.kids))]--;
      S.folk.went++;
    }
    g.n--;
    if (g.out + g.moved > g.n) g.moved > 0 ? g.moved-- : g.out--; // everybody had changed trades, so the family that left did, too
    S.folk.left++;
  }
}
/** The trade with the best prospects: few people for its size, and hardly anyone without work */
export const opening = (S, limit) =>
  S.groups
    .filter(g => works(g) && g.n < limit(R.person(g.id).n) && g.out < g.n * 0.1)
    .sort((a, b) => a.n / R.person(a.id).n - b.n / R.person(b.id).n || (a.id < b.id ? -1 : 1))[0];
/** 1 when there are homes for everyone, 0 when thirty households or more are without one */
export const room = S => clamp(1 + (R.homes(S) - all(S)) / 30, 0, 1);

/** Every eight weeks: births, young couples, retirement and death from old age */
export function families(S) {
  const D = S.due,
    F = S.folk,
    old = S.groups.find(g => g.id === 'tomas'),
    part = 8 / R.YEAR;
  for (const g of S.groups) {
    if (g === old) continue;
    D.born[g.id] += g.n * BIRTHS * part * wish(S, g).v;
    while (D.born[g.id] >= 1) {
      D.born[g.id]--;
      g.kids[0]++;
      F.born++;
    }
  }
  // Grown children found a household of their own once there is a home and a job. If they wait too long, they leave town.
  const free = room(S),
    fits = () => opening(S, n => n * 1.4);
  D.wed += S.young * 0.13 * free;
  while (D.wed >= 1) {
    const g = S.young > 1 && fits();
    if (!g) {
      D.wed = 0;
      break;
    }
    D.wed--;
    S.young -= 2;
    g.n++;
    F.formed++;
  }
  D.go += S.young * 0.06 * (fits() ? 1 - free : 1);
  while (D.go >= 1) {
    D.go--;
    if (!S.young) break;
    S.young--;
    F.gone++;
    R.tell(S, 'youngleave', 'Grown children are leaving town. They found no home or no work here.', 'bad', null, 72);
  }
  const hands = S.groups.filter(g => works(g) && g.n > 14 && g.n - g.moved > 1);
  D.retire += (sum(hands, g => g.n) / RETIRE) * part;
  while (D.retire >= 1) {
    D.retire--;
    const g = hands.sort((a, b) => b.n / R.person(b.id).n - a.n / R.person(a.id).n || (a.id < b.id ? -1 : 1))[0];
    if (!g) break;
    g.n--;
    if (g.out) g.out--;
    old.n++;
  }
  // Good health care means longer lives, and more pensions
  D.old += (old.n / (12 + 0.08 * R.needs(S, old).list.find(x => x.k === 'health').v)) * part;
  while (D.old >= 1) {
    D.old--;
    if (old.n < 10) break;
    old.n--;
    F.aged++;
  }
}

/** Once a year everybody gets older. The oldest children grow up, and characters retire, hand over or die. */
export function birthdays(S) {
  let grown = 0;
  for (const g of S.groups) {
    const up = g.kids.pop();
    g.kids.unshift(0);
    S.young += up;
    S.folk.grown += up;
    grown += up;
  }
  schoolYear(S, grown);
  const c = S.cast,
    y = years(S);
  for (const g of S.groups) {
    const k = c.now[g.id],
      a = CAST[k],
      age = a.age + y;
    if (g.id === 'tomas') {
      const after = c.retired[0] || (k === 'tomas' ? 'hanne' : null);
      if (!after || age < 78 || next(S) >= (age - 76) * 0.05) continue;
      if (after === c.retired[0]) c.retired.shift();
      c.now.tomas = after;
      R.say(S, `${a.name} has died at ${age}. ${CAST[after].name} speaks for the pensioners now.`, 'note', 'tomas');
    } else if (a.heir && age >= a.stop && CAST[a.heir].age + y >= 20) {
      const h = CAST[a.heir];
      c.now[g.id] = a.heir;
      if (g.id !== 'yara') c.retired.push(k);
      R.say(
        S,
        `${a.name} stops working at ${age}. ${h.name}, ${h.age + y}, takes over: a ${h.tie} in the same trade.`,
        'note',
        g.id,
      );
    }
  }
  S.vital = Object.fromEntries(Object.keys(S.folk).map(k => [k, S.folk[k] - (S.folkWas[k] || 0)]));
  S.folkWas = { ...S.folk };
}

/** People do not appear or vanish either */
export function countPeople(S) {
  const f = S.folk,
    e = [];
  if (all(S) !== f.start + f.arrived + f.formed - f.left - f.dead - f.aged) e.push('people off');
  if (children(S) !== f.kids + f.born + f.came - f.went - f.grown) e.push('children off');
  if (S.young !== f.grown - 2 * f.formed - f.gone) e.push('grown children off');
  if (S.young < 0 || S.groups.some(g => g.kids.length !== GROWN || g.kids.some(x => x < 0 || !Number.isInteger(x))))
    e.push('children below zero');
  return e;
}
