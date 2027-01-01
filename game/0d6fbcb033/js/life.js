// Who walks where, worked out from the real numbers. This file reads the state and never changes it.
// It knows no graphics, so Node can test it: tools/life.mjs. view.js draws what it says.
import { ROAD, SIZE, heightAt, tramWay } from './town.js';
import { linked, person, siteOf } from './rules.js';
import { hands } from './planned.js';
import { SCHOOL, kidsOf } from './people.js';
import { places } from './learning.js';

export const UNIT = 4, // households one figure stands for, more in a very large town
  MOST = 210, // figures for grown people
  KIDS = 10, // pupils one small figure stands for
  MOSTKIDS = 50,
  MOSTCARTS = 20,
  DAY = 80, // seconds of picture time from one morning to the next
  LONG = 24, // weeks without work after which somebody sits down at the quay. The card in Today counts from here, too.
  PAIRS = 4; // pairs of patrols that full patrols pay for
const WALK = 1.5,
  DRIVE = 2.1,
  TRAM = 4,
  FERRY = 40, // how long a crossing feels, in road points
  SEATS = 8, // people on one ferry, beside one cart
  FAR = 50, // road points from which people take the tram
  FACTORIES = ['mill', 'kiln', 'port', 'cannery', 'furniture', 'engines', 'appliances'],
  // start and length of the day outside, as parts of a day. Factories work in two shifts instead.
  HOURS = { farm: [0, 0.6], build: [0.02, 0.58], shop: [0.1, 0.6], service: [0.12, 0.6], clinic: [0.06, 0.6], school: [0.04, 0.5],
    pupil: [0.05, 0.42], street: [0.1, 0.6], pension: [0.3, 0.45], owner: [0.15, 0.4], out: [0.12, 0.75], long: [0.1, 0.86] },
  PLAY = [0.5, 0.24]; // when children are at the youth centre, after school
const sum = (a, f) => a.reduce((t, x) => t + f(x), 0),
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  part = v => v - Math.floor(v),
  mix = i => part(i * 0.61803); // an even spread, always the same for the same number

/** What a household does today. The core has decided it. */
export const keyOf = (S, h) => {
  const k = h.group === 'tomas' ? 'pension' : h.job === 'idle' || !h.work ? 'out' : h.work;
  return S.strike?.at === k ? 'strike' : k;
};
/** Without work for more than half a year */
export const longOut = h => h.job === 'idle' && (h.weeks || 0) > LONG;
/** The part of its time, 0 to 1, in which a state firm has nothing to do for its people */
export const idling = (S, k) => (S.side === 'plan' && S.still?.[k]?.[0]) || 0;
/** Pairs of patrols in the streets. An empty treasury pays for fewer. */
export const pairs = S => {
  const x = ((S.policy.patrol || 0) / 100) * Math.min(1, S.part ?? 1);
  return x > 0 ? Math.max(1, Math.round(x * PAIRS)) : 0;
};
/** The building where a youth centre rents its rooms: the standing home nearest to the middle of its district. Null without a centre. */
export function rooms(S, town, d) {
  if (!(S.centre?.[d] > 0)) return null;
  const [x, z] = town.heart[d], far = l => Math.hypot(town.lots[l.id].x - x, town.lots[l.id].z - z);
  return S.lots.filter(l => l.on && l.d === d && ['cottage', 'flats'].includes(l.kind)).reduce((a, l) => (!a || far(l) < far(a) ? l : a), null)?.id ?? null;
}
/** How neglected the street around a shop looks, in whole steps from 0 to 4: one lamp goes dark after the other. Traces of theft do not show. */
export const neglect = theft => Math.max(0, Math.min(4, Math.round(((theft || 0) - 0.05) * 8)));
/** Closed shutters of a shop, 0 to 2 of its four. Counted as in core/src/street.cpp, so the news and the picture agree. */
export const shutters = shut => Math.floor((shut || 0) / 0.25 + 0.5);
/** Where the households of each group are today: { themba: { kiln: 36, out: 14 } }. The numbers add up to the group. */
export function crews(S) {
  const out = {},
    put = (g, k, n) => n > 0 && ((out[g.id] ??= {})[k] = (out[g.id][k] || 0) + n),
    own = g => ({ nandi: 'clinic', rosa: 'school' })[g.id] || person(g.id).work;
  if (S.households) {
    for (const h of S.households.list) put({ id: h.group }, keyOf(S, h), 1);
    return out;
  }
  if (S.side === 'plan') {
    // hands() may tidy up the shifts, so it gets a copy
    const left = hands({ groups: S.groups, shift: { ...S.shift } }),
      free = [];
    for (const g of S.groups) {
      const k = own(g);
      if (left[k] == null) {
        put(g, k, g.n);
        continue;
      }
      const stay = Math.min(g.n, left[k]);
      left[k] -= stay;
      put(g, k, stay);
      if (g.n > stay) free.push([g, g.n - stay]);
    }
    for (const [g, n] of free) {
      let rest = n;
      for (const k in left) {
        const x = Math.min(rest, left[k]);
        left[k] -= x;
        rest -= x;
        put(g, k, x);
      }
      put(g, own(g), rest);
    }
    return out;
  }
  const open = S.firms.map(f => ({ k: f.k, n: f.hands || 0 }));
  for (const g of S.groups) {
    const k = own(g),
      job = x => (S.strike?.at === x ? 'strike' : x);
    let firm = Math.min(g.firm || 0, g.moved);
    const serv = clamp(g.serv || 0, 0, g.moved - firm);
    put(g, job(k), g.n - g.out - g.moved);
    put(g, 'out', g.out);
    put(g, 'service', serv);
    let rest = g.moved - firm - serv;
    for (const f of open) {
      const x = Math.min(firm, f.n);
      f.n -= x;
      firm -= x;
      put(g, job(f.k), x);
    }
    put(g, 'port', rest + firm); // helpers at the harbour and the building yard
  }
  return out;
}

/** Whole figures for parts of a group, with the same total. The largest remainders are rounded up. */
export function shares(parts, total) {
  const all = sum(Object.values(parts), x => x) || 1,
    list = Object.entries(parts).map(([k, n]) => ({ k, n: Math.floor((n / all) * total), r: part((n / all) * total) }));
  let left = total - sum(list, x => x.n);
  for (const x of list.slice().sort((a, b) => b.r - a.r)) if (left-- > 0) x.n++;
  return Object.fromEntries(list.map(x => [x.k, x.n]));
}

const CARGO = { food: 100, tea: 100, coal: 30, cloth: 200, timber: 6, bricks: 9, machines: 2, fish: 13, furniture: 6, engines: 3, appliances: 10 }; // what one cart holds, as in core/src/goods.cpp
/** Carts on the road, as in core/src/stores.cpp */
const wagons = S => (S.side === 'plan' ? Math.max(3, hands({ groups: S.groups, shift: { ...S.shift } }).port / 3) : S.stores.carts) * (S.strike?.at === 'port' ? 0.5 : 1);
/** What the firms send out in a week, and where it goes: [name, good, from, to, carts]. from and to: a building, or its kind */
export function flows(S) {
  if (S.stores) {
    // The trips the core has made this week, shared among as many carts as there are
    const parts = {}, trips = S.stores.loads.map(([g, a, b, n]) => [`${g} ${a} ${b}`, g, a, b, n / CARGO[g]]);
    for (const t of trips) parts[t[0]] = t[4];
    const full = sum(trips, t => Math.ceil(t[4])), n = shares(parts, Math.min(MOSTCARTS, full, Math.max(1, Math.round(wagons(S)))));
    return trips.map(t => [...t.slice(0, 4), n[t[0]]]).filter(t => t[4] > 0);
  }
  const plan = S.side === 'plan',
    made = (k, market) => (plan ? S.last?.[k]?.made || 0 : S.strike?.at === k ? 0 : market),
    busy = S.projects.filter(p => !p.wait).length,
    n = (x, load, most) => (x > 0 ? clamp(Math.round(x / load), 1, most) : 0),
    farmers = S.groups.find(g => g.id === 'baraka'),
    abroad = S.sell?.cloth || S.deals.some(d => d.give === 'cloth'),
    list = [
      ['bricks', 'bricks', 'kiln', busy ? 'site' : 'harbour', n(made('kiln', S.kiln.jobs * 0.5), 9, 5)],
      ['grain', 'food', 'farm', 'shop', n(made('farm', (farmers.n - farmers.out - farmers.moved) * 9 * (S.drought ? 0.45 : 1)), 100, 4)],
      ['cloth', 'cloth', 'mill', 'shop', n(made('mill', S.mill.jobs * 5), 200, 2)],
      ['cloth abroad', 'cloth', 'mill', 'harbour', abroad ? n(made('mill', S.mill.jobs * 5), 200, 2) : 0],
      ['timber', 'timber', 'harbour', 'site', Math.min(busy, 3)],
    ];
  const good = { cannery: ['fish', 1], furniture: ['furniture', 0.5], engines: ['engines', 0.25], appliances: ['appliances', 0.8] };
  for (const f of S.firms) {
    const [g, rate] = good[f.k];
    list.push([f.k, g, f.k, 'harbour', n(made(f.k, (f.hands || 0) * rate), 13 * rate, 3)]);
  }
  let room = MOSTCARTS;
  return list.map(x => [...x.slice(0, 4), (room -= x[4]) < 0 ? Math.max(0, x[4] + room) : x[4]]);
}

/** Corner points, neighbours and one distance field for each place people walk to */
export function network(town) {
  const X = [], Z = [], Y = [], road = [], near = [], ids = [], { link, roads } = town;
  const join = (a, b) => (near[a].push(b), near[b].push(a));
  for (const r of roads) {
    const id = [];
    r.pts.forEach(([x, z], i) => {
      let k = -1;
      if (!i && r.parent != null) {
        // a street starts exactly on a point of the road it leaves
        let best = 0.05;
        roads[r.parent].pts.forEach((p, j) => {
          const d = Math.abs(p[0] - x) + Math.abs(p[1] - z);
          if (d < best) [best, k] = [d, ids[r.parent][j]];
        });
      }
      if (k < 0) {
        k = X.push(x) - 1;
        Z.push(z);
        Y.push(r.y[i]);
        road.push(r.id);
        near.push([]);
      }
      id.push(k);
      if (i) join(id[i - 1], k);
    });
    ids.push(id);
  }
  const A = ids[1][link.from], B = ids[1][link.to], deck = new Set(ids[1].slice(link.from + 1, link.to));
  // steps that only a finished bridge allows
  const barred = (a, b) => deck.has(a) || deck.has(b);
  const cache = new Map();
  /** How far every point is from this one. Closed: over the ferry, which counts as a long way. */
  function field(to, open) {
    const key = to * 2 + (open ? 1 : 0);
    if (cache.has(key)) return cache.get(key);
    const d = new Array(X.length).fill(Infinity), buckets = [[to]];
    d[to] = 0;
    for (let k = 0; k < buckets.length; k++)
      for (const a of buckets[k] || []) {
        if (d[a] !== k) continue;
        const go = (b, w) => {
          if (d[b] <= k + w) return;
          d[b] = k + w;
          (buckets[k + w] ??= []).push(b);
        };
        for (const b of near[a]) if (open || !barred(a, b)) go(b, 1);
        if (!open && a === A) go(B, FERRY);
        if (!open && a === B) go(A, FERRY);
      }
    cache.set(key, d);
    return d;
  }
  return { X, Z, Y, road, near, ids, A, B, deck, barred, field };
}

export function makeLife(town) {
  const net = network(town), { X, Z, Y, ids, A, B, deck } = net, { link, pier } = town, m2 = town.roads[1], quay = town.roads[2];
  const people = [], guards = [], carts = [], lines = [[], []], cartLines = [[], []];
  const boats = [0, 1].map(o => ({ o, t: o, dir: o ? -1 : 1, rest: 2, on: false, riders: [], cart: null, x: 0, z: 0, ry: 0 }));
  const rails = Object.fromEntries(Object.keys(town.land || {}).map(d => [d, new Set(tramWay(town, d).flatMap(([r, a, b]) => ids[r].slice(a, b + 1)))])); // the points beside each line to new land
  let running = []; // the lines that run now
  let open = false, tram = false, clock = 0, sea = 0, first = true, serial = 0;

  // ---------- Places ----------
  const local = (b, u, v) => {
    const fx = b.uz * b.side, fz = -b.ux * b.side;
    return [b.x + fz * u + fx * v, b.z - fx * u + fz * v];
  };
  const inLot = (b, x, z, m) => {
    const dx = x - b.x, dz = z - b.z;
    return Math.abs(dx * b.ux + dz * b.uz) < b.w / 2 + m && Math.abs(-dx * b.uz + dz * b.ux) < b.d / 2 + m;
  };
  // Pieces of street by square, two units wide. A bridge is left out: nobody below it is lifted.
  const paved = new Map(), cell = (x, z) => Math.floor(x / 2) * 1000 + Math.floor(z / 2), VERGE = 0.25;
  town.roads.forEach(r => {
    for (let i = 1; i < r.pts.length; i++) {
      if (r.bridge?.[i - 1] || r.bridge?.[i]) continue;
      const [a, b] = r.pts[i - 1], [c, d] = r.pts[i], m = ROAD + VERGE, put = { r, i, a, b, u: c - a, v: d - b };
      for (let x = Math.floor((Math.min(a, c) - m) / 2); x <= Math.floor((Math.max(a, c) + m) / 2); x++)
        for (let z = Math.floor((Math.min(b, d) - m) / 2); z <= Math.floor((Math.max(b, d) + m) / 2); z++) {
          const k = x * 1000 + z;
          paved.has(k) ? paved.get(k).push(put) : paved.set(k, [put]);
        }
    }
  });
  let closed = new Set(); // districts whose new land is not open yet: its streets are not there
  /** The floor under a figure: the pier, the ground, or the street that lies above it. Beside a street it falls away over a short verge. */
  const ground = (x, z) => {
    if (pier && Math.abs(x - pier.x) < pier.w / 2 && z > pier.z0) return pier.y;
    const y = Math.max(heightAt(town.h, x, z), 0.05);
    let top = y;
    for (const { r, i, a, b, u, v } of paved.get(cell(x, z)) || []) {
      if (r.land && closed.has(r.land)) continue;
      const t = clamp(((x - a) * u + (z - b) * v) / (u * u + v * v || 1), 0, 1), off = Math.hypot(x - a - u * t, z - b - v * t) - ROAD;
      if (off < VERGE) top = Math.max(top, y + (r.y[i - 1] + (r.y[i] - r.y[i - 1]) * t + 0.02 - y) * Math.min(1, 1 - off / VERGE));
    }
    return top;
  };
  /** Free ground around a point of the road, nearest first, where people can stand without being in the way */
  function free(node, reach = 6.5) {
    const x0 = X[node], z0 = Z[node], out = [];
    const lots = town.lots.filter(b => Math.hypot(b.x - x0, b.z - z0) < reach + 8),
      roads = X.map((_, i) => i).filter(i => Math.hypot(X[i] - x0, Z[i] - z0) < reach + 2),
      trees = town.trees.filter(t => Math.hypot(t[0] - x0, t[2] - z0) < reach + 1);
    const clear = (x, z) => heightAt(town.h, x, z) > 0.35 && !lots.some(b => inLot(b, x, z, 0.15)) && !trees.some(t => Math.hypot(t[0] - x, t[2] - z) < 0.6);
    for (let i = -14; i <= 14; i++)
      for (let j = -14; j <= 14; j++) {
        const x = x0 + i * 0.5 + (mix(i * 31 + j) - 0.5) * 0.2, z = z0 + j * 0.5 + (mix(i + j * 17) - 0.5) * 0.2, d = Math.hypot(x - x0, z - z0);
        if (d > reach || x < 1 || z < 1 || x > SIZE - 1 || z > SIZE - 1 || !clear(x, z)) continue;
        if (roads.some(k => Math.hypot(X[k] - x, Z[k] - z) < ROAD + 0.2)) continue;
        let ok = true;
        for (let s = 0.2; s < 1 && ok; s += 0.2) ok = clear(x0 + (x - x0) * s, z0 + (z - z0) * s);
        if (ok) out.push([x, z, d]);
      }
    out.sort((a, b) => a[2] - b[2]);
    return out.length ? out : [[x0, z0, 0]];
  }
  const heart = { harbour: ids[0][0], old: ids[0][ids[0].length - 1], quarry: ids[1][ids[1].length - 1] };
  const shore = ids[2][quay.pts.length - 1],
    greens = {},
    green = node => (greens[node] ??= free(node));
  const nodeOf = b => ids[b.road][b.at];
  const stand = (id, node, i, act = 'stand') => {
    const g = green(node), [x, z] = g[i % g.length];
    return { id: `${id}:${i % g.length}`, node, path: [[x, z]], act };
  };
  const inside = b => ({ id: 'in' + b.id, node: nodeOf(b), path: [local(b, 0, b.d / 2 - 0.1)], hide: true, lot: b.id });
  function outside(b, i, act) {
    if (b.kind === 'farm') {
      const s = i % 2 ? 1 : -1, u = s * (0.35 + mix(i) * 2.9), v = -3.3 + mix(i * 3 + 1) * 3.4;
      return { id: `field${b.id}:${i}`, node: nodeOf(b), path: [local(b, s * 2.5, 3.6), local(b, s * 2.5, 0.8), local(b, u, v)], act: 'field', from: local(b, u, -3.3), to: local(b, u, 0.6), lot: b.id };
    }
    if (b.kind === 'park' && act !== 'build' && act !== 'idle') {
      const s = i % 2 ? 1 : -1, k = (i >> 1) % 4, at = k < 2 ? [s * 0.3, 1.2 + k * 0.5] : [s * (1.2 + (k - 2) * 0.6), -0.15];
      return { id: `park${b.id}:${i % 8}`, node: nodeOf(b), path: k < 2 ? [local(b, ...at)] : [local(b, 0, 1.6), local(b, s * 0.9, 0.7), local(b, ...at)], act: 'sit', lot: b.id };
    }
    const n = Math.max(2, Math.floor(b.w / 0.5)), k = i % (n * 2), u = -b.w / 2 + ((k % n) + 0.5) * (b.w / n);
    return { id: `${act}${b.id}:${k}`, node: nodeOf(b), path: [local(b, u, b.d / 2 + 0.2 + (k >= n ? 0.28 : 0))], act, lot: b.id };
  }
  const onPier = (i, act) => {
    const x = pier.x + (mix(i) - 0.5) * 1.5, a = pier.z0 + 1.4, b = pier.z1 - 2;
    return { id: `pier:${i}`, node: shore, path: [[pier.x + clamp(x - pier.x, -0.5, 0.5), pier.z0 + 0.5], [x, a + mix(i * 7) * (b - a)]], act, from: [x, b], to: [x, a] };
  };

  // ---------- Who is where. Called after every week and every decision. ----------
  function sync(S) {
    const was = open;
    open = linked(S);
    tram = !!S.tram && open;
    running = Object.keys(rails).filter(d => S.lines?.[d]);
    closed = new Set(S.lots.filter(l => l.as).map(l => l.d));
    boats[0].on = !open;
    boats[1].on = !open && !!S.ferry2;
    if (was !== open) crossing();
    for (const b of boats) if (!b.on) unload(b);
    const standing = S.lots.filter(l => l.on).map(l => ({ ...l, b: town.lots[l.id] })),
      of = (kinds, d) => {
        const all = standing.filter(l => kinds.includes(l.kind)), here = d ? all.filter(l => l.d === d) : all;
        return here.length ? here : all;
      };
    const sites = [
      ...S.projects.map(p => ({ lot: siteOf(S, p) != null ? town.lots[siteOf(S, p)] : p.plan === 'looms' ? of(['mill'])[0]?.b : p.plan === 'clean' ? of(['kiln'])[0]?.b : p.plan === 'ward' ? of(['hall'])[0]?.b : null, act: p.wait ? 'idle' : 'build' })),
      ...S.lots.filter(l => l.rise).map(l => ({ lot: town.lots[l.id], act: 'build' })),
    ];
    const cottages = of(['cottage']), centre = Object.fromEntries(Object.keys(heart).map(d => [d, rooms(S, town, d)]));
    // Public works mend a piece of the main road, and move on after a quarter of a year
    const spots = net.road.map((q, n) => n).filter(n => net.road[n] < 2 && !deck.has(n) && (open || net.field(shore, false)[n] < FERRY)),
      mend = spots[Math.floor(mix(Math.floor(S.week / 12) + 1) * spots.length)];
    // Nobody takes the ferry only for a park or a loaf of bread
    const handy = (kind, d) => of([kind], d).filter(l => open || (l.d === 'quarry') === (d === 'quarry'));
    /** The place where this figure spends its day */
    function place(f) {
      const { key: k, d, slot: i } = f, one = list => list[i % list.length]?.b;
      let b;
      if (f.town != null) return stand('works', mend, f.town, 'build');
      if (f.desk != null && f.spare != null) return outside(town.lots[f.desk], f.spare, 'idle'); // paid, and nothing to do
      if (f.desk != null && !['port', 'pension', 'strike', 'out'].includes(k)) {
        b = town.lots[f.desk];
        return ['farm', 'build'].includes(k) ? outside(b, i, k) : inside(b);
      }
      if (k === 'port') {
        const act = S.quarantine || f.spare != null ? 'idle' : 'haul', yard = of(['harbour'])[0]?.b;
        if (pier) return onPier(i, act);
        if (!yard) return stand('port', shore, i);
        const o = outside(yard, i, act), u = -yard.w / 2 + 0.3 + mix(i) * (yard.w - 0.6); // up the river they load in front of the carters' yard
        return { ...o, from: local(yard, u, yard.d / 2 + 0.1), to: local(yard, u, yard.d / 2 + 0.75) };
      }
      if (k === 'farm') return (b = one(of(['farm']))) && outside(b, i);
      if (k === 'build') {
        const s = sites.length && i % 4 !== 3 && sites[i % sites.length];
        if (s) return s.lot ? outside(s.lot, i, s.act) : stand(s.act, A, i, s.act);
        return (b = cottages[(i * 7 + Math.floor(S.week / 12)) % cottages.length]?.b) && outside(b, i, 'build');
      }
      if (k === 'out') return stand('out', d === 'quarry' ? B : shore, i, f.long ? 'sit' : 'stand');
      if (k === 'street') return stand('street', heart[d], i);
      if (k === 'pension') return (b = one(handy('park', d))) ? outside(b, i, 'sit') : stand('old', heart[d], i, 'sit');
      if (k === 'strike') return null; // the pickets at the gate are drawn with the politics
      const firm = S.firms.find(x => x.k === k);
      b = firm ? standing.find(l => l.id === firm.lot)?.b : one(k === 'pupil' ? of(['school'], d) : of({ service: ['shop'], owner: ['mill'], school: ['school', 'vocational'] }[k] || [k]));
      return b && inside(b);
    }

    // Grown people: the number for each group and each job
    const now = crews(S), every = sum(S.groups, g => g.n), unit = Math.max(UNIT, every / MOST), want = [];
    for (const g of S.groups) want.push([g.id, person(g.id).home, shares(now[g.id] || {}, Math.max(1, Math.round(g.n / unit)))]);
    const seats = places(S);
    let pupils = S.groups.map(g => kidsOf(g, ...SCHOOL));
    const all = sum(pupils, x => x), per = Math.max(KIDS, all / MOSTKIDS);
    S.groups.forEach((g, i) => want.push(['kids of ' + g.id, person(g.id).home, shares({ pupil: pupils[i] * seats, street: pupils[i] * (1 - seats) }, pupils[i] ? Math.round(pupils[i] / per) : 0)]));
    for (const [g, d, need] of want) {
      const mine = people.filter(f => f.g === g), over = [];
      for (const f of mine) if (need[f.key] > 0) need[f.key]--; else over.push(f);
      for (const k in need)
        while (need[k]-- > 0) {
          let f = over.pop();
          if (!f) people.push((f = { g, d, i: serial++, kid: g.startsWith('kids'), mode: 'new', legs: [], x: 0, y: 0, z: 0 }));
          f.key = k;
        }
      for (const f of over) {
        quit(f);
        people.splice(people.indexOf(f), 1);
      }
    }
    S.households ? cast(S) : settle(of(['cottage', 'flats']));
    // A fixed number within each job, so that crowds stay together and shifts are even
    const taken = {}, seat = f => `${f.key} ${f.key === 'out' || f.key === 'street' ? f.d : ''}`;
    for (const f of people) if (f.seat === seat(f)) (taken[f.seat] ??= new Set()).add(f.slot);
    for (const f of people) {
      if (f.seat === seat(f)) continue;
      const used = (taken[(f.seat = seat(f))] ??= new Set());
      for (f.slot = 0; used.has(f.slot); ) f.slot++;
      used.add(f.slot);
    }
    pick(S, unit);
    patrol(S);

    // Empty shops: people queue in their free time instead of going home
    const q = S.side === 'plan' ? Math.max(S.queue.food, S.queue.cloth) : 0,
      shops = Object.fromEntries(Object.keys(heart).map(d => [d, handy('shop', d)]));
    for (const f of people) {
      const b = !f.kid && mix(f.i * 5 + 2) < q * 0.7 && shops[f.d][f.i % shops[f.d].length]?.b;
      f.rest = b ? { id: 'queue' + b.id, node: nodeOf(b), path: [], act: 'queue', shop: b, line: (queues[b.id] ??= []) } : f.home == null ? stand('street', heart[f.d], f.i) : inside(town.lots[f.home]);
      f.job = place(f) || f.rest;
      const c = f.kid && centre[f.d] != null && mix(f.i * 7 + 3) < Math.min(1, S.centre[f.d] / 24) * 0.6 ? town.lots[centre[f.d]] : null;
      f.club = c && outside(c, f.i, 'play');
      if (f.mode === 'new') begin(f);
    }
    load(S, of, sites);
    if (first) {
      first = false;
      for (let k = 0; k < 240; k++) tick(0.25);
    }
  }
  const queues = {};

  /** Every figure is one real household: it lives in its home and goes to its place of work */
  function cast(S) {
    const by = new Map(), pools = {}, kids = {}, used = new Set();
    for (const h of S.households.list) {
      by.set(h.id, h);
      (pools[h.group + ' ' + keyOf(S, h)] ??= []).push(h);
      if (h.kids.some(a => a >= SCHOOL[0] && a < SCHOOL[1])) (kids['kids of ' + h.group] ??= []).push(h);
    }
    const pool = f => (f.kid ? kids[f.g] : pools[f.g + ' ' + f.key]) || [], lost = [];
    for (const f of people) {
      const h = by.get(f.house);
      if (h && pool(f).includes(h) && !used.has(f.kid + ' ' + h.id)) used.add(f.kid + ' ' + h.id);
      else lost.push(f);
    }
    for (const f of lost) {
      const all = pool(f), free = all.filter(h => !used.has(f.kid + ' ' + h.id)), list = free.length ? free : all, h = list[Math.floor(mix(f.i) * list.length)];
      f.house = h?.id;
      if (h) used.add(f.kid + ' ' + h.id);
    }
    for (const f of people) {
      const h = by.get(f.house);
      if (!h) {
        f.home = null;
        continue;
      }
      dwell(S, f, h);
    }
  }
  function dwell(S, f, h) {
    f.d = h.home != null ? S.lots[h.home].d : h.camp || person(h.group).home;
    f.home = h.home ?? (h.camp ? town.lots.find(l => l.kind === 'park' && l.district === h.camp)?.id : null) ?? null;
    f.desk = f.kid ? null : h.at ?? null;
  }
  /** Who of the figures sits, who stands outside, and who works for the town. The numbers are those of the state, in whole figures. */
  function pick(S, unit) {
    for (const f of people) f.long = false, f.spare = f.town = null;
    if (!S.households) return;
    const H = S.households.list, by = new Map(H.map(h => [h.id, h])), one = n => (n > 0 ? Math.max(1, Math.round(n / unit)) : 0),
      grown = people.filter(f => !f.kid).sort((a, b) => a.slot - b.slot), out = grown.filter(f => f.key === 'out');
    // The longest out sit down first. If chance has picked too few of them, a figure moves over to one, so that a few hard cases do not vanish.
    let left = one(H.filter(longOut).length);
    for (const f of out) if (left > 0 && longOut(by.get(f.house))) (f.long = true), left--;
    const shown = new Set(out.map(f => f.house));
    for (const f of out) {
      if (left <= 0) break;
      const h = !f.long && H.find(h => h.group === f.g && longOut(h) && !shown.has(h.id));
      if (!h) continue;
      shown.delete(f.house);
      shown.add((f.house = h.id));
      dwell(S, f, h);
      f.long = true;
      left--;
    }
    // On the communist side people stand beside their firm for as large a part as it has nothing to do
    const crew = {};
    for (const f of grown) (crew[f.key] ??= []).push(f);
    for (const k in crew) for (let i = Math.round(idling(S, k) * crew[k].length) - 1; i >= 0; i--) crew[k][i].spare = i;
    // The state counts the people in public works without naming them. They are among the helpers.
    grown.filter(f => f.key === 'port' && by.get(f.house)?.job === 'other').slice(0, one(S.townJobs || 0)).forEach((f, i) => (f.town = i));
  }
  /** Pairs walk up and down before the shops, first where most is stolen */
  function patrol(S) {
    const shops = S.lots.filter(l => l.on && l.kind === 'shop').map(l => [S.stores?.list.find(x => x.lot === l.id)?.theft || 0, l.id]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(x => town.lots[x[1]]),
      n = shops.length ? pairs(S) * 2 : 0;
    for (const f of guards.splice(n)) quit(f);
    for (let i = guards.length; i < n; i++) guards.push({ guard: true, key: 'patrol', i: (i >> 1) * 13 + 5, side: i % 2, leg: 0, mode: 'new', legs: [], x: 0, y: 0, z: 0 });
    guards.forEach((f, i) => {
      const b = shops[(i >> 1) % shops.length], turn = i >> 1 >= shops.length ? 5 : 9;
      if (f.shop === b.id) return;
      f.shop = b.id;
      f.beat = [-turn, turn].map(o => stand('beat', ids[b.road][clamp(b.at + o, 0, ids[b.road].length - 1)], i));
      if (f.mode !== 'new') return;
      f.at = f.beat[0];
      f.mode = 'spot';
      [f.x, f.z] = f.at.path[0];
      f.y = ground(f.x, f.z);
      f.wait = 2;
    });
  }
  /** Everyone gets a home in their district. New homes fill up a few families at a time. */
  function settle(homes) {
    const size = l => (l.kind === 'flats' ? 6 * (1 + (l.up || 0)) : 1);
    for (const d of Object.keys(heart)) {
      const here = homes.filter(l => l.d === d), mine = people.filter(f => f.d === d), used = new Map(here.map(l => [l.id, 0]));
      if (!here.length) continue;
      for (const f of mine) if (used.has(f.home)) used.set(f.home, used.get(f.home) + 1);
      const load = (l, x = 0) => (used.get(l.id) + x) / size(l),
        best = () => here.reduce((a, l) => (load(l, 1) < load(a, 1) - 1e-9 ? l : a));
      const move = (f, l) => {
        if (used.has(f.home)) used.set(f.home, used.get(f.home) - 1);
        used.set((f.home = l.id), used.get(l.id) + 1);
      };
      for (const f of mine) if (!used.has(f.home)) move(f, best());
      for (let k = 0; k < 3; k++) {
        const full = here.reduce((a, l) => (load(l) > load(a) ? l : a)), l = best();
        if (load(full) <= load(l, 1) + 1e-9) break;
        move(mine.find(f => f.home === full.id), l);
      }
    }
  }
  function begin(f) {
    const p = f.rest.path.length ? f.rest : f.home == null ? stand('street', heart[f.d], f.i) : inside(town.lots[f.home]);
    f.at = p;
    f.mode = 'spot';
    [f.x, f.z] = p.path[0];
    f.y = ground(f.x, f.z);
  }

  // ---------- Goods on carts ----------
  function load(S, of, sites) {
    const spot = (k, i) => {
      if (typeof k === 'number') return town.lots[k].kind === 'harbour' ? shore : nodeOf(town.lots[k]);
      if (k === 'harbour') return shore;
      if (k === 'site') {
        const s = sites.filter(s => s.act === 'build');
        return s.length ? (s[i % s.length].lot ? nodeOf(s[i % s.length].lot) : A) : shore;
      }
      const f = S.firms.find(f => f.k === k), list = f ? of(['works']).filter(l => l.id === f.lot) : of([k]);
      return list.length ? nodeOf(list[i % list.length].b) : null;
    };
    const keep = new Set();
    for (const [name, good, from, to, n] of flows(S))
      for (let i = 0; i < n; i++) {
        const a = spot(from, i), b = spot(to, i), id = name + ' ' + i;
        if (a == null || b == null || a === b) continue;
        keep.add(id);
        let c = carts.find(c => c.id === id);
        if (!c) carts.push((c = { id, cart: true, good, full: false, mode: 'hold', rest: 1 + i * 6, node: a, x: X[a], y: Y[a], z: Z[a], ry: 0 }));
        c.a = a;
        c.b = b;
        c.quit = false;
      }
    for (const c of carts) if (!keep.has(c.id)) c.quit = true; // it finishes its trip first
  }

  // ---------- The river ----------
  const bank = (side, j, e) => {
    // people wait in a line from the water back to the road
    const i = clamp(side ? link.b1 - 3 + j * 0.8 : link.b0 + 3 - j * 0.8, 1, m2.pts.length - 2), k = Math.floor(i), [x, z] = m2.pts[k], [u, v] = m2.pts[k + 1], l = Math.hypot(u - x, v - z), f = i - k;
    return [x + (u - x) * f - ((v - z) / l) * e, z + (v - z) * f + ((u - x) / l) * e];
  };
  const drop = (list, f) => {
    const i = list ? list.indexOf(f) : -1;
    if (i >= 0) list.splice(i, 1);
  };
  /** Takes a figure out of every line and boat it is in */
  function quit(f) {
    for (const l of [...lines, ...cartLines]) drop(l, f);
    for (const b of boats) {
      drop(b.riders, f);
      if (b.cart === f) b.cart = null;
    }
    drop(f.at?.line, f);
  }
  /** Walk from the water to the end of the road, and go on from there */
  function ashore(f, side) {
    f.node = side ? B : A;
    f.next = null;
    f.mode = 'out';
    f.legs = [[X[f.node], Z[f.node]]];
  }
  function unload(b) {
    const side = b.t > 0.5 ? 1 : 0;
    for (const f of b.riders) ashore(f, side);
    if (b.cart) ashore(b.cart, side);
    b.riders = [];
    b.cart = null;
  }
  /** The bridge has opened or closed: nobody stays on a deck that is not there */
  function crossing() {
    for (const f of [...people, ...guards, ...carts]) {
      const s = lines.findIndex(l => l.includes(f)), c = cartLines.findIndex(l => l.includes(f));
      if (s >= 0 || c >= 0) ashore(f, Math.max(s, c));
      if (f.mode !== 'road') continue;
      const on = [f.node, f.next].find(n => deck.has(n));
      if (on != null && !open) {
        const i = ids[1].indexOf(on);
        ashore(f, i - link.from > link.to - i ? 1 : 0);
        f.mode = 'road';
        [f.x, f.y, f.z] = [X[f.node], Y[f.node], Z[f.node]];
      }
      f.next = null;
    }
    for (const l of [...lines, ...cartLines]) l.length = 0;
  }
  function sail(b, dt) {
    if (b.rest > 0) {
      b.rest -= dt;
      const side = b.t > 0.5 ? 1 : 0;
      while (b.riders.length < SEATS && lines[side].length) {
        const f = lines[side].shift();
        f.mode = 'boat';
        b.riders.push(f);
      }
      if (!b.cart && cartLines[side].length) {
        b.cart = cartLines[side].shift();
        b.cart.mode = 'boat';
      }
    } else {
      b.t = clamp(b.t + b.dir * dt * 0.16, 0, 1);
      if (b.t === 0 || b.t === 1) {
        unload(b);
        b.dir = -b.dir;
        b.rest = 3;
      }
    }
    const p = m2.pts[link.b0], q = m2.pts[link.b1], l = Math.hypot(q[0] - p[0], q[1] - p[1]), g = 0.16 + b.t * 0.68, e = b.o ? -1.9 : 1.9;
    b.x = p[0] + (q[0] - p[0]) * g - ((q[1] - p[1]) / l) * e;
    b.z = p[1] + (q[1] - p[1]) * g + ((q[0] - p[0]) / l) * e;
    b.ry = Math.atan2(q[0] - p[0], q[1] - p[1]);
    const seat = (f, u, v) => {
      near(f, b.x + Math.cos(b.ry) * u + Math.sin(b.ry) * v, b.z - Math.sin(b.ry) * u + Math.cos(b.ry) * v, dt * 6);
      f.y = sea + 0.36;
      f.ry = b.ry;
    };
    b.riders.forEach((f, i) => seat(f, i % 2 ? 0.45 : -0.45, -0.8 + (i >> 1) * 0.5));
    if (b.cart) seat(b.cart, 0, 0);
  }

  // ---------- Moving ----------
  const near = (f, x, z, step) => {
    const dx = x - f.x, dz = z - f.z, d = Math.hypot(dx, dz);
    if (d <= step) {
      f.x = x;
      f.z = z;
      return true;
    }
    f.x += (dx / d) * step;
    f.z += (dz / d) * step;
    if (f.cart) f.ry = Math.atan2(dx, dz);
    return false;
  };
  /** One step along the road towards a point. True on arrival. */
  function travel(f, to, dt) {
    const d = net.field(to, open);
    let go = (f.cart ? DRIVE : f.ride ? TRAM : WALK * (0.88 + mix(f.i) * 0.24)) * dt * 2; // in road points
    while (go > 0) {
      if (f.next == null) {
        if (f.node === to) {
          f.ride = false;
          return true;
        }
        let best = null;
        for (const n of net.near[f.node]) if ((open || !net.barred(f.node, n)) && (best == null || d[n] < d[best])) best = n;
        if (!open && (f.node === A || f.node === B)) {
          const other = f.node === A ? B : A;
          if (d[other] + FERRY <= d[f.node]) {
            f.ride = false;
            f.mode = 'wait';
            (f.cart ? cartLines : lines)[f.node === B ? 1 : 0].push(f);
            return false;
          }
        }
        if (best == null || d[best] === Infinity) return false;
        // long trips along the main road and to new land go by tram, once it runs. ride: main, or the district of the line
        const line = net.road[f.node] < 2 && net.road[best] < 2 ? tram && 'main' : running.find(k => rails[k].has(f.node) && rails[k].has(best));
        f.ride = (!f.cart && !f.kid && (f.ride || d[f.node] > FAR) && line) || false;
        f.next = best;
        f.t = 0;
      }
      const x = Math.min(go, 1 - f.t);
      f.t += x;
      go -= x;
      if (f.t >= 1 - 1e-9) {
        f.node = f.next;
        f.last = [X[f.node], Z[f.node]];
        f.next = null;
      }
    }
    // keep to the right, and never jump at a corner
    const a = f.node, b = f.next ?? a, t = f.next == null ? 0 : f.t, px = X[a] + (X[b] - X[a]) * t, pz = Z[a] + (Z[b] - Z[a]) * t;
    if (b !== a) {
      const l = Math.hypot(X[b] - X[a], Z[b] - Z[a]) || 1;
      f.dx = (X[b] - X[a]) / l;
      f.dz = (Z[b] - Z[a]) / l;
    }
    const o = f.cart ? (tram ? 0.5 : 0.33) : 0.42 + (f.guard ? f.side * 0.3 : mix(f.i * 3) * 0.24), tx = px - (f.dz || 0) * o, tz = pz + (f.dx || 0) * o, gap = Math.hypot(tx - f.x, tz - f.z);
    const step = (f.cart ? DRIVE : f.ride ? TRAM : WALK) * dt * 1.8 + Math.max(0, gap - 1.5);
    const k = gap > step ? step / gap : 1;
    f.x += (tx - f.x) * k;
    f.z += (tz - f.z) * k;
    f.y = Y[a] + (Y[b] - Y[a]) * t + 0.05;
    if (f.cart) f.ry = Math.atan2(f.dx ?? 0, f.dz ?? 1); // ?? and not ||: on a road straight along x, dz is 0
    return false;
  }
  /** Is this figure out for work, school or the park now? */
  function due(f) {
    const two = FACTORIES.includes(f.key), [from, long] = two ? [(f.slot % 2) * 0.5, 0.5] : HOURS[f.long ? 'long' : f.key] || [0, 0.5];
    return part(clock / DAY - from - mix(f.i) * (two ? 0.02 : 0.05) + 1) < long;
  }
  function busy(f, dt) {
    const p = f.at;
    if (p.act === 'field' || p.act === 'haul') {
      const to = f.back ? p.from : p.to;
      if (near(f, ...to, dt * (p.act === 'field' ? 0.25 : 0.9))) f.back = !f.back;
      f.carry = p.act === 'haul' && !f.back;
    } else if (p.act === 'queue') {
      const r = town.roads[p.shop.road], j = p.line.indexOf(f), up = p.shop.at + 1 + j, i = up < r.pts.length - 1 ? up : Math.max(1, p.shop.at - 1 - (up - r.pts.length + 1)), [x, z] = r.pts[i], [u, v] = r.pts[i + 1] || r.pts[i], q = r.pts[i - 1], l = Math.hypot(u - q[0], v - q[1]) || 1;
      near(f, x - ((v - q[1]) / l) * 1.02 * p.shop.side, z + ((u - q[0]) / l) * 1.02 * p.shop.side, dt * WALK);
    }
    f.y = ground(f.x, f.z) + 0.03;
  }
  function aim(f, dt) {
    if (f.guard) {
      if (f.mode === 'spot' && (f.wait -= dt) < 0) (f.leg = 1 - f.leg), (f.wait = 2);
      return f.beat[f.leg];
    }
    return due(f) ? f.job : f.club && part(clock / DAY - PLAY[0] - mix(f.i) * 0.04) < PLAY[1] ? f.club : f.rest;
  }
  function live(f, dt) {
    const goal = aim(f, dt);
    if (f.mode === 'boat') return;
    if (f.mode === 'wait') {
      const side = f.node === B ? 1 : 0, j = lines[side].indexOf(f);
      near(f, ...bank(side, j >> 1, 1.2 + (j % 2) * 0.45), dt * WALK);
      f.y = ground(f.x, f.z) + 0.03;
      return;
    }
    if (f.mode === 'spot') {
      if (goal.id === f.at.id) {
        f.at = goal;
        return busy(f, dt);
      }
      f.legs = f.at.path.slice(0, -1).reverse().concat([[X[f.at.node], Z[f.at.node]]]);
      f.node = f.at.node;
      f.next = null;
      drop(f.at.line, f);
      f.at = null;
      f.mode = 'out';
      f.carry = false;
    }
    if (f.mode === 'out') {
      if (near(f, ...f.legs[0], dt * WALK)) f.legs.shift();
      f.y = Math.max(ground(f.x, f.z), 0) + 0.03;
      if (!f.legs.length) f.mode = 'road';
      return;
    }
    if (f.mode === 'road' && travel(f, goal.node, dt)) {
      f.goal = goal;
      f.legs = goal.path.slice();
      f.mode = 'in';
    }
    if (f.mode === 'in') {
      if (f.legs.length && near(f, ...f.legs[0], dt * WALK)) f.legs.shift();
      f.y = ground(f.x, f.z) + 0.03;
      if (f.legs.length) return;
      f.at = f.goal;
      f.at.line?.push(f);
      f.mode = 'spot';
    }
  }
  function haul(c, dt) {
    if (c.mode === 'boat') return;
    if (c.mode === 'wait') {
      const side = c.node === B ? 1 : 0, j = cartLines[side].indexOf(c), i = side ? link.to + j * 3 : link.from - j * 3, k = clamp(i, 1, m2.pts.length - 2), [x, z] = m2.pts[k], [u, v] = m2.pts[k + 1], l = Math.hypot(u - x, v - z), e = side ? -0.33 : 0.33;
      if (near(c, x - ((v - z) / l) * e, z + ((u - x) / l) * e, dt * DRIVE)) c.ry = Math.atan2(u - x, v - z) + (side ? Math.PI : 0);
      c.y = m2.y[k] + 0.05;
      return;
    }
    if (c.mode === 'out') {
      if (near(c, ...c.legs[0], dt * DRIVE)) c.mode = 'road';
      c.y = ground(c.x, c.z) + 0.05;
      return;
    }
    if (c.mode === 'hold') {
      if ((c.rest -= dt) > 0) return;
      if (c.quit) return true;
      c.full = !c.full; // it was loaded or emptied
      c.mode = 'road';
      c.next = null;
    }
    if (travel(c, c.full ? c.b : c.a, dt)) {
      c.mode = 'hold';
      c.rest = 4;
    }
  }
  /** dt: seconds of picture time. level: how high the river stands. */
  function tick(dt, level = 0) {
    if (!(dt > 0)) return;
    clock += dt;
    sea = level;
    for (const b of boats) if (b.on) sail(b, dt);
    for (const f of guards) live(f, dt);
    for (const f of people) {
      live(f, dt);
      f.hide = !!(f.mode === 'spot' && f.at.hide) || !!(f.mode === 'road' && f.ride);
    }
    for (let i = carts.length - 1; i >= 0; i--) if (haul(carts[i], dt)) carts.splice(i, 1);
  }
  return {
    people, guards, carts, boats, net, sync, tick, lines, cartLines,
    /** People on the trams now: on the main road, or on the line to the new land of a district */
    riders: (k = 'main') => sum(people, f => (f.mode === 'road' && f.ride === k ? 1 : 0)),
  };
}
