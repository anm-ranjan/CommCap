// Every rule of the first town. No graphics, no clock, no randomness from outside: state in, state out.
// One step is one week; 48 weeks are a year. Money and goods are whole numbers and only ever move from one
// account to another, so totals can be checked after each step (see audit). Only + - * / are used on
// fractions, so the Unreal version can reproduce every game exactly.
import { next } from './rng.js';
// The communist side has its own weekly step and its own decisions. Everything about the town, the world and the people is shared.
import {
  stepPlan,
  setupPlan,
  actPlan,
  planNeeds,
  planRemedies,
  PLAN_ASKS,
  congress,
  FOREIGN,
  quality,
  hands,
} from './planned.js';
import {
  setupCapital,
  services,
  bank,
  bigFirms,
  markup,
  capitalNeeds,
  capitalRemedies,
  CAPITAL_ASKS,
  actCapital,
  squeeze,
  SERVICE,
} from './capital.js';
import {
  kidsOf,
  room as roomFor,
  setupPeople,
  countPeople,
  families,
  birthdays,
  pupils,
  eats,
  arrive,
  leave,
  opening,
  named,
} from './people.js';
import {
  CAN,
  SIZES,
  FEELS,
  sellers,
  setupTrade,
  develop,
  passes,
  homeMarket,
  wantText,
  offerText,
  STARTS,
  applyStart,
  TARIFFS,
} from './trade.js';
import * as E from './learning.js';
import * as Grid from './electric.js';
import { setupArrivals, arrivals, gate, newcomers, CAMP, PARK } from './arrivals.js';
import { setupWants, wantsWeek, wantNeeds, wantRemedies, weight, driving } from './wants.js';
import * as Firm from './firms.js';
import { setupFoe, politics, govern, share, actFoe, handOver, foe } from './politics.js';
export { foe };
export { CAN, SIZES, FEELS, sellers, wantText, offerText, STARTS, TARIFFS };

export const VERSION = 4,
  YEAR = 48,
  TERM = 8 * YEAR,
  TERMS = 4; // terms in a campaign: 32 years
// How often crises come. lead: weeks of warning. quiet: weeks without a new crisis after one. gap: usual weeks between demands. more: extra disasters.
export const PACE = {
  calm: {
    name: 'Calm',
    note: 'Few crises, about eight months of warning',
    lead: 32,
    quiet: 26,
    gap: 44,
    first: 70,
    more: -1,
  },
  normal: {
    name: 'Normal',
    note: 'About six months of warning, and time to recover',
    lead: 24,
    quiet: 16,
    gap: 30,
    first: 52,
    more: 0,
  },
  stormy: {
    name: 'Stormy',
    note: 'Many crises, about three months of warning',
    lead: 12,
    quiet: 5,
    gap: 18,
    first: 30,
    more: 1,
  },
};
// Three ways to borrow. rate is per year; sizes carry their own rate. wait: weeks until the money comes. weeks: time to pay back, after half a year of grace.
export const LENDERS = {
  bank: {
    name: 'Meridian Bank',
    sizes: [
      [15000, 10],
      [30000, 13],
      [45000, 17],
    ],
    wait: 0,
    weeks: 144,
    note: 'The whole sum today. The more you take, the higher the interest.',
  },
  bonds: {
    name: 'Town bonds',
    sizes: [
      [6000, 4],
      [12000, 5],
    ],
    wait: 6,
    weeks: 144,
    note: 'Your own citizens lend you their savings. Cheap, but small, and they will not forgive a missed payment.',
  },
  fund: {
    name: 'World Development Fund',
    sizes: [
      [24000, 2],
      [36000, 3],
      [54000, 4.5],
    ],
    wait: 10,
    weeks: 240,
    note: 'Very cheap, but paid in parts. After the first, each part comes only when you meet a condition. What it asks for depends on what your town lacks.',
  },
};
export const DISTRICTS = { harbour: 'Harbour', old: 'Old Town', quarry: 'Quarry Hill' };
export const GOODS = {
  food: 'food',
  timber: 'timber',
  bricks: 'bricks',
  cloth: 'cloth',
  machines: 'machines',
  fish: 'tinned fish',
  furniture: 'furniture',
  engines: 'engines',
  appliances: 'household machines',
  tea: 'tea',
  coal: 'coal',
};
// What the town can sell abroad. rate: units one worker makes in a week. base: the usual world price. norm: a normal week's output.
export const PRODUCTS = {
  cloth: { by: 'mill', base: 6.3, rate: 0, norm: 40, name: 'Cloth' },
  fish: { by: 'cannery', base: 62, rate: 1, norm: 26, name: 'Tinned fish' },
  furniture: { by: 'furniture', base: 148, rate: 0.5, norm: 11, name: 'Furniture' },
  engines: { by: 'engines', base: 368, rate: 0.25, norm: 5, name: 'Engines' },
  appliances: { by: 'appliances', base: 96, rate: 0.8, norm: 17, name: 'Household machines' },
};
const MAKES = { cannery: 'fish', furniture: 'furniture', engines: 'engines', appliances: 'appliances' };
export const POWER = 260; // households one power station can serve

export const RULES = {
  wage: { kiln: 46, farm: 44, shop: 44, state: 48, build: 47, mill: 48, port: 46 },
  perHome: 5,
  perFlats: 30,
  serves: { clinic: 230, school: 60, hall: 260 },
  mill: { out: 5, gain: 1.45, taste: 0.065, world: 6.3 },
  brick: { perHand: 0.5, price: 96, ferry: 26 },
  food: { farm: 9, price: 8, abroad: 10 },
  rent: 8,
  limitDebt: -8000,
};
// what: money, materials, weeks of work, and the yearly cost of staff
export const PLANS = {
  bridge: { name: 'Bridge over the river', cost: 24000, timber: 30, bricks: 100, machines: 0, weeks: 36, staff: 0 },
  flats: { name: 'Flats', cost: 13000, timber: 32, bricks: 50, machines: 0, weeks: 22, staff: 0, where: true },
  clinic: { name: 'Clinic', cost: 9000, timber: 14, bricks: 30, machines: 1, weeks: 20, staff: 300, where: true },
  school: {
    name: 'Primary school',
    cost: 7000,
    timber: 16,
    bricks: 26,
    machines: 0,
    weeks: 18,
    staff: 240,
    where: true,
  },
  vocational: { name: 'Vocational school', cost: 10000, timber: 18, bricks: 26, machines: 2, weeks: 22, staff: 280 },
  hall: { name: 'Festival hall', cost: 6500, timber: 20, bricks: 24, machines: 0, weeks: 18, staff: 0 },
  park: { name: 'Park', cost: 3500, timber: 8, bricks: 6, machines: 0, weeks: 8, staff: 0, where: true },
  looms: { name: 'New looms for the mill', cost: 9000, timber: 0, bricks: 0, machines: 6, weeks: 14, staff: 0 },
  dredge: { name: 'Dredge the river', cost: 8000, timber: 10, bricks: 0, machines: 1, weeks: 20, staff: 0 },
  ferry: { name: 'Second ferry', cost: 2600, timber: 8, bricks: 0, machines: 0, weeks: 6, staff: 0 },
  roads: { name: 'Resurface the roads', cost: 4200, timber: 0, bricks: 16, machines: 0, weeks: 8, staff: 0 },
  tram: { name: 'Tram line over the bridge', cost: 15000, timber: 24, bricks: 20, machines: 3, weeks: 28, staff: 150 },
  clean: { name: 'Tall chimneys and drains', cost: 4500, timber: 4, bricks: 24, machines: 0, weeks: 10, staff: 0 },
  power: { name: 'Power station', cost: 14000, timber: 10, bricks: 40, machines: 3, weeks: 24, staff: 0 },
  turbines: { name: 'New turbines', cost: 16000, timber: 0, bricks: 10, machines: 10, weeks: 20, staff: 0 },
  streets: { name: 'Paved streets', cost: 12000, timber: 0, bricks: 70, machines: 1, weeks: 22, staff: 0 },
  camp: { name: 'Emergency homes', cost: 4200, timber: 18, bricks: 0, machines: 0, weeks: 5, staff: 0, where: true },
  centre: { name: 'Youth and family centre', cost: 4000, timber: 8, bricks: 4, machines: 0, weeks: 10, staff: 90, where: true },
  land: { name: 'New land', cost: 8000, timber: 10, bricks: 40, machines: 0, weeks: 16, staff: 0, where: true }, // only with households: core/src/land.cpp
  tramline: { name: 'Tram line to new land', cost: 3000, timber: 10, bricks: 12, machines: 1, weeks: 14, staff: 50, where: true }, // core/src/works.cpp
  ward: { name: 'Fever ward in the hall', cost: 2400, timber: 4, bricks: 0, machines: 0, weeks: 4, staff: 0 },
};
// When a district has no free land left, these grow upwards. The number is how many floors can be added.
export const GROW = { clinic: 2, school: 2, hall: 1, flats: 2, park: 2 };
// Firms from elsewhere that may settle here. They build with their own money, once they like what they see. value: what one worker's weekly output sells for.
export const FIRMS = {
  cannery: {
    name: 'Cannery',
    firm: 'Reefline Foods',
    jobs: 26,
    wage: 43,
    value: 62,
    at: ['harbour', 'quarry'],
    note: 'Takes anyone who wants to work. Pays little, and the harbour will smell of fish.',
  },
  furniture: {
    name: 'Furniture works',
    firm: 'Alder and Pike',
    jobs: 22,
    wage: 47,
    value: 74,
    timber: 0.08,
    at: ['quarry', 'harbour'],
    note: 'Fair wages. Needs about eight timber a month from your yard and pays for it. Building sites are served first.',
  },
  engines: {
    name: 'Engine works',
    firm: 'Corvane Engines',
    jobs: 20,
    wage: 56,
    value: 92,
    skilled: true,
    at: ['quarry', 'harbour'],
    note: 'Best wages, and it sells you a machine every three months. Hires only trained people.',
  },
  appliances: {
    name: 'Household works',
    firm: 'Lumen and Hart',
    jobs: 22,
    wage: 50,
    value: 77,
    at: ['harbour', 'quarry'],
    note: 'Makes irons, washing machines and radios. It sells at home once people want them, and it needs some trained people.',
  },
};
export const PULLS = {
  none: 'Offer nothing extra',
  grant: 'Pay a start-up grant of 8,000',
  free: 'No profit tax for four years',
};
export const BIDS = {
  cheap: {
    name: 'Quickset Brothers',
    cost: 0.85,
    pace: 1,
    quality: 0.5,
    home: 0.9,
    note: 'Cheapest. Thin work: a bridge wears out faster, a building costs extra upkeep.',
  },
  solid: {
    name: 'Voss and Daughters',
    cost: 1.05,
    pace: 1,
    quality: 1,
    home: 1,
    note: 'Local crew with a good record.',
  },
  foreign: {
    name: 'Meridian Works, Haelin',
    cost: 0.95,
    pace: 1.6,
    quality: 0.95,
    home: 0.25,
    note: 'Fast. Most of the money and the work leave town.',
  },
  state: {
    name: 'State building firm',
    cost: 0.75,
    pace: 1,
    quality: 0.9,
    home: 1,
    note: 'Your own crews, already on the payroll. You pay only for materials and transport.',
  },
  own: {
    name: 'Town building crew',
    cost: 0.88,
    pace: 0.8,
    quality: 1,
    home: 1,
    note: 'No profit, but slower, and you carry every overrun.',
  },
};
const G = (id, name, role, home, work, n, kin, trade) => ({ id, name, role, home, work, n, kin, trade });
const PEOPLE = [
  G('themba', 'Themba Nkosane', 'Brickmaker', 'quarry', 'kiln', 50, 'my daughter Lindi', 'families of the brickworks'),
  G('palesa', 'Palesa Dune', 'Kiln loader', 'quarry', 'kiln', 36, 'my flatmate Oona', 'young renters on the hill'),
  G('baraka', 'Baraka Mosi', 'Farmer', 'quarry', 'farm', 38, 'my two boys', 'farming families'),
  G('ines', 'Ines Falcato', 'Shopkeeper', 'old', 'shop', 34, 'my wife Bea', 'shopkeepers and their staff'),
  G('tomas', 'Tomas Reyk', 'Retired sailor', 'old', 'pension', 42, 'my sister', 'pensioners'),
  G('nandi', 'Nandi Marule', 'Nurse', 'old', 'state', 24, 'my mother', 'medical staff'),
  G('rosa', 'Rosa Quill', 'Teacher', 'old', 'state', 24, 'my son Emil', 'teachers and clerks'),
  G('karel', 'Karel Voss', 'Builder', 'old', 'build', 38, 'my daughters', 'building workers'),
  G('amara', 'Amara Tobin', 'Weaver', 'harbour', 'mill', 54, 'my little girl Suri', 'weaving families'),
  G('davi', 'Davi Santor', 'Loom mechanic', 'harbour', 'mill', 28, 'my husband Rui', 'skilled mill hands'),
  G('jonah', 'Jonah Reef', 'Docker', 'harbour', 'port', 44, 'my brother', 'dock workers'),
  G('yara', 'Yara Belmonte', 'Mill owner', 'harbour', 'owner', 10, 'my family', 'owners of firms and houses'),
];
// what each household cares about; everyone cares, but not equally
const CARE = {
  themba: { home: 1.5, work: 1.3, learn: 1.3 },
  palesa: { home: 1.6, reach: 1.3, rest: 1.3 },
  baraka: { work: 1.5, faith: 1.4 },
  ines: { cost: 1.2, faith: 1.2 },
  tomas: { cost: 1.6, health: 1.7, learn: 0.2 },
  nandi: { health: 1.5, home: 1.2 },
  rosa: { learn: 1.8 },
  karel: { work: 1.6, learn: 1.2 },
  amara: { work: 1.7, learn: 1.3, cost: 1.2 },
  davi: { work: 1.5, rest: 1.2 },
  jonah: { work: 1.5, faith: 1.2 },
  yara: { work: 1.4, rest: 1.3, home: 0.5 },
};
export const NEEDS = {
  home: 'A home',
  work: 'Work and income',
  cost: 'Affordable living',
  health: 'Health',
  learn: 'Learning',
  reach: 'Getting around',
  faith: 'Belief and belonging',
  rest: 'Rest and beauty',
  more: 'A better life',
};

export const PARTNERS = {
  maluwa: { name: 'Maluwa', good: 'timber', price: 62, sizes: [6, 12, 20], wants: ['access', 'bricks'], trust: 55 },
  norrhaven: {
    name: 'Norrhaven',
    good: 'timber',
    price: 84,
    sizes: [6, 12, 20],
    wants: ['cloth', 'bricks', 'access'],
    trust: 50,
  },
  haelin: {
    name: 'Haelin',
    good: 'machines',
    price: 620,
    sizes: [1, 2, 3],
    wants: ['bricks', 'cloth', 'access'],
    trust: 45,
  },
  umbeya: {
    name: 'Umbeya',
    good: 'food',
    price: 7,
    sizes: [120, 240, 400],
    wants: ['bricks', 'cloth', 'access'],
    trust: 60,
  },
};
export const RIVAL = 'Port Varra';
export const WANTS = {
  access: 'It needs buyers for its cheap cloth.',
  cloth: 'It wants good cloth and pays well for it.',
  bricks: 'It is building and needs bricks.',
};
// The open market sells to anyone, without a deal and without questions. It is dearer than any partner, and buying a lot at once drives the price up. heat: how much each unit does so.
export const OPEN = {
  timber: { price: 126, heat: 0.007, sizes: [10, 20, 40], label: 'Open market timber' },
  machines: { price: 980, heat: 0.04, sizes: [1, 2, 4], label: 'Open market machines' },
  bricks: { price: 140, heat: 0.005, sizes: [15, 30, 60], label: 'Open market bricks' },
  // Finished goods follow the world price of the day. A town buys them for its deals, or to wait for a better price.
  fish: { price: 78, heat: 0.004, sizes: [20, 40], label: 'Open market goods', world: true },
  furniture: { price: 185, heat: 0.008, sizes: [10, 20], label: 'Open market goods', world: true },
  engines: { price: 460, heat: 0.02, sizes: [4, 8], label: 'Open market goods', world: true },
  appliances: { price: 120, heat: 0.006, sizes: [10, 30], label: 'Open market goods', world: true },
  tea: { price: 22, heat: 0.0015, sizes: [40, 80], label: 'Open market tea', plan: true },
  coal: { price: 2.8, heat: 0.00002, sizes: [100, 200], label: 'Open market coal' },
  cloth: { price: 9, heat: 0.0008, sizes: [100, 200, 400], label: 'Open market cloth', world: true, plan: true },
};
const SHIP = 4; // weeks until an open market order arrives
export const AMOUNT = { cloth: 60, bricks: 28, fish: 40, furniture: 20, engines: 8, appliances: 30 };
/** What a unit costs today. Prices move, and a partner who knows you depend on it asks for more. */
export const quote = (S, who, good = S.sells[who][0]) => {
  const v = CAN[who][good] * S.quote[who] * (1 + 0.12 * S.depend[who]);
  return v < 20 ? R(v * 10) / 10 : R(v);
};

const PUBLIC_START = [
  ['harbour', 'harbour'],
  ['mill', 'harbour'],
  ['shop', 'harbour'],
  ['hall', 'old'],
  ['school', 'old'],
  ['clinic', 'old'],
  ['shop', 'old'],
  ['shop', 'old'],
  ['shop', 'old'],
  ['kiln', 'quarry'],
  ['farm', 'quarry'],
  ['farm', 'quarry'],
  ['farm', 'quarry'],
  ['shop', 'quarry'],
];
const COTTAGES = { harbour: 26, old: 33, quarry: 19 };

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  R = Math.round,
  sum = (a, f) => a.reduce((t, x) => t + f(x), 0);

/** Draws when nature strikes in the coming term. The years are cut into equal slices, so disasters never pile up. */
export function fate(S) {
  const more = PACE[S.pace].more,
    list = ['flood', 'drought', 'fever', 'war'];
  if (more > 0) list.push('flood', 'drought');
  if (more < 0) list.splice(1 + Math.floor(next(S) * 3), 1);
  for (let i = list.length - 1; i; i--) {
    const j = Math.floor(next(S) * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  const from = (S.term - 1) * TERM + 64,
    slice = (TERM - 64 - 24) / list.length;
  S.plan = list.map((id, i) => ({ id, w: Math.floor(from + slice * (i + 0.15 + next(S) * 0.7)) }));
}
/** A plot of the town as the rules know it. New land stays closed until the player opens it, and `as` says what it is for. */
export const plotOf = b => ({ id: b.id, kind: b.taken || b.land ? 'taken' : b.kind, d: b.district, on: 0, low: b.y < 2.3, ...(b.land && { land: true, as: b.kind }) });
/** Warnings the player can see now, with the weeks that are left */
export const signs = S =>
  S.plan
    .filter(e => e.w - S.week <= PACE[S.pace].lead && e.id !== 'war' && !(e.id === 'flood' && S.dredged))
    .map(e => ({ id: e.id, left: Math.max(0, e.w - S.week) }));
export function newGame(town, seed, pace = 'normal', side = 'market') {
  const S = {
    v: VERSION,
    side,
    pace,
    term: 1,
    lastAsk: -99,
    seed,
    rng: seed | 0,
    week: 0,
    over: null,
    past: [],
    money: {
      state: 52000,
      mill: 16000,
      kiln: 12000,
      farm: 5000,
      shop: 6000,
      build: 9000,
      port: 6000,
      owners: 9000,
      abroad: 0,
      cannery: 0,
      furniture: 0,
      engines: 0,
      appliances: 0,
    },
    goods: { food: 900, timber: 24, bricks: 120, cloth: 500, machines: 0, fish: 0, furniture: 0, engines: 0, appliances: 0, tea: 0, coal: 0 },
    folk: { arrived: 0, left: 0, dead: 0, start: 0 },
    groups: PEOPLE.map(p => ({ id: p.id, n: p.n, out: 0, moved: 0, trust: 50, was: 50 })),
    policy: { tax: 20, tariff: 60, upkeep: 100, dole: 50, pension: 100, bread: 0, duty: 10, wealth: 0, dept: false },
    promised: null,
    mill: { jobs: 82, cap: 82, level: 0, modern: false, skill: 1, share: 0.1, price: 10, need: 420 },
    kiln: { jobs: 52 },
    port: { jobs: 44, traffic: 0 },
    build: { jobs: 38, work: 0 },
    world: 1,
    rent: { harbour: 8, old: 8, quarry: 10 },
    price: { cloth: 10, food: 8, ownFood: 1 },
    wage: { ...RULES.wage },
    wants: Object.fromEntries(Object.entries(PARTNERS).map(([k, p]) => [k, p.wants[0]])),
    quote: Object.fromEntries(Object.keys(PARTNERS).map(k => [k, 1])),
    depend: Object.fromEntries(Object.keys(PARTNERS).map(k => [k, 0])),
    shut: {},
    strike: null,
    dump: 0,
    aid: 0,
    relief: false,
    stake: false,
    dredged: false,
    quarantine: 0,
    fever: 0,
    doctors: 0,
    drought: 0,
    water: 0,
    rival: { life: 44, taken: {} },
    loans: [],
    credit: 60,
    missed: 0,
    frozen: 0,
    pledged: false,
    ask: null,
    asks: {},
    nextAsk: PACE[pace].first,
    plan: [],
    bridge: { open: false, cond: 100, quality: 1, shut: 0, said: 0 },
    roads: 88,
    roadShut: 0,
    thin: 0,
    ferry2: false,
    tram: false,
    clean: false,
    ward: 0,
    hard: 0,
    firms: [],
    burnt: {},
    orders: [],
    heat: { timber: 1, machines: 1, bricks: 1, tea: 1, coal: 1 },
    ...markets(),
    lots: [],
    projects: [],
    deals: [],
    trust: Object.fromEntries(Object.entries(PARTNERS).map(([k, p]) => [k, p.trust])),
    news: [],
    log: [],
    year: null,
    ledger: null,
    stat: { flows: {} },
    hist: [],
    seq: 1,
    told: {},
    asked: false,
    part: 1,
  };
  for (const g of S.groups) S.money[g.id] = g.n * 40;
  // Buildings stand on lots that the town generator reserved
  S.lots = town.lots.map(plotOf);
  for (const [k, d] of PUBLIC_START) S.lots.find(l => l.kind === k && l.d === d && !l.on).on = 1;
  for (const d of Object.keys(COTTAGES))
    S.lots
      .filter(l => l.kind === 'cottage' && l.d === d)
      .slice(0, COTTAGES[d])
      .forEach(l => (l.on = 1));
  if (side === 'plan') setupPlan(S);
  else setupCapital(S);
  setupTrade(S);
  applyStart(S, Object.keys(STARTS)[Math.abs(seed | 0) % 4]);
  fate(S);
  S.folk.start = sum(S.groups, g => g.n);
  setupPeople(S);
  E.setupLearning(S);
  setupWants(S);
  setupArrivals(S);
  S.total = total(S);
  S.stock = { ...S.goods };
  S.made = zero();
  S.used = zero();
  measure(S);
  for (const g of S.groups) g.trust = g.was = R(g.mood * 0.9 - 7);
  Firm.setupFirms(S);
  setupFoe(S);
  say(
    S,
    side === 'plan'
      ? 'Welcome to Port Selwa. The party congress decides about you in eight years.'
      : 'Welcome to Port Selwa. The council votes on you in eight years.',
    'note',
  );
  return S;
}
/** What the player calls the town. The core checks a new name, and a changed file cannot bring in HTML. */
export const townName = S => String(S.name || 'Port Selwa').replace(/[<>&"`]/g, '').slice(0, 40);
const markets = () => ({
  px: Object.fromEntries(Object.keys(PRODUCTS).map(g => [g, { d: 1, bust: 0, boom: 0, h: [1] }])),
  sell: { cloth: false, fish: true, furniture: true, engines: true, appliances: true },
});
/** Games saved by an earlier version get what has been added since */
export function migrate(S) {
  setupTrade(S);
  S.side ??= 'market';
  setupPeople(S);
  E.setupLearning(S);
  S.past ??= [];
  S.doctors ??= 0;
  if (S.side === 'plan') {
    S.fx ??= 10000;
    S.wear ??= { farm: 85, mill: 85, kiln: 85 };
    S.jam ??= {};
    S.cold ??= 0;
    S.bricksOut ??= 0;
    S.shelf ??= {};
    S.landed ??= S.policy.grain;
    S.policy.treats ??= 0;
    S.policy.home ??= 0;
    S.policy.spirits ??= 8;
    S.part ??= 1;
    S.shift.service ??= 0;
    S.shift.appliances ??= 0;
    S.target.appliances ??= 100;
    if (!Number.isFinite(S.party)) S.party = 56; // saves without that target lost the mood of the party
  } else setupCapital(S);
  S.part ??= 1;
  S.stat.mark ??= { ...S.stat.flows };
  S.policy.wealth ??= 0;
  S.policy.patrol ??= 0;
  S.policy.oldplaces ??= 0; // places in state-run homes for the old, and the part of the pension that residents pay
  S.policy.oldshare ??= 60;
  if (S.side === 'plan') S.policy.allot ??= 0; // who gets a home: 0 closest to work, 1 longest wait, 2 officials first
  for (const g of S.groups) if (g.moved > g.n - g.out) g.moved = Math.max(0, g.n - g.out); // games from before 28 December, evening, could count one too many
  S.centre ??= { harbour: 0, old: 0, quarry: 0 };
  if (S.side !== 'plan') S.policy.jobs ??= 0;
  S.orders ??= [];
  S.heat ??= { timber: 1, machines: 1, bricks: 1 };
  S.heat.tea ??= 1;
  S.heat.coal ??= 1;
  if (!S.px) Object.assign(S, markets());
  S.px.appliances ??= markets().px.appliances;
  S.sell.appliances ??= true;
  S.money.appliances ??= 0;
  setupWants(S);
  setupArrivals(S);
  S.policy.duty ??= 10;
  S.policy.bread ??= 0;
  for (const f of S.firms) {
    f.born ??= S.week;
    f.rest ??= 0;
  }
  if (S.goods.coal == null) S.goods.coal = S.stock.coal = Grid.FIRST * S.power; // stations of older games find a full store
  for (const g in GOODS) for (const k of ['goods', 'stock', 'made', 'used']) S[k][g] ??= 0;
  Firm.setupFirms(S);
  setupFoe(S);
  return S;
}
const zero = () => ({ food: 0, timber: 0, bricks: 0, cloth: 0, machines: 0, fish: 0, furniture: 0, engines: 0, appliances: 0, tea: 0, coal: 0 });
const total = S => sum(Object.values(S.money), x => x);
export const person = id => PEOPLE.find(p => p.id === id);
export const date = w => ({
  year: Math.floor(w / YEAR) + 1,
  season: ['Spring', 'Summer', 'Autumn', 'Winter'][Math.floor((w % YEAR) / 12)],
});
export function say(S, text, tone = 'note', id) {
  S.news.unshift({ w: S.week, text: named(S, text), tone, id: id || null });
  if (S.news.length > 40) S.news.pop();
}

/** The planned side keeps count of the money other countries accept: earned by exports and loans, spent on imports */
function foreign(S, from, to, a, why) {
  if (from === 'abroad') S.fx += R(a * (FOREIGN[why] ?? 1));
  else if (to === 'abroad' && (from === 'state' || from === 'build'))
    S.fx -= R(a * (from === 'build' ? 0.35 : (FOREIGN[why] ?? 1)));
}
/** The only way money moves. */
export function pay(S, from, to, amount, why) {
  const a = R(amount);
  if (!(a > 0)) return 0;
  S.money[from] -= a;
  S.money[to] += a;
  if (S.fx != null) foreign(S, from, to, a, why);
  if (why && (from === 'state' || to === 'state'))
    S.stat.flows[why] = (S.stat.flows[why] || 0) + (to === 'state' ? a : -a);
  return a;
}
export const make = (S, g, n) => {
    S.goods[g] += n;
    S.made[g] += n;
  },
  use = (S, g, n) => {
    const k = Math.min(n, S.goods[g]);
    S.goods[g] -= k;
    S.used[g] += k;
    return k;
  };
/** Totals that must never change by themselves. An error here stops every test at once. */
export function audit(S) {
  const e = [];
  if (total(S) !== S.total) e.push(`money off by ${total(S) - S.total}`);
  for (const g in GOODS) {
    if (S.goods[g] !== S.stock[g] + S.made[g] - S.used[g]) e.push(`${g} off`);
    if (S.goods[g] < 0) e.push(`${g} below zero`);
  }
  e.push(...countPeople(S));
  for (const [k, v] of Object.entries(S.money))
    if (!Number.isInteger(v)) e.push(`${k} not whole`);
    else if (v < 0 && !['state', 'abroad', 'bank'].includes(k)) e.push(`${k} below zero`);
  for (const g of S.groups) if (g.out < 0 || g.moved < 0 || g.out + g.moved > g.n) e.push(`${g.id} jobs do not add up`);
  return e;
}
export const count = (S, kind, d) =>
  sum(S.lots, l => (l.kind === kind && l.on && (!d || l.d === d) ? 1 + (l.up || 0) : 0));
/** Emergency homes that stand now, in one district or in all of them */
const camps = (S, d) => sum(Object.keys(DISTRICTS), k => (S.camp?.[k] > 0 && (!d || d === k) ? CAMP.homes : 0));
export const homes = (S, d) =>
  count(S, 'cottage', d) * RULES.perHome + count(S, 'flats', d) * RULES.perFlats + camps(S, d);
const at = (S, d) => sum(S.groups, g => (person(g.id).home === d ? g.n : 0)),
  all = S => sum(S.groups, g => g.n);
export const linked = S => S.bridge.open && !S.bridge.shut;

// ---------- Needs. Each returns its losses, and the reason shown to the player is simply the largest one. ----------
export function income(S, g) {
  const w = person(g.id).work;
  if (S.side === 'plan') return S.pay[g.id];
  return w === 'pension' ? 29 * (0.4 + (0.6 * S.policy.pension) / 100) : w === 'owner' ? 90 : S.wage[w];
}
export function needs(S, g) {
  const p = person(g.id),
    d = p.home,
    side = d === 'quarry' ? 'east' : 'west',
    cut = !linked(S),
    out = {},
    L = (k, why, loss, v) => {
      if (loss > 0.5) (out[k] ??= []).push({ why, loss: Math.min(loss, 1000), v }); // without any income a price is infinitely dear
    };
  const planned = S.side === 'plan',
    // grown children who wait for a home of their own count as well, two to a household
    living = at(S, d) + R(((S.young / 2) * at(S, d)) / all(S)),
    cap = homes(S, d),
    short = Math.max(0, living - cap),
    net = income(S, g) * (1 - (planned ? 0 : S.policy.tax / 100)),
    idle = g.out / g.n;
  if (p.work !== 'owner' || (planned && false)) {
    L('home', planned ? 'list' : 'crowded', Math.min(75, (short / living) * 230), { short, d, cap, living, fresh: newcomers(S) });
    // Emergency homes are better than none, and worse than a real one
    L('home', 'tents', (clamp(living - cap + camps(S, d), 0, camps(S, d)) / living) * 90, { d, left: S.camp[d] });
    L('home', 'rent', Math.max(0, S.rent[d] / net - 0.22) * 170, { rent: S.rent[d], d });
  }
  if (planned) planNeeds(S, g, L, net);
  else {
    if (p.work === 'pension') L('work', 'pension', clamp(18 + (100 - S.policy.pension) * 0.5, 0, 60), {});
    else if (p.work === 'owner')
      L('work', 'profit', S.money.mill < 9000 ? 45 : S.mill.jobs < S.mill.cap * 0.6 ? 25 : 0, {});
    else {
      L('work', 'idle', idle * 105 + (idle > 0.02 ? 8 : 0), {
        out: g.out,
        n: g.n,
        at: p.work,
        cut,
        share: S.mill.share,
        modern: S.mill.modern,
      });
      if (p.work === 'farm') L('work', 'cheapfood', (1 - S.price.ownFood) * 90, {});
    }
    if (S.broke) L('work', 'broke', (p.work === 'pension' || p.work === 'state' ? 90 : 44) * (1 - S.part), {});
    if (S.strike && p.work === S.strike.at) L('work', 'strike', 40, { left: S.strike.left });
    L('work', 'tax', Math.max(0, S.policy.tax - 16) * 1.4, { tax: S.policy.tax });
    const meal = ((S.price.food * eats(g)) / g.n) * (1 - S.policy.bread / 100),
      pays = net * (1 - idle) + ((income(S, g) * S.policy.dole) / 100) * idle;
    L('cost', 'cloth', Math.max(0, (S.price.cloth * 0.9) / pays - 0.14) * 210, {
      price: S.price.cloth,
      tariff: S.policy.tariff,
      jobs: S.mill.jobs,
      modern: S.mill.modern,
    });
    L('cost', 'food', Math.max(0, meal / pays - 0.14) * 210, { price: meal });
    capitalNeeds(S, g, L);
    if (p.work !== 'owner') L('cost', 'dear', Math.max(0, S.policy.tarGoods - 20) * 0.32, { t: S.policy.tarGoods });
    const gap = gini(S);
    if (p.work !== 'owner') L('faith', 'unfair', Math.max(0, gap - 0.3) * 110, { gap: R(gap * 100) });
    else if (S.policy.wealth) L('work', 'wealthtax', S.policy.wealth * 0.9, { rate: S.policy.wealth });
  }
  for (const [k, kind, why] of [
    ['health', 'clinic', 'noclinic'],
    ['learn', 'school', 'noschool'],
  ]) {
    const tent = kind === 'clinic' && S.ward ? 1 : 0,
      here = count(S, kind, 'quarry') + tent,
      west = count(S, kind) - here + 2 * tent,
      r = RULES.serves[kind];
    // A clinic serves households, a school serves children of school age
    const need = east =>
      kind === 'school'
        ? Math.max(
            1,
            pupils(S, h => east == null || (person(h.id).home === 'quarry') === east),
          )
        : east == null
          ? all(S)
          : east
            ? at(S, 'quarry')
            : all(S) - at(S, 'quarry');
    const mine = cut
      ? ((side === 'east' ? here : west) * r) / need(side === 'east')
      : ((count(S, kind) + tent) * r) / need();
    if (cut && side === 'east' && !here) L(k, why + 'far', S.ferry2 ? 32 : 62, { d });
    else if (kind === 'clinic' || kidsOf(g))
      L(k, why, Math.max(0, 1 - mine) * 90, { d, serve: R(Math.min(1, mine) * 100), fresh: newcomers(S) });
    if (kind === 'school' && kidsOf(g) && S.learn) E.learnNeeds(S, g, L);
  }
  if (S.fever) L('health', 'fever', Math.min(45, S.fever * 3), {});
  if (cut)
    L('reach', S.bridge.open ? 'bridgeshut' : 'ferry', (side === 'east' ? 62 : 14) * (S.ferry2 ? 0.42 : 1), {
      two: S.ferry2,
    });
  else if (!S.tram) L('reach', 'far', (side === 'east' ? 18 : 9) * (1 - 0.6 * (S.life.drive || 0)), {});
  L('reach', 'roads', Math.max(0, 85 - S.roads) * 1.1, { roads: R(S.roads) });
  if (S.roadShut) L('reach', 'roadshut', 25, {});
  L('faith', 'nohall', Math.max(0, 1 - (count(S, 'hall') * RULES.serves.hall) / all(S)) * 95, {});
  const green = count(S, 'park', d);
  L('rest', green ? 'fullpark' : 'nopark', Math.max(0, 1 - (green * PARK) / living) * 36, { d, living, room: green * PARK, fresh: newcomers(S) });
  wantNeeds(S, g, L);
  if (d === 'quarry' && !S.clean) L('rest', 'smoke', 14, {});
  if (S.power && !S.clean && d === Grid.smokeAt(S)) L('rest', 'coalsmoke', Grid.smoke(S), {});
  if (d === 'harbour' && !S.clean && S.firms.some(f => f.k === 'cannery' && f.hands)) L('rest', 'smell', 16, {});
  const res = Object.keys(NEEDS).map(k => {
    const parts = (out[k] || []).sort((a, b) => b.loss - a.loss),
      v = clamp(100 - sum(parts, x => x.loss), 0, 100),
      c = k === 'more' ? weight(S, g) : CARE[g.id][k] || 1;
    return { k, v, c, parts, pain: (100 - v) * c };
  });
  const mood = clamp(
    100 - (0.62 * sum(res, r => r.pain)) / sum(res, r => r.c) - (0.36 * Math.max(...res.map(r => r.pain))) / 1.4,
    0,
    100,
  );
  return { list: res, mood };
}
/** Inequality: 0 means everyone has the same, 1 means one household has all. Counts a year of pay and what has been saved. */
export function gini(S) {
  const own = S.groups
      .map(g => [g.n, 48 * income(S, g) * (1 - (g.out / g.n) * (1 - S.policy.dole / 100)) + (2 * S.money[g.id]) / g.n])
      .sort((a, b) => a[1] - b[1]),
    n = sum(own, o => o[0]),
    all = sum(own, o => o[0] * o[1]);
  let below = 0,
    area = 0;
  for (const [k, v] of own) {
    area += k * (2 * below + k * v);
    below += k * v;
  }
  return clamp(1 - area / (n * all), 0, 1);
}
export function measure(S) {
  for (const g of S.groups) g.mood = needs(S, g).mood;
}
export const worst = (S, g) =>
  needs(S, g)
    .list.filter(r => r.parts.length)
    .sort((a, b) => b.pain - a.pain);

export const DOCTOR_TEXT = 'Bring in doctors from abroad for 2,500, and end the fever sooner',
  doctorsHelp = T => {
    T.fever = Math.max(0, T.fever - DOCTORS.weeks);
  };
/** Try a change on a copy and measure the same needs again. Every "what would help" number comes from here. */
export const whatIf = (S, g, change) => R(gainOf(S, g, change));
/** The same, not rounded */
function gainOf(S, g, change) {
  const T = structuredClone(S),
    h = T.groups.find(x => x.id === g.id),
    before = needs(T, h).mood;
  change(T);
  return needs(T, h).mood - before;
}
/** A fever burns out by itself, and twice as fast once the sick are kept apart in a ward */
export function feverWeek(S) {
  S.fever = Math.max(0, S.fever - (S.ward ? 2 : 1));
  if (S.doctors > 0) S.doctors--;
}
/** Doctors from abroad: dear and quick. They shorten a fever by six weeks and stay for eight. */
export const DOCTORS = { cost: 2500, weeks: 6, stay: 8 };
export const noDoctors = S =>
  !S.fever
    ? 'Nobody is ill with fever now.'
    : S.doctors > 0
      ? `The doctors are already here, for ${S.doctors} more weeks.`
      : S.money.state < DOCTORS.cost
        ? `This costs ${DOCTORS.cost.toLocaleString('en')}, and the town does not have it.`
        : null;
/** The building a project works on, by the number of its lot. The power station has only one place. */
export const siteOf = (S, p) => (typeof p.lot === 'number' ? p.lot : ['power', 'turbines'].includes(p.plan) ? (S.lots.find(l => l.kind === 'station')?.id ?? null) : null);
/** What a finished project changes. The builders, the previews and the test players all use this one place. */
export function finished(T, plan, d, lot) {
  if (plan === 'bridge') Object.assign(T.bridge, { open: true, shut: 0 });
  else if (plan === 'looms') {
    T.mill.modern = true;
    T.mill.level++;
    if (T.wear) T.wear.mill = Math.min(100, T.wear.mill + 40);
  } else if (plan === 'dredge') T.dredged = true;
  else if (plan === 'ferry') T.ferry2 = true;
  else if (plan === 'roads') {
    T.roads = Math.max(T.roads, 94);
    T.roadShut = 0;
  } else if (plan === 'tram') T.tram = true;
  else if (plan === 'clean') T.clean = true;
  else if (plan === 'ward') T.ward = 48;
  else if (plan === 'camp') T.camp[d] = CAMP.weeks;
  else if (plan === 'centre') (T.centre ??= {})[d] = 1;
  else if (plan === 'tramline') (T.lines ??= {})[d] = 1;
  else if (plan === 'power') {
    T.power++;
    make(T, 'coal', Grid.FIRST); // the first coal is part of the price
    const l = T.lots.find(l => l.kind === 'station');
    if (l) {
      if (l.on) l.up = (l.up || 0) + 1;
      else l.on = Math.max(1, T.week);
    }
  }
  else if (plan === 'turbines') T.turbines++;
  else if (plan === 'streets') {
    T.paved = true;
    T.roads = Math.max(T.roads, 90);
  } else {
    const l = T.lots.find(l => l.id === lot);
    if (l) {
      if (l.on) l.up = (l.up || 0) + 1;
      else l.on = Math.max(1, T.week);
    }
  }
}
export const preview = (plan, d) => T => {
    T.projects = T.projects.filter(p => p.plan !== plan);
    finished(T, plan, d, site(T, plan, d));
    if (plan === 'flats') T.rent[d] = Math.max(8, T.rent[d] - 3);
  },
  plus = preview;
export function remedies(S, g, only) {
  const p = person(g.id),
    d = p.home,
    o = [],
    add = (id, text, go, f, slow) => {
      const x = f ? gainOf(S, g, f) : 0;
      // a gain too small for a whole point still helps, so it stays on the list
      o.push({ id, text, go, gain: R(x), slow: slow || (x > 0.1 && x < 0.5 ? 'A small step' : undefined) });
    };
  const lessTax = () => {
    if (p.work === 'pension') {
      if (S.policy.pension < 150)
        add('pension', 'Raise the pensions', ['budget', 'pension'], T => {
          T.policy.pension = Math.min(150, T.policy.pension + 30);
        });
    }
    if (S.policy.tax > 10)
      add('tax', 'Lower the income tax, so more is left', ['budget', 'tax'], T => {
        T.policy.tax = Math.max(10, T.policy.tax - 4);
      });
  };
  if (S.side === 'plan') planRemedies(S, g, add, only, { preview, plus: preview });
  else
    for (const n of only ? worst(S, g).filter(n => n.k === only) : worst(S, g).slice(0, 4))
      for (const x of n.parts)
        switch (x.why) {
          case 'bigshop':
          case 'squeeze':
          case 'tight':
          case 'bust':
          case 'land':
          case 'suit':
            capitalRemedies(S, x, add);
            break;
          case 'crowded':
          case 'rent':
            add('flats', `Fund flats in ${DISTRICTS[d]}`, ['build', 'flats', d], plus('flats', d), true);
            if (x.why === 'rent') lessTax();
            break;
          case 'pension':
            add('pension', 'Raise the pensions', ['budget', 'pension'], T => {
              T.policy.pension = Math.min(150, T.policy.pension + 30);
            });
            break;
          case 'idle':
            if (p.work === 'kiln')
              add('bridge', 'Fund the bridge, so the bricks can leave the hill', ['build', 'bridge'], T => {
                T.bridge.open = true;
                T.bridge.shut = 0;
                const h = T.groups.find(q => q.id === g.id);
                h.out = 0;
              });
            if (p.work === 'mill') {
              if (S.policy.tariff < 60) add('tariff', 'Raise the cloth tariff again', ['budget', 'tariff'], null, true);
              if (S.mill.level < 3)
                add('looms', 'Fund new looms, so the mill can compete', ['build', 'looms'], null, true);
            }
            if (p.work === 'build')
              add('anything', 'Give building work to a local crew', ['build'], T => {
                T.groups.find(q => q.id === g.id).out = 0;
              });
            if (p.work === 'port') add('deal', 'Sign a trade deal, so more ships come', ['trade'], null, true);
            if (S.firms.some(f => f.mood < 48))
              add('orders', 'Sign a trade deal for factory goods, so the firms dare to hire', ['trade'], null, true);
            if (p.work !== 'build')
              add('industry', 'Invite a new industry that hires them', ['build', 'industry'], null, true);
            if (p.work !== 'build' && !count(S, 'vocational'))
              add(
                'vocational',
                'Fund a vocational school, so people can change trades',
                ['build', 'vocational'],
                null,
                true,
              );
            add('dole', 'Raise jobless pay', ['budget', 'dole'], T => {
              T.policy.dole = 80;
            });
            break;
          case 'broke':
            add('taxup', 'Raise the tax or stop a project, until the town can pay again', ['budget', 'tax'], T => {
              T.broke = false;
              T.part = 1;
              T.policy.tax = Math.min(34, T.policy.tax + 4);
            });
            add('loan', 'Borrow, and give the town time to breathe', ['budget', 'loan'], T => {
              T.broke = false;
              T.part = 1;
            });
            break;
          case 'strike':
            add('settle', 'Settle the strike: give them the raise', ['act', 'settle'], T => {
              T.strike = null;
            });
            break;
          case 'crowdedclass':
          case 'untaught':
          case 'nodegree':
            E.learnRemedies(S, x, add, d, plus('school', d));
            break;
          case 'fever':
            add(
              'ward',
              'Set up a fever ward in the festival hall, ready within weeks',
              ['build', 'ward'],
              T => {
                preview('ward')(T);
                T.fever = R(T.fever / 2);
              },
              'Halves the fever',
            );
            add('doctors', DOCTOR_TEXT, ['act', 'doctors'], doctorsHelp, 'Works at once');
            add('clinic', `Fund a clinic in ${DISTRICTS[d]}`, ['build', 'clinic', d], plus('clinic', d));
            break;
          case 'profit':
            if (S.mill.level < 6)
              add('looms', 'Fund new looms, so the mill can compete', ['build', 'looms'], null, true);
            if (S.policy.tariff < 60) add('tariff', 'Raise the cloth tariff again', ['budget', 'tariff'], null, true);
            add('clothdeal', 'Sell cloth abroad', ['trade'], null, true);
            break;
          case 'dear':
            add(
              'tarGoods',
              'Lower the tariff on factory goods',
              ['budget', 'tarGoods'],
              T => {
                T.policy.tarGoods = 10;
              },
              true,
            );
            break;
          case 'cheapfood':
            if (S.policy.tarFood < 40)
              add('tarFood', 'Raise the grain tariff, so farmers earn more', ['budget', 'tarFood'], T => {
                T.price.ownFood = Math.min(1.1, T.price.ownFood + 0.12);
              });
            add('lessfood', 'Buy less grain abroad', ['trade', 'umbeya'], T => {
              T.price.ownFood = 1;
            });
            lessTax();
            break;
          case 'tax':
            add(
              'tax',
              'Lower the income tax',
              ['budget', 'tax'],
              T => {
                T.policy.tax = Math.max(10, T.policy.tax - 4);
              },
              true,
            );
            break;
          case 'cloth':
            if (S.mill.level < 6)
              add('looms', 'Fund new looms, so cloth gets cheaper to make', ['build', 'looms'], null, true);
            if (S.policy.tariff > 20)
              add('tariffdown', 'Lower the cloth tariff (the mill will feel it)', ['budget', 'tariff'], T => {
                T.price.cloth = Math.min(T.price.cloth, 7.4);
              });
            lessTax();
            break;
          case 'food':
            if (!S.deals.some(d => d.good === 'food'))
              add(
                'fooddeal',
                `Buy cheaper food from ${PARTNERS[sellers(S, 'food')[0] || 'umbeya'].name}`,
                ['trade', sellers(S, 'food')[0] || 'umbeya'],
                T => {
                  T.price.food = 7;
                },
              );
            if (S.policy.tarFood > 5)
              add('tarFoodDown', 'Lower the grain tariff (farmers will feel it)', ['budget', 'tarFood'], T => {
                T.price.food -= S.policy.tarFood * 0.04;
              });
            if (S.policy.bread < 50)
              add('bread', 'Pay part of everyone’s bread', ['budget', 'bread'], T => {
                T.policy.bread = Math.min(50, T.policy.bread + 20);
              });
            lessTax();
            break;
          case 'noclinic':
          case 'noclinicfar':
          case 'noschool':
          case 'noschoolfar': {
            const k = x.why.startsWith('noclinic') ? 'clinic' : 'school';
            add(k, `Fund a ${k === 'school' ? 'primary school' : k} in ${DISTRICTS[d]}`, ['build', k, d], plus(k, d));
            if (x.why.endsWith('far') && !S.bridge.open)
              add('bridge', 'Fund the bridge, so the other bank is close', ['build', 'bridge'], T => {
                T.bridge.open = true;
                T.bridge.shut = 0;
              });
            break;
          }
          case 'ferry':
            add('bridge', 'Fund the bridge over the river', ['build', 'bridge'], plus('bridge'), true);
            add('ferry', 'Fund a second ferry, quick and cheap', ['build', 'ferry'], plus('ferry'));
            break;
          case 'far':
            add('tram', 'Fund a tram line over the bridge', ['build', 'tram'], plus('tram'));
            break;
          case 'unfair':
            add('wealth', 'Tax large fortunes and share the money out', ['budget', 'wealth'], T => {
              const y = T.money.yara;
              T.money.yara = R(y * 0.4);
              for (const h of T.groups) if (h.id !== 'yara') T.money[h.id] += R((y * 0.6 * h.n) / all(T));
            });
            break;
          case 'wealthtax':
            add('wealthless', 'Lower the tax on fortunes', ['budget', 'wealth'], T => {
              T.policy.wealth = 0;
            });
            break;
          case 'smoke':
          case 'coalsmoke':
          case 'smell':
            add('clean', 'Fund tall chimneys and drains', ['build', 'clean'], plus('clean'));
            break;
          case 'roads':
          case 'roadshut':
          case 'bridgeshut':
            if (x.why === 'bridgeshut')
              add('ferry', 'Fund a second ferry until the bridge is repaired', ['build', 'ferry'], plus('ferry'));
            else add('roads', 'Resurface the roads', ['build', 'roads'], plus('roads'));
            if (S.policy.upkeep < 130)
              add('upkeep', 'Spend more on upkeep', ['budget', 'upkeep'], T => {
                T.roads = 90;
                T.roadShut = 0;
                T.bridge.shut = 0;
              });
            break;
          case 'nohall':
            add('hall', 'Fund a second festival hall', ['build', 'hall'], plus('hall'));
            break;
          case 'nopark':
            add('park', `Fund a park in ${DISTRICTS[d]}`, ['build', 'park', d], plus('park', d));
            break;
        }
  // Wishes beyond the basics, and emergency homes, are answered the same way on both sides
  for (const n of worst(S, g).filter((n, i) => (only ? n.k === only : i < 4)))
    for (const x of n.parts) {
      if (n.k === 'more') wantRemedies(S, g, x, add, plus);
      else if (x.why === 'crowded' || x.why === 'list')
        add('camp', `Put up emergency homes in ${DISTRICTS[d]}`, ['build', 'camp', d], plus('camp', d), 'Ready in weeks, and gone in two years');
      else if (x.why === 'tents')
        add('flats', `${S.side === 'plan' ? 'Order' : 'Fund'} flats in ${DISTRICTS[d]}`, ['build', 'flats', d], plus('flats', d), true);
      else if (x.why === 'fullpark')
        add('park', `${S.side === 'plan' ? 'Order' : 'Fund'} a larger park in ${DISTRICTS[d]}`, ['build', 'park', d], plus('park', d));
    }
  const seen = new Set(),
    busy = x => S.projects.some(q => q.plan === x.go[1] && (!x.go[2] || q.d === x.go[2])),
    no = x =>
      x.go[0] === 'build' && PLANS[x.go[1]]
        ? block(S, x.go[1], x.go[2])
        : x.go[1] === 'doctors'
          ? noDoctors(S)
          : x.go[0] === 'trade' && S.shut[x.go[1]]
            ? 'Its harbour is closed to you now.'
            : null;
  // what can be done now comes first, and a remedy that is blocked says why
  return o
    .filter(x => !seen.has(x.id) && seen.add(x.id) && (x.gain > 0 || x.slow))
    .map(x => {
      const b = x.go[0] === 'build' && busy(x);
      return { ...x, busy: b, no: b ? null : no(x) };
    })
    .sort((a, b) => !!a.no - !!b.no || (b.gain || 0.5) - (a.gain || 0.5))
    .slice(0, 5);
}

// ---------- One week ----------
export function step(S) {
  if (S.over) return S;
  govern(S);
  if (S.side === 'plan') return stepPlan(S);
  S.week++;
  const n = all(S),
    P = S.policy,
    tax = P.tax / 100;
  const wages = (from, g, hands, wage, why) => {
    // pays what the employer can afford; tax goes to the town
    const w = hands * wage,
      a = from === 'state' ? w : Math.min(w, Math.max(0, S.money[from])),
      t = R(a * tax);
    pay(S, from, g.id, a - t, why);
    if (from !== 'state') pay(S, from, 'state', t, 'Income tax');
    return a === w;
  };
  const grp = id => S.groups.find(g => g.id === id),
    at2 = w => S.groups.filter(g => person(g.id).work === w);

  // Trade by ship, once a month
  let traffic = 0;
  events(S);
  market(S);
  worldPrices(S);
  if (S.week % 4 === 0 && !S.quarantine) traffic += ships(S);
  for (const k of ['dump', 'aid', 'quarantine', 'drought', 'water', 'ward']) if (S[k] > 0) S[k]--;
  feverWeek(S);
  for (const k in S.shut)
    if (--S.shut[k] <= 0) {
      delete S.shut[k];
      say(S, `${PARTNERS[k].name} trades again.`, 'good');
    }
  if (S.strike && --S.strike.left <= 0) {
    S.strike = null;
    say(S, 'The strike is over.', 'note');
  }

  // Cloth: the mill against the ships. Smaller mills cost more per piece, so losses feed on themselves.
  const M = S.mill,
    hands = M.cap;
  M.grip = clamp((M.grip || 0) + (M.jobs < 25 ? 0.004 : -0.002), 0, 0.45);
  // Foreign mills keep improving, about 5% a year, so a mill that stands still falls behind
  const year = S.week / YEAR,
    ahead = 1 / (1 + Math.max(0, year - 0.8) * 0.06);
  S.world = (1 + M.grip) * ahead * (S.dump ? 0.7 : 1);
  const crew = sum(at2('mill'), g => g.n - g.moved),
    size = M.jobs / hands,
    out =
      RULES.mill.out *
      (0.7 + 0.3 * size) *
      M.skill *
      E.reading(S) *
      (1 + (RULES.mill.gain - 1) * M.level * E.loomFit(S) * Grid.powered(S));
  const cost = (S.wage.mill / Math.max(1, out)) * 1.04 * (S.aid ? 0.84 : 1),
    abroad = RULES.mill.world * S.world * (1 + P.tariff / 100);
  const q = cost / abroad,
    q6 = q * q * q * q * q * q * RULES.mill.taste,
    share = clamp(q6 / (1 + q6), 0.03, 0.97);
  M.share += (share - M.share) * 0.12;
  M.price = cost;
  const mean = cost * (1 - M.share) + abroad * M.share;
  S.price.cloth += (mean * 1.12 * markup(S) - S.price.cloth) * 0.2;
  const demand = R(n * clamp(1.4 - S.price.cloth * 0.031, 0.5, 1.15)),
    foreign = Math.floor(demand * M.share),
    contract = R(sum(S.deals, d => (d.give === 'cloth' ? d.amount / 4 : 0))) + (S.sell.cloth ? PRODUCTS.cloth.norm : 0);
  const striking = S.strike && S.strike.at === 'mill',
    made = striking ? 0 : Math.floor(M.jobs * out);
  make(S, 'cloth', made);
  make(S, 'cloth', foreign);
  M.need = demand - foreign + contract + 14 + (S.goods.cloth < 500 ? 25 : S.goods.cloth > 1100 ? -30 : 0);
  if (S.bank.bust)
    M.need *= 1 - 0.14 * (S.bank.hit || 1); // nobody orders on credit in a crisis
  else if (S.side !== 'plan') M.need *= 1 - 0.08 * Math.min(1, squeeze(S));
  const wantJobs = clamp(
    Math.ceil(M.need / Math.max(1, out)),
    0,
    S.money.mill < 1500 ? Math.floor(M.jobs * 0.9) : Math.min(hands, crew),
  );
  M.jobs =
    M.jobs > wantJobs ? Math.max(wantJobs, M.jobs - Math.max(1, R(M.jobs * 0.045))) : Math.min(wantJobs, M.jobs + 1);
  if (S.side !== 'plan') Firm.millConfidence(S);
  if (S.aid) pay(S, 'state', 'mill', 260, 'Help for the mill');
  pay(S, 'mill', 'state', Math.min(S.money.mill, R(Grid.millWatts(S) * Grid.workShare(S) * Grid.PRICE)), 'Electric power sold');
  if (S.sell.cloth) traffic += exportSale(S, 'cloth', clamp(S.goods.cloth - 300, 0, PRODUCTS.cloth.norm));
  // How skilled the crew can become depends on training and on new ideas
  const top = 1 + (count(S, 'vocational') ? 0.12 * E.skillFit(S) : 0) + E.ideas(S);
  M.skill = clamp(
    M.skill + clamp(top - M.skill, -0.002, (M.jobs < 45 ? -0.0016 : 0.0008) + 0.0012 * E.training(S)),
    0.7,
    1.22,
  );
  // customers pay the shops, the shops pay the makers, the makers pay their people
  let clothCash = 0,
    foodCash = 0;
  const cloth = use(S, 'cloth', demand),
    mouths = sum(S.groups, eats),
    foodN = use(S, 'food', R(mouths));
  for (const g of S.groups) {
    const f = g.n / n;
    clothCash += pay(S, g.id, 'shop', Math.min(S.money[g.id], cloth * f * S.price.cloth));
    const bill = ((foodN * eats(g)) / mouths) * S.price.food,
      help = S.money.state > RULES.limitDebt ? ((bill * P.bread) / 100) * S.part : 0;
    if (help) pay(S, 'state', 'shop', help, 'Bread support');
    foodCash += pay(S, g.id, 'shop', Math.min(S.money[g.id], bill - help));
  }
  const duty = R((foreign * RULES.mill.world * S.world * P.tariff) / 100);
  pay(S, 'shop', 'abroad', Math.min(S.money.shop, foreign * RULES.mill.world * S.world));
  pay(S, 'shop', 'state', Math.min(S.money.shop, duty), 'Cloth tariff');
  pay(S, 'shop', 'mill', Math.min(S.money.shop, (cloth - Math.min(cloth, foreign)) * cost));
  traffic += foreign;

  // Food: local farms first, the rest by ship
  const farmers = grp('baraka'),
    harvest = R(farmers.n * RULES.food.farm * (S.drought ? 0.45 : 1));
  make(S, 'food', harvest);
  const cheap = S.deals.find(d => d.good === 'food'),
    eased = cheap ? Math.min(0.45, cheap.size / 4 / n) : 0;
  S.price.ownFood += (1 - eased * 0.75 + (P.tarFood - 10) * 0.006 - S.price.ownFood) * 0.06;
  const missing = Math.max(0, 1000 - S.goods.food);
  const buy = S.quarantine ? 0 : Math.min(missing, S.drought ? 260 : 160);
  if (buy) {
    make(S, 'food', buy);
    pay(S, 'shop', 'abroad', Math.min(S.money.shop, buy * RULES.food.abroad));
    pay(S, 'shop', 'state', Math.min(S.money.shop, (buy * RULES.food.abroad * P.tarFood) / 100), 'Grain tariff');
    traffic += buy;
  }
  if (S.goods.food > 2200) use(S, 'food', S.goods.food - 2200); // spoils
  S.price.food +=
    (RULES.food.price * (cheap ? 1 - eased * 0.5 : 1) +
      (S.goods.food < 300 ? 5 : 0) +
      (S.drought ? (cheap ? 2 : 5) : 0) +
      RULES.food.price * (markup(S) - 1 + (P.tarFood - 10) * 0.005) -
      S.price.food) *
    0.1;
  pay(S, 'shop', 'farm', Math.min(S.money.shop, harvest * 6.2 * S.price.ownFood));
  wages('farm', farmers, farmers.n - farmers.out - farmers.moved, RULES.wage.farm);
  if (S.money.farm > 5000) pay(S, 'farm', 'baraka', S.money.farm - 5000);

  // Bricks: without the bridge only the ferry carries them, so half the kiln stands still
  const B = RULES.brick,
    carry = linked(S) ? 60 : S.ferry2 ? 36 : B.ferry,
    crewK = sum(at2('kiln'), g => g.n - g.moved),
    wantK = clamp(R(carry / B.perHand), 0, Math.min(86, crewK));
  S.kiln.jobs += clamp(wantK - S.kiln.jobs, -4, 2);
  S.kiln.jobs = Math.min(S.kiln.jobs, crewK);
  const bricks = S.strike && S.strike.at === 'kiln' ? 0 : Math.floor(S.kiln.jobs * B.perHand);
  make(S, 'bricks', bricks);
  const spare = Math.max(0, S.goods.bricks - 170);
  if (spare) {
    use(S, 'bricks', spare);
    pay(S, 'abroad', 'kiln', spare * B.price);
    traffic += spare;
  }

  // Rent. Where homes are short, rents climb, and owners build cottages if there is timber.
  for (const d in DISTRICTS) {
    const short = Math.max(0, at(S, d) - homes(S, d)) / at(S, d);
    S.rent[d] +=
      (RULES.rent * (1 + Math.min(1.1, short * 3)) * (1 + Math.max(0, S.bank.land - 1) * 0.26) - S.rent[d]) * 0.03;
    for (const g of S.groups)
      if (person(g.id).home === d && g.id !== 'yara') pay(S, g.id, 'owners', Math.min(S.money[g.id], g.n * S.rent[d]));
    const lot = S.lots.find(l => l.kind === 'cottage' && l.d === d && !l.on),
      rising = S.lots.some(l => l.kind === 'cottage' && l.d === d && l.rise);
    if (
      short > 0.02 &&
      lot &&
      !rising &&
      S.money.owners > 4500 &&
      S.goods.timber >= 26 &&
      S.goods.bricks >= 30 &&
      S.week % 6 === 0
    ) {
      pay(S, 'owners', 'build', 1500);
      use(S, 'timber', 6);
      use(S, 'bricks', 9);
      pay(S, 'owners', 'state', 6 * 70, 'Timber sold');
      pay(S, 'owners', 'kiln', 9 * B.price);
      lot.rise = 10;
      S.build.work += 10 * 12;
    }
  }
  for (const l of S.lots)
    if (l.rise && --l.rise === 0) {
      delete l.rise;
      l.on = S.week;
    }
  if (S.money.owners > 7000) {
    const x = S.money.owners - 7000;
    pay(S, 'owners', 'yara', x * 0.35);
    pay(S, 'owners', 'abroad', x * 0.25);
    pay(S, 'owners', 'shop', x * 0.4);
  }

  // The harbour lives from traffic
  pay(S, 'abroad', 'port', S.quarantine ? 500 : (S.pledged ? 950 : 1250) + traffic * 8 + sum(S.deals, () => 260));
  S.port.traffic += (traffic - S.port.traffic) * 0.1;

  // Everyone's wages
  const share2 = (list, jobs) => {
    let left = clamp(
      jobs,
      0,
      sum(list, g => g.n - g.moved),
    );
    const tot = Math.max(
      1,
      sum(list, g => g.n - g.moved),
    );
    list.forEach((g, i) => {
      const own = g.n - g.moved,
        k = i === list.length - 1 ? Math.min(own, left) : Math.min(own, R((jobs * own) / tot));
      left -= k;
      g.out = own - k;
    });
  };
  share2(at2('mill'), M.jobs);
  share2(at2('kiln'), S.kiln.jobs);
  const wantPort = Math.floor((S.money.port - 3000) / RULES.wage.port + 6);
  S.port.jobs += clamp(clamp(wantPort, 20, 70) - S.port.jobs, -2, 1);
  share2(at2('port'), Math.min(S.port.jobs, 44));
  for (const g of S.groups) pay(S, g.id, 'build', Math.min(S.money[g.id], g.n * 2.2)); // repairs at home
  works(S);
  share2(at2('build'), S.build.jobs);
  for (const w of ['mill', 'kiln', 'port', 'build'])
    for (const g of at2(w)) if (!(S.strike && S.strike.at === w)) wages(w, g, g.n - g.out - g.moved, S.wage[w]);
  const shopers = grp('ines');
  wages('shop', shopers, shopers.n - shopers.moved - shopers.out, RULES.wage.shop);
  // Clinics and schools: families pay part of the cost, the town the rest. A town at its debt limit pays only half.
  // Near the debt limit it pays a smaller share week by week. It never jumps between half pay and full pay.
  const paid = (S.part += (clamp(1 + (S.money.state + 5000) / 6000, 0.4, 1) - S.part) * 0.3);
  S.broke = paid < 0.97;
  let fees = 0;
  for (const g of S.groups) fees += pay(S, g.id, 'shop', Math.min(S.money[g.id], g.n * 2.4));
  for (const g of at2('state')) {
    const w = g.n * RULES.wage.state * (1 - tax),
      part = Math.min(S.money.shop, fees / 2, w);
    pay(S, 'shop', g.id, part);
    pay(S, 'state', g.id, (w - R(part)) * paid, 'Clinics and schools');
  }
  pay(S, 'state', 'tomas', ((grp('tomas').n * 24 * P.pension) / 100) * paid, 'Pensions');
  for (const w of ['mill', 'kiln', 'port', 'build', 'shop'])
    if (S.money[w] > 15000) {
      const x = S.money[w] - 15000;
      pay(S, w, 'yara', x * (S.stake && w === 'mill' ? 0.1 : 0.3));
      pay(S, w, 'state', x * (S.relief && w === 'mill' ? 0 : S.stake && w === 'mill' ? 0.45 : 0.2), 'Tax on profits');
      pay(S, w, 'abroad', x * 0.5);
    }
  // people who changed trades earn their wage where they are needed: the harbour and the building yard
  traffic += industry(S, wages) + homeMarket(S) + wantsWeek(S);
  services(S);
  S.serv.hands = 0;
  for (const g of S.groups) {
    g.serv = Math.min(g.moved - (g.firm || 0), Math.floor(S.serv.jobs) - S.serv.hands);
    if (g.serv > 0) {
      S.serv.hands += g.serv;
      wages('service', g, g.serv, SERVICE.wage);
    }
  }
  for (const g of S.groups)
    if (g.moved - (g.firm || 0) - g.serv > 0) {
      const src = S.money.port > 6000 ? 'port' : S.money.shop > 5000 ? 'shop' : 'build';
      wages(src, g, g.moved - (g.firm || 0) - g.serv, 44);
    }
  const vac =
      clamp(S.port.jobs - 44, 0, 40) +
      (S.money.shop > 9000 ? 12 : 0) +
      (S.build.work > 900 ? 10 : 0) +
      sum(S.firms, f => f.want) +
      Math.floor(S.serv.jobs),
    movedAll = sum(S.groups, g => g.moved);
  for (let i = 0; i < (S.tram ? 2 : 1); i++)
    if (S.week % (E.training(S) > 0.3 ? 1 : S.firms.some(f => f.want > f.hands) ? 3 : 6) === 0 && movedAll + i < vac) {
      const g = S.groups
        .filter(g => g.out > 1 && person(g.id).work !== 'build')
        .sort((a, b) => b.out / b.n - a.out / a.n)[0];
      if (g) {
        g.out--;
        g.moved++;
      }
    }
  if (movedAll > vac + 6) {
    const g = S.groups.find(g => g.moved);
    g.moved--;
    g.out++;
  }
  for (const g of S.groups)
    if (g.out) pay(S, 'state', g.id, ((g.out * income(S, g) * P.dole) / 100) * paid, 'Jobless pay');
  // savings above ten weeks are spent on imported extras, a little each week
  for (const g of S.groups) {
    const x = S.money[g.id] - g.n * 420;
    if (x > 0) {
      pay(S, g.id, 'shop', x * 0.05);
      pay(S, g.id, 'abroad', x * 0.05);
    }
  }

  // Upkeep: a debt nobody sees until something breaks
  const keep = (P.upkeep / 100) * (S.broke ? paid * 0.7 : 1),
    built = count(S, 'clinic') + count(S, 'school') + count(S, 'vocational'),
    bill = E.bills(S);
  pay(S, 'state', 'build', (180 + built * 25 + S.thin * 45 + (S.bridge.open ? 90 : 0)) * keep, 'Upkeep');
  S.build.work += 3.2 * keep;
  const extra = Math.max(0, count(S, 'clinic') - 1) * 280;
  if (extra) {
    const each = R(extra);
    pay(S, 'state', 'nandi', each * 0.8, 'Clinics');
    pay(S, 'state', 'shop', each * 0.2, 'Clinics');
  }
  pay(S, 'state', 'rosa', bill.primary * 0.8, 'Primary schools');
  pay(S, 'state', 'shop', bill.primary * 0.2, 'Primary schools');
  pay(S, 'state', 'rosa', bill.trades, 'Vocational school');
  pay(S, 'state', 'abroad', bill.university, 'University places abroad');
  if (P.dept) pay(S, 'state', 'karel', 520, 'Town building crew');
  if (S.tram && !S.broke) pay(S, 'state', 'build', 150, 'Tram');
  if (S.ward) pay(S, 'state', 'nandi', 90, 'Clinics');
  centres(S, 1);
  if (S.hard && S.week % 80 === 0) S.hard--;
  S.roads = clamp(S.roads - 0.42 - carWear(S) + 0.44 * keep, 0, 100);
  accidents(S, keep);
  if (S.money.state < 0) pay(S, 'state', 'abroad', (-S.money.state * 0.2) / YEAR, 'Interest'); // the overdraft costs 20% a year
  // a tax on fortunes is shared out among everybody else
  if (P.wealth) {
    const x = pay(S, 'yara', 'state', (Math.max(0, S.money.yara - 8000) * P.wealth) / 100 / 24, 'Tax on fortunes');
    if (x) for (const g of S.groups) if (g.id !== 'yara') pay(S, 'state', g.id, (x * 0.9 * g.n) / n, 'Shared out');
  }
  bank(S);
  bigFirms(S);
  loans(S);
  people(S);
  return finishWeek(S);
}
/** Cars wear out the roads. The share of drivers is counted once a week, because every need asks for it. */
export function carWear(S) {
  S.life.drive = driving(S);
  return S.life.drive * 0.12;
}
/** Shared by both systems: moods, trust, families who leave, arrive or retire */
export function people(S) {
  // People: they stay, leave or arrive. Trust follows life slowly, and falls faster than it rises.
  measure(S);
  for (const g of S.groups) {
    const want = clamp(
      g.mood * 1.45 -
        35 -
        (S.side === 'plan' ? 27 : 22) * Math.min(1, S.week / TERM),
      0,
      100,
    );
    g.trust = clamp(g.trust + (want - g.trust) * (want < g.trust ? 0.034 : 0.026), 0, 100);
  } // hopes rise during the first term. After that they rise through what people want next, in wants.js, where the player can see and meet them
  if (S.week % 8 === 0) {
    const sad = S.groups.filter(g => g.trust < 24 && g.n > 14 && g.out).sort((a, b) => a.trust - b.trust)[0];
    if (sad) {
      sad.out--;
      leave(S, sad);
      tell(S, 'leave' + sad.id, `Families like ${person(sad.id).name}'s are starting to leave.`, 'bad', sad.id, 96);
    }
    families(S);
    // A town worth living in attracts new families too, who also need homes, schools and doctors
    const mean = approval(S),
      come = mean > 60 ? 2 : mean > 52 ? 1 : mean > 44 && S.week % 16 === 0 ? 1 : 0;
    for (let i = 0; i < come; i++) {
      // a larger town needs more people in every trade
      const g = opening(S, n => (n * Math.max(1, all(S) / S.folk.start)) + 6);
      if (g && next(S) >= S.young / 24) arrive(S, g); // the town's own grown children come first
    }
  }
  arrivals(S);
  if (S.week % YEAR === 0) birthdays(S);
  E.learning(S);
  if (S.week % 12 === 0) for (const g of S.groups) g.was = g.trust;
}
export function finishWeek(S) {
  politics(S);
  if (S.side !== 'plan') warn(S);
  if (S.week % 4 === 0) {
    // For the curves: households without work, those out for over half a year, people in public works, and for each factory its people and the price of one piece
    const firms = { kiln: [S.side === 'plan' ? hands({ groups: S.groups, shift: { ...S.shift } }).kiln : S.kiln.jobs, R(openPrice(S, 'bricks', 1) * 10) / 10] };
    for (const f of S.firms) firms[f.k] = [f.hands, R(worldPrice(S, makes(f.k)) * 10) / 10];
    S.hist.push([S.week, R(approval(S)), S.money.state, S.mill.jobs, R(S.price.cloth * 10) / 10, sum(S.groups, g => g.out), (S.households?.list || []).filter(h => h.job === 'idle' && h.weeks > 24).length, S.townJobs || 0, firms]);
  }
  {
    const m = S.stat.mark || {},
      d = {};
    for (const k in S.stat.flows) {
      const v = S.stat.flows[k] - (m[k] || 0);
      if (v) d[k] = v;
    }
    (S.stat.weeks ??= []).push(d);
    if (S.stat.weeks.length > 8) S.stat.weeks.shift();
    S.stat.mark = S.week % YEAR === 0 ? {} : { ...S.stat.flows };
  }
  if (S.week % YEAR === 0) {
    S.year = { ...S.stat.flows };
    S.stat.flows = {};
  }
  if (S.week >= TERM * S.term) {
    const v = votes(S);
    S.over = { votes: v, won: v >= 50, foe: S.foe.power };
    S.past.push({ term: S.term, votes: v, won: v >= 50, foe: S.foe.power });
  }
  return S;
}
export const approval = S => sum(S.groups, g => g.trust * g.n) / all(S);
/** Your share if people voted today. In opposition it is what the government does not get. */
export const votes = S => (S.foe?.power ? 100 - backing(S) : backing(S));
/** Support for whoever governs now */
export const backing = S => (S.side === 'plan' ? congress(S) : streets(S));
export const streets = S => R((sum(S.groups, g => share(S, g) * g.n) / all(S)) * 100);
export const population = all;
/** A lost vote does not end the campaign. An uprising does, and so does the end of the last term. */
export const goesOn = S => !!S.over && !S.over.rising && S.term < TERMS;
export function tell(S, key, text, tone, id, gap = 40) {
  if (S.told[key] && S.week - S.told[key] < gap) return;
  S.told[key] = S.week;
  say(S, text, tone, id);
}
function warn(S) {
  const g = id => S.groups.find(x => x.id === id),
    idle = g('amara').out / g('amara').n;
  if (idle > 0.12)
    tell(
      S,
      'mill',
      `Amara Tobin: "They sent ${S.groups
        .filter(x => person(x.id).work === 'mill')
        .reduce((t, x) => t + x.out, 0)} of us home. The cloth on the quay costs less than our thread."`,
      'bad',
      'amara',
      60,
    );
  if (S.goods.timber < 6 && S.projects.length)
    tell(S, 'timber', 'The timber yard is empty. Building sites are waiting.', 'bad', 'karel', 30);
  if (S.broke)
    tell(
      S,
      'broke',
      `The overdraft is nearly used up. The town pays ${R(S.part * 100)}% of wages, pensions and jobless pay.`,
      'bad',
      null,
      24,
    );
  else if (S.money.state < 0)
    tell(S, 'debt', 'The town is using its overdraft, the most expensive money there is.', 'bad', null, 48);
  if (S.roads < 55)
    tell(S, 'roads', 'Jonah Reef: "The harbour road is breaking up. Somebody will get hurt."', 'bad', 'jonah', 40);
  if (S.bridge.open && S.bridge.cond < 55)
    tell(S, 'bridge', 'Themba Nkosane: "The bridge shakes when the carts cross."', 'bad', 'themba', 40);
}
export function accidents(S, keep) {
  const b = S.bridge;
  if (b.open) {
    b.cond = clamp(b.cond - (0.24 * (2 - b.quality)) / 1 + 0.27 * keep, 0, 100);
    if (b.shut) {
      if (--b.shut === 0) {
        b.cond = 80;
        say(S, 'The bridge is open again.', 'good');
      }
    } else if (b.cond < 50) {
      const x = (50 - b.cond) / 50;
      if (next(S) < x * x * 0.05) {
        b.shut = 14;
        pay(S, 'state', 'build', 5200, 'Accidents');
        S.build.work += 120;
        for (const g of S.groups) g.trust = Math.max(0, g.trust - (person(g.id).home === 'quarry' ? 12 : 5));
        say(S, 'Part of the bridge has collapsed. People had warned you. Repairs cost 5,200 and take 14 weeks.', 'bad');
      }
    }
  }
  if (S.roadShut) S.roadShut--;
  else if (S.roads < 50) {
    const x = (50 - S.roads) / 50;
    if (next(S) < x * x * 0.05) {
      S.roadShut = 8;
      pay(S, 'state', 'build', 2600, 'Accidents');
      S.roads += 14;
      for (const g of S.groups) g.trust = Math.max(0, g.trust - 4);
      say(S, 'A cart went through the broken harbour road. Two people are hurt. The repair costs 2,600.', 'bad');
    }
  }
}

/** Youth and family centres: staff are paid, and a new centre becomes known over a year. What they do for single families is in core/src/hardship.cpp. */
export const centres = (S, part) => {
  let open = 0;
  for (const d in S.centre) if (S.centre[d] > 0) (S.centre[d] = Math.min(24, S.centre[d] + 1)), open++;
  if (open) pay(S, 'state', 'rosa', open * 90 * part, 'Youth and family centres');
};
// ---------- Public works. You release the money in four parts; the builders do the rest. ----------
export const price = (S, plan, bid, d) =>
  R((PLANS[plan].cost * BIDS[bid].cost * (taller(S, plan, d) ? 1.15 : 1)) / 100) * 100;
export const weeks = (plan, bid) => R(PLANS[plan].weeks / BIDS[bid].pace);
/** Projects that exist only once, or only while they are needed: why each cannot be started now */
const ONCE = {
  bridge: S => S.bridge.open && 'The bridge already stands.',
  looms: S => S.mill.level >= 6 && 'The looms are the newest there are.',
  dredge: S => S.dredged && 'The river is already deep enough.',
  ferry: S =>
    S.ferry2 ? 'Two ferries already run.' : linked(S) && 'The bridge is open, so nobody needs another ferry.',
  roads: S => S.roads >= 82 && !S.roadShut && 'The roads are still in good order.',
  tram: S =>
    S.tram
      ? 'The tram already runs.'
      : !S.bridge.open
        ? 'The tram needs the bridge first.'
        : S.bridge.shut && 'The bridge has to be repaired first.',
  clean: S => S.clean && 'This is done.',
  power: S => S.power >= Grid.FULL && 'The building has its full size. New turbines give more power.',
  turbines: S => (S.power < Grid.FULL ? 'The station has to reach its full size first.' : S.turbines >= Grid.TURBINES && 'The turbines are the best there are.'),
  streets: S => S.paved && 'The streets are paved.',
  centre: (S, d) => S.centre?.[d] > 0 && 'This district has its centre.',
  land: (S, d) => {
    const mine = S.households ? S.lots.filter(l => l.land && l.d === d) : [];
    return mine.some(l => l.as) ? false : mine.some(l => l.kind !== 'taken') ? 'This land is open already.' : 'There is no free land at the edge here.';
  },
  tramline: (S, d) => {
    if (S.lines?.[d]) return 'The tram runs there already.';
    const mine = S.households ? S.lots.filter(l => l.land && l.d === d) : [];
    if (!mine.some(l => l.kind !== 'taken')) return mine.some(l => l.as) ? 'Nobody lives there yet. Open the new land first.' : 'There is no new land here.';
    return !S.tram && 'It starts at the tram on the main road, so that one has to run first.';
  },
  camp: (S, d) => S.camp[d] > 0 && `Emergency homes already stand here, for ${Math.ceil(S.camp[d] / 4)} more months.`,
  ward: S =>
    S.ward
      ? 'The ward is already open.'
      : !S.fever &&
        !signs(S).some(x => x.id === 'fever') &&
        !(S.ask && S.ask.id === 'fever') &&
        'Only needed when a fever is coming.',
};
/** Where a project would go: a free lot first, and when there is none, a new floor on the building that is there */
export function site(S, plan, d) {
  if (ONCE[plan]) return ONCE[plan](S, d) || S.projects.some(p => p.plan === plan && (!PLANS[plan].where || p.d === d)) ? null : plan;
  const taken = new Set(S.projects.map(p => p.lot)),
    mine = S.lots.filter(l => l.kind === plan && !taken.has(l.id) && (!PLANS[plan].where || l.d === d)),
    l =
      mine.find(l => !l.on) ||
      mine.filter(l => (l.up || 0) < (GROW[plan] || 0)).sort((a, b) => (a.up || 0) - (b.up || 0))[0];
  return l ? l.id : null;
}
export const taller = (S, plan, d) => {
  const id = site(S, plan, d),
    l = typeof id === 'number' && S.lots.find(l => l.id === id);
  return !!(l && l.on);
};
/** Why a project cannot start now, or null */
export function block(S, plan, d) {
  if (site(S, plan, d) != null) return null;
  if (ONCE[plan]) return ONCE[plan](S, d) || 'Work on this is already under way.';
  return S.projects.some(p => p.plan === plan && (!PLANS[plan].where || p.d === d))
    ? 'Work on this is already under way here.'
    : GROW[plan]
      ? 'The land is full, and the buildings cannot grow any taller.' +
        (PLANS[plan].where ? ' Another district can still help.' : '')
      : 'This is already built.';
}
/** More builders than this never find a place, however much there is to build */
export const BUILDERS = 38;
/** How many builders have a place. used: what the open sites need. */
const buildersWanted = (S, used, dept) =>
  Math.min(
    BUILDERS,
    R(
      20 +
        S.policy.upkeep * 0.06 +
        (dept ? 8 : 0) +
        (S.bank && S.side !== 'plan' ? Math.min(14, (S.bank.lend || 0) / 45) : 0) +
        Math.min(10, S.lots.filter(l => l.rise).length * 5) +
        used,
    ),
  );
/** How many builders have work only because of the town's own crew, or would have with one, and why it is not more. Counted the same way as in works(). */
export function crewAdds(S) {
  const used = sum(S.projects.filter(p => !p.wait), p => 20 * BIDS[p.bid].home),
    men = sum(S.groups.filter(g => person(g.id).work === 'build'), g => g.n - g.moved),
    poor = S.money.build < 2000,
    places = dept => Math.min(men, poor ? 12 : 99, buildersWanted(S, used, dept)),
    without = places(false);
  return { n: places(true) - without, why: poor ? 'poor' : without >= men ? 'busy' : without >= BUILDERS ? 'full' : '' };
}
export function works(S) {
  let used = 0;
  for (const p of S.projects) {
    const pl = PLANS[p.plan],
      b = BIDS[p.bid];
    p.wait = null;
    if (p.done >= p.paid) {
      // the next part has to be paid, and its materials must be in the yard
      const part = p.paid,
        cost = p.parts[part],
        need = ['timber', 'bricks', 'machines'].map(g => [
          g,
          Math.floor((pl[g] * (part + 1)) / 4) - Math.floor((pl[g] * part) / 4),
        ]);
      if (S.money.state - cost < RULES.limitDebt || (S.side !== 'plan' && S.broke)) {
        p.wait = 'money';
        continue;
      } // nurses are paid before builders
      const lack = need.find(([g, n]) => S.goods[g] < n);
      if (lack) {
        p.wait = lack[0];
        continue;
      }
      for (const [g, n] of need)
        if (n) {
          use(S, g, n);
          if (g === 'bricks') pay(S, 'state', 'kiln', n * RULES.brick.price, 'Public works');
        }
      const home = R(cost * b.home);
      pay(S, 'state', 'build', home, 'Public works');
      pay(S, 'state', 'abroad', cost - home, 'Public works');
      p.paid++;
      if (p.bid === 'own' && part < 3 && next(S) < 0.3) {
        const x = R((p.parts[part + 1] * 0.22) / 100) * 100;
        p.parts[part + 1] += x;
        say(
          S,
          `${PLANS[p.plan].name}: the town building crew needs ${x.toLocaleString('en')} more for the next part.`,
          'bad',
        );
      }
    }
    p.done = Math.min(p.paid, p.done + (4 / weeks(p.plan, p.bid)) * (S.side === 'plan' ? S.buildPace : 1));
    used += 20 * b.home;
    if (p.done > 3.999) finish(S, p);
  }
  S.projects = S.projects.filter(p => p.done < 3.999);
  S.build.work = Math.max(0, S.build.work * 0.985);
  const want = buildersWanted(S, used, S.policy.dept);
  S.build.jobs += clamp(want - S.build.jobs, -1, 3);
  if (S.money.build < 2000) S.build.jobs = Math.min(S.build.jobs, 12);
}
function finish(S, p) {
  const q = BIDS[p.bid].quality,
    n = PLANS[p.plan].name;
  const l = S.lots.find(l => l.id === p.lot),
    up = l && l.on;
  finished(S, p.plan, p.d, p.lot);
  if (p.plan === 'bridge') Object.assign(S.bridge, { quality: q, cond: q < 0.8 ? 84 : 100 });
  else if (l && q < 0.8) S.thin++;
  say(
    S,
    {
      bridge: 'The bridge is open. Quarry Hill is ten minutes from the harbour.',
      looms: 'The new looms are running. Each weaver makes far more cloth, so the mill may need fewer of them.',
      dredge: 'The river is dredged. High water will pass the town.',
      ferry: 'The second ferry is running, late evenings too.',
      roads: 'The roads are smooth again.',
      tram: 'The first tram rolls over the bridge. People can reach work anywhere in town.',
      clean: 'The smoke rises over the roofs now, and the drains run clear.',
      ward: 'The fever ward is ready. It can stay for a year.',
      power: S.power > 1 ? 'The power station has grown. More homes get electric light.' : 'The first electric lights are on. People stand in the street and look up.',
      turbines: 'The new turbines are running. The power station gives more, and it burns more coal.',
      streets: 'The streets are paved. The first cars honk at the carts.',
      centre: `The youth and family centre in ${DISTRICTS[p.d]} is open, in rented rooms. It takes about half a year until people trust it.`,
      land: `New land is open at the edge of ${DISTRICTS[p.d]}.`,
      tramline: `The tram now runs to the new land in ${DISTRICTS[p.d]}.`,
      camp: `Emergency homes stand in ${DISTRICTS[p.d]}. They hold ${CAMP.homes} families and last two years.`,
    }[p.plan] ||
      (up
        ? p.plan === 'park'
          ? `The park in ${DISTRICTS[l.d]} is larger now.`
          : `The ${n.toLowerCase()} in ${DISTRICTS[l.d]} ${p.plan === 'flats' ? 'have' : 'has'} a new floor.`
        : `${n} finished in ${DISTRICTS[p.d] || 'town'}.`),
    'good',
  );
}

// ---------- Industry from elsewhere. You make the town worth settling in; the firm decides, builds and hires. ----------
/** What a firm thinks of the town itself, without any gift. The largest complaint is the reason it names. */
export function place(S, k) {
  const F = FIRMS[k],
    bad = [];
  let v = -18;
  const no = (x, why) => {
    v -= x;
    bad.push([x, why]);
  };
  if (S.roads >= 75) v += 6;
  else if (S.roads < 60) no(10, 'Our wagons would break on your roads.');
  if (S.tram) v += 8;
  const grid = Grid.workShare(S);
  v += 4 * grid;
  if (grid < 1) no(12 * (1 - grid), 'Your town has too little electric power for our machines.');
  v += 8 * Math.min(1, Math.max(0, E.trained(S) - E.wanted(S)) / 30) + 60 * E.ideas(S);
  const lack = E.FITTERS - (E.trained(S) - E.wanted(S));
  if (F.skilled && lack > 0)
    no(
      20 + Math.min(20, lack * 2),
      `We need trained fitters, and yours are all busy. Train about ${Math.ceil(lack)} more, then we talk.`,
    );
  if (F.timber && S.goods.timber < 40 && !S.deals.some(d => d.good === 'timber'))
    no(24, 'Furniture without a regular supply of timber? Sign a timber deal first.');
  if (S.policy.tariff > 45) no(9, 'With a tariff that high, other countries tax everything we would ship from here.');
  if (S.policy.tax > 24) no(6, 'Your taxes are high. Good people will not move here.');
  if (S.policy.duty > 10) no((S.policy.duty - 10) * 0.8, 'Your export duty eats our profit.');
  if (S.strike) no(8, 'Your workers are on strike. We will wait and see.');
  if (S.part < 0.8) no(30, 'A town that cannot pay its nurses? Call us when you can.');
  return {
    v,
    bad: bad.slice(),
    why: (bad.sort((a, b) => b[0] - a[0])[0] || [
      0,
      'Your town is pleasant, but others offer us more. A tram or a vocational school would count for a lot.',
    ])[1],
  };
}
export const jobless = S => sum(S.groups, g => g.out);
/** Where a firm would settle: a free works site, or a second hall beside its own */
export function plot(S, k) {
  const own = S.firms.find(f => f.k === k);
  if (own) return own.size < Firm.HALLS && !own.grow && S.lots.find(l => l.id === own.lot).on ? own.lot : null;
  for (const d of FIRMS[k].at) {
    const l = S.lots.find(l => l.kind === 'works' && l.d === d && !S.firms.some(f => f.lot === l.id));
    if (l) return l.id;
  }
  return S.lots.find(l => l.kind === 'works' && l.land && !S.firms.some(f => f.lot === l.id))?.id ?? null; // new land takes any industry
}
export function courts(S, k, pull) {
  const F = FIRMS[k],
    own = S.firms.find(f => f.k === k);
  if (!F || !PULLS[pull]) return { ok: false, why: 'Unknown offer.' };
  if (plot(S, k) == null)
    return {
      ok: false,
      why: own ? 'We are as large here as we want to be for now.' : 'You have no site left for us. All are taken.',
    };
  if (pull === 'grant' && S.money.state < 8000) return { ok: false, why: 'You offer money that you do not have.' };
  if (S.burnt[k] > S.week) return { ok: false, why: 'We left once. Give us time before you ask again.' };
  const t = place(S, k);
  let v = t.v + (pull === 'grant' ? 13 : pull === 'free' ? 17 : 0),
    why = t.why;
  if (own) {
    v += 6;
    if (own.mood < 68) {
      v -= (68 - own.mood) * 1.2;
      why = `We are not sure enough of our future here. ${Firm.because(Firm.weighs(S, own), 'Orders could be better')}`;
    }
  }
  if (own && own.hands < F.jobs * own.size * 0.85) {
    v -= 60;
    why = `We still have empty places: ${own.hands} of ${F.jobs * own.size} are filled. Another hall would only stand there.`;
  } else if (jobless(S) < 8) {
    v -= 24;
    why = 'Everybody here has work already. Whom would we hire?';
  }
  return { ok: v >= 0, score: v, why: v >= 0 ? 'Agreed. We build with our own money, and we hire here.' : why };
}
/** World prices. Each product has its own booms and slumps, and large sales push its price down. */
export function worldPrices(S) {
  if (S.week % 4) return;
  for (const g in S.px) {
    const x = S.px[g],
      a = next(S),
      b = next(S),
      known = g === 'cloth' ? S.mill.level > 0 || S.sell.cloth : S.firms.some(f => MAKES[f.k] === g),
      n = GOODS[g];
    if (x.bust > S.week) x.d += (0.45 - x.d) * 0.3;
    else if (x.boom > S.week) x.d += (1.6 - x.d) * 0.3;
    else {
      x.d += (1 - x.d) * 0.18 + (a - 0.5) * 0.16;
      if (S.week > Math.max(x.bust, x.boom) + 20) {
        if (b < 0.045) {
          x.bust = S.week + 32;
          if (known) say(S, `The world is buying less ${n}. The price will stay low for most of a year.`, 'bad');
        } else if (b > 0.945) {
          x.boom = S.week + 20;
          if (known) say(S, `Everyone wants ${n}. The price is climbing, and it will not last.`, 'good');
        }
      }
    }
    x.d = clamp(x.d, 0.4, 1.7);
    x.h.push(R(x.d * 100) / 100);
    if (x.h.length > 36) x.h.shift();
  }
}
/** Others copy what sells. A product earns less every year after the first, until the factory gets new machines. */
export const edge = (S, g) => {
  const f = S.firms.find(f => MAKES[f.k] === g);
  return f ? Math.max(0.45, 1 - 0.11 * Math.max(0, (S.week - (f.born ?? S.week)) / YEAR - 1)) : 1;
};
export const RENEW = 4; // machines from your yard
export const worldPrice = (S, g) =>
  PRODUCTS[g].base * S.px[g].d * (g === 'cloth' ? S.world : edge(S, g)) * (S.side === 'plan' ? quality(S) : 1);
const duty = (S, by, value) => pay(S, by, 'state', Math.min(S.money[by], (value * S.policy.duty) / 100), 'Export duty');
/** Sell on the open market. The maker gets the money, the town its duty, and the price gives way. */
export function exportSale(S, g, n) {
  if (n < 1 || S.quarantine) return 0;
  const P = PRODUCTS[g],
    w = n / P.norm,
    k = use(S, g, n),
    v = R(k * worldPrice(S, g));
  pay(S, 'abroad', P.by, v);
  duty(S, P.by, v);
  S.px[g].d = Math.max(0.4, S.px[g].d - 0.004 * w - 0.005 * Math.max(0, w - 2));
  return k * (g === 'cloth' ? 0.4 : 1);
}
/** What the makers of a product can deliver in a month */
export const canMake = (S, g) => {
  const f = S.firms.find(f => MAKES[f.k] === g);
  return f && S.lots.find(l => l.id === f.lot).on
    ? R(FIRMS[f.k].jobs * f.size * PRODUCTS[g].rate * 4 * Math.min(1, (f.hands + 6) / FIRMS[f.k].jobs))
    : 0;
};
export const makes = k => MAKES[k];
/** Stock that is not promised to a partner */
export const spare = (S, g) =>
  Math.max(0, S.goods[g] - (S.own[g] || 0) - (g === 'cloth' ? 300 : sum(S.deals, d => (d.give === g ? d.amount : 0))));
export function industry(S, wages) {
  let t = 0;
  for (const g of S.groups) g.firm = 0;
  for (const f of S.firms) {
    const F = FIRMS[f.k],
      l = S.lots.find(l => l.id === f.lot),
      n = F.name.toLowerCase();
    if (l.on) Firm.confidence(S, f); // before the week's hiring, while last week's people are still counted
    f.want = f.hands = 0;
    if (!l.on) continue;
    if (f.grow && --f.grow === 0) {
      f.size++;
      l.up = f.size - 1;
      say(S, `The ${n} has opened its ${['', 'second', 'third', 'fourth'][f.size - 1]} hall.`, 'good');
    }
    const g0 = MAKES[f.k],
      P = PRODUCTS[g0],
      x = S.px[g0],
      full = F.jobs * f.size,
      due = sum(S.deals, d => (d.give === g0 ? d.amount / 4 : 0));
    if (S.week - f.born === 96)
      say(
        S,
        `Others have copied what the ${n} makes, and its price is slipping. New machines would put it ahead again.`,
        'bad',
      );
    if (x.d < 0.7)
      tell(
        S,
        'thin' + f.k,
        `The ${n} has few orders and sends people home. A trade deal or a full warehouse would keep them at work.`,
        'bad',
        null,
        60,
      );
    f.want = Math.min(
      full,
      Math.max(Math.ceil(due / P.rate), Math.floor(full * (S.sell[g0] ? Math.min(1, x.d * edge(S, g0) * 1.05) : 1))),
    );
    f.want = Math.max(Math.min(full, Math.ceil(due / P.rate)), Math.floor(f.want * Firm.dares(f)));
    if (S.bank.bust) f.want = Math.floor(f.want * (1 - 0.25 * (S.bank.hit || 1)));
    const use1 = F.timber ? Math.ceil(f.want * F.timber) : 0;
    if (use1 && S.goods.timber < use1 + 36) {
      /* building sites come first */ f.want = Math.floor(f.want / 3);
      tell(
        S,
        'dry' + f.k,
        `The ${n} gets too little timber and stands almost still. The building sites are served first.`,
        'bad',
        null,
        30,
      );
    }
    for (const g of S.groups) {
      const k = Math.min(g.moved - g.firm, f.want - f.hands);
      if (k > 0) {
        g.firm += k;
        f.hands += k;
        g.pay = k;
      } else g.pay = 0;
    }
    // Output goes to partners first (see ships), the rest to the open market or into the warehouse
    const got = f.hands * P.rate * E.reading(S) * (f.k === 'engines' ? E.engineFit(S) : 1) * Grid.powered(S) + (f.rest || 0),
      whole = Math.floor(got);
    f.rest = got - whole;
    if (whole) make(S, g0, whole);
    const room = full * P.rate * 16,
      poor = S.money[f.k] < f.hands * F.wage * 2;
    let out = S.sell[g0]
      ? Math.min(spare(S, g0), full * P.rate * 1.5)
      : Math.max(0, S.goods[g0] - (S.own[g0] || 0) - room);
    if (!S.sell[g0] && poor) {
      out = Math.max(out, Math.min(spare(S, g0), full * P.rate * 2));
      if (out) tell(S, 'must' + f.k, `The ${n} had to sell part of its stock to pay wages.`, 'note', null, 30);
    }
    exportSale(S, g0, Math.floor(out));
    pay(S, f.k, 'state', Math.min(S.money[f.k], R(Grid.watts(S, f) * Grid.workShare(S) * Grid.PRICE)), 'Electric power sold');
    if (use1 && f.hands) {
      const u = use(S, 'timber', Math.max(0, Math.min(S.goods.timber - 36, Math.ceil(f.hands * F.timber))));
      pay(S, f.k, 'state', Math.min(S.money[f.k], u * 70), 'Timber sold');
    }
    for (const g of S.groups) {
      if (g.pay) wages(f.k, g, g.pay, F.wage);
      delete g.pay;
    }
    t += R(f.hands / 2);
    if (f.k === 'engines' && S.week % 12 === 0 && f.hands > 8 && S.goods.machines < 8 && S.money.state > 2000) {
      make(S, 'machines', 1);
      pay(S, 'state', 'engines', 450, 'Machines from the engine works');
    }
    // help from the town is there to pay wages. It is not paid out as profit in the week after.
    f.cushion = Math.max(0, Math.floor((f.cushion || 0) * 0.985));
    const hold = 6000 + f.cushion;
    if (S.money[f.k] > hold) {
      const x = S.money[f.k] - hold;
      const own = f.stake ? 0.5 : 0;
      pay(
        S,
        f.k,
        'state',
        x * (own || (S.week < f.free ? 0 : 0.25)),
        own ? 'Your share of industry' : 'Tax on profits',
      );
      pay(S, f.k, 'abroad', x * (own ? 0.4 : 0.7));
    }
    // A firm that came only for the gift leaves when the gift ends, unless the town itself has become a good place
    if (S.week === f.free && !f.stake && place(S, f.k).v < 0) {
      f.leaves = S.week + 28;
      say(S, `The tax break for the ${n} is over, and it plans to leave in seven months. ${place(S, f.k).why}`, 'bad');
    }
    f.low = S.money[f.k] < 200 && f.hands ? f.low + 1 : 0;
    if (!S.ask && (f.low === 5 || (f.leaves && f.leaves - S.week === 12 && (f.sad || place(S, f.k).v < 0)))) {
      S.asks.firm = f.k;
      S.ask = { id: 'closing', w: S.week };
      S.lastAsk = S.week;
    }
    const stays = f.leaves && !f.sad && place(S, f.k).v >= 0,
      gone = f.leaves && S.week >= f.leaves && !stays;
    if (f.leaves && S.week >= f.leaves && !gone) {
      f.leaves = 0;
      say(S, `The ${n} stays. The town has become a good place to work.`, 'good');
    }
    if (gone || f.low > 16) {
      l.on = 0;
      delete l.up;
      pay(S, f.k, 'abroad', S.money[f.k]);
      f.gone = true;
      use(S, g0, S.goods[g0] - (S.own[g0] || 0));
      S.burnt[f.k] = S.week + 96;
      for (const g of S.groups) g.firm = 0;
      say(S, `The ${n} has closed its gates. ${f.hands} households lose their work.`, 'bad');
    }
  }
  // Work draws people, once the town's own grown children have found some. They come from the countryside, and they need homes, doctors and schools too.
  // Many open places and free homes bring them faster.
  const places = sum(S.firms, f => Math.max(0, f.want - f.hands)),
    often = places > 5 && jobless(S) < 12 && roomFor(S) > 0.5 ? 3 : 12;
  if (S.week % often === 0 && sum(S.firms, f => f.hands) > 7 && next(S) >= S.young / 24) {
    const g = G1(S, ['palesa', 'karel', 'jonah', 'davi'][(S.week / often) % 4]);
    arrive(S, g, 1, false);
    g.out++;
    tell(
      S,
      'draw',
      'People from the villages arrive with a suitcase and ask where the new factory is.',
      'note',
      null,
      120,
    );
  }
  S.firms = S.firms.filter(f => !f.gone);
  return t;
}

// ---------- Open market ----------
export const openPrice = (S, g, n) => {
  const p = OPEN[g].price * (OPEN[g].world ? S.px[g].d : 1) * S.heat[g] * (1 + (OPEN[g].heat * n) / 2);
  return p < 20 ? R(p * 10) / 10 : R(p);
};
/** What open building sites still have to take from the yard */
export const needed = (S, g) => sum(S.projects, q => PLANS[q.plan][g] - Math.floor((PLANS[q.plan][g] * q.paid) / 4));
export const ordered = (S, g) => sum(S.orders, o => (o.g === g ? o.n : 0));
/** What the building sites still need and neither the yard nor a ship at sea can cover. With a project, only that one counts. */
export function shortfall(S, p) {
  const o = {};
  for (const g of Firm.YARD) {
    const n =
      sum(p ? [p] : S.projects, q => PLANS[q.plan][g] - Math.floor((PLANS[q.plan][g] * q.paid) / 4)) -
      S.goods[g] -
      ordered(S, g);
    if (n > 0) o[g] = n;
  }
  return o;
}
export function market(S) {
  for (const g in OPEN) S.heat[g] += (1 - S.heat[g]) * 0.03;
  if (S.quarantine) return; // no ship may land
  for (const o of S.orders)
    if (S.week >= o.w) {
      make(S, o.g, o.n);
      if (o.g in Firm.STORE && S.side !== 'plan') S.own[o.g] += o.n;
      if (o.g !== 'coal') say(
        S,
        `A ship has brought ${o.n} ${o.n === 1 && o.g === 'machines' ? 'machine' : GOODS[o.g]} from the open market.`,
        'good',
      );
    }
  S.orders = S.orders.filter(o => S.week < o.w);
}

// ---------- Trade ----------
export const OFFERS = {
  access30: 'Lower the cloth tariff to 30%',
  access10: 'Lower the cloth tariff to 10%',
  cloth: 'Sell them our cloth',
  bricks: 'Sell them our bricks',
  fish: 'Sell them our tinned fish',
  furniture: 'Sell them our furniture',
  engines: 'Sell them our engines',
  appliances: 'Sell them our household machines',
  premium: 'Pay a quarter more than they ask',
};
/** How a partner judges an offer: gain, trust and risk. The answer always names its reason. */
export const goodFor = (S, who, size) => S.sells[who].find(g => SIZES[g].includes(size)) || S.sells[who][0];
export function judge(S, who, size, offer, good = goodFor(S, who, size)) {
  const p = PARTNERS[who],
    want = S.wants[who],
    big = Math.max(0, SIZES[good].indexOf(size)),
    M = S.mill,
    wall = S.walls[who];
  let gain = -8 - big * 9 - (offer.startsWith('access') ? 0 : wall * 0.2),
    why = '';
  if (!S.sells[who].includes(good))
    return { ok: false, score: -99, why: `We do not sell ${GOODS[good]} now.`, amount: 0 };
  if (S.side === 'plan' && offer.startsWith('access'))
    return { ok: false, score: -99, why: 'Your shops belong to the state. There is no market to open.', amount: 0 };
  if (S.shut[who]) return { ok: false, score: -99, why: 'Our harbour is closed. Come back later.', amount: 0 };
  if (offer === 'access10' || offer === 'access30') {
    const v = offer === 'access10' ? 42 : 24,
      low = S.policy[FEELS[who]] <= (offer === 'access10' ? 10 : 30);
    gain += want === 'access' ? (low ? v * 0.5 : v) : 4;
    if (want !== 'access') why = 'We have buyers enough for now.';
    else if (gain < 0)
      why = low
        ? 'You already let our goods in. A promise to keep doing it is worth something, but not this much.'
        : `At 30% our goods still cost too much in your shops. Go lower, or ask for less ${GOODS[good]}.`;
  }
  if (offer === 'cloth') {
    const late = Math.min(6, Math.floor(S.week / 110) + 1) - M.level;
    gain += want === 'cloth' ? (late <= 0 ? 38 : late === 1 ? 14 : -4) : 3;
    if (want !== 'cloth') why = 'We have cloth enough.';
    else if (gain < 0)
      why = M.level
        ? 'Others weave finer cloth by now. For that much we need newer looms than yours.'
        : 'Your cloth is uneven. For that much we need cloth from modern looms.';
    if (S.side !== 'plan' && M.jobs * (1 + 0.45 * M.level) < 40) {
      gain -= 30;
      why = 'Your mill is half empty. We doubt you can deliver.';
    }
  }
  if (offer === 'bricks') {
    const can = linked(S);
    gain += want === 'bricks' ? (can ? 36 : S.ferry2 ? 24 : 8) : 3;
    if (want !== 'bricks') why = 'We have bricks enough.';
    else if (!can && gain < 0)
      why = S.ferry2
        ? 'Two ferries carry some bricks. For this much you need a bridge.'
        : 'Your bricks cross the river on one small ferry. A second ferry would help, a bridge would settle it.';
    const sold = sum(S.deals, d => (d.give === 'bricks' ? 1 : 0));
    if (want === 'bricks' && sold >= 2) {
      gain -= 40;
      why = 'Your kiln already works for others. There is nothing left for us.';
    }
  }
  if (MAKES[(PRODUCTS[offer] || {}).by]) {
    const likes = S.likes[who].includes(offer),
      spare = canMake(S, offer) - sum(S.deals, d => (d.give === offer ? d.amount : 0));
    gain += (likes ? 30 : 3) + (likes && S.px[offer].d > 1.25 ? 8 : 0);
    if (!likes) why = `We have no use for ${GOODS[offer]}.`;
    else if (spare < AMOUNT[offer]) {
      gain -= 60;
      why = `You do not make enough ${GOODS[offer]} to supply us.`;
    }
  }
  if (S.rival.taken[who]) {
    gain -= 13;
    if (gain < 0 && !why) why = `${RIVAL} already trades with us. You have to offer more than they do.`;
  }
  if (offer === 'premium') {
    gain += 14;
    if (gain < 0 && !why) why = `Money we have. ${wantText(S, who)}`;
  }
  const trust = (S.trust[who] - 50) * 0.4,
    risk = S.deals.length > 2 ? 4 : 0,
    score = gain + trust - risk;
  if (score < 0 && !why)
    why =
      S.trust[who] < 45
        ? 'We do not trust you enough yet. Start with something smaller.'
        : `We need more than that. ${wantText(S, who)}`;
  return {
    ok: score >= 0,
    score,
    why: score >= 0 ? 'That helps both of us. We accept.' : why,
    amount: AMOUNT[offer] || 0,
  };
}
/** What the next ship of a deal costs */
const shipCost = (d, n = d.size) => R(n * d.price * (d.offer === 'premium' ? 1.25 : 1));
/** Planned side: the foreign money that other orders must leave alone, so that ships of signed deals can be paid */
export const promisedFx = S => 3000 + sum(S.deals, d => (S.shut[d.who] ? 0 : shipCost(d)));
export function ships(S) {
  let t = 0;
  for (const d of S.deals) {
    if (S.shut[d.who]) continue;
    if (d.good === 'coal' && S.pits > 0) continue; // the miners are on strike, and the deal waits
    const p = PARTNERS[d.who],
      buyer = (d.good === 'food' || d.good === 'tea') && S.side !== 'plan' ? 'shop' : 'state',
      // Too little foreign money for the whole load: the ship unloads what you can pay for
      size = S.fx < shipCost(d) ? Math.floor((d.size * Math.max(0, S.fx)) / shipCost(d)) : d.size,
      cost = shipCost(d, size);
    if (size < d.size && (size < d.size * 0.1 || size < 1)) {
      tell(
        S,
        'nofx' + d.who,
        `A ship from ${p.name} left again. It does not take our money, and we have too little of theirs.`,
        'bad',
      );
      continue;
    }
    if (buyer === 'state' && S.money.state - cost < RULES.limitDebt) {
      tell(S, 'noship' + d.who, `A ship from ${p.name} left again. The town could not pay.`, 'bad');
      continue;
    }
    if (size < d.size)
      tell(S, 'partfx' + d.who, `A ship from ${p.name} unloaded only ${size} of ${d.size}. We have too little foreign money for the rest.`, 'bad');
    make(S, d.good, size);
    pay(
      S,
      buyer,
      'abroad',
      Math.min(buyer === 'state' ? cost : S.money.shop, cost),
      buyer === 'state' ? 'Imports for the yard' : null,
    );
    t += size;
    if (d.give) {
      const n = Math.min(d.amount, Math.max(0, S.goods[d.give] - (d.give === 'bricks' ? 20 : 0)));
      if (n) {
        // The factory delivers first. What it lacks comes out of the goods the town has bought.
        const ours = Math.max(0, n - (S.goods[d.give] - (S.own[d.give] || 0)));
        use(S, d.give, n);
        if (ours) {
          S.own[d.give] -= ours;
          pay(S, 'abroad', 'state', ours * passes(S, d.who) * PRODUCTS[d.give].base * edge(S, d.give), 'Goods sold');
        }
        pay(
          S,
          'abroad',
          PRODUCTS[d.give] ? PRODUCTS[d.give].by : 'kiln',
          (n - ours) *
            passes(S, d.who) *
            (d.give === 'cloth' ? 11.5 * S.world : d.give === 'bricks' ? 100 : PRODUCTS[d.give].base * edge(S, d.give)),
        );
        if (MAKES[(PRODUCTS[d.give] || {}).by])
          duty(S, PRODUCTS[d.give].by, (n - ours) * PRODUCTS[d.give].base * edge(S, d.give));
        t += n;
      }
      if (n < d.amount * 0.6) {
        S.trust[d.who] = Math.max(0, S.trust[d.who] - 3);
        tell(S, 'late' + d.who, `${p.name} complains: we delivered too little ${GOODS[d.give]}.`, 'bad');
      } else S.trust[d.who] = Math.min(100, S.trust[d.who] + 0.5);
    } else S.trust[d.who] = Math.min(100, S.trust[d.who] + 0.5);
    d.left--;
    d.ship = S.week;
    if (d.left <= 0) {
      S.depend[d.who] = Math.min(4, S.depend[d.who] + 1);
      say(
        S,
        `The deal with ${p.name} has ended. It knows you need its ${GOODS[d.good]}, so the next one will cost more.`,
        'note',
      );
    }
  }
  for (const k in S.trust) if (S.trust[k] < 40) S.trust[k] = Math.min(40, S.trust[k] + 1); // old quarrels fade
  S.deals = S.deals.filter(d => d.left > 0);
  if (!S.deals.some(d => d.cap != null && FEELS[d.who] === 'tariff')) S.promised = null;
  return t;
}

// ---------- What pushes back. The world moves on, nature strikes, and people ask for a decision. ----------
export const later = (S, id, w) => (S.asks[id] = S.week + w),
  free = (S, id) => (S.asks[id] || 0) <= S.week,
  G1 = (S, id) => S.groups.find(g => g.id === id);
const like = (S, ids, v) => {
  for (const g of S.groups) if (ids === '*' || ids.includes(g.id)) g.trust = clamp(g.trust + v, 0, 100);
};
const covered = S => Math.min(1, ((count(S, 'clinic') + (S.ward ? 1 : 0)) * RULES.serves.clinic) / all(S));
export function lose(S, n) {
  let k = 0;
  for (let i = 0; i < n; i++) {
    const g = S.groups
      .filter(g => g.n > 9 && g.n - g.moved - g.out > 0)
      .sort((a, b) => b.n - a.n || (a.id < b.id ? -1 : 1))[0];
    if (g) {
      g.n--;
      S.folk.dead++;
      k++;
    }
  }
  return k;
}
function flood(S, part) {
  const low = S.lots.filter(l => l.kind === 'cottage' && l.low && l.on),
    n = Math.min(low.length, R(14 * part));
  for (let i = 0; i < n; i++) {
    const l = low.splice(Math.floor(next(S) * low.length), 1)[0];
    l.on = 0;
  }
  S.water = 9;
  S.roads = Math.max(0, S.roads - 26 * part);
  if (S.bridge.open) S.bridge.cond = Math.max(0, S.bridge.cond - 30 * part);
  like(S, '*', -5 * part);
  say(S, `The river has flooded the low streets. ${n} houses are gone, and the roads are damaged.`, 'bad');
}
/** Each question: when it can come up, and what each answer does. The words are in stories.js. */
export const ASKS = {
  ...PLAN_ASKS,
  ...CAPITAL_ASKS,
  strike: {
    can: S => S.week > 60 && !S.strike && G1(S, 'amara').out < G1(S, 'amara').n * 0.15,
    weight: S => 2 + (S.price.cloth > 9 ? 1 : 0) + (S.price.food > 9 ? 2 : 0),
    gap: 110,
    opts: [
      S => {
        S.wage.mill += 6;
        like(S, ['amara', 'davi'], 10);
        like(S, ['yara'], -12);
        like(S, ['themba', 'palesa', 'jonah'], -2);
      },
      S => {
        if (next(S) < clamp(1.1 - G1(S, 'amara').trust / 90, 0.15, 0.9)) {
          S.strike = { at: 'mill', left: 7 };
          say(S, 'The weavers have walked out. The mill stands still.', 'bad', 'amara');
        } else say(S, 'The weavers grumble and go back to work.', 'note', 'amara');
        like(S, ['amara', 'davi'], -5);
      },
      S => {
        like(S, ['amara', 'davi'], -16);
        like(S, ['themba', 'palesa', 'jonah', 'rosa'], -5);
        like(S, ['yara'], 8);
      },
    ],
  },
  kilnpay: {
    can: S => S.week > 90 && linked(S) && !S.strike && S.kiln.jobs > 70,
    weight: () => 2,
    gap: 130,
    opts: [
      S => {
        S.wage.kiln += 6;
        like(S, ['themba', 'palesa'], 10);
        like(S, ['yara'], -5);
      },
      S => {
        if (next(S) < clamp(1.1 - G1(S, 'themba').trust / 90, 0.15, 0.9)) {
          S.strike = { at: 'kiln', left: 8 };
          say(S, 'The brickmakers have walked out. No bricks leave the hill.', 'bad', 'themba');
        } else say(S, 'The brickmakers go back to work, for now.', 'note', 'themba');
        like(S, ['themba', 'palesa'], -5);
      },
      S => {
        pay(S, 'state', 'themba', 3200, 'Public works');
        pay(S, 'state', 'palesa', 2400, 'Public works');
        like(S, ['themba', 'palesa'], 5);
      },
    ],
  },
  owner: {
    can: S => S.week > 70 && !S.relief && !S.stake && S.mill.cap > 60,
    weight: S => 1 + (S.policy.tax > 20 ? 2 : 0) + (S.mill.level ? 1 : 0) + (S.wage.mill > 48 ? 1 : 0),
    gap: 120,
    opts: [
      S => {
        S.relief = true;
        like(S, ['yara'], 16);
        like(S, ['themba', 'amara', 'tomas', 'karel', 'rosa', 'nandi'], -5);
      },
      S => {
        if (next(S) < 0.55) {
          S.mill.cap = 56;
          S.mill.jobs = Math.min(S.mill.jobs, 56);
          say(S, 'Yara Belmonte has shipped a third of the looms to Maluwa. 26 jobs are gone for good.', 'bad', 'yara');
        } else say(S, 'Yara Belmonte stays, for now.', 'note', 'yara');
        like(S, ['yara'], -10);
      },
      S => {
        pay(S, 'state', 'yara', 16000, 'Share of the mill');
        S.stake = true;
        like(S, ['yara'], -6);
        like(S, ['amara', 'davi'], 5);
      },
    ],
  },
  dump: {
    can: S => S.week > 80 && S.policy.tariff <= 30 && !S.shut.maluwa && S.mill.jobs > 30,
    weight: S => (S.policy.tariff <= 15 ? 7 : 4),
    gap: 110,
    opts: [
      S => {
        const e = S.deals.filter(d => d.cap != null && FEELS[d.who] === 'tariff');
        S.policy.tariff = 70;
        for (const d of e) S.trust[d.who] = Math.max(0, S.trust[d.who] - 28);
        S.deals = S.deals.filter(d => !e.includes(d));
        S.promised = null;
        S.trust.maluwa = Math.max(0, S.trust.maluwa - 12);
        S.dump = 60;
        if (e.length) say(S, 'The tariff is back, and the deal with Maluwa is broken.', 'bad');
      },
      S => {
        S.dump = 60;
        S.aid = 60;
        like(S, ['amara', 'davi', 'yara'], 6);
        like(S, ['ines'], -3);
      },
      S => {
        S.dump = 60;
        like(S, ['amara', 'davi'], -9);
        like(S, ['ines', 'tomas'], 4);
      },
    ],
  },
  wall: {
    can: S => S.week > 60 && S.policy.tariff >= 45 && !S.shut.maluwa,
    weight: S => 3 + (S.policy.tariff > 60 ? 2 : 0),
    gap: 110,
    opts: [
      S => {
        S.policy.tariff = 30;
        S.trust.maluwa = Math.min(100, S.trust.maluwa + 10);
      },
      S => {
        S.shut.maluwa = 72;
        S.trust.maluwa = Math.max(0, S.trust.maluwa - 15);
        S.quote.norrhaven *= 1.25;
        say(S, 'Maluwa closes its harbour to you. Norrhaven raises its timber price.', 'bad');
      },
    ],
  },
  // Answered through arrivals.js, which also decides when it comes up
  wave: {
    opts: [
      S => {
        S.wave.gate = 'open';
        like(S, ['nandi', 'rosa'], 5);
        like(S, ['tomas', 'karel'], -3);
        if (S.wave.k === 'war') S.trust.umbeya = Math.min(100, S.trust.umbeya + 15);
      },
      S => {
        S.wave.gate = 'room';
        like(S, ['nandi'], 1);
      },
      S => {
        S.wave.gate = 'shut';
        like(S, ['nandi', 'rosa', 'jonah'], S.wave.k === 'war' ? -9 : -4);
        like(S, ['tomas'], 3);
        if (S.wave.k === 'war') S.trust.umbeya = Math.max(0, S.trust.umbeya - 15);
      },
    ],
  },
  // Only games saved before the waves still meet this one
  boats: {
    can: () => false,
    weight: () => 2,
    gap: 150,
    opts: [
      S => {
        for (const id of ['palesa', 'karel', 'jonah', 'amara']) arrive(S, G1(S, id), 6);
        like(S, ['tomas', 'karel'], -5);
        like(S, ['nandi', 'rosa'], 6);
        S.trust.umbeya = Math.min(100, S.trust.umbeya + 15);
      },
      S => {
        arrive(S, G1(S, 'jonah'), 8);
        pay(S, 'state', 'jonah', 3500, 'Help for newcomers');
        like(S, ['nandi'], 2);
      },
      S => {
        like(S, ['nandi', 'rosa', 'jonah'], -9);
        like(S, ['tomas'], 3);
        S.trust.umbeya = Math.max(0, S.trust.umbeya - 15);
      },
    ],
  },
  flood: {
    opts: [
      S => {
        pay(S, 'state', 'build', 4500, 'Flood');
        S.todo = { id: 'flood', w: S.week + 5, part: 0.4 };
      },
      S => {
        S.todo = { id: 'flood', w: S.week + 5, part: 1 };
      },
    ],
  },
  drought: {
    opts: [
      S => {
        S.drought = 44;
        pay(S, 'state', 'abroad', 9000, 'Emergency grain');
        make(S, 'food', 1400);
        S.price.food = Math.min(S.price.food, 9);
        like(S, ['baraka'], -4);
      },
      S => {
        S.drought = 44;
        pay(S, 'state', 'baraka', 5000, 'Help for farmers');
        like(S, ['baraka'], 8);
      },
      S => {
        S.drought = 44;
        like(S, ['baraka'], -10);
        like(S, ['tomas'], -5);
      },
    ],
  },
  fever: {
    opts: [
      S => {
        S.quarantine = 7;
        S.fever = 7;
        lose(S, R(4 * (1.1 - covered(S))));
        like(S, ['jonah', 'ines'], -8);
      },
      S => {
        pay(S, 'state', 'nandi', 4000, 'Fever');
        pay(S, 'state', 'abroad', 5000, 'Fever');
        S.fever = 9;
        lose(S, R(7 * (1.1 - covered(S))));
        like(S, ['nandi'], 8);
      },
      S => {
        S.fever = 18;
        const n = lose(S, R(26 * (1.15 - covered(S))));
        like(S, '*', -7 * (1.3 - covered(S)));
        say(S, `The fever took ${n} households before it burned out.`, 'bad', 'nandi');
      },
    ],
  },
  default: {
    opts: [
      S => {
        S.pledged = true;
        for (const l of S.loans) {
          l.due = 0;
          l.left = R(l.left * 0.6);
        }
        S.missed = 0;
        like(S, ['jonah'], -14);
        like(S, '*', -3);
      },
      S => {
        S.policy.pension = Math.min(S.policy.pension, 60);
        S.policy.dole = Math.min(S.policy.dole, 30);
        S.policy.tax = Math.max(S.policy.tax, 26);
        S.missed = 0;
        for (const l of S.loans) l.due = 0;
        like(S, '*', -6);
        like(S, ['tomas'], -8);
      },
      S => {
        if (S.loans.some(l => l.who === 'bonds')) like(S, '*', -14);
        S.loans = [];
        S.missed = 0;
        S.credit = 5;
        S.frozen = 192;
        for (const k in PARTNERS) S.trust[k] = Math.max(0, S.trust[k] - 18);
      },
    ],
  },
  closing: {
    opts: [
      S => {
        const f = S.firms.find(f => f.k === S.asks.firm);
        if (!f) return;
        pay(S, 'state', f.k, 6000, 'Help for industry');
        f.cushion = 6000;
        f.low = 0;
        f.leaves = 0;
        f.free = S.week + 96;
        f.mood = Math.max(f.mood, 40);
        f.sad = false;
        like(S, ['karel', 'palesa'], 2);
      },
      S => {
        const f = S.firms.find(f => f.k === S.asks.firm);
        if (!f) return;
        const cost = f.stake ? 6000 : 12000;
        pay(S, 'state', f.k, cost, f.stake ? 'Help for industry' : 'Share of industry');
        f.cushion = cost;
        f.low = 0;
        f.leaves = 0;
        f.mood = Math.max(f.mood, 45);
        f.sad = false;
        f.stake = true;
        like(S, ['yara'], -4);
        like(S, ['karel', 'palesa', 'jonah'], 3);
      },
      () => {},
    ],
  },
  war: {
    opts: [
      S => {
        pay(S, 'state', 'abroad', 7000, 'Help for a partner');
        S.shut[S.asks.warAt] = 14;
        S.trust[S.asks.warAt] = Math.min(100, S.trust[S.asks.warAt] + 30);
        S.depend[S.asks.warAt] = 0;
      },
      S => {
        S.shut[S.asks.warAt] = 56;
      },
    ],
  },
  // The miners abroad stop work. Ships at sea still arrive, and a full store helps over the rest.
  pits: {
    side: 'both',
    can: S => S.week > 100 && S.power > 0 && !S.pits,
    weight: () => 2,
    gap: 336,
    opts: [
      S => {
        S.pits = Grid.PITS;
        const n = Math.max(20, Math.ceil(Grid.coalNeed(S) * 8));
        pay(S, 'state', 'abroad', n * 5, 'Coal for electric power');
        S.orders.push({ g: 'coal', n, w: S.week + SHIP });
      },
      S => {
        S.pits = Grid.PITS;
        S.policy.first = 1;
        like(S, ['yara', 'davi'], -4);
        like(S, ['tomas', 'rosa'], 2);
      },
      S => {
        S.pits = Grid.PITS;
      },
    ],
  },
};
export function events(S) {
  develop(S);
  if (S.ask && S.week - S.ask.w > 3) answer(S, ASKS[S.ask.id].opts.length - 1); // silence is also an answer
  if (S.todo && S.week >= S.todo.w) {
    if (S.todo.id === 'flood') flood(S, S.todo.part);
    S.todo = null;
  }
  // Partners change their minds, prices drift, dependence fades while you buy elsewhere
  if (S.week % 24 === 0)
    for (const k in PARTNERS) {
      S.quote[k] = clamp(S.quote[k] * (0.86 + next(S) * 0.3), 0.75, 1.5);
      if (!S.deals.some(d => d.who === k)) S.depend[k] = Math.max(0, S.depend[k] - 1);
      if (S.week > 60 && next(S) < 0.3) {
        const l = PARTNERS[k].wants.filter(w => w !== S.wants[k] && !(w === 'access' && S.side === 'plan')),
          w = l[Math.floor(next(S) * l.length)] || S.wants[k];
        S.wants[k] = w;
        if (!S.shut[k]) say(S, `${PARTNERS[k].name} has changed course. ${wantText(S, k)}`, 'note');
      }
    }
  if (S.side !== 'plan' && S.week % 100 === 0 && S.mill.level < Math.min(6, S.week / 100))
    say(S, 'Davi Santor: "Foreign mills run newer looms than ours. Every year we fall further behind."', 'bad', 'davi');
  const pc = PACE[S.pace],
    lead = pc.lead;
  for (const e of S.plan) {
    if (e.w - S.week === lead && e.id === 'flood' && !S.dredged)
      say(S, 'Jonah Reef: "The river stands higher every week. I have seen this before."', 'bad', 'jonah');
    if (e.w - S.week === lead && e.id === 'drought')
      say(S, 'Baraka Mosi: "No rain for a month. The ground is cracking."', 'bad', 'baraka');
    if (e.w - S.week === lead && e.id === 'fever')
      say(S, 'Nandi Marule: "Three sailors with the same fever this week. We need more beds."', 'bad', 'nandi');
  }
  // The rival port signs the partners you leave alone, and draws families when life there is better
  for (const k in S.rival.taken) if (--S.rival.taken[k] <= 0) delete S.rival.taken[k];
  if (S.week % 12 === 0)
    S.rival.life = clamp(S.rival.life + 0.55 + (next(S) - 0.5) * 3 + Object.keys(S.rival.taken).length * 0.25, 30, 68);
  if (S.week > 40 && S.week % 20 === 0) {
    const open = Object.keys(PARTNERS).filter(k => !S.rival.taken[k] && !S.shut[k] && !S.deals.some(d => d.who === k));
    if (open.length && next(S) < 0.6) {
      const k = open[Math.floor(next(S) * open.length)];
      S.rival.taken[k] = 56;
      say(S, `${RIVAL} has signed a deal with ${PARTNERS[k].name}. It will be harder for you to win them.`, 'bad');
    }
  }
  if (S.week % 6 === 0 && S.rival.life > approval(S) + 4 && !S.closed) {
    const g = S.groups
      .filter(g => g.n > 14 && !['pension', 'owner'].includes(person(g.id).work) && g.n - g.out - g.moved > 0)
      .sort((a, b) => a.trust - b.trust || (a.id < b.id ? -1 : 1))[0];
    if (g) {
      leave(S, g);
      tell(S, 'rival', `Families are moving to ${RIVAL}. They say life is better there.`, 'bad', g.id, 60);
    }
  }
  if (S.missed >= 10 && !S.ask && S.loans.length) {
    S.ask = { id: 'default', w: S.week };
    S.lastAsk = S.week;
    return;
  }
  if (S.ask || S.todo || S.week - S.lastAsk < pc.quiet) return;
  const e = S.plan.find(e => S.week >= e.w);
  if (e) {
    S.plan = S.plan.filter(x => x !== e);
    if (e.id === 'flood' && S.dredged)
      return say(S, 'High water passed the town. The dredged river took it all.', 'good');
    if (e.id === 'war') {
      const d = S.deals.slice().sort((a, b) => b.size * b.price - a.size * a.price)[0];
      if (!d) return;
      S.asks.warAt = d.who;
    }
    S.ask = { id: e.id, w: S.week };
    S.lastAsk = S.week;
    return;
  }
  if (S.week >= S.nextAsk && !S.plan.some(e => e.w - S.week < pc.quiet)) {
    const list = Object.entries(ASKS).filter(
        ([k, a]) =>
          a.can && (a.side === S.side || a.side === 'both' || (!a.side && (S.side !== 'plan' || k === 'boats'))) && free(S, k) && a.can(S),
      ),
      tot = sum(list, ([, a]) => a.weight(S));
    S.nextAsk = S.week + pc.gap + Math.floor(next(S) * 10);
    if (!list.length) return;
    let x = next(S) * tot;
    const hit = list.find(([, a]) => (x -= a.weight(S)) <= 0) || list[0];
    hit[1].before?.(S);
    S.ask = { id: hit[0], w: S.week };
    S.lastAsk = S.week;
  }
}
// ---------- Loans. Money today against freedom tomorrow. ----------
export const debt = S => sum(S.loans, l => l.left) + Math.max(0, -S.money.state);
export const rateOf = (S, base) => R((base + (60 - S.credit) * 0.08) * 10) / 10;
export const weekly = l => (l.left ? R(l.first / l.weeks) + R((l.left * l.rate) / 100 / YEAR) : 0);
export function meets(S, c) {
  if (c.k === 'build') return count(S, c.plan, c.d) >= c.n;
  const v = S.policy[c.k];
  return c.max != null ? v <= c.max : v >= c.min;
}
/** What the fund will ask for: the building the town lacks most, and policies that hurt somebody. Shown before you sign. */
export function terms(S) {
  const n = all(S),
    P = S.policy,
    turn = Math.floor(S.week / 24),
    builds = [
      ['clinic', (count(S, 'clinic') * RULES.serves.clinic) / n],
      ['school', (count(S, 'school') * RULES.serves.school) / Math.max(1, pupils(S))],
      ['flats', homes(S) / n],
      ['park', count(S, 'park') / 3],
    ]
      .sort((a, b) => a[1] - b[1])
      .map(([plan]) => {
        const free = ['quarry', 'harbour', 'old'].filter(d => site(S, plan, d) != null),
          d = free.find(d => !count(S, plan, d)) || free[0];
        return d && { k: 'build', plan, d, n: count(S, plan, d) + 1 };
      })
      .filter(Boolean),
    hard = [
      P.pension > 80 && { k: 'pension', max: 80 },
      P.tariff > 30 && { k: 'tariff', max: 30 },
      P.dole > 40 && { k: 'dole', max: 40 },
      P.tax < 20 && { k: 'tax', min: 20 },
      P.primary < 100 && { k: 'primary', min: 100 },
    ].filter(Boolean);
  if (P.upkeep < 100 || !hard.length) hard.push({ k: 'upkeep', min: 100 });
  return [builds[0], hard[turn % hard.length], hard.length > 1 ? hard[(turn + 1) % hard.length] : builds[1]].filter(Boolean);
}
/** The parts of a loan from the fund: the more money, the more conditions */
export function fundParts(S, size) {
  const c = terms(S).slice(0, { 24000: 1, 36000: 2 }[size] || 3),
    a = size / (c.length + 1);
  return [{ a }, ...c.map(c => ({ a, c }))];
}
export function mayBorrow(S, who, size) {
  const L = LENDERS[who],
    z = L && L.sizes.find(z => z[0] === size);
  if (!z) return 'Unknown loan.';
  if (S.frozen) return `Nobody lends to a town that did not pay. Ask again in ${Math.ceil(S.frozen / YEAR)} years.`;
  if (S.loans.some(l => l.who === who)) return 'You still owe money here. Pay that back first.';
  if (S.side === 'plan' && who !== 'bank') return 'Not open to a planned economy.';
  if (who === 'bonds' && approval(S) < 42) return 'People do not trust you enough to lend you their savings.';
  if (who === 'bank' && debt(S) + size > 15000 + S.credit * 800)
    return 'The bank thinks you owe too much already. Ask for less.';
  if (who === 'fund' && debt(S) > 60000) return 'The fund does not lend to a town this deep in debt.';
  return null;
}
export function loans(S) {
  if (S.frozen) S.frozen--;
  const from = l => (l.who === 'bonds' ? null : 'abroad'),
    give = (l, a) => {
      let got = 0;
      if (l.who === 'bonds') {
        const rich = sum(S.groups, g => S.money[g.id]);
        for (const g of S.groups)
          got += pay(S, g.id, 'state', Math.min(S.money[g.id], (a * S.money[g.id]) / Math.max(1, rich)), 'Loans');
      } else got = pay(S, 'abroad', 'state', a, 'Loans');
      l.left += got;
      l.first += got;
      return got;
    };
  const back = (l, a, why) => {
    if (from(l)) return pay(S, 'state', 'abroad', a, why);
    let t = 0;
    const n = all(S);
    for (const g of S.groups) t += pay(S, 'state', g.id, (a * g.n) / n, why);
    return t;
  };
  for (const l of S.loans) {
    if (l.open.length && S.week >= l.next) {
      const p = l.open[0];
      if (!p.c || meets(S, p.c)) {
        const a = give(l, p.a);
        if (p.c) l.kept.push(p.c);
        l.open.shift();
        l.next = S.week + 12;
        if (l.who === 'fund')
          say(
            S,
            l.open.length
              ? `The fund has paid ${a.toLocaleString('en')}. The next part waits for its condition.`
              : 'The fund has paid the last part.',
            'good',
          );
        else say(S, `${LENDERS[l.who].name}: ${a.toLocaleString('en')} has arrived.`, 'good');
      } else if (S.week === l.next + 72) {
        l.open = [];
        say(S, 'The fund has lost patience. The rest of the loan will not come.', 'bad');
        S.credit = Math.max(0, S.credit - 8);
      }
    }
    // a promise to the fund holds as long as the loan does
    for (const c of l.kept || [])
      if (!l.broke && c.k !== 'build' && !meets(S, c)) {
        l.broke = true;
        l.rate = R((l.rate + 6) * 10) / 10;
        l.open = [];
        S.credit = Math.max(0, S.credit - 12);
        say(S, 'You broke your promise to the fund. The interest goes up by 6 points, and no more money comes.', 'bad');
      }
    if (S.week < l.start || !l.left) continue;
    const interest = R((l.left * l.rate) / 100 / YEAR),
      part = Math.min(l.left, R(l.first / l.weeks)),
      grace = S.week < l.start + 24,
      need = interest + (grace ? 0 : part);
    if (S.money.state - need < RULES.limitDebt) {
      l.left += interest;
      S.missed++;
      S.credit = Math.max(0, S.credit - 1.2);
      if (l.who === 'bonds') like(S, '*', -0.6);
      tell(
        S,
        'missed',
        'The town missed a loan payment. If this goes on, the lenders will come to collect.',
        'bad',
        null,
        20,
      );
      continue;
    }
    back(l, interest, 'Interest');
    if (!grace)
      l.left -= from(l)
        ? back(l, part, 'Loans paid back')
        : Math.min(l.left, Math.max(1, back(l, part, 'Loans paid back')));
    S.credit = Math.min(90, S.credit + 0.08);
    S.missed = Math.max(0, S.missed - 0.5);
  }
  for (const l of S.loans)
    if (l.left <= 0 && !l.open.length && S.week > l.start + 1) {
      S.credit = Math.min(90, S.credit + 5);
      say(S, `The loan from ${LENDERS[l.who].name} is paid back.`, 'good');
    }
  S.loans = S.loans.filter(l => l.left > 0 || l.open.length || S.week <= l.start + 1);
}
// Looking away is cheap once. People count, and each time costs more trust than the last.
export const HARSH = {
  breadline: 2,
  books: 2,
  bankrun: 2,
  strike: 2,
  dump: 2,
  boats: 2,
  wave: 2,
  flood: 1,
  drought: 2,
  fever: 2,
  default: 2,
};
function answer(S, i) {
  const a = ASKS[S.ask.id],
    id = S.ask.id;
  S.ask = null;
  if (a.gap) later(S, id, a.gap);
  a.opts[i](S);
  if (HARSH[id] === i) {
    S.hard++;
    if (S.hard > 1) {
      like(S, '*', -3 * (S.hard - 1));
      say(S, `Rosa Quill: "That is ${S.hard} times now that we were left alone. People are counting."`, 'bad', 'rosa');
    }
  }
}

// ---------- Decisions. The game is the start number plus this list, so every game can be replayed. ----------
export function act(S, a, byFoe = false) {
  const done = () => {
    if (!byFoe) S.log.push([S.week, a]); // the opponent's orders follow from the rules, so a replay repeats them
    return null;
  };
  if (a.t === 'continue') {
    if (!S.over) return 'The term is not over yet.';
    if (!goesOn(S)) return S.over.rising ? 'The people have ended your government.' : 'The campaign is over.';
    const won = S.over.won;
    S.over = null;
    S.term++;
    S.nextAsk = Math.max(S.nextAsk, S.week + 20);
    fate(S);
    say(
      S,
      debt(S) > 0
        ? `A new term begins. The debt of ${debt(S).toLocaleString('en')} is still yours.`
        : 'A new term begins.',
      'note',
    );
    if (handOver(S, won))
      say(
        S,
        won
          ? 'You are back in office. What you promised is now due.'
          : `${foe(S).name} governs now. You lead the opposition.`,
        won ? 'good' : 'bad',
      );
    return done();
  }
  if (S.over) return 'The vote is over.';
  if (a.t !== 'pace') {
    const r = actFoe(S, a, byFoe);
    if (r !== undefined) return r === null ? done() : r;
  }
  if (a.t === 'doctors') {
    const no = noDoctors(S);
    if (no) return no;
    pay(S, 'state', 'nandi', 1000, 'Fever');
    pay(S, 'state', 'abroad', DOCTORS.cost - 1000, 'Fever');
    doctorsHelp(S);
    S.doctors = DOCTORS.stay;
    say(
      S,
      S.fever
        ? 'The doctors have arrived, and fewer people fall ill.'
        : 'The doctors have arrived, and the fever is over.',
      'good',
      'nandi',
    );
    return done();
  }
  if (S.side === 'plan') {
    const r = actPlan(S, a);
    if (r !== undefined) return r === null ? done() : r;
  } else {
    const r = actCapital(S, a);
    if (r !== undefined) return r === null ? done() : r;
  }
  switch (a.t) {
    case 'borrow': {
      const no = mayBorrow(S, a.who, a.size);
      if (no) return no;
      const L = LENDERS[a.who],
        z = L.sizes.find(z => z[0] === a.size),
        parts = a.who === 'fund' ? fundParts(S, a.size) : [{ a: a.size }];
      S.loans.push({
        who: a.who,
        left: 0,
        first: 0,
        rate: Math.max(1, rateOf(S, z[1])),
        weeks: L.weeks,
        start: S.week + L.wait + 1,
        next: S.week + L.wait,
        open: parts,
        kept: [],
      });
      if (!L.wait) loans(S);
      return done();
    }
    case 'repay': {
      const l = S.loans.find(l => l.who === a.who);
      if (!l) return 'No such loan.';
      if (l.left > S.money.state) return 'The town does not have that much.';
      const x = l.left;
      if (a.who === 'bonds') {
        let t = 0;
        const n = all(S);
        S.groups.forEach((g, i) => {
          t += pay(S, 'state', g.id, i === S.groups.length - 1 ? x - t : Math.floor((x * g.n) / n), 'Loans paid back');
        });
      } else pay(S, 'state', 'abroad', x, 'Loans paid back');
      S.loans = S.loans.filter(q => q !== l);
      S.credit = Math.min(90, S.credit + 5);
      say(S, `You paid back ${LENDERS[a.who].name} early.`, 'good');
      return done();
    }
    case 'pace': {
      if (!PACE[a.v]) return 'Unknown level.';
      S.pace = a.v;
      S.nextAsk = Math.max(S.nextAsk, S.week + PACE[a.v].quiet);
      return done();
    }
    case 'gate': {
      const no = gate(S, a.v);
      return no || done();
    }
    case 'answer': {
      if (!S.ask || S.ask.id !== a.id || !ASKS[a.id].opts[a.v]) return 'Nobody is asking that now.';
      answer(S, a.v);
      return done();
    }
    case 'build': {
      const pl = PLANS[a.plan];
      if (!pl || !BIDS[a.bid] || (pl.where && !DISTRICTS[a.d])) return 'Unknown plan.';
      if ((S.side === 'plan') !== (a.bid === 'state')) return 'This crew does not exist here.';
      if (a.bid === 'own' && !S.policy.dept) return 'You have no town building crew. Set one up in the budget.';
      const lot = site(S, a.plan, a.d);
      if (lot == null) return block(S, a.plan, a.d);
      if (S.projects.length >= 4) return 'Four sites are open already. The crews cannot take a fifth.';
      const c = price(S, a.plan, a.bid, a.d),
        quarter = R(c / 400) * 100;
      S.projects.push({
        id: S.seq++,
        plan: a.plan,
        d: pl.where ? a.d : (S.lots.find(l => l.id === lot) || {}).d || null,
        bid: a.bid,
        lot,
        parts: [quarter, quarter, quarter, c - 3 * quarter],
        paid: 0,
        done: 0,
        wait: null,
        since: S.week,
      });
      return done();
    }
    case 'buy': {
      const g = a.g,
        n = a.n;
      if (!OPEN[g] || !Number.isInteger(n) || n < 1 || n > Math.max(100, ...OPEN[g].sizes)) return 'Unknown order.';
      if (OPEN[g].plan && S.side !== 'plan') return `The shops bring in foreign ${GOODS[g]} by themselves.`;
      if (S.side === 'plan' && g in Firm.STORE && !S.firms.some(f => MAKES[f.k] === g))
        return `Without a factory of your own, nobody here can sell ${GOODS[g]} on.`;
      if (S.side !== 'plan' && g in Firm.STORE && S.own[g] + ordered(S, g) + n > Firm.STORE[g])
        return `Your warehouse holds ${Firm.STORE[g]} ${GOODS[g]} at most.`;
      const c = R(openPrice(S, g, n) * n);
      if (c > S.money.state) return 'The town does not have that much money. A loan could help.';
      if (S.fx < c) return `This needs ${c.toLocaleString('en')} in foreign money. Sell something abroad first.`;
      pay(S, 'state', 'abroad', c, OPEN[g].label);
      S.heat[g] = Math.min(2.5, S.heat[g] * (1 + OPEN[g].heat * n));
      if (OPEN[g].world) S.px[g].d = Math.min(1.7, S.px[g].d + (0.01 * n) / PRODUCTS[g].norm); // a buyer lifts a weak price a little
      S.orders.push({ g, n, w: S.week + SHIP });
      return done();
    }
    case 'resell': {
      const g = a.g,
        n = a.n;
      if (!(g in Firm.BACK) || !Number.isInteger(n) || n < 1) return 'The town cannot sell this.';
      if (S.side === 'plan' && g in Firm.STORE) return 'State factories sell their goods themselves.';
      if (S.quarantine) return 'The harbour is closed.';
      if (n > Firm.mine(S, g))
        return g in Firm.STORE ? 'The town does not own that many.' : 'Your building sites need the rest.';
      const v = Firm.sellPrice(S, g, n) * n;
      use(S, g, n);
      if (g in Firm.STORE) {
        S.own[g] -= n;
        S.px[g].d = Math.max(0.4, S.px[g].d - (0.01 * n) / PRODUCTS[g].norm);
      } else S.heat[g] = Math.max(0.5, S.heat[g] * (1 - Math.min(0.4, OPEN[g].heat * n)));
      pay(S, 'abroad', 'state', v, 'Goods sold');
      return done();
    }
    case 'renew': {
      const f = S.firms.find(f => f.k === a.k);
      if (!f || S.week < f.born + 48) return 'Its machines are still new.';
      const n = RENEW * f.size;
      if (S.goods.machines < n) return `This needs ${n} machines in your yard.`;
      use(S, 'machines', n);
      pay(S, f.k, 'state', Math.min(S.money[f.k], n * 400), 'Machines sold');
      f.born = S.week - 24;
      if (f.mood != null) f.mood = Math.min(100, f.mood + 6);
      say(S, `The ${FIRMS[f.k].name.toLowerCase()} runs on new machines and is ahead of the others again.`, 'good');
      return done();
    }
    case 'export': {
      if (!PRODUCTS[a.g]) return 'Unknown product.';
      S.sell[a.g] = !!a.v;
      return done();
    }
    case 'sellall': {
      if (!PRODUCTS[a.g]) return 'Unknown product.';
      if (S.quarantine) return 'The harbour is closed.';
      const n = spare(S, a.g);
      if (n < 1) return 'There is nothing to sell now.';
      const v = R(n * worldPrice(S, a.g));
      exportSale(S, a.g, n);
      say(S, `${n} ${GOODS[a.g]} sold abroad for ${v.toLocaleString('en')}.`, 'good');
      return done();
    }
    case 'invite': {
      const j = courts(S, a.k, a.pull);
      if (!j.ok) return j.why;
      const F = FIRMS[a.k],
        lot = plot(S, a.k),
        own = S.firms.find(f => f.k === a.k);
      pay(S, 'abroad', a.k, 9000);
      pay(S, a.k, 'build', 6000);
      S.build.work += 160;
      if (a.pull === 'grant') pay(S, 'state', a.k, 8000, 'Grants for industry');
      like(S, ['karel'], 2);
      if (a.pull !== 'none') like(S, ['ines', 'yara'], -3);
      if (own) {
        own.grow = 16;
        if (a.pull === 'free') own.free = Math.max(own.free, S.week) + 192;
        own.built = S.week;
        say(S, `The ${F.name.toLowerCase()} is adding another hall.`, 'good');
      } else {
        S.firms.push({
          mood: Firm.MOOD.start,
          glad: 0,
          sour: 0,
          built: S.week + 20,
          k: a.k,
          lot,
          size: 1,
          want: 0,
          hands: 0,
          free: a.pull === 'free' ? S.week + 212 : 0,
          low: 0,
          leaves: 0,
          grow: 0,
          rest: 0,
          stake: false,
          born: S.week + 20,
        });
        S.lots.find(l => l.id === lot).rise = 20;
        say(
          S,
          `${F.firm} is building a ${F.name.toLowerCase()} in ${DISTRICTS[S.lots.find(l => l.id === lot).d]}. It opens in five months.`,
          'good',
        );
      }
      return done();
    }
    case 'settle': {
      if (!S.strike) return 'Nobody is on strike.';
      const at = S.strike.at;
      S.wage[at] += 6;
      S.strike = null;
      for (const g of S.groups) if (person(g.id).work === at) g.trust = Math.min(100, g.trust + 5);
      say(S, 'You settled the strike. The raise is for good.', 'good');
      return done();
    }
    case 'stop': {
      const p = S.projects.find(p => p.id === a.id);
      if (!p) return 'Not found.';
      S.projects = S.projects.filter(q => q !== p);
      say(S, `You stopped the work: ${PLANS[p.plan].name}. The money already paid is gone.`, 'bad');
      for (const g of S.groups) if (!p.d || person(g.id).home === p.d) g.trust = Math.max(0, g.trust - 3);
      return done();
    }
    case 'policy': {
      const lim = {
        tax: [10, 34],
        tariff: [0, 100],
        upkeep: [0, 130],
        dole: [0, 80],
        patrol: [0, 100],
        jobs: [0, 40],
        oldplaces: [0, 60],
        oldshare: [0, 90],
        pension: [50, 150],
        bread: [0, 50],
        duty: [0, 30],
        wealth: [0, 50],
        reserve: [10, 60],
        primary: [0, 150],
        trades: [0, 150],
        university: [0, 150],
        tarFood: [0, 60],
        tarGoods: [0, 60],
        coal: [0, 12],
        first: [0, 2],
      };
      if (a.k === 'dept' || a.k === 'stalls') {
        if (a.k === 'stalls' && a.v && !S.policy.stalls)
          for (const g of S.groups) if (g.id === 'ines') g.trust = Math.max(0, g.trust - 4);
        S.policy[a.k] = !!a.v;
      } else if (lim[a.k] && Number.isInteger(a.v)) S.policy[a.k] = clamp(a.v, ...lim[a.k]);
      else return 'Unknown setting.';
      if (a.k === 'tariff' || a.k === 'tarFood' || a.k === 'tarGoods')
        for (const d of S.deals.filter(d => d.cap != null && FEELS[d.who] === a.k && S.policy[a.k] > d.cap)) {
          S.trust[d.who] = Math.max(0, S.trust[d.who] - 28);
          S.deals = S.deals.filter(x => x !== d);
          if (a.k === 'tariff') S.promised = null;
          say(S, `You raised the tariff and broke the deal with ${PARTNERS[d.who].name}. They will remember.`, 'bad');
        }
      return done();
    }
    case 'deal': {
      const p = PARTNERS[a.who];
      if (!p || !OFFERS[a.offer]) return 'Unknown offer.';
      const good = a.good || goodFor(S, a.who, a.size);
      if (!SIZES[good] || !SIZES[good].includes(a.size)) return 'Unknown offer.';
      if (S.deals.some(d => d.who === a.who)) return `You already have a deal with ${p.name}.`;
      const j = judge(S, a.who, a.size, a.offer, good);
      if (!j.ok) return j.why;
      const cap = a.offer === 'access10' ? 10 : a.offer === 'access30' ? 30 : null;
      const key = FEELS[a.who];
      if (cap != null && S.policy[key] > cap) S.policy[key] = cap;
      if (cap != null && key === 'tariff') S.promised = cap;
      S.deals.push({
        who: a.who,
        good,
        size: a.size,
        offer: a.offer,
        price: quote(S, a.who, good),
        give: j.amount ? a.offer : null,
        amount: j.amount,
        cap,
        left: 24,
        ship: null,
      });
      say(
        S,
        `Deal with ${p.name} signed for two years: ${a.size} ${a.size === 1 && good === 'machines' ? 'machine' : GOODS[good]} a month.`,
        'good',
      );
      return done();
    }
    case 'cancel': {
      const d = S.deals.find(d => d.who === a.who);
      if (!d) return 'No such deal.';
      S.deals = S.deals.filter(x => x !== d);
      S.trust[a.who] = Math.max(0, S.trust[a.who] - 20);
      if (FEELS[a.who] === 'tariff') S.promised = null;
      say(S, `You cancelled the deal with ${PARTNERS[a.who].name}.`, 'bad');
      return done();
    }
  }
  return 'Unknown decision.';
}
/** Play a finished list of decisions again from the start. */
export function replay(town, seed, log, until, pace, side) {
  const S = newGame(town, seed, pace, side);
  let i = 0;
  for (;;) {
    while (i < log.length && log[i][0] === S.week) act(S, log[i++][1]);
    if (S.week >= until || S.over) return S;
    step(S);
  }
}
/** Real time to weeks. The rules never see the frame rate, so game speed cannot change a result. */
export class Clock {
  constructor() {
    this.speed = 1;
    this.rest = 0;
  }
  weeks(ms) {
    this.rest += (Math.min(ms, 250) * this.speed) / 4000; // four seconds a week at 1×
    const n = Math.floor(this.rest);
    this.rest -= n;
    return n;
  }
}
