// CommCap rules. No graphics, no DOM, no clock: state in, state + events out.
// The whole state is plain JSON, so this file can be ported to Unreal (C++ or Blueprint) one function at a time.
// Every number to tune is in RULES.

export const IND = ['income', 'equality', 'care', 'goods', 'freedom', 'safety'];
export const other = s => (s === 'cap' ? 'com' : 'cap');

export const RULES = {
  turns: 24, toWin: 9, actions: 3,
  startFunds: 60, startArmy: 40,
  // Where life drifts to under each system. Same total for both: they fail in different places.
  system: {
    cap: [74, 26, 36, 82, 64, 58],
    com: [46, 80, 78, 38, 32, 66],
  },
  // A reformed course fixes part of the weak side and costs money each turn.
  reformShift: { cap: [-6, 16, 16, -4, 2, 2], com: [4, -8, -6, 16, 18, 0] },
  reformCost: 1.6, // funds per territory per turn
  drift: 0.12,
  funds: { cap: 0.50, com: 0.63 }, // funds per point of economy at income 60
  army: { cap: [3, 0.7], com: [3, 0.9] }, // base, per territory
  armyCap: 120,
  calm: 54, unrestRate: 0.75,
  diplomacy: { cost: 8, push: 18 },
  trade: { cost: 28, push: 20, perTurn: 4, turns: 5, funds: 3, lives: { cap: [10, -6, 0, 12, 0, 0], com: [4, 8, 10, 0, -4, 2] } },
  guard: { cost: 14, troops: 8, push: 14, perTurn: 2, turns: 5, lives: [0, 0, 0, 0, -6, 14] },
  relief: { cost: 24, calm: 26, lift: 14 },
  force: { cost: 10, sizes: [0.4, 0.7, 1], homeAnger: 5, worldAnger: 6, luck: 0.2 },
  occupation: { lives: [-18, -6, -14, -24, -20, -34], unrest: 45, turns: 5, perTurn: 3 },
  aid: 0.7, // largest share of its army a major power can send
};

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const byId = (g, id) => g.lands.find(t => t.id === id);
export const landsOf = (g, s) => g.lands.filter(t => t.owner === s);
export const majorsOf = (g, s) => g.lands.filter(t => t.major === s);
/** Support for a side, -100..100. At 100 the territory joins. */
export const toward = (t, s) => (s === 'cap' ? t.lean : -t.lean);

export function rand(g) { // mulberry32, seed kept in the state so games can be replayed
  g.seed = (g.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(g.seed ^ (g.seed >>> 15), 1 | g.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function createGame(data, borders, { human = 'cap', seed = 1 } = {}) {
  const links = {};
  data.territories.forEach(t => (links[t.id] = new Set()));
  const join = (a, b) => { links[a].add(b); links[b].add(a); };
  borders.forEach(([a, b]) => join(a, b));
  data.territories.forEach(t => t.links.forEach(l => join(t.id, l)));
  const bloc = () => ({ funds: RULES.startFunds, army: RULES.startArmy, reform: false, wars: 0 });
  return {
    version: 1, seed: seed | 0, turn: 1, human, side: human, first: human, actionsLeft: RULES.actions,
    blocs: { cap: bloc(), com: bloc() }, pending: null, over: null,
    lands: data.territories.map(t => ({
      id: t.id, owner: t.major, major: t.major, lean: 0, unrest: t.major ? 15 : 0,
      economy: t.economy, defence: t.defence, values: t.values.slice(),
      lives: t.lives.slice(), before: t.lives.slice(),
      deals: {}, guards: {}, occupied: 0, touched: {}, story: null, links: [...links[t.id]],
    })),
  };
}

/** How well life there matches what its people care about, 0..100. */
export function wellbeing(t, lives = t.lives) {
  let n = 0, d = 0;
  t.values.forEach((v, i) => { n += v * lives[i]; d += v; });
  return n / d;
}

/** People judge a bloc by how its own citizens live. 0.55..1.45, multiplies every peaceful move. */
export function appeal(g, s, t) {
  const own = landsOf(g, s);
  if (!own.length) return 0.55;
  const avg = IND.map((_, i) => own.reduce((a, o) => a + o.lives[i], 0) / own.length);
  return clamp(1 + (wellbeing(t, avg) - 54) / 28, 0.55, 1.45);
}

export const canReach = (g, s, t) => t.links.some(id => byId(g, id).owner === s);
const guardOf = t => Object.values(t.guards).reduce((a, x) => a + x.troops, 0);
export const defenceOf = t => t.defence + guardOf(t);

/** Chance the attacker wins, given both sides' luck. */
export function odds(att, def) {
  const L = RULES.force.luck, n = 24; let w = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (att * (1 - L + 2 * L * (i + .5) / n) > def * (1 - L + 2 * L * (j + .5) / n)) w++;
  }
  return w / (n * n);
}

/** Chance that an attacked territory calls in a major power of the other side. */
export function appealChance(g, s, t) {
  if (t.owner === other(s) || t.guards[other(s)] || t.deals[other(s)]) return 1;
  return clamp(0.6 - toward(t, s) / 160 + g.blocs[s].wars * 0.08, 0.1, 0.95);
}

const freshness = (t, s, kind) => (t.touched[s + kind] ? 0.55 : 1);

/** Every move a side could make on a territory, with price, forecast and the reason it is blocked. */
export function movesOn(g, s, id) {
  const t = byId(g, id), b = g.blocs[s], m = appeal(g, s, t), R = RULES, out = [];
  const add = (type, cost, blocked, x) => out.push({
    type, cost, ...x,
    blocked: g.over ? 'The game is over' : g.pending ? 'A war is being decided' : g.actionsLeft < 1 ? 'No actions left this turn'
      : blocked || (b.funds < cost ? 'Not enough funds' : null),
  });
  if (t.owner === s) {
    add('relief', R.relief.cost, t.touched[s + 'relief'] ? 'Already helped this turn' : null, { calm: R.relief.calm });
    return out;
  }
  const enemy = t.owner === other(s);
  if (enemy) {
    add('diplomacy', R.diplomacy.cost, null, { unrest: Math.round(9 * m * freshness(t, s, 'diplomacy')) });
  } else {
    add('diplomacy', R.diplomacy.cost, null, { push: Math.round(R.diplomacy.push * m * freshness(t, s, 'diplomacy')) });
    add('trade', R.trade.cost, t.deals[s] ? 'Your trade deal is still running' : null, { push: Math.round(R.trade.push * m), perTurn: R.trade.perTurn, turns: R.trade.turns });
    add('guard', R.guard.cost, t.guards[s] ? 'Your troops are already stationed there' : b.army < R.guard.troops ? 'Not enough army' : null,
      { push: Math.round(R.guard.push * m), perTurn: R.guard.perTurn, turns: R.guard.turns, troops: R.guard.troops });
  }
  add('force', R.force.cost, t.major ? 'A homeland cannot be invaded; it can only fall from within'
    : t.guards[s] || t.deals[s] ? 'You have a deal with them' : !canReach(g, s, t) ? 'You have no territory next to it' : b.army < 10 ? 'Army too small' : null,
  { chance: appealChance(g, s, t), sizes: R.force.sizes.map(f => {
    const n = Math.floor(b.army * f), aid = Math.floor(g.blocs[other(s)].army * R.aid);
    return { troops: n, alone: odds(n, defenceOf(t)), allied: odds(n, defenceOf(t) + aid) };
  }) });
  return out;
}

const live = (t, d) => { t.lives = t.lives.map((x, i) => clamp(x + d[i], 3, 97)); };

function shift(g, t, s, amount, ev) {
  t.lean = clamp(t.lean + (s === 'cap' ? amount : -amount), -100, 100);
  if (toward(t, s) >= 100 && !t.owner) joinBloc(g, t, s, 'choice', ev);
}

function sendHome(g, t) {
  for (const s in t.guards) g.blocs[s].army = Math.min(RULES.armyCap, g.blocs[s].army + t.guards[s].troops);
  t.guards = {}; t.deals = {};
}

function joinBloc(g, t, s, how, ev) {
  sendHome(g, t);
  t.owner = s; t.lean = 0; t.before = t.lives.slice(); t.story = how;
  t.unrest = how === 'conquest' ? RULES.occupation.unrest : how === 'alliance' ? 8 : 15;
  t.occupied = how === 'conquest' ? RULES.occupation.turns : 0;
  ev.push({ e: 'join', id: t.id, side: s, how });
  checkWin(g, ev);
}

/** The attacked territory picks the opposing major power: the calmer one, with a preference for a neighbour. */
export function pickAlly(g, t, s) {
  return majorsOf(g, s).filter(m => m.owner === s)
    .map(m => ({ m, v: (t.links.includes(m.id) ? 30 : 0) + wellbeing(t, m.lives) - m.unrest * 0.5 }))
    .sort((a, b) => b.v - a.v)[0]?.m.id ?? null;
}

/** Make a move. Returns events. A force move may leave g.pending set: answer it with sendAid(). */
export function act(g, move) {
  const { type, id, size = 1 } = move, s = g.side, t = byId(g, id), b = g.blocs[s], ev = [];
  const m = movesOn(g, s, id).find(x => x.type === type);
  if (!m) throw new Error('Unknown move ' + type);
  if (m.blocked) throw new Error(m.blocked);
  b.funds -= m.cost; g.actionsLeft--;
  ev.push({ e: 'move', type, id, side: s, push: m.push, unrest: m.unrest });
  if (type === 'diplomacy') {
    t.touched[s + type] = 1;
    if (t.owner) { t.unrest = clamp(t.unrest + m.unrest, 0, 100); checkRevolt(g, t, ev); } else shift(g, t, s, m.push, ev);
  } else if (type === 'trade') {
    t.deals[s] = { turns: RULES.trade.turns }; t.story = 'trade-' + s;
    live(t, RULES.trade.lives[s]); shift(g, t, s, m.push, ev);
  } else if (type === 'guard') {
    b.army -= RULES.guard.troops;
    t.guards[s] = { turns: RULES.guard.turns, troops: RULES.guard.troops }; t.story = 'guard-' + s;
    live(t, RULES.guard.lives); shift(g, t, s, m.push, ev);
  } else if (type === 'relief') {
    t.touched[s + type] = 1; t.story = 'relief';
    t.unrest = clamp(t.unrest - RULES.relief.calm, 0, 100);
    const worst = IND.map((_, i) => i).sort((x, y) => t.lives[x] - t.lives[y]).slice(0, 2);
    live(t, IND.map((_, i) => (worst.includes(i) ? RULES.relief.lift : 0)));
  } else {
    const troops = m.sizes[size].troops, foe = other(s);
    b.army -= troops; b.wars++;
    majorsOf(g, s).forEach(x => (x.unrest = clamp(x.unrest + RULES.force.homeAnger, 0, 100)));
    const calls = rand(g) < m.chance, ally = calls ? pickAlly(g, t, foe) : null;
    ev.push({ e: 'attack', id, side: s, troops, ally });
    for (const o of g.lands) if (!o.owner && o !== t) o.lean = clamp(o.lean + (s === 'cap' ? -1 : 1) * RULES.force.worldAnger, -99, 99);
    g.pending = { id, side: s, troops, ally, max: ally ? Math.floor(g.blocs[foe].army * RULES.aid) : 0 };
    if (!ally) ev.push(...sendAid(g, 0));
    else majorsOf(g, s).forEach(x => checkRevolt(g, x, ev));
  }
  return ev;
}

/** Settle the war in g.pending. troops = what the called major power sends (0 = refuses). */
export function sendAid(g, troops) {
  const p = g.pending, ev = [], t = byId(g, p.id), s = p.side, foe = other(s), L = RULES.force.luck;
  const aid = clamp(Math.floor(troops), 0, p.max);
  g.pending = null; g.blocs[foe].army -= aid;
  const def = defenceOf(t) + aid, a = p.troops * (1 - L + 2 * L * rand(g)), d = def * (1 - L + 2 * L * rand(g)), won = a > d;
  const ratio = won ? d / a : a / d;
  const keepA = Math.round(p.troops * (won ? 1 - 0.5 * ratio : 0.35)), keepD = Math.round(aid * (won ? 0.35 : 1 - 0.5 * ratio));
  g.blocs[s].army += keepA; g.blocs[foe].army += keepD;
  ev.push({ e: 'battle', id: t.id, side: s, won, aid, ally: aid ? p.ally : null, refused: !!p.ally && !aid, lost: p.troops - keepA, aidLost: aid - keepD });
  if (won) {
    for (const x in t.guards) t.guards[x].troops = Math.floor(t.guards[x].troops * 0.4);
    live(t, RULES.occupation.lives);
    joinBloc(g, t, s, 'conquest', ev);
  } else {
    live(t, RULES.occupation.lives.map(x => x * 0.4));
    t.story = 'defended';
    majorsOf(g, s).forEach(x => (x.unrest = clamp(x.unrest + RULES.force.homeAnger, 0, 100)));
    if (!t.owner) { if (aid) joinBloc(g, t, foe, 'alliance', ev); else shift(g, t, foe, 30, ev); }
  }
  majorsOf(g, s).forEach(x => checkRevolt(g, x, ev));
  return ev;
}

function checkRevolt(g, t, ev) {
  if (!t.owner || t.unrest < 100 || g.over) return;
  const was = t.owner;
  if (t.major) { g.over = { winner: other(was), why: 'homeland', id: t.id }; ev.push({ e: 'over', ...g.over }); return; }
  t.owner = null; t.occupied = 0; t.unrest = 0; t.story = 'revolt'; t.lean = was === 'cap' ? -30 : 30;
  live(t, [0, 0, 0, -4, 12, -8]);
  ev.push({ e: 'revolt', id: t.id, side: was });
}

function checkWin(g, ev) {
  if (g.over) return;
  for (const s of ['cap', 'com']) if (landsOf(g, s).length >= RULES.toWin) {
    g.over = { winner: s, why: 'majority' }; ev.push({ e: 'over', ...g.over });
  }
}

export function setReform(g, s, on) { g.blocs[s].reform = !!on; }

export function targetLives(g, s) {
  const r = g.blocs[s].reform;
  return RULES.system[s].map((x, i) => x + (r ? RULES.reformShift[s][i] : 0));
}

/** What a side earns next turn. */
export function earnings(g, s) {
  const own = landsOf(g, s), b = g.blocs[s], R = RULES;
  const tax = own.reduce((a, t) => a + t.economy * R.funds[s] * (t.lives[0] / 60) * (t.unrest > 60 ? 0.5 : 1), 0);
  const deals = g.lands.filter(t => t.deals[s]).length * R.trade.funds;
  const upkeep = b.reform ? own.length * R.reformCost : 0;
  return { funds: Math.round(tax + deals - upkeep), army: Math.round(R.army[s][0] + R.army[s][1] * own.length) };
}

export const unrestChange = t => (RULES.calm - wellbeing(t)) * RULES.unrestRate + (t.occupied ? RULES.occupation.perTurn : 0);

const EVENTS = [
  { k: 'drought', d: [-8, 0, 0, -16, 0, 0] }, { k: 'boom', d: [14, -8, 0, 8, 0, 0] },
  { k: 'epidemic', d: [-4, 0, -18, 0, 0, -4] }, { k: 'strike', d: [-6, 8, 0, -8, 8, 0] }, { k: 'harvest', d: [4, 0, 0, 14, 0, 0] },
];

/** End the current side's turn. After both sides have played, the world moves on one turn. */
export function endTurn(g) {
  const ev = [];
  if (g.over || g.pending) return ev;
  g.side = other(g.side); g.actionsLeft = RULES.actions;
  if (g.side !== g.first) return ev;
  for (const s of ['cap', 'com']) {
    const e = earnings(g, s), b = g.blocs[s];
    b.funds = Math.max(0, b.funds + e.funds); b.army = Math.min(RULES.armyCap, b.army + e.army);
  }
  for (const t of g.lands) {
    t.touched = {};
    if (t.owner) {
      const to = targetLives(g, t.owner);
      t.lives = t.lives.map((x, i) => x + (to[i] - x) * RULES.drift);
      t.unrest = clamp(t.unrest + unrestChange(t), 0, 100);
      if (t.occupied) t.occupied--;
    } else for (const s of rand(g) < .5 ? ['cap', 'com'] : ['com', 'cap']) { // random order, so neither side always joins first
      if (t.owner) break;
      const d = t.deals[s], u = t.guards[s];
      if (d) { if (--d.turns <= 0) delete t.deals[s]; }
      if (u) { if (--u.turns <= 0) { g.blocs[s].army += u.troops; delete t.guards[s]; } }
      const p = (d ? RULES.trade.perTurn : 0) + (u ? RULES.guard.perTurn : 0);
      if (p) shift(g, t, s, p, ev);
    }
  }
  for (const t of g.lands) checkRevolt(g, t, ev);
  if (g.over) return ev;
  if (rand(g) < 0.35) {
    const x = EVENTS[Math.floor(rand(g) * EVENTS.length)], t = g.lands[Math.floor(rand(g) * g.lands.length)];
    live(t, x.d); t.story = x.k; ev.push({ e: 'news', id: t.id, k: x.k });
  }
  if (g.turn >= RULES.turns) {
    const a = landsOf(g, 'cap').length, b = landsOf(g, 'com').length;
    const w = s => { const o = landsOf(g, s); return o.reduce((q, t) => q + wellbeing(t), 0) / o.length; };
    const winner = a !== b ? (a > b ? 'cap' : 'com') : w('cap') >= w('com') ? 'cap' : 'com';
    g.over = { winner, why: a !== b ? 'time' : 'lives' }; ev.push({ e: 'over', ...g.over });
  } else g.turn++;
  return ev;
}
