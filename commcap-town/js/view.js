// Graphics only. Reads the town and the game state, never changes them.
import * as T from '../vendor/three.module.min.js';
import { SIZE, ROAD, heightAt, track } from './town.js';
import { linked, siteOf } from './rules.js';
import { coalNeed, output } from './electric.js';
import { makeLife, neglect, shutters, rooms, idling } from './life.js';

const C = { grass: '#8fae5b', dry: '#b5b468', rock: '#a59b8b', sand: '#e6d3a0', bed: '#4f8f96', earth: '#8d6b4f', road: '#cdbfa6', kerb: '#a8987e', stone: '#b9b2a6', brick: '#b4523a', brick2: '#c96f4a', wall: '#f3e8d2', wall2: '#e9cfa6', wall3: '#d9e2dc', roof: '#a63f2c', roof2: '#7d4a3a', slate: '#4e5f6b', wood: '#8a5f3c', dark: '#35302e', glass: '#ffe6a1', white: '#fbf7ee', green: '#5f9145', sea: '#2f8c99', red: '#d2452f', blue: '#2d6f8a', yellow: '#edb33c' };
const col = {}; const rgb = c => (col[c] ??= new T.Color(c));

/** Collects boxes, roofs and cylinders into one mesh with colours in the corners. */
class Kit {
  constructor() { this.p = []; this.c = []; this.m = new T.Matrix4(); }
  at(x, y, z, ry = 0) { this.m.makeRotationY(ry).setPosition(x, y, z); return this; }
  tri(a, b, c, k) { const q = rgb(k); for (const v of [a, b, c]) { const w = new T.Vector3(...v).applyMatrix4(this.m); this.p.push(w.x, w.y, w.z); this.c.push(q.r, q.g, q.b); } }
  quad(a, b, c, d, k) { this.tri(a, b, c, k); this.tri(a, c, d, k); }
  box(x, y, z, w, h, d, k, top = k) { // y is the underside
    const a = x - w / 2, b = x + w / 2, e = y + h, f = z - d / 2, g = z + d / 2;
    this.quad([a, y, g], [b, y, g], [b, e, g], [a, e, g], k); this.quad([b, y, f], [a, y, f], [a, e, f], [b, e, f], k);
    this.quad([b, y, g], [b, y, f], [b, e, f], [b, e, g], k); this.quad([a, y, f], [a, y, g], [a, e, g], [a, e, f], k);
    this.quad([a, e, g], [b, e, g], [b, e, f], [a, e, f], top); return this;
  }
  gable(x, y, z, w, h, d, k, wall) { // ridge along x, with eaves
    const a = x - w / 2 - .1, b = x + w / 2 + .1, f = z - d / 2 - .14, g = z + d / 2 + .14, r = y + h, v = y - .06;
    this.quad([a, v, g], [b, v, g], [b, r, z], [a, r, z], k); this.quad([b, v, f], [a, v, f], [a, r, z], [b, r, z], k);
    this.tri([x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, r - .05, z], wall); this.tri([x - w / 2, y, z - d / 2], [x - w / 2, y, z + d / 2], [x - w / 2, r - .05, z], wall);
    this.quad([a, v, f], [b, v, f], [b, r, z], [a, r, z], k); this.quad([b, v, g], [a, v, g], [a, r, z], [b, r, z], k); return this;
  }
  gableZ(x, y, z, w, h, d, k, wall) { // ridge along z
    const a = x - w / 2 - .14, b = x + w / 2 + .14, f = z - d / 2 - .1, g = z + d / 2 + .1, r = y + h, v = y - .06;
    for (const [p, q] of [[a, 1], [b, -1]]) { this.quad([p, v, f], [p, v, g], [x, r, g], [x, r, f], k); this.quad([p, v, g], [p, v, f], [x, r, f], [x, r, g], k); }
    this.tri([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x, r - .05, z + d / 2], wall); this.tri([x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], [x, r - .05, z - d / 2], wall); return this;
  }
  cyl(x, y, z, r0, r1, h, k, n = 8, cap = true) { for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)]; this.quad([x + B[0] * r0, y, z + B[1] * r0], [x + A[0] * r0, y, z + A[1] * r0], [x + A[0] * r1, y + h, z + A[1] * r1], [x + B[0] * r1, y + h, z + B[1] * r1], k); if (cap && r1 > .01) this.tri([x, y + h, z], [x + B[0] * r1, y + h, z + B[1] * r1], [x + A[0] * r1, y + h, z + A[1] * r1], k); } return this; }
  tree(x, y, z, s, k = C.green) { this.cyl(x, y, z, .07 * s, .05 * s, .5 * s, C.wood, 5, false); this.cyl(x, y + .35 * s, z, .3 * s, .46 * s, .35 * s, k, 6, false); return this.cyl(x, y + .7 * s, z, .46 * s, .12 * s, .6 * s, k, 6); }
  windows(x0, x1, y, z, n, s, k = C.dark, w = .2, h = .3) { for (let i = 0; i < n; i++) { const x = n === 1 ? (x0 + x1) / 2 : x0 + (x1 - x0) * i / (n - 1), e = z + s * .012; const q = [[x - w / 2, y, e], [x + w / 2, y, e], [x + w / 2, y + h, e], [x - w / 2, y + h, e]]; s > 0 ? this.quad(...q, k) : this.quad(q[1], q[0], q[3], q[2], k); } return this; }
  mesh(mat) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals(); const m = new T.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m; }
}

// Designed parts. z points to the street, the floor is at y = 0, the foundation reaches down to the ground.
const DRAW = {
  cottage(k, b) { const v = b.id * 7 % 5, w = [C.wall, C.wall2, C.wall3, C.white, C.wall2][v], r = [C.roof, C.roof2, C.roof, C.slate, C.roof][b.id * 3 % 5]; if (v % 2) k.box(0, 0, 0, 1.5, .85, 1.4, w).gable(0, .85, 0, 1.5, .62, 1.4, r, w).box(.45, 1, -.3, .2, .62, .2, C.brick); else k.box(0, 0, 0, 1.4, 1.25, 1.5, w).gableZ(0, 1.25, 0, 1.4, .6, 1.5, r, w).box(-.35, 1.4, -.4, .2, .6, .2, C.brick).windows(-.32, .32, .82, .75, 2, 1, C.slate, .2, .26); const z = v % 2 ? .7 : .75; k.windows(-.1, .1, 0, z, 1, 1, C.wood, .24, .52).windows(.45, .45, .28, z, 1, 1, C.slate, .24, .26).windows(-.45, -.45, .28, z, 1, 1, C.slate, .24, .26); },
  shop(k, b, u, firm, shut = 0) { for (let i = 0; i < shut; i++) { const x = [.725, -.725][i]; k.box(x, .13, .97, .37, .54, .05, C.slate); for (let j = 0; j < 4; j++) k.box(x, .19 + j * .12, 1, .35, .025, .03, C.dark); } k.box(0, 0, 0, 2.2, 1.7, 1.9, b.id % 2 ? C.wall2 : C.wall3).gable(0, 1.7, 0, 2.2, .7, 1.9, C.slate, C.wall).windows(-.7, .7, 1.05, .95, 3, 1, C.slate, .28, .38).windows(-.55, .55, .15, .95, 2, 1, C.glass, .7, .5); for (let i = 0; i < 6; i++) k.quad([-1.05 + i * .35, .72, 1.3], [-.7 + i * .35, .72, 1.3], [-.7 + i * .35, .92, .96], [-1.05 + i * .35, .92, .96], i % 2 ? C.white : C.red); },
  flats(k, b, u = 0) { const w = b.id % 2 ? C.brick2 : C.wall2, t = 3.3 + u * 1.56; k.box(0, 0, 0, 4, t, 2.2, w).box(0, t, 0, 4.15, .16, 2.35, C.stone); for (let f = 0; f < 4 + u * 2; f++) { k.windows(-1.65, 1.65, .28 + f * .78, 1.1, 7, 1, f === 2 ? C.glass : C.slate, .26, .4).windows(-1.65, 1.65, .28 + f * .78, -1.1, 7, -1, C.slate, .26, .4); if (f) k.box(-1.1, f * .78 + .1, 1.22, .8, .07, .26, C.dark).box(1.1, f * .78 + .1, 1.22, .8, .07, .26, C.dark); } k.box(0, 0, 1.16, .6, .7, .14, C.stone).box(-1.2, t + .16, 0, .3, .5, .3, C.brick).box(1.2, t + .16, 0, .3, .5, .3, C.brick); },
  clinic(k, b, u = 0) { const t = 1.8 + u * .75; k.box(0, 0, 0, 3.6, t, 2.3, C.white); for (let i = 0; i < u; i++) k.windows(-1.4, 1.4, 1.9 + i * .75, 1.15, 5, 1, C.slate, .3, .4).windows(-1.4, 1.4, 1.9 + i * .75, -1.15, 5, -1, C.slate, .3, .4); k.box(0, t, 0, 3.75, .14, 2.45, C.slate).box(0, 0, 1.1, 1.1, 2.3, .5, C.white).windows(-1.4, -.8, .4, 1.15, 2, 1, C.slate, .3, .45).windows(.8, 1.4, .4, 1.15, 2, 1, C.slate, .3, .45).windows(-1.4, -.8, 1.1, 1.15, 2, 1, C.slate, .3, .4).windows(.8, 1.4, 1.1, 1.15, 2, 1, C.slate, .3, .4).box(0, 1.55, 1.36, .5, .14, .04, C.green).box(0, 1.37, 1.36, .14, .5, .04, C.green).windows(0, 0, 0, 1.35, 1, 1, C.wood, .4, .75); },
  school(k, b, u = 0) { const t = 1.5 + u * 1.05; for (let i = 1; i <= u; i++) k.windows(-2.1, 1, .4 + i * 1.05, .9, 6, 1, C.white, .34, .65); k.box(-.5, 0, -.2, 3.8, t, 2.2, C.brick2).gable(-.5, t, -.2, 3.8, .8, 2.2, C.slate, C.brick2).windows(-2.1, 1, .4, .9, 6, 1, C.white, .34, .7).box(1.9, 0, -.2, .9, t + .9, .9, C.brick2).cyl(1.9, t + .9, -.2, .62, .02, .8, C.slate, 4).windows(1.9, 1.9, t + .2, .25, 1, 1, C.glass, .34, .4); },
  vocational(k) { k.box(0, 0, 0, 4.4, 1.5, 2.6, C.wall3); for (let i = 0; i < 3; i++) { const x = -1.46 + i * 1.46; k.quad([x - .73, 1.5, 1.3], [x + .73, 1.5, 1.3], [x + .73, 1.5, -1.3], [x - .73, 1.5, -1.3], C.slate); k.quad([x - .73, 1.5, 1.3], [x - .73, 2.15, 1.3], [x - .73, 2.15, -1.3], [x - .73, 1.5, -1.3], C.glass); k.quad([x - .73, 1.5, -1.3], [x - .73, 2.15, -1.3], [x - .73, 2.15, 1.3], [x - .73, 1.5, 1.3], C.glass); k.quad([x - .73, 2.15, 1.3], [x + .73, 1.5, 1.3], [x + .73, 1.5, -1.3], [x - .73, 2.15, -1.3], C.slate); k.tri([x - .73, 1.5, 1.3], [x + .73, 1.5, 1.3], [x - .73, 2.15, 1.3], C.wall3); k.tri([x + .73, 1.5, -1.3], [x - .73, 1.5, -1.3], [x - .73, 2.15, -1.3], C.wall3); } k.windows(-1.7, 1.7, .35, 1.3, 5, 1, C.slate, .45, .7).cyl(1.7, 1.5, -.7, .16, .13, 1.6, C.brick, 6); },
  hall(k, b, u = 0) { const t = 1.5 + u * 1.2; if (u) k.cyl(0, 1.42, -.2, 1.68, 1.68, .14, C.stone, 12); k.cyl(0, 0, -.2, 1.55, 1.55, t, C.wall, 12).cyl(0, t, -.2, 1.8, .5, 1, C.roof, 12).cyl(0, t + 1, -.2, .5, .5, .45, C.wall, 12).cyl(0, t + 1.45, -.2, .65, .02, .75, C.yellow, 12); for (const x of [-.75, -.25, .25, .75]) k.cyl(x, 0, 1.7, .1, .1, 1.2, C.white, 6); k.box(0, 1.2, 1.6, 2, .16, .7, C.stone).box(0, -.02, 1.7, 2.2, .1, 1, C.stone); },
  mill(k) { k.box(-.6, 0, 0, 6.2, 2.7, 3.4, C.brick); for (let i = 0; i < 2; i++) k.gable(-.6, 2.7, -.85 + i * 1.7, 6.2, .75, 1.6, C.slate, C.brick); for (const y of [.45, 1.6]) k.windows(-3.3, 2.1, y, 1.7, 9, 1, C.glass, .34, .65).windows(-3.3, 2.1, y, -1.7, 9, -1, C.slate, .34, .65); k.box(3.1, 0, -.6, 1.2, 1.5, 2, C.brick2).cyl(3.1, 0, 1, .42, .28, 5.4, C.brick2, 10).cyl(3.1, 5, 1, .36, .36, .2, C.white, 10); },
  kiln(k) { k.cyl(-1.3, 0, -.4, 1.5, 1.35, 1.1, C.brick2, 14).cyl(-1.3, 1.1, -.4, 1.35, .4, .7, C.brick, 14).cyl(-1.3, 1.6, -.4, .36, .26, 3.4, C.brick2, 10).box(1.8, 0, -.6, 2.6, 1.2, 2.6, C.wood).gable(1.8, 1.2, -.6, 2.6, .7, 2.6, C.roof2, C.wood); for (let i = 0; i < 5; i++) k.box(-.2 + i * .75, 0, 1.6 + (i % 2) * .3, .55, .3 + (i % 3) * .14, .4, C.brick); },
  harbour(k) { k.box(-.6, 0, 0, 4, 1.7, 2.6, C.wood).gable(-.6, 1.7, 0, 4, 1, 2.6, C.roof, C.wood).windows(-1.8, .6, .1, 1.3, 3, 1, C.dark, .7, 1).box(2.1, 0, .3, .9, .5, .9, C.wood).box(2.2, .5, .3, .5, .4, .5, C.yellow).box(1.9, 0, -.9, .7, .6, .7, C.blue); },
  works(k, b, u = 0, firm = 'cannery') { // one hall at first, the second beside it on the same reserved ground
    const [w, r] = { cannery: [C.white, C.blue], furniture: [C.wood, C.roof2], engines: [C.brick, C.slate], appliances: [C.white, C.red] }[firm]; for (const x of u ? [-1.3, 1.3] : [-1.3]) { const h = u > (x < 0 ? 1 : 2) ? 3.1 : 1.7; /* the third and fourth hall stand on top of the first two */ if (h > 2) k.windows(x - .7, x + .7, 2.1, 1, 2, 1, C.glass, .4, .6); k.box(x, 0, -.3, 2.3, h, 2.6, w).gableZ(x, h, -.3, 2.3, .75, 2.6, r, w).windows(x - .7, x + .7, .7, 1, 2, 1, C.glass, .4, .6).windows(x, x, 0, 1, 1, 1, C.dark, .5, .95).windows(x - .7, x + .7, .7, -1.6, 3, -1, C.slate, .36, .6); }
    if (!u) { if (firm === 'furniture') for (const [i, y] of [[0, 0], [1, 0], [2, 0], [.5, .28], [1.5, .28]]) k.box(.75 + i * .34, y, -.3, .28, .26, 2, C.wood, C.wall2); else if (firm === 'cannery') for (let i = 0; i < 6; i++) k.cyl(.7 + (i % 3) * .55, 0, -1 + (i > 2) * .7, .22, .22, .5, i % 2 ? C.blue : C.wood, 8); else k.box(1.2, 0, -.6, 1.2, .5, 1, C.dark).cyl(1.2, .5, -.6, .3, .3, .5, C.red, 8); }
  },
  station(k, b, u = 0) { // each new station adds a boiler house and a chimney
    k.box(.3, 0, .1, 3.6, 1.9, 2.6, C.brick).gable(.3, 1.9, .1, 3.6, .7, 2.6, C.slate, C.brick).windows(-1, 1.6, .4, 1.4, 4, 1, C.glass, .4, 1).windows(-1, 1.6, .4, -1.2, 4, -1, C.glass, .4, 1);
    for (let i = 0; i <= u; i++) k.cyl(-1.95, 0, .95 - i * .62, .27, .19, 4.6 - (i % 2) * .5, C.brick2, 10).cyl(-1.95, 4.3 - (i % 2) * .5, .95 - i * .62, .24, .24, .16, C.white, 10);
    for (let i = 0; i < u; i++) k.box(-.5 + i * 1, 1.9, .1, .7, 1.1, 1.3, C.brick2);
  },
  farm() {}, park() {},
};
const CHIMNEY = { mill: [3.1, 5.4, 1], kiln: [-1.3, 5, -.4], station: [-1.95, 4.6, .95] };

export function makeView(host, town, on) {
  const gl = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false; host.prepend(gl.domElement);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(36, 1, 1, 520); scene.fog = new T.Fog('#cfe6e6', 150, 420);
  scene.add(new T.HemisphereLight('#e8f4ff', '#a08b62', 1.5)); const sun = new T.DirectionalLight('#fff0cf', 2.7); sun.position.set(-50, 74, 46); sun.target.position.set(64, 0, 62); sun.position.add(sun.target.position); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -84, right: 84, top: 84, bottom: -84, near: 5, far: 240 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; scene.add(sun, sun.target);
  const mat = new T.MeshLambertMaterial({ vertexColors: true }), walls = mat.clone(), soil = mat.clone(), H = (x, z) => heightAt(town.h, x, z);
  { // sky
    const s = document.createElement('canvas'); s.width = 4; s.height = 128; const x = s.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#7fbccb'); g.addColorStop(.6, '#cfe6e6'); g.addColorStop(1, '#f4ead0'); x.fillStyle = g; x.fillRect(0, 0, 4, 128); const t = new T.CanvasTexture(s); t.colorSpace = T.SRGBColorSpace; scene.background = t;
  }
  // Ground, drawn as a model town with cut edges
  const N = SIZE + 1, ground = new T.BufferGeometry();
  { const p = [], c = [], ix = [], a = rgb(C.grass), d = rgb(C.dry), o = new T.Color();
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const y = town.h[z * N + x], g = Math.max(Math.abs(town.h[z * N + Math.min(SIZE, x + 1)] - y), Math.abs(town.h[Math.min(SIZE, z + 1) * N + x] - y)); p.push(x, y, z); const n = Math.sin(x * .7 + z * .3) * .5 + Math.sin(x * .13 - z * .21) * .5; o.copy(a).lerp(d, .35 + n * .3); if (g > .75 || y > 11) o.lerp(rgb(C.rock), Math.min(1, (g - .6) * 1.6 + (y > 11 ? .4 : 0))); if (y < 1.05) o.lerp(rgb(C.sand), Math.min(1, (1.05 - y) * 2.2)); if (y < -.1) o.lerp(rgb(C.bed), Math.min(1, -y)); c.push(o.r, o.g, o.b); }
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) { const i = z * N + x; ix.push(i, i + N, i + 1, i + 1, i + N, i + N + 1); }
    ground.setAttribute('position', new T.Float32BufferAttribute(p, 3)); ground.setAttribute('color', new T.Float32BufferAttribute(c, 3)); ground.setIndex(ix); ground.computeVertexNormals(); const m = new T.Mesh(ground, soil); m.receiveShadow = true; m.castShadow = true; scene.add(m);
    const k = new Kit(), D = -5, e = C.earth; for (let i = 0; i < SIZE; i++) { const h = (x, z) => town.h[z * N + x]; k.quad([i, D, SIZE], [i + 1, D, SIZE], [i + 1, h(i + 1, SIZE), SIZE], [i, h(i, SIZE), SIZE], e); k.quad([i + 1, D, 0], [i, D, 0], [i, h(i, 0), 0], [i + 1, h(i + 1, 0), 0], e); k.quad([SIZE, D, i + 1], [SIZE, D, i], [SIZE, h(SIZE, i), i], [SIZE, h(SIZE, i + 1), i + 1], e); k.quad([0, D, i], [0, D, i + 1], [0, h(0, i + 1), i + 1], [0, h(0, i), i], e); } scene.add(k.mesh(mat));
  }
  const water = new T.Mesh(new T.BoxGeometry(SIZE - .05, 4.9, SIZE - .05), new T.MeshPhongMaterial({ color: C.sea, transparent: true, opacity: .8, shininess: 90, specular: '#9fd8d8' })); water.position.set(SIZE / 2, -2.45, SIZE / 2); scene.add(water);

  // Roads and the bridge
  const link = town.link, m2 = town.roads[1];
  function ribbon(k, r, i0, i1, lift, w = ROAD, color = C.road) { for (let i = i0; i < i1; i++) { const f = j => { const a = r.pts[Math.max(0, j - 1)], b = r.pts[Math.min(r.pts.length - 1, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * w, nz = (b[0] - a[0]) / l * w, [x, z] = r.pts[j], y = r.y[j] + lift; return [[x - nx, y, z - nz], [x + nx, y, z + nz]]; }, [a, b] = f(i), [c, d] = f(i + 1), dn = p => [p[0], p[1] - .4, p[2]]; k.quad(b, d, c, a, color); k.quad(dn(a), a, c, dn(c), C.kerb); k.quad(dn(c), c, a, dn(a), C.kerb); k.quad(dn(d), d, b, dn(b), C.kerb); k.quad(dn(b), b, d, dn(d), C.kerb); } }
  { const k = new Kit(); for (const r of town.roads) if (r.land) continue; else if (r === m2) { ribbon(k, r, 0, link.from, .04); ribbon(k, r, link.to, r.pts.length - 1, .04); } else ribbon(k, r, 0, r.pts.length - 1, r.kind === 'main' ? .04 : .02); const p = town.pier; k.box(p.x, p.y - .2, (p.z0 + p.z1) / 2, p.w, .22, p.z1 - p.z0, C.wood); for (let z = p.z0 + 1.6; z < p.z1; z += 1.8) for (const s of [-1, 1]) k.box(p.x + s * (p.w / 2 - .15), -2.4, z, .2, 3.6, .2, C.dark); k.box(p.x + .7, p.y, p.z1 - 1.2, .18, 2.4, .18, C.dark).box(p.x + .1, p.y + 2.3, p.z1 - 1.2, 1.7, .14, .14, C.dark); scene.add(k.mesh(mat)); }
  let bridge = null, bridgeAt = -1, streets = null, streetsAt = '';
  /** The streets of new land grow from the town outwards while the crew works. Then the trees in their way are gone, too. */
  function drawLand(S) {
    const part = {}; for (const d in town.land || {}) { const p = S.projects.find(p => p.plan === 'land' && p.d === d); part[d] = S.lots.some(l => l.land && l.d === d && l.kind !== 'taken') ? 1 : p ? Math.floor(p.done * 5) / 20 : 0; }
    const key = JSON.stringify(part); if (key === streetsAt) return; streetsAt = key; if (streets) { scene.remove(streets); streets.geometry.dispose(); streets = null; }
    const k = new Kit(); for (const d in part) if (part[d] > 0) { const list = town.roads.filter(r => r.land === d), all = list.reduce((n, r) => n + r.pts.length - 1, 0); let left = Math.ceil(all * part[d]); for (const r of list) { const n = Math.min(left, r.pts.length - 1); if (n > 0) ribbon(k, r, 0, n, .02); left -= n; } }
    if (k.p.length) scene.add(streets = k.mesh(mat)); plant(d => part[d] > 0); gl.shadowMap.needsUpdate = true;
  }
  function drawBridge(part, shut) { // 0..1; the pillars come first, then the deck grows from one bank
    const key = Math.round(part * 12) + (shut ? 100 : 0); if (key === bridgeAt) return; bridgeAt = key; if (bridge) { scene.remove(bridge); bridge.geometry.dispose(); bridge = null; } if (part <= 0) return;
    const k = new Kit(), { from, to } = link, piers = []; for (let i = link.b0 + 5; i <= link.b1 - 4; i += 7) piers.push(i); const np = Math.ceil(Math.min(1, part * 2) * piers.length);
    for (const i of piers.slice(0, np)) { const [x, z] = m2.pts[i], [a, b] = m2.pts[i + 1], ry = Math.atan2(a - x, b - z); k.at(x, 0, z, ry); const y = Math.min(H(x, z), 0) - .8; k.box(0, y, 0, 1.7, m2.y[i] - .3 - y, .55, C.stone); } k.at(0, 0, 0);
    const end = from + Math.round((to - from) * Math.max(0, part * 2 - 1)); const hole = Math.round((from + to) / 2);
    for (const [a, b] of shut ? [[from, hole - 3], [hole + 3, to]] : [[from, end]]) if (b > a) { ribbon(k, m2, a, b, .05, ROAD + .12, C.road); for (let i = a; i < b; i += 1) { const [x, z] = m2.pts[i], [u, v] = m2.pts[i + 1], ry = Math.atan2(u - x, v - z); k.at((x + u) / 2, (m2.y[i] + m2.y[i + 1]) / 2 + .04, (z + v) / 2, ry); for (const s of [-1, 1]) { k.box(s * (ROAD + .1), .3, 0, .07, .07, .54, C.red); if (i % 2) k.box(s * (ROAD + .1), -.1, 0, .08, .45, .08, C.red); } } k.at(0, 0, 0); }
    if (k.p.length) scene.add(bridge = k.mesh(mat));
  }

  // Buildings: one mesh for everything standing, one for sites
  const place = (k, b) => { const fx = b.uz * b.side, fz = -b.ux * b.side; return k.at(b.x, b.y, b.z, Math.atan2(fx, fz)); };
  function draped(k, b, x0, x1, z0, z1, n, m, lift, color) { const fx = b.uz * b.side, fz = -b.ux * b.side, w = (u, v) => { const x = b.x + fz * u + fx * v, z = b.z - fx * u + fz * v; return [x, H(x, z) + lift, z]; }; k.at(0, 0, 0); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = x0 + (x1 - x0) * i / n, c = x0 + (x1 - x0) * (i + 1) / n, d = z0 + (z1 - z0) * j / m, e = z0 + (z1 - z0) * (j + 1) / m; k.quad(w(a, e), w(c, e), w(c, d), w(a, d), typeof color === 'function' ? color(i, j) : color); } return w; }
  function drawLot(k, b, up, firm, shut) {
    if (b.kind === 'farm') { const w = draped(k, b, -3.4, 3.4, -3.6, 1, 17, 12, .1, i => ['#d9b84a', '#c9a53c', '#9fb54e'][(i + b.id) % 3]), h = w(0, 2.4); k.at(h[0], Math.max(h[1], w(-1.4, 3.1)[1], w(1.4, 3.1)[1], w(-1.4, 1.7)[1], w(1.4, 1.7)[1]), h[2], Math.atan2(b.uz * b.side, -b.ux * b.side)); k.box(0, -1, 0, 2.6, 1, 1.5, C.stone).box(-.4, 0, 0, 1.8, .95, 1.4, C.wall).gable(-.4, .95, 0, 1.8, .7, 1.4, C.roof2, C.wall).box(.95, 0, 0, .8, .7, 1.3, C.wood).windows(-.4, -.4, 0, .7, 1, 1, C.wood, .3, .6); return; }
    if (b.kind === 'park') { const w = draped(k, b, -2.4, 2.4, -2.1, 2.1, 12, 10, .1, (i, j) => (i === 5 || i === 6 || j === 5 ? C.road : '#79a84f')); for (const [x, z, s] of [[-1.8, -1.5, 1.6], [-1.9, 1.2, 1.3], [1.8, -1.5, 1.5], [1.7, 1.3, 1.7], [-1, -1.6, 1.2], [1, 1.5, 1.1]]) { const q = w(x, z); k.tree(...q, s, '#4f8a3e'); } const q = w(0, 0); k.cyl(q[0], q[1] - .1, q[2], .7, .7, .3, C.white, 8); for (let i = 0; i < 6; i++) k.cyl(q[0] + Math.cos(i * 1.047) * .58, q[1] + .1, q[2] + Math.sin(i * 1.047) * .58, .04, .04, .9, C.white, 4); k.cyl(q[0], q[1] + 1, q[2], .85, .03, .5, C.blue, 8); return; }
    place(k, b).box(0, b.lo - b.y - .3, 0, b.w - .25, b.y - b.lo + .3, b.d - .25, C.stone); DRAW[b.kind](k, b, up, firm, shut);
  }
  function drawSite(k, b, part, on, up = 0) { place(k, b); const w = b.w - .4, d = b.d - .4; if (on) { const h = { clinic: 2.8, school: 3.2, hall: 3, flats: 5.1 }[b.kind] + up; for (const x of [-1, 0, 1]) for (const z of [-1, 1]) k.box(x * (w / 2 + .1), 0, z * (d / 2 + .1), .07, h, .07, C.yellow); for (const y of [.45, .75, .98]) for (const z of [-1, 1]) k.box(0, h * y, z * (d / 2 + .1), w + .2, .06, .07, C.yellow); return; } const h = { cottage: 1.3, flats: 3.4, park: .3, hall: 2.2 }[b.kind] || 1.8; if (b.kind !== 'park') { k.box(0, b.lo - b.y - .3, 0, w, b.y - b.lo + .36, d, C.stone); if (part > .15) k.box(0, 0, 0, w - .3, h * Math.min(1, part), d - .3, C.brick2); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1]]) k.box(x * w / 2, 0, z * d / 2, .07, h + .35, .07, C.yellow); for (const y of [.5, .95]) for (const z of [-1, 1]) k.box(0, h * y, z * d / 2, w, .06, .1, C.yellow); } else { for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(x * w / 2, -.4, z * d / 2, .08, .9, .08, C.yellow); } k.box(w * .2, 0, d / 2 + .1, .5, .2, .3, C.wood); }
  /** The sign, the awning and the bench of a youth centre, in front of the house where it rents its rooms */
  function sign(k, b) { place(k, b); const z = b.d / 2 - .1; for (let i = 0; i < 4; i++) k.quad([-.6 + i * .3, .72, z + .4], [-.3 + i * .3, .72, z + .4], [-.3 + i * .3, .92, z - .1], [-.6 + i * .3, .92, z - .1], i % 2 ? C.white : C.green); k.box(0, .95, z + .02, 1.1, .26, .06, C.yellow).box(-.95, 0, z + .15, .07, 1.9, .07, C.wood).box(-.68, 1.5, z + .15, .5, .34, .04, C.green); }
  /** Which shop each home stands nearest to, so that a street can look the way it is */
  const streetOf = (b, shops) => shops.reduce((a, s) => { const d = Math.hypot(s.b.x - b.x, s.b.z - b.z) + (s.b.district === b.district ? 0 : 60); return d < a[0] ? [d, s] : a; }, [1e9, null])[1];
  // Four lamps in the street of each shop. They go dark one at a time where much is stolen.
  const LAMPS = 48, posts = new T.InstancedMesh((() => { const k = new Kit(); k.cyl(0, 0, 0, .05, .035, 1.35, C.dark, 5).box(0, 1.33, 0, .2, .04, .2, C.dark).box(0, 1.54, 0, .22, .05, .22, C.dark); return k.mesh(mat).geometry; })(), mat, LAMPS), bulbs = new T.InstancedMesh(new T.BoxGeometry(.15, .18, .15), new T.MeshBasicMaterial(), LAMPS); posts.castShadow = true; posts.frustumCulled = bulbs.frustumCulled = false; scene.add(posts, bulbs);
  const stands = new Map();
  function lampsOf(b) {
    if (stands.has(b.id)) return stands.get(b.id);
    const r = town.roads[b.road], all = town.roads.flatMap(r => r.pts), out = [], free = (x, z) => H(x, z) > .3 && !all.some(p => Math.hypot(p[0] - x, p[1] - z) < ROAD + .12) && !town.lots.some(o => { const dx = x - o.x, dz = z - o.z; return Math.abs(dx * o.ux + dz * o.uz) < o.w / 2 + .1 && Math.abs(-dx * o.uz + dz * o.ux) < o.d / 2 + .1; }) && !town.trees.some(t => Math.hypot(t[0] - x, t[2] - z) < .5);
    for (const o of [3, -3, 7, -7, 5, -5, 9, -9, 11, -11, 13, -13]) for (const s of [1, -1]) { const i = b.at + o; if (out.length > 3 || i < 1 || i >= r.pts.length - 1) continue; const [x, z] = r.pts[i], [u, v] = r.pts[i + 1], l = Math.hypot(u - x, v - z) || 1, px = x - (v - z) / l * (ROAD + .24) * s, pz = z + (u - x) / l * (ROAD + .24) * s; if (free(px, pz) && !out.some(q => Math.hypot(q[0] - px, q[1] - pz) < 2)) out.push([px, pz]); }
    stands.set(b.id, out); return out;
  }
  function lamps(shops) {
    let n = 0; for (const { b, bad } of shops) lampsOf(b).forEach(([x, z], i) => { if (n >= LAMPS) return; const dark = i < bad, y = H(x, z) - .03; D.position.set(x, y, z); D.scale.setScalar(.78); D.rotation.set(dark ? .16 : 0, i * 1.7, dark ? .1 : 0); D.updateMatrix(); posts.setMatrixAt(n, D.matrix); D.translateY(1.45 * .78); D.updateMatrix(); bulbs.setMatrixAt(n, D.matrix); bulbs.setColorAt(n++, rgb(dark ? '#3a3836' : '#ffd977')); });
    for (const m of [posts, bulbs]) { m.count = n; m.instanceMatrix.needsUpdate = true; } if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
  }
  let built = null, sig = '', paint = null, plain = null; const live = new Map(), part = new Map(); // part: which corners of the mesh belong to a building
  /** A lens: buildings in the list get its colour, everything else turns grey. Null shows the town as it is. */
  function wash(list) { paint = list; for (const m of [mat, soil]) m.color.set(list ? '#8b9499' : '#ffffff'); if (!built) return; const at = built.geometry.attributes.color, c = at.array; c.set(plain); if (list) { for (let i = 0; i < c.length; i += 3) c[i] = c[i + 1] = c[i + 2] = (c[i] * .3 + c[i + 1] * .55 + c[i + 2] * .15) * .5; for (const id in list) { const r = part.get(+id); if (!r) continue; const q = rgb(list[id]); for (let i = r[0]; i < r[1]; i += 3) { const l = .45 + (plain[i] * .3 + plain[i + 1] * .55 + plain[i + 2] * .15) * .9; c[i] = q.r * l; c[i + 1] = q.g * l; c[i + 2] = q.b * l; } } } at.needsUpdate = true; }
  function refresh(S) {
    const look = S.lots.filter(l => l.on && l.kind === 'shop').map(l => { const x = S.stores?.list.find(x => x.lot === l.id); return { b: town.lots[l.id], shut: shutters(x?.shut), bad: neglect(x?.theft) }; }), clubs = Object.keys(S.centre || {}).map(d => rooms(S, town, d)).filter(x => x != null);
    const on = S.lots.filter(l => l.on || l.rise), sites = S.projects.map(p => ({ lot: siteOf(S, p), done: p.done })).filter(p => p.lot != null), s = on.map(l => l.id + 'u' + (l.up || 0) + (l.rise ? 'r' + (l.rise >> 1) : '')).join() + '|' + sites.map(p => p.lot + ':' + Math.floor(p.done * 3)).join() + '|' + look.map(x => x.b.id + ':' + x.shut + ':' + x.bad).join() + '|' + clubs.join();
    const bp = S.projects.find(p => p.plan === 'bridge'); drawLand(S); drawBridge(S.bridge.open ? 1 : bp ? Math.max(.02, bp.done / 4 * .97) : 0, S.bridge.shut > 0); life.sync(S); dress(); stack(S); rails(S); meet(S);
    if (s === sig) return; sig = s; const k = new Kit(); live.clear(); part.clear();
    for (const l of on) { const b = town.lots[l.id], c0 = k.c.length; if (l.rise) drawSite(k, b, 1 - l.rise / (b.kind === 'works' ? 20 : 10)); else { drawLot(k, b, l.up || 0, S.firms.find(f => f.lot === l.id)?.k, look.find(x => x.b === b)?.shut); if (clubs.includes(l.id)) sign(k, b); live.set(l.id, b); const bad = ['cottage', 'flats', 'shop'].includes(l.kind) && streetOf(b, look)?.bad; if (bad) { const q = rgb('#6b655c'), m = bad * .11; for (let i = c0; i < k.c.length; i += 3) { k.c[i] += (q.r - k.c[i]) * m; k.c[i + 1] += (q.g - k.c[i + 1]) * m; k.c[i + 2] += (q.b - k.c[i + 2]) * m; } } } part.set(l.id, [c0, k.c.length]); } for (const p of sites) { const l = S.lots.find(l => l.id === p.lot); drawSite(k, town.lots[p.lot], p.done / 4, !!l.on, l.up || 0); }
    lamps(look);
    if (built) { scene.remove(built); built.geometry.dispose(); } k.at(0, 0, 0); scene.add(built = k.mesh(walls)); plain = built.geometry.attributes.color.array.slice(); if (paint) wash(paint); gl.shadowMap.needsUpdate = true;
  }

  // Trees change colour with the seasons
  const D = new T.Object3D(), inst = (geo, m, n, shadow) => { const q = new T.InstancedMesh(geo, m, Math.max(1, n)); q.castShadow = !!shadow; q.frustumCulled = false; scene.add(q); return q; }, one = f => { const k = new Kit(); f(k); return k.mesh(mat).geometry; };
  const leaf = [new T.MeshLambertMaterial({ vertexColors: true }), new T.MeshLambertMaterial({ vertexColors: true })], tr = [[], []]; for (const t of town.trees) tr[t[4] < .45 ? 0 : 1].push(t);
  const forest = [inst(one(k => { k.cyl(0, 0, 0, .1, .07, .5, C.wood, 5, false); k.cyl(0, .4, 0, .62, .3, .8, '#4c7a4a', 6).cyl(0, 1, 0, .45, .02, .95, '#55864f', 6); }), leaf[0], tr[0].length, 1), inst(one(k => k.tree(0, 0, 0, 1.7, '#7fa850')), leaf[1], tr[1].length, 1)];
  function plant(felled) { forest.forEach((f, i) => { f.count = tr[i].length; tr[i].forEach(([x, y, z, s, r, d], j) => { D.position.set(x, y - .08, z); D.scale.setScalar(d && felled(d) ? 0 : s); D.rotation.set(0, r * 40, 0); D.updateMatrix(); f.setMatrixAt(j, D.matrix); }); f.instanceMatrix.needsUpdate = true; }); }
  plant(() => false);
  const SEASON = ['#e8ffd8', '#ffffff', '#ffb163', '#cfc9bd'];

  // Things that move: people, carts, the ferry, ships, smoke
  // Where everybody is comes from life.js, which reads the real numbers. Here they only get a shape and a colour.
  const life = makeLife(town), CROWD = 364, SEATS = 40; // the last figures ride: 16 on the main road, 8 on each line to new land
  const TRADE = { kiln: '#b4523a', farm: '#e0b83e', mill: '#2d6f8a', shop: '#8a5aa0', service: '#8a5aa0', port: '#3fa7a0', build: '#ee8a2a', clinic: '#ffffff', school: '#4d8a4a', pension: '#a9a39a', owner: '#35302e', out: '#5f5a57', strike: '#e0a02f', patrol: '#1f2f52', cannery: '#7fb6d8', furniture: '#8a5f3c', engines: '#7a2f2a', appliances: '#d86a8a', pupil: '#e8564a', street: '#e8564a' };
  const LOAD = { bricks: '#c2583c', food: '#e6c04a', cloth: '#6f9fc4', tea: '#6d8a4a', coal: '#2b2a2e', machines: '#8b9298', timber: '#a9784a', fish: '#9cc3d6', furniture: '#7d4a3a', engines: '#4b4a50', appliances: '#f0ece2' };
  const figure = inst(one(k => k.cyl(0, 0, 0, .13, .09, .34, C.white, 6).cyl(0, .34, 0, .09, .07, .16, '#a06a48', 6)), new T.MeshLambertMaterial({ vertexColors: true }), CROWD);
  const carts = inst(one(k => k.box(0, .16, 0, .5, .2, .8, C.wood).box(0, .1, .85, .26, .42, .55, C.roof2).cyl(0, .5, 1.05, .1, .08, .2, C.roof2, 5)), mat, 24);
  const loads = inst(one(k => k.box(0, 0, 0, .42, .24, .62, C.white)), new T.MeshLambertMaterial({ vertexColors: true }), 110);
  // What lies in each building, as crates along the free side that faces the viewer. One crate for each cart load, up to 6 of one good and 12 in all.
  const CRATE = { food: 100, tea: 100, coal: 30, cloth: 200, timber: 6, bricks: 9, machines: 2, fish: 13, furniture: 6, engines: 3, appliances: 10 }, PILES = 260;
  const piles = inst(one(k => k.box(0, 0, 0, .3, .24, .3, C.white)), new T.MeshLambertMaterial({ vertexColors: true }), PILES, true); piles.count = 0; let heap = '';
  const yards = new Map(); // for each building: the places for one row of six crates, on free ground
  function yard(b) {
    if (yards.has(b.id)) return yards.get(b.id);
    const fx = b.uz * b.side, fz = -b.ux * b.side, inside = (o, x, z) => Math.abs((x - o.x) * o.ux + (z - o.z) * o.uz) < o.w / 2 + .15 && Math.abs(-(x - o.x) * o.uz + (z - o.z) * o.ux) < o.d / 2 + .15;
    const near = town.lots.filter(o => o !== b && Math.hypot(o.x - b.x, o.z - b.z) < 14), pts = town.roads.flatMap(r => r.pts).filter(p => Math.hypot(p[0] - b.x, p[1] - b.z) < 9), trees = town.trees.filter(t => Math.hypot(t[0] - b.x, t[2] - b.z) < 9);
    const sides = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([p, q]) => ({ z: -fx * p + fz * q, row: Array.from({ length: 6 }, (_, i) => { const s = (i - 2.5) * .33, u = p ? p * (b.w / 2 + .2) : s, v = q ? q * (b.d / 2 + .2) : s; return [b.x + fz * u + fx * v, b.z - fx * u + fz * v]; }) })).sort((a, c) => c.z - a.z);
    const clear = ([x, z]) => H(x, z) > .3 && !near.some(o => inside(o, x, z)) && !pts.some(p => Math.hypot(p[0] - x, p[1] - z) < ROAD + .35) && !trees.some(t => Math.hypot(t[0] - x, t[2] - z) < .7);
    const best = sides.reduce((a, c) => (c.row.filter(clear).length > a.row.filter(clear).length ? c : a)), row = best.row.filter(clear); yards.set(b.id, row); return row;
  }
  function stack(S) {
    const list = (S.stores?.list || []).filter(x => S.lots[x.lot]?.on).map(x => [x.lot, Object.entries(x.goods).filter(([g, n]) => n > 0 && CRATE[g]).flatMap(([g, n]) => Array(Math.min(6, Math.ceil(n / CRATE[g]))).fill(g)).slice(0, 12)]), key = JSON.stringify(list); if (key === heap) return; heap = key;
    let n = 0; for (const [id, goods] of list) { const b = town.lots[id], fx = b.uz * b.side, fz = -b.ux * b.side, row = yard(b), m = row.length; goods.forEach((g, i) => { if (n >= PILES || i >= m * 2) return; const [x, z] = row[i % m]; D.position.set(x, H(x, z) - .03 + (i >= m ? .24 : 0), z); D.rotation.set(0, Math.atan2(fx, fz) + (i * 7 % 5 - 2) * .06, 0); D.scale.setScalar(1); D.updateMatrix(); piles.setMatrixAt(n, D.matrix); piles.setColorAt(n++, rgb(LOAD[g])); }); }
    piles.count = n; piles.instanceMatrix.needsUpdate = true; if (piles.instanceColor) piles.instanceColor.needsUpdate = true; gl.shadowMap.needsUpdate = true;
  }
  const tint = ['#c8452f', '#2d6f8a', '#edb33c', '#4d7a4a', '#f3e8d2', '#7b5a8c'].map(c => new T.Color(c));
  // Politics in the street: a rally where the opponent campaigns, pickets at the gate, a crowd at the town hall, posters
  const crowd = inst(one(k => k.cyl(0, 0, 0, .13, .09, .34, C.white, 6).cyl(0, .34, 0, .09, .07, .16, '#a06a48', 6)), new T.MeshLambertMaterial({ vertexColors: true }), 72), boards = inst(one(k => k.cyl(0, 0, 0, .03, .03, 1, C.wood, 4).box(0, .75, 0, .62, .4, .05, C.white)), new T.MeshLambertMaterial({ vertexColors: true }), 24); crowd.count = boards.count = 0;
  const SIDE = { cutter: '#2f5f9a', spender: '#8a4a9a', hard: '#a82a24', reform: '#2f8a5a' }, PROTEST = '#e0a02f'; let gather = '';
  const street = (x, z) => { let r = null, j = 0, d = 1e9; for (const q of town.roads) q.pts.forEach((p, i) => { const e = Math.hypot(p[0] - x, p[1] - z); if (e < d) { d = e; r = q; j = i; } }); return [r, j]; };
  function meet(S) {
    const F = S.foe, at = [], hall = town.lots.find(b => b.kind === 'hall'), mill = town.lots.find(b => b.kind === 'mill'), sum = Object.values(F.pull).reduce((a, b) => a + b, 0) / 12;
    if (F.focus && !F.power) { const b = spot[F.focus.id]; at.push([b.x, b.z, 8 + Math.min(20, Math.round(F.pull[F.focus.id])), SIDE[F.k], 3]); }
    if (S.strike) { const b = S.strike.at === 'mill' ? mill : town.lots.find(l => l.kind === S.strike.at) || mill; at.push([b.x, b.z, 18, PROTEST, 4]); }
    if (S.over2 > 4 && hall) at.push([hall.x, hall.z, 24, PROTEST, 5]);
    if (F.power && S.week < F.busy) { const g = S.groups.find(g => F.pull[g.id] === Math.max(...Object.values(F.pull))); if (g) at.push([spot[g.id].x, spot[g.id].z, 12, '#edb33c', 2]); }
    const posters = F.power ? 3 : Math.min(6, Math.round(sum * .6)), key = JSON.stringify([at, posters, F.k]); if (key === gather) return; gather = key;
    let n = 0, m = 0; const put = (mesh, i, r, j, o, s, turn) => { const a = r.pts[Math.max(0, Math.min(r.pts.length - 2, j))], q = Math.max(0, Math.min(r.pts.length - 2, j)), b = r.pts[q + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; D.position.set(a[0] - dz / l * o, r.y[q] + .05, a[1] + dx / l * o); D.rotation.set(0, Math.atan2(dx, dz) + turn, 0); D.scale.setScalar(s); D.updateMatrix(); mesh.setMatrixAt(i, D.matrix); };
    for (const [x, z, size, color, signs] of at) { const [r, j] = street(x, z), w = Math.ceil(size / 4); for (let i = 0; i < size && n < 72; i++) { put(crowd, n, r, j + Math.floor(i / 4) - (w >> 1), (i % 4 - 1.5) * .26 + (i * 7 % 5 - 2) * .03, 1.15, i); crowd.setColorAt(n++, i % 3 ? tint[i % 6] : new T.Color(color)); } for (let i = 0; i < signs && m < 24; i++) { put(boards, m, r, j + Math.round((i + .5) * w / signs) - (w >> 1), i % 2 ? .3 : -.3, 1.3, 1.57); boards.setColorAt(m++, new T.Color(color)); } }
    ['harbour', 'old', 'quarry'].forEach((d, q) => { const [r, j] = street(...town.heart[d]); for (let i = 0; i < Math.ceil((posters - q) / 3) && m < 24; i++) { put(boards, m, r, j + 4 + i * 5 - (j > r.pts.length / 2 ? 14 : 0), .85, 1.1, 0); boards.setColorAt(m++, new T.Color(SIDE[F.k])); } });
    for (const q of [crowd, boards]) { q.count = q === crowd ? n : m; q.instanceMatrix.needsUpdate = true; if (q.instanceColor) q.instanceColor.needsUpdate = true; }
  }
  const m1 = town.roads[0], trunk = [...m1.pts.map((p, i) => [p[0], m1.y[i], p[1]]), ...m2.pts.slice(1).map((p, i) => [p[0], m2.y[i + 1], p[1]])], cut0 = m1.pts.length + link.from - 4, cut1 = m1.pts.length + link.to + 3;
  // Cars appear one by one as families buy them
  const autos = inst(one(k => k.box(0, .1, 0, .4, .2, .95, C.white).box(0, .3, -.05, .34, .2, .48, C.white).box(0, .32, -.05, .36, .13, .4, C.glass)), new T.MeshLambertMaterial({ vertexColors: true }), 16); autos.count = 0; for (let i = 0; i < 16; i++) autos.setColorAt(i, tint[(i * 5) % 6]);
  const drives = Array.from({ length: 16 }, (_, i) => ({ s: (i * 1.7 + .5) * trunk.length / 28, v: (2.6 + (i % 4) * .3) * (i % 2 ? 1 : -1) }));
  const hull = (k, c, l) => { k.box(0, -.25, 0, 1.5, .8, l, c).box(0, -.25, l / 2 + .35, .9, .8, .75, c).box(0, .5, 0, 1.6, .1, l + .1, C.white); };
  const ship = one(k => { hull(k, C.dark, 5.4); k.box(0, .6, -1.2, 1.1, .9, 1.7, C.white).windows(-.3, .3, .95, -.35, 3, 1, C.slate, .2, .25).cyl(0, 1.5, -1.3, .3, .26, 1.1, C.red, 8).box(0, .6, 1.4, 1.1, .5, 1.6, C.wood).cyl(0, .6, .3, .06, .04, 2.4, C.wood, 4); }), boat = new T.Mesh(one(k => { k.box(0, -.15, 0, 1.3, .4, 2.2, C.wood).box(0, .25, .2, .7, .3, .8, C.brick).cyl(.45, .2, -.8, .05, .05, 1, C.dark, 4); }), mat); scene.add(boat); const boat2 = new T.Mesh(boat.geometry, mat); boat2.visible = false; scene.add(boat2);
  // Tram: rails in the middle of the main road, carts keep to the edges once it runs
  const trams = inst(one(k => k.box(0, .1, 0, .34, .14, 1.5, C.dark).box(0, .24, 0, .36, .42, 1.6, C.red).box(0, .66, 0, .32, .07, 1.5, C.white).windows(-.09, .09, .36, .8, 2, 1, C.glass, .12, .2)), mat, 5); trams.count = 0; let tracks = null, laid = '';
  const LINES = Object.keys(town.land || {}), shuttles = Object.fromEntries(LINES.map((d, i) => [d, { pts: track(town, d), s: 5, v: 3, i }])); // one tram goes to and fro on each line to new land
  /** The tracks lie as soon as a line runs. Trams that do not run wait below the ground. */
  function rails(S) {
    const list = [...(S.tram ? [trunk] : []), ...LINES.filter(d => S.lines?.[d]).map(d => shuttles[d].pts)], key = `${!!S.tram} ${LINES.filter(d => S.lines?.[d])}`; if (key === laid || (!laid && !list.length)) return; laid = list.length ? key : '';
    if (tracks) { scene.remove(tracks); tracks.geometry.dispose(); tracks = null; } trams.count = list.length ? 5 : 0; D.position.set(0, -20, 0); D.rotation.set(0, 0, 0); D.scale.setScalar(1); D.updateMatrix(); for (let i = 0; i < 5; i++) trams.setMatrixAt(i, D.matrix); trams.instanceMatrix.needsUpdate = true; if (!list.length) return;
    const k = new Kit(); for (const pts of list) for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz); if (!l) continue; const f = (p, o) => [p[0] - dz / l * o, p[1] + .075, p[2] + dx / l * o]; for (const o of [-.14, .1]) k.quad(f(a, o + .04), f(b, o + .04), f(b, o), f(a, o), C.dark); } scene.add(tracks = k.mesh(mat)); tracks.castShadow = false;
  }
  const rides = [{ s: 4, v: 3 }, { s: trunk.length * .6, v: -3 }];
  const fleet = Array.from({ length: 3 }, (_, i) => { const m = new T.Mesh(ship, mat); m.castShadow = false; m.visible = false; scene.add(m); return { m, t: -1, i }; });
  const puff = new T.InstancedMesh(new T.IcosahedronGeometry(.42, 1), new T.MeshLambertMaterial({ color: '#efece6', transparent: true, opacity: .42, depthWrite: false }), 40); puff.frustumCulled = false; scene.add(puff);
  function sail(kind) { const f = fleet.find(f => f.t < 0); if (f) { f.t = 0; f.kind = kind; } }
  const P = town.pier, sea = [[P.x + 34 > SIZE - 6 ? P.x - 30 : P.x + 34, SIZE - 3], [P.x + 14, SIZE - 5], [P.x + 2.6, P.z1 - 3]];
  const pathAt = t => { const [a, b, c] = sea, u = 1 - t; return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]; };

  // Camera: one finger or left button moves, two fingers or right button turn, wheel or pinch zooms
  const hs = Object.values(town.heart), eye = { x: (Math.min(...hs.map(p => p[0])) + Math.max(...hs.map(p => p[0]))) / 2, z: 74, d: host.clientWidth < host.clientHeight * 1.05 ? 128 : 112, a: -.3 }; let wantEye = null;
  const tilt = () => .5 + .42 * Math.min(1, eye.d / 130);
  function aim() { eye.d = Math.max(13, Math.min(215, eye.d)); eye.x = Math.max(4, Math.min(SIZE - 4, eye.x)); eye.z = Math.max(4, Math.min(SIZE - 4, eye.z)); const p = tilt(), y = Math.max(0, H(eye.x, eye.z)), c = Math.cos(p) * eye.d; cam.position.set(eye.x + Math.sin(eye.a) * c, y + Math.sin(p) * eye.d, eye.z + Math.cos(eye.a) * c); cam.lookAt(eye.x, y + .5, eye.z); }
  const ptr = new Map(); let moved = 0, pinch = null; const cv = gl.domElement;
  const drag = (dx, dy) => { const k = eye.d * .00155 * 780 / Math.max(420, cv.clientHeight), c = Math.cos(eye.a), s = Math.sin(eye.a); eye.x -= (dx * c + dy * s * 1.25) * k; eye.z -= (-dx * s + dy * c * 1.25) * k; };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; pinch = null; wantEye = null; });
  cv.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (ptr.size === 1) { if (e.buttons & 2 || e.shiftKey) eye.a -= dx * .006; else drag(dx, dy); } else if (ptr.size === 2) { const [a, b] = [...ptr.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]), g = Math.atan2(a[1] - b[1], a[0] - b[0]); if (pinch) { eye.d *= pinch[0] / Math.max(20, l); let t = g - pinch[1]; if (t > 3.14) t -= 6.283; if (t < -3.14) t += 6.283; eye.a += t; drag(dx / 2, dy / 2); } pinch = [l, g]; } });
  const up = e => { ptr.delete(e.pointerId); pinch = null; if (moved < 7 && e.type === 'pointerup') pick(e); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => { e.preventDefault(); wantEye = null; eye.d *= Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .0016); }, { passive: false });
  const ray = new T.Raycaster();
  function pick(e) { const r = cv.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); const hit = built && ray.intersectObject(built)[0]; if (!hit) return on.pick(null); let best = null, bd = 9; for (const b of town.lots) { const d = Math.hypot(b.x - hit.point.x, b.z - hit.point.z); if (d < bd && d < (b.w + b.d) / 2) { bd = d; best = b; } } on.pick(best); }
  const V = new T.Vector3();
  /** Finds the place from which everything that stands is in view, between the bar at the top and the sheet at the bottom */
  function fit(now) {
    const was = { ...eye }, w = cv.clientWidth, h = cv.clientHeight, box = [16, w < h ? 84 : 30, w - 16, h - pad - 30], all = [...live.values()]; if (!all.length || !w) return;
    for (let i = 0; i < 12; i++) {
      aim(); cam.updateMatrixWorld(); const p = all.map(b => screen(b.x, b.y + 1, b.z)).filter(Boolean); if (!p.length) break; const xs = p.map(q => q[0]), ys = p.map(q => q[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
      eye.d *= Math.max(.7, Math.min(1.4, Math.max((b - a) / (box[2] - box[0]), (d - c) / (box[3] - box[1])))); drag((box[0] + box[2] - a - b) / 2, (box[1] + box[3] - c - d) / 2);
    }
    aim(); const to = { x: eye.x, z: eye.z, d: eye.d }; if (now) wantEye = null; else { Object.assign(eye, was); wantEye = to; }
  }
  const screen = (x, y, z) => { V.set(x, y, z).project(cam); return V.z < 1 ? [(V.x + 1) / 2 * cv.clientWidth, (1 - V.y) / 2 * cv.clientHeight] : null; };
  let pad = 0; // how much of the picture the sheet covers at the bottom. The town moves up by half of it.
  function size() { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; gl.setSize(w, h, false); cv.style.width = w + 'px'; cv.style.height = h + 'px'; cam.aspect = w / h; cam.fov = w < h ? 48 : 36; cam.setViewOffset(w, h, 0, pad / 2, w, h); } const ro = new ResizeObserver(size); ro.observe(host); size();

  let clock = 0;
  const put = (mesh, i, x, y, z, ry, sx, sy = sx) => { D.position.set(x, y, z); D.rotation.set(0, ry, 0); D.scale.set(sx, sy, sx); D.updateMatrix(); mesh.setMatrixAt(i, D.matrix); };
  const walkers = () => life.guards.concat(life.people); // patrols first, so that they always have a figure
  /** Colours change only when somebody changes jobs, so once a week is enough */
  function dress() {
    walkers().forEach((f, i) => { if (i < CROWD - 16) figure.setColorAt(i, rgb(f.town != null ? TRADE.build : TRADE[f.key] || C.white)); });
    for (let i = CROWD - 16; i < CROWD; i++) figure.setColorAt(i, tint[i % 6]);
    figure.instanceColor.needsUpdate = true;
  }
  /** People, carts with their goods, dockers with a crate, and the ferries */
  function crowds(k) {
    const level = water.position.y + 2.45; life.tick(k, level); let n = 0;
    const all = walkers(); all.forEach((f, i) => {
      if (i >= CROWD - 16) return;
      const act = f.mode === 'spot' ? f.at.act : 'walk', hop = act === 'walk' || act === 'field' || act === 'haul' ? Math.abs(Math.sin(clock * 7 + i)) * .03 : act === 'build' ? Math.abs(Math.sin(clock * 5 + i * 1.7)) * .09 : 0;
      const crate = act === 'sit' && f.long, size = f.hide ? 0 : f.kid ? .78 : f.guard ? 1.35 : 1.15;
      put(figure, i, f.x, f.y + hop + (crate ? .13 : 0), f.z, 0, size, act === 'sit' && !f.hide ? .75 : size);
      if (crate && n < 80) { loads.setColorAt(n, rgb(C.wood)); put(loads, n++, f.x, f.y - .02, f.z, f.i, .72); } // whoever sits at the quay sits on a crate
      if (f.carry && !f.hide && n < 80) { loads.setColorAt(n, rgb(C.wood)); put(loads, n++, f.x, f.y + hop + .58, f.z, 0, .55); }
    });
    for (let i = Math.min(all.length, CROWD - SEATS); i < CROWD; i++) put(figure, i, 0, -9, 0, 0, 0);
    carts.count = Math.min(24, life.carts.length);
    for (let i = 0; i < carts.count; i++) { const c = life.carts[i]; put(carts, i, c.x, c.y, c.z, c.ry, .8); if (c.full) { loads.setColorAt(n, rgb(LOAD[c.good])); put(loads, n++, c.x, c.y + .29, c.z, c.ry, .8); } }
    loads.count = n;
    for (const m of [figure, carts, loads]) m.instanceMatrix.needsUpdate = true; if (loads.instanceColor) loads.instanceColor.needsUpdate = true;
    [boat, boat2].forEach((q, i) => { const b = life.boats[i]; q.visible = b.on; q.position.set(b.x, level + .1 + Math.sin(clock * 2 + i) * .03, b.z); q.rotation.y = b.ry; });
  }
  /** Riders stand on the steps of the trams: as many as are really on their way */
  function board(at) {
    const all = life.riders();
    for (let i = 0; i < 16; i++) { const r = rides[i % 2], j = i >> 1; if (i >= all) continue; const s = r.s + (Math.floor(j / 2) - 1.5) * .7, p = at(s), a = at(s - .7), b = at(s + .7), l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, o = j % 2 ? .25 : -.25; put(figure, CROWD - SEATS + i, p[0] - (b[2] - a[2]) / l * o, p[1] + .2, p[2] + (b[0] - a[0]) / l * o, 0, .9); }
    figure.instanceMatrix.needsUpdate = true;
  }
  /** dt in seconds of picture time, run is 0 when paused */
  function frame(S, dt, run) {
    clock += dt * run; const k = dt * run, open = linked(S);
    if (wantEye) { const f = 1 - Math.exp(-dt * 4.5); for (const q of ['x', 'z', 'd']) eye[q] += (wantEye[q] - eye[q]) * f; if (Math.abs(wantEye.x - eye.x) + Math.abs(wantEye.z - eye.z) + Math.abs(wantEye.d - eye.d) < .1) wantEye = null; }
    aim();
    crowds(k);
    const lane = S.tram ? .5 : .33;
    autos.count = Math.min(16, Math.ceil((S.life?.drive || 0) * 40)); for (let i = 0; i < autos.count; i++) { const c = drives[i], L = trunk.length - 2; c.s += c.v * k * 2; if (c.s < 1 || c.s > L) { c.v = -c.v; c.s = c.s < 1 ? 1 : L; } if (!open && c.s > cut0 && c.s < cut1) { c.s = c.s < (cut0 + cut1) / 2 ? cut0 : cut1; c.v = -c.v; } const j = Math.floor(c.s), f = c.s - j, a = trunk[j], b = trunk[j + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, g = c.v > 0 ? 1 : -1; D.position.set(a[0] + dx * f - dz / l * lane * g, a[1] + (b[1] - a[1]) * f + .05, a[2] + dz * f + dx / l * lane * g); D.rotation.set(0, Math.atan2(dx * g, dz * g), 0); D.scale.setScalar(.85); D.updateMatrix(); autos.setMatrixAt(i, D.matrix); } if (autos.count) autos.instanceMatrix.needsUpdate = true;
    if (S.tram) { const L = trunk.length - 3, at = s => { const j = Math.floor(s), f = s - j, a = trunk[j], b = trunk[j + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; }; if (Math.abs(rides[0].s - rides[1].s) < 5 && (rides[1].s - rides[0].s) * (rides[0].v - rides[1].v) > 0) for (const r of rides) r.v = -r.v; rides.forEach((r, i) => { r.s += r.v * k * (S.bridge.shut ? 0 : 2); if (r.s < 2) { r.s = 2; r.v = Math.abs(r.v); } if (r.s > L) { r.s = L; r.v = -Math.abs(r.v); } const p = at(r.s), a = at(Math.max(0, r.s - .7)), b = at(Math.min(L + 1, r.s + .7)); D.position.set(p[0], p[1] + .05, p[2]); D.rotation.set(0, Math.atan2(b[0] - a[0], b[2] - a[2]), 0); D.scale.setScalar(1); D.updateMatrix(); trams.setMatrixAt(i, D.matrix); }); trams.instanceMatrix.needsUpdate = true; board(p => at(Math.max(0, Math.min(L + 1, p)))); }
    for (const d of LINES) {
      const r = shuttles[d], L = r.pts.length - 2; if (!S.lines?.[d]) continue;
      const at = s => { s = Math.max(0, Math.min(L, s)); const j = Math.floor(s), f = s - j, a = r.pts[j], b = r.pts[j + 1]; return [0, 1, 2].map(q => a[q] + (b[q] - a[q]) * f); };
      r.s += r.v * k * 2; if (r.s < 5) { r.s = 5; r.v = Math.abs(r.v); } if (r.s > L - 1) { r.s = L - 1; r.v = -Math.abs(r.v); } // it stops short of the main road, where the other trams pass
      const p = at(r.s), a = at(r.s - .7), b = at(r.s + .7), l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, all = life.riders(d);
      D.position.set(p[0], p[1] + .05, p[2]); D.rotation.set(0, Math.atan2(b[0] - a[0], b[2] - a[2]), 0); D.scale.setScalar(1); D.updateMatrix(); trams.setMatrixAt(2 + r.i, D.matrix);
      for (let i = 0; i < Math.min(8, all); i++) { const o = i % 2 ? .25 : -.25, q = at(r.s + ((i >> 1) - 1.5) * .7); put(figure, CROWD - SEATS + 16 + r.i * 8 + i, q[0] - (b[2] - a[2]) / l * o, q[1] + .2, q[2] + (b[0] - a[0]) / l * o, 0, .9); }
    }
    if (laid) trams.instanceMatrix.needsUpdate = figure.instanceMatrix.needsUpdate = true;
    { const up = S.water ? .95 : 0; water.position.y += (-2.45 + up - water.position.y) * Math.min(1, dt * .8); }
    for (const f of fleet) { f.m.visible = f.t >= 0; if (f.t < 0) continue; f.t += k * .085; const t = f.t < 1 ? f.t : f.t < 1.6 ? 1 : 2.6 - f.t, q = 1 - (1 - t) * (1 - t); if (f.t > 2.6) { f.t = -1; continue; } const a = pathAt(q), b = pathAt(Math.min(1, q + .01)), c = pathAt(Math.max(0, q - .01)); f.m.position.set(a[0], water.position.y + 2.5 + Math.sin(clock * 1.4 + f.i) * .04, a[1]); f.m.rotation.y = Math.atan2(b[0] - c[0], b[1] - c[1]) + (f.t > 1.6 ? 0 : 0); }
    let n = 0; for (const b of town.lots) { const c = CHIMNEY[b.kind]; if (!c || !live.has(b.id)) continue; const power = b.kind === 'station' ? Math.min(1, coalNeed(S) / 60) * (output(S) > 0 ? 1 : 0) : b.kind === 'mill' ? S.mill.jobs / 82 * (1 - idling(S, 'mill')) : S.kiln.jobs / 86 * (1 - idling(S, 'kiln')), fx = b.uz * b.side, fz = -b.ux * b.side; for (let i = 0; i < 10; i++) { const t = (clock * .09 + i / 10) % 1; D.position.set(b.x + fz * c[0] + fx * c[2] + t * 5, b.y + c[1] + t * 5.5, b.z - fx * c[0] + fz * c[2] - t * 1.6); D.rotation.set(0, 0, 0); D.scale.setScalar(i / 10 < power ? (.45 + t * 2.1) * (t > .8 ? (1 - t) * 5 : 1) : 0); D.updateMatrix(); if (n < 40) puff.setMatrixAt(n++, D.matrix); } } puff.count = n; puff.instanceMatrix.needsUpdate = true;
    const se = Math.floor(S.week % 48 / 12); leaf[1].color.lerp(rgb(paint ? '#8b9499' : SEASON[se]), Math.min(1, dt * (paint ? 6 : 1.5))); leaf[0].color.copy(mat.color);
    gl.render(scene, cam);
  }
  // Where each person stands: at their work or home, each at a different building
  const spot = {}; { const used = new Set(), find = (kind, d, n = 0) => { const l = town.lots.filter(b => b.kind === kind && (!d || b.district === d) && !used.has(b.id)); const b = l[n % l.length]; used.add(b.id); return b; }; const W = { themba: ['kiln'], palesa: ['cottage', 'quarry', 6], baraka: ['farm', 'quarry'], ines: ['shop', 'old'], tomas: ['cottage', 'old', 9], nandi: ['clinic', 'old'], rosa: ['school', 'old'], karel: ['cottage', 'old', 24], amara: ['mill'], davi: ['cottage', 'harbour', 15], jonah: ['harbour'], yara: ['cottage', 'harbour', 3] }; for (const id in W) spot[id] = find(...W[id]); }
  const go = (x, z, d) => { wantEye = { x, z, d: d || eye.d }; };
  return { tint: wash, whole: (now) => fit(now), cover: px => { if (px !== pad) { pad = px; size(); } }, frame, refresh, sail, screen, spot, gl, eye, size, zoom: f => { wantEye = null; eye.d *= f; }, turn: a => (eye.a += a), look: id => { const b = spot[id]; go(b.x, b.z, Math.min(eye.d, 46)); }, lookLot: id => { const b = town.lots[id]; if (b) go(b.x, b.z, Math.min(eye.d, 44)); }, lookBridge: () => { const p = m2.pts[(link.b0 + link.b1) >> 1]; go(p[0], p[1], Math.min(eye.d, 55)); }, bridgeSpot: () => { const i = (link.b0 + link.b1) >> 1; return [m2.pts[i][0], m2.y[i] + 2, m2.pts[i][1]]; }, dispose: () => { ro.disconnect(); gl.dispose(); cv.remove(); } };
}
