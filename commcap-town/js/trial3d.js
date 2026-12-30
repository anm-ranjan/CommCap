// Trial: the Godot town shows the running game. Open trial3d.html, with ?seed=9 for another town and ?engine=path for another export.
// The page keeps the rules and decides who walks where, exactly as in the game. Godot only draws. See contract/WEB.md in the Godot folder.
import { watchEngine, unwatchEngine, loadEngineScript, uninstallPackedFetch } from './engine_loader.js';
import { makeTown } from './town.js';
import { makeLife } from './life.js';
import * as Core from './core.js';
import { makeTraffic } from './traffic.js';
import { makeCamera } from './camera.js';
import { townOf, stateOf, movingOf } from './scene.js';
import { makeRatio, fixedRatio } from './ratio.js';

const $ = id => document.getElementById(id), q = new URLSearchParams(location.search), began = performance.now();
const base = q.get('engine') || './engine/town', seed = +(q.get('seed') || 9), WEEK = 4; // seconds for one week at normal speed
const say = t => { $('say').hidden = !t; $('say').textContent = t; };
const on = { pause: false, fast: false, many: false, built: false, night: false, face: false };
const show = { faces: null, face: 0 }, m = { times: [], state: 0, send: 0, sends: 0 };
const fixed = fixedRatio(location.search);
const ratioCtl = makeRatio({ dpr: devicePixelRatio || 1, fixed, onChange: () => size() });

/** The door between the page and Godot. The page makes the object, Godot fills in its functions and then calls ready(). */
const door = (window.CommCap3D = {});
const ready = new Promise(ok => (door.ready = ok));

function script(src) {
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Cannot load ' + src)); document.head.append(s); });
}
/** More people than the town has, to test the load: the same walkers again, each where it was some seconds ago, so that everybody keeps to the street */
const past = [], LATER = 3; // seconds between a walker and its copy
let ran = 0;
function remember(people, dt) {
  ran += dt; past.push([ran, people]);
  while (past.length > 1 && past[0][0] < ran - LATER * 3) past.shift();
}
function crowd(people) {
  if (!on.many || !people.length) return people;
  const out = people.slice(0, 150);
  for (let n = 1; out.length < 150 && n <= 3; n++) {
    const old = (past.find(p => p[0] >= ran - LATER * n) || [0, people])[1];
    for (const p of old) if (out.length < 150) out.push({ ...p, id: p.id + 200000 * n });
  }
  return out;
}
const mean = l => l.reduce((a, b) => a + b, 0) / (l.length || 1);
function measure() {
  const l = m.times.slice().sort((a, b) => a - b); if (l.length < 30) return;
  const size = performance.getEntriesByType('resource').filter(r => r.name.includes(base.split('/').pop() + '.')).reduce((a, r) => a + (r.encodedBodySize || r.decodedBodySize || 0), 0);
  const avg = ratioCtl.mean || mean(l);
  door.result = { fps: +(1000 / mean(l)).toFixed(1), slow: +l[Math.floor(l.length * 0.95)].toFixed(1), worst: +l.at(-1).toFixed(0), send: +(m.send / (m.sends || 1)).toFixed(2), people: m.people, start: m.start, size: +(size / 1048576).toFixed(1), draws: door.draws ?? null, apply: door.apply_ms ?? null, ratio: +ratioCtl.ratio.toFixed(2), mean: +avg.toFixed(2), median: +ratioCtl.median.toFixed(2), pixels: `${$('town').width} x ${$('town').height}` };
  const r = door.result;
  $('info').textContent = `${r.fps} pictures a second\n95 of 100 within ${r.slow} ms, slowest ${r.worst} ms\n${r.people} people, ${r.draws ?? '?'} draw calls\nMoving them: ${r.send} ms${r.apply == null ? '' : ` (Godot ${r.apply} ms)`}\nStarted after ${r.start} s, ${r.size} MB loaded\nLevel ${r.ratio}${fixed ? ' (fixed)' : ''}, mean ${r.mean} ms\n${r.pixels}`;
}

try {
  await Core.ready;
  const T = makeTown(seed), S = Core.newGame(T, seed, 'calm', 'market'); for (let i = 0; i < 6; i++) Core.step(S);
  const life = makeLife(T), traffic = makeTraffic(T, life); life.sync(S); for (let i = 0; i < 400; i++) life.tick(0.05, 0);
  // With an export from before step 2 Godot still moves the camera itself, and the clear sheet has to go
  const camera = makeCamera(document.body, $('glass'), T, { tap() {} }); let seen = '';
  const size = () => { camera.size(); const k = ratioCtl.ratio, w = Math.round(camera.w * k), h = Math.round(camera.h * k), c = $('town'); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; ratioCtl.resized(performance.now()); } };
  size(); addEventListener('resize', size);
  document.addEventListener('visibilitychange', () => ratioCtl.setActive(!document.hidden, performance.now()));
  const look = dt => { camera.follow(dt); const v = [...camera.from, ...camera.to, camera.fov, 0], key = v.join(); if (key !== seen) { seen = key; door.set_camera?.(...v); } };
  watchEngine(base, { onProgress: (now, all) => say(`Loading the town… ${(now / 1048576).toFixed(1)}${all ? ' of ' + (all / 1048576).toFixed(1) : ''} MB`) });
  try {
    await loadEngineScript(base);
    const engine = new window.Engine({ executable: base, canvas: $('town'), canvasResizePolicy: 0, focusCanvas: false, args: ['--audio-driver', 'Dummy'], gdextensionLibs: [], unloadAfterInit: false });
    await engine.startGame();
    await ready;
  } finally { unwatchEngine(); uninstallPackedFetch(); }
  if (!door.set_camera) $('glass').remove();
  door.load_town(JSON.stringify(townOf(T)));
  // Everything there can be: trams on every line, 16 cars, a ship and a crowd with boards
  const lots = () => ({ ...S, tram: true, bridge: { ...S.bridge, open: true, shut: 0 }, lines: Object.fromEntries(Object.keys(T.land).map(d => [d, 1])), life: { ...S.life, drive: 0.4 }, strike: { at: 'mill' }, over2: 9 });
  const shownNow = () => (on.built ? lots() : S);
  /** Fills every tram, to test the load */
  const fill = x => { if (on.built) x.trams.forEach((t, i) => { while (t.riders.length < 8) t.riders.push({ id: 900000 + i * 8 + t.riders.length, job: ['mill', 'farm', 'port', 'shop'][t.riders.length % 4], kid: false }); }); return x; };
  const whole = () => {
    let x = fill(stateOf(T, shownNow(), life, traffic));
    // Not a real game: every site is built, to test the load of a full town
    if (on.built) x = { ...x, lots: x.lots.map(l => ({ ...l, built: true, site: null })), bridge: { built: 1, broken: false }, land: Object.fromEntries(Object.keys(x.land).map(d => [d, 1])) };
    x.people = crowd(x.people); return x;
  };
  const send = () => door.set_state(JSON.stringify(whole()));
  send(); camera.fit(T.lots.filter(b => S.lots[b.id].on), true); look(0); door.set_speed(1);
  ratioCtl.reset(performance.now());
  say(''); $('info').hidden = $('bar').hidden = false;
  const reset = () => { m.times.length = m.send = m.sends = 0; ratioCtl.reset(performance.now()); };
  $('bar').addEventListener('click', async e => {
    const b = e.target.closest('button'), k = b?.dataset.k; if (!k) return;
    if (k === 'reset') return reset();
    if (k === 'face') {
      show.faces ??= (await (await fetch(q.get('faces') || './contract/faces.json')).json()).faces;
      on.face = show.face < show.faces.length; door.show_face(on.face ? JSON.stringify(show.faces[show.face++]) : ''); if (!on.face) show.face = 0;
    } else on[k] = !on[k];
    b.setAttribute('aria-pressed', on[k]);
    door.set_speed(on.pause ? 0 : on.fast ? 3 : 1); door.set_night(on.night ? 1 : 0);
    if (k !== 'face') { send(); reset(); }
  });
  let last = performance.now(), week = 0, shown = 0;
  const frame = now => {
    const gap = now - last; last = now; requestAnimationFrame(frame);
    if (document.hidden || gap > 2000) return; // the page was in the background
    ratioCtl.frame(now);
    if (!m.start) m.start = +((now - began) / 1000).toFixed(1);
    m.times.push(gap); if (m.times.length > 600) m.times.shift();
    look(gap / 1000);
    const dt = Math.min(0.1, gap / 1000) * (on.pause ? 0 : on.fast ? 3 : 1); week += dt / WEEK;
    if (week >= 1) { week %= 1; Core.step(S); life.sync(S); send(); }
    if (dt) {
      life.tick(dt, 0); traffic.tick(shownNow(), dt); if (on.built) traffic.sail(); const t = performance.now(), x = fill(movingOf(shownNow(), life, traffic)); remember(x.people, dt); const people = crowd(x.people);
      door.set_moving(JSON.stringify({ ...x, people })); m.send += performance.now() - t; m.sends++; m.people = people.filter(p => p).length;
    }
    if (now - shown > 1000) { shown = now; measure(); }
  };
  requestAnimationFrame(frame);
} catch (e) { console.error(e); say('The trial did not start: ' + (e?.message || e)); door.error = String(e?.stack || e); }
