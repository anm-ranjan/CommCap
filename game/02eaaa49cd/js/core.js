// The way to the C++ rules. Everything that decides or lives runs in the core, and this file only passes the state in and out.
// JSON goes in and JSON comes out, so an answer is kept until the state changes again. Never call this for every picture drawn.
import make from '../core/commcap.mjs';
import * as Rules from './rules.js';
import { roadMap } from './town.js';

let core = null;
/** Resolves once the rules are loaded. Nothing below works before that. */
export const ready = make().then(m => (core = m));

/** A country of two towns, or null while there is only one. Both towns keep their own state object S for the screens. */
let both = null; // { C, S: [port, inland], of, glance }
const place = S => (both ? both.S.indexOf(S) : -1);
function talk(input) {
  const r = JSON.parse(core.ccall('commcap_run', 'string', ['string'], [JSON.stringify(input)]));
  if (r.error) throw new Error('The rules stopped: ' + r.error);
  return r;
}
/** What a town looks like to the screens. The treasury lies in the first town, and the page shows it in both. */
function view(C, i) {
  const S = { ...C.towns[i] },
    seat = C.towns[0];
  if (i) {
    const x = seat.money.state;
    S.money = { ...S.money, state: x, abroad: S.money.abroad - x };
    S.loans = seat.loans;
    if ('fx' in seat) S.fx = seat.fx;
  }
  return S;
}
function settle(C) {
  both.C = C;
  both.S.forEach((S, i) => become(S, view(C, i)));
}
/** The first trade offer is the only thing that the page itself notes in the state */
const remember = () => both.S.forEach((x, k) => x.asked && (both.C.towns[k].asked = true));
function ask(S, calls) {
  const i = place(S);
  if (i >= 0) {
    remember();
    const r = talk({ country: both.C, calls: calls.map(c => ({ town: i, ...c, ...(c.fn === 'step' && { fn: 'week' }) })) });
    return { ...r, state: r.country };
  }
  const r = JSON.parse(core.ccall('commcap_run', 'string', ['string'], [JSON.stringify({ state: S, calls })]));
  if (r.error) throw new Error('The rules stopped: ' + r.error);
  return r;
}
let seen = { S: null, answers: new Map() };
const keep = (S, r) => (place(S) >= 0 ? settle(r.state) : become(S, r.state));
/** The screens and the picture hold on to the state object, so its contents are replaced and the object stays */
function become(S, next) {
  for (const k in S) delete S[k];
  Object.assign(S, next);
  seen = { S, answers: new Map() };
}
function once(S, call) {
  if (seen.S !== S) seen = { S, answers: new Map() };
  const key = JSON.stringify(call);
  if (!seen.answers.has(key)) seen.answers.set(key, ask(S, [call]).results[0]);
  return seen.answers.get(key);
}
const town = S => once(S, { fn: 'look' }),
  at = (S, g) => S.groups.findIndex(x => x.id === g.id),
  single = x => x.group != null; // a household, not a group

/** Games from before the power station had a building: it gets its lot, unless cottages already stand there. Its coal lies at the harbour. */
function station(S, T) {
  const b = T.lots.find(b => b.kind === 'station');
  if (S.lots.length <= b.id && !b.over.some(id => S.lots[id].on || S.lots[id].rise)) {
    for (const id of b.over) S.lots[id].kind = 'taken';
    S.lots.push({ id: b.id, kind: 'station', d: b.district, on: S.power ? Math.max(1, S.week) : 0, low: b.y < 2.3, ...(S.power > 1 && { up: S.power - 1 }) });
    delete S.map; // the streets now lead there, too
  }
  if (!S.stores) return;
  const lies = S.stores.list.reduce((t, x) => t + (x.goods.coal || 0), 0),
    quay = S.lots.find(l => l.kind === 'harbour').id;
  if (lies >= S.goods.coal) return;
  let x = S.stores.list.find(x => x.lot === quay);
  if (!x) {
    S.stores.list.push((x = { lot: quay, goods: {} }));
    S.stores.list.sort((p, q) => p.lot - q.lot);
  }
  x.goods.coal = (x.goods.coal || 0) + S.goods.coal - lies;
}
/** Games from before new land could be opened get its plots, closed. Where houses already stand in the way of its street, there is none. */
function edge(S, T) {
  const list = T.lots.filter(b => b.land);
  if (!list.length || S.lots.length > list[0].id) return;
  for (const b of T.lots.slice(S.lots.length, list[0].id)) S.lots.push({ id: b.id, kind: 'taken', d: b.district, on: 0, low: b.y < 2.3 }); // no room for the power station
  const gives = T.lots.filter(b => b.gives),
    shut = gives.filter(b => S.lots[b.id].on || S.lots[b.id].rise).map(b => b.gives);
  for (const b of gives) if (!shut.includes(b.gives)) S.lots[b.id].kind = 'taken';
  for (const b of list) {
    const l = Rules.plotOf(b);
    if (shut.includes(b.land)) delete l.as;
    S.lots.push(l);
  }
  delete S.map; // the streets now lead there, too
}
/** Any saved or new game gets what it lacks, also the streets, the households and the stocks in their places */
export function migrate(S, T) {
  Rules.migrate(S);
  delete S.town;
  station(S, T);
  edge(S, T);
  if (!S.map?.lines) S.map = roadMap(T); // older games do not know the tram lines to new land
  if (!S.households) become(S, ask(S, [{ fn: 'split' }]).state);
  return S;
}
export const newGame = (T, seed, pace, side) => migrate(JSON.parse(JSON.stringify({ ...Rules.newGame(T, seed, pace, side), town: undefined })), T);
export const step = S => keep(S, ask(S, [{ fn: 'step' }]));
/** Back to a game with one town */
export const alone = () => (both = null);
/** Opens a saved country, or one that newCountry() has made. Returns its two towns. */
export function openCountry(C, towns) {
  both = null;
  C.towns.forEach((S, i) => migrate(S, towns[i]));
  both = { C, S: [{}, {}] };
  settle(talk({ country: C, calls: [] }).country);
  return both.S;
}
export function newCountry(towns, seeds, pace, side) {
  both = null;
  const C = { towns: towns.map((T, i) => newGame(T, seeds[i], pace, side)), link: { rng: (seeds[0] % 1000) + 1 } };
  for (const n of C.towns[1].news) n.text = n.text.replace('Port Selwa', 'Kestrel Ford');
  return openCountry(talk({ country: C, calls: [{ fn: 'do', town: 1, a: { t: 'name', v: 'Kestrel Ford' } }] }).country, towns);
}
/** Both towns, the way between them and what the buttons show, or null when there is one town */
export function country() {
  if (!both) return null;
  if (both.of !== both.C) Object.assign(both, { of: both.C, glance: talk({ country: both.C, calls: [{ fn: 'glance' }] }).results[0] });
  return { towns: both.S, link: both.C.link, mayors: both.C.mayors, glance: both.glance };
}
/** What is written to the saved game */
export function save(S) {
  if (place(S) < 0) return S;
  remember();
  return { v: S.v, seed: S.seed, at: place(S), country: both.C };
}
/** Null when it worked, or the reason why not. Then nothing has changed. */
export function act(S, a) {
  const r = ask(S, [{ fn: 'do', a, foe: false }]);
  if (r.results[0]) return r.results[0];
  keep(S, r);
  return null;
}

/** New land in a district: { left, open, why }. why: the reason why nobody starts a house there now */
export const land = (S, d) => once(S, { fn: 'land', d });

// ---------- Questions. x is one of the twelve groups or a single household. ----------
export const needs = (S, x) => (single(x) ? once(S, { fn: 'needs', house: x.id }) : town(S).needs[at(S, x)]);
export const worst = (S, x) =>
  needs(S, x)
    .list.filter(n => n.parts.length)
    .sort((a, b) => b.pain - a.pain);
export const remedies = (S, x) => once(S, single(x) ? { fn: 'remedies', house: x.id } : { fn: 'remedies', group: at(S, x) });
/** How much a building would lift the mood of a group. Not rounded, because it may help only a few of its households. */
export const lift = (S, g, plan, d) => once(S, { fn: 'lifts', plan, d: d || '' })[at(S, g)];
export const votes = S => town(S).votes;
export const streets = S => town(S).streets;
export const gini = S => town(S).gini;
export const share = (S, g) => town(S).share[g.id];
export const facts = S => town(S).facts;
export const failures = S => town(S).failures;
export const noRecall = S => town(S).noRecall;
export const wanting = S => town(S).wanting;
/** Carts on the road, and their work against their time: above 1 something stays where it is */
export const carts = S => ({ n: town(S).carts, strain: town(S).strain });
/** What every household lacks most and why, its minutes to work and its shop, by the number of the household */
export function lives(S) {
  const list = once(S, { fn: 'families' });
  return (list.by ??= new Map(list.map(x => [x.id, x])));
}
/** For tests: everything that does not add up */
export const mismatches = S => ask(S, [{ fn: 'mismatches' }]).results[0];
