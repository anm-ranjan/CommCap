// Trial: the Godot town shows the running game. Open trial3d.html, with ?seed=9 for another town and ?engine=path for another export.
// The page keeps the rules and decides who walks where, exactly as in the game. Godot only draws. See contract/WEB.md in the Godot folder.
import { watchEngine, unwatchEngine, loadEngineScript, uninstallPackedFetch } from './engine_loader.js';
import { makeTown, upRiver } from './town.js';
import { makeLife } from './life.js';
import * as Core from './core.js';
import { makeTraffic } from './traffic.js';
import { makeCamera } from './camera.js';
import { townOf, stateOf, movingOf } from './scene.js';
import { makeRatio, fixedRatio, fixedLevel } from './ratio.js';
import { makeCrowd, BLOCK_VERSION } from './crowd.js';

const $ = id => document.getElementById(id), q = new URLSearchParams(location.search), began = performance.now();
const base = q.get('engine') || './engine/town', seed = +(q.get('seed') || 9), WEEK = 4; // seconds for one week at normal speed
const say = t => { $('say').hidden = !t; $('say').textContent = t; };
const on = { pause: false, fast: false, many: false, built: false, night: false, face: false, sixRafts: false };
const show = { faces: null, face: 0 }, m = { times: [], state: 0, send: 0, sends: 0 };
const fixed = fixedRatio(location.search), fixedLvl = fixedLevel(location.search), measureMode = q.has('measure');
let hold = 0, tickNo = 0, panelPixels = 0, measurePixelRatio = 0;
const faceTile = document.createElement('canvas'), faceCtx = faceTile.getContext('2d');
const ratioCtl = makeRatio({ dpr: devicePixelRatio || 1, fixed, fixedLevel: fixedLvl, onChange: () => { size(); door.ratio = ratioCtl.ratio; door.level = ratioCtl.level; door.set_shadow_level?.(ratioCtl.shadowLevel); } });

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
  if (measureMode) return;
  const l = m.times.slice().sort((a, b) => a - b); if (l.length < 30) return;
  const size = performance.getEntriesByType('resource').filter(r => r.name.includes(base.split('/').pop() + '.')).reduce((a, r) => a + (r.encodedBodySize || r.decodedBodySize || 0), 0);
  const avg = ratioCtl.mean || mean(l);
  door.result = { fps: +(1000 / mean(l)).toFixed(1), slow: +l[Math.floor(l.length * 0.95)].toFixed(1), worst: +l.at(-1).toFixed(0), send: +(m.send / (m.sends || 1)).toFixed(2), people: m.people, start: m.start, size: +(size / 1048576).toFixed(1), draws: door.draws ?? null, apply: door.apply_ms ?? null, level: ratioCtl.level, shadow: ratioCtl.shadowLevel, ratio: +ratioCtl.ratio.toFixed(2), mean: +avg.toFixed(2), median: +ratioCtl.median.toFixed(2), pixels: `${$('town').width} x ${$('town').height}` };
  const r = door.result;
  $('info').textContent = `${r.fps} pictures a second\n95 of 100 within ${r.slow} ms, slowest ${r.worst} ms\n${r.people} people, ${r.draws ?? '?'} draw calls\nMoving them: ${r.send} ms${r.apply == null ? '' : ` (Godot ${r.apply} ms)`}\nStarted after ${r.start} s, ${r.size} MB loaded\nLevel ${r.level} (ratio ${r.ratio})${fixed || fixedLvl ? ' (fixed)' : ''}, mean ${r.mean} ms\n${r.pixels}`;
}

try {
  await Core.ready;
  let T = q.has('inland') ? upRiver(makeTown(seed)) : makeTown(seed); const S = Core.newGame(T, seed, 'calm', 'market'); for (let i = 0; i < 6; i++) Core.step(S);
  let life = makeLife(T), traffic = makeTraffic(T, life); life.sync(S); for (let i = 0; i < 400; i++) life.tick(0.05, 0);
  // With an export from before step 2 Godot still moves the camera itself, and the clear sheet has to go
  let camera = makeCamera(document.body, $('glass'), T, { tap() {} }); let seen = '';
  door.eye = camera.eye;
  const size = () => { camera.size(); const k = measurePixelRatio || ratioCtl.ratio, w = Math.round(camera.w * k), h = Math.round(camera.h * k) + panelPixels, c = $('town'); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; ratioCtl.resized(performance.now()); } c.style.height = panelPixels ? `${camera.h + panelPixels / k}px` : ''; };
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
  if (door.block_version !== BLOCK_VERSION) console.error(`Trial moving-block version mismatch: engine ${door.block_version}, page ${BLOCK_VERSION}`);
  const crowdCtl = makeCrowd();
  crowdCtl.reset(townOf(T));
  door.load_town(JSON.stringify(townOf(T)));
  door.ratio = ratioCtl.ratio; door.level = ratioCtl.level; door.set_shadow_level?.(ratioCtl.shadowLevel);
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
  let crowdDirty = true;
  const send = () => { const w = whole(); crowdCtl.setState(w); crowdDirty = true; door.set_state(JSON.stringify(w)); };
  window.trial = { on, m, cam: () => camera, T: () => T, traffic: () => traffic, send, useTown };
  function useTown(nextT) {
    camera.dispose();
    T = nextT; life = makeLife(T); traffic = makeTraffic(T, life);
    life.sync(S); for (let i = 0; i < 400; i++) life.tick(0.05, 0);
    camera = makeCamera(document.body, $('glass'), T, { tap() {} });
    crowdCtl.reset(townOf(T));
    door.load_town(JSON.stringify(townOf(T)));
    send(); camera.fit(T.lots.filter(b => S.lots[b.id].on), true); look(0);
  }
  // Six display-only rafts on the river for the measurement row (never part of a game state).
  const sixRafts = () => Array.from({ length: 6 }, (_, i) => {
    const z = 10 + i * 18, x = T.river[z], ry = Math.atan2(T.river[z + 1] - T.river[z - 1], 2);
    return { id: 9000 + i, x, y: 0, z, ry, load: 0.35 + i * 0.12 };
  });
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
    if (!measureMode) ratioCtl.frame(now);
    if (!m.start) m.start = +((now - began) / 1000).toFixed(1);
    m.times.push(gap); if (m.times.length > 600) m.times.shift();
    look(gap / 1000);
    const dt = Math.min(0.1, gap / 1000) * (on.pause ? 0 : on.fast ? 3 : 1); week += dt / WEEK;
    if (week >= 1 && hold !== 1) { week %= 1; Core.step(S); life.sync(S); send(); }
    tickNo++;
    if (hold !== 1 && ((dt && (hold === 0 || (hold === 2 && tickNo % 2 === 0))) || crowdDirty)) {
      if (dt) { life.tick(dt, 0); traffic.tick(shownNow(), dt); if (on.built) traffic.sail(); }
      const t = performance.now(), x = fill(movingOf(shownNow(), life, traffic)); remember(x.people, dt); const people = crowd(x.people);
      const block = crowdCtl.build({ ...x, people, ...(on.sixRafts ? { rafts: sixRafts() } : {}) }, { dt: Math.min(0.1, gap / 1000), speed: on.pause ? 0 : on.fast ? 3 : 1 });
      door.set_moving(block); crowdDirty = false; m.send += performance.now() - t; m.sends++; m.people = people.filter(p => p).length;
    }
    if (now - shown > 1000) { shown = now; measure(); }
  };
  requestAnimationFrame(frame);

  // ?measure: the measurement list from contract/measure, plus one row per quality level and the panel face.
  if (measureMode) {
    const wait = s => new Promise(ok => setTimeout(ok, s * 1000)), full = Math.min(2, devicePixelRatio || 1);
    let home = { ...camera.eye }, currentInland = false;
    const set = async o => {
      o = { built: true, many: true, shadows: true, msaa: null, level: full, hold: 0, near: false, qlevel: 0, facePanel: false, inland: false, nearWoods: false, sixRafts: false, ...o };
      if (o.inland !== currentInland) {
        useTown(o.inland ? upRiver(makeTown(seed)) : makeTown(seed));
        currentInland = o.inland; home = { ...camera.eye };
      }
      on.built = o.built; on.many = o.many; hold = o.hold; on.sixRafts = o.sixRafts;
      measurePixelRatio = o.level;
      if (o.qlevel) {
        const shadowFor = [1, 2, 3, 3, 3, 3][o.qlevel - 1], ratioFor = [full, full, full, 1.5, 1.25, 1][o.qlevel - 1];
        measurePixelRatio = ratioFor;
        door.set_shadow_level?.(shadowFor);
        door.level = o.qlevel; door.ratio = ratioFor;
      } else {
        door.set_shadow_level?.(1);
        door.set_shadows?.(o.shadows);
        door.level = 1;
      }
      door.set_msaa?.(o.msaa != null ? o.msaa : 2);
      panelPixels = o.facePanel ? Math.round(96 * Math.min(devicePixelRatio || 1, 2)) : 0;
      if (o.facePanel) {
        show.faces ??= (await (await fetch(q.get('faces') || './contract/faces.json')).json()).faces;
        door.copy_face = n => { if (faceTile.width !== n) faceTile.width = faceTile.height = n; faceCtx.drawImage($('town'), 0, $('town').height - n, n, n, 0, 0, n, n); };
        door.show_face(JSON.stringify({ ...show.faces[0], pixels: panelPixels, background: '#f0b7a4' }));
      } else { door.show_face(''); door.copy_face = null; }
      size();
      Object.assign(camera.eye, home); if (o.near) camera.eye.d = 22;
      if (o.nearWoods) { camera.eye.x = T.river[108] + 10; camera.eye.z = 108; camera.eye.d = 24; }
      camera.follow(0); look(0);
      send();
    };
    // Three older single-factor rows ('Edges not smoothed', 'Half resolution', 'People move every 2nd picture')
    // are left out so the 18 rows with the three inland rows still finish inside two minutes.
    const list = [
      ['Everything on', {}], ['No shadows', { shadows: false }],
      ['People stand still', { hold: 1 }], ['Fewer people', { many: false }],
      ['Town as at the start', { built: false }], ['Close to a street', { near: true }],
      ['All savings together', { shadows: false, msaa: 0, level: full / 2, hold: 1 }],
      ['Level 1 full picture', { qlevel: 1 }], ['Level 2 simpler shadows', { qlevel: 2 }], ['Level 3 spots only', { qlevel: 3 }],
      ['Level 4 ratio 1.5', { qlevel: 4 }], ['Level 5 ratio 1.25', { qlevel: 5 }], ['Level 6 ratio 1', { qlevel: 6 }],
      ['Face in the panel', { facePanel: true }], ['Everything on, again', {}],
      ['Inland town, everything built', { inland: true }], ['Inland town, close to the woods', { inland: true, nearWoods: true }], ['Inland town, six rafts', { inland: true, sixRafts: true }],
    ];
    const rows = [];
    const tableHtml = () => `<div style="font-weight:600;margin-bottom:4px">${door.measuredDone ? 'Done. Thank you! You can close the page.' : 'Measuring…'}</div><table style="border-collapse:collapse;background:#fbf7eef2;font-size:11px"><tr><th style="text-align:left;padding:2px 4px">Row</th><th style="padding:2px 4px">fps</th><th style="padding:2px 4px">Move</th><th style="padding:2px 4px">Godot</th><th style="padding:2px 4px">Draws</th><th style="padding:2px 4px">Tris</th><th style="padding:2px 4px">People</th></tr>${
      rows.map(x => `<tr><td style="padding:2px 4px">${x[0]}</td><td style="padding:2px 4px;text-align:right">${x[1]}</td><td style="padding:2px 4px;text-align:right">${x[2]}</td><td style="padding:2px 4px;text-align:right">${Number(x[3]).toFixed(2)}</td><td style="padding:2px 4px;text-align:right">${x[4]}</td><td style="padding:2px 4px;text-align:right">${x[6] ?? ''}</td><td style="padding:2px 4px;text-align:right">${x[5]}</td></tr>`).join('')
    }</table>`;
    $('bar').style.display = 'none'; $('info').hidden = false; $('info').style.whiteSpace = 'normal'; $('info').style.maxHeight = '85vh'; $('info').style.overflow = 'auto';
    await wait(3);
    for (const [name, o] of list) {
      await set(o); say(`Measuring ${rows.length + 1} of ${list.length}: ${name}`); await wait(1.5); reset(); await wait(4.5);
      const l = m.times.slice(), r = [name, +(1000 / mean(l)).toFixed(1), +(m.send / (m.sends || 1)).toFixed(1), door.apply_ms ?? 0, door.draws ?? 0, m.people, door.prims ?? 0];
      rows.push(r);
      $('info').innerHTML = tableHtml();
      fetch('./result?' + new URLSearchParams({ r: r.join('|') })).catch(() => {});
    }
    const gl = document.createElement('canvas').getContext('webgl2'), dbg = gl?.getExtension('WEBGL_debug_renderer_info');
    fetch('./result?' + new URLSearchParams({ done: [devicePixelRatio, innerWidth, innerHeight, dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : ''].join('|') })).catch(() => {});
    await set({}); door.measured = rows; door.measuredDone = true; $('info').innerHTML = tableHtml(); say('');
  }
} catch (e) { console.error(e); say('The trial did not start: ' + (e?.message || e)); door.error = String(e?.stack || e); }
