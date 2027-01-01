// The camera over the town and the control with fingers and mouse. Knows the page, but no engine: three.js and Godot both follow it.
import { SIZE, heightAt } from './town.js';

/** pad: how much of the picture the sheet covers at the bottom. The town moves up by half of it. on.pick gets the building, or null. */
export function makeCamera(host, surface, town, on) {
  const hs = Object.values(town.heart), eye = { x: (Math.min(...hs.map(p => p[0])) + Math.max(...hs.map(p => p[0]))) / 2, z: 74, d: host.clientWidth < host.clientHeight * 1.05 ? 128 : 112, a: -0.3, out: 1 };
  const cam = { eye, from: [0, 0, 0], to: [0, 0, 0], w: 0, h: 0, fov: 36, pad: 0 };
  let wish = null, axes = null;
  const limit = (v, a, b) => Math.max(a, Math.min(b, v)), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

  /** Works out where the camera stands */
  function aim() {
    eye.d = limit(eye.d, 13, 215); eye.x = limit(eye.x, 4, SIZE - 4); eye.z = limit(eye.z, 4, SIZE - 4);
    const p = 0.5 + 0.42 * Math.min(1, eye.d / 130), y = Math.max(0, heightAt(town.h, eye.x, eye.z)), c = Math.cos(p) * eye.d;
    cam.from = [eye.x + Math.sin(eye.a) * c, y + Math.sin(p) * eye.d, eye.z + Math.cos(eye.a) * c];
    cam.to = [eye.x, y + 0.5, eye.z];
    const f = cam.to.map((v, i) => v - cam.from[i]), n = Math.hypot(...f), ahead = f.map(v => v / n), m = Math.hypot(ahead[0], ahead[2]), right = [-ahead[2] / m, 0, ahead[0] / m];
    axes = { ahead, right, up: [right[1] * ahead[2] - right[2] * ahead[1], right[2] * ahead[0] - right[0] * ahead[2], right[0] * ahead[1] - right[1] * ahead[0]] };
  }
  const zoom = () => 1 / Math.tan((cam.fov * Math.PI) / 360);
  /** Where a point of the town appears, in points of the page, or null behind the camera */
  function screen(x, y, z) {
    const v = [x - cam.from[0], y - cam.from[1], z - cam.from[2]], far = dot(v, axes.ahead), f = (zoom() * cam.h) / 2;
    return far > 0 ? [cam.w / 2 + (dot(v, axes.right) / far) * f, cam.h / 2 - (dot(v, axes.up) / far) * f - cam.pad / 2] : null;
  }
  /** The direction in which one looks through a point of the page */
  function ray(px, py) {
    const f = (zoom() * cam.h) / 2, a = (px - cam.w / 2) / f, b = -(py + cam.pad / 2 - cam.h / 2) / f;
    return axes.ahead.map((v, i) => v + axes.right[i] * a + axes.up[i] * b);
  }
  function size() {
    if (!host.clientWidth || !host.clientHeight) return false;
    cam.w = host.clientWidth; cam.h = host.clientHeight; cam.fov = cam.w < cam.h ? 48 : 36;
    return true;
  }
  /** Moves towards the place somebody asked for */
  function follow(dt) {
    if (wish) {
      const f = 1 - Math.exp(-dt * 4.5);
      for (const q of ['x', 'z', 'd']) eye[q] += (wish[q] - eye[q]) * f;
      if (Math.abs(wish.x - eye.x) + Math.abs(wish.z - eye.z) + Math.abs(wish.d - eye.d) < 0.1) wish = null;
    }
    aim();
  }
  const go = (x, z, d) => { wish = { x, z, d: d || eye.d }; };

  /** Nearer or further. out: how far somebody has tried to go beyond the limit; the page then shows the country. */
  const near = f => { eye.out = eye.d > 213 ? Math.max(1, eye.out * f) : 1; eye.d *= f; };

  // One finger or the left button moves, two fingers or the right button turn, wheel or pinch zooms
  const ptr = new Map();
  let moved = 0, pinch = null;
  const drag = (dx, dy) => { const k = (eye.d * 0.00155 * 780) / Math.max(420, host.clientHeight), c = Math.cos(eye.a), s = Math.sin(eye.a); eye.x -= (dx * c + dy * s * 1.25) * k; eye.z -= (-dx * s + dy * c * 1.25) * k; };
  const down = e => { surface.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; pinch = null; wish = null; };
  const move = e => {
    const p = ptr.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p[0], dy = e.clientY - p[1];
    p[0] = e.clientX; p[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (ptr.size === 1) { if (e.buttons & 2 || e.shiftKey) eye.a -= dx * 0.006; else drag(dx, dy); }
    else if (ptr.size === 2) {
      const [a, b] = [...ptr.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]), g = Math.atan2(a[1] - b[1], a[0] - b[0]);
      if (pinch) {
        let t = g - pinch[1];
        if (t > 3.14) t -= 6.283;
        if (t < -3.14) t += 6.283;
        near(pinch[0] / Math.max(20, l)); eye.a += t; drag(dx / 2, dy / 2);
      }
      pinch = [l, g];
    }
  };
  const up = e => { ptr.delete(e.pointerId); pinch = null; if (moved < 7 && e.type === 'pointerup') { const r = surface.getBoundingClientRect(); on.tap(e.clientX - r.left, e.clientY - r.top); } };
  const menu = e => e.preventDefault(), wheel = e => { e.preventDefault(); wish = null; near(Math.exp(limit(e.deltaY, -60, 60) * 0.0016)); };
  const heard = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, contextmenu: menu, wheel };
  for (const k in heard) surface.addEventListener(k, heard[k], { passive: false });

  /** Where the free picture begins: below the bar on a phone, and below the buttons of the two towns when there are any */
  function top() {
    const base = cam.w < cam.h ? 84 : 30, r = document.getElementById('towns')?.getBoundingClientRect();
    return r?.height ? Math.max(base, r.bottom - host.getBoundingClientRect().top + 10) : base;
  }
  /** Finds the place from which all these buildings are in view, between the bar at the top and the sheet at the bottom */
  function fit(all, now) {
    if (!all.length || !cam.w) return;
    const was = { ...eye }, { w, h } = cam, box = [16, top(), w - 16, h - cam.pad - 30];
    for (let i = 0; i < 12; i++) {
      aim();
      const p = all.map(b => screen(b.x, b.y + 1, b.z)).filter(Boolean);
      if (!p.length) break;
      const xs = p.map(q => q[0]), ys = p.map(q => q[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
      eye.d *= limit(Math.max((b - a) / (box[2] - box[0]), (d - c) / (box[3] - box[1])), 0.7, 1.4);
      drag((box[0] + box[2] - a - b) / 2, (box[1] + box[3] - c - d) / 2);
    }
    aim();
    const to = { x: eye.x, z: eye.z, d: eye.d };
    if (now) wish = null; else { Object.assign(eye, was); wish = to; aim(); }
  }
  size(); aim();
  return Object.assign(cam, { aim, screen, ray, size, follow, fit, go, zoom: f => { wish = null; near(f); }, turn: a => (eye.a += a), dispose: () => { for (const k in heard) surface.removeEventListener(k, heard[k]); } });
}

/** Where the page can send the camera: to a person, a building or the bridge */
export function makeLooks(town, spot, camera) {
  const { eye, go } = camera, m2 = town.roads[1], middle = (town.link.b0 + town.link.b1) >> 1;
  return {
    look: id => { const b = spot[id]; go(b.x, b.z, Math.min(eye.d, 46)); },
    lookLot: id => { const b = town.lots[id]; if (b) go(b.x, b.z, Math.min(eye.d, 44)); },
    lookBridge: () => { const p = m2.pts[middle]; go(p[0], p[1], Math.min(eye.d, 55)); },
    bridgeSpot: () => [m2.pts[middle][0], m2.y[middle] + 2, m2.pts[middle][1]],
  };
}
