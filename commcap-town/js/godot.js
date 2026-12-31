// The town drawn by Godot: the same functions as makeView() in view.js. The page decides where everything is, Godot only draws it.
// The link is described in contract/WEB.md and contract/STEP2.md in the Godot folder on Jarvis.
import { faceOf } from './faces.js';
import { linked, siteOf } from './rules.js';
import { makeLife } from './life.js';
import { makeTraffic } from './traffic.js';
import { makeCamera, makeLooks } from './camera.js';
import { townOf, stateOf, movingOf } from './scene.js';
import { makeRatio, fixedRatio, fixedLevel } from './ratio.js';
import { makeCrowd, BLOCK_VERSION } from './crowd.js';
import { installPackedFetch, watchEngine, unwatchEngine, loadEngineScript, uninstallPackedFetch, engineDownloadState } from './engine_loader.js';

/** Height of a building for a tap: the first size, and what each level adds. Without chimneys. */
const HIGH = { cottage: [1.7, 0], shop: [1.9, 0], flats: [2.3, 1.54], clinic: [1.6, 0.84], school: [1.6, 0.8], vocational: [1.9, 0], hall: [2.7, 0.8], mill: [2.9, 0], kiln: [2.4, 0], harbour: [2.5, 0], works: [2.5, 0], station: [2.6, 0], farm: [0.5, 0], park: [0.8, 0] };

let starting = null, tell = null; // the canvas of the engine, also while it still starts, and who shows how far it is
let running = null; // one engine for the whole page, also when another town is loaded
let sharedRatio = null, ratioTarget = null; // the level and its history survive a town change (turnTo -> start)
let contextLost = null, guardInstalled = false;
const STALL_TIMEOUT = 20000, ENGINE_START_TIMEOUT = 45000; // download only times out after 20 s without a new byte

/** Starts Godot once. Gives its canvas and the functions Godot has filled in. */
export function engine(base, say, before) {
  return (running ??= (async () => {
    const door = (window.CommCap3D = {}), ready = new Promise(ok => (door.ready = ok)), canvas = document.createElement('canvas');
    canvas.id = 'godot'; // the engine finds its canvas by this name
    // Capture on window runs before Godot's own canvas listener, so its alert() never fires.
    window.addEventListener('webglcontextlost', ev => {
      if (ev.target !== canvas) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      contextLost?.();
    }, true);
    if (!guardInstalled) {
      guardInstalled = true;
      window.alert = msg => { window.__lastEngineAlert = String(msg); }; // no engine alert boxes; page never uses alert()
    }
    starting = canvas; before(canvas);
    installPackedFetch();
    let failLoad, timer;
    const failed = new Promise((_, no) => { failLoad = no; });
    // Godot's loader never rejects startGame() on a failed download; route loader rejections into our race instead.
    const onRej = ev => { ev.preventDefault(); failLoad(ev.reason instanceof Error ? ev.reason : new Error(String(ev.reason || 'Engine start failed'))); };
    window.addEventListener('unhandledrejection', onRej);
    watchEngine(base, {
      onProgress: (loaded, total) => (tell || say)(total ? `Loading the town… ${(loaded / 1048576).toFixed(1)} of ${(total / 1048576).toFixed(1)} MB` : `Loading the town… ${(loaded / 1048576).toFixed(1)} MB`),
      onError: err => failLoad(err),
    });
    let downloadsDoneAt = 0;
    timer = setInterval(() => {
      const st = engineDownloadState(), now = performance.now();
      if (st.pending > 0) {
        downloadsDoneAt = 0;
        if (now - st.lastByte > STALL_TIMEOUT) failLoad(new Error('The download of the 3D town stopped: no data for 20 s'));
      } else if (!downloadsDoneAt) downloadsDoneAt = now;
      else if (now - downloadsDoneAt > ENGINE_START_TIMEOUT) failLoad(new Error('The 3D engine did not start after the download'));
    }, 500);
    try {
      await loadEngineScript(base);
      const it = new window.Engine({ executable: base, canvas, canvasResizePolicy: 0, focusCanvas: false, args: ['--audio-driver', 'Dummy'], gdextensionLibs: [], unloadAfterInit: false });
      await Promise.race([
        (async () => { await it.startGame(); await ready; })(),
        failed,
      ]);
    } finally {
      clearInterval(timer); window.removeEventListener('unhandledrejection', onRej);
      unwatchEngine(); uninstallPackedFetch(); // wrapper removed after the start
    }
    return { canvas, door };
  })().catch(e => { running = starting = null; throw e; }));
}

/** The building that a look through the picture meets first. shown: is there anything on this lot? */
export function hit(town, from, dir, shown, limit = 1e9) {
  let best = null, near = limit;
  for (const b of town.lots) {
    const l = shown(b.id);
    if (!l) continue;
    // Turn the ray into the directions of the lot, and cut it with the box
    const x = from[0] - b.x, z = from[2] - b.z, [first, more] = HIGH[l.kind] || [2, 0];
    const at = [x * b.ux + z * b.uz, from[1], -x * b.uz + z * b.ux], to = [dir[0] * b.ux + dir[2] * b.uz, dir[1], -dir[0] * b.uz + dir[2] * b.ux];
    // Only the two central farm buildings occlude walkers in the fields.
    const farm = l.kind === 'farm' && limit === 1;
    const w = farm ? 1.2 : b.w/2, d = farm ? .55 : b.d/2;
    const low = [-w, b.lo - 0.3, -d], high = [w, b.y + (farm ? 1.4 : first + more * (l.up || 0)), d];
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

// Only test building occlusion for figures within reach of the tap.
export function pickFigure(camera, town, shown, figures, x, y) {
  let best = null, radius = 16, depth = Infinity;
  for (const f of figures) {
    const foot = camera.screen(f.x, f.y, f.z), head = camera.screen(f.x, f.y + f.height, f.z);
    if (!foot || !head || Math.hypot(head[0]-foot[0], head[1]-foot[1]) < 8) continue;
    const dx = head[0]-foot[0], dy = head[1]-foot[1];
    const t = Math.max(0, Math.min(1, ((x-foot[0])*dx+(y-foot[1])*dy)/(dx*dx+dy*dy)));
    const d = Math.hypot(x-foot[0]-dx*t, y-foot[1]-dy*t);
    if (d > radius || head[0]<0 || head[0]>camera.w || head[1]>camera.h || foot[1]<0) continue;
    const dir = [f.x-camera.from[0], f.y+f.height*.65-camera.from[1], f.z-camera.from[2]];
    const far = Math.hypot(...dir);
    if ((d === radius && far >= depth) || hit(town, camera.from, dir, shown, 1)) continue;
    best = f; radius = d; depth = far;
  }
  return best;
}

// Mirror the rigid tram steps in TownBuilder, including the raised deck.
function* riders(S, life, traffic) {
  const trams = traffic.trams(S), groups = traffic.riders(trams);
  for (const [i,t] of trams.entries()) {
    if (t.line === 'main' && !linked(S)) continue;
    const c = Math.cos(t.ry), s = Math.sin(t.ry);
    for (const [j,person] of groups[i].entries()) {
      const along = ((j>>1)-1.5)*.46, side = j%2 ? .343 : -.343;
      yield { person, x:t.x+c*side+s*along, y:t.y+.159, z:t.z-s*side+c*along };
    }
  }
}

function height(f) {
  return f.kid ? .416 : .55*(.92+.16*((f.i*.41421356+.5)%1));
}

function* targets(S, life, traffic, rise) {
  for (const group of [life.people, life.guards]) for (const f of group)
    if (!f.hide && (f.guard || f.house != null))
      yield { person:f, x:f.x, y:f.y+(f.mode==='boat' ? rise : 0), z:f.z, height:height(f) };
  for (const r of riders(S,life,traffic)) if (r.person.house != null) yield { ...r, height:height(r.person), rider:true };
  for (const f of traffic.rally(S).people) yield { ...f, rally:true, height:.55 };
  for (const c of life.carts) {
    for (const offset of [-.5, -.2, .1, .46]) yield { x: c.x + offset*Math.sin(c.ry), y: c.y+(c.mode==='boat' ? rise : 0), z: c.z + offset*Math.cos(c.ry), height: offset === .46 ? .55 : .45, cart: c };
  }
  // Rafts and their raftsmen: a tap opens the Goods lens with timber (never a family).
  for (const r of traffic.rafts ? traffic.rafts(S) : []) {
    const c = Math.cos(r.ry || 0), s = Math.sin(r.ry || 0), y = r.y - (S.water ? 0.95 : 0) + rise - 0.1;
    for (const along of [-1.02, -0.3, 0.5, 1.2]) yield { x: r.x + s*along, y, z: r.z + c*along, height: along === -1.02 ? .72 : .45, raft: r };
  }
}

export function makeView(host, town, on, base = './engine/town') {
  const life = makeLife(town), traffic = makeTraffic(town, life);
  // Fingers land on a clear sheet over the canvas, so that Godot never hears them
  const glass = document.createElement('div'), note = document.createElement('p');
  glass.style.cssText = 'position:absolute;inset:0;touch-action:none;cursor:grab';
  note.style.cssText = 'position:absolute;left:50%;top:45%;transform:translate(-50%,-50%);margin:0;padding:8px 12px;border-radius:10px;background:#fbf7ee;color:#35302e;pointer-events:none';
  note.setAttribute('role', 'status'); note.hidden = true;
  host.prepend(glass); host.append(note);
  const say = t => { note.hidden = !t; note.textContent = t; };
  let canvas = null, door = null, gone = false, loaded = false, now = null, paint = null, sent = '', seen = '', pace = null, sites = new Set();
  const ratioCtl = sharedRatio ??= makeRatio({ dpr: window.devicePixelRatio || 1, fixed: fixedRatio(globalThis.location?.search || ''), fixedLevel: fixedLevel(globalThis.location?.search || ''), onChange: () => ratioTarget?.() });
  const onRatio = () => { size(); look(); crowdDirty = true; if (door) { door.ratio = ratioCtl.ratio; door.level = ratioCtl.level; door.set_shadow_level?.(ratioCtl.shadowLevel); } };
  ratioTarget = onRatio;
  ratioCtl.setActive(!document.hidden, performance.now());
  const shown = id => { const l = now?.lots[id]; return l && (l.on || l.rise || l.kind === 'park' || sites.has(id)) ? l : null; };
  // The park and field footprints are walkable. Only solid buildings hide people.
  const blocks = id => {
    const l = shown(id);
    return l && l.kind !== 'park' ? l : null;
  };
  let selected = null, rise = 0;
  function follow(id) {
    if (!selected || selected.house !== id) return null;
    const f = life.people.find(p => p.i === selected.i && p.house === id) || life.people.find(p => p.house === id);
    if (!f) return null;
    if (f.hide && f.at?.lot != null) {
      const b = town.lots[f.at.lot];
      return [b.x,b.y+1,b.z];
    }
    const p = f.hide ? [...riders(now,life,traffic)].find(r => r.person === f) : f;
    return p && [p.x,p.y+height(f)+(f.mode==='boat' ? rise : 0),p.z];
  }
  const camera = makeCamera(host, glass, town, { tap(x, y) {
    if (!door || !now) return;
    const f = pickFigure(camera, town, blocks, targets(now, life, traffic, rise), x, y);
    if (f?.person) {
      selected = { i:f.person.i, house:f.person.house };
      return on.meet(f.person.guard ? { patrol:true } : { family:f.person.house });
    }
    if (f?.rally) return f.topic && on.meet({ rally:f.topic });
    if (f?.cart) return on.goods(f.cart.full ? f.cart.good : null);
    if (f?.raft) return on.goods('timber');
    on.pick(hit(town, camera.from, camera.ray(x, y), shown));
  } });

  // The host clips the extra strip. Keep the same focal length and
  // principal point in the visible area, including the sheet's shift.
  const tile = document.createElement('canvas'), ctx = tile.getContext('2d');
  tile.style.cssText = 'display:block;width:96px;height:96px;border-radius:14px';
  tile.setAttribute('aria-hidden','true');
  let pixels = 0, portrait = null, visible = false, delivered = '', placeholder = null;
  const observe = new IntersectionObserver(entries => {
    const e = entries.at(-1);
    if (e.target === (tile.isConnected ? tile : placeholder)) {
      visible = e.isIntersecting && e.intersectionRatio > 0;
      updateFace();
    }
  });
  function panel(svg, h, trust, tapped) {
    if (!tapped) selected = null;
    const next = svg && h ? faceOf(now,h,trust) : null;
    if (next && next.id === portrait?.id && !placeholder && pixels) {
      // draw() replaced the panel. Reattach the same bitmap before paint.
      svg.replaceWith(tile);
    } else {
      observe.disconnect();
      visible = false;
      placeholder = next ? svg : null;
      if (placeholder) observe.observe(placeholder);
    }
    portrait = next;
    updateFace();
  }
  function updateFace() {
    if (!door) return;
    const n = portrait && visible && !document.hidden ? Math.round(96*Math.min(devicePixelRatio,2)) : 0;
    if (pixels !== n) {
      pixels = n;
      if (n) tile.width = tile.height = n;
      size(); look();
    }
    const data = pixels ? JSON.stringify({ ...portrait, pixels, background:['#f0b7a4','#f3d49a','#bfdcd8','#c4dca4'][portrait.mood] }) : '';
    if (data !== delivered) door.show_face(delivered = data);
  }
  function copyFace(n) {
    if (!pixels || n !== pixels || gone) return;
    ctx.drawImage(canvas,0,canvas.height-n,n,n,0,0,n,n);
    if (placeholder) {
      observe.disconnect();
      placeholder.replaceWith(tile);
      placeholder = null;
      observe.observe(tile);
    }
  }
  function onVis() { ratioCtl.setActive(!document.hidden, performance.now()); updateFace(); }
  document.addEventListener('visibilitychange', onVis);
  function size() {
    if (!camera.size() || !canvas) return;
    const k = ratioCtl.ratio, w = Math.round(camera.w * k), h = Math.round(camera.h * k) + pixels;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h;
      ratioCtl.resized(performance.now());
    }
    canvas.style.cssText = `position:absolute;left:0;top:0;width:${camera.w}px;height:${camera.h+pixels/k}px;display:block;outline:none`;
  }
  const place = c => { canvas = c; host.prepend(c); size(); };
  const watch = new ResizeObserver(size);
  watch.observe(host);

  let lostBox = null;
  const onLost = () => {
    if (gone || lostBox) return;
    lostBox = document.createElement('div');
    lostBox.className = 'godot-lost';
    lostBox.setAttribute('role', 'status');
    lostBox.style.cssText = 'position:absolute;left:50%;top:38%;transform:translate(-50%,-50%);z-index:6;background:#fbf7ee;color:#35302e;padding:14px 16px;border-radius:12px;box-shadow:0 4px 18px #0003;text-align:center;max-width:86%';
    const p = document.createElement('p'), b = document.createElement('button');
    p.style.cssText = 'margin:0 0 10px'; p.textContent = 'The browser took the 3D graphics away.';
    b.type = 'button'; b.textContent = 'Load again'; b.style.cssText = 'min-height:44px;padding:0 14px;border-radius:8px;border:1px solid #b9b2a6;background:#fff;font:inherit';
    b.addEventListener('click', () => { if (on.reload) on.reload(); else location.reload(); });
    lostBox.append(p, b); host.append(lostBox);
  };

  // A new game or another town while the engine still starts: its canvas must not leave the page
  tell = say;
  if (starting) place(starting);
  engine(base, say, place).then(x => {
    if (gone) return;
    if (canvas !== x.canvas) place(x.canvas); // the engine was running already, with another town
    door = x.door;
    if (door.block_version !== BLOCK_VERSION) {
      const err = new Error(`3D engine moving-block version ${door.block_version} does not match page ${BLOCK_VERSION}`);
      console.error(err.message);
      say('The 3D town could not be loaded.');
      on.fail?.(err);
      return;
    }
    contextLost = onLost;
    const tj = townOf(town);
    crowd.reset(tj);
    door.load_town(JSON.stringify(tj));
    if (now) refresh(now);
    if (paint) door.set_tint?.(JSON.stringify(paint));
    door.copy_face = copyFace; updateFace(); look(); say('');
    loaded = true; door.ratio = ratioCtl.ratio; door.level = ratioCtl.level; door.set_shadow_level?.(ratioCtl.shadowLevel); crowdDirty = true; ratioCtl.reset(performance.now());
  }).catch(e => { console.error(e); if (!gone) { say('The 3D town could not be loaded.'); on.fail?.(e); } });

  /** Tells Godot where the camera stands, when that has changed */
  function look() {
    const h = camera.h || 1, extra = pixels/ratioCtl.ratio;
    const fov = 360/Math.PI*Math.atan(Math.tan(camera.fov*Math.PI/360)*(h+extra)/h);
    const v = [...camera.from, ...camera.to, fov, (camera.pad+extra)/2/(h+extra)], key = v.join();
    if (key === seen || !door) return;
    seen = key; door.set_camera?.(...v);
  }
  /** What changes from week to week. Godot hears of it only when something really is different. */
  const crowd = makeCrowd();
  let crowdDirty = true, cTotal = 0, cBuild = 0, cMove = 0, cN = 0, blockFailed = false;
  function refresh(S) {
    now = S; sites = new Set(S.projects.map(p => siteOf(S, p))); life.sync(S);
    if (!door) return;
    const all = stateOf(town, S, life, traffic), { people, carts, boats, trams, cars, ships, week, ...rest } = all, key = JSON.stringify(rest);
    if (key === sent) return;
    sent = key; crowd.setState(all); crowdDirty = true; door.set_state(JSON.stringify(all));
  }
  /** dt in seconds of picture time, run is 0 when paused */
  function frame(S, dt, run) {
    if (door && door.block_mismatch && !blockFailed) {
      blockFailed = true;
      console.error('3D engine rejected the moving block; switching to the simple picture');
      on.fail?.(new Error('moving block mismatch'));
      return;
    }
    if (door && loaded && !document.hidden) {
      ratioCtl.frame(performance.now());
      door.ratio_median = +ratioCtl.median.toFixed(2);
      door.ratio_mean = +ratioCtl.mean.toFixed(2);
    }
    const k = dt * run;
    rise = Math.max(0, Math.min(.95,rise+(S.water ? 1 : -1)*dt*.95/1.5));
    camera.follow(dt); look();
    if (k) { life.tick(k, 0); traffic.tick(S, k); }
    if (!door) return;
    if (run !== pace) door.set_speed((pace = run));
    if (k || crowdDirty || crowd.rising) {
      const t0 = performance.now(), moving = movingOf(S, life, traffic), t1 = performance.now();
      const block = crowd.build(moving, { dt, speed: run }), t2 = performance.now();
      door.set_moving(block);
      door.crowd_rise = block[1];
      const t3 = performance.now();
      crowdDirty = false;
      cMove += t1 - t0; cBuild += t2 - t1; cTotal += t3 - t0; cN++;
      if (cN >= 60) {
        door.crowd_move_ms = +(cMove / cN).toFixed(3);
        door.crowd_build_ms = +(cBuild / cN).toFixed(3);
        door.crowd_total_ms = +(cTotal / cN).toFixed(3);
        cMove = cBuild = cTotal = cN = 0;
      }
    }
  }
  return {
    panel, follow,
    tint: list => { paint = list; door?.set_tint?.(list ? JSON.stringify(list) : ''); },
    whole: at => camera.fit(town.lots.filter(b => now?.lots[b.id].on && !now.lots[b.id].rise), at),
    cover: px => { camera.pad = px; },
    frame, refresh, sail: traffic.sail, screen: camera.screen, spot: traffic.spot, eye: camera.eye, camera, size, zoom: camera.zoom, turn: camera.turn, ...makeLooks(town, traffic.spot, camera),
    ratio: () => ratioCtl.info(),
    tapTargets: () => now ? [...targets(now, life, traffic, rise)].map(t => ({ x: t.x, y: t.y, z: t.z, height: t.height, kind: t.raft ? 'raft' : t.cart ? 'cart' : t.rally ? 'rally' : t.rider ? 'rider' : t.person.guard ? 'patrol' : t.person.kid ? 'child' : 'person' })) : [],
    life, traffic, town,
    dispose: () => { gone = true; observe.disconnect(); document.removeEventListener('visibilitychange', onVis); if (ratioTarget === onRatio) ratioTarget = null; if (contextLost === onLost) contextLost = null; lostBox?.remove(); ratioCtl.setActive(false);
      if (door) { door.show_face(''); door.copy_face = null; }
      watch.disconnect(); camera.dispose(); glass.remove(); note.remove(); canvas?.remove(); },
  };
}
