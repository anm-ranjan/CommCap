// Screens and controls. Every decision goes through act() in the rules.
import './engine_loader.js'; // first: wraps fetch for commcap.wasm.gz before core.js evaluates
import { makeTown, upRiver } from './town.js';
import { inlandWords } from './inland.js';
import { countryMap } from './countrymap.js';
import { SEEDS } from './seeds.js';
import { choosePicture, canUseGodot, readSetting, writeSetting, pictureSettingHtml } from './view_choice.js';
import * as Core from './core.js';
import * as Rules from './rules.js';
import * as Grid from './electric.js';
import * as Plan from './planned.js';
import * as K from './capital.js';
import * as F from './people.js';
import * as Foe from './politics.js';
import * as E from './learning.js';
import * as A from './arrivals.js';
import * as Wants from './wants.js';
import * as Firm from './firms.js';
import { matters } from './matters.js';
import { longOut, neglect, shutters, rooms } from './life.js';
import { LENSES, FREE, lens, shade, goodsHere } from './lenses.js';
import { ASK, reason, voice, feeling, portrait, family } from './stories.js';
// The C++ core decides and answers. From the JavaScript rules come only tables, texts and plain counts.
const R = { ...Rules, ...Core },
  { facts, failures, noRecall, share, wanting } = Core,
  O = { ...Foe, facts, failures, noRecall, share },
  W = { ...Wants, wanting },
  C = { ...Plan, hands: S => Plan.hands({ groups: S.groups, shift: { ...S.shift } }) }; // counting may tidy up the shifts, so it gets a copy
const HALT = 'commcap-town-halt', // a choice of this browser, never part of a saved game
  halting = () => { try { return localStorage.getItem(HALT) === '1'; } catch { return false; } },
  setHalt = v => { try { localStorage.setItem(HALT, v ? '1' : '0'); } catch {} };
const $ = id => document.getElementById(id),
  num = v => Math.round(v).toLocaleString('en'),
  esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`),
  tone = v => (v >= 60 ? '#4d7f35' : v >= 48 ? '#b07a10' : '#b8432f');
/** What the player reads in a town up the river, where nobody weaves and no ship lands */
const upstream = () => S?.local?.sea === false,
  worded = t => (upstream() ? inlandWords(t, (R.country()?.towns || [S]).map(R.townName)) : t);
const KEY = 'commcap-town-1',
  store = {
    get() {
      try {
        return JSON.parse(localStorage.getItem(KEY));
      } catch {
        return null;
      }
    },
    set(s) {
      try {
        localStorage.setItem(KEY, JSON.stringify(s));
      } catch {}
    },
    clear() {
      try {
        localStorage.removeItem(KEY);
      } catch {}
    },
  };
let S,
  town,
  view,
  clock = new R.Clock(),
  speed = 0,
  last = 0,
  held = false,
  dirty = true,
  seenNews = 0,
  picture = '', // which town picture runs, for a report
  marks = {},
  tags = [],
  fast = 1, // the pace that the round button starts again
  labels = [],
  ways = [],
  shown = '';
let ui = {
  side: 'market',
  two: false, // a country with two towns, chosen at the start
  mayor: true, // whether a mayor begins in the second town
  move: null,
  tab: 'today', // which page the sheet shows
  lens: null,
  ware: 'food', // the good that the goods lens follows
  matter: null,
  later: {}, // matters put aside, and until which week
  who: null, // one of the twelve characters
  fam: null, // a household, by its number
  lot: null, // a building
  area: '',
  craft: '',
  plan: null,
  d: 'quarry',
  bid: 'solid',
  partner: null,
  good: null,
  size: null,
  offer: null,
  reply: null,
};
/** js/report.js listens for this button */
const REPORT = '<button data-report><b>Report a problem</b><small>Send your game to whoever invited you</small></button>';
const cap1 = t => t[0].toUpperCase() + t.slice(1),
  low1 = t => t[0].toLowerCase() + t.slice(1),
  num1 = v => (v < 20 ? (+v).toFixed(1) : num(v)),
  capOf = k => {
    const d = S.deals.find(d => d.cap != null && R.FEELS[d.who] === k);
    return d ? `You promised ${R.PARTNERS[d.who].name} at most ${d.cap}%. ` : '';
  };
const unit = (n, g) => (n === 1 && g === 'machines' ? 'machine' : g);
const planned = () => S.side === 'plan',
  who = id => F.who(S, id),
  face = (id, trust) => portrait(who(id).k, trust),
  say = (g, top) => esc(voice(g, top, who(g.id))),
  trade = id => (planned() && C.ROLES[id]) || R.person(id).role,
  // Pensioners are spoken for by whoever retired first, so a farmer can become a retired farmer
  roleOf = id => {
    const k = who(id).k;
    if (k === 'hanne') return 'Retired cook';
    return id === 'tomas' && k !== 'tomas' ? 'Retired ' + low1(trade(k)) : trade(id);
  };
const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`,
  NEEDED = { home: 'homes are short or dear', cost: 'daily life is dear', trust: 'people doubt the future' };
/** The town in one paragraph: households, children, and why more or fewer are born */
/** Who is coming, and what the town will lack. The numbers are the ones the needs use. */
/** Why an order from abroad arrives only in part */
const short = (k, got) =>
  S.policy[k] > 0 && got < 0.95
    ? ` <b>Only about ${Math.round(got * 100)}% of this order arrives.</b> ${
        S.quarantine
          ? 'The harbour is closed because of the fever.'
          : `The first ${num(R.promisedFx(S))} of foreign money are kept for the ships of signed deals and for emergencies.`
      }`
    : '';
/** Room for everyone, and for those who are on the way */
function growing() {
  const W = S.wave?.gate ? S.wave : null,
    more = W && W.gate === 'open' ? W.left : W && W.gate === 'room' ? Math.min(W.left, A.free(S)) : 0,
    rows = A.forecast(S, more, wanting(S).appliances),
    recent = A.newcomers(S);
  return `<h3 id="growing">Room for everyone</h3><p class="soft">${
    recent > 0 ? `${num(recent)} households have moved here in the last two years. ` : ''
  }${
    W
      ? `<b>About ${num(W.left)} more families are on their way${S.week < W.at ? `, the first in ${plural(Math.max(1, Math.round((W.at - S.week) / 4)), 'month')}` : ''}.</b> ${
          W.gate === 'room' ? 'Only as many may stay as there are empty homes.' : 'All of them may stay.'
        } The figures below include ${W.gate === 'room' ? 'those who will find a home' : 'them'}, and finished building sites.`
      : 'Building sites count as finished.'
  }</p><div class="flow">${rows
    .map(
      x =>
        `<span>${cap1(x.name)}: ${num(x.need)} needed, ${num(x.have)} there</span><b${x.short ? ' style="color:#b8432f"' : ''}>${x.short ? num(x.short) + ' short' : 'enough'}</b>`,
    )
    .join('')}</div>${
    S.foe.power
      ? ''
      : `<div class="acts">${rows
          .filter(x => x.short > x.need * 0.03)
          .sort((a, b) => b.short / b.need - a.short / a.need)
          .slice(0, 2)
          .map(x => btn('plan', x.plan, `<b>${planned() ? 'Order' : 'Fund'}: ${R.PLANS[x.plan].name.toLowerCase()}</b><small>${x.units === 1 ? 'One would be enough.' : `It would take ${x.units}.`}</small>`))
          .join('')}</div>${
          W
            ? `<div class="pick">${[
                ['open', 'Take in everyone'],
                ['room', 'Only where homes are free'],
                ['shut', 'Send the rest away'],
              ]
                .map(([k, n]) => btn('gate', k, n, on(W.gate === k)))
                .join('')}</div>`
            : ''
        }`
  }`;
}
/** What people want beyond the basics, how many have it, and what stands in the way */
function wishing() {
  const all = W.wanting(S),
    n = R.population(S),
    have = S.life.have || {},
    rows = Object.keys(W.LADDER).filter(k => all[k] >= 1);
  if (!rows.length)
    return '<h3 id="wishes">What people want next</h3><p class="soft">For now a home, work and bread. With better pay, more schooling and the years, they will want more.</p>';
  return `<h3 id="wishes">What people want next</h3><p class="soft">Wishes grow with pay, savings, schooling and the years.</p>${rows
    .map(k => {
      const x = Math.min(1, (have[k] || 0) / all[k]),
        why = {};
      for (const g of S.groups)
        for (const p of (R.needs(S, g).list.find(q => q.k === 'more') || { parts: [] }).parts) if (p.v.k === k) why[p.why] = (why[p.why] || 0) + p.loss * g.n;
      const top = Object.keys(why).sort((a, b) => why[b] - why[a])[0];
      return `<div class="bars"><span>${W.LADDER[k].name}</span><div><i style="width:${x * 100}%;--c:${tone(x * 100)}"></i></div><b>${pct(x)}%</b></div><p class="soft">${num(all[k])} of ${num(n)} households want this, and ${num(have[k] || 0)} have it.${
        top && x < 0.97 ? ' ' + HOLD[top] : ''
      }${k === 'appliances' ? ' ' + powerLine() : ''}</p>`;
    })
    .join('')}`;
}
/** What the power stations do, and whether one more would help */
function powerLine() {
  const home = W.wanting(S).appliances,
    works = Grid.factoryWatts(S),
    want = home + works,
    can = Grid.capacity(S),
    at = plan => S.projects.filter(p => p.plan === plan).length,
    soon = (at('power') + at('turbines')) * R.POWER,
    gap = want - can - soon,
    more = num(Math.min(R.POWER, gap)),
    share = Grid.gridShare(S, home),
    now = Math.round((Grid.powered(S) - 1) * 100);
  return `Homes ask for ${num(home)} units and factories for ${num(works)}. ${
    can ? `Your power station gives ${num(Math.min(can, Grid.output(S)))}, so ${S.policy.first ? `homes get ${pct(share)}% and factories ${pct(Grid.workShare(S))}%` : `everybody gets ${pct(share)}%`} of what they ask for.${Grid.coalShort(S, home) ? ' <b>Coal is short, so it gives less than it could.</b>' : ''}` : 'There is no station yet.'
  } ${works ? `Factory machines run ${now ? `${Math.abs(now)}% ${now > 0 ? 'above' : 'below'}` : 'at'} their normal output because of it.` : ''} ${soon ? (gap <= 0 ? 'More is being built, and that will be enough for today.' : 'More is being built. ') : ''}${
    gap <= 0
      ? soon ? '' : `<b>${can ? 'More power' : 'A station'} would change nothing today.</b> The demand grows with new factory halls, better looms and richer homes.`
      : S.turbines + at('turbines') >= Grid.TURBINES
        ? '<b>The station is as large and as modern as it can be.</b> What counts now is who gets power first.'
        : S.power + at('power') >= Grid.FULL
          ? `The building has its full size. New turbines would give ${more} more.`
          : can + soon
            ? `A larger station would give ${more} more.`
            : `A station would cover ${more} of them.`
  }`;
}
/** The coal in store, where the next of it comes from, and who gets power first */
function coalLine() {
  const need = Grid.coalNeed(S),
    weeks = S.goods.coal / Math.max(0.01, need),
    sea = R.ordered(S, 'coal'),
    deals = S.deals.filter(d => d.good === 'coal'),
    may = !S.foe.power,
    bill = Math.round(need * R.openPrice(S, 'coal', Math.max(1, Math.round(need))));
  return `<h3>Coal</h3><p>The station needs <b>${num(need)}</b> a week. <b>${num(S.goods.coal)}</b> lie at the harbour${weeks < 52 ? `, enough for ${plural(Math.floor(weeks), 'week')}` : ''}${sea ? `, and ${num(sea)} are at sea` : ''}. ${
    deals.length ? deals.map(d => `${R.PARTNERS[d.who].name} sends ${num(d.size)} a month by deal.`).join(' ') : `The open market asks about ${num(bill)} a week for it. A deal is cheaper.`
  }${S.pits > 0 ? ` <b>The miners abroad are on strike for ${plural(S.pits, 'more week')}. Your standing order waits, and buying by hand is dear.</b>` : ''}${weeks < Grid.SAVE ? ' <b>Below four weeks the station saves coal, and everybody gets less.</b>' : ''}</p>${
    may
      ? `${slider('coal', ...DIAL.coal)}<h3>Who gets power first</h3><div class="pick slim">${['All alike', 'Homes', 'Factories'].map((x, i) => btn('first', i, x, on(S.policy.first === i))).join('')}</div>${choices([
          { go: 'toopen', v: 'coal', text: 'Buy coal now', small: 'On the open market' },
          ...R.sellers(S, 'coal').filter(k => !S.deals.some(d => d.who === k)).map(k => ({ go: 'partner', v: k, text: `Coal from ${R.PARTNERS[k].name}`, small: `${num1(R.quote(S, k, 'coal'))} each by deal` })),
        ])}`
      : ''
  }`;
}
/** How far the next workshop of graduates is */
function shopRow() {
  const L = S.learn;
  if (planned() || L.shops >= E.SHOPS.length) return '';
  const n = L.shops + 1,
    grads = E.SHOP.from + E.SHOP.grads * n,
    free = Math.max(0, Math.floor(E.trained(S) - 0.7 * E.wanted(S))),
    voc = R.count(S, 'vocational'),
    lackG = L.adults.high < grads,
    lackT = free < 6 * n,
    line = (name, has, need) =>
      `<span>${name}</span><div><i style="width:${Math.min(100, (100 * has) / need)}%;--c:${tone(Math.min(100, (100 * has) / need))}"></i></div><b>${num(Math.floor(has))}/${need}</b>`;
  return `<h3>The ${L.shops ? 'next' : 'first'} workshop</h3><div class="bars">${line('Graduates', L.adults.high, grads)}${line('Free trained people', free, 6 * n)}</div><p class="soft">${
    lackG || lackT
      ? [
          lackG && 'Graduates come home four years after they leave, so this follows your university budget slowly.',
          lackT && `The mill and the factories employ most trained people, and only the rest can work in workshops. ${voc ? 'A larger budget for the vocational school trains more.' : 'There is no vocational school, so nobody new is trained.'}`,
        ]
          .filter(Boolean)
          .join(' ')
      : 'Everything is there. It opens within three months.'
  }</p>${lackT && !voc && !S.foe.power ? `<div class="acts">${btn('plan', 'vocational', '<b>Fund: vocational school</b>')}</div>` : ''}`;
}
const HOLD = {
  deartea: 'Many cannot pay for it. A deal for tea makes it cheaper.',
  notea: 'The shops do not get enough of it.',
  dearwares: 'Many cannot pay for it. Taxes, tariffs and rents decide what is left.',
  nowares: 'The shops do not get enough of it.',
  nopower: 'There is too little electric power for homes and factories together.',
  nocoal: 'The power station has too little coal.',
  nostreets: 'The streets are too bad for cars.',
};
function townsfolk() {
  const w = F.wishes(S, R.needs);
  return `<p class="soft">${plural(R.population(S), 'household')} with ${plural(F.children(S), 'child', 'children')} live here. ${
    w.v >= 1.05
      ? 'Families are growing faster than usual.'
      : w.v < 0.9
        ? `Fewer children are born than usual, mostly because ${NEEDED[w.why]}.`
        : 'About as many children are born as usual.'
  }${
    S.young > 1
      ? ` ${num(S.young)} grown children still live with their parents${F.room(S) < 0.5 ? ' because homes are short' : ''}.`
      : ''
  }</p>`;
}

let makeView = null, fellBack = false; // chosen in boot(): Godot by default, simple for ?view=old or the setting
async function fallbackToSimple() {
  if (fellBack || !S) return;
  fellBack = true;
  try {
    ({ makeView } = await import('./view.js')), (picture = 'simple');
    start(S);
    draw(true);
    toast('The 3D picture could not start, so the simple picture is shown.', 'bad');
  } catch (e) { console.error(e); }
}
function switchPicture(v) {
  writeSetting(v === 'simple' ? 'simple' : 'new');
  if (S && R.goesOn(S)) store.set(R.save(S));
  if (!globalThis.location?.href) return;
  const url = new URL(globalThis.location.href);
  url.searchParams.delete('view'); // the saved setting decides after the reload
  globalThis.location.href = url.href;
}
function start(state) {
  view?.dispose();
  $('marks').innerHTML = '';
  town = makeTown(state ? state.seed : S.seed);
  if (state) S = state;
  R.migrate(S, town);
  if (S.local?.sea === false) town = upRiver(town);
  view = makeView($('stage'), town, {
    fail: () => { fallbackToSimple(); },
    reload: () => { if (S && R.goesOn(S)) store.set(R.save(S)); globalThis.location?.reload?.(); },
    meet: ({ family, patrol, rally }) => {
      if (patrol) return open({ tab: 'patrol', who: null });
      if (rally === 'rival') return open({ tab: 'rival', who: null });
      if (rally === 'strike') {
        const site = town.lots.find(b => b.kind === (S.strike?.at === 'port' ? 'harbour' : S.strike?.at));
        if (site) open({ tab: 'people', lot: site.id });
        return;
      }
      open({ tab: 'people', fam: family, tapped: true });
    },
    goods: good => {
      ui.ware = good ?? ui.ware;
      open({ tab: 'lens', lens: 'goods', who: null });
    },
    pick: b => {
      const l = b && S.lots[b.id];
      if (l && (l.on || l.rise || (l.kind === 'park' && S.camp[l.d] > 0) || S.projects.some(p => R.siteOf(S, p) === l.id))) open({ tab: 'people', lot: l.id });
    },
  });
  marks = {};
  for (const g of S.groups) {
    const b = document.createElement('button');
    b.dataset.go = 'who';
    b.dataset.v = g.id;
    b.setAttribute('aria-label', who(g.id).name);
    $('marks').append(b);
    marks[g.id] = b;
  }
  tags = [];
  shown = '';
  const tag = (cls, f) => {
    const e = document.createElement('span');
    e.className = cls;
    $('marks').append(e);
    tags.push([e, f]);
  };
  for (const d in R.DISTRICTS) {
    const [x, z] = d === 'harbour' && town.pier ? [town.pier.x, town.pier.z1 + 5] : town.heart[d];
    tag('d', () => (view.eye.d > 58 && !ui.lens ? [R.DISTRICTS[d], x, 6, z] : null));
  }
  for (let i = 0; i < 4; i++)
    tag('', () => {
      const p = S.projects[i];
      if (!p) return null;
      const t = p.wait ? `Waiting for ${p.wait}` : `${R.PLANS[p.plan].name} ${Math.round(p.done * 25)}%`;
      if (['bridge', 'dredge', 'tram', 'ferry'].includes(p.plan)) return [t, ...view.bridgeSpot()];
      const b =
        ['land', 'tramline'].includes(p.plan) ? town.lots.find(l => l.land === p.d) : R.siteOf(S, p) != null
          ? town.lots[R.siteOf(S, p)]
          : town.lots.find(l => l.kind === { looms: 'mill', clean: 'kiln', ward: 'hall', roads: 'harbour' }[p.plan]);
      return b ? [t, b.x, b.y + 5, b.z] : null; // streets have no building of their own yet
    });
  for (let i = 0; i < 6; i++)
    tag('lens', () => {
      const x = labels[i];
      if (!x || !ui.lens) return null;
      const at = x.d ? town.heart[x.d] : null,
        b = at ? null : town.lots[x.lot];
      return [`${x.head}\n${x.small}`, at ? at[0] : b.x, at ? 3 : b.y + 3, at ? at[1] : b.z, x.bad];
    });
  // What the panel shows is marked in the town
  const over = (id, up = 0.3) => [town.lots[id].x, town.lots[id].y + up, town.lots[id].z];
  tag('sel', () => (ui.tab === 'people' && ui.lot != null ? [lotName(S.lots[ui.lot]), ...over(ui.lot, -0.3)] : null));
  tag('sel', () => {
    const h = ui.tapped && kin(), p = h && view.follow(h.id);
    return p ? [called(h), ...p] : null;
  });
  tag('sel', () => (kin()?.home != null ? ['Home', ...over(kin().home)] : null));
  tag('sel', () => (kin()?.at != null && kin().at !== kin().home ? ['Work', ...over(kin().at)] : null));
  cover();
  clock = new R.Clock();
  seenNews = S.news[0] ? S.news.length + S.week * 100 : 0;
  $('wait').hidden = true;
  dirty = true;
  view.refresh(S);
  switches(); // the camera keeps the town clear of them
  view.whole(true);
  faces();
}
const faces = () => {
  for (const g of S.groups) {
    const b = marks[g.id],
      m = who(g.id).k + (g.trust >= 62 ? 3 : g.trust >= 50 ? 2 : g.trust >= 38 ? 1 : 0);
    if (b.m !== m) {
      b.m = m;
      b.innerHTML = face(g.id, g.trust);
      b.setAttribute('aria-label', who(g.id).name);
    }
    b.style.setProperty('--c', tone(g.trust));
    b.setAttribute('aria-pressed', ui.tab === 'people' && ui.who === g.id);
    // Only faces with something to say, or all of them in the mood lens
    b.quiet = !(ui.lens === 'mood' || (ui.tab === 'people' && ui.who === g.id) || (!ui.lens && g.trust < 45));
  }
};
function open(o) {
  if ('who' in o || 'fam' in o || 'lot' in o) Object.assign(ui, { who: null, fam: null, lot: null });
  Object.assign(ui, { tapped: false }, o);
  if (o.tab && o.tab !== 'lens' && o.tab !== 'people') ui.lens = null;
  document.body.classList.remove('low');
  if (o.who) view.look(o.who);
  if (!ui.tapped && kin()) view.lookLot(kin().home ?? kin().at ?? -1);
  if (o.tab === 'trade' && o.partner) {
    ui.good = o.good || null;
    ui.size = null;
    ui.offer = null;
    ui.reply = null;
  }
  draw(true);
  $('panel').scrollTop = 0;
}

// ---------- Panels ----------
const btn = (go, v, inner, extra = '') => `<button data-go="${go}" data-v="${esc(v)}" ${extra}>${inner}</button>`,
  on = b => `aria-pressed="${!!b}"`;
const PANEL = {
  patrol: () => `<h2>Patrols</h2><p>Patrols reduce theft, but people feel watched. Strength is ${num(S.policy.patrol || 0)}%.</p>${btn('page', 'budget#set-patrol', 'Patrol settings')}`,
  today,
  lens: () => LENS[ui.lens](),
  hall,
  country,
  mayor,
  people() {
    if (kin()) return household(kin());
    if (ui.lot != null) return building(S.lots[ui.lot]);
    const g = S.groups.find(g => g.id === ui.who);
    if (!g) {
      const list = S.groups.slice().sort((a, b) => a.trust - b.trust);
      return `<h2>${S.foe.power ? 'Who has it hardest' : 'Who needs you most'}</h2><p class="soft">Each person stands for a group of households. The number is their trust in ${S.foe.power ? O.foe(S).name + ', who governs now' : 'you'}, out of 100.</p>${townsfolk()}<div class="folk">${list
        .map(g => {
          const w = R.worst(S, g)[0];
          return btn(
            'who',
            g.id,
            `${face(g.id, g.trust)}<b>${who(g.id).name}</b><small>${roleOf(g.id)}. ${
              w ? 'Needs: ' + R.NEEDS[w.k].toLowerCase() : 'Content'
            }</small><i class="t" style="--c:${tone(g.trust)}">${Math.round(g.trust)}</i>`,
          );
        })
        .join('')}</div>${growing()}${wishing()}${search()}`;
    }
    const p = R.person(g.id),
      w = R.worst(S, g),
      top = w[0],
      fix = R.remedies(S, g),
      move = Math.round(g.trust - g.was),
      all = R.needs(S, g)
        .list.slice()
        .sort((a, b) => a.v - b.v);
    return `${btn('lens', 'mood', 'Everybody', 'class="back"')}<div class="who">${face(g.id, g.trust)}<div><h2>${who(g.id).name}</h2><p class="soft">${roleOf(g.id)}, ${who(g.id).age}, ${R.DISTRICTS[p.home]}. Speaks for ${g.n} households${F.kidsOf(g) ? ` with ${plural(F.kidsOf(g), 'child', 'children')}` : ''}: ${
      (planned() && { yara: 'officials and directors', ines: 'shop staff', baraka: 'farm workers' }[g.id]) || p.trade
    }.</p><p><b style="color:${tone(g.trust)}">Trust ${Math.round(g.trust)}</b>, ${feeling(g.trust)}${
      move ? (move > 0 ? ', rising' : ', falling') : ''
    }</p></div><blockquote>“${say(g, top)}”</blockquote></div>
    ${
      top
        ? `<div class="why"><span>Needs most, and why</span><b>${R.NEEDS[top.k]}</b><p>${top.parts
            .slice(0, 2)
            .map(x => reason(x, g))
            .join(' ')}</p></div>`
        : ''
    }
    ${
      S.foe.power
        ? `<h3>What you can do for them</h3>${campaigning(g, top)}`
        : fix.length
          ? helps(fix, `the daily life of these ${g.n} households improves on average`)
          : top
            ? '<p class="soft">You have done what can be done about this. Now it needs time.</p>'
            : ''
    }
    <h3>Families in this group</h3><p class="soft">They do not all live alike. These have it hardest now.</p>${folk(hardest(S.households.list.filter(h => h.group === g.id)).slice(0, 4))}${btn('own', g.id, `See the household of ${who(g.id).name}`)}
    <h3>All needs, on average</h3>${bars(all)}`;
  },
  build() {
    const stock = `<div class="stock">${['timber', 'bricks', 'machines']
      .map(k => `<div class="${S.goods[k] < 1 ? 'no' : ''}"><b>${num(S.goods[k])}</b><span>${k}</span></div>`)
      .join('')}<div class="${S.money.state < 3000 ? 'no' : ''}"><b>${num(S.money.state)}</b><span>crowns</span></div>${
      planned() ? `<div class="${S.fx < 2000 ? 'no' : ''}"><b>${num(S.fx)}</b><span>foreign money</span></div>` : ''
    }</div>`;
    if (ui.plan === 'industry') return planned() ? found() : invite();
    if (ui.plan) {
      const pl = R.PLANS[ui.plan],
        lot = R.site(S, ui.plan, ui.d),
        lack = ['timber', 'bricks', 'machines'].filter(k => pl[k] > S.goods[k]),
        bids = Object.keys(R.BIDS).filter(b =>
          planned() ? b === 'state' : b !== 'state' && (b !== 'own' || S.policy.dept),
        );
      if (!bids.includes(ui.bid)) ui.bid = bids[bids.length > 1 ? 1 : 0];
      const tall = R.taller(S, ui.plan, ui.d),
        cost = b => R.price(S, ui.plan, b, ui.d),
        help =
          lot == null || ['looms', 'dredge'].includes(ui.plan)
            ? []
            : S.groups
                .map(g => [g, R.lift(S, g, ui.plan, ui.d)])
                .filter(x => x[1] >= 0.1)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 3);
      return `${btn('plan', '', 'All projects', 'class="back"')}<div><h2>${pl.name}</h2><p class="soft">Needs ${[
        ['timber', pl.timber],
        ['bricks', pl.bricks],
        ['machines', pl.machines],
      ]
        .filter(x => x[1])
        .map(x => unitOf(x[0], x[1]))
        .join(', ')}.${pl.staff ? ` Staff cost ${num(pl.staff * 48)} a year afterwards.` : ''}</p></div>
      ${
        pl.where
          ? `<h3>Which district?</h3><div class="pick">${Object.entries(R.DISTRICTS)
              .map(([k, n]) => btn('where', k, n, on(ui.d === k)))
              .join('')}</div>`
          : ''
      }
      ${
        lot == null
          ? `<p class="reply no">${R.block(S, ui.plan, ui.d)}${ui.plan === 'land' && R.land(S, ui.d).why ? ` ${R.land(S, ui.d).why}` : ''}</p>`
          : `${
              tall
                ? `<p class="hold">No free land is left here, so ${ui.plan === 'park' ? 'the park grows along the street' : 'the building that stands gets a new floor'}. That costs 15% more.</p>`
                : ''
            }<p>${
              help.length
                ? 'Helps most: ' + help.map(([g, v]) => `${who(g.id).name} (${v < 1 ? 'a little' : '+' + Math.round(v)})`).join(', ') + '.'
                : ui.plan === 'looms'
                  ? `Your looms are generation ${S.mill.level + 1}. Foreign mills are at about ${Math.min(7, Math.floor(S.week / 100) + 1)}. New ones let each weaver make far more, so cloth gets cheaper, and the mill may need fewer weavers. They would need ${num(E.wanted(S, S.mill.level + 1))} trained households, and the town has ${num(E.trained(S))}. With fewer, they run below what they could do.`
                  : ui.plan === 'dredge'
                    ? 'A deeper river carries high water past the town. It shows its worth only when the flood comes.'
                    : ui.plan === 'land'
                      ? `${planned() ? 'You pay for the streets. The building firm then puts up houses there from the treasury' : 'You pay for the streets. Owners then build houses and a shop there with their own money'}, one after the other, as long as the town is short of homes. There is room for ${num(S.lots.filter(l => l.as === 'cottage' && l.d === ui.d).length * 5 + S.lots.filter(l => l.as === 'flats' && l.d === ui.d).length * 30)} families, if you add flats. ${planned() ? 'The ways are longer than from the old streets.' : 'The further out a home lies, the lower its rent and the longer the way.'}`
                    : ui.plan === 'centre'
                      ? `A place for children and parents, in rented rooms. Fewer families sink into drinking, and those with children recover almost twice as fast. ${num(S.households.list.filter(h => h.worn > 25 && (h.home != null ? S.lots[h.home].d : h.camp) === ui.d).length)} families in ${R.DISTRICTS[ui.d]} are badly worn down now. The staff cost 90 a week, and it takes half a year to work fully.`
                    : ui.plan === 'tramline'
                      ? 'Hardly anybody would save time on it now. It pays once more families live there.'
                    : ui.plan === 'tram'
                      ? 'People reach work anywhere in town, and firms like a town with a tram.'
                      : ['power', 'turbines'].includes(ui.plan)
                        ? ''
                        : ui.plan === 'streets'
                          ? `Cars need them. ${num(W.wanting(S).cars)} households want one today, and the number grows.`
                          : ui.plan === 'clean'
                        ? 'Smoke and smells no longer settle over the houses.'
                        : ui.plan === 'vocational'
                          ? `The looms and engines need ${num(E.wanted(S))} trained households, and the town has ${num(E.trained(S))}. Teenagers learn for three years, so it takes time. People without work find new work sooner.`
                          : 'Nobody lacks this much right now.'
            }</p>${['power', 'turbines'].includes(ui.plan) ? `<p class="hold">${powerLine()}${ui.plan === 'turbines' ? ` At full load the station then burns ${num(Grid.COAL * (Grid.capacity(S) + R.POWER))} coal a week instead of ${num(Grid.COAL * Grid.capacity(S))}, so the store has to be larger.` : ''}</p>` : ''}${ui.plan === 'tramline' ? `<p class="hold">${plural(suburb(ui.d), 'household lives', 'households live')} on the new land in ${R.DISTRICTS[ui.d]}. The tram takes them to the main road, where they change.${planned() ? '' : ' Homes there get a little dearer, because the town is closer.'}</p>` : ''}
      <h3>${planned() ? 'Who builds it' : 'Who gets the job?'}</h3><div class="acts">${bids
        .map(b =>
          btn(
            'bid',
            b,
            `<b>${R.BIDS[b].name}</b><span>${num(cost(b))}</span><small>${plural(
              Math.max(1, Math.round(R.weeks(ui.plan, b) / (planned() ? S.buildPace : 1) / 4)),
              'month',
            )}. ${R.BIDS[b].note}</small>`,
            on(ui.bid === b),
          ),
        )
        .join('')}</div>
      ${stock}${
        cost(ui.bid) > S.money.state
          ? `<p class="soft">The whole project costs more than the town has. ${btn('loan', '1', 'Borrow money')}</p>`
          : ''
      }${
        lack.length
          ? `<p class="reply no">Not enough ${lack.join(' or ')} in the yard. Work starts and then waits until a ship brings more. ${btn(
              'fixlack',
              lack[0],
              lack[0] === 'bricks' ? 'The kiln makes more each week' : 'Find a supplier',
              lack[0] === 'bricks' ? 'disabled' : '',
            )}</p><p class="soft">Or release the money first, then buy what is missing on the open market.</p>`
          : ''
      }
      ${btn(
        'fund',
        '',
        `Release the first ${num(cost(ui.bid) / 4)}`,
        'class="main"',
      )}<p class="soft">The money goes out in four parts. Each is paid when the last part is finished.</p>`
      }`;
    }
    return `<h2>${planned() ? 'Building orders' : 'Public works'}</h2>${stock}${S.projects
      .map(
        p =>
          `<div class="job"><div class="row"><h3>${R.PLANS[p.plan].name}${
            p.d && R.PLANS[p.plan].where ? ', ' + R.DISTRICTS[p.d] : ''
          }</h3>${btn('stop', p.id, ui.stop === p.id ? 'Really stop?' : 'Stop')}</div><div class="p">${[0, 1, 2, 3]
            .map(i => `<i style="--w:${Math.max(0, Math.min(1, p.done - i)) * 100}%"></i>`)
            .join('')}</div>${
            p.wait
              ? `<p class="hold">Standing still: ${
                  p.wait === 'money'
                    ? 'the town has no money left. A loan could help'
                    : 'no ' + p.wait + ' in the yard'
                }</p>${
                  p.wait === 'money'
                    ? ''
                    : `<div class="acts">${
                        buyMissing(p.id, R.shortfall(S, p)) || '<p class="soft">The missing goods are at sea.</p>'
                      }</div>`
                }`
              : `<p class="soft">${R.BIDS[p.bid].name}. Part ${Math.min(4, p.paid || 1)} of 4 under way.</p>`
          }</div>`,
      )
      .join('')}
    <p class="soft">${
      planned()
        ? `You give the order, and the state building firm finds the site. It has ${C.hands(S).build} households and works at ${Math.round(S.buildPace * 100)}% of the usual speed. Nobody else builds homes here.`
        : 'You choose and pay. The town finds the site and builds. Cottages go up by themselves where homes are short, as long as there is timber.'
    }</p><div class="acts">${btn(
      'plan',
      'industry',
      planned()
        ? '<b>Found a state factory</b><small>New goods to sell abroad. You pay, you staff it, and you keep the money.</small>'
        : `<b>Invite a new industry</b><small>Work for people without a job. ${R.jobless(S)} households have none now.</small>`,
    )}${Object.entries(R.PLANS)
      .map(([k, p]) => {
        const no = p.where ? null : R.block(S, k);
        return btn(
          'plan',
          k,
          `<b>${p.name}</b><span>${no ? '' : 'about ' + num(p.cost)}</span>${no ? `<small>${no}</small>` : ''}`,
          no ? 'disabled' : '',
        );
      })
      .join('')}</div>`;
  },
  trade() {
    const p = R.PARTNERS[ui.partner];
    if (p) {
      const deal = S.deals.find(d => d.who === ui.partner),
        sells = S.sells[ui.partner],
        good = sells.includes(ui.good) ? ui.good : sells[0],
        sizes = R.SIZES[good],
        size = sizes.includes(ui.size) ? ui.size : sizes[0],
        tar = R.FEELS[ui.partner],
        wall = S.walls[ui.partner];
      ui.good = good;
      ui.size = size;
      return `${btn('partner', '', 'All partners', 'class="back"')}<div><h2>${p.name}</h2><p class="soft">Sells ${sells
        .map(g => `${R.GOODS[g]} for ${num1(R.quote(S, ui.partner, g))}`)
        .join(' and ')} each today. ${R.wantText(S, ui.partner)} It also likes ${S.likes[ui.partner]
        .map(g => R.GOODS[g])
        .join(' and ')}. Trust in you: ${Math.round(S.trust[ui.partner])}.</p><p class="soft">Every ship on time adds half a point, and a late one costs 3. Cancelling a deal costs 20, and breaking a tariff promise 28. Below 40, old quarrels fade by a point a month.</p>${
        wall >= 5
          ? `<p class="hold">It keeps ${wall}% of what your goods earn there. ${
              deal?.cap != null || S.policy[tar] <= (tar === 'tariff' ? 35 : 20)
                ? 'It is taking that tariff down step by step, because you lowered yours.'
                : `That answers your ${S.policy[tar]}% tariff on ${R.TARIFFS[tar]}. Lower yours, and it will follow within months.`
            }</p>`
          : ''
      }${
        S.depend[ui.partner]
          ? '<p class="soft">It knows you depend on it and charges more. Buying elsewhere for a while brings the price down.</p>'
          : ''
      }${
        S.rival.taken[ui.partner] ? `<p class="soft">${R.RIVAL} has a deal here too, so you must offer more.</p>` : ''
      }${
        S.shut[ui.partner]
          ? `<p class="reply no">Its harbour is closed to you for ${Math.ceil(S.shut[ui.partner] / 4)} more months.</p>`
          : ''
      }</div>
      ${
        deal
          ? `<div class="job"><h3>${deal.size} ${unit(deal.size, deal.good)} a month</h3><p>You agreed: ${
              deal.give
                ? `sell them ${deal.amount} ${R.GOODS[deal.give]} a month`
                : low1(R.offerText(ui.partner, deal.offer))
            }.</p><p class="soft">${deal.left} months left.</p>${btn(
              'cancel',
              ui.partner,
              ui.stop === ui.partner ? 'Really cancel? They will remember.' : 'Cancel the deal',
            )}</div>`
          : `${
              sells.length > 1
                ? `<h3>What do you want to buy?</h3><div class="pick">${sells
                    .map(g => btn('good', g, cap1(R.GOODS[g]), on(g === good)))
                    .join('')}</div>`
                : ''
            }<h3>How much each month?</h3><div class="pick">${sizes
              .map(z =>
                btn(
                  'size',
                  z,
                  `${z} ${
                    z === 1 && good === 'machines' ? 'machine' : R.GOODS[good]
                  }<br><small>${num(z * R.quote(S, ui.partner, good))}</small>`,
                  on(size === z),
                ),
              )
              .join('')}</div>
      <h3>What do you offer?</h3><div class="acts">${Object.entries(R.OFFERS)
        .filter(
          ([k]) =>
            !(planned() && k.startsWith('access')) &&
            !(R.PRODUCTS[k] && k !== 'cloth' && !R.canMake(S, k)) &&
            !(
              k.startsWith('access') &&
              S.policy[tar] <= (k === 'access10' ? 10 : 30) &&
              S.wants[ui.partner] !== 'access'
            ),
        )
        .map(([k]) =>
          btn(
            'offer',
            k,
            `<b>${R.offerText(ui.partner, k)}</b>${
              k === 'access10' || k === 'access30'
                ? `<small>It is ${S.policy[tar]}% now. ${
                    {
                      tariff: 'Cheaper cloth for everyone, fewer orders for the mill.',
                      tarFood: 'Cheaper bread, less income for your farm.',
                      tarGoods: 'Cheaper goods in the shops, fewer sales for your own factories.',
                    }[tar]
                  }</small>`
                : k === 'cloth'
                  ? `<small>60 a month. More work for the mill.</small>`
                  : ['fish', 'furniture', 'engines', 'appliances'].includes(k)
                    ? `<small>${R.AMOUNT[k]} a month at the usual price of ${num(R.PRODUCTS[k].base * R.edge(S, k))}, whatever the world pays.${
                        S.likes[ui.partner].includes(k) ? ' They are glad to get it.' : ''
                      }${(x => (x ? ` It would make the factory ${Math.abs(x)} points ${x > 0 ? 'surer' : 'less sure'} of its future.` : ''))(planned() ? 0 : Firm.dealHelp(S, k, R.AMOUNT[k]))}</small>`
                    : k === 'bricks'
                      ? `<small>28 a month. The hill must be able to ship them.</small>`
                      : ''
            }`,
            on(ui.offer === k),
          ),
        )
        .join('')}</div>
      ${
        ui.reply
          ? `<p class="reply ${ui.reply.ok ? 'yes' : 'no'}"><b>${p.name}:</b> “${esc(ui.reply.why)}”</p>${
              !ui.reply.ok && R.OPEN[good] ? btn('toopen', good, `Buy ${good} on the market instead`) : ''
            }`
          : ''
      }${btn(
        'ask',
        '',
        ui.reply?.ok ? 'Sign for two years' : 'Ask them',
        `class="main" ${ui.offer ? '' : 'disabled'}`,
      )}`
      }`;
    }
    return `<h2>Trading partners</h2><p class="soft">Your hills have clay and grain, but no timber and no machines. What partners make, and what they want, changes over the years. A deal needs something for both sides, and it pays the usual price, in good years and bad.</p><div class="acts">${Object.entries(
      R.PARTNERS,
    )
      .map(([k, p]) => {
        const d = S.deals.find(d => d.who === k);
        return btn(
          'partner',
          k,
          `<b>${p.name}</b><span>${d ? 'Deal running' : 'Trust ' + Math.round(S.trust[k])}</span><small>${
            d
              ? `${d.size} ${unit(d.size, d.good)} a month, ${d.left} months left`
              : `Sells ${S.sells[k].map(g => `${R.GOODS[g]} for ${num1(R.quote(S, k, g))}`).join(' and ')}. ${
                  S.shut[k] ? 'Its harbour is closed.' : R.wantText(S, k)
                }${S.walls[k] >= 5 ? ` Tariff on your goods: ${S.walls[k]}%.` : ''}${
                  S.rival.taken[k] ? ` ${R.RIVAL} trades there too.` : ''
                }`
          }</small>`,
        );
      })
      .join('')}</div>
    ${market()}<h3>Your rival, ${R.RIVAL}</h3><div class="bars"><span>Life in ${R.townName(S)}</span><div><i style="width:${R.approval(S)}%;--c:#b8432f"></i></div><b>${Math.round(R.approval(S))}</b><span>Life in ${R.RIVAL}</span><div><i style="width:${S.rival.life}%;--c:#1d6e7c"></i></div><b>${Math.round(S.rival.life)}</b></div><p class="soft">When life is clearly better there, families move. It also signs the partners you leave alone.</p>
    ${
      planned() || upstream()
        ? ''
        : `<h3>Cloth: your mill against the ships</h3>${curves('mill')}${mood(S.mill.mood, Firm.millWeighs(S))}<p class="soft">Mill jobs now ${S.mill.jobs} of ${S.mill.cap}. Foreign mills get about 6% better every year. Imports hold ${Math.round(S.mill.share * 100)}% of the market. Cloth costs ${S.price.cloth.toFixed(1)}.</p>`
    }`;
  },
  budget() {
    if (ui.loan) return borrow();
    if (planned()) return planPanel();
    const set = (k, name, min, max, unit, text) =>
      `<label class="set"><span>${name}</span><b id="out-${k}">${S.policy[k]}${unit}</b><input type="range" id="set-${k}" data-k="${k}" data-u="${unit}" min="${min}" max="${max}" step="${k === 'tax' ? 1 : 10}" value="${S.policy[k]}"><small>${text}</small></label>`;
    const f = S.week % 48 > 11 || !S.year ? S.stat.flows : S.year,
      year = f === S.year ? 'Last year' : 'This year so far',
      rows = Object.entries(f).sort((a, b) => b[1] - a[1]),
      t = rows.reduce((x, r) => x + r[1], 0);
    return `<h2>Budget</h2>${
      S.part < 0.97
        ? `<p class="hold"><b>The overdraft is nearly used up.</b> The town pays ${pct(S.part)}% of wages, pensions and jobless pay. Building sites wait.</p>`
        : ''
    }${set('tax', 'Income tax', 10, 34, '%', 'Pays for everything. Above 16% people start to grumble.')}${set(
      'tariff',
      'Tariff on foreign cloth',
      0,
      100,
      '%',
      S.promised != null
        ? `You promised Maluwa at most ${S.promised}%. Going higher breaks the deal.`
        : 'High: the mill is safe and cloth is dear. Low: the opposite. Above 35% Maluwa answers with its own.',
    )}${set(
      'tarFood',
      'Tariff on foreign grain',
      0,
      60,
      '%',
      `${capOf('tarFood')}High: the farm earns more and bread is dearer. Above 20% Umbeya answers with its own.`,
    )}${set(
      'tarGoods',
      'Tariff on foreign factory goods',
      0,
      60,
      '%',
      `${capOf('tarGoods')}Furniture, tinned fish, engines, household machines and cars. Your shops sold ${num(S.home.own)} of your own and ${num(S.home.foreign)} from abroad last week. Above 20% Norrhaven and Haelin answer with their own.`,
    )}${set(
      'duty',
      'Export duty',
      0,
      30,
      '%',
      'Your share of everything new industries sell, and of cloth sold on the open market. Above 10% firms start to think about leaving.',
    )}${set(
      'upkeep',
      'Upkeep of roads, bridge and buildings',
      0,
      130,
      '%',
      `Roads are at ${Math.round(S.roads)}%${
        S.bridge.open ? `, the bridge at ${Math.round(S.bridge.cond)}%` : ''
      }. Savings here come back as accidents.`,
    )}${set(
      'pension',
      'Pensions',
      50,
      150,
      '%',
      `Paid to ${S.groups.find(g => g.id === 'tomas').n} households. Longer lives and more people who retire raise the bill.`,
    )}${set(
      'bread',
      'Bread support',
      0,
      50,
      '%',
      'The town pays this share of everyone’s food. Popular, and expensive.',
    )}${set(
      'wealth',
      'Tax on fortunes',
      0,
      50,
      '%',
      `Taken every year from savings above a limit and shared out. The gap between rich and poor is ${Math.round(R.gini(S) * 100)} of 100.`,
    )}${set('dole', 'Jobless pay', 0, 80, '%', 'Share of the last wage for people without work.')}${set('jobs', 'Public works jobs', 0, 40, ' places', `Roads and drains. Takes those who have been out for longest, up to five a week, and each costs 60 a week. They leave as soon as ordinary work wants them. Neighbours of worn-down families see it, and blame the town less. ${num(S.townJobs || 0)} work there now${S.policy.jobs && !S.townJobs && !R.jobless(S) ? ', because nobody is without work' : ''}. The jobs end when the money does.`)}${set('patrol', ...PATROL())}${S.households ? set('oldplaces', ...OLD.places()) + set('oldshare', ...OLD.share()) : ''}
    ${schools()}
    <h3 id="bank">The bank</h3><p>Loans in town: <b>${num(S.bank.credit)}</b>. Land costs <b>${Math.abs(pct(S.bank.land - 1))}% ${S.bank.land >= 1 ? 'more' : 'less'}</b> than at the start. ${
      S.bank.bust
        ? `<b style="color:#b8432f">Crisis, about ${Math.ceil(S.bank.bust / 4)} more months.</b>`
        : K.squeeze(S) > 0.15
          ? '<b style="color:#b8432f">It is calling in loans. That can start the very crisis you want to avoid.</b>'
          : K.strain(S) > 0.45
            ? '<b style="color:#b8432f">One scare could bring it down.</b>'
            : K.strain(S) > 0.28
              ? '<b style="color:#b07a10">It is running hot.</b>'
              : 'It looks solid.'
    }</p><p class="soft">${
      S.bank.bust
        ? 'It lends nothing now, so building and shops stand still.'
        : `It lends ${num(S.bank.lend || 0)} a week to builders, shops and small firms.${
            S.bank.land > 1.08 ? ' Dear land also fills your treasury with land tax.' : ''
          } The more it has lent when a crash comes, the longer and dearer the crisis.`
    }${
      S.bank.saved
        ? ` The town has rescued it ${S.bank.saved === 1 ? 'once' : S.bank.saved + ' times'}, so it lends more boldly.`
        : ''
    }</p>${spark(S.bank.h)}${set(
      'reserve',
      'Money the bank must keep back',
      10,
      60,
      '%',
      `${
        Math.abs(S.policy.reserve - S.bank.held) >= 1
          ? `It holds ${Math.round(S.bank.held)}% now and needs about ${Math.max(
              1,
              Math.round(Math.abs(S.policy.reserve - S.bank.held) / (S.policy.reserve > S.bank.held ? 2 : 6)),
            )} more months to get there. `
          : ''
      }Low: easy credit, more jobs, and land that climbs until it falls. Above 30% small firms get no loans. While credit runs hot, raise it in small steps: a big jump forces the bank to call loans in.`,
    )}
    <h3 id="rules">Big firms and small ones</h3><p>Belmonte Stores holds <b>${pct(S.mono)}%</b> of the shops${
      K.markup(S) > 1.02 ? ` and adds about ${pct(K.markup(S) - 1)}% to prices` : ''
    }. Small businesses give work to <b>${S.serv.hands}</b> households.</p><p class="soft">You cannot order a private firm to shrink. Cheap imports slow it down. A law and a court can split it, if the judges agree.</p>
    <div class="acts">${
      !S.law
        ? btn(
            'act1',
            'law',
            `<b>Pass a competition law</b><span>${num(K.LAW.cost)}</span><small>The court opens after seven months. Owners will be angry.</small>`,
          )
        : S.suit
          ? `<p class="hold">The case against Belmonte Stores is being heard. Judgment in about ${Math.max(
              1,
              Math.ceil((S.suit.w - S.week) / 4),
            )} months.</p>` +
            btn(
              'act1',
              'drop',
              '<b>Drop the case</b><small>The owners are relieved, small shopkeepers are not. You can sue again in a year.</small>',
            )
          : btn(
              'act1',
              'sue',
              `<b>Take Belmonte Stores to court</b><span>${num(K.LAW.sue)}</span><small>${
                S.week < S.law
                  ? `The court opens in ${Math.ceil((S.law - S.week) / 4)} months.`
                  : S.week - S.sued < 48
                    ? 'The court heard a case less than a year ago.'
                    : `Chance to win: about ${pct(K.chance(S))}%. The larger the firm, the plainer the case.`
              }</small>`,
              S.week < S.law || S.week - S.sued < 48 || S.mono < 0.25 ? 'disabled' : '',
            )
    }${btn(
      'stalls',
      '',
      `<b>Let small businesses use the squares</b><span>${S.policy.stalls ? 'Allowed' : 'Not allowed'}</span><small>More cafes, tailors and repair shops. Shopkeepers grumble at first.</small>`,
      on(S.policy.stalls),
    )}</div>
    <div class="acts">${btn(
      'dept',
      '',
      `<b>Town building crew</b><span>${S.policy.dept ? 'Running' : 'None'}</span><small>520 a week, even with nothing to build. It takes no profit, and it can do any project. ${crewJobs()}${S.policy.dept ? '' : ' To give work to people without a job, use public works jobs.'}</small>`,
      on(S.policy.dept),
    )}</div>
    <h3>Loans</h3>${
      S.loans
        .map(
          l =>
            `<div class="job"><div class="row"><h3>${R.LENDERS[l.who].name}</h3>${
              l.left ? btn('repay', l.who, 'Pay back now', l.left > S.money.state ? 'disabled' : '') : ''
            }</div><p>${
              l.left
                ? `You owe ${num(l.left)} at ${l.rate}% a year. It costs about ${num(
                    S.week < l.start + 24 ? (l.left * l.rate) / 4800 : R.weekly(l),
                  )} a week now.`
                : 'The money is on its way.'
            }</p>${l.open
              .filter(o => o.c)
              .map(
                o =>
                  `<p class="${R.meets(S, o.c) ? 'soft' : 'hold'}">${num(o.a)} waits for: ${cond(o.c)}${R.meets(S, o.c) ? ' (done)' : ''}</p>`,
              )
              .join('')}${l.kept
              .filter(c => c.k !== 'build')
              .map(c => `<p class="soft">You promised to keep: ${cond(c)}.</p>`)
              .join('')}</div>`,
        )
        .join('') || '<p class="soft">The town has no loans.</p>'
    }${btn('loan', '1', 'Borrow money')}
    ${weekly()}<h3>${year}</h3>${
      rows.length
        ? `<div class="flow">${rows
            .map(([k, v]) => `<span>${k}</span><b>${v > 0 ? '+' : '−'}${num(Math.abs(v))}</b>`)
            .join('')}<span class="sum">Balance</span><b class="sum">${t >= 0 ? '+' : '−'}${num(Math.abs(t))}</b></div>`
        : '<p class="soft">The first figures arrive next week.</p>'
    }<p class="soft">Without a loan, the town can overdraw 8,000 at 20% interest. From 5,000 on it pays wages and pensions only in part, and building sites wait.</p>`;
  },
  rival: rivalPanel,
  news() {
    return `<h2>What happened</h2><div class="news">${S.news
      .map(n => {
        const d = R.date(n.w);
        return `<p class="${n.tone}"><time>Year ${d.year}, ${d.season.toLowerCase()}</time><b>${esc(n.text)}</b></p>`;
      })
      .join(
        '',
      )}</div><h3>How often crises come</h3><div class="acts">${paces()}</div><h3>Name of the town</h3><label class="name"><input id="townname" type="text" maxlength="20" autocomplete="off" aria-label="Name of the town" value="${R.townName(S)}"></label>${btn('rename', '', 'Change the name')}<h3>Stop the clock</h3><div class="acts">${halts()}</div>${pictureSettingHtml()}<h3>Something wrong?</h3><div class="acts">${REPORT}</div><h3>What this version is</h3><p class="soft">Stage 5 of 9 has begun. Every family has its own home, work, purse and vote, and goods lie in real buildings until a cart moves them. Still to come in this stage: a town that spreads, coal and more goods, culture and the press. Later: a country of several towns (6), a trading world (7), diplomacy and war (8), and 150 years (9).</p>${btn(
      'new',
      '',
      ui.stop === 'new' ? 'Really start a new town?' : 'Start a new town',
    )}`;
  },
};
const monthsOf = w => {
  const m = Math.max(1, Math.ceil(w / 4));
  return plural(m, 'month');
};
const need = k => low1(R.NEEDS[k]);
/** Visiting a group or adding it to the programme, while the other side governs */
function campaigning(g, top) {
  const F = S.foe,
    off = S.week < F.busy ? 'disabled' : '',
    vow = F.vows.find(w => w.id === g.id);
  return `<div class="acts">${btn('visit', g.id, `<b>Visit them</b><small>Takes ${O.DAYS} weeks. Support that you win fades with time.</small>`, off)}${
    vow
      ? `<p class="soft">Your programme promises them: ${need(vow.k)}.</p>`
      : top
        ? btn(
            'plank',
            `${g.id}:${top.k}`,
            `<b>Promise them: ${need(top.k)}</b><small>Goes into your programme. Once you govern, you have two years to deliver.</small>`,
            off || (F.vows.length >= O.PLANKS ? 'disabled' : ''),
          )
        : ''
  }</div>${off ? `<p class="soft">You are on the road for ${plural(F.busy - S.week, 'more week', 'more weeks')}.</p>` : ''}`;
}
/** How each group would vote today */
const backers = () => {
  const mine = g => Math.round((S.foe.power ? 1 - O.share(S, g) : O.share(S, g)) * 100);
  return `<div class="bars">${S.groups
    .map(g => [g, mine(g)])
    .sort((a, b) => a[1] - b[1])
    .map(
      ([g, v]) =>
        `<span>${who(g.id).name}</span><div><i style="width:${v}%;--c:${v >= 50 ? '#4d7f35' : '#b8432f'}"></i></div><b>${v}</b>`,
    )
    .join('')}</div>`;
};
function rivalPanel() {
  const F = S.foe,
    f = O.foe(S),
    head = `<div class="who">${portrait(F.k, 55)}<div><h2>${f.name}</h2><p class="soft">${f.role}. ${f.text}</p><p><b style="color:${tone(R.votes(S))}">${R.votes(S)}% would choose you today</b></p></div></div>`;
  if (F.power) {
    const list = O.failures(S),
      no = O.noRecall(S),
      off = S.week < F.busy ? 'disabled' : '';
    return `${head}<p class="hold">${f.name} has governed since year ${R.date(F.since).year}. You lead the opposition, and the years pass faster.</p>
    <h3>What they have done</h3>${
      F.done.length
        ? `<div class="news">${F.done
            .slice(0, 5)
            .map(
              d => `<p><time>Year ${R.date(d.w).year}, ${R.date(d.w).season.toLowerCase()}</time><b>${d.text}</b></p>`,
            )
            .join('')}</div>`
        : '<p class="soft">Nothing yet.</p>'
    }<p class="soft">Daily life was ${Math.round(F.then.approval)} out of 100 when they started. It is ${Math.round(R.approval(S))} now.</p>
    <h3>Expose a failure</h3>${
      list.length
        ? `<div class="acts">${list
            .slice(0, 4)
            .map(x =>
              btn(
                'expose',
                `${x.id}:${x.k}`,
                `<b>${who(x.id).name}: ${need(x.k)}</b><small>${
                  x.vow ? 'They promised to solve this. ' : ''
                }It was ${x.was} and is ${x.now} now. Takes ${O.DAYS} weeks.</small>`,
                off,
              ),
            )
            .join('')}</div>`
        : '<p class="soft">Nothing has got clearly worse yet. After two years, promises they did not keep count too.</p>'
    }
    <h3>Your programme</h3>${
      F.vows.map(w => `<p>${who(w.id).name}: ${need(w.k)}</p>`).join('') ||
      `<p class="soft">Up to ${O.PLANKS} promises. Tap a face to make one.</p>`
    }${
      planned()
        ? `<div class="acts">${btn('visit', 'party', `<b>Win over officials</b><small>The congress counts them too. Takes ${O.DAYS} weeks.</small>`, off)}</div>`
        : ''
    }${off ? `<p class="soft">You are on the road for ${plural(F.busy - S.week, 'more week', 'more weeks')}.</p>` : ''}
    <h3>Vote of no confidence</h3><div class="acts">${btn(
      'recall',
      '',
      `<b>Bring the government down</b><small>${no || 'You have the support. You would govern the rest of this term.'}</small>`,
      no ? 'disabled' : '',
    )}</div><h3>Who would choose you</h3>${backers()}`;
  }
  const c = F.focus,
    g = c && S.groups.find(g => g.id === c.id),
    part = c && R.needs(S, g).list.find(n => n.k === c.k),
    facts = O.facts(S),
    wait = 40 - S.week + F.debated,
    vow = c && F.vows.find(w => w.id === c.id),
    line = {
      building: () => 'You are already building something against this.',
      better: x => `It has improved from ${x.from} to ${x.to}.`,
      trust: () => `${who(c.id).name} trusts you more than when this term began.`,
      record: x => `When ${f.name} governed, daily life fell from ${x.from} to ${x.to}.`,
    };
  return `${head}${
    c
      ? `<div class="why"><span>Campaigns with ${who(c.id).name} on</span><b>${R.NEEDS[c.k]}</b><p>“${O.SLOGAN[c.k]}”</p><p>${
          part.parts.length ? reason(part.parts[0], g) : ''
        }</p></div><h3>Your answer</h3><div class="acts">${btn(
          'who',
          c.id,
          `<b>Solve it</b><small>See what would help. It stands at ${Math.round(part.v)}. At ${O.goal(c.v)} the subject is gone.</small>`,
        )}${btn(
          'vow',
          `${c.id}:${c.k}`,
          `<b>Promise to solve it within a year</b><small>${
            vow
              ? `Promised. ${monthsOf(vow.by - S.week)} left.`
              : F.broken
                ? `You broke ${plural(F.broken, 'promise')}, so this one counts for less.`
                : 'Calms them at once. If you fail, you lose more than you won.'
          }</small>`,
          vow || F.vows.length >= O.VOWS ? 'disabled' : '',
        )}${btn(
          'debate',
          '',
          `<b>Answer in public</b><small>${
            wait > 0
              ? `The last debate is still fresh. ${cap1(monthsOf(wait))} to wait.`
              : facts.length
                ? facts.map(x => line[x.t](x)).join(' ')
                : 'You have nothing to show on this subject yet.'
          }</small>`,
          wait > 0 || !facts.length ? 'disabled' : '',
        )}</div>`
      : `<p>${F.rest > S.week ? `${f.name} is listening to people and looking for a subject.` : `${f.name} finds nothing to campaign on.`}</p>`
  }${
    F.vows.length
      ? `<h3>What you promised</h3>${F.vows
          .map(w => {
            const v = R.needs(
              S,
              S.groups.find(g => g.id === w.id),
            ).list.find(n => n.k === w.k).v;
            return `<p>${who(w.id).name}: ${need(w.k)}. Now ${Math.round(v)}, promised ${O.goal(w.v)}. ${monthsOf(w.by - S.week)} left.</p>`;
          })
          .join('')}`
      : ''
  }<h3>Who would vote for you</h3>${backers()}<p class="soft">Two things decide this: how people live, and what ${f.name} has told them. If you lose, ${f.name} governs and you lead the opposition.</p>`;
}
const unitOf = (g, n) => `${n} ${n === 1 && g === 'machines' ? 'machine' : g}`;
/** The last eight weeks, split: what comes and goes every week, and what was paid only now and then. Mixed together, one bill hides the trend. */
function weekly() {
  const W = S.stat.weeks || [];
  if (W.length < 4) return '';
  const keys = [...new Set(W.flatMap(w => Object.keys(w)))],
    row = ([k, v]) => `<span>${k}</span><b>${v > 0 ? '+' : '−'}${num(Math.abs(v))}</b>`,
    tot = k => W.reduce((t, w) => t + (w[k] || 0), 0),
    usual = k => W.filter(w => w[k]).length >= W.length * 0.7;
  const a = keys
      .filter(usual)
      .map(k => [k, Math.round(tot(k) / W.length)])
      .filter(x => x[1])
      .sort((x, y) => y[1] - x[1]),
    b = keys
      .filter(k => !usual(k))
      .map(k => [k, tot(k)])
      .filter(x => x[1])
      .sort((x, y) => y[1] - x[1]),
    t = a.reduce((x, r) => x + r[1], 0);
  return `<h3>An ordinary week</h3><div class="flow">${a.map(row).join('')}<span class="sum">Every week</span><b class="sum">${t >= 0 ? '+' : '−'}${num(Math.abs(t))}</b></div><p class="soft">Average of the last ${W.length} weeks. This is the line to watch: it shows whether the town earns or loses money.</p>${
    b.length ? `<h3>Now and then, last ${W.length} weeks</h3><div class="flow">${b.map(row).join('')}</div>` : ''
  }`;
}
const spark = h => {
  const n = h.length,
    X = i => (n < 2 ? 0 : (i / (n - 1)) * 200),
    Y = v => 36 - ((v - 0.4) / 1.3) * 32;
  return `<svg viewBox="0 0 200 40" height="40" width="100%" preserveAspectRatio="none" role="img" aria-label="World price over the last years"><path d="M0 ${Y(1)}H200" stroke="#9fb3ae" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/><path d="${h
    .map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`)
    .join('')}" fill="none" stroke="#1d6e7c" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>`;
};
/** Confidence of a private firm, with the points it is made of */
function mood(v, list, note) {
  return `<div class="bars"><span>Confidence</span><div><i style="width:${Math.round(v)}%;--c:${tone(v)}"></i></div><b>${Math.round(v)}</b></div><p class="soft">It ${
    v > Firm.MOOD.build
      ? 'wants to grow'
      : v > 48
        ? 'is content'
        : v > Firm.MOOD.warn
          ? 'is careful with hiring'
          : v > Firm.MOOD.shrink
            ? 'is worried and sends people home'
            : 'thinks of closing'
  }.${note ? ' ' + note : ''}</p>${
    list.length
      ? `<div class="flow">${list
          .slice(0, 5)
          .map(
            ([x, why]) =>
              `<span>${esc(why.replace(/\.$/, ''))}</span><b class="${x < 0 ? 'minus' : ''}">${x > 0 ? '+' : '−'}${Math.abs(x)}</b>`,
          )
          .join('')}</div>`
      : ''
  }`;
}
const priceWord = d =>
  d > 1.25
    ? '<b style="color:#3f7a2c">very high</b>'
    : d > 1.08
      ? 'above normal'
      : d < 0.7
        ? '<b style="color:#b8432f">very low</b>'
        : d < 0.92
          ? 'below normal'
          : 'about normal';
/** One market for every good. Each row says what it costs today, what there is, and what can be bought and sold. */
function market() {
  const makes = g => g === 'cloth' || S.firms.some(f => R.makes(f.k) === g),
    all = ['cloth', 'fish', 'furniture', 'engines', 'appliances', 'timber', 'machines', 'bricks', 'coal', ...(planned() ? ['tea'] : [])];
  return `<h3 id="market">The market</h3><p class="soft">Prices rise and fall. ${
    planned()
      ? 'Everything you sell brings foreign money, and everything you buy costs it.'
      : `What a factory sells belongs to the factory, and the town takes ${S.policy.duty}% export duty. What the town buys belongs to the town.`
  } Large orders move the price against you. A ship needs a month.</p>${all.map(g => row1(g, makes(g))).join('')}`;
}
function row1(g, made) {
  if (g === 'cloth' && upstream() && !planned()) made = false; // it comes from the port, and the shops own it
  const P = R.PRODUCTS[g],
    o = R.OPEN[g],
    d = P ? S.px[g].d : S.heat[g],
    w = P ? R.worldPrice(S, g) : R.openPrice(S, g, 1),
    cl = g === 'cloth',
    town = !planned() && g in Firm.STORE,
    n = !P ? 0 : cl && planned() ? Math.max(0, S.goods.cloth - 60) : R.spare(S, g),
    own = !planned() || !P ? (g in Firm.BACK ? Firm.mine(S, g) : 0) : 0,
    lot = own && !(g in Firm.STORE) ? Math.min(own, o.sizes[1]) : own, // a whole yard should not go with one tap
    buys = o && (!o.plan || planned()) && !(planned() && g in Firm.STORE && !made) ? o.sizes : [],
    sea = R.ordered(S, g),
    stock = P
      ? `${made ? (n ? num(n) + ' to spare' : 'none to spare') : 'not made here'}${town && (S.own[g] || sea) ? `, the town owns ${num(S.own[g])}` : ''}`
      : `${num(S.goods[g])} in the yard`;
  return `<div class="job" id="market-${g}"><div class="row"><h3>${P ? P.name : cap1(g)}</h3><span class="soft">${stock}${sea ? `, ${sea} at sea` : ''}</span></div><p><b>${
    w < 20 ? w.toFixed(1) : num(w)
  }</b> each, ${priceWord(d)}.${
    cl && planned()
      ? ' Every piece you export is missing in your own shops.'
      : cl && !upstream()
        ? ` Your mill needs ${S.mill.price.toFixed(1)} to weave one${S.mill.price > w ? ', so every export is a loss for it. New looms change that' : ', so exports pay off'}.`
        : ''
  }</p>${P ? spark(S.px[g].h) : ''}${
    made && P
      ? `<div class="pick">${btn('export', g + ':1', cl ? 'Export 40 a week' : 'Sell every week', on(S.sell[g]))}${btn(
          'export',
          g + ':0',
          cl ? 'Do not export' : 'Keep in the warehouse',
          on(!S.sell[g]),
        )}${btn('sellall', g, `Sell all now<br><small>${n ? num(n * w) : 0}</small>`, n ? '' : 'disabled')}</div>${
          cl
            ? ''
            : `<p class="soft">Dashed line: the usual price, which a trade deal pays, ${num(P.base * R.edge(S, g))} today.</p>`
        }`
      : ''
  }${
    buys.length || own
      ? `<div class="pick">${buys
          .map(k => {
            const c = Math.round(R.openPrice(S, g, k) * k);
            return btn(
              'buy',
              g + ':' + k,
              `Buy ${g === 'machines' && k === 1 ? '1' : num(k)}<br><small>${num(c)}</small>`,
              c > S.money.state ? 'disabled' : '',
            );
          })
          .join('')}${
          own
            ? btn(
                'resell',
                g + ':' + lot,
                `Sell ${town ? 'the town’s ' : ''}${num(lot)}<br><small>${num(Firm.sellPrice(S, g, lot) * lot)}</small>`,
              )
            : ''
        }</div>`
      : ''
  }${
    town
      ? `<p class="soft">The town can buy these ${made ? 'to fill a trade deal its factory cannot meet, or ' : 'and hold them '}to wait for a better price.</p>`
      : g === 'bricks'
        ? `<p class="soft">The kiln sells its spare bricks by itself.</p>`
        : g === 'timber' || g === 'machines'
          ? own
            ? '<p class="soft">Selling pays far less than buying costs. Building sites keep what they need.</p>'
            : ''
          : ''
  }</div>`;
}
/** One tap for everything a site still lacks */
function buyMissing(id, need) {
  const l = Object.entries(need);
  if (!l.length) return '';
  const c = l.reduce((t, [g, n]) => t + R.openPrice(S, g, n) * n, 0);
  return btn(
    'missing',
    id,
    `<b>Buy what is missing on the open market</b><span>${num(c)}</span><small>${l.map(([g, n]) => unitOf(g, n)).join(' and ')}, here in a month.${
      c > S.money.state ? ' The town does not have enough money.' : ''
    }</small>`,
    c > S.money.state ? 'disabled' : '',
  );
}
function invite() {
  return `${btn(
    'plan',
    '',
    'All projects',
    'class="back"',
  )}<div><h2>Invite a new industry</h2><p class="soft">Firms are private. You cannot order them here, but you can make the town worth it. ${R.jobless(S)} households have no work. There are two sites, and each firm can grow to four halls. A firm that trusts its future builds by itself.</p></div>${Object.entries(
    R.FIRMS,
  )
    .map(([k, F]) => {
      const f = S.firms.find(f => f.k === k),
        l = f && S.lots.find(l => l.id === f.lot),
        full = R.plot(S, k) == null;
      return `<div class="job"><h3>${F.name}</h3><p>${F.note}</p>${
        f
          ? `<p><b>${!l.on ? 'Under construction.' : `${f.hands} of ${F.jobs * f.size} jobs filled.`}</b>${
              !l.on
                ? ''
                : f.want < F.jobs * f.size * 0.8
                  ? ' It has fewer orders or materials than it could use.'
                  : f.hands < f.want
                    ? ' It is hiring.'
                    : ''
            }${f.grow ? ' A second hall is being built.' : ''}${f.stake ? ' Half of it belongs to the town.' : ''}${
              f.leaves
                ? ' It plans to leave.'
                : f.free > S.week
                  ? ` No profit tax for ${Math.ceil((f.free - S.week) / 4)} more months.`
                  : ''
            }</p>${l.on ? mood(f.mood, Firm.weighs(S, f), f.mood > Firm.MOOD.build || f.grow ? Firm.waits(S, f) || 'It will build another hall with its own money soon.' : '') : ''}${
              l.on && S.week >= f.born + 48
                ? `<p class="${
                    R.edge(S, R.makes(k)) < 0.85 ? 'hold' : 'soft'
                  }">Others copy its product, so it earns ${Math.round((1 - R.edge(S, R.makes(k))) * 100)}% less than it could.</p>${btn(
                    'renew',
                    k,
                    `<b>Give it new machines</b><small>${R.RENEW * f.size} machines from your yard, you have ${S.goods.machines}. It pays part of the price.</small>`,
                    S.goods.machines < R.RENEW * f.size ? 'disabled' : '',
                  )}`
                : ''
            }${
              l.on
                ? btn('tosell', '', `Decide where its ${R.GOODS[R.makes(k)]} ${k === 'engines' || k === 'appliances' ? 'go' : 'goes'}`)
                : ''
            }`
          : `<p class="soft">Makes ${R.GOODS[R.makes(k)]}, wanted in ${
              Object.keys(S.likes)
                .filter(w => S.likes[w].includes(R.makes(k)))
                .map(w => R.PARTNERS[w].name)
                .join(' and ') || 'no partner town today, so it lives from your own shops and the open market'
            }. ${F.jobs} jobs at ${F.wage} crowns a week.</p>`
      }${
        full
          ? f
            ? ''
            : '<p class="soft">Both sites are taken.</p>'
          : `<div class="acts">${Object.entries(R.PULLS)
              .map(([p, t]) =>
                btn(
                  'invite',
                  k + ':' + p,
                  `<b>${f ? 'Another hall: ' + t[0].toLowerCase() + t.slice(1) : t}</b>${
                    p === 'free' ? '<small>A firm that came only for this may leave when it ends.</small>' : ''
                  }`,
                ),
              )
              .join('')}</div>`
      }${ui.said?.k === k ? `<p class="reply no"><b>${F.firm}:</b> “${esc(ui.said.why)}”</p>` : ''}</div>`;
    })
    .join('')}`;
}
const cond = c =>
  c.k === 'build'
    ? `${{ school: 'a new primary school', flats: 'a new block of flats' }[c.plan] || 'a new ' + c.plan} in ${R.DISTRICTS[c.d]}`
    : `${{ pension: 'pensions', tariff: 'cloth tariff', dole: 'jobless pay', upkeep: 'upkeep', tax: 'income tax', primary: 'the budget for primary schools' }[c.k]} at ${
        c.max != null ? 'most ' + c.max : 'least ' + c.min
      }%`;
function borrow() {
  const credit = S.credit >= 70 ? 'very good' : S.credit >= 50 ? 'good' : S.credit >= 30 ? 'weak' : 'bad';
  return `${btn(
    'loan',
    '',
    'Back to the budget',
    'class="back"',
  )}<div><h2>Borrow money</h2><p class="soft">Your name with lenders is ${credit}. Paying on time makes loans cheaper. You pay only interest for the first six months.</p></div>${Object.entries(
    R.LENDERS,
  )
    .map(
      ([k, L]) =>
        `<div class="job"><h3>${L.name}</h3><p>${L.note}</p>${
          k === 'fund'
            ? L.sizes
                .map(([a]) => {
                  const [first, ...rest] = R.fundParts(S, a);
                  return `<p><b>${num(a)}:</b> ${num(first.a)} in about two months${rest
                    .map(p => `, ${num(p.a)} ${p.c.k === 'build' ? 'after ' + cond(p.c) : `once you hold ${cond(p.c)}`}`)
                    .join('')}.</p>`;
                })
                .join('') + '<p class="soft">You must keep to the policies as long as the loan runs. What the fund asks for follows what your town lacks, and changes every half year.</p>'
            : ''
        }<div class="acts">${L.sizes
          .map(([a, r]) => {
            const no = R.mayBorrow(S, k, a),
              q = Math.max(1, R.rateOf(S, r));
            return btn(
              'borrow',
              k + ':' + a,
              `<b>${num(a)}</b><em>${q}% a year</em><small>${
                no ||
                `${
                  L.wait ? 'Arrives in ' + Math.round(L.wait / 4) + ' months' : 'Arrives today'
                }. Up to ${num(a / L.weeks + (a * q) / 4800)} a week after six months, for ${L.weeks / 48} years.`
              }</small>`,
              no ? 'disabled' : '',
            );
          })
          .join('')}</div></div>`,
    )
    .join('')}`;
}
const paces = () =>
  Object.entries(R.PACE)
    .map(([k, p]) => btn('pace', k, `<b>${p.name}</b><small>${p.note}</small>`, on(S.pace === k)))
    .join('');
const halts = () => [['0', 'Only when I press Pause', 'Questions to you always stop it'], ['1', 'Also when something important happens', 'A few times a year, more often when things go badly']].map(([v, t, n]) => btn('halt', v, `<b>${t}</b><small>${n}</small>`, on(halting() === (v === '1')))).join('');
// ---------- Curves ----------
const plots = {}, // how to draw each curve on the screen again when somebody points at it
  CURVE = { warm: '#b8432f', cool: '#1173a0' };
let probe = { id: '', f: 0 };
/** Curves with one scale from zero. rows: [week, ...]. lines: [{ name, colour, at, text }]. ref: [value, words] of a dashed line. */
function plot(id, title, rows, lines, ref) {
  if (rows.length < 3) return `<h4>${title}</h4><p class="soft">${S.hist.length > 5 ? 'This game began before the town kept these records. The' : 'The'} curve appears after a few months.</p>`;
  const draw = () => {
    const a = rows[0][0],
      z = rows[rows.length - 1][0],
      most = Math.max(4, ref?.[0] || 0, ...rows.flatMap(r => lines.map(l => l.at(r)))),
      step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(x => x * 4 >= most) || most / 4,
      top = step * Math.max(1, Math.ceil(most / step)),
      X = w => 30 + ((w - a) / (z - a)) * 286,
      Y = v => 92 - (v / top) * 80,
      hit = probe.id === id ? rows.reduce((p, r) => (Math.abs(X(r[0]) - probe.f * 360) < Math.abs(X(p[0]) - probe.f * 360) ? r : p)) : null,
      end = hit || rows[rows.length - 1],
      date = w => `Year ${R.date(w).year}, ${R.date(w).season.toLowerCase()}`,
      last = lines.map(l => [l, Y(l.at(rows[rows.length - 1]))]);
    if (last.length > 1 && Math.abs(last[0][1] - last[1][1]) < 13) last.sort((p, q) => p[1] - q[1]).forEach((p, i) => (p[1] = Math.min(79, p[1]) + i * 13)); // the two numbers may not cover each other
    return `<h4>${title}</h4>${lines.length > 1 ? key(...lines.map(l => [l.colour, l.name])) : ''}<svg viewBox="0 0 360 112" role="img" aria-label="${title}. ${lines.map(l => `${l.name}: ${l.text(l.at(rows[0]))} at first, ${l.text(l.at(rows[rows.length - 1]))} now`).join('. ')}">${[0, top / 2, top]
      .map(v => `<path d="M30 ${Y(v)}H316" stroke="#d5dfdc"/><text x="24" y="${Y(v) + 4}" text-anchor="end">${+v.toFixed(1)}</text>`)
      .join('')}${ref ? `<path d="M30 ${Y(ref[0])}H316" stroke="#51656b" stroke-width="1.5" stroke-dasharray="6 4"/>` : ''}${lines
      .map(l => `<path d="${rows.map((r, i) => `${i ? 'L' : 'M'}${X(r[0]).toFixed(1)} ${Y(l.at(r)).toFixed(1)}`).join('')}" fill="none" stroke="${l.colour}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`)
      .join('')}${hit ? `<path d="M${X(hit[0]).toFixed(1)} 12V92" stroke="#51656b"/>` : ''}${lines.map(l => `<circle cx="${X(end[0]).toFixed(1)}" cy="${Y(l.at(end)).toFixed(1)}" r="4" fill="${l.colour}" stroke="#fff" stroke-width="2"/>`).join('')}${last
      .map(([l, y]) => `<text class="end" x="323" y="${(y + 4).toFixed(1)}">${l.text(l.at(rows[rows.length - 1]))}</text>`)
      .join('')}<text x="30" y="108">Year ${R.date(a).year}</text><text x="316" y="108" text-anchor="end">now</text></svg><p class="soft">${hit ? `<b>${date(hit[0])}:</b> ${lines.map(l => `${lines.length > 1 ? low1(l.name) + ' ' : ''}${l.text(l.at(hit))}`).join(', ')}.` : id.endsWith('-price') ? '' : 'Tap a curve to read a date.'}${ref ? ` Dashed: ${ref[1]}, ${lines[0].text(ref[0])}.` : ''}</p>`;
  };
  plots[id] = draw;
  return `<figure class="plot" data-plot="${id}">${draw()}</figure>`;
}
const point = e => {
  const f = e.target.closest?.('.plot'),
    svg = f?.querySelector('svg');
  if (!svg || !plots[f.dataset.plot]) return;
  const r = svg.getBoundingClientRect();
  probe = { id: f.dataset.plot, f: (e.clientX - r.left) / r.width };
  f.innerHTML = plots[f.dataset.plot]();
};
const ONE = v => num(v),
  EACH = v => (v < 20 ? v.toFixed(1) : num(v)),
  curve = (name, colour, at, text) => [{ name, colour, at, text }];
/** People and price of one factory over the years. The mill has been counted from the first week, the others since January 2027. */
function curves(k) {
  const own = k === 'mill',
    good = own ? 'cloth' : k === 'kiln' ? 'bricks' : R.makes(k),
    rows = own ? S.hist : S.hist.filter(r => r[8]?.[k]),
    P = !own && R.PRODUCTS[good],
    name = own ? (upstream() ? 'sawmill' : 'mill') : k === 'kiln' ? 'brickworks' : R.FIRMS[k].name.toLowerCase();
  const people = plot(k + '-jobs', `People at the ${name}`, rows, curve('People', CURVE.warm, r => (own ? r[3] : r[8][k][0]), ONE));
  if (rows.length < 3 || k === 'kiln' || (own && upstream())) return people; // the price of bricks hardly moves
  return people + plot(k + '-price', own ? 'Price of cloth in town' : `Price of ${R.GOODS[good] || good} abroad, each`, rows, curve('Price', CURVE.cool, r => (own ? r[4] : r[8][k][1]), EACH), P && !planned() ? [P.base * R.edge(S, good), 'the usual price today'] : null);
}
/** Who works where, who is without work for how long, and how that changed */
function employment() {
  const list = S.households.list.filter(h => h.group !== 'tomas'),
    n = {},
    add = (k, x = 1) => (n[k] = (n[k] || 0) + x),
    idle = list.filter(h => h.job === 'idle'),
    relief = Math.min(S.townJobs || 0, list.filter(h => h.job === 'other').length);
  let left = relief;
  for (const h of list.slice().sort((a, b) => (b.work === 'port') - (a.work === 'port')))
    if (h.job === 'idle') continue;
    else if (h.job === 'other' && left > 0) left--;
    else add(h.work || 'wait');
  const name = k => (k === 'wait' ? 'Waiting for a place' : k === 'relief' ? 'Public works jobs' : k === 'service' ? (planned() ? 'Canteens and laundries' : 'Small businesses') : cap1((k === 'mill' && upstream() && 'sawmill') || (k === 'state' && 'clinics and schools') || (k === 'owner' && (planned() ? 'officials and directors' : 'their own firms')) || (WORK[k] || R.FIRMS[k]?.name || k).replace(/^the /, ''))),
    rows = Object.entries(n).sort((a, b) => b[1] - a[1]);
  if (relief) rows.push(['relief', relief]);
  const bar = (rows, most, c) => `<div class="bars">${rows.map(([t, v]) => `<span>${t}</span><div><i style="width:${(100 * v) / Math.max(1, most)}%;--c:${c}"></i></div><b>${num(v)}</b>`).join('')}</div>`,
    span = (a, b) => idle.filter(h => (h.weeks || 0) > a && (h.weeks || 0) <= b).length,
    kept = S.hist.filter(r => r[5] != null),
    lines = [{ name: 'Without work', colour: CURVE.warm, at: r => r[5], text: ONE }];
  if (kept.some(r => r[7])) lines.push({ name: 'In public works jobs', colour: CURVE.cool, at: r => r[7], text: ONE });
  return `<h3>Who works where</h3><p class="soft">${plural(list.length - idle.length, 'household')} at work, ${num(idle.length)} without work, ${num(S.households.list.length - list.length)} retired.</p>${bar(rows.map(([k, v]) => [name(k), v]), rows[0]?.[1], CURVE.cool)}${
    planned()
      ? ''
      : `${idle.length ? `<h3>How long they have been without work</h3>${bar([['Up to 3 months', span(-1, 12)], ['3 to 6 months', span(12, 24)], ['Over half a year', span(24, 1e9)]], idle.length, CURVE.warm)}` : ''}<h3>Over the years</h3>${plot('work', 'Households without work', kept, lines)}<p class="soft">${S.policy.jobs ? `You pay for up to ${num(S.policy.jobs)} public works jobs. ${relief ? `${num(relief)} ${relief === 1 ? 'is' : 'are'} taken.` : idle.length ? 'People start there within weeks.' : 'None is taken, because nobody is without work.'}` : 'Public works jobs take people without work at once.'}</p>${open_() ? choices([{ go: 'page', v: 'budget#set-jobs', text: 'Public works jobs', small: `${num(S.policy.jobs || 0)} places now` }, { go: 'page', v: 'budget#set-dole', text: 'Jobless pay', small: `${num(S.policy.dole)}% of the last wage now` }]) : ''}`
  }`;
}
/** What the town's own building crew does for jobs, from the same count as in the rules */
function crewJobs() {
  const c = R.crewAdds(S),
    now = S.policy.dept;
  return c.n > 0
    ? `${now ? 'It gives' : 'It would give'} up to ${plural(c.n, 'more builder')} work at the moment, and fewer when others build, too.`
    : `${now ? 'It gives' : 'It would give'} nobody extra work at the moment, because ${{ poor: 'the building trade is out of money', busy: 'every builder has a place already', full: `the building trade has all ${R.BUILDERS} places that it can have` }[c.why] || 'there is too little to build'}.`;
}
// ---------- Single households and buildings ----------
const kin = () => (ui.tab === 'people' && ui.fam != null && S.households.list.find(h => h.id === ui.fam)) || null,
  LOT = { cottage: 'Cottage', flats: 'Block of flats', shop: 'Shop', farm: 'Farm', station: 'Power station', kiln: 'Brickworks', mill: 'Cloth mill', harbour: 'Harbour', clinic: 'Clinic', school: 'Primary school', vocational: 'Vocational school', hall: 'Festival hall', park: 'Park' },
  WORK = { kiln: 'the brickworks', farm: 'the farms', mill: 'the mill', port: 'the harbour', build: 'the building sites', shop: 'the shops', clinic: 'the clinic', school: 'the school', state: 'the town hall', owner: 'their own firms' },
  firmAt = id => S.firms.find(f => f.lot === id),
  UP = { mill: 'Sawmill', harbour: 'Carters’ yard' }, // what stands there in a town up the river
  lotName = l => (l.kind === 'park' && !l.on && S.camp[l.d] > 0 ? 'Emergency homes' : !l.on && !firmAt(l.id) ? 'Building site' : l.kind === 'works' ? R.FIRMS[firmAt(l.id)?.k]?.name || 'Empty works' : (S.local?.sea === false && UP[l.kind]) || LOT[l.kind] || cap1(l.kind)),
  spotName = l => (l.kind === 'harbour' ? 'the harbour' : `${low1(lotName(l))}, ${R.DISTRICTS[l.d]}`),
  ageing = kids => (kids.length ? `${plural(kids.length, 'child', 'children')} (${kids.slice().sort((a, b) => a - b).map(a => a || 'a baby').join(', ')})` : 'no children'),
  called = h => (h.speaks ? who(h.group).name : 'Family ' + family(h).name),
  look = h => (h.speaks ? face(h.group, h.trust) : portrait(family(h).face, h.trust)),
  hardest = list => {
    const by = R.lives(S);
    return list.slice().sort((a, b) => (by.get(b.id).pain || 0) - (by.get(a.id).pain || 0) || a.trust - b.trust);
  },
  bars = list =>
    `<div class="bars">${list
      .map(n => `<span>${R.NEEDS[n.k]}</span><div><i style="width:${n.v}%;--c:${tone(n.v)}"></i></div><b>${Math.round(n.v)}</b>`)
      .join('')}</div>`;
/** Where somebody works, in words */
const placeOf = h =>
  h.group === 'tomas'
    ? 'Retired'
    : h.job === 'idle'
      ? h.weeks > 0 ? `Out of work for ${plural(h.weeks, 'week')}` : 'Out of work since this week'
      : !h.work
        ? 'Waiting for a place'
        : h.work === 'service'
          ? planned() ? 'Canteens and laundries' : 'A small business'
          : h.job === 'other' && h.work === 'port'
            ? S.townJobs > 0 ? 'At the harbour, or in public works' : 'Helps at the harbour'
            : cap1(WORK[h.work] || 'the ' + (R.FIRMS[h.work]?.name || h.work).toLowerCase());
/** One line for each household. A tap opens it. */
function folk(list) {
  const by = R.lives(S);
  return `<div class="folk">${list
    .map(h => {
      const x = by.get(h.id);
      return btn(
        'fam',
        h.id,
        `${look(h)}<b>${called(h)}</b><small>${placeOf(h)}, ${h.kids.length ? plural(h.kids.length, 'child', 'children') : 'no children'}. ${x.k ? 'Needs: ' + R.NEEDS[x.k].toLowerCase() : 'Content'}</small><i class="t" style="--c:${tone(h.trust)}">${Math.round(h.trust)}</i>`,
      );
    })
    .join('')}</div>`;
}
/** Any household in town, by district and trade. The ones who have it hardest come first. */
function search() {
  const dOf = h => (h.home != null ? S.lots[h.home].d : h.camp || ''),
    list = S.households.list.filter(h => (!ui.area || (ui.area === 'none' ? h.home == null : dOf(h) === ui.area)) && (!ui.craft || (ui.craft === 'idle' ? h.job === 'idle' : h.group === ui.craft))),
    none = S.households.list.filter(h => h.home == null).length;
  return `<h3 id="families">Every family</h3><p class="soft">Tap a house in the town, or choose here. ${none ? `${plural(none, 'household has', 'households have')} no home of their own.` : 'Every household has a home.'}</p><div class="pick">${[
    ['', 'Everywhere'],
    ...Object.entries(R.DISTRICTS),
    ['none', 'Without a home'],
  ]
    .map(([k, n]) => btn('area', k, n, on(ui.area === k)))
    .join('')}</div><label class="soft">Trade <select data-pick="craft">${[['', 'All trades'], ...S.groups.map(g => [g.id, cap1((planned() && { yara: 'officials and directors', ines: 'shop staff', baraka: 'farm workers' }[g.id]) || R.person(g.id).trade)]), ...(planned() ? [] : [['idle', 'Everybody without work']])]
    .map(([k, n]) => `<option value="${k}"${ui.craft === k ? ' selected' : ''}>${n}</option>`)
    .join('')}</select></label>${
    list.length ? `<p class="soft">${plural(list.length, 'household')}${list.length > 8 ? '. The 8 who have it hardest' : ''}:</p>${folk(hardest(list).slice(0, 8))}` : '<p class="soft">Nobody fits both.</p>'
  }`;
}
/** What the player can do, for a group or a household */
const helps = (fix, what) =>
  `<h3>What would help</h3><div class="acts">${fix
    .map((x, i) =>
      btn(
        'fix',
        i,
        `<b>${x.text}</b>${x.gain > 0 ? `<em>+${x.gain}</em>` : ''}${
          x.no
            ? `<small>${x.no}</small>`
            : x.busy
              ? '<small>Under construction</small>'
              : x.slow && !(x.gain > 0)
                ? `<small>${x.slow === true ? 'Works slowly, over many months' : x.slow}</small>`
                : ''
        }`,
        x.no ? 'disabled' : '',
      ),
    )
    .join('')}</div><p class="soft">+ shows how much ${what}, out of 100.</p>`;
function household(h) {
  const life = R.lives(S).get(h.id),
    g = S.groups.find(g => g.id === h.group),
    list = R.worst(S, h),
    top = list[0],
    fix = S.foe.power ? [] : R.remedies(S, h),
    f = family(h),
    learned = [h.school & 4 && 'a degree', h.school & 2 && 'a trade', h.school & 1 && 'primary school'].filter(Boolean),
    shop = life.shop >= 0 ? S.lots[life.shop] : null,
    row = (name, text, lot) => `<span>${name}</span>${lot != null ? btn('lot', lot, text, 'class="tiny"') : `<b>${text}</b>`}`;
  return `${btn('lens', 'mood', 'Everybody', 'class="back"')}<div class="who">${look(h)}<div><h2>${called(h)}</h2><p class="soft">${
    h.group === 'tomas' ? 'Pensioners' : 'Learned trade: ' + low1(trade(h.group))
  }, ${ageing(h.kids)}.</p><p><b style="color:${tone(h.trust)}">Trust ${Math.round(h.trust)}</b>, ${feeling(h.trust)}</p></div><blockquote>“${esc(
    voice({ id: h.group, n: h.id }, top, h.speaks ? who(h.group) : f),
  )}”</blockquote></div>
  <div class="facts">${row('Home', h.home != null ? `${lotName(S.lots[h.home])}, ${R.DISTRICTS[S.lots[h.home].d]}` : h.camp ? `Emergency home, ${R.DISTRICTS[h.camp]}` : 'None', h.home)}${row('Work', placeOf(h), h.at)}${
    life.way != null ? row('Way to work', plural(Math.max(1, Math.round(life.way)), 'minute')) : ''
  }${shop ? row('Buys at', `Shop, ${R.DISTRICTS[shop.d]}`, shop.id) : ''}${row('Savings', num(h.savings) + ' crowns')}${h.nest ? row('For old age', num(h.nest) + ' crowns') : ''}${h.care ? row('Lives in', h.care === 2 ? 'A private home' : 'A home for the old') : ''}${h.with ? row('Lives with', called(S.households.list.find(x => x.id === h.with))) : h.guest ? row('Took in', called(S.households.list.find(x => x.id === h.guest))) : ''}${!planned() && h.home != null && !h.with && !h.care && h.group !== 'yara' ? row('Rent', `${rentAt(S.lots[h.home]).toFixed(1)} a week`) : ''}${h.owes ? row('Owes in rent', num(h.owes) + ' crowns') : ''}${row('Schooling', learned.length ? cap1(learned[0]) : 'None')}</div>
  ${
    top
      ? `<div class="why"><span>Needs most, and why</span><b>${R.NEEDS[top.k]}</b><p>${top.parts
          .slice(0, 2)
          .map(x => reason(x))
          .join(' ')}</p></div>`
      : ''
  }${
    S.foe.power
      ? `<p class="soft">${O.foe(S).name} governs now. You can win over the whole group.</p>`
      : fix.length
        ? helps(fix, 'the daily life of this household improves')
        : top
          ? '<p class="soft">You have done what can be done about this. Now it needs time.</p>'
          : ''
  }${btn('who', g.id, `${who(g.id).name} speaks for ${g.n} households like this`)}
  <h3>All needs</h3>${bars(R.needs(S, h).list.slice().sort((a, b) => a.v - b.v))}`;
}
/** What lies here, what the carts brought and took last week */
function goodsAt(l) {
  const x = S.stores.list.find(x => x.lot === l.id),
    name = g => cap1(R.GOODS[g] || g),
    rows = x ? Object.entries(x.goods).filter(([g, n]) => n > 0 && !x.shelves?.[g]) : [],
    trips = S.stores.loads.filter(t => t[1] === l.id || t[2] === l.id),
    trip = ([g, a, b, n]) => `<span>${name(g)} ${a === l.id ? 'to' : 'from'} ${spotName(S.lots[a === l.id ? b : a])}</span><b>${a === l.id ? '−' : '+'}${num(n)}</b>`;
  return `${rows.length ? `<h3>In store</h3><div class="flow">${rows.map(([g, n]) => `<span>${name(g)}</span><b>${num(n)}</b>`).join('')}</div>` : ''}${
    trips.length ? `<h3>Carts last week</h3><div class="flow">${trips.sort((a, b) => b[3] - a[3]).slice(0, 8).map(trip).join('')}</div>` : ''
  }`;
}
/** What one sees in the street of a shop, in words */
function streetAt(l) {
  const x = S.stores.list.find(x => x.lot === l.id),
    bad = neglect(x?.theft),
    shut = shutters(x?.shut);
  if (!x?.shelves || (!bad && !shut)) return '';
  return `<p class="hold">${shut ? `${shut === 1 ? 'One of its four shutters stays' : 'Two of its four shutters stay'} closed. ` : ''}${bad ? `Goods disappear here${bad > 1 ? ' every week' : ' now and then'}, and ${bad === 1 ? 'one street lamp is' : `${bad} street lamps are`} dark. Most people take nothing.` : 'It has become quieter in the street.'}</p>`;
}
function shelves(l) {
  const x = S.stores.list.find(x => x.lot === l.id);
  if (!x?.shelves) return '';
  return `<h3>On the shelves</h3>${Object.entries(x.shelves)
    .filter(([, q]) => q.want > 0)
    .map(([g, q]) => {
      const got = 1 - q.lack;
      return `<div class="bars"><span>${cap1(R.GOODS[g])}</span><div><i style="width:${got * 100}%;--c:${tone(got * 100)}"></i></div><b>${pct(got)}</b></div><p class="soft">Customers want ${num(q.want)} a week. ${num(x.goods[g] || 0)} are left for the next one, before the carts come. ${
        q.lack < 0.03 ? 'Nobody goes without.' : `Lately ${pct(q.lack)}% was missing.${q.late > 0.03 ? ` ${q.late > q.lack * 0.9 ? 'It lies' : 'Part of it lies'} elsewhere in town and waits for a cart.` : ' The whole town has too little.'}`
      }</p>`;
    })
    .join('')}`;
}
function building(l) {
  const by = R.lives(S),
    H = S.households.list,
    live = hardest(H.filter(h => h.home === l.id)),
    camp = l.kind === 'park' && S.camp?.[l.d] > 0 ? hardest(H.filter(h => h.camp === l.d)) : [],
    work = H.filter(h => h.at === l.id),
    buys = l.kind === 'shop' && l.on ? H.filter(h => by.get(h.id).shop === l.id).length : 0,
    job = S.projects.find(p => R.siteOf(S, p) === l.id),
    ways = work.map(h => by.get(h.id).way).filter(w => w != null),
    far = ways.length ? ways.reduce((a, w) => a + w, 0) / ways.length : 0,
    road = R.carts(S),
    lead = Object.keys(view.spot || {}).filter(id => view.spot[id]?.id === l.id);
  return `<div><h2>${lotName(l)}</h2><p class="soft">${R.DISTRICTS[l.d]}${
    l.on > 1 ? `, built in year ${R.date(l.on).year}` : ''
  }.${buys ? ` ${plural(buys, 'household buys', 'households buy')} here.` : ''}${work.length ? ` ${plural(work.length, 'household works', 'households work')} here, and the way takes ${plural(Math.max(1, Math.round(far)), 'minute')} on average.` : ''}</p></div>${
    job ? `<div class="job"><h3>${R.PLANS[job.plan].name}</h3><p class="soft">${job.wait ? `Waiting for ${job.wait}.` : `${Math.round(job.done * 25)}% finished.`}</p></div>` : ''
  }${!planned() && S.households && l.on && ['cottage', 'flats'].includes(l.kind) ? `<p>The rent here is <b>${rentAt(l).toFixed(1)}</b> a week. ${Math.abs((l.worth ?? 1) - 1) < 0.05 ? 'The place makes no difference' : l.worth > 1 ? `Being near the centre adds ${pct(l.worth - 1)}%` : `Being far from the centre takes off ${pct(1 - l.worth)}%`}.</p>` : ''}${rooms(S, town, l.d) === l.id ? `<p>The youth and family centre rents its rooms here. ${S.centre[l.d] >= 24 ? 'Everybody in the district knows it.' : `It opened ${plural(Math.max(1, S.centre[l.d]), 'week')} ago. After half a year everybody knows it.`}</p>` : ''}${streetAt(l)}${deeds(l)}${shelves(l)}${goodsAt(l)}${
    ['harbour', 'shop'].includes(l.kind) && l.on
      ? `<p class="${road.strain > 1.1 ? 'hold' : 'soft'}">${plural(Math.round(road.n), 'cart')} serve the whole town. ${road.strain > 1.1 ? `They have ${pct(road.strain)}% of the work they can do, so some goods wait.` : `They are busy ${pct(road.strain)}% of their time.`}${planned() ? ' People at the harbour drive them.' : ''}</p>`
      : ''
  }${live.length ? `<h3>${live.length === 1 ? 'One family lives' : live.length + ' families live'} here</h3>${folk(live)}` : ['cottage', 'flats'].includes(l.kind) && l.on ? '<p class="soft">Nobody lives here yet.</p>' : ''}${
    camp.length ? `<h3>Emergency homes, ${plural(camp.length, 'family', 'families')}</h3>${folk(camp.slice(0, 10))}` : ''
  }${work.length ? `<h3>Who works here</h3>${work.length > 6 ? '<p class="soft">The six who have it hardest:</p>' : ''}${folk(hardest(work).slice(0, 6))}` : ''}${lead.map(id => btn('who', id, `Talk to ${who(id).name}`)).join('')}`;
}
// ---------- What needs you today, the lenses and the town hall ----------
/** Answers side by side. All look alike, because the game does not know better than the player. */
const choices = list =>
  `<div class="choices">${list.map(o => btn(o.go, o.v, `${o.text}${o.small ? `<small>${o.small}</small>` : ''}`, o.off ? 'disabled' : '')).join('')}</div>`;
let first = null; // the matter on top. It stays there while the player reads, unless something much worse comes up.
function today() {
  const all = matters(S),
    list = all.filter(m => m.id === ui.matter || !(ui.later[m.id] > S.week)),
    old = list.find(m => m.id === (ui.matter || first)),
    top = old && (ui.matter || old.rank + 15 > list[0].rank) ? old : list[0];
  if (ui.matter && !old) ui.matter = null;
  first = top?.id;
  if (!top)
    return `<h2>A quiet week</h2><p class="soft">Nothing presses today${all.length ? `, and ${plural(all.length, 'matter')} can wait` : ''}. Good time to think ahead: tap a building, or look at the town through one of the buttons below.</p>${choices([
      { go: 'page', v: 'build', text: 'Public works', small: 'Build for the years to come' },
      { go: 'page', v: 'trade', text: 'Trading partners', small: 'Who sells, who buys' },
    ])}${mayors()}${neighbour()}`;
  return `<div class="say">${btn('who', top.who, face(top.who, S.groups.find(g => g.id === top.who).trust), `aria-label="${who(top.who).name}"`)}<div><h2>${top.title}</h2><p>${top.text}</p></div></div>${choices(top.opts)}<div class="wait">${list
    .filter(m => m !== top)
    .slice(0, 5)
    .map(m => btn('matter', m.id, `<i class="${m.rank >= 60 ? 'hot' : ''}"></i><span>${m.title}</span><small>${m.when}</small>`))
    .join('')}</div>${S.foe.power ? '' : btn('later', top.id, 'Not now, remind me in half a year', 'class="plain"')}${mayors()}${neighbour()}`;
}
const key = (...rows) => `<div class="key">${rows.map(([c, t]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}</div>`,
  open_ = () => !S.foe.power;
const LENS = {
  homes: () => `<h2>Homes</h2>${key([shade(0), 'home is the first worry'], [shade(100), 'other worries'], [FREE, 'empty'])}${
    open_()
      ? choices(Object.entries(R.DISTRICTS).map(([d, n]) => works('flats', d, `Flats, ${n}`)))
      : ''
  }${landHere()}${growing()}`,
  goods() {
    const list = goodsHere(S);
    if (!list.includes(ui.ware)) ui.ware = list[0];
    const g = ui.ware,
      sellers = R.sellers(S, g),
      lies = S.stores.list.reduce((t, x) => t + (x.goods[g] || 0), 0),
      moved = S.stores.loads.reduce((t, x) => t + (x[0] === g ? x[3] : 0), 0),
      shops = S.stores.list.filter(x => x.shelves?.[g]?.want > 0),
      want = shops.reduce((t, x) => t + x.shelves[g].want, 0),
      miss = shops.reduce((t, x) => t + x.shelves[g].want * x.shelves[g].lack, 0);
    return `<h2>Goods</h2><div class="pick slim">${list.map(k => btn('ware', k, cap1(R.GOODS[k] || k), on(k === g))).join('')}</div>${key([FREE, 'in store'], [shade(100), 'nobody goes without'], [shade(0), 'missing in the shop'])}<p>${lies || moved ? `${num(lies)} lie in town, and carts moved ${num(moved)} last week.` : 'There are none in town.'}${
      want ? ` Customers want ${num(want)} a week, and ${miss / want < 0.03 ? 'nobody goes without' : `${pct(miss / want)}% is missing`}.` : ''
    }</p>${
      open_() && sellers.length
        ? `<h3>Who sells it</h3>${choices(sellers.map(p => { const d = S.deals.find(d => d.who === p); return { go: 'partner', v: p, text: R.PARTNERS[p].name, small: d ? `Sends ${num(d.size)} ${R.GOODS[d.good]} a month` : `${num1(R.quote(S, p, g))} each, trust ${Math.round(S.trust[p])}` }; }))}`
        : ''
    }${open_() && (R.OPEN[g] || R.PRODUCTS[g]) && !(g === 'tea' && !planned()) ? row1(g, g === 'cloth' || S.firms.some(f => R.makes(f.k) === g)) : ''}${planned() && ['food', 'cloth'].includes(g) ? shelf(g) : ''}`;
  },
  power: () => `<h2>Power</h2>${key([shade(0), 'gets nothing'], [shade(100), 'gets all it asks for'])}<p>${powerLine()}</p>${S.power ? coalLine() : ''}${
    open_() ? choices([works(Grid.growth(S)), works('looms')]) : ''
  }`,
  work() {
    const n = R.jobless(S),
      long = S.households.list.filter(longOut).length,
      still = Object.entries((planned() && S.still) || {}).filter(x => x[1][0] >= 0.1).sort((a, b) => b[1][0] - a[1][0]).slice(0, 3);
    return `<h2>Work</h2>${key([shade(0), planned() ? 'nothing to do, or empty places' : 'out for a year, or empty places'], [shade(100), 'at work'])}<p>${
      n ? `${plural(n, 'household has', 'households have')} no work${long ? `, ${num(long)} of them for over half a year` : ''}.` : planned() ? 'Everybody has a job.' : 'Everybody who wants to work has work.'
    }${still.map(([k, x]) => ` ${cap1(WORK[k] || (R.FIRMS[k]?.name || k).toLowerCase())}: nothing to do for ${pct(x[0])}% of the time.`).join('')} ${num(E.trained(S))} have a trade, and the machines need ${num(E.wanted(S))}.</p>${
      open_()
        ? choices([
            { go: 'plan', v: 'industry', text: planned() ? 'Found a state factory' : 'Invite a new industry', small: planned() ? 'You pay, you staff it' : 'It decides by itself' },
            works('vocational'),
            ...(planned() ? [{ go: 'page', v: 'budget#targets', text: 'Move people', small: 'Firms, people and targets' }] : []),
          ])
        : ''
    }${employment()}${S.households.list.some(h => h.job === 'idle') ? `<h3>Without work, hardest first</h3>${folk(hardest(S.households.list.filter(h => h.job === 'idle')).slice(0, 5))}` : ''}`;
  },
  mood: () => PANEL.people(),
};
/** Households that live on the new land of a district */
const suburb = d => S.households.list.filter(h => h.home != null && S.lots[h.home].land && S.lots[h.home].d === d).length;
/** New land: where some can be opened, and what happens on the land that is open */
function landHere() {
  const all = Object.entries(R.DISTRICTS).map(([d, n]) => [d, n, R.land(S, d)]),
    left = open_() ? all.filter(x => x[2].left) : [],
    plots = d => S.lots.filter(l => l.land && l.d === d && l.kind === 'cottage'),
    text = (d, x) => `${num(plots(d).filter(l => l.on).length)} of ${num(plots(d).length)} houses stand. ${x.why || 'The next one is being built or starts soon.'}`;
  return `${left.length ? `<h3>New land at the edge</h3><p class="soft">You pay for the streets, and the town builds there by itself.</p>${choices(left.map(([d, n]) => works('land', d, `New land, ${n}`)))}` : ''}${all.filter(x => x[2].open).map(([d, n, x]) => `<h3>New land in ${n}</h3><p>${text(d, x)}${S.lines?.[d] ? ' The tram runs there.' : ''}</p>${open_() && !S.lines?.[d] ? choices([works('tramline', d, 'Tram line to this land')]) : ''}`).join('')}${all.some(x => /timber/.test(x[2].why)) ? choices([{ go: 'fixlack', v: 'timber', text: 'Find timber', small: 'A supplier, or the open market' }]) : ''}`;
}
/** A project as an answer, with the reason when it is impossible */
function works(plan, d, text) {
  const no = R.block(S, plan, d);
  return { go: 'site', v: plan + (d ? ':' + d : ''), text: text || R.PLANS[plan].name, small: no || `about ${num(R.PLANS[plan].cost)}`, off: !!no };
}
/** What changed in both towns since the road opened: up to today, and after a year for good */
function roadYear(c) {
  const { before, after, road } = c.link;
  if (!before) return '';
  const now = after || c.glance,
    weeks = S.week - road,
    row = (text, k, good, show = num) => {
      const cell = i => {
        const a = show(before[i][k] ?? 0),
          b = show(now[i][k] ?? 0),
          g = Array.isArray(good) ? good[i] : good,
          up = a === b ? 0 : (now[i][k] ?? 0) > (before[i][k] ?? 0) ? 1 : -1;
        return `<span class="change">${a} <s>→</s> <b class="${up * g > 0 ? 'good' : up * g < 0 ? 'bad' : ''}">${b}</b></span>`;
      };
      return `<span>${text}</span>${cell(0)}${cell(1)}`;
    },
    went = [0, 1].map(i => now[i].left - before[i].left),
    names = c.towns.map(R.townName),
    moved = i => (went[i] ? `${plural(went[i], 'family', 'families')} moved to ${names[1 - i]}.` : `Nobody moved to ${names[1 - i]}.`);
  return `<h3 id="roadyear">${after ? 'One year of the road' : `The road so far: ${plural(weeks, 'week')}`}</h3><div class="twin"><span></span><i>${names[0]}</i><i>${names[1]}</i>${[
    ...(planned()
      ? [row('Food missing', 'queueFood', -1, v => num(v) + '%'), row('Cloth missing', 'queueCloth', -1, v => num(v) + '%')]
      : [row('Timber', 'timber', [-1, 1]), row('Bread', 'food', -1, num1), row('Cloth', 'cloth', -1, num1), row('Rent', 'rent', -1, num1)]),
    row('Without work', 'out', -1),
    row('Without a home', 'homeless', -1),
    row('Families', 'families', 0),
  ].join('')}</div><p>${moved(1)} ${moved(0)}</p><p class="soft">On the left the week the road opened, on the right ${after ? 'a year later' : 'today'}. Green is better for the people there, red is worse.${planned() ? '' : ` ${names[1]} sells timber, so a higher price helps there.`} Your other decisions count in these numbers, too.</p>`;
}
/** Both towns side by side, and everything that joins them */
function country() {
  const c = R.country();
  if (!c) return hall();
  const names = c.towns.map(R.townName),
    row = (text, f, good = 0, show = num) => {
      const [a, b] = c.glance.map(f);
      return `<span>${text}</span><b class="${good && a !== b ? ((a - b) * good > 0 ? 'good' : 'bad') : ''}">${show(a)}</b><b class="${good && a !== b ? ((b - a) * good > 0 ? 'good' : 'bad') : ''}">${show(b)}</b>`;
    },
    way = c.link.road
      ? '<p>The road between the towns is open. Goods and families move in both directions.</p>'
      : c.link.building
        ? `<p>The crews are building the road. About ${plural(c.link.building, 'week')} of work are left, as long as the treasury can pay 1,500 a week.</p>`
        : `<p>Only the river and an old track join the towns. Timber floats down, and boats bring a little cloth and grain up.</p>${
            open_() ? choices([{ go: 'road', v: '', text: 'Build the road', small: '1,500 a week for 32 weeks, 48,000 in all' }]) : ''
          }`,
    most = c.link.road ? [180, 540] : [15, 200],
    send = (i, g, text) => {
      const k = g === 'cloth' ? 'sendCloth' : 'send',
        v = c.towns[i].local[k] || 0,
        id = `send-${i}-${g}`;
      return `<label class="set"><span>${text}</span><b id="out-${id}">${num(v)}</b><input type="range" data-send="${i}:${g}" data-k="${id}" data-u="" min="0" max="${most[g === 'cloth' ? 1 : 0]}" step="5" value="${v}"></label>`;
    };
  return `<h2>The country</h2><p>Both towns share one treasury, one set of laws and one vote. Each town gets its own buildings.</p><div class="twin"><span></span><i>${names[0]}</i><i>${names[1]}</i>${[
    row('For you, in %', x => x.here, 1),
    row('Families', x => x.families),
    row('Without work', x => x.out, -1),
    row('Without a home', x => x.homeless, -1),
    ...(planned() ? [] : [row('Bread', x => x.food, -1, num1), row('Cloth', x => x.cloth, -1, num1)]),
    row('Timber', x => x.timber),
  ].join('')}</div><h3>The way between them</h3>${way}${roadYear(c)}${
    planned() && open_()
      ? `<h3>What each town sends every week</h3>${send(0, 'cloth', `Cloth from ${names[0]}`)}${send(0, 'food', `Grain from ${names[0]}`)}${send(1, 'food', `Grain from ${names[1]}`)}<p class="soft">What leaves is missing at home. It arrives after a week.</p>`
      : planned() ? '' : '<p class="soft">Merchants decide what they send. They look at the prices in both towns and at the cost of the way. When bread is short up the river, they bring foreign grain there. A grain deal counts in both towns, and fully once the road is open.</p>'
  }`;
}
let trips = []; // what has travelled so far, week by week
/** Loads a week between the towns, both ways together, over the last weeks that this page has seen */
function flowing(c) {
  const all = g => (c.link[g] || [0, 0]).reduce((a, b) => a + b, 0), now = { w: S.week, grain: all('grain'), cloth: all('cloth'), timber: all('timber') };
  if (trips.length && (trips.at(-1).w > now.w || trips.at(-1).cloth > now.cloth)) trips = []; // another game
  if (trips.at(-1)?.w !== now.w) trips.push(now);
  while (trips.length > 9) trips.shift();
  const old = trips[0], n = now.w - old.w;
  return n > 0 ? Object.fromEntries(['grain', 'cloth', 'timber'].map(g => [g, (now[g] - old[g]) / n])) : null;
}
let drawnLand = '';
/** The country from far above lies over the town while the page about it is open */
function drawLand(c) {
  const flow = c && flowing(c), box = $('land'), on = c && ui.tab === 'country';
  box.hidden = !on;
  if (!on) return;
  const w = $('stage').clientWidth, h = $('stage').clientHeight, phone = matchMedia('(max-width:860px)').matches, names = c.towns.map(R.townName),
    road = c.link.road ? 'road' : c.link.building ? 'work' : 'track',
    m = countryMap({ w, h, top: phone ? 150 : 110, bottom: h - (phone ? $('side').offsetHeight : 0) - 14, towns: c.glance, road, left: c.link.building || 0, flow }),
    sign = ([x, y], up, inner, i) => `<${i == null ? 'div' : `button data-go="enter" data-v="${i}"`} class="sign" style="left:${Math.round(x)}px;top:${Math.round(y)}px;translate:-50% ${up}">${inner}</${i == null ? 'div' : 'button'}>`,
    loads = flow && ['timber', 'grain', 'cloth'].filter(g => flow[g] >= 0.5).map(g => `${num(flow[g])} ${g}`).join(', '),
    html = m.svg + sign(m.at[1], '-100%', `<b>${names[1]}</b><small>${c.glance[1].here}% for you, ${num(c.glance[1].families)} families</small>`, 1) + sign(m.at[0], '0', `<b>${names[0]}</b><small>${c.glance[0].here}% for you, ${num(c.glance[0].families)} families</small>`, 0) +
      sign(m.way, '-50%', `<b>${{ road: 'Road', work: 'Road in work', track: 'Old track and river' }[road]}</b><small>${road === 'work' ? `${plural(c.link.building, 'week')} of work left` : loads ? loads + ' a week' : flow ? 'Little travels here' : road === 'road' ? 'Open in both directions' : 'Timber floats down'}</small>`);
  if (html === drawnLand) return;
  box.innerHTML = drawnLand = html;
  for (const e of box.querySelectorAll('.sign')) { // no sign leaves the picture
    const half = e.offsetWidth / 2 + 8;
    e.style.left = Math.max(half, Math.min(w - half, parseFloat(e.style.left))) + 'px';
  }
}
/** A decision about the mayor of the town on the screen */
function office_(a, said) {
  const no = R.act(S, { t: 'mayor', ...a }),
    text = no || said();
  if (text) toast(text, no ? 'bad' : 'good');
  draw(true);
}
/** The other town in one line on Today */
function neighbour() {
  const c = R.country();
  if (!c) return '';
  const i = 1 - c.towns.indexOf(S),
    x = c.glance[i],
    worst = x.homeless > 12 ? `${plural(x.homeless, 'family has', 'families have')} no home` : x.out > 15 ? `${plural(x.out, 'household has', 'households have')} no work` : x.here < 50 ? 'Many are against you' : 'Nothing presses there';
  return `<div class="wait">${btn('town', i, `<i class="${x.here < 40 ? 'hot' : ''}"></i><span>${R.townName(c.towns[i])}: ${worst}</span><small>look</small>`)}${
    c.link.after && S.week - c.link.road < 64 ? btn('page', 'country#roadyear', '<i></i><span>One year of the road: what it changed in both towns</span><small>look</small>') : ''
  }</div>`;
}
const stars = n => `<span class="stars" role="img" aria-label="${plural(n, 'star')} of 5">${'★'.repeat(n)}<s>${'★'.repeat(5 - n)}</s></span>`;
/** The office of the mayor in the town on the screen, or null where there is none */
const office = (c = R.country()) => c?.mayors?.town[c.towns.indexOf(S)] || null;
/** Who governs this town for the player, with how much money, and what comes next */
function mayor() {
  const o = office();
  if (!o) return hall();
  const m = o.mayor,
    here = R.townName(S),
    wins = R.country().mayors.wins,
    pool = o.pool
      .map(p => `<div class="job"><div class="row"><h3>${p.name}</h3>${stars(p.stars)}</div><p class="soft">${num(p.pay)} crowns a week. ${['Acts twice a year, wastes a third of what buildings cost, and often picks the second best.', 'Acts three times a year. A quarter of the building money is wasted.', 'Acts every two months and weighs what helps the whole town. A sixth of the building money is wasted.', 'Acts every six weeks and makes few mistakes. Little is wasted.', 'Acts every month on several needs at once. Nothing is wasted.'][p.stars - 1]}</p>${open_() ? btn('hire', p.id, m ? `Replace ${m.who.name.split(' ')[0]}` : 'Hire') : ''}</div>`)
      .join(''),
    who_ = `<h3 id="applicants">Who wants the office</h3><p class="soft">Towns with better schools draw better people. ${wins ? `You were re-elected ${wins === 1 ? 'once' : wins + ' times'}, so mayors cost less.` : 'Nobody with five stars applies before you are re-elected. Then mayors also cost less, and yours earns a star.'}</p>${pool}`;
  if (!m) return `<h2>You govern ${here} yourself</h2><p>A mayor can run this town for you, with a weekly budget. Taxes, laws, deals, loans and the road stay with you, and so does a run on the bank. You can stop any building.</p>${who_}`;
  const weeks = w => (w <= S.week ? 'now' : `in ${plural(w - S.week, 'week')}`),
    plea = m.plea;
  return `<h2>${m.who.name}, mayor of ${here}</h2><p>${stars(m.who.stars)} ${num(m.who.pay)} crowns a week. ${S.foe.power ? `${O.foe(S).name} governs now, so your mayors do not work.` : ''}</p>${
    plea ? `<h3>Only you can do this</h3><p>${who(plea.group).name}’s people need: ${R.NEEDS[plea.need].toLowerCase()}. What would help most:</p>${choices([{ go: 'plea', v: '', text: plea.text, small: 'You decide this for the country' }])}` : ''
  }<h3>What comes next</h3>${
    m.plans.length
      ? m.plans.map(p => `<div class="job"><div class="row"><h3>${p.text}</h3><span class="soft">${weeks(p.due)}</span></div><p class="soft">${num(p.cost)} crowns, for ${who(p.group).name}’s people. They need: ${R.NEEDS[p.need].toLowerCase()}.</p>${open_() ? btn('veto', p.id, 'Stop this') : ''}</div>`).join('')
      : '<p class="soft">No new building is planned. You hear three weeks before one begins.</p>'
  }<h3>Money</h3><label class="set"><span>A week, at most</span><b id="out-mayor">${num(m.budget)}</b><input type="range" data-mayor="1" data-k="mayor" data-u="" min="0" max="1500" step="50" value="${m.budget}" ${open_() ? '' : 'disabled'}></label><p class="soft">${num(m.fund)} are saved up for larger works. The money stays in the treasury until it is spent.${m.runs > 0 ? ` ${num(m.runs)} a week go to services the mayor has added.` : ''}</p><h3>What should come first?</h3><div class="pick">${[['', 'The mayor decides'], ...Object.entries(R.NEEDS).filter(([k]) => k !== 'more')].map(([k, t]) => btn('wish', k, t, on(m.wish === k))).join('')}</div><h3>Lately</h3>${
    m.done.length ? `<div class="news">${m.done.slice(0, 6).map(d => `<p>${d.text}${d.cost ? `, ${num(d.cost)}` : ''} <span class="soft">${S.week - d.w < 2 ? 'now' : `${plural(S.week - d.w, 'week')} ago`}</span></p>`).join('')}</div>` : '<p class="soft">Nothing yet.</p>'
  }<p class="soft">What you decide in this town yourself, the mayor leaves alone for half a year. If people run to the bank, the mayor asks you what to do.</p>${open_() ? btn('unhire', '', ui.stop === 'mayor' ? 'Really govern alone?' : 'Dismiss the mayor and govern alone') : ''}${who_}`;
}
/** What the mayors of both towns have to say on Today: a warning, a plea or a building */
function mayors() {
  const c = R.country();
  if (!c?.mayors) return '';
  return c.towns
    .map((x, i) => {
      const o = c.mayors.town[i], m = o.mayor, a = o.alert, t = R.townName(x),
        said = v => (x.local?.sea === false ? inlandWords(v) : v);
      if (!m || x.foe.power || x.over) return '';
      const line = (hot, text, small) => btn('mayorof', i, `<i class="${hot ? 'hot' : ''}"></i><span>${text}</span><small>${small}</small>`);
      if (a && S.week - a.w < 12 && !(ui.later['mayor' + i] >= a.w))
        return `<div class="job warn"><h3>${a.kind === 'fall' ? `${t} turns away from you` : `Only ${a.here}% of ${t} are behind you`}</h3><p>${a.kind === 'fall' ? `Support fell from ${a.was}% to ${a.here}% in half a year. ` : ''}What people there lack most: ${R.NEEDS[a.need].toLowerCase()}.${m.plea ? ` The mayor cannot solve everything with money and asks you: <b>${said(m.plea.text)}</b>.` : ''}</p><div class="pick">${m.plea ? btn('pleaof', i, 'Do what the mayor asks') : ''}${btn('mayorof', i, 'More money')}${btn('takeover', i, 'Take over myself')}${btn('carryon', i, 'Carry on')}</div></div>`;
      if (m.plans.length) return `<div class="wait">${line(0, `${m.who.name} in ${t} plans: ${said(m.plans[0].text)}`, 'see')}</div>`;
      return m.plea && x === S ? `<div class="wait">${line(0, `${m.who.name} asks you: ${said(m.plea.text)}`, 'see')}</div>` : '';
    })
    .join('');
}
function hall() {
  const W = S.stat.weeks || [],
    net = W.length ? W.reduce((t, w) => t + Object.values(w).reduce((a, b) => a + b, 0), 0) / W.length : 0,
    row = (v, text, small) => btn('page', v, `<b>${text}</b><small>${small}</small>`);
  return `<h2>Town hall</h2><p>${
    W.length ? `Lately the town ${net >= 0 ? 'earned' : 'lost'} about <b>${num(Math.abs(net))}</b> a week.` : ''
  } ${R.debt(S) > 0 ? `It owes ${num(R.debt(S))}.` : 'It has no debts.'}</p><div class="menu">${[
    planned() ? row('budget', 'The plan', 'Prices, wages, firms and targets') : row('budget', 'Budget', 'Taxes, tariffs and spending'),
    planned() ? row('budget#reforms', 'Reforms', 'What the party accepts') : row('budget#rules', 'Laws and courts', 'Big firms and small ones'),
    planned() ? row('budget#print', 'Money', 'Print it, or borrow abroad') : row('budget#bank', 'The bank', 'Loans, land and reserves'),
    row('budget#schools', 'Schools', 'Places, trades, university'),
    row('build', planned() ? 'Building orders' : 'Public works', S.projects.length ? plural(S.projects.length, 'site') + ' open' : 'No site is open'),
    row('trade', 'Trading partners', plural(S.deals.length, 'deal') + ' running'),
    row('trade#market', 'The market', 'Buy and sell at once'),
    row('rival', O.foe(S).name, S.foe.power ? 'Governs now' : 'Your opponent'),
    row('news', 'What happened', 'And settings'),
    ...(office() ? [row('mayor', 'The mayor', office().mayor ? `${office().mayor.who.name}, ${plural(office().mayor.who.stars, 'star')}` : 'You govern this town yourself')] : []),
    ...(R.country() ? [row('country', 'The country', R.country().link.road ? 'Both towns and the road' : 'Both towns, and a road to build')] : []),
    btn('loan', '1', '<b>Borrow money</b><small>Offers and conditions</small>'),
    REPORT,
  ].join('')}</div>`;
}
/** Settings that belong to a building. The numbers on the scale are the ones in the budget. */
const DIAL = {
  coal: ['Coal to keep in store', 0, 12, ' weeks', 'The town orders by itself when less is there. Below four weeks the station saves, and a large store helps when no ship comes. At 0 you order by hand.'],
  tariff: ['Tariff on foreign cloth', 0, 100, '%', 'High: the mill is safe and cloth is dear. Low: the opposite.', 10],
  tarFood: ['Tariff on foreign grain', 0, 60, '%', 'High: the farm earns more and bread is dearer.', 10],
  tarGoods: ['Tariff on foreign factory goods', 0, 60, '%', 'Protects your factories, and makes their goods dearer in the shops.', 10],
  bread: ['Bread support', 0, 50, '%', 'The town pays this share of everyone’s food.', 10],
  duty: ['Export duty', 0, 30, '%', 'Your share of what factories sell abroad. Above 10% they think about leaving.', 10],
  primary: ['Primary schools', 0, 150, '%', 'More teachers and books. A child you teach now starts work in four to twelve years.', 10],
  trades: ['Vocational school', 0, 150, '%', 'Trains teenagers for three years, and a few adults in the evening.', 10],
  foodPrice: ['Price of food', 3, 16, '', 'Cheap food pleases everyone, until it runs out.'],
  clothPrice: ['Price of cloth', 3, 20, '', 'A higher price shortens the queue and brings money in.'],
  spirits: ['Price of spirits', 2, 20, '', 'The state sells them. Cheap: money now, and trouble later at work and in the clinic. Dear: less is drunk, and more is made at home.'],
  rentPrice: ['Rent', 1, 10, '', 'The same for everyone. Low rent does not build a single flat.'],
};
/** Everything that can be decided at one building, and what holds it back */
function deeds(l) {
  const k = l.kind,
    f = firmAt(l.id),
    job = S.projects.find(p => R.siteOf(S, p) === l.id),
    grid = Grid.workShare(S) * 100,
    line = (name, v) => `<span>${name}</span><div><i style="width:${Math.max(0, Math.min(100, v))}%;--c:${tone(v)}"></i></div><b>${Math.round(v)}%</b>`,
    dial = x => slider(x, ...DIAL[x]),
    page = (v, text, small) => ({ go: 'page', v, text, small }),
    skill = Math.min(100, (100 * E.trained(S)) / Math.max(1, E.wanted(S)));
  let state = '',
    more = '', // the reasons behind it, below the actions
    acts = [],
    dials = [];
  if (job && open_()) {
    const lack = Object.entries(R.shortfall(S, job)).filter(x => x[1] > 0);
    if (job.wait && lack.length) state += `<div class="acts">${buyMissing(job.id, R.shortfall(S, job))}</div>`;
    if (job.wait === 'money') acts.push({ go: 'loan', v: '1', text: 'Borrow money', small: 'With conditions' });
    acts.push({ go: 'stop', v: job.id, text: ui.stop === job.id ? 'Really stop?' : 'Stop the work', small: '' });
  }
  if (!l.on && !f) return state + choices(acts);
  if (['cottage', 'flats'].includes(k)) {
    acts.push(...['flats', 'park', 'clinic', 'school'].map(p => works(p, l.d, `${R.PLANS[p].name} here`)));
    if (l.land && !S.lines?.[l.d]) acts.push(works('tramline', l.d, 'Tram line to this land'));
    if (planned()) dials = ['rentPrice'], (more = allot());
  }
  if (k === 'mill') {
    const room = planned() ? C.room(S, 'mill') : S.mill.cap,
      hands = planned() ? C.hands(S).mill : S.mill.jobs;
    state += `<div class="bars">${line('Places filled', (100 * hands) / room)}${line('Trained people', skill)}${line('Electric power', grid)}</div>`;
    more = `<h3>Over the years</h3>${curves('mill')}${planned() ? '' : mood(S.mill.mood, Firm.millWeighs(S))}`;
    acts.push(works('looms'), works(Grid.growth(S)), page('trade', 'Sell cloth by deal', 'Partners, for two years'), { go: 'toopen', v: 'cloth', text: 'Sell on the market', small: 'At today’s price' }, works('vocational'));
    dials = [planned() ? 'clothPrice' : 'tariff'];
  }
  if (k === 'kiln') more = `<h3>Over the years</h3>${curves('kiln')}`;
  if (k === 'kiln') acts.push(works('bridge'), works('clean'), page('trade', 'Sell bricks by deal', 'Partners, for two years'));
  if (k === 'farm') {
    acts.push(page('trade', 'Food from abroad', 'Partners, for two years'));
    dials = [planned() ? 'foodPrice' : 'tarFood'];
  }
  if (k === 'shop') {
    acts.push(works('roads'), { go: 'lens', v: 'goods', text: 'Follow the goods', small: 'From store to shop' });
    acts.push(page('budget#set-patrol', 'Patrols', `${num(S.policy.patrol || 0)}% now`), works('centre', l.d));
    if (!planned()) acts.push(page('budget#rules', 'Big firms and small ones', S.law ? 'The court is there' : 'Pass a law'));
    dials = planned() ? ['foodPrice', 'clothPrice', 'spirits'] : ['bread'];
  }
  if (k === 'harbour') acts.push(page('trade', 'Trading partners', plural(S.deals.length, 'deal') + ' running'), page('trade#market', 'The market', 'Buy and sell at once'), works('dredge'), works(S.bridge.open ? 'roads' : 'ferry'));
  if (k === 'clinic') acts.push(works('clinic', l.d, 'More room here'), works('ward'));
  if (k === 'school') {
    acts.push(works('school', l.d, 'More room here'), page('budget#schools', 'All schools', 'What they cost and reach'));
    dials = ['primary'];
  }
  if (k === 'vocational') {
    acts.push(page('budget#schools', 'All schools', 'What they cost and reach'));
    dials = ['trades'];
  }
  if (k === 'station' && l.on) {
    state += `<p>${powerLine()}</p>${coalLine()}`;
    acts.push(works(Grid.growth(S), null, S.power < Grid.FULL ? 'A larger station' : 'New turbines'), works('clean'), { go: 'lens', v: 'power', text: 'Who gets the power', small: 'See it in the town' });
  }
  if (k === 'hall') acts.push(works('hall'), works('ward'));
  if (k === 'park') acts.push(works('park', l.d, 'A larger park'));
  if (f && l.on) {
    const g = R.makes(f.k),
      room = R.FIRMS[f.k].jobs * f.size;
    state += `<div class="bars">${line('Places filled', (100 * (planned() ? C.hands(S)[f.k] : f.hands)) / room)}${line('Electric power', grid)}</div>`;
    more = `<h3>Over the years</h3>${curves(f.k)}${planned() ? '' : mood(f.mood, Firm.weighs(S, f), Firm.waits(S, f))}`;
    acts.push(works(Grid.growth(S)), page('trade', `Sell ${R.GOODS[g]} by deal`, 'Partners, for two years'), { go: 'toopen', v: g, text: 'Sell on the market', small: 'At today’s price' });
    if (planned()) acts.push({ go: 'plan', v: 'industry', text: 'New machines', small: 'Or a second hall' });
    else dials = ['tarGoods', 'duty'];
  }
  const own = f ? f.k : k;
  if (planned() && C.STATE[own] && C.exists(S, own)) acts.push(page('budget#firm-' + own, 'People and targets', 'Workers, manager, machines'));
  if (!open_()) return state + more;
  return `${state}${acts.length ? `<h3>What you can do here</h3>${choices(acts)}` : ''}${dials.map(dial).join('')}${more}`;
}

// ---------- The communist side ----------
const slider = (k, name, min, max, unit, text, step = 1) =>
  `<label class="set"><span>${name}</span><b id="out-${k}">${S.policy[k]}${unit}</b><input type="range" id="set-${k}" data-k="${k}" data-u="${unit}" min="${min}" max="${max}" step="${step}" value="${S.policy[k]}"><small>${text}</small></label>`;
const pct = v => Math.round(v * 100);
/** The patrol setting is the same on both sides */
const PATROL = () => ['Patrols', 0, 100, '%', `Theft falls within weeks, but nobody drinks less or finds work because of it.${planned() ? '' : ' Neighbours blame the town less.'} People feel watched, most of all in poor streets. At 100% they cost about ${num(R.population(S) * 0.6)} a week.`];
/** Homes for the old, the same on both sides */
const OLD = {
  places: () => {
    const old = S.households.list.filter(h => h.group === 'tomas'), n = old.filter(h => h.care === 1).length, out = old.filter(h => h.home == null).length, left = pensionNow() * (1 - S.policy.oldshare / 100);
    return ['Places in homes for the old', 0, 60, ' places', `For pensioners without a home. Two of them share a flat, so flats come free. Each place costs 9 a week, taken or not${planned() ? ', and residents no longer pay for rent and food' : `, and each resident ${num(4 + S.price.food)} more for room and food`}. ${num(n)} taken, ${num(out)} pensioners without a home. ${left < 4 ? '<strong>Nobody can enter now: the pension has to leave at least 4 crowns after the own share.</strong>' : n < S.policy.oldplaces && out && R.homes(S) - S.households.list.reduce((a, h) => a + (h.with ? 0 : h.care ? 0.5 : 1), 0) < 0.5 ? '<strong>Nobody can enter now: no flat is empty, so there are no rooms to rent. Build flats.</strong>' : ''}`];
  },
  share: () => ['Own share of residents', 0, 90, '% of the pension', `Residents pay this part of their pension, now ${num((pensionNow() * S.policy.oldshare) / 100)} a week each. A high share saves the town money. If less than 4 crowns are left, nobody can live there.`],
};
/** Who gets a home on the communist side */
const allot = () => (S.households ? `<h3 id="allot">Who gets a home first</h3><div class="pick slim">${['Closest to work', 'Longest wait', 'Officials'].map((x, i) => btn('allot', i, x, on((S.policy.allot || 0) === i))).join('')}</div><p class="soft">${['Short ways to work. Pensioners wait last.', 'Everybody knows their turn, so waiting hurts less. Many live far from their work, and the party grumbles.', 'The party likes it. Officials and the most loyal move to the centre, others have to make room, and everybody sees it.'][S.policy.allot || 0]}</p>` : '');
/** Rent by place, capitalist side. As rentAt() in core/src/site.cpp */
const rentAt = l => S.rent[l.d] * (l.worth ?? 1);
/** What a pensioner receives in a week. As pensionOf() in core/src/kin.cpp */
const pensionNow = () => (planned() ? S.pay.tomas : (24 * S.policy.pension) / 100) * (S.part ?? 1);
/** The three school budgets, what they cost, and what has come of them */
function schools() {
  const bill = E.bills(S),
    all = bill.primary + bill.trades + bill.university,
    a = E.trained(S),
    b = E.wanted(S),
    voc = R.count(S, 'vocational'),
    L = S.learn;
  return `<h3 id="schools">Schools</h3><p>All schools cost <b>${num(all)}</b> a week. <b>${num(a)}</b> households have a trade, and the machines need <b>${num(b)}</b>.${
    a < b
      ? ` The looms reach ${pct(E.loomFit(S))}% of what they could gain.`
      : ' Nothing stands still for lack of skill.'
  }</p>${slider(
    'primary',
    'Primary schools',
    0,
    150,
    '%',
    `${num(bill.primary)} a week now. ${pct(E.places(S))}% of the children have a place. Teenagers today got ${pct(E.leavers(S))}% of their schooling. A child you teach now starts work in four to twelve years.`,
    10,
  )}${slider(
    'trades',
    'Vocational school',
    0,
    150,
    '%',
    voc
      ? `${num(bill.trades)} a week now. Trains teenagers for three years, and a few adults in the evening. Needed for new looms and for engines.`
      : 'There is none yet. Order one under public works.',
    10,
  )}${slider(
    'university',
    'University places abroad',
    0,
    100,
    '%',
    `${num(bill.university)} a week now${planned() ? ', in foreign money' : ''}. Students are away for four years, and one in five never comes home. ${num(E.graduates(S))} households have a graduate, and ${
      L.away.reduce((t, x) => t + x, 0) >= 1
        ? plural(Math.round(L.away.reduce((t, x) => t + x, 0)), 'student is', 'students are')
        : 'nobody is'
    } abroad. Graduates improve the machines${planned() ? ' and make better managers' : ', give firms confidence and open workshops'}.${!planned() && L.shops ? ` They run ${L.shops === 1 ? 'one workshop' : L.shops + ' workshops'} so far: ${E.SHOPS.slice(0, L.shops).join(', ')}.` : ''}`,
    10,
  )}${shopRow()}<p class="soft">People with little schooling are easier to win with promises, for you and for ${O.foe(S).name}.</p>`;
}
/** What people wanted, what they got, and what stands in the way */
function shelf(g) {
  const s = S.shelf[g],
    n = { food: 'Food', cloth: 'Cloth' }[g];
  if (!s) return `<p class="soft">${n}: the first week is not over yet.</p>`;
  const v = s.got / Math.max(1, s.want),
    was = S.shelf[g + 'Was'],
    d = was ? was[0] - S.queue[g] : 0,
    why = C.shelfWhy(S, g);
  return `<div class="job" id="shelf-${g}"><div class="row"><h3>${n}</h3><span class="soft">${
    d > 0.015 ? 'getting better' : d < -0.015 ? 'getting worse' : 'steady'
  }</span></div><p>Last week people wanted <b>${num(s.want)}</b> and got <b>${num(s.got)}</b>.</p><div class="bars"><span>${
    v > 0.97 ? 'No queue' : v > 0.85 ? 'A short queue' : v > 0.6 ? 'A long queue' : 'Mostly empty'
  }</span><div><i style="width:${pct(v)}%;--c:${tone(v * 100)}"></i></div><b>${pct(v)}</b></div>${
    why.length
      ? `<p class="soft">What stands in the way, largest first:</p>${why.map(x => `<p>${x}</p>`).join('')}`
      : ''
  }</div>`;
}
function planPanel() {
  const w = C.worth(S),
    slide = (k, name, min, max, unit, text, step = 1) =>
      slider(
        k,
        name,
        min,
        max,
        unit,
        w[k]
          ? `${text} ${step > 1 ? step + ' more' : 'One more'} ${w[k] > 0 ? 'brings in' : 'costs'} about ${num(Math.abs(w[k]))} a week.`
          : text,
        step,
      );
  const h = C.hands(S),
    q = S.queue,
    f = S.week % 48 > 11 || !S.year ? S.stat.flows : S.year,
    rows = Object.entries(f).sort((a, b) => b[1] - a[1]),
    t = rows.reduce((x, r) => x + r[1], 0);
  return `<h2>The plan</h2><p class="soft">Every firm belongs to the state. You set prices, wages and targets, and you decide who works where. Too little in the shops shows up as a queue, never as a price.</p>
  ${
    S.part < 0.97
      ? `<p class="hold"><b>The treasury is empty.</b> The state pays ${pct(S.part)}% of wages and pensions, and owes people about ${num(C.owed(S))} more each week. Every crown you find goes into their pay first.</p>`
      : ''
  }<h3 id="fx">Foreign money: <span${S.fx < 2000 ? ' style="color:#b8432f"' : ''}>${num(S.fx)}</span></h3><p class="soft">Other countries do not take your crowns. Exports, the harbour and foreign loans bring in money they accept. Grain, coal, machines and part of every building use it up. Goods made to fill a target sell for ${pct(C.quality(S))}% of the usual price. Bricks bring ${C.brickPrice(S)} each now, less if you send more.</p>${
    S.cold > 0.1 ? '<p class="hold">There is too little coal and medicine, because they cannot be paid for.</p>' : ''
  }${btn('tosell', '', 'Decide what to sell abroad')}
  <h3>In the shops</h3>${['food', 'cloth'].map(shelf).join('')}<div class="flow"><span>Hidden trade on the quay</span><b>${
    S.black < 0.1 ? 'hardly any' : S.black < 0.3 ? 'some' : 'a lot'
  }</b></div>
  ${slide('foodPrice', 'Price of food', 3, 16, '', 'Cheap food pleases everyone, until it runs out.')}${slide(
    'clothPrice',
    'Price of cloth',
    3,
    20,
    '',
    'A higher price shortens the queue and brings money in.',
  )}${slide('spirits', ...DIAL.spirits)}${slide('rentPrice', 'Rent', 1, 10, '', 'The same for everyone. Low rent does not build a single flat.')}${allot()}${slide(
    'grain',
    'Grain from abroad each week',
    0,
    300,
    '',
    'Costs 10 each, in foreign money. The town eats about ' +
      num(R.population(S)) +
      ' a week. Last week ' +
      num(S.landed) +
      ' arrived.',
    10,
  )}${slide(
    'treats',
    'Coffee, soap and shoes from abroad',
    0,
    100,
    '%',
    `People have saved about ${num(
      S.groups.reduce((t, g) => t + S.money[g.id], 0) / R.population(S),
    )} crowns per household. If there is nothing to buy, saving grows and work slows down. These goods bring the crowns back, but cost foreign money.${short('treats', S.life.ship)}`,
    10,
  )}${slide(
    'wares',
    'Household machines and cars from abroad',
    0,
    100,
    '%',
    `${num(W.wanting(S).appliances)} households want machines for the house, and ${num(W.wanting(S).cars)} want a car. At 100% every wish is ordered. Costs foreign money, and brings crowns back.${short('wares', S.life.ware)}`,
    10,
  )}${slide(
    'home',
    'Factory goods for your own shops',
    0,
    100,
    '%',
    `Furniture, engines, fish and household machines give people something to save for. ${
      !S.firms.length
        ? 'You have no factory yet, so there is nothing to sell. Found one under public works.'
        : !S.policy.home
          ? 'Everything goes abroad now.'
          : S.homeSold
            ? `Last week people paid ${num(S.homeSold)} crowns for them.`
            : S.firms.every(f => !S.last[f.k])
              ? 'The factory is not working yet, so nothing is sold.'
              : 'Nothing was sold last week: the store is empty, or people have too little saved.'
    } What is sold here earns no foreign money.`,
    10,
  )}
  <h3 id="targets">Firms, people and targets</h3><p class="soft">Reports come from the managers. Sending inspectors costs 600 and shows the true number.</p>${Object.keys(
    C.STATE,
  )
    .filter(k => C.exists(S, k))
    .map(k => {
      const F = C.STATE[k],
        l = S.last[k],
        b = S.bosses[k],
        fresh = S.seen[k] && S.week - S.seen[k] < 12;
      return `<div class="job" id="firm-${k}"><div class="row"><h3>${F.name}</h3><span class="soft">${h[k]} of ${C.room(S, k)} households</span></div>${
        k === 'shop' && C.shopsLack(S) ? `<p class="hold">The shops need about ${num(C.shopsLack(S))} more households to serve everybody.</p>` : ''
      }${
        h[k] > C.room(S, k) + 3
          ? `<p class="hold">${num(h[k] - C.room(S, k))} households are paid here and have nothing to do. A factory, the farm or a new hall could use them.</p>`
          : ''
      }${
        l
          ? `<p>${fresh ? 'Counted' : 'Reported'}: <b>${num(fresh ? l.made : l.said)}</b> ${R.GOODS[F.good]} a week, the target is ${num(l.goal)}.</p>`
          : ''
      }${b ? `<p class="soft">Manager: ${b.name}.</p>` : ''}${
        S.wear[k] == null
          ? ''
          : `<p>Machines: ${
              S.jam[k]
                ? '<b style="color:#b8432f">standing still</b>'
                : S.wear[k] > 75
                  ? 'good'
                  : S.wear[k] > 55
                    ? 'worn'
                    : S.wear[k] > 40
                      ? '<b style="color:#b07a10">badly worn</b>'
                      : '<b style="color:#b8432f">close to breaking down</b>'
            }. The firm can reach ${pct(C.fit(S, k))}% of its normal output.</p>${
              S.wear[k] <= 80 && !S.jam[k]
                ? `<div class="pick">${btn(
                    'repair',
                    k,
                    `Replace machines<br><small>${num(C.REPAIR.cost)} and ${C.REPAIR.machines} machines, you have ${S.goods.machines}</small>`,
                    S.goods.machines < C.REPAIR.machines ? 'disabled' : '',
                  )}${
                    S.wear[k] < 60
                      ? btn('patch', k, `Patch them up<br><small>${num(C.REPAIR.patch)}, helps for a while</small>`)
                      : ''
                  }${
                    S.goods.machines < C.REPAIR.machines
                      ? btn(
                          'buymach',
                          '',
                          `Order ${C.REPAIR.machines} machines<br><small>${num(
                            R.openPrice(S, 'machines', C.REPAIR.machines) * C.REPAIR.machines,
                          )}, four weeks</small>`,
                          R.ordered(S, 'machines') ? 'disabled' : '',
                        )
                      : ''
                  }</div>`
                : ''
            }`
      }
    ${
      ui.move === k
        ? `<p>Where should 8 households come from?</p><div class="pick">${Object.keys(C.STATE)
            .filter(o => o !== k && C.exists(S, o) && h[o] >= 12)
            .map(o =>
              btn(
                'move',
                o + ':' + k,
                `${C.STATE[o].name.replace('State ', '').replace(/^./, c => c.toUpperCase())}<br><small>has ${h[o]}</small>`,
              ),
            )
            .join('')}${btn('mover', '', 'Never mind')}</div>`
        : `<div class="pick">${btn('mover', k, 'Send people here')}${
            l
              ? btn('target', k + ':-10', 'Target −10%', S.target[k] <= 70 ? 'disabled' : '') +
                btn(
                  'target',
                  k + ':10',
                  'Target +10%',
                  S.target[k] >= (S.reforms.councils ? 110 : 140) ? 'disabled' : '',
                )
              : ''
          }${l && b ? btn('inspect', k, 'Send inspectors') : ''}${b ? btn('boss', k, 'New manager') : ''}</div>`
    }${
      l
        ? `<p class="soft">Target: ${S.target[k]}% of a normal day.${
            S.target[k] > 105 ? ' People are getting tired.' : ''
          }</p>`
        : ''
    }</div>`;
    })
    .join('')}
  <h3>Pay</h3>${slide('wage', 'Basic wage', 20, 50, '', 'More pay only helps if there is something to buy.')}${slide(
    'spread',
    'Extra pay for skilled work',
    0,
    60,
    '%',
    'Low: equal, but people see no reason to try. High: they do, and the gap grows.',
    5,
  )}${slide(
    'pension',
    'Pensions',
    50,
    150,
    '%',
    `Paid to ${S.groups.find(g => g.id === 'tomas').n} households.`,
    10,
  )}${slide(
    'upkeep',
    'Upkeep of roads, bridge and buildings',
    0,
    130,
    '%',
    `Reported condition of the roads: ${Math.min(100, Math.round(S.roads + (S.reforms.press ? 0 : 6)))}%.`,
    10,
  )}
  ${slide('patrol', ...PATROL(), 5)}${S.households ? slide('oldplaces', ...OLD.places()) + slide('oldshare', ...OLD.share(), 5) : ''}
  ${schools()}
  <h3>The party</h3><div class="bars"><span>Mood in the streets</span><div><i style="width:${R.streets(S)}%;--c:${tone(R.streets(S))}"></i></div><b>${R.streets(S)}</b><span>Mood in the party</span><div><i style="width:${S.party}%;--c:${tone(S.party)}"></i></div><b>${Math.round(S.party)}</b></div><p class="soft">The congress weighs both, the streets a little more. If trust falls too low, people will not wait for a congress.</p>${slide(
    'perks',
    'Privileges for officials',
    0,
    100,
    '%',
    `Special shops and better flats. The party likes them, and everyone else pays. The gap between rich and poor is ${pct(R.gini(S))} of 100.`,
    10,
  )}
  <h3 id="reforms">Reforms</h3><p class="soft">Each helps people and angers the party. They last, and the party accepts one every ten months at most.</p><div class="acts">${Object.entries(
    C.REFORMS,
  )
    .map(([k, r]) =>
      btn(
        'reform',
        k,
        `<b>${r.name}</b>${S.reforms[k] ? '<span>Done</span>' : ''}<small>${r.gain} ${r.cost}</small>`,
        S.reforms[k] ? 'disabled' : '',
      ),
    )
    .join('')}${btn(
    'border',
    '',
    `<b>${S.closed ? 'Open the border' : 'Close the border'}</b><small>${
      S.closed
        ? 'Trust returns, and some people will leave.'
        : 'Nobody leaves any more. Trust sinks a little every month.'
    }</small>`,
  )}</div>
  <h3 id="print">Money</h3><div class="pick">${[5000, 10000, 20000]
    .map(n => btn('print', n, `Print ${num(n)}`))
    .join(
      '',
    )}</div><p class="soft">Printed money costs no interest. A third goes into people’s pockets as bonuses, and if there is nothing to buy, queues and hidden trade grow.</p>${S.loans
    .map(l => `<p>You owe Meridian Bank ${num(l.left)} at ${l.rate}% a year.</p>`)
    .join('')}${btn('loan', '1', 'Borrow abroad')}
  ${weekly()}<h3>${f === S.year ? 'Last year' : 'This year so far'}</h3><div class="flow">${rows
    .map(([k, v]) => `<span>${k}</span><b>${v > 0 ? '+' : '−'}${num(Math.abs(v))}</b>`)
    .join('')}<span class="sum">Balance</span><b class="sum">${t >= 0 ? '+' : '−'}${num(Math.abs(t))}</b></div>`;
}
function found() {
  const h = C.hands(S);
  return `${btn('plan', '', 'All orders', 'class="back"')}<div><h2>Found a state factory</h2><p class="soft">It costs 12,000, 2 machines and 30 bricks, and takes five months. It opens empty: you decide who works there. There are two sites.</p></div>${Object.entries(
    R.FIRMS,
  )
    .map(([k, F]) => {
      const f = S.firms.find(f => f.k === k),
        l = f && S.lots.find(l => l.id === f.lot),
        full = R.plot(S, k) == null,
        e = R.edge(S, R.makes(k));
      return `<div class="job"><h3>${C.STATE[k].name}</h3><p>${
        {
          cannery: 'Easy to run. The harbour will smell of fish.',
          furniture: 'Needs about eight timber a month from your yard.',
          engines: 'The best prices abroad. Needs ten trained households who are not busy elsewhere.',
          appliances: 'Irons, washing machines and radios. Sell them at home, where people want them, or abroad.',
        }[k]
      }</p>${
        f
          ? `<p><b>${
              l.on ? `${h[k]} households work there, room for ${F.jobs * f.size}.` : 'Under construction.'
            }</b></p>${
              l.on && S.week >= f.born + 48
                ? btn(
                    'renew',
                    k,
                    `<b>Give it new machines</b><small>Others copy its product, so it earns ${pct(1 - e)}% less than it could. Needs ${R.RENEW * f.size} machines, you have ${S.goods.machines}.</small>`,
                    S.goods.machines < R.RENEW * f.size ? 'disabled' : '',
                  )
                : ''
            }${l.on ? btn('gofirm', k, 'Send people there') + btn('tosell', '', 'Decide where its goods go') : ''}`
          : ''
      }${
        full
          ? f
            ? ''
            : '<p class="soft">Both sites are taken.</p>'
          : btn('found', k, f ? 'Add a second hall, 12,000' : 'Found it, 12,000')
      }</div>`;
    })
    .join('')}`;
}
function draw(force) {
  if ((held || document.activeElement?.id === 'townname') && !force) return; // nobody wants to lose what they are typing
  if (ui.tab === 'people' && ui.fam != null && !kin()) Object.assign(ui, { tab: 'today', fam: null, tapped: false });
  const f = document.activeElement,
    mine = $('panel').contains(f) && f.dataset ? [f.dataset.go, f.dataset.v, f.id] : null;
  // A lens stays on while the player looks at people and buildings in it
  const big = ['hall', 'build', 'trade', 'budget', 'rival', 'news'].includes(ui.tab);
  document.body.classList.toggle('tall', big);
  $('lenses').innerHTML = Object.entries(LENSES)
    .map(([k, n]) => btn('lens', k, n, on(ui.lens === k)))
    .join('');
  $('low').setAttribute('aria-expanded', !document.body.classList.contains('low'));
  const page =
    (S.foe.power && ['build', 'trade', 'budget'].includes(ui.tab)
      ? `<p class="reply no">${O.foe(S).name} governs now. You can look, and decide nothing until you are back.</p>`
      : '') + PANEL[ui.tab]();
  $('panel').innerHTML = ui.tab === 'country' ? page : worded(page); // that page speaks about both towns
  if (view.panel) {
    const g = ui.tab === 'people' && S.groups.find(g => g.id === ui.who);
    const h = kin() || (g && S.households.list.find(h => h.speaks && h.group === g.id));
    view.panel($('panel').querySelector('.who svg'), h, g?.trust, ui.tapped);
  }
  const head = $('panel').querySelector(':scope>h2:first-child,:scope>div:first-child>h2');
  $('title').textContent = ui.tab === 'today' ? '' : head?.textContent || ''; // it stays in view while the page scrolls
  if (head && ui.tab !== 'today') head.hidden = true;
  $('close').hidden = ui.tab === 'today';
  if (mine)
    (mine[2]
      ? $(mine[2])
      : [...$('panel').querySelectorAll('button')].find(b => b.dataset.go === mine[0] && b.dataset.v === mine[1])
    )?.focus({ preventScroll: true });
  const d = R.date(S.week),
    v = R.votes(S),
    left = Math.ceil((R.TERM * S.term - S.week) / 48);
  $('when').innerHTML =
    `${R.townName(S)}<small>Year ${Math.min(8 * S.term, d.year)} of ${8 * R.TERMS}\n${d.season.toLowerCase()}</small>`;
  $('stats').innerHTML = `<span><b class="${S.money.state < 0 ? 'bad' : ''}">${num(S.money.state)}</b><small>${
    R.debt(S) > 0 ? 'owes ' + num(R.debt(S)) : 'crowns'
  }</small></span><span><b class="${v >= 50 ? 'good' : 'bad'}">${v}%</b><small>${
    left > 0 ? `<i class="wide">${planned() ? 'congress' : 'vote'} in </i>${left} ${left === 1 ? 'year' : 'years'}<i class="slim"> left</i>` : planned() ? 'congress' : 'vote'
  }</small></span><span class="more">Town hall</span>`;
  $('stats').setAttribute('aria-pressed', big);
  switches();
  $('speed').innerHTML = `${btn('run', '', speed ? 'Pause' : 'Play', `class="run" aria-label="${speed ? 'Pause' : 'Let time run'}"`)}${[0.5, 1, 2, 6, 16]
    .map(k => btn('speed', k, (k < 1 ? '½' : k) + '×', on((speed || fast) === k)))
    .join('')}`;
  faces();
  drawLand(R.country());
  dirty = false;
  colour();
}
/** The lens on the town. Only drawn again when something in it has changed. */
function colour() {
  const x = ui.lens ? lens(S, ui.lens, ui.ware) : { paint: null, labels: [], ways: [] },
    key = JSON.stringify(x.paint);
  labels = x.labels;
  ways = x.ways;
  if (key !== shown) view.tint(x.paint);
  shown = key;
}

// ---------- Clicks ----------
const GO = {
  picture: v => switchPicture(v),
  today: () => open({ tab: ui.lens && ui.tab !== 'lens' && ui.tab === 'people' ? 'lens' : 'today', who: null, plan: null, partner: null, loan: null }),
  /** Shows the other town. A tap on the town that is shown opens the page about both. */
  town: v => {
    const c = R.country();
    if (!c) return;
    if (c.towns[v] === S) return ui.tab === 'country' ? GO.today() : open({ tab: 'country', who: null });
    turnTo(c.towns[v]);
  },
  /** A tap on a town in the picture of the country goes there */
  enter: v => (R.country()?.towns[v] === S ? GO.today() : GO.town(v)),
  road: () => {
    const no = R.act(S, { t: 'road' });
    toast(no || 'The crews start this week.', no ? 'bad' : 'good');
    draw(true);
  },
  towns: v => {
    ui.two = v === '2';
    if ($('second')) $('second').hidden = !ui.two;
    for (const b of $('card').querySelectorAll('[data-go=towns]')) b.setAttribute('aria-pressed', b.dataset.v === v);
  },
  hall: () => (ui.tab === 'hall' ? GO.today() : open({ tab: 'hall', who: null })),
  /** page#part opens a page and scrolls to one part of it */
  page: v => {
    const [tab, part] = v.split('#');
    open({ tab, who: null, plan: null, partner: null, loan: null, stop: null });
    const at = part && $(part),
      set = at?.closest?.('label'); // a setting is shown with its name, not only with its scale
    set ? set.scrollIntoView({ block: 'center' }) : at?.scrollIntoView({ block: 'start' });
  },
  lens: v => {
    const off = ui.lens === v && ui.tab === 'lens';
    ui.lens = off ? null : v;
    open({ tab: off ? 'today' : 'lens', who: null });
    if (!off) view.whole?.();
  },
  ware: v => {
    ui.ware = v;
    draw(true);
  },
  matter: v => {
    ui.matter = v;
    draw(true);
    $('panel').scrollTop = 0;
  },
  later: v => {
    ui.later[v] = S.week + 24;
    ui.matter = null;
    draw(true);
  },
  first: v => {
    const e = R.act(S, { t: 'policy', k: 'first', v: +v });
    if (e) return toast(e, 'bad');
    toast(['Homes and factories share the power alike.', 'Homes get their power first.', 'Factories get their power first.'][v], 'good');
    draw(true);
  },
  allot: v => {
    const e = R.act(S, { t: 'policy', k: 'allot', v: +v });
    if (e) return toast(e, 'bad');
    toast(['Homes go to whoever works closest.', 'Homes go to whoever has waited longest.', 'Officials and the most loyal get the best homes first.'][v], 'good');
    draw(true);
  },
  site: v => {
    const [plan, d] = v.split(':');
    open({ tab: 'build', plan, d: d || ui.d, who: null });
  },
  cure: v => {
    const [id, fix] = v.split(':'),
      g = S.groups.find(g => g.id === id),
      n = R.remedies(S, g).findIndex(x => x.id === fix);
    if (n < 0) return draw(true);
    remedy(g, n);
  },
  low: () => {
    document.body.classList.toggle('low');
    draw(true);
  },
  run: () => {
    speed = speed ? 0 : fast;
    draw(true);
  },
  who: v => (v ? open({ tab: 'people', who: v }) : GO.lens('mood')),
  fam: v => open({ tab: 'people', fam: +v }),
  own: v => open({ tab: 'people', fam: S.households.list.find(h => h.speaks && h.group === v).id }),
  lot: v => {
    open({ tab: 'people', lot: +v });
    view.lookLot(+v);
  },
  area: v => {
    ui.area = v;
    draw(true);
  },
  craft: v => {
    ui.craft = v;
    draw(true);
  },
  speed: v => {
    const next = { 0.5: 1, 1: 2, 2: 6, 6: 16, 16: 0.5 };
    if (matchMedia('(max-width:860px)').matches) { // phones have room for one pace button, and each tap goes on to the next. Only Play starts the time.
      fast = next[v];
      if (speed) speed = fast;
    } else speed = fast = +v;
    draw(true);
  },
  fix: v => remedy(kin() || S.groups.find(g => g.id === ui.who), +v),
  mover: v => {
    ui.move = v || null;
    draw(true);
  },
  gofirm: v => {
    ui.move = v;
    open({ tab: 'budget', loan: null, who: null });
    $('firm-' + v)?.scrollIntoView({ block: 'center' });
  },
  move: v => {
    const [from, to] = v.split(':'),
      e = R.act(S, { t: 'move', from, to, n: 8 });
    ui.move = null;
    toast(e || '8 households start there next week.', e ? 'bad' : 'good');
    draw(true);
  },
  target: v => {
    const [k, d] = v.split(':');
    R.act(S, { t: 'target', k, v: S.target[k] + +d });
    draw(true);
  },
  inspect: k => tell({ t: 'inspect', k }),
  repair: k => tell({ t: 'repair', k }),
  patch: k => tell({ t: 'repair', k, patch: 1 }),
  buymach: () => tell({ t: 'buy', g: 'machines', n: C.REPAIR.machines }),
  boss: k => tell({ t: 'boss', k }),
  reform: k => tell({ t: 'reform', k }),
  border: () => tell({ t: 'border' }),
  found: k => {
    tell({ t: 'found', k });
    view.refresh(S);
  },
  print: v => {
    R.act(S, { t: 'print', n: +v });
    toast('The presses are running.');
    draw(true);
  },
  side: v => {
    ui.side = v;
    for (const b of $('card').querySelectorAll('[data-go=side]')) b.setAttribute('aria-pressed', b.dataset.v === v);
  },
  plan: v => open({ tab: 'build', plan: v || null, who: null, said: null }),
  invite: v => {
    const [k, pull] = v.split(':'),
      e = R.act(S, { t: 'invite', k, pull });
    ui.said = e ? { k, why: e } : null;
    if (!e) {
      view.lookLot(S.firms.find(f => f.k === k).lot);
      view.refresh(S);
    }
    news();
    draw(true);
  },
  where: v => {
    ui.d = v;
    draw(true);
  },
  bid: v => {
    ui.bid = v;
    draw(true);
  },
  fixlack: v =>
    open({ tab: 'trade', partner: R.sellers(S, v).find(w => !S.deals.some(d => d.who === w)) || null, good: v }),
  fund: () => {
    const plan = ui.plan,
      e = R.act(S, {
        t: 'build',
        plan,
        bid: ui.bid === 'own' && !S.policy.dept ? 'solid' : ui.bid,
        d: R.PLANS[plan].where ? ui.d : undefined,
      });
    if (e) return toast(e, 'bad');
    const p = S.projects[S.projects.length - 1];
    ui.plan = null;
    plan === 'bridge' ? view.lookBridge() : ['land', 'tramline'].includes(plan) ? view.lookLot(S.lots.find(l => l.land && l.d === p.d).id) : R.siteOf(S, p) != null && view.lookLot(R.siteOf(S, p));
    view.refresh(S);
    toast(speed ? 'Funded. The crew is on its way.' : 'Funded. Work starts when time runs.', 'good');
    draw(true);
  },
  stop: v => {
    if (ui.stop !== +v) {
      ui.stop = +v;
      return draw(true);
    }
    ui.stop = null;
    R.act(S, { t: 'stop', id: +v });
    view.refresh(S);
    news();
    draw(true);
  },
  partner: v => open({ tab: 'trade', partner: v || null, who: null }),
  good: v => {
    ui.good = v;
    ui.size = null;
    ui.reply = null;
    draw(true);
  },
  size: v => {
    ui.size = +v;
    ui.reply = null;
    draw(true);
  },
  offer: v => {
    ui.offer = v;
    ui.reply = null;
    draw(true);
  },
  ask: () => {
    if (ui.reply?.ok) {
      const e = R.act(S, { t: 'deal', who: ui.partner, good: ui.good, size: ui.size, offer: ui.offer });
      if (e) ui.reply = { ok: false, why: e };
      else {
        ui.reply = null;
        news();
      }
    } else ui.reply = R.judge(S, ui.partner, ui.size, ui.offer, ui.good);
    draw(true);
    $('panel').querySelector('.main')?.scrollIntoView({ block: 'nearest' });
  },
  renew: v => {
    const e = R.act(S, { t: 'renew', k: v });
    if (e) toast(e, 'bad');
    news();
    draw(true);
  },
  tosell: () => {
    open({ tab: 'trade', partner: null, who: null });
    $('market')?.scrollIntoView({ block: 'start' });
  },
  export: v => {
    const [g, x] = v.split(':');
    R.act(S, { t: 'export', g, v: x === '1' });
    draw(true);
  },
  sellall: v => {
    const e = R.act(S, { t: 'sellall', g: v });
    if (e) toast(e, 'bad');
    news();
    draw(true);
  },
  toopen: v => {
    open({ tab: 'trade', partner: null, who: null });
    $('market-' + (v || 'timber'))?.scrollIntoView({ block: 'start' });
  },
  resell: v => {
    const [g, n] = v.split(':'),
      e = R.act(S, { t: 'resell', g, n: +n });
    toast(e || 'Sold.', e ? 'bad' : 'good');
    draw(true);
  },
  buy: v => {
    const [g, n] = v.split(':'),
      e = R.act(S, { t: 'buy', g, n: +n });
    toast(e || 'Bought. The ship needs a month.', e ? 'bad' : 'good');
    draw(true);
  },
  missing: v => {
    const p = S.projects.find(p => p.id === +v);
    if (!p) return;
    let e = null;
    for (const [g, n] of Object.entries(R.shortfall(S, p))) e = R.act(S, { t: 'buy', g, n }) || e;
    toast(e || 'Bought. The ship needs a month.', e ? 'bad' : 'good');
    draw(true);
  },
  cancel: v => {
    if (ui.stop !== v) {
      ui.stop = v;
      return draw(true);
    }
    ui.stop = null;
    R.act(S, { t: 'cancel', who: v });
    news();
    draw(true);
  },
  act1: k => tell({ t: k }),
  gate: v => tell({ t: 'gate', v }),
  stalls: () => {
    R.act(S, { t: 'policy', k: 'stalls', v: !S.policy.stalls });
    draw(true);
  },
  dept: () => {
    R.act(S, { t: 'policy', k: 'dept', v: !S.policy.dept });
    draw(true);
  },
  rename: () => {
    const no = R.act(S, { t: 'name', v: $('townname').value });
    toast(no || `The town is called ${R.townName(S)} now.`, no ? 'bad' : 'good');
    if (!no) draw(true);
  },
  new: () => {
    if (ui.stop !== 'new') {
      ui.stop = 'new';
      return draw(true);
    }
    fresh();
  },
  fresh: () => fresh(),
  /** The page about the mayor of one of the towns */
  mayorof: i => {
    const x = R.country().towns[i];
    if (x !== S) turnTo(x);
    open({ tab: 'mayor', who: null });
  },
  hire: v => office_({ do: 'hire', n: +v }, () => `${office().mayor.who.name} takes the office.`),
  unhire: () => {
    if (ui.stop !== 'mayor') {
      ui.stop = 'mayor';
      return draw(true);
    }
    ui.stop = null;
    office_({ do: 'fire' }, () => 'You govern this town yourself now.');
  },
  takeover: i => {
    GO.mayorof(i);
    office_({ do: 'fire' }, () => `You govern ${R.townName(S)} yourself now.`);
    open({ tab: 'today', who: null });
  },
  carryon: i => {
    ui.later['mayor' + i] = S.week;
    draw(true);
  },
  veto: v => office_({ do: 'veto', n: +v }, () => 'Stopped. The mayor will not propose it again for a year.'),
  wish: k => office_({ do: 'wish', k }, () => ''),
  plea: () => {
    const p = office()?.mayor?.plea;
    if (p) visit(p);
  },
  pleaof: i => {
    const x = R.country().towns[i];
    if (x !== S) turnTo(x);
    GO.plea();
  },
  begins: v => {
    ui.mayor = v === '1';
    for (const b of $('card').querySelectorAll('[data-go=begins]')) b.setAttribute('aria-pressed', b.dataset.v === v);
  },
  begin: () => {
    if (S.week === 0 && (ui.side !== S.side || ui.two !== !!R.country())) {
      const pace = S.pace;
      if (ui.two) {
        const second = SEEDS[(SEEDS.indexOf(S.seed) + 7) % SEEDS.length];
        S = R.newCountry([town, makeTown(second)], [S.seed, second], pace, ui.side)[0];
        const { towns, mayors } = R.country();
        if (ui.mayor) R.act(towns[1], { t: 'mayor', do: 'hire', n: mayors.town[1].pool[0].id });
      } else {
        R.alone();
        S = R.newGame(town, S.seed, pace, ui.side);
      }
      ui.tab = 'today';
      start(S);
    }
    close();
    speed = Math.min(fast, 1);
    draw(true);
  },
  resume: () => {
    close();
    draw(true);
  },
  offer1: () => crisis(12, 'access30'),
  offer2: () => crisis(20, 'access10'),
  offer0: () => {
    S.asked = true;
    close();
    speed = back || 1;
    open({ tab: 'trade', partner: null });
  },
  loan: v => open({ tab: 'budget', loan: v || null, who: null }),
  repay: v => {
    const e = R.act(S, { t: 'repay', who: v });
    if (e) toast(e, 'bad');
    news();
    draw(true);
  },
  borrow: v => {
    const [who, a] = v.split(':'),
      e = R.act(S, { t: 'borrow', who, size: +a });
    if (e) return toast(e, 'bad');
    toast(who === 'bank' ? 'The money is in the town safe.' : 'Agreed. The money is on its way.', 'good');
    news();
    open({ tab: 'budget', loan: null });
  },
  pace: v => {
    R.act(S, { t: 'pace', v });
    if ($('veil').hidden) draw(true);
    else
      for (const b of $('card').querySelectorAll('[data-go=pace]')) b.setAttribute('aria-pressed', b.dataset.v === v);
  },
  halt: v => {
    setHalt(v === '1');
    if ($('veil').hidden) draw(true);
    else for (const b of $('card').querySelectorAll('[data-go=halt]')) b.setAttribute('aria-pressed', b.dataset.v === v);
  },
  visit: id => tell({ t: 'visit', id }),
  plank: v => tell({ t: 'plank', id: v.split(':')[0], k: v.split(':')[1] }),
  expose: v => tell({ t: 'expose', id: v.split(':')[0], k: v.split(':')[1] }),
  vow: v => tell({ t: 'vow', id: v.split(':')[0], k: v.split(':')[1] }),
  debate: () => tell({ t: 'debate' }),
  recall: () => tell({ t: 'recall' }),
  onward: () => {
    const e = R.act(S, { t: 'continue' });
    close();
    if (e) return toast(e, 'bad');
    news();
    store.set(R.save(S));
    speed = Math.min(fast, 1);
    open({ tab: S.foe.power ? 'rival' : 'people', who: null });
  },
  answer: v => {
    const id = S.ask?.id;
    close();
    if (id) R.act(S, { t: 'answer', id, v: +v });
    view.refresh(S);
    news();
    speed = Math.min(fast, 1);
    draw(true);
  },
  close: () => {
    close();
    speed = back || 1;
    draw(true);
  },
  look: () => {
    close();
    open({ tab: 'today', who: null });
  },
};
/** Carries out a remedy, or opens the page where it is decided */
function remedy(who, n) {
  const x = R.remedies(S, who)[n];
  if (x && !x.no) visit(x);
}
/** Opens the place where a remedy is carried out */
function visit(x) {
  const [tab, a, d] = x.go;
  if (tab === 'act' && ['road', 'send'].includes(a)) return open({ tab: 'country', who: null });
  if (tab === 'act') {
    const e = R.act(S, { t: a });
    if (e) toast(e, 'bad');
    news();
    return draw(true);
  }
  if (x.id === 'coalbuy') return GO.toopen('coal');
  if (tab === 'budget' && ['coal', 'first'].includes(a)) return GO.lens('power'); // coal and power are decided there
  if (tab === 'trade' && a === 'sell') return GO.tosell();
  open(
    tab === 'build'
      ? { tab, plan: a || null, d: d || ui.d, who: null }
      : tab === 'trade'
        ? { tab, partner: a || null, who: null }
        : { tab, who: null, loan: a === 'loan' ? '1' : null },
  );
  if (tab === 'budget') ($('set-' + a) || $('firm-' + a) || $(a))?.scrollIntoView({ block: 'center' });
}
function tell(a) {
  const e = R.act(S, a);
  if (e) toast(e, 'bad');
  news();
  draw(true);
}
function crisis(size, offer) {
  S.asked = true;
  const e = R.act(S, { t: 'deal', who: 'maluwa', size, offer });
  close();
  if (e) toast(e, 'bad');
  news();
  speed = back || 1;
  open({ tab: 'people', who: 'amara' });
}
/** The picture and the sheet turn to the other town. Time goes on in both. */
/** The buttons of the two towns */
function switches() {
  const c = R.country();
  $('towns').hidden = !c;
  document.body.classList.toggle('two', !!c);
  if (c) $('towns').innerHTML = c.towns.map((x, i) => btn('town', i, `<span>${R.townName(x)}</span> <b>${c.glance[i].here}%</b>`, on(x === S))).join('');
}
function turnTo(next) {
  const lens = ui.lens;
  ui = { ...ui, tab: lens ? 'lens' : 'today', matter: null, later: {}, who: null, fam: null, lot: null, plan: null, partner: null, tapped: false };
  start(next);
  signed = R.signs(S).length;
  seenNews = S.news[0] ? S.news[0].w + S.news[0].text : 0;
  draw(true);
}
let heardThere = '';
/** What happens in the other town is told with its name. A question there turns the page to it. */
function elsewhere() {
  const c = R.country();
  if (!c) return;
  const x = c.towns.find(t => t !== S),
    n = x.news[0];
  if (n && n.w === x.week && n.tone === 'bad' && n.text !== heardThere) toast('', 'bad', `${R.townName(x)}: ${x.local?.sea === false ? inlandWords(n.text) : n.text}`);
  heardThere = n?.text;
  if (x.ask && !S.ask && !x.over && !x.foe.power) turnTo(x);
}
function fresh() {
  ui.side = S?.side || 'market';
  const pool = SEEDS.filter(s => s !== S?.seed),
    seed = pool[Math.floor(Math.random() * pool.length)];
  store.clear();
  ui.two = !!R.country();
  R.alone();
  ui = { ...ui, tab: 'today', lens: null, matter: null, later: {}, who: null, fam: null, lot: null, plan: null, partner: null, stop: null };
  $('wait').hidden = false;
  close();
  setTimeout(() => {
    const t = makeTown(seed);
    S = R.newGame(t, seed);
    start(S);
    speed = 0;
    draw(true);
    intro();
  }, 30);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-go]');
  if (b && !b.disabled) GO[b.dataset.go]?.(b.dataset.v);
});
document.addEventListener('input', e => {
  const k = e.target.dataset.k;
  if (k) $('out-' + k).textContent = e.target.value + e.target.dataset.u;
});
document.addEventListener('change', e => {
  if (e.target.dataset.mayor) held = false;
  if (e.target.dataset.mayor) return office_({ do: 'budget', n: +e.target.value }, () => '');
  if (e.target.dataset.send) {
    const [i, g] = e.target.dataset.send.split(':'),
      no = R.act(R.country().towns[i], { t: 'send', g, n: +e.target.value });
    if (no) toast(no, 'bad');
    held = false;
    return draw(true);
  }
  if (e.target.dataset.pick) return GO[e.target.dataset.pick](e.target.value);
  const k = e.target.dataset.k;
  if (k) {
    const no = R.act(S, { t: 'policy', k, v: +e.target.value });
    if (no) toast(no, 'bad');
    news();
    held = false;
    draw(true);
  }
});
$('panel').addEventListener('pointerdown', point);
$('panel').addEventListener('pointermove', e => e.pointerType === 'mouse' && point(e));
$('panel').addEventListener('pointerdown', () => {
  held = true;
});
for (const x of ['pointerup', 'pointercancel'])
  addEventListener(x, () =>
    setTimeout(() => {
      held = false;
    }, 60),
  );
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.key === ' ' && e.target.tagName !== 'BUTTON' && $('veil').hidden) {
    e.preventDefault();
    GO.run();
  }
});
// The sheet covers part of the town on phones, so the camera looks a little further down
const cover = () => {
  const px = matchMedia('(max-width:860px)').matches ? $('side').offsetHeight : 0;
  document.body.style.setProperty('--sheet', px + 'px');
  view?.cover(Math.min(px, innerHeight * 0.56));
  if (S && !$('land').hidden) drawLand(R.country()); // the sheet has another height now
};
if (window.ResizeObserver) new ResizeObserver(cover).observe($('side'));
$('zin').onclick = () => view.zoom(0.75);
$('zout').onclick = () => view.zoom(1.33);
$('rot').onclick = () => view.turn(0.52);

// ---------- Cards and messages ----------
let back = 0;
function card(html) {
  back = speed;
  speed = 0;
  $('card').innerHTML = S.week ? worded(html) : html; // the first card belongs to both towns
  $('veil').hidden = false;
  $('card').focus();
}
function close() {
  $('veil').hidden = true;
}
/** said: words from the other town, which are ready */
function toast(t, tone = '', said = '') {
  const p = document.createElement('p');
  p.className = tone;
  p.textContent = said || worded(t);
  $('toast').append(p);
  while ($('toast').children.length > 2) $('toast').firstChild.remove();
  setTimeout(() => p.remove(), 6500);
}
function news() {
  const id = n => n.w + n.text,
    list = [];
  for (const n of S.news) {
    if (id(n) === seenNews) break;
    list.push(n);
  }
  if (S.news[0]) seenNews = id(S.news[0]);
  list
    .slice(0, 2)
    .reverse()
    .forEach(n => toast(n.text, n.tone));
}
const P = id => face(id, S.groups.find(g => g.id === id).trust);
function intro(old) {
  card(
    old
      ? `<h2>Welcome back</h2><p>${R.townName(S)} waited for you in year ${R.date(S.week).year}.</p>${btn('resume', '', 'Continue', 'class="main"')}${btn('fresh', '', 'Start a new town')}`
      : `<h2>${R.townName(S)} needs a leader</h2><p>You decide what gets paid for. The town builds itself. A campaign lasts 32 years. Every eight years you are judged, and you need half of the votes. An opponent waits for your mistakes. If you lose, the opponent governs, and you can win the town back.</p><h3>Which system?</h3><div class="acts">${[
          ['market', 'Capitalism', 'Firms are private. You tax, trade and build, and voters judge you.'],
          [
            'plan',
            'Communism',
            'The state owns every firm. You set prices, wages and targets, and a party congress judges you.',
          ],
        ]
          .map(([k, a, b]) => btn('side', k, `<b>${a}</b><small>${b}</small>`, on(ui.side === k)))
          .join(
            '',
          )}</div><h3>How many towns?</h3><div class="acts">${btn('towns', '1', '<b>One town</b><small>A port on the coast. Best for your first game</small>', on(!ui.two))}${btn('towns', '2', '<b>Two towns</b><small>A second town lies up the river, with timber, but without looms or a harbour</small>', on(ui.two))}</div><div id="second" ${ui.two ? '' : 'hidden'}><h3>Who runs the second town?</h3><div class="acts">${btn('begins', '1', '<b>A mayor</b><small>With a budget from you. You can step in at any time</small>', on(ui.mayor))}${btn('begins', '0', '<b>You</b><small>You run both towns from the first week</small>', on(!ui.mayor))}</div></div><h3>How often should crises come?</h3><div class="acts">${paces()}</div><h3>Stop the clock</h3><div class="acts">${halts()}</div><p class="hold"><b>${R.STARTS[S.start].name}.</b> ${R.STARTS[S.start].text}</p><h3>How to play</h3><div class="two">${P('themba')}<p><b>Tap a face</b> to hear what someone needs, why they lack it and what would help.</p>${P('karel')}<p><b>Order buildings.</b> You pay in four parts, and the town finds the site.</p>${P('jonah')}<p><b>Sign trade deals.</b> There is no timber here, and every partner wants something back.</p>${P('nandi')}<p><b>Watch for signs.</b> Partners, rivals, workers and the river will not wait for you. What worked last year may fail this year.</p></div>${btn('begin', '', 'Start', 'class="main"')}`,
  );
}
function offer() {
  card(
    `<h2>Maluwa offers timber</h2><p>The yard is nearly empty, and without timber nobody can build homes. Maluwa will ship it every month if you let its cloth in. Your tariff is ${S.policy.tariff}% now.</p><div class="two">${P('themba')}<p>“Timber means homes. We are five in two rooms.”</p>${P('amara')}<p>“Their cloth sells for less than our thread costs. If it lands here, the mill sends us home.”</p></div><div class="acts">${btn(
      'offer1',
      '',
      '<b>12 timber a month</b><small>Cut the cloth tariff to 30%</small>',
    )}${btn('offer2', '', '<b>20 timber a month</b><small>Cut the cloth tariff to 10%</small>')}${btn(
      'offer0',
      '',
      '<b>Not now</b><small>Look for another partner. Norrhaven also sells timber.</small>',
    )}</div>`,
  );
}
function question() {
  const [title, text, folk, opts] = JSON.parse(F.named(S, JSON.stringify(ASK[S.ask.id](S, R.PARTNERS, W.wanting(S).appliances))));
  card(
    `<h2>${title}</h2><p>${text}</p><div class="two">${folk
      .map(([id, q]) => `${P(id)}<p>“${q}”</p>`)
      .join('')}</div><div class="acts">${opts
      .map(([a, b], i) => btn('answer', i, `<b>${a}</b><small>${b}</small>`))
      .join('')}</div><p class="soft">You have ${num(S.money.state)} crowns.${
      S.hard && R.HARSH[S.ask.id] != null
        ? ` People remember ${S.hard === 1 ? 'one time' : S.hard + ' times'} you looked away. Doing it again will cost more trust.`
        : ''
    }</p>`,
  );
}
function review() {
  const voted = planned() ? 'If the congress met today, you would get' : 'If people voted today, you would get';
  const f = Object.values(S.year).reduce((a, b) => a + b, 0),
    g = S.groups.slice().sort((a, b) => a.trust - b.trust)[0],
    y = S.week / 48,
    w = R.worst(S, g)[0];
  card(
    `<h2>Year ${y} is over</h2><p>${
      f >= 0 ? `The town earned ${num(f)} more than it spent.` : `The town spent ${num(-f)} more than it earned.`
    } ${voted} ${R.votes(S)}%.</p><div class="two">${P(g.id)}<p><b>${who(g.id).name}</b> ${S.foe.power ? 'has the hardest life now' : 'trusts you least'}. ${w ? reason(w.parts[0], g) : ''}</p></div><p>${
      S.rival.life > R.approval(S)
        ? `Life is better in ${R.RIVAL} now, ${Math.round(S.rival.life)} against ${Math.round(R.approval(S))}.`
        : `Life is better here than in ${R.RIVAL}, ${Math.round(R.approval(S))} against ${Math.round(S.rival.life)}.`
    }</p>${
      S.vital
        ? `<p class="soft">${plural(S.vital.born, 'child was', 'children were')} born, ${plural(S.vital.formed, 'young couple')} found a home, and ${plural(S.vital.aged, 'old household')} died. ${
            S.vital.gone
              ? `${plural(S.vital.gone, 'grown child', 'grown children')} left for lack of a home or a job.`
              : ''
          }</p>`
        : ''
    }${btn('close', '', `Go on to year ${y + 1}`, 'class="main"')}${btn('look', '', 'Pause and look at the people')}`,
  );
}
/** Every vote of the campaign so far, and what comes next */
function record() {
  const o = S.over,
    list = S.past.map(
      p =>
        `<span>Term ${p.term}</span><div><i style="width:${p.votes}%;--c:${p.won ? '#4d7f35' : '#b8432f'}"></i></div><b>${p.votes}</b>`,
    );
  return `${S.past.length > 1 ? `<h3>Your votes so far</h3><div class="bars">${list.join('')}</div>` : ''}${
    o.rising
      ? ''
      : S.term >= R.TERMS
        ? '<p>Your 32 years are over. The children who were born in your first years now have children of their own.</p>'
        : o.won
          ? ''
          : o.foe
            ? `<p class="hold">${O.foe(S).name} stays in office, and you stay in opposition.</p>`
            : `<p class="hold">${O.foe(S).name} will govern now. You lead the opposition, and you can win the town back.</p>`
  }`;
}
const nextStep = () =>
  S.over.won
    ? S.over.foe
      ? 'Take office again'
      : 'Govern eight more years'
    : S.over.foe
      ? 'Stay in opposition'
      : 'Go into opposition';
function ending() {
  if (planned()) return endingPlan();
  const o = S.over,
    s = S.groups.slice().sort((a, b) => (o.foe ? a.trust - b.trust : b.trust - a.trust)),
    a = s[0],
    z = s[s.length - 1],
    wz = R.worst(S, z)[0];
  if (R.goesOn(S)) store.set(R.save(S));
  else store.clear();
  card(
    `<h2>${
      o.foe
        ? o.won
          ? `You win the town back with ${o.votes}%.`
          : `Not yet. You got ${o.votes}%.`
        : o.won
          ? `You stay. ${o.votes}% voted for you.`
          : `You lose the vote with ${o.votes}%.`
    }</h2><div class="two">${P(a.id)}<p><b>${who(a.id).name}</b> spoke for you. “${say(a, o.foe ? R.worst(S, a)[0] : null)}”</p>${P(z.id)}<p><b>${who(z.id).name}</b> spoke against you. “${say(z, o.foe ? null : wz)}”</p></div><p>The mill has ${S.mill.jobs} jobs left of 82. ${S.lots.filter(l => l.on > 1).length} new buildings stand, and ${
      S.folk.left ? `${S.folk.left} ${S.folk.left === 1 ? 'household has' : 'households have'} left` : 'nobody has left'
    }.${
      S.folk.dead ? ` The fever took ${S.folk.dead}.` : ''
    } The town has ${num(Math.max(0, S.money.state))} in cash and owes ${num(R.debt(S))}.${
      R.goesOn(S) && o.won && R.debt(S) > 5000 ? ' If you govern on, that debt is yours to repay.' : ''
    }</p>${record()}${
      R.goesOn(S)
        ? btn('onward', '', nextStep(), 'class="main"') + btn('fresh', '', 'Play a new town')
        : btn('fresh', '', 'Play a new town', 'class="main"')
    }${btn('look', '', 'Look around')}`,
  );
}

// ---------- The loop. Picture time drives the clock, the clock drives whole weeks. ----------
let signed = 0,
  ended = false,
  drawn = 0;
function loop(t) {
  requestAnimationFrame(loop);
  if (!view) return;
  const ms = Math.min(250, t - last || 16);
  last = t;
  let n = 0;
  if (speed && !S.over) {
    clock.speed = speed * (S.foe.power ? 3 : 1); // years in opposition pass faster
    n = clock.weeks(ms);
    try {
      while (n-- > 0 && speed) week();
    } catch (e) {
      speed = 0; // the state is still the one from before this week
      console.error(e);
      toast('Something went wrong in the rules, so the clock has stopped. Your last saved game is safe.', 'bad');
      draw(true);
    }
  }
  if (view.eye.out > 1.25) { // whoever zooms out beyond the town sees the country
    view.eye.out = 1;
    if (R.country() && ui.tab !== 'country') open({ tab: 'country', who: null });
  }
  if (dirty && t - drawn > 700) {
    drawn = t;
    draw();
  }
  view.frame(S, ms / 1000, speed && !S.over ? Math.min(3, 0.6 + speed * 0.4) : 0);
  place();
}
function endingPlan() {
  const o = S.over,
    s = S.groups.slice().sort((a, b) => (o.foe ? a.trust - b.trust : b.trust - a.trust)),
    a = s[0],
    z = s[s.length - 1];
  if (R.goesOn(S)) store.set(R.save(S));
  else store.clear();
  card(
    `<h2>${
      o.rising
        ? 'The square is full, and this time nobody goes home.'
        : o.foe
          ? o.won
            ? `The congress calls you back with ${o.votes}%.`
            : `Not yet. The congress gives you ${o.votes}%.`
          : o.won
            ? `You stay. The congress gives you ${o.votes}%.`
            : `The party replaces you. You got ${o.votes}%.`
    }</h2><p>${
      o.rising
        ? 'The people have ended your government themselves. The party says it never supported you.'
        : `The mood in the streets was ${R.streets(S)}, the mood in the party ${Math.round(S.party)}.`
    }</p><div class="two">${P(a.id)}<p><b>${who(a.id).name}</b> ${o.foe ? `wants you back. “${say(a, R.worst(S, a)[0])}”` : `trusts you most.${a.trust >= 45 ? ` “${say(a, null)}”` : ' It is not much.'}`}</p>${P(z.id)}<p><b>${who(z.id).name}</b> ${o.foe ? `would keep ${O.foe(S).name}. “${say(z, null)}”` : `trusts you least. “${say(z, R.worst(S, z)[0])}”`}</p></div><p>Everyone had work. ${
      S.queue.food > 0.1 || S.queue.cloth > 0.1 ? 'Not everyone found something to buy.' : 'The shops were full.'
    } ${S.lots.filter(l => l.on > 1).length} new buildings stand, and ${S.folk.left} households have left. The gap between rich and poor is ${pct(R.gini(S))} of 100. You carried out ${Object.keys(S.reforms).length} of 4 reforms.</p>${record()}${
      R.goesOn(S)
        ? btn('onward', '', nextStep(), 'class="main"') + btn('fresh', '', 'Play a new town')
        : btn('fresh', '', 'Play a new town', 'class="main"')
    }${btn('look', '', 'Look around')}`,
  );
}
function week() {
  R.step(S);
  dirty = true;
  for (const d of S.deals)
    if (d.ship === S.week) {
      view.sail();
      break;
    }
  if (S.week % 9 === 5) view.sail();
  view.refresh(S);
  news();
  elsewhere();
  const sg = R.signs(S).length;
  if (sg > signed && speed > 1) speed = 1;
  signed = sg;
  if (S.week % 8 === 0) store.set(R.save(S));
  if (ui.power && !S.foe.power) open({ tab: 'rival', who: null }); // called back before the vote
  ui.power = S.foe.power;
  if (S.over) {
    speed = 0;
    if (!ended) {
      ended = true;
      draw(true);
      ending();
    }
    return;
  }
  ended = false;
  if (S.week >= 7 && !S.asked && !planned() && !S.foe.power && S.local?.sea !== false) {
    S.asked = true;
    if (!S.deals.some(d => d.who === 'maluwa')) offer();
  } else if (S.week % 48 === 0) review();
  else if (S.ask && !S.foe.power) question();
  halt();
}
/** Stops the clock when something pressing is new, if the player wants that. The same matter does not stop it again within half a year. */
let pressing = { S: null, ids: [], at: {} };
function halt() {
  if (!halting()) return (pressing.S = null);
  const now = matters(S).filter(m => m.rank >= 60),
    fresh = pressing.S === S ? now.find(m => !pressing.ids.includes(m.id) && !(S.week - pressing.at[m.id] < 24) && !(ui.later[m.id] > S.week)) : null;
  pressing = { S, ids: now.map(m => m.id), at: pressing.S === S ? pressing.at : {} };
  if (!fresh || !speed) return;
  pressing.at[fresh.id] = S.week;
  speed = 0;
  if (ui.tab === 'today') ui.matter = fresh.id;
  toast(`The clock has stopped: ${fresh.title}. Press Play to go on.`, 'note');
  draw(true);
}
let drawnWays = '';
function place() {
  const taken = [];
  const w = $('stage').clientWidth,
    h = $('stage').clientHeight,
    roof = (w < 620 ? 66 : 8) + (R.country() ? 52 : 0), // under the numbers and the two buttons
    put = (e, p, dy) => {
      if (!p || p[0] < -40 || p[1] < -40 || p[0] > w + 40 || p[1] > h + 60) {
        e.style.display = 'none';
        return;
      }
      e.style.display = '';
      e.style.transform = `translate(${Math.round(p[0])}px,${Math.round(p[1] + dy)}px) translate(-50%,-100%)`;
    };
  for (const id in marks) {
    const b = view.spot[id];
    put(marks[id], marks[id].quiet ? null : view.screen(b.x, b.y + 3, b.z), 0);
    marks[id].style.zIndex = ui.who === id ? 3 : 1;
  }
  for (const [e, f] of tags) {
    const v = f();
    if (v) v[0] = worded(v[0]);
    if (!v) {
      e.style.display = 'none';
      continue;
    }
    if (e.textContent !== v[0]) {
      e.textContent = v[0];
      e.style.display = '';
      e.size = [e.offsetWidth, e.offsetHeight];
    }
    const p = view.screen(v[1], v[2], v[3]);
    if (p && e.className.startsWith('lens')) {
      e.classList.toggle('bad', !!v[4]);
      const [a, b] = e.size;
      if (p[0] < -20 || p[0] > w + 20 || p[1] < 0) {
        put(e, null, 0);
        continue;
      }
      p[1] = Math.max(p[1], b + roof);
      p[0] = Math.max(a / 2 + 6, Math.min(w - a / 2 - 6, p[0]));
      for (let i = 0; i < 6; i++) {
        const hit = taken.find(t => Math.abs(t[0] - p[0]) < (t[2] + a) / 2 + 4 && Math.abs(t[1] - p[1]) < Math.max(t[3], b) + 3);
        if (!hit) break;
        p[1] = hit[1] - hit[3] - 4 > b + roof ? hit[1] - hit[3] - 4 : hit[1] + b + 4;
      }
      taken.push([p[0], p[1], a, b]);
    }
    put(e, p, 0);
  }
  // Ways of goods, as lines from store to store
  const line = ({ from, to, n }) => {
    const a = town.lots[from],
      b = town.lots[to],
      p = view.screen(a.x, a.y + 1, a.z),
      q = view.screen(b.x, b.y + 1, b.z);
    if (!p || !q) return '';
    const r = v => Math.round(v);
    return `<path d="M${r(p[0])} ${r(p[1])}Q${r((p[0] + q[0]) / 2)} ${r(Math.min(p[1], q[1]) - 18)} ${r(q[0])} ${r(q[1])}" stroke-width="${Math.min(9, 2 + Math.sqrt(n) * 0.6).toFixed(1)}"/>`;
  };
  const html = ui.lens === 'goods' ? ways.map(line).join('') : '';
  if (html !== drawnWays) $('ways').innerHTML = drawnWays = html;
}
addEventListener('visibilitychange', () => {
  if (document.hidden && S && !S.over) store.set(R.save(S));
});
function boot(data) {
  let kept = data?.S || store.get();
  try { if (localStorage.getItem(HALT) == null) setHalt(!kept); } catch {} // new players begin with a clock that stops for important things. Whoever has a game keeps what they know.
  const fits = kept && kept.v === R.VERSION;
  setTimeout(async () => {
    try {
      await Core.ready;
    } catch (e) {
      console.error(e);
      $('wait').textContent = 'The rules of the game could not be loaded. Reload the page to try again.';
      return;
    }
    const search = globalThis.location?.search || '', wantGodot = choosePicture({ search, stored: readSetting(), canGodot: true }) === 'godot';
    let pictureNote = '';
    if (wantGodot && canUseGodot()) {
      try { ({ makeView } = await import('./godot.js')), (picture = 'new, in 3D'); } catch (e) {
        console.error(e);
        makeView = null;
        pictureNote = 'The new town picture could not be loaded, so the simple picture is shown. Reload the page to try the new picture again.';
      }
    }
    if (!makeView) {
      try { ({ makeView } = await import('./view.js')), (picture = 'simple'); } catch (e) {
        console.error(e);
        $('wait').textContent = 'The town picture could not be loaded. Reload the page to try again.';
        return;
      }
      if (!pictureNote && wantGodot) pictureNote = 'The 3D picture could not start, so the simple picture is shown.';
    }
    let good = fits;
    if (fits)
      try {
        if (kept.country) {
          const C = kept.country;
          kept = R.openCountry(C, C.towns.map(x => makeTown(x.seed)))[kept.at || 0];
        } else R.migrate(kept, makeTown(kept.seed));
        good = !kept.over || R.goesOn(kept);
      } catch (e) {
        console.error(e);
        R.alone();
        good = false;
      }
    const seed = good ? kept.seed : SEEDS[1],
      t = makeTown(seed);
    S = good ? kept : R.newGame(t, seed);
    start(S);
    draw(true);
    if (pictureNote) toast(pictureNote, 'bad');
    if (S.over) {
      ended = true;
      ending();
    } else intro(good && S.week > 0);
    requestAnimationFrame(loop);
  }, 30);
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ S: R.save(S) }));
hot?.ready ? hot.ready(boot) : boot(hot?.data);
window.commcap = {
  get S() {
    return S;
  },
  get view() {
    return view;
  },
  R,
  get picture() {
    return picture;
  },
  get speed() {
    return speed;
  },
  set speed(v) {
    speed = v;
    if (S) draw(true);
  },
  /** Goes on with another saved game, for example out of a report */
  load(game) {
    store.set(game);
    store.set = () => {}; // the game on the screen may not write over it on the way out
    location.reload();
  },
};
