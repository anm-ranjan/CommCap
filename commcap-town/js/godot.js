// The town drawn by Godot: the same functions as makeView() in view.js. The page decides where everything is, Godot only draws it.
// The link is described in contract/WEB.md and contract/STEP2.md in the Godot folder on Jarvis.
import { siteOf } from './rules.js';
import { makeLife } from './life.js';
import { makeTraffic } from './traffic.js';
import { makeCamera, makeLooks } from './camera.js';
import { townOf, stateOf, movingOf } from './scene.js';

/** Height of a building for a tap: the first size, and what each level adds. Without chimneys. */
const HIGH = { cottage: [1.7, 0], shop: [1.9, 0], flats: [2.3, 1.54], clinic: [1.6, 0.84], school: [1.6, 0.8], vocational: [1.9, 0], hall: [2.7, 0.8], mill: [2.9, 0], kiln: [2.4, 0], harbour: [2.5, 0], works: [2.5, 0], station: [2.6, 0], farm: [0.5, 0], park: [0.8, 0] };

let running = null; // one engine for the whole page, also when another town is loaded
/** Starts Godot once. Gives its canvas and the functions Godot has filled in. */
export function engine(base, say, before) {
  return (running ??= (async () => {
    const door = (window.CommCap3D = {}), ready = new Promise(ok => (door.ready = ok)), canvas = document.createElement('canvas');
    canvas.id = 'godot'; // the engine finds its canvas by this name
    before(canvas);
    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = base + '.js'; s.onload = ok; s.onerror = () => no(new Error('Cannot load ' + s.src)); document.head.append(s); });
    const it = new window.Engine({ executable: base, canvas, canvasResizePolicy: 0, focusCanvas: false, args: [], gdextensionLibs: [], unloadAfterInit: false });
    await it.startGame({ onProgress: now => say(`Loading the town… ${(now / 1048576).toFixed(0)} MB`) });
    await ready;
    return { canvas, door };
  })().catch(e => { running = null; throw e; }));
}

/** The building that a look through the picture meets first. shown: is there anything on this lot? */
export function hit(town, from, dir, shown) {
  let best = null, near = 1e9;
  for (const b of town.lots) {
    const l = shown(b.id);
    if (!l) continue;
    // Turn the ray into the directions of the lot, and cut it with the box
    const x = from[0] - b.x, z = from[2] - b.z, [first, more] = HIGH[l.kind] || [2, 0];
    const at = [x * b.ux + z * b.uz, from[1], -x * b.uz + z * b.ux], to = [dir[0] * b.ux + dir[2] * b.uz, dir[1], -dir[0] * b.uz + dir[2] * b.ux];
    const low = [-b.w / 2, b.lo - 0.3, -b.d / 2], high = [b.w / 2, b.y + first + more * (l.up || 0), b.d / 2];
    let t0 = 0, t1 = 1e9;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(to[i]) < 1e-9) { if (at[i] < low[i] || at[i] > high[i]) t1 = -1; continue; }
      const a = (low[i] - at[i]) / to[i], c = (high[i] - at[i]) / to[i];
      t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c));
    }
    if (t0 <= t1 && t0 < near) { near = t0; best = b; }
  }
  return best;
}

export function makeView(host, town, on, base = '../godot/web/town') {
  const life = makeLife(town), traffic = makeTraffic(town, life);
  // Fingers land on a clear sheet over the canvas, so that Godot never hears them
  const glass = document.createElement('div'), note = document.createElement('p');
  glass.style.cssText = 'position:absolute;inset:0;touch-action:none;cursor:grab';
  note.style.cssText = 'position:absolute;left:50%;top:45%;transform:translate(-50%,-50%);margin:0;padding:8px 12px;border-radius:10px;background:#fbf7ee;color:#35302e;pointer-events:none';
  note.setAttribute('role', 'status'); note.hidden = true;
  host.prepend(glass); host.append(note);
  const say = t => { note.hidden = !t; note.textContent = t; };
  let canvas = null, door = null, gone = false, now = null, paint = null, sent = '', seen = '', pace = null, sites = new Set();
  const shown = id => { const l = now?.lots[id]; return l && (l.on || l.rise || l.kind === 'park' || sites.has(id)) ? l : null; };
  const camera = makeCamera(host, glass, town, { tap: (x, y) => on.pick(hit(town, camera.from, camera.ray(x, y), shown)) });

  function size() {
    if (!camera.size() || !canvas) return;
    const k = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(camera.w * k), h = Math.round(camera.h * k);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    canvas.style.cssText = `position:absolute;left:0;top:0;width:${camera.w}px;height:${camera.h}px;display:block;outline:none`;
  }
  const place = c => { canvas = c; host.prepend(c); size(); };
  const watch = new ResizeObserver(size);
  watch.observe(host);

  engine(base, say, place).then(x => {
    if (gone) return;
    if (canvas !== x.canvas) place(x.canvas); // the engine was running already, with another town
    door = x.door;
    door.load_town(JSON.stringify(townOf(town)));
    if (now) refresh(now);
    if (paint) door.set_tint?.(JSON.stringify(paint));
    look(); say('');
  }).catch(e => { console.error(e); if (!gone) say('The 3D town could not be loaded.'); });

  /** Tells Godot where the camera stands, when that has changed */
  function look() {
    const v = [...camera.from, ...camera.to, camera.fov, camera.pad / 2 / (camera.h || 1)], key = v.join();
    if (key === seen || !door) return;
    seen = key; door.set_camera?.(...v);
  }
  /** What changes from week to week. Godot hears of it only when something really is different. */
  function refresh(S) {
    now = S; sites = new Set(S.projects.map(p => siteOf(S, p))); life.sync(S);
    if (!door) return;
    const all = stateOf(town, S, life, traffic), { people, carts, boats, trams, cars, ships, week, ...rest } = all, key = JSON.stringify(rest);
    if (key === sent) return;
    sent = key; door.set_state(JSON.stringify(all));
  }
  /** dt in seconds of picture time, run is 0 when paused */
  function frame(S, dt, run) {
    const k = dt * run;
    camera.follow(dt); look();
    if (k) { life.tick(k, 0); traffic.tick(S, k); } // Godot raises the ferries itself at high water
    if (!door) return;
    if (run !== pace) door.set_speed((pace = run));
    if (k) door.set_moving(JSON.stringify(movingOf(S, life, traffic)));
  }
  return {
    tint: list => { paint = list; door?.set_tint?.(list ? JSON.stringify(list) : ''); },
    whole: at => camera.fit(town.lots.filter(b => now?.lots[b.id].on && !now.lots[b.id].rise), at),
    cover: px => { camera.pad = px; },
    frame, refresh, sail: traffic.sail, screen: camera.screen, spot: traffic.spot, eye: camera.eye, size, zoom: camera.zoom, turn: camera.turn, ...makeLooks(town, traffic.spot, camera),
    dispose: () => { gone = true; watch.disconnect(); camera.dispose(); glass.remove(); note.remove(); canvas?.remove(); },
  };
}
