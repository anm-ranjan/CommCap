// Screens and input. Asks the rules what is possible, tells the globe what to show.
import { createGame, act, sendAid, endTurn, movesOn, byId, landsOf, majorsOf, other, toward, wellbeing, unrestChange, earnings, setReform, odds, defenceOf, pickAlly, IND, RULES } from './rules.js';
import { chooseMove, chooseAid, chooseCourse } from './ai.js';
import { voice, portrait, mood, HEADLINES } from './stories.js';

const $ = id => document.getElementById(id), KEY = 'commcap-save-1';
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), pct = x => Math.round(x * 100) + '%';
const SIDE = { cap: 'capitalist bloc', com: 'communist bloc' }, cls = s => s || 'free';
const LABEL = { income: 'Income', equality: 'Equality', care: 'Health and housing', goods: 'Goods in shops', freedom: 'Freedom', safety: 'Safety' };
const wait = ms => new Promise(r => setTimeout(r, ms));
let G = null, data, map, globe = null, sel = null, war = false, busy = false, log = [], run = 0;

const info = id => data.territories.find(t => t.id === id), name = id => info(id).name;
const tell = (s, side) => { log.unshift({ s, side }); log = log.slice(0, 4); };
const note = s => { $('note').textContent = s || ''; };
const pack = () => (G ? { G, sel, log } : null);
const save = () => { try { G && !G.demo ? localStorage.setItem(KEY, JSON.stringify(pack())) : localStorage.removeItem(KEY); } catch { } };

function paint(instant) { G.lands.forEach(t => globe?.paint(t.id, t.owner, t.lean, instant)); }

function draw() {
  const me = G.human, b = G.blocs[me], e = earnings(G, me), cap = landsOf(G, 'cap').length, com = landsOf(G, 'com').length;
  const n = G.lands.length;
  $('track').innerHTML = `<b>${cap}</b>` + Array.from({ length: n }, (_, i) => `<i class="${i < cap ? 'cap' : i >= n - com ? 'com' : ''}"></i>`).join('') + `<b>${com}</b><span>${RULES.toWin} wins</span>`;
  $('track').setAttribute('aria-label', `Capitalist bloc ${cap} territories, communist bloc ${com}. ${RULES.toWin} wins.`);
  $('track').title = `${cap} capitalist, ${com} communist. ${RULES.toWin} wins.`;
  $('stats').innerHTML = [['Turn', G.turn, 'of ' + RULES.turns], ['Funds', b.funds, (e.funds < 0 ? '' : '+') + e.funds], ['Army', b.army, '+' + e.army], ['Actions', G.side === me ? G.actionsLeft : 0, '']].map(([k, v, s]) => `<div><dt>${k}</dt><dd>${v} <small>${s}</small></dd></div>`).join('');
  $('end').disabled = busy || !!G.over || G.side !== me;
  $('log').innerHTML = log.map(l => `<p class="${cls(l.side)}">${l.s}</p>`).join('');
  panel(); save();
}

const TEXT = {
  diplomacy: ['Send diplomats', m => (m.push ? `+${m.push} support for you` : `Back the opposition: +${m.unrest} unrest`)],
  trade: ['Offer a trade deal', m => `+${m.push} support, then +${m.perTurn} a turn for ${m.turns} turns. Changes daily life there.`],
  guard: ['Offer protection', m => `+${m.push} support, then +${m.perTurn} a turn. ${m.troops} troops stay and defend it.`],
  relief: ['Send relief', m => `Unrest down ${m.calm}. Improves the two worst parts of life.`],
};
function panel() {
  const t = byId(G, sel), d = info(sel), me = G.human, v = voice(t, d.resident), u = unrestChange(t), moves = movesOn(G, me, sel), mine = G.side === me && !busy;
  const lead = t.lean >= 0 ? 'cap' : 'com', L = Math.abs(t.lean);
  const status = t.major ? `Homeland of the ${SIDE[t.owner]}` : t.owner ? `${t.occupied ? 'Occupied by' : 'Member of'} the ${SIDE[t.owner]}` : 'Independent';
  const meter = t.owner
    ? `<div class="tug ${u > 0 || t.unrest > 60 ? 'com' : 'free'}" style="--side:${t.unrest > 60 ? '#d0662f' : '#e0a068'}">Unrest ${Math.round(t.unrest)} of 100<div class="bar one"><i style="left:0;width:${t.unrest}%"></i></div><div class="ends"><span>${u > .5 ? `Rising ${u.toFixed(0)} a turn` : u < -.5 && t.unrest > 0 ? `Falling ${(-u).toFixed(0)} a turn` : 'Steady'}</span><span>${t.major ? 'At 100 the bloc falls' : 'At 100 it breaks away'}</span></div></div>`
    : `<div class="tug ${lead}">${L < 1 ? 'Leans to neither side' : `${Math.round(L)} of 100 support for the ${SIDE[lead]}`}<div class="bar"><i style="${lead === 'cap' ? `right:50%` : `left:50%`};width:${L / 2}%"></i></div><div class="ends"><span>Joins capitalists</span><span>Joins communists</span></div></div>`;
  const act1 = m => {
    if (m.type === 'force') return forceHtml(t, m, mine);
    const [h, f] = TEXT[m.type]; return `<button data-act="${m.type}" ${m.blocked || !mine ? 'disabled' : ''}><span>${h}</span><span>${m.cost} funds</span><small>${m.blocked && G.side === me ? esc(m.blocked) : f(m)}</small></button>`;
  };
  const deals = ['cap', 'com'].flatMap(s => [t.deals[s] && `trade deal with the ${SIDE[s]}, ${t.deals[s].turns} turns left`, t.guards[s] && `${t.guards[s].troops} ${s === 'cap' ? 'capitalist' : 'communist'} troops stationed`]).filter(Boolean);
  $('panel').className = cls(t.owner);
  $('panel').innerHTML = `<div class="name"><button data-go="-1" aria-label="Previous territory">‹</button><div><h2>${esc(d.name)}</h2><p>${status}</p></div><button data-go="1" aria-label="Next territory">›</button></div>
  ${meter}${deals.length ? `<p class="hint">Now: ${deals.join('; ')}.</p>` : ''}
  <div class="who">${portrait(t)}<h3>${esc(d.resident.name)}<small>${d.resident.age}, ${esc(d.resident.job)}. ${v.mood[0].toUpperCase() + v.mood.slice(1)}.</small></h3><blockquote>“${esc(v.text)}”</blockquote></div>
  <div class="acts">${moves.map(act1).join('')}</div>
  <div class="life">${IND.map((k, i) => `<span>${LABEL[k]}</span><span class="b"><i class="${t.lives[i] < 40 ? 'low' : ''}" style="width:${t.lives[i]}%"></i><u style="left:${d.lives[i]}%"></u></span><b>${Math.round(t.lives[i])}</b>`).join('')}</div>
  <p class="hint">The dark line marks life at the start of the game. People here care most about ${top2(t)}.</p>
  <div class="course ${me}"><button id="reform" aria-pressed="${G.blocs[me].reform}" ${mine && !G.over ? '' : 'disabled'}>${G.blocs[me].reform ? 'Reforms on' : 'Reforms off'}</button><span>${me === 'cap' ? 'Public clinics and fairer taxes in all your territories.' : 'Open councils and small private shops in all your territories.'} Costs ${Math.round(RULES.reformCost * landsOf(G, me).length)} funds a turn.</span></div>`;
}
const top2 = t => IND.map((k, i) => [LABEL[k].toLowerCase(), t.values[i]]).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]).join(' and ');
function forceHtml(t, m, mine) {
  const dis = m.blocked || !mine, foe = other(G.human), ally = m.chance > 0 && pickAlly(G, t, foe);
  if (!war || dis) return `<button class="war" data-act="war" ${dis ? 'disabled' : ''}><span>Invade</span><span>${m.cost} funds</span><small>${m.blocked && G.side === G.human ? esc(m.blocked) : `${pct(m.chance)} risk that ${ally ? name(ally) : 'the other side'} joins the defence`}</small></button>`;
  return `<div class="sizes"><strong>Invade ${esc(name(t.id))}</strong><p class="hint">${pct(m.chance)} risk that it calls in ${ally ? name(ally) : 'the other side'}. If you lose to an alliance, it joins them. War raises unrest in your homelands and costs you support everywhere.</p>${m.sizes.map((z, i) => `<button class="war" data-act="force" data-size="${i}"><span>Send ${z.troops} troops</span><span></span><small>${pct(z.alone)} to win alone, ${pct(z.allied)} against full allied aid</small></button>`).join('')}<button data-act="peace">Call it off</button></div>`;
}

const WHY = { conquest: 'was conquered by', alliance: 'allied itself with', choice: 'chose to join' };
async function show(ev) {
  for (const e of ev) {
    const T = e.id && `<b>${esc(name(e.id))}</b>`, from = s => majorsOf(G, s)[0].id;
    const near = s => { const m = majorsOf(G, s), a = info(e.id); return m.map(x => [x.id, Math.hypot((((info(x.id).lon - a.lon + 540) % 360) - 180), info(x.id).lat - a.lat)]).sort((p, q) => p[1] - q[1])[0][0]; };
    if (e.e === 'move') {
      if (e.side !== G.human) { pickLand(e.id, false); globe?.focus(e.id); }
      if (e.type !== 'relief' && near(e.side) !== e.id) { const k = globe?.send(near(e.side), e.id, e.type, e.side); draw(); await k; }
      if (e.type !== 'force') tell({ diplomacy: `Diplomats of the ${SIDE[e.side]} worked in ${T}.`, trade: `${T} signed a trade deal with the ${SIDE[e.side]}.`, guard: `${T} accepted troops of the ${SIDE[e.side]}.`, relief: `The ${SIDE[e.side]} sent relief to ${T}.` }[e.type], e.side);
    } else if (e.e === 'attack') tell(`The ${SIDE[e.side]} attacked ${T} with ${e.troops} troops.${e.ally ? ` It called on ${name(e.ally)}.` : ' It called for help and nobody answered.'}`, e.side);
    else if (e.e === 'battle') {
      globe?.battle(e.id); if (e.aid && e.ally !== e.id) globe?.send(e.ally, e.id, 'guard', other(e.side));
      tell(`${e.won ? `${T} fell.` : `${T} held.`}${e.aid ? ` ${name(e.ally)} had sent ${e.aid} troops.` : e.refused ? ` ${name(e.ally)} stayed out.` : ''} The attackers lost ${e.lost}.`, e.won ? e.side : other(e.side)); draw(); if (globe) await wait(900);
    } else if (e.e === 'join') { tell(`${T} ${WHY[e.how]} the ${SIDE[e.side]}.`, e.side); paint(); globe?.focus(e.id); }
    else if (e.e === 'revolt') { tell(`${T} broke away from the ${SIDE[e.side]}.`); paint(); }
    else if (e.e === 'news') tell(HEADLINES[e.k].replace('{t}', T) + '.');
  }
  paint(); draw();
}

async function player(move) {
  if (busy || G.side !== G.human) return;
  const id = run; busy = true; war = false;
  const ev = act(G, move); if (G.pending) ev.push(...sendAid(G, chooseAid(G)));
  save(); await show(ev); if (id !== run) return;
  busy = false; draw(); if (G.over) finish();
}

async function opponent() {
  const id = run, gone = () => id !== run; busy = true; note(`The ${SIDE[G.side]} is moving…`); draw();
  if (G.pending) { await answer(); if (gone()) return; }
  if (G.side !== G.human) {
    chooseCourse(G);
    for (let m; (m = chooseMove(G));) {
      const ev = act(G, m); save(); await show(ev); if (gone()) return;
      if (G.pending) { await answer(); if (gone()) return; }
      await wait(650); if (gone()) return;
    }
    if (!G.over) { await show(endTurn(G)); if (gone()) return; }
  }
  busy = false; note(''); draw();
  if (G.over) finish(); else { note(`Your move. Turn ${G.turn}.`); setTimeout(() => { if (!gone() && !busy) note(''); }, 2200); }
}

/** The person's own major power is asked for help. */
function answer() {
  const id = run, p = G.pending, t = byId(G, p.id), opts = [...new Set([0, .35, .65, 1].map(f => Math.floor(p.max * f)))];
  return new Promise(done => {
    card(`<h2>${esc(name(p.id))} asks for your help</h2><p>The ${SIDE[p.side]} is invading with ${p.troops} troops. ${esc(name(p.id))} has ${defenceOf(t)} defenders and turns to ${esc(name(p.ally))}. ${t.owner ? 'It is one of yours.' : 'If it holds with your help, it joins you.'}</p>
    <div class="acts">${opts.map(n => `<button data-aid="${n}" class="${n ? 'war' : ''}"><span>${n ? `Send ${n} troops` : 'Stay out'}</span><span></span><small>${pct(1 - odds(p.troops, defenceOf(t) + n))} chance that it holds</small></button>`).join('')}</div>`);
    $('card').onclick = async e => { const b = e.target.closest('[data-aid]'); if (!b || id !== run) return; close(); const ev = sendAid(G, +b.dataset.aid); save(); await show(ev); done(); };
  });
}

let back = null;
function card(html) { if ($('veil').hidden) back = document.activeElement; $('card').innerHTML = html; $('card').onclick = null; $('veil').hidden = false; ['top', 'stage', 'panel'].forEach(i => ($(i).inert = true)); $('card').scrollTop = 0; $('card').focus(); }
function close() { $('card').textContent = ''; $('veil').hidden = true; ['top', 'stage', 'panel'].forEach(i => ($(i).inert = false)); back?.focus?.(); }

function finish() {
  const o = G.over, won = o.winner === G.human, w = SIDE[o.winner];
  const why = { majority: `The ${w} holds ${landsOf(G, o.winner).length} of ${G.lands.length} territories.`, homeland: `${o.id && name(o.id)} rose up against its own government, and the ${SIDE[other(o.winner)]} fell with it.`, time: `After ${RULES.turns} turns the ${w} holds more territories.`, lives: `Both blocs hold the same number of territories, but people live better in the ${w}.` }[o.why];
  const rows = G.lands.map(t => { const d = info(t.id), diff = t.lives.map((x, i) => x - d.lives[i]), hi = diff.indexOf(Math.max(...diff)), lo = diff.indexOf(Math.min(...diff)); return { t, d, net: wellbeing(t) - wellbeing(t, d.lives), hi, lo, diff }; }).sort((a, b) => b.net - a.net);
  const better = rows.filter(r => r.net > 1).length, worse = rows.filter(r => r.net < -1).length;
  card(`<h2>${won ? 'You won the world' : 'The other side won'}</h2><p>${why} Of the ${rows.length} people you met, ${better} live better than when you started and ${worse} live worse.</p><div class="row"><button class="main" id="again">Play again</button><button id="look">Look at the map</button></div>
  <ul class="ends-list">${rows.map(({ t, d, hi, lo, diff }) => `<li class="${cls(t.owner)}">${portrait(t)}<span><strong>${esc(d.resident.name)}</strong> in ${esc(d.name)} is ${mood(t)}. ${diff[hi] > 1 ? `Gained most: ${LABEL[IND[hi]].toLowerCase()} (+${Math.round(diff[hi])}). ` : ''}${diff[lo] < -1 ? `Lost most: ${LABEL[IND[lo]].toLowerCase()} (${Math.round(diff[lo])}).` : ''}</span></li>`).join('')}</ul>`);
  $('again').onclick = intro; $('look').onclick = () => { close(); note('This game is over.'); };
}

const ART = {
  cap: '<svg viewBox="0 0 320 130" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle cx="250" cy="44" r="24" fill="#fff6d8"/><path d="M0 130V84h34V58h30v72zM250 130V70h40v24h30v36z" fill="#d99518"/><path d="M78 130V46h40v84zM206 130V62h36v68z" fill="#fff0c4"/><path d="M98 130V46h20v84zM224 130V62h18v68z" fill="#e9cf8d"/><path d="M130 130V16h34v114z" fill="#446a70"/><path d="M147 130V16h17v114z" fill="#2e4f54"/><path d="M172 130v-22h26v22z" fill="#8a5a2b"/><path d="M169 108l16-12 16 12z" fill="#6d3f1a"/></svg>',
  com: '<svg viewBox="0 0 320 130" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle cx="70" cy="40" r="24" fill="#f6c9c0"/><path d="M0 130V92h320v38z" fill="#8f1d33"/>' + [14, 74, 194, 254].map(x => `<path d="M${x} 130V56h48v74z" fill="#f0d9d3"/><path d="M${x + 28} 130V56h20v74z" fill="#d9b5ad"/><path d="M${x - 2} 56h52v-6h-52z" fill="#6f1326"/>` + [66, 84, 102].map(y => `<path d="M${x + 6} ${y}h7v9h-7zM${x + 18} ${y}h7v9h-7z" fill="#8f1d33"/>`).join('')).join('') + '<path d="M150 130v-14h20v14zM156 116l2-94h4l2 94z" fill="#fff3ea"/></svg>',
};
function intro() {
  run++; busy = false; note('');
  card(`<h2>Which side do you lead?</h2>
  <div class="sides"><button class="cap" id="pick-cap">${ART.cap}<strong>Capitalist bloc</strong><span>Full shops, rising wages and open debate. Many are left behind, and care costs money.</span></button>
  <button class="com" id="pick-com">${ART.com}<strong>Communist bloc</strong><span>Homes, doctors and fair shares for all. Shelves run empty, and critics go quiet.</span></button></div>
  <ul class="how"><li>Hold ${RULES.toWin} of 15 territories to win, or lead after ${RULES.turns} turns.</li><li>You have ${RULES.actions} actions a turn. Persuade, make deals or invade. An invaded territory may call in a homeland of the other side.</li><li>People judge you by how your own citizens live. If they suffer too long, they break away.</li></ul>`);
  for (const s of ['cap', 'com']) $('pick-' + s).onclick = () => start(s);
}
function start(side) {
  G = createGame(data, map.borders, { human: side, seed: (Math.random() * 2 ** 31) | 0 }); log = []; war = false; busy = false;
  sel = side === 'cap' ? 'isquera' : 'halvorn'; close(); paint(true); globe?.select(sel); globe?.focus(sel); draw(); note('Drag the globe and tap a territory.'); setTimeout(() => { if (!busy) note(''); }, 5000);
}
function pickLand(id, move = true) { if (!G) return; sel = id; war = false; globe?.select(id); if (move) globe?.focus(id); panel(); $('panel').scrollTop = 0; }

$('panel').onclick = e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.go) { const l = G.lands, i = l.findIndex(t => t.id === sel); pickLand(l[(i + +b.dataset.go + l.length) % l.length].id); $('panel').querySelector(`[data-go="${b.dataset.go}"]`).focus(); }
  else if (b.id === 'reform') { setReform(G, G.human, !G.blocs[G.human].reform); draw(); $('reform').focus(); }
  else if (b.dataset.act === 'war' || b.dataset.act === 'peace') { war = b.dataset.act === 'war'; panel(); }
  else if (b.dataset.act) player({ type: b.dataset.act, id: sel, size: +(b.dataset.size || 0) });
};
$('end').onclick = async () => { if (busy || G.side !== G.human) return; busy = true; const id = run; await show(endTurn(G)); if (id !== run) return; if (G.over) { busy = false; draw(); finish(); } else opponent(); };
$('zin').onclick = () => globe?.zoom(.85); $('zout').onclick = () => globe?.zoom(1.18);

async function boot(kept) {
  try {
    const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
    [data, map] = await Promise.all([get('data/territories.json'), get('data/cells.json')]);
  } catch (e) { console.error(e); note('The map data could not be loaded. Reload the page to try again.'); return; }
  try { const { createGlobe } = await import('./globe.js'); globe = createGlobe($('stage'), data.territories, map, id => pickLand(id, false)); }
  catch (e) { console.error(e); }
  if (!kept?.G) try { kept = JSON.parse(localStorage.getItem(KEY)); } catch { }
  if (kept?.G?.version === 1 && kept.G.lands.every(t => data.territories.some(d => d.id === t.id))) {
    ({ G, sel, log } = kept); note(''); paint(true); globe?.select(sel); globe?.focus(sel); draw();
    if (G.over) finish(); else if (G.side !== G.human) opponent();
  } else {
    G = createGame(data, map.borders, {}); G.demo = 1; sel = 'isquera'; paint(true); globe?.select(sel); globe?.focus(sel); draw(); intro();
  }
  if (!globe) note('3D graphics are not available here. Use the arrows beside the name to play.');
  window.claude?.hot?.snapshot?.(() => (G?.demo ? null : pack()));
}
const hot = window.claude?.hot;
hot?.ready ? hot.ready(boot) : boot(hot?.data);
