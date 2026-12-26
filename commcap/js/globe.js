// Draws the world. Knows nothing about the rules: it is told who owns what and which tiles to lift.
import * as THREE from '../vendor/three.module.min.js';

const D = Math.PI / 180, UNIT = 0.03;
const vec = (la, lo) => new THREE.Vector3(Math.cos(la * D) * Math.cos(lo * D), Math.sin(la * D), -Math.cos(la * D) * Math.sin(lo * D));
const col = h => new THREE.Color(h);
export const SIDE = { cap: '#f2b233', com: '#c22f48' };
const mix = (a, b, k) => a.clone().lerp(b, k);
const ease = k => (k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

function biome(la, lo) {
  const a = Math.abs(la);
  let c = a > 62 ? '#dfe6dc' : a > 48 ? '#9db48c' : a > 24 ? '#aebd7c' : '#7fae78';
  const dry = (la > 14 && la < 33 && lo > -17 && lo < 60) || (la > 36 && la < 47 && lo > 60 && lo < 108) || (la > -31 && la < -19 && lo > 118 && lo < 142) || (la > 26 && la < 38 && lo > -118 && lo < -103) || (la < -17 && la > -29 && lo > 12 && lo < 24);
  if (dry) c = '#dcc894';
  return col(c);
}

export function createGlobe(stage, lands, map, onPick) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.1, 20);
  const pitch = new THREE.Group(), world = new THREE.Group();
  scene.add(pitch); pitch.add(world);
  scene.add(new THREE.HemisphereLight('#fff8ea', '#4d8080', 1.7));
  const sun = new THREE.DirectionalLight('#fff1d6', 2.5); sun.position.set(-2.5, 3, 3.5); scene.add(sun);

  world.add(new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshStandardMaterial({ color: '#2f8189', roughness: .55 })));
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.13, 64, 48), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 n;varying vec3 p;void main(){n=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);p=normalize(q.xyz);gl_Position=projectionMatrix*q;}',
    fragmentShader: 'varying vec3 n;varying vec3 p;void main(){float k=clamp(dot(n,p),0.,1.);gl_FragColor=vec4(1.,.99,.93,smoothstep(0.,.5,k)*.6);}',
  })));

  // One mesh for all land tiles. Tiles of a territory are listed in groups[], so only what changes is rewritten.
  const groups = lands.map(() => []), top = {}, pos = [], nor = [], rgb = [], owners = [];
  const caps = lands.map(t => vec(t.lat, t.lon));
  const put = (v, n, r) => { pos.push(v.x * r, v.y * r, v.z * r); nor.push(n.x, n.y, n.z); rgb.push(1, 1, 1); };
  for (const [ti, h, edge, la, lo, ...c] of map.cells) {
    const mid = vec(la, lo), r = 1 + h * UNIT + .008, cs = [];
    for (let i = 0; i < c.length; i += 2) cs.push(vec(c[i], c[i + 1]).lerp(mid, .045));
    const start = pos.length / 3;
    cs.forEach((a, i) => { const b = cs[(i + 1) % cs.length]; put(mid, mid, r); put(a, mid, r); put(b, mid, r); });
    const roof = pos.length / 3, isTop = [];
    cs.forEach((a, i) => {
      const b = cs[(i + 1) % cs.length], n = a.clone().add(b).multiplyScalar(.5).sub(mid).normalize();
      [[a, 0], [b, 0], [b, 1], [a, 0], [b, 1], [a, 1]].forEach(([v, t]) => { put(v, n, t ? r : .99); isTop.push(t); });
    });
    const land = ti < 0 ? col('#f3f6f3') : biome(la, lo);
    if (h > .85) land.lerp(col('#f7f4ea'), Math.min(1, (h - .85) * 1.4));
    const cell = { start, roof, end: pos.length / 3, isTop, r, land, shade: (edge ? .8 : 1) * (.95 + .1 * Math.abs(Math.sin(la * 12.9 + lo * 78.2))), high: h, delay: 0 };
    if (ti >= 0) {
      cell.delay = mid.angleTo(caps[ti]); groups[ti].push(cell);
      if (!top[ti] || cell.delay < top[ti].delay) top[ti] = cell;
    } else for (let k = start; k < cell.end; k++) { const s = k < roof ? 1 : .7; rgb[k * 3] = land.r * s; rgb[k * 3 + 1] = land.g * s; rgb[k * 3 + 2] = land.b * s; }
    for (let k = 0; k < cs.length * 3; k++) owners.push(ti); // faces: n roof + 2n wall
  }
  const geo = new THREE.BufferGeometry();
  const P = new THREE.Float32BufferAttribute(pos, 3), C = new THREE.Float32BufferAttribute(rgb, 3);
  geo.setAttribute('position', P); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', C);
  const tiles = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }));
  tiles.frustumCulled = false; world.add(tiles);

  // Capitals: small houses while independent, uneven glass towers or equal housing blocks once they pick a side.
  const M = c => new THREE.MeshStandardMaterial({ color: c, roughness: .6, flatShading: true });
  const mat = { wall: M('#fbf3e2'), roof: M('#5d7b62'), glass: M('#fff0c4'), gold: M('#e79a1a'), steel: M('#446a70'), slab: M('#f0d9d3'), red: M('#a81f38'), base: M('#fffaf0') };
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), cone = new THREE.ConeGeometry(.8, 1, 4).rotateY(Math.PI / 4).translate(0, .5, 0), disc = new THREE.CylinderGeometry(1, 1.05, 1, 6).translate(0, .5, 0);
  const SHAPES = {
    null: [[0, 0, 1], [1.5, .6, .8], [-1.3, .8, .9], [.3, -1.5, .8]].flatMap(([x, z, s]) => [[box, 'wall', x, 0, z, s, .8 * s, s], [cone, 'roof', x, .8 * s, z, s, .7 * s, s]]),
    cap: [[box, 'gold', 0, 0, 0, .95, 5, .95], [box, 'glass', 1.3, 0, .3, .9, 3.1, .9], [box, 'steel', -1.2, 0, .7, .8, 3.8, .8], [box, 'glass', .2, 0, -1.4, .9, 2.2, .9], [box, 'wall', -1.3, 0, -.9, .7, .7, .7], [box, 'wall', 1.5, 0, -1, .6, .5, .6], [cone, 'gold', 0, 5, 0, .5, 1.2, .5]],
    com: [...[-1.35, 1.35].flatMap(x => [-1.2, 0, 1.2].map(z => [box, 'slab', x, 0, z, .8, 2, .85])), ...[-1.35, 1.35].flatMap(x => [-1.2, 0, 1.2].map(z => [box, 'red', x, 2, z, .9, .22, .95])), [box, 'red', 0, 0, 0, .7, .6, .7], [box, 'wall', 0, .6, 0, .32, 3.2, .32]],
  };
  const towns = lands.map((t, i) => {
    const g = new THREE.Group(), v = caps[i], s = t.major ? .026 : .019;
    g.position.copy(v).multiplyScalar(top[i].r); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); g.scale.setScalar(s); world.add(g);
    return g;
  });
  function build(i, owner) {
    const g = towns[i]; g.clear();
    const add = ([ge, m, x, y, z, a, b, c]) => { const q = new THREE.Mesh(ge, mat[m]); q.position.set(x, y, z); q.scale.set(a, b, c); g.add(q); };
    add([disc, 'base', 0, -.6, 0, 2.7, .75, 2.7]); SHAPES[owner].forEach(add);
  }

  // Territory looks: colour spreads outwards from the capital, selected land rises.
  const look = lands.map(() => ({ from: null, to: null, t: 1, lift: 0, goal: 0, owner: undefined }));
  const tint = (cell, s) => {
    let c = cell.land;
    if (s.owner) c = mix(col(SIDE[s.owner]), cell.land, cell.high > 1 ? .5 : .1);
    else if (s.lean) c = mix(cell.land, col(SIDE[s.lean > 0 ? 'cap' : 'com']), Math.min(.6, Math.abs(s.lean) / 150));
    return c;
  };
  function write(i) {
    const L = look[i];
    for (const c of groups[i]) {
      const k = Math.max(0, Math.min(1, L.t * 2.4 - c.delay * 1.8)), hop = Math.sin(k * Math.PI) * (L.jump ? .035 : 0);
      const t = mix(tint(c, L.from), tint(c, L.to), k), lift = L.lift * .022 + hop, b = c.shade * (1 + L.lift * .12);
      for (let q = c.start; q < c.end; q++) {
        const s = q < c.roof ? b : b * .62; C.setXYZ(q, t.r * s, t.g * s, t.b * s);
        if (q < c.roof || c.isTop[q - c.roof]) {
          const x = P.getX(q), y = P.getY(q), z = P.getZ(q), f = (c.r + lift) / Math.hypot(x, y, z);
          P.setXYZ(q, x * f, y * f, z * f);
        }
      }
    }
    towns[i].position.copy(caps[i]).multiplyScalar(top[i].r + L.lift * .022);
    P.needsUpdate = C.needsUpdate = true;
  }

  const labels = document.createElement('div'); labels.className = 'labels'; stage.append(labels);
  const tags = lands.map(t => {
    const b = document.createElement('button'); b.textContent = t.name; b.tabIndex = -1; b.onclick = () => onPick(t.id); labels.append(b); return b;
  });

  let yaw = 0, tilt = 20 * D, zoom = 1, fly = null, spin = 0, dirty = true, W = 1, H = 1, sel = -1, raf = 0;
  const fx = [], wake = () => { dirty = true; if (!raf) raf = requestAnimationFrame(frame); };
  function place() {
    const half = Math.atan(Math.tan(16 * D) * Math.min(1, W / H));
    cam.position.set(0, 0, 1.14 / Math.sin(half) * zoom); cam.lookAt(0, 0, 0);
    pitch.rotation.x = tilt; world.rotation.y = yaw;
  }
  function placeLabels() {
    const used = [], q = new THREE.Vector3();
    const order = lands.map((_, i) => i).sort((a, b) => (b === sel) - (a === sel) || !!lands[b].major - !!lands[a].major);
    world.updateWorldMatrix(true, false);
    for (const i of order) {
      q.copy(caps[i]).applyMatrix4(world.matrixWorld); const front = q.z; q.multiplyScalar(1.02).project(cam);
      const x = (q.x + 1) / 2 * W, y = (1 - q.y) / 2 * H + 16, w = tags[i].offsetWidth / 2 + 3;
      const ok = front > .34 && x > w && x < W - w && y < H - 26 && !used.some(u => Math.abs(u[0] - x) < u[2] + w && Math.abs(u[1] - y) < 25);
      tags[i].style.visibility = ok ? 'visible' : 'hidden';
      if (ok) { used.push([x, y, w]); tags[i].style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translateX(-50%)`; }
    }
  }
  let last = 0;
  function frame(now) {
    raf = 0; const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; let busy = false;
    look.forEach((L, i) => {
      if (L.t < 1 || Math.abs(L.lift - L.goal) > .001) {
        L.t = calm ? 1 : Math.min(1, L.t + dt / 1.1); L.lift = calm || Math.abs(L.goal - L.lift) < .01 ? L.goal : L.lift + (L.goal - L.lift) * Math.min(1, dt * 9);
        write(i); busy = true;
      }
    });
    if (fly) {
      fly.t = calm ? 1 : Math.min(1, fly.t + dt / .9); const k = ease(fly.t);
      yaw = fly.y0 + (fly.y1 - fly.y0) * k; tilt = fly.p0 + (fly.p1 - fly.p0) * k; if (fly.t === 1) fly = null; busy = true;
    } else if (Math.abs(spin) > .0004 && !drag) { yaw += spin; spin *= .93; busy = true; }
    for (let i = fx.length; i--;) { fx[i].t += dt / fx[i].dur; if (fx[i].t >= 1) { fx[i].end(); fx.splice(i, 1); } else fx[i].step(fx[i].t); busy = true; }
    place(); renderer.render(scene, cam); placeLabels(); dirty = false;
    if (busy) raf = requestAnimationFrame(frame);
  }

  // Drag to turn, pinch or wheel to zoom, tap to pick.
  const el = renderer.domElement, ptr = new Map(); let drag = null, gap = 0;
  el.addEventListener('pointerdown', e => { el.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) drag = { x: e.clientX, y: e.clientY, far: 0 }; else gap = 0; fly = null; spin = 0; });
  el.addEventListener('pointermove', e => {
    if (!ptr.has(e.pointerId)) return; const p = ptr.get(e.pointerId), dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 2) { const [a, b] = [...ptr.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) setZoom(zoom * gap / g); gap = g; if (drag) drag.far = 99; return; }
    const k = 2.4 * zoom / Math.min(W, H); drag.far += Math.abs(dx) + Math.abs(dy); spin = dx * k; yaw += spin; tilt = Math.max(-1.2, Math.min(1.3, tilt + dy * k)); wake();
  });
  const up = e => {
    if (!ptr.delete(e.pointerId) || ptr.size) return;
    if (e.type === 'pointerup' && drag && drag.far < 7) pick(e); drag = null; wake();
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  const setZoom = z => { zoom = Math.max(.5, Math.min(1.15, z)); wake(); };
  el.addEventListener('wheel', e => { e.preventDefault(); setZoom(zoom * Math.exp(e.deltaY * .001)); }, { passive: false });
  const ray = new THREE.Raycaster();
  function pick(e) {
    const r = el.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.2);
    const h = ray.intersectObject(tiles)[0]; if (h && h.point.z > 0 && owners[h.faceIndex] >= 0) onPick(lands[owners[h.faceIndex]].id);
  }
  const ro = new ResizeObserver(() => { W = stage.clientWidth || 1; H = stage.clientHeight || 1; renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); wake(); });
  ro.observe(stage);

  const idx = id => lands.findIndex(t => t.id === id);
  const SHAPE = {
    diplomacy: () => new THREE.Mesh(new THREE.OctahedronGeometry(.022), M('#ffffff')),
    trade: () => new THREE.Mesh(new THREE.BoxGeometry(.036, .026, .05), M('#ffe2a0')),
    guard: () => new THREE.Mesh(new THREE.CylinderGeometry(.024, .008, .036, 6), M('#cfe6e4')),
    force: () => { const g = new THREE.Group(); [[0, 0], [.03, -.03], [-.03, -.03], [0, -.06]].forEach(([x, z]) => { const c = new THREE.Mesh(new THREE.ConeGeometry(.013, .045, 5).rotateX(Math.PI / 2), M('#23393b')); c.position.set(x, 0, z); g.add(c); }); return g; },
  };
  return {
    /** owner: 'cap' | 'com' | null, lean -100..100 */
    paint(id, owner, lean, instant) {
      const i = idx(id), L = look[i], to = { owner, lean: Math.round(lean) };
      if (L.to && L.to.owner === to.owner && L.to.lean === to.lean) return;
      L.jump = !instant && !!L.to && L.to.owner !== owner;
      L.from = L.to && !instant ? L.to : to; L.to = to; L.t = instant ? 1 : 0;
      if (L.owner !== owner) { L.owner = owner; build(i, owner); }
      if (instant) write(i); wake();
    },
    select(id) { sel = idx(id); look.forEach((L, i) => (L.goal = i === sel ? 1 : 0)); tags.forEach((b, i) => b.classList.toggle('on', i === sel)); wake(); },
    focus(id) {
      const t = lands[idx(id)]; let y1 = (-90 - t.lon) * D; const T = Math.PI * 2; y1 += Math.round((yaw - y1) / T) * T;
      fly = { t: 0, y0: yaw, y1, p0: tilt, p1: Math.max(-.7, Math.min(.85, t.lat * D * .8)) }; spin = 0; wake();
    },
    zoom: f => setZoom(zoom * f),
    /** Something travels from one capital to another. */
    send(from, to, kind, side) {
      if (calm) return Promise.resolve();
      return new Promise(done => {
        const a = caps[idx(from)], b = caps[idx(to)], ang = a.angleTo(b), pts = [];
        for (let i = 0; i <= 40; i++) { const k = i / 40; pts.push(a.clone().multiplyScalar(Math.sin((1 - k) * ang) / Math.sin(ang)).addScaledVector(b, Math.sin(k * ang) / Math.sin(ang)).multiplyScalar(1.05 + Math.sin(k * Math.PI) * Math.min(.32, ang * .2))); }
        const curve = new THREE.CatmullRomCurve3(pts), tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, kind === 'force' ? .007 : .0045, 6), new THREE.MeshBasicMaterial({ color: SIDE[side], transparent: true }));
        const token = SHAPE[kind](), n = tube.geometry.index.count; world.add(tube, token);
        fx.push({ t: 0, dur: 1.25, step(t) {
          const k = Math.min(1, t / .8), e = ease(k); tube.geometry.setDrawRange(0, Math.floor(e * n / 36) * 36);
          const p = curve.getPointAt(e); token.position.copy(p); token.up.copy(p).normalize(); token.lookAt(world.localToWorld(curve.getPointAt(Math.min(1, e + .02)).addScaledVector(curve.getTangentAt(e), .01)));
          tube.material.opacity = t > .8 ? (1 - t) / .2 : 1; token.visible = t < .85;
        }, end() { world.remove(tube, token); tube.geometry.dispose(); tube.material.dispose(); done(); } });
        wake();
      });
    },
    /** Smoke over a battlefield. */
    battle(id) {
      if (calm) return; const v = caps[idx(id)], g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#4a4442', transparent: true, flatShading: true });
      for (let i = 0; i < 12; i++) { const s = new THREE.Mesh(new THREE.IcosahedronGeometry(.02 + .02 * Math.abs(Math.sin(i * 7)), 0), m); s.userData = [Math.sin(i * 2.4) * .06, Math.cos(i * 2.4) * .06, .05 + .06 * Math.abs(Math.cos(i * 5))]; g.add(s); }
      g.position.copy(v).multiplyScalar(1.03); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); world.add(g);
      fx.push({ t: 0, dur: 1.8, step(t) { g.children.forEach(s => { const [x, z, y] = s.userData; s.position.set(x * (.4 + t), y * t * 1.6, z * (.4 + t)); s.scale.setScalar(.4 + 1.6 * t); }); m.opacity = 1 - t; }, end() { world.remove(g); m.dispose(); } }); wake();
    },
    renderNow() { look.forEach((L, i) => { L.t = 1; L.lift = L.goal; write(i); }); if (fly) { yaw = fly.y1; tilt = fly.p1; fly = null; } place(); renderer.render(scene, cam); placeLabels(); },
  };
}
