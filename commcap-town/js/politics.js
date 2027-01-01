// The opponent: campaigns on the needs you neglect, takes office when you lose the vote, and governs through act() like you do.
// Support for the opponent is kept apart from trust. Trust follows daily life, support is what words can win or lose.
import * as R from './rules.js';
import { hands, exists, idleCash } from './planned.js';
import { swayed } from './learning.js';

const { round, floor } = Math,
  clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  G = (S, id) => S.groups.find(g => g.id === id),
  value = (S, id, k) => R.needs(S, G(S, id)).list.find(n => n.k === k).v,
  all = S => R.population(S);

export const FOES = {
  cutter: {
    side: 'market',
    name: 'Corin Ashby',
    role: 'Grain merchant',
    text: 'Wants low taxes and a small town hall. Spends little and repairs late.',
  },
  spender: {
    side: 'market',
    name: 'Edda Marlow',
    role: 'Former head nurse',
    text: 'Wants clinics, schools and higher pensions, and is ready to borrow for them.',
  },
  hard: {
    side: 'plan',
    name: 'Bruno Tarn',
    role: 'Party secretary',
    text: 'Wants high targets, order and loyal officials. Trusts no reform.',
  },
  reform: {
    side: 'plan',
    name: 'Selma Idris',
    role: 'Factory economist',
    text: 'Wants private plots, small shops and a say for workers. Officials would lose their privileges.',
  },
};
export const foe = S => FOES[S.foe.k];
export const START = 24, // weeks before the opponent begins
  DAYS = 4, // weeks between two campaign days in opposition
  VOW = 48,
  VOWS = 2,
  PLANKS = 3,
  RECALL = { after: 144, need: 65, before: 48 };
export const SLOGAN = {
  home: 'Everybody deserves a front door of their own.',
  work: 'Honest work has to be worth it again.',
  cost: 'Nobody should have to count coins at the counter.',
  health: 'Nobody should wait for a doctor until it is too late.',
  learn: 'These children need a school, not a speech.',
  reach: 'People lose hours every week just getting across this town.',
  faith: 'This town hall has stopped listening.',
  rest: 'People need more than work and sleep.',
  more: 'Other towns move with the times. Ours still washes by hand.',
};
// Which building answers which need
const HELPS = {
  home: ['flats', 'camp'],
  work: ['vocational', 'looms', 'bridge'],
  cost: ['looms'],
  health: ['clinic', 'ward'],
  learn: ['school', 'vocational', 'bridge'],
  reach: ['bridge', 'ferry', 'tram', 'tramline', 'roads'],
  faith: ['hall'],
  rest: ['park', 'clean'],
  more: ['power', 'turbines', 'streets'],
};

export function setupFoe(S) {
  if (S.foe) return;
  const list = Object.keys(FOES).filter(k => FOES[k].side === S.side);
  S.foe = {
    k: list[Math.abs(floor(S.seed / 2) | 0) % list.length],
    power: false, // true while the opponent governs
    since: 0, // week the present government began
    pull: Object.fromEntries(S.groups.map(g => [g.id, 0])), // support the challenger has won in each group, on the trust scale
    inner: 0, // the same inside the party
    focus: null, // the failure the opponent campaigns on now
    rest: S.week + START,
    quiet: 0, // until this week an answer still holds
    debated: -99,
    said: [], // needs the opponent promised to solve
    vows: [], // your promises
    broken: 0, // your promises that failed
    busy: 0, // your next campaign day in opposition
    told: {}, // failures you have already exposed
    then: snapshot(S), // every need as it was when the present government began
    record: null, // what the opponent left behind after governing
    done: [], // what the opponent has done in office
  };
}
const snapshot = S => ({
  trust: Object.fromEntries(S.groups.map(g => [g.id, g.trust])),
  v: Object.fromEntries(S.groups.map(g => [g.id, Object.fromEntries(R.needs(S, g).list.map(n => [n.k, round(n.v)]))])),
  approval: R.approval(S),
});

/** How far a need has to improve before a subject or a promise counts as dealt with */
export const goal = v => clamp(v + 12, 40, 85);

/** The share of a group that would keep the present government. Support for the challenger counts against trust. */
export const share = (S, g) => clamp((g.trust - (S.foe?.pull[g.id] || 0) - 22) / 56, 0, 1);

/** Once a week, after people have made up their minds */
export function politics(S) {
  const F = S.foe;
  if (S.week % 4 === 0) promises(S);
  if (S.week % 4 === 0 && !F.power && S.week >= F.rest - 8) campaign(S);
  if (F.power && S.week % 4 === 0) {
    for (const id in F.pull) F.pull[id] *= 0.96; // people forget visits slowly
    F.inner *= 0.96;
  }
}

// ---------- The opponent campaigns ----------
function choose(S) {
  const F = S.foe,
    list = [];
  for (const g of S.groups)
    for (const n of R.worst(S, g).slice(0, 2))
      if (n.v < 70 && !(F.last && F.last.id === g.id && F.last.k === n.k))
        list.push({ id: g.id, k: n.k, why: n.parts[0].why, v: round(n.v), x: n.pain * g.n });
  return list.sort((a, b) => b.x - a.x || (a.id < b.id ? -1 : 1))[0];
}
function campaign(S) {
  const F = S.foe,
    me = foe(S).name,
    left = R.TERM * S.term - S.week,
    loud = left <= R.YEAR ? 1.4 : 1;
  if (F.focus) {
    const c = F.focus,
      v = value(S, c.id, c.k);
    if (v >= goal(c.v)) {
      F.pull[c.id] *= 0.4;
      G(S, c.id).trust = Math.min(100, G(S, c.id).trust + 2);
      R.say(S, `${me} has lost a subject. ${R.person(c.id).name} says you dealt with it yourself.`, 'good', c.id);
      F.last = c;
      F.focus = null;
      F.rest = S.week + 12;
    } else if (S.week - c.since >= R.YEAR) {
      F.last = c;
      F.focus = null;
    }
  }
  if (!F.focus && S.week >= F.rest) {
    const c = choose(S);
    if (c) {
      F.focus = { id: c.id, k: c.k, why: c.why, v: c.v, since: S.week };
      F.said = [...F.said.filter(x => x.id !== c.id || x.k !== c.k), { id: c.id, k: c.k }].slice(-3);
      R.say(S, `${me} spoke to ${R.person(c.id).name}'s neighbours: "${SLOGAN[c.k]}"`, 'bad', c.id);
    }
  }
  const quiet = S.week < F.quiet ? 0.5 : 1;
  for (const g of S.groups) {
    let to = 0;
    if (F.focus) {
      const v = value(S, g.id, F.focus.k);
      to = g.id === F.focus.id ? clamp((85 - v) * 0.45, 0, 22) : clamp((72 - v) * 0.28, 0, 13);
    }
    if (F.vows.some(w => w.id === g.id)) to *= Math.min(0.9, 0.4 + 0.2 * F.broken);
    to *= quiet * loud * swayed(S); // people with little schooling are easier to persuade
    F.pull[g.id] += (to - F.pull[g.id]) * (to > F.pull[g.id] ? 0.22 : 0.1);
  }
  if (S.side === 'plan') {
    const n = Object.keys(S.reforms).length,
      to =
        F.k === 'hard'
          ? 0.8 * n + (52 - S.party) * 0.2
          : S.policy.perks * 0.04 + (S.closed ? 4 : 0) + (52 - S.party) * 0.2;
    F.inner += (clamp(to, 0, 10) * quiet * loud - F.inner) * 0.15;
  }
}

// ---------- Your promises ----------
function promises(S) {
  const F = S.foe;
  for (const w of F.vows.filter(w => w.by)) {
    const v = value(S, w.id, w.k),
      g = G(S, w.id);
    if (v >= goal(w.v)) {
      F.vows = F.vows.filter(x => x !== w);
      g.trust = Math.min(100, g.trust + 3);
      F.pull[w.id] *= 0.5;
      F.broken = Math.max(0, F.broken - 1);
      R.say(S, `You kept your promise. ${R.person(w.id).name} tells everybody.`, 'good', w.id);
    } else if (S.week >= w.by) {
      F.vows = F.vows.filter(x => x !== w);
      g.trust = Math.max(0, g.trust - 8);
      F.pull[w.id] += 6;
      F.broken++;
      R.say(S, `You promised, and nothing came of it. ${R.person(w.id).name} will not forget that.`, 'bad', w.id);
    }
  }
}

/** Facts that answer the opponent. Without any, there is nothing to debate with. */
export function facts(S) {
  const F = S.foe,
    c = F.focus,
    out = [];
  if (!c) return out;
  if (S.projects.some(p => HELPS[c.k].includes(p.plan))) out.push({ t: 'building', w: 2 });
  const v = value(S, c.id, c.k);
  if (v >= c.v + 4) out.push({ t: 'better', w: 2, from: c.v, to: round(v) });
  if (G(S, c.id).trust >= (F.then.trust[c.id] ?? 50) + 5) out.push({ t: 'trust', w: 1 });
  if (F.record && F.record.to < F.record.from) out.push({ t: 'record', w: 2, from: F.record.from, to: F.record.to });
  return out;
}
/** What got worse under the opponent, and what was promised and not done */
export function failures(S) {
  const F = S.foe,
    out = [];
  if (!F.power) return out;
  for (const g of S.groups)
    for (const n of R.needs(S, g).list) {
      const was = F.then.v[g.id]?.[n.k];
      if (was == null || F.told[g.id + n.k]) continue;
      if (n.k === 'more' && !F.said.some(x => x.id === g.id && x.k === n.k)) continue; // new wishes come with the years, whoever governs
      const vow =
        S.week - F.since >= 96 && n.v < 70 && n.v < was + 10 && F.said.some(x => x.id === g.id && x.k === n.k);
      if (vow || n.v <= was - 8) out.push({ id: g.id, k: n.k, was, now: round(n.v), vow, w: vow ? 9 : 6 });
    }
  return out.sort((a, b) => b.w * G(S, b.id).n - a.w * G(S, a.id).n || (a.id + a.k < b.id + b.k ? -1 : 1));
}
/** Why a no-confidence vote cannot be called now, or null */
export function noRecall(S) {
  const F = S.foe,
    left = R.TERM * S.term - S.week,
    wait = RECALL.after - (S.week - F.since);
  if (left <= RECALL.before) return 'The regular vote is less than a year away.';
  if (wait > 0) return `A new government gets three years. That leaves ${Math.ceil(wait / 4)} months.`;
  return R.votes(S) < RECALL.need ? `You need ${RECALL.need}% behind you, and you have ${R.votes(S)}%.` : null;
}

// ---------- Decisions. undefined means: not mine, ask the other rules. ----------
export function actFoe(S, a, byFoe) {
  const F = S.foe;
  if (byFoe) return undefined;
  const g = G(S, a.id),
    need = g && R.NEEDS[a.k];
  switch (a.t) {
    case 'vow': {
      if (F.power) return 'In opposition, promises go into your programme.';
      if (!need) return 'Unknown promise.';
      if (F.vows.some(w => w.id === a.id)) return 'This group already has a promise from you.';
      if (F.vows.length >= VOWS) return `Nobody believes more than ${VOWS} promises at once.`;
      const v = round(value(S, a.id, a.k));
      if (v >= 80) return 'They already have this.';
      F.vows.push({ id: a.id, k: a.k, v, by: S.week + VOW });
      F.pull[a.id] *= Math.min(1, 0.6 + 0.2 * F.broken);
      R.say(S, `You promised ${R.person(a.id).name} an answer within a year.`, 'note', a.id);
      return null;
    }
    case 'debate': {
      if (F.power) return 'You are in opposition. Go and see people, or expose a failure.';
      if (!F.focus) return `${foe(S).name} has no subject now.`;
      if (S.week - F.debated < 40)
        return `The last debate is still fresh. Wait ${Math.ceil((40 - S.week + F.debated) / 4)} more months.`;
      const w = facts(S).reduce((t, f) => t + f.w, 0);
      if (!w) return 'You have nothing to show on this subject yet.';
      const cut = Math.min(0.6, w * 0.14);
      for (const id in F.pull) F.pull[id] *= 1 - cut;
      F.inner *= 1 - cut;
      F.debated = S.week;
      F.quiet = S.week + 24;
      R.say(S, `You answered ${foe(S).name} in public, with facts. Support for the other side fell.`, 'good');
      return null;
    }
    case 'visit':
    case 'expose':
    case 'plank': {
      if (!F.power) return 'You govern. This is what an opposition does.';
      if (!(a.t === 'visit' && a.id === 'party' && S.side === 'plan') && !g) return 'Unknown group.';
      if (S.week < F.busy)
        return `You are on the road for ${F.busy - S.week} more ${F.busy - S.week === 1 ? 'week' : 'weeks'}.`;
      const win = (id, x) => (F.pull[id] = Math.min(20, F.pull[id] + x * swayed(S) * (1 - F.pull[id] / 24)));
      if (a.t === 'visit') {
        if (a.id === 'party') F.inner = Math.min(14, F.inner + 4);
        else win(a.id, 4 + clamp((60 - g.trust) / 8, 0, 4));
      } else if (a.t === 'expose') {
        const f = failures(S).find(f => f.id === a.id && f.k === a.k);
        if (!f) return 'There is no failure here that you could prove.';
        F.told[a.id + a.k] = S.week;
        g.trust = Math.max(0, g.trust - 3);
        for (const h of S.groups) {
          const was = F.then.v[h.id][a.k];
          if (h === g) win(h.id, f.w);
          else if (value(S, h.id, a.k) <= was - 4) win(h.id, f.w / 2);
        }
        R.say(
          S,
          `You showed everybody what ${R.person(a.id).name}'s neighbours were promised, and what they got.`,
          'good',
          a.id,
        );
      } else {
        if (!need) return 'Unknown promise.';
        if (F.vows.length >= PLANKS) return `A programme with more than ${PLANKS} promises convinces nobody.`;
        if (F.vows.some(w => w.id === a.id)) return 'This group is already in your programme.';
        if (value(S, a.id, a.k) >= 80) return 'They already have this.';
        F.vows.push({ id: a.id, k: a.k });
        win(a.id, Math.max(2, 8 - 2 * F.broken));
      }
      F.busy = S.week + DAYS;
      return null;
    }
    case 'recall': {
      if (!F.power) return 'You govern already.';
      const no = noRecall(S);
      if (no) return no;
      R.say(S, `${foe(S).name} has lost the confidence of the town. You are back in office.`, 'good');
      change(S, false);
      return null;
    }
  }
  return F.power
    ? `${foe(S).name} governs now. You can look at everything, and decide nothing until you are back.`
    : undefined;
}

/** A new government. People give it a chance, so trust moves halfway back to the middle. */
export function change(S, toFoe) {
  const F = S.foe;
  if (F.power && !toFoe)
    F.record = { from: round(F.then.approval), to: round(R.approval(S)), years: round((S.week - F.since) / 48) };
  F.power = toFoe;
  F.since = S.week;
  F.pull = Object.fromEntries(S.groups.map(g => [g.id, 0]));
  F.inner = 0;
  F.focus = null;
  F.told = {};
  F.done = [];
  F.busy = S.week;
  F.quiet = 0;
  for (const g of S.groups) g.trust = g.was = g.trust + (50 - g.trust) * 0.5;
  if (S.side === 'plan') {
    S.party += (54 - S.party) * 0.6;
    S.over2 = 0;
  }
  F.then = snapshot(S);
  if (toFoe) {
    F.vows = [];
    if (!F.said.length) {
      const c = choose(S);
      if (c) F.said = [{ id: c.id, k: c.k }];
    }
    opening(S);
  } else {
    // What you promised in opposition is now due
    for (const w of F.vows) Object.assign(w, { v: round(value(S, w.id, w.k)), by: S.week + 2 * VOW });
    F.rest = S.week + R.YEAR;
    F.said = [];
  }
}
/** After a vote: the winner of the vote governs the next term */
export function handOver(S, won) {
  if (won === !S.foe.power) {
    // The same government goes on, and the campaign starts again
    if (!S.foe.power) S.foe.rest = Math.max(S.foe.rest, S.week + 24);
    S.foe.then = snapshot(S);
    S.foe.since = S.week;
    return false;
  }
  change(S, !won);
  return true;
}

// ---------- The opponent governs ----------
const order = (S, a, text) => {
  if (R.act(S, a, true)) return false;
  if (text) {
    S.foe.done.unshift({ w: S.week, text });
    S.foe.done.length = Math.min(8, S.foe.done.length);
  }
  return true;
};
const move = (S, k, by, text) => {
  const v = S.policy[k] + by;
  return order(S, { t: 'policy', k, v }, text) && S.policy[k] === v;
};
function opening(S) {
  const set = (k, v, text) => S.policy[k] !== v && order(S, { t: 'policy', k, v }, text);
  switch (S.foe.k) {
    case 'cutter':
      set('tax', Math.max(12, S.policy.tax - 6), 'Cut the income tax');
      set('upkeep', 80, 'Cut spending on repairs');
      set('primary', 50, 'Cut the budget of the primary schools');
      set('trades', 40, 'Cut the vocational school');
      set('university', 0, 'Stopped paying for university places');
      break;
    case 'spender':
      set('pension', Math.min(150, S.policy.pension + 20), 'Raised the pensions');
      set('primary', 110, 'Spent more on primary schools');
      set('trades', 100, 'Spent more on the vocational school');
      set('university', 40, 'Paid for university places');
      break;
    case 'hard':
      set('trades', 120, 'Spent more on the vocational school');
      set('university', 0, 'Stopped paying for university places');
      set('perks', Math.min(100, S.policy.perks + 30), 'Gave officials more');
      for (const k of ['farm', 'mill', 'kiln']) order(S, { t: 'target', k, v: 115 });
      S.foe.done.unshift({ w: S.week, text: 'Raised the targets' });
      break;
    case 'reform':
      set('university', 40, 'Paid for university places');
      set('perks', 0, 'Closed the special shops');
      set('spread', Math.max(25, S.policy.spread), 'Paid skilled work better');
  }
}
// The same remedies the player reads on the screen, as orders
const STEP = {
  tax: ['tax', -2, 'Lowered the income tax'],
  pension: ['pension', 15, 'Raised the pensions'],
  upkeep: ['upkeep', 10, 'Spent more on repairs'],
  primary: ['primary', 20, 'Spent more on primary schools'],
  wage: ['wage', 2, 'Raised wages'],
  spread: ['spread', 15, 'Paid skilled work better'],
  grain: ['grain', 40, 'Ordered more grain'],
  lessgrain: ['grain', -30, 'Ordered less grain'],
  fooddown: ['foodPrice', -1, 'Lowered the price of food'],
  clothdown: ['clothPrice', -1, 'Lowered the price of cloth'],
  clothup: ['clothPrice', 1, 'Raised the price of cloth'],
  rentdown: ['rentPrice', -1, 'Lowered the rent'],
  treats: ['treats', 20, 'Brought in goods from abroad'],
  lesstreats: ['treats', -20, 'Brought in fewer goods'],
  wares: ['wares', 20, 'Brought in household machines from abroad'],
  tarFoodDown: ['tarFood', -5, 'Lowered the grain tariff'],
  tarGoods: ['tarGoods', -10, 'Lowered the tariff on factory goods'],
  home: ['home', 25, 'Sold more factory goods at home'],
  perks: ['perks', -20, 'Cut the privileges of officials'],
  perksup: ['perks', 20, 'Gave officials more'],
};
const CREWS = { farmhands: 'farm', millhands: 'mill', crews: 'build', service: 'service' };
/** What an ordinary week brings or costs: loans and building sites come and go, so they are left out */
const ONCE = ['Loans', 'Public works', 'Printed money', 'Bonuses', 'The road between the towns'];
const balance = S => {
  const W = S.stat.weeks || [];
  let t = 0;
  for (const w of W) for (const k in w) if (!ONCE.includes(k)) t += w[k];
  return W.length ? t / W.length : 0;
};
const committed = S => S.projects.reduce((t, p) => t + p.parts.slice(p.paid).reduce((a, b) => a + b, 0), 0);
/** What one point of the income tax or of the pensions is worth in a week */
const point = (S, k) => {
  const W = S.stat.weeks || [],
    v = S.policy[k],
    what = k === 'tax' ? 'Income tax' : 'Pensions',
    people = all(S);
  let t = 0;
  for (const w of W) t += w[what] || 0;
  return v > 0 && W.length ? ((Math.abs(t) / W.length / v) * people) / people : 0;
};
/** Takes gifts back while there is still money, as much as is missing. Capitalist side. */
function takeBack(S, cash, flow) {
  if (flow >= 0 || cash + flow * R.YEAR > 12000) return false;
  const cutter = S.foe.k === 'cutter',
    a = point(S, 'pension'),
    b = point(S, 'tax'),
    { pension, tax } = S.policy;
  let gap = -flow,
    did = false,
    by = Math.min(15, pension - (cutter ? 80 : 100), a > 0 ? Math.ceil(gap / a) : 0);
  if (by >= 1 && move(S, 'pension', -by, 'Lowered the pensions')) {
    gap -= by * a;
    did = true;
  }
  by = Math.min(4, (cutter ? 22 : 26) - tax, b > 0 && gap > 0 ? Math.ceil(gap / b) : 0);
  if (by >= 1) did = move(S, 'tax', by, 'Raised the income tax') || did;
  // Schooling above what is usual goes next
  if (!cutter && gap > 0)
    for (const [k, least] of [
      ['university', 0],
      ['trades', 60],
    ])
      if (S.policy[k] > least)
        return move(S, k, -Math.min(20, S.policy[k] - least), 'Cut the budget of the higher schools') || did;
  return did;
}
/** The opponent's decisions of this week. Makes the same kinds of mistakes as a player who follows a creed. */
export function govern(S) {
  const F = S.foe,
    plan = S.side === 'plan';
  if (!F.power) return;
  if (S.ask) {
    const n = R.ASKS[S.ask.id].opts.length,
      harsh = R.HARSH[S.ask.id],
      dear = S.money.state < 9000;
    let v = F.k === 'spender' || F.k === 'reform' ? 0 : 1;
    if (dear) v = 1;
    if (v === harsh) v = 0;
    order(S, { t: 'answer', id: S.ask.id, v: Math.min(v, n - 1) });
  }
  if (S.week % 4 !== 2) return;
  const cash = S.money.state - committed(S),
    flow = balance(S),
    rich = cash > 9000 && (plan ? flow > 60 || cash + flow * 100 > 25000 : flow > 250);
  supply(S);
  const took = !plan && S.week % 12 === 2 && takeBack(S, cash, flow);
  if (!took && cash < 6000 && flow < 150) {
    if (plan) {
      // Goods bought abroad bring crowns back when they are sold. Prices rise further when people have more than they can spend.
      const full = idleCash(S) > 0.12;
      if (S.fx > 20000 && S.policy.treats < 100) move(S, 'treats', 20, 'Brought in goods from abroad');
      else if (S.policy.spread > 25 && flow < -400) move(S, 'spread', -5, 'Cut the extra pay for skilled work');
      else if (S.policy.foodPrice < (full ? 10 : 8)) move(S, 'foodPrice', 1, 'Raised the price of food');
      else if (S.policy.clothPrice < (full ? 14 : 11)) move(S, 'clothPrice', 1, 'Raised the price of cloth');
      else if (S.policy.rentPrice < 6) move(S, 'rentPrice', 1, 'Raised the rent');
      else if (S.policy.perks > (F.k === 'hard' ? 60 : 0)) move(S, 'perks', -20, 'Cut the privileges of officials');
      if (cash < -3000 && flow < 0) order(S, { t: 'print', n: 10000 }, 'Printed money');
    } else {
      if (F.k === 'spender' && cash < 0 && R.debt(S) < 12000) {
        const size = R.LENDERS.bank.sizes[0][0];
        if (!order(S, { t: 'borrow', who: 'bank', size }, 'Borrowed from the bank'))
          move(S, 'tax', 2, 'Raised the income tax');
      } else if (S.policy.upkeep > 60) move(S, 'upkeep', -10, 'Cut spending on repairs');
      else move(S, 'tax', 1, 'Raised the income tax');
    }
  }
  if (plan) {
    if (S.fx < 5000) {
      if (!S.sell.cloth) order(S, { t: 'export', g: 'cloth', v: true }, 'Sent cloth abroad for foreign money');
      else if (S.policy.treats) move(S, 'treats', -20, 'Brought in fewer goods');
      else if (S.policy.grain > 80) move(S, 'grain', -30, 'Ordered less grain');
    } else if (S.fx > 11000) {
      if (S.sell.cloth && S.queue.cloth > 0.1)
        order(S, { t: 'export', g: 'cloth', v: false }, 'Kept the cloth for the shops');
      if (S.policy.treats < 60 && idleCash(S) > 0.15) move(S, 'treats', 20, 'Brought in goods from abroad');
      if (S.queue.food > 0.05 && S.policy.grain < 260) move(S, 'grain', 40, 'Ordered more grain');
    }
    if (S.policy.upkeep < 90 && S.roads < 80) move(S, 'upkeep', 10, 'Spent more on repairs');
    if (F.k === 'reform')
      for (const k of ['plots', 'shops', 'councils', 'press'])
        if (order(S, { t: 'reform', k }, 'Carried out a reform')) break;
    if (F.k === 'hard' && !S.closed && S.rival.life > R.approval(S) + 6 && S.week - F.since > 60)
      order(S, { t: 'border' }, 'Closed the border');
  }
  // The promises first, then the largest groups with the greatest need
  const list = S.groups
    .flatMap(g =>
      R.worst(S, g)
        .slice(0, plan ? 1 : 3)
        .map(n => ({ g, k: n.k, x: n.pain * g.n * (F.said.some(s => s.id === g.id && s.k === n.k) ? 2 : 1) })),
    )
    .sort((a, b) => b.x - a.x || (a.g.id + a.k < b.g.id + b.k ? -1 : 1))
    .slice(0, plan ? 5 : 12);
  let acts = 0;
  for (const { g, k } of list) {
    if (acts >= 2) break;
    for (const x of R.remedies(S, g, k)) {
      if (x.no || x.busy) continue;
      const [tab, key, d] = x.go;
      if (tab === 'build' && R.PLANS[key]) {
        const keep = F.k === 'cutter' ? 12000 : 6000;
        if (S.projects.length > 2 || S.projects.some(p => p.plan === key) || cash < keep) continue;
        if (
          !order(
            S,
            { t: 'build', plan: key, bid: plan ? 'state' : F.k === 'cutter' ? 'cheap' : 'solid', d },
            `Ordered: ${R.PLANS[key].name.toLowerCase()}`,
          )
        )
          continue;
      } else if (!plan && (x.id === 'law' || (x.id === 'sue' && cash > 9000))) {
        if (!order(S, { t: x.id }, x.id === 'law' ? 'Passed a competition law' : 'Took Belmonte Stores to court')) continue;
      } else if (x.id === 'fooddeal' && !plan) {
        if (!grainDeal(S)) continue;
      } else if (CREWS[x.id]) {
        const to = CREWS[x.id],
          h = hands(S),
          from = Object.keys(h)
            .filter(f => f !== to && exists(S, f) && h[f] > 24)
            .sort((a, b) => h[b] - h[a])[0];
        if (!from || !order(S, { t: 'move', from, to, n: 6 }, 'Moved people to other work')) continue;
      } else if (x.id === 'target') {
        if (F.k === 'hard') continue;
        for (const f in S.target) order(S, { t: 'target', k: f, v: 100 });
      } else if (tab === 'act') {
        if (key === 'border' && F.k === 'hard') continue;
        if (!order(S, { t: key }, x.id === 'doctors' ? 'Called doctors from abroad' : 'Settled a dispute')) continue;
      } else if (STEP[x.id]) {
        const [p, by, text] = STEP[x.id],
          costs = [
            'primary',
            'tax',
            'pension',
            'upkeep',
            'wage',
            'spread',
            'fooddown',
            'clothdown',
            'rentdown',
            'treats',
            'wares',
            'tarFoodDown',
            'tarGoods',
            'grain',
          ].includes(x.id);
        if (costs && !rich) continue;
        // A gift has to fit into what every week leaves over. The books cover eight weeks, so the next one waits until the last one shows in them.
        if (
          !plan &&
          (x.id === 'tax' || x.id === 'pension') &&
          (S.week % 12 !== 2 || flow < -by * (x.id === 'tax' ? 1 : -1) * point(S, p) + 100)
        )
          continue;
        if (x.id === 'clothup' && S.policy.clothPrice >= 12) continue;
        if (F.k === 'hard' && p === 'perks' && by < 0) continue;
        if (F.k === 'reform' && p === 'perks' && by > 0) continue;
        if (!move(S, p, by, text)) continue;
      } else continue;
      acts++;
      break;
    }
  }
}
function grainDeal(S) {
  for (const who in R.PARTNERS)
    if (S.sells[who].includes('food'))
      for (const offer of ['bricks', 'premium', 'access30', 'cloth'])
        if (order(S, { t: 'deal', who, good: 'food', size: 240, offer }, 'Signed a deal for grain')) return true;
  return false;
}
/** Buying what the town cannot make, and keeping machines alive */
function supply(S) {
  const plan = S.side === 'plan',
    offers = plan ? ['bricks', 'cloth', 'furniture', 'fish', 'premium'] : ['bricks', 'premium', 'access30', 'cloth'];
  for (const [good, need] of [
    ['timber', 60],
    ['machines', 6],
  ]) {
    if (S.goods[good] >= need || S.deals.some(d => d.good === good)) continue;
    search: for (const who in R.PARTNERS)
      if (S.sells[who].includes(good) && !S.deals.some(d => d.who === who))
        for (const offer of offers)
          if (order(S, { t: 'deal', who, good, size: R.SIZES[good][0], offer }, `Signed a deal for ${good}`))
            break search;
  }
  if (S.money.state > 8000)
    for (const p of S.projects)
      if (p.wait && p.wait !== 'money')
        for (const [g, n] of Object.entries(R.shortfall(S, p))) order(S, { t: 'buy', g, n });
  if (plan) {
    for (const k in S.wear)
      if (S.wear[k] < 60 && exists(S, k)) {
        if (S.goods.machines < 2 && !R.ordered(S, 'machines')) order(S, { t: 'buy', g: 'machines', n: 2 });
        order(S, { t: 'repair', k }, 'Replaced worn machines');
      }
    if (S.policy.home < 50 && idleCash(S) > 0.1 && S.fx > 8000) move(S, 'home', 25);
    if (!S.firms.length && idleCash(S) > 0.15 && S.money.state > 16000)
      order(S, { t: 'found', k: 'furniture' }, 'Founded a furniture factory');
  } else {
    if (S.projects.length < 2 && S.mill.level < Math.min(6, floor(S.week / 120)) && S.money.state > 16000)
      order(S, { t: 'build', plan: 'looms', bid: 'solid' }, 'Ordered: new looms for the mill');
    if (R.jobless(S) > all(S) * 0.04)
      for (const k of ['appliances', 'furniture', 'cannery', 'engines'])
        if (R.courts(S, k, 'free').ok && order(S, { t: 'invite', k, pull: 'free' }, 'Invited a firm')) break;
  }
}
