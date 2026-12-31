// Moving people, carters, carts, loads, ferries, ships, cars and trams as one block of numbers for MultiMesh.buffer.
// Pure module: no DOM, no page imports, no Godot. Input is the plain moving object (movingOf shape) plus time/speed.
// Buffer layout per instance in Compatibility (20 floats): 12 transform (rows xx,yx,zx,ox / xy,yy,zy,oy / xz,yz,zz,oz),
// 4 colour, 4 custom data. Custom data and colour channels are half floats on the GPU; integer flags survive exactly.

export const MOVES = ['idle', 'walk', 'sit', 'build', 'haul', 'field', 'queue', 'play', 'strike'];
const HATS = new Map([['farm', 1], ['build', 2], ['owner', 3]]);
const CLOTHES_HEX = {
  kiln: 'b4523a', farm: 'e0b83e', mill: '2d6f8a', shop: '8a5aa0', service: '8a5aa0',
  port: '3fa7a0', build: 'ee8a2a', clinic: 'ffffff', school: '4d8a4a', pupil: 'e8564a',
  street: 'e8564a', pension: 'a9a39a', owner: '35302e', out: '5f5a57', strike: 'e0a02f',
  patrol: '1f2f52', cannery: '7fb6d8', furniture: '8a5f3c', engines: '7a2f2a', appliances: 'd86a8a',
};
const PAINT_HEX = ['c8452f', '2d6f8a', 'edb33c', '4d7a4a', 'f3e8d2', '7b5a8c'];
export const CRATE_KEYS = ['cratebricks', 'cratefood', 'cratecloth', 'cratetea', 'cratecoal', 'cratemachines', 'cratetimber', 'cratefish', 'cratefurniture', 'crateengines', 'crateappliances'];

// Slot order is shared with TownBuilder._setup_crowd_slots(). Keep both lists in this exact order.
export const SLOT_SHADOW_SPOTS = 34, SLOT_RAFTS = 35, SLOT_RAFT_LOADS = 36;
export const BLOCK_VERSION = 2;
export const SLOT_NAMES = [
  'ferry', 'people', 'children', 'patrol', 'HandLoads', 'carts', 'ship', 'car', 'Tram', 'Steps', 'Passengers', 'YoungPassengers',
  ...CRATE_KEYS.map(k => 'CartCargo_' + k), ...CRATE_KEYS.map(k => 'DeckCargo_' + k), 'ShadowSpots', 'rafts', 'raft_loads',
];
const INITIAL_CAPS = [
  4, 256, 128, 64, 128, 96, 16, 32, 16, 32, 128, 64,
  ...CRATE_KEYS.map(() => 32), ...CRATE_KEYS.map(() => 32), 512, 8, 8,
];
export const HEADER_FLOATS = 88; // 0 version, 1 rise, 2 dt, 3 speed, 4 clock, 5 slotCount; per slot (count, cap) from index 8

const r3 = v => Math.round(v * 1000) / 1000;
const fposmod = (x, y) => x - Math.floor(x / y) * y;
const posmod = (x, y) => ((Math.trunc(x) % y) + y) % y;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const moveToward = (v, to, step) => (Math.abs(to - v) <= step ? to : v + Math.sign(to - v) * step);
const lin1 = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const linRGB = hex => [lin1(parseInt(hex.slice(0, 2), 16) / 255), lin1(parseInt(hex.slice(2, 4), 16) / 255), lin1(parseInt(hex.slice(4, 6), 16) / 255)];
const CLOTH_LIN = new Map(Object.entries(CLOTHES_HEX).map(([k, h]) => [k, linRGB(h)]));
const WHITE = [1, 1, 1];
const PAINT_LIN = PAINT_HEX.map(linRGB);
const CARTER_LIN = linRGB('895738');
const RAFTSMAN_LIN = linRGB('7a5a3c');
const STEP_SRGB = [0x50 / 255, 0x4a / 255, 0x44 / 255]; // Steps uses StandardMaterial3D: raw sRGB colour, as in _batch

// Writes one instance into buf at float offset o. Basis is Basis(UP, angle) with columns scaled by (sx, sy, sz).
function put(buf, o, c, s, sx, sy, sz, ox, oy, oz, cr, cg, cb, ca, c0, c1, c2, c3) {
  buf[o] = c * sx; buf[o + 1] = 0; buf[o + 2] = s * sz; buf[o + 3] = ox;
  buf[o + 4] = 0; buf[o + 5] = sy; buf[o + 6] = 0; buf[o + 7] = oy;
  buf[o + 8] = -s * sx; buf[o + 9] = 0; buf[o + 10] = c * sz; buf[o + 11] = oz;
  buf[o + 12] = cr; buf[o + 13] = cg; buf[o + 14] = cb; buf[o + 15] = ca;
  buf[o + 16] = c0; buf[o + 17] = c1; buf[o + 18] = c2; buf[o + 19] = c3;
}

// Writes a full 3x3 basis (row-major m00..m22) with white colour and zero custom data (rafts and their loads).
function putM(buf, o, m00, m01, m02, m10, m11, m12, m20, m21, m22, ox, oy, oz) {
  buf[o] = m00; buf[o + 1] = m01; buf[o + 2] = m02; buf[o + 3] = ox;
  buf[o + 4] = m10; buf[o + 5] = m11; buf[o + 6] = m12; buf[o + 7] = oy;
  buf[o + 8] = m20; buf[o + 9] = m21; buf[o + 10] = m22; buf[o + 11] = oz;
  buf[o + 12] = 1; buf[o + 13] = 1; buf[o + 14] = 1; buf[o + 15] = 1;
  buf[o + 16] = 0; buf[o + 17] = 0; buf[o + 18] = 0; buf[o + 19] = 0;
}

export function makeCrowd() {
  let town = null, size = 128, waterY = 0, heights = [];
  let lotById = new Map(), land = {}, built = new Map();
  let rise = 0, riseTarget = 0, ferryLimit = 0, clock = 0;
  const tracks = new Map(), carters = new Map();
  const caps = INITIAL_CAPS.slice(), counts = new Int32Array(SLOT_NAMES.length);
  let buf = new Float32Array(HEADER_FLOATS + caps.reduce((a, b) => a + b * 20, 0));
  let slotOff = offsets();
  const ferryX = new Float64Array(8), ferryZ = new Float64Array(8), ferryC = new Float64Array(8), ferryS = new Float64Array(8);
  let nFerry = 0;

  function offsets() {
    const off = new Int32Array(SLOT_NAMES.length);
    let o = HEADER_FLOATS;
    for (let s = 0; s < caps.length; s++) { off[s] = o; o += caps[s] * 20; }
    return off;
  }

  function ensureCap(slot, need) {
    if (need <= caps[slot]) return;
    const oldCaps = caps.slice(), oldOff = slotOff;
    let c = caps[slot];
    while (c < need) c *= 2;
    caps[slot] = c;
    const total = HEADER_FLOATS + caps.reduce((a, b) => a + b * 20, 0);
    const next = new Float32Array(total);
    next.set(buf.subarray(0, HEADER_FLOATS));
    const nextOff = offsets();
    for (let s = 0; s < caps.length; s++) {
      const n = Math.min(oldCaps[s], caps[s]) * 20;
      next.set(buf.subarray(oldOff[s], oldOff[s] + n), nextOff[s]);
    }
    buf = next; slotOff = nextOff;
  }

  function reset(t) {
    town = t; size = t.size || 128; waterY = t.waterY || 0; heights = t.heights || [];
    lotById = new Map((t.lots || []).map(l => [l.id, l]));
    land = {}; built = new Map(); rise = 0; riseTarget = 0; ferryLimit = 0; clock = 0;
    tracks.clear(); carters.clear();
  }

  function setState(st) {
    land = { ...(st.land || {}) };
    built = new Map((st.lots || []).map(l => [l.id, !!l.built]));
    riseTarget = st.highWater ? 0.95 : 0;
    const b = st.bridge || {}, progress = clamp(b.built ?? 0, 0, 1), broken = !!b.broken;
    ferryLimit = (progress < 1 || broken) ? (st.secondFerry ? 2 : 1) : 0;
  }

  function heightAt(x, z) {
    const ix = clamp(Math.floor(x), 0, size - 1), iz = clamp(Math.floor(z), 0, size - 1);
    const i = iz * (size + 1) + ix, u = clamp(x - ix, 0, 1), v = clamp(z - iz, 0, 1);
    if (u + v <= 1) return heights[i] * (1 - u - v) + heights[i + 1] * u + heights[i + size + 1] * v;
    return heights[i + 1] * (1 - v) + heights[i + size + 1] * (1 - u) + heights[i + size + 2] * (u + v - 1);
  }

  function onDeck(px, py, pz) {
    if (nFerry === 0 || Math.abs(py - waterY - 0.36) > 0.02) return false;
    for (let i = 0; i < nFerry; i++) {
      const dx = px - ferryX[i], dz = pz - ferryZ[i];
      const lx = dx * ferryC[i] - dz * ferryS[i], lz = dx * ferryS[i] + dz * ferryC[i];
      if (Math.abs(lx) <= 0.65 && Math.abs(lz) <= 1.1) return true;
    }
    return false;
  }

  function initialHeading(px, pz, stationary) {
    let nearest = Infinity, dx = 0, dz = -1; // direction Vector3.BACK = (0,0,-1)
    const roads = town.roads || [];
    for (let r = 0; r < roads.length; r++) {
      const road = roads[r];
      if (road.land != null && (land[road.land] ?? 0) < 1) continue;
      const pts = road.points;
      for (let i = 1; i < pts.length; i++) {
        const ax = pts[i - 1][0], az = pts[i - 1][2], bx = pts[i][0], bz = pts[i][2];
        const vx = bx - ax, vz = bz - az, len2 = vx * vx + vz * vz;
        let t = len2 > 0 ? ((px - ax) * vx + (pz - az) * vz) / len2 : 0;
        t = clamp(t, 0, 1);
        const ox = ax + t * vx - px, oz = az + t * vz - pz, d2 = ox * ox + oz * oz;
        if (d2 < nearest) {
          nearest = d2;
          if (stationary && d2 > 0.00001) { dx = ox; dz = oz; } else { dx = vx; dz = vz; }
        }
      }
    }
    if (stationary) {
      for (const [id, lot] of lotById) {
        if (!built.get(id)) continue;
        const rx = px - lot.x, rz = pz - lot.z, c = Math.cos(lot.ry || 0), s = Math.sin(lot.ry || 0);
        const lx = rx * c - rz * s, lz = rx * s + rz * c;
        const hw = (lot.width ?? 1.9) * 0.5, hd = (lot.depth ?? 1.9) * 0.5;
        const ox = clamp(lx, -hw, hw) - lx, oz = clamp(lz, -hd, hd) - lz, d2 = ox * ox + oz * oz;
        if (d2 < nearest) {
          nearest = d2;
          const vx = d2 > 0 ? ox : -lx, vz = d2 > 0 ? oz : -lz;
          dx = vx * c + vz * s; dz = -vx * s + vz * c;
        }
      }
    }
    return Math.atan2(dx, dz);
  }

  function flagsOf(job, kid, guard, carry) {
    let f = (carry ? 1 : 0) + (kid ? 2 : 0) + (job === 'pension' ? 8 : 0);
    if (!kid && !guard) f += 16 * (HATS.get(job) || 0);
    return f;
  }

  function build(moving, opts = {}) {
    const dt = opts.dt ?? 0, speed = opts.speed ?? 1;
    clock = opts.clock !== undefined ? opts.clock : clock + dt * speed;
    rise = opts.rise !== undefined ? opts.rise : moveToward(rise, riseTarget, 0.95 * (dt / 1.5));
    let spotCount = 0;
    const spot = (c, s, sx, sz, ox, oy, oz) => {
      ensureCap(SLOT_SHADOW_SPOTS, spotCount + 1);
      put(buf, slotOff[SLOT_SHADOW_SPOTS] + spotCount * 20, c, s, sx, 1, sz, ox, oy, oz, 1, 1, 1, 1, 0, 0, 0, 0);
      spotCount++;
    };

    // Active ferries sliced to ferryLimit (moving.boats already holds only boats with on=true).
    const boats = moving.boats || [], nBoats = Math.min(boats.length, ferryLimit);
    nFerry = Math.min(nBoats, 8);
    for (let i = 0; i < nFerry; i++) {
      const bx = r3(boats[i].x), bz = r3(boats[i].z), bry = r3(boats[i].ry || 0);
      ferryX[i] = bx; ferryZ[i] = bz; ferryC[i] = Math.cos(bry); ferryS[i] = Math.sin(bry);
    }
    counts[0] = nFerry;
    for (let i = 0; i < nFerry; i++) {
      const ry = r3(boats[i].ry || 0);
      put(buf, slotOff[0] + i * 20, Math.cos(ry), Math.sin(ry), 1, 1, 1, r3(boats[i].x), waterY, r3(boats[i].z), 1, 1, 1, 1, 0, 0, 0, 0);
    }

    // People groups: 1 people, 2 children, 3 patrol, 4 HandLoads. Carters are appended to people below.
    counts[1] = counts[2] = counts[3] = counts[4] = 0;
    const actors = moving.people || [];
    for (let i = 0; i < actors.length; i++) {
      const person = actors[i];
      const hasId = person.id !== undefined && person.id !== null;
      const seedId = hasId ? Math.trunc(person.id) : i;
      const key = hasId ? seedId : 'slot' + i;
      const job = person.job ?? null, move = Math.max(0, MOVES.indexOf(person.act ?? 'idle'));
      const stationary = move === 0 || move === 2 || move === 6 || move === 7;
      const px = r3(person.x), py = r3(person.y), pz = r3(person.z);
      let tr = tracks.get(key);
      if (!tr) {
        tr = { heading: initialHeading(px, pz, stationary), phase: fposmod(seedId * 0.618034, 1.0), look: posmod(seedId, 6), x: px, y: py, z: pz, stopped: stationary };
        tracks.set(key, tr);
      } else if (stationary && !tr.stopped) {
        tr.heading = initialHeading(px, pz, true);
      } else if (!stationary) {
        const tx = px - tr.x, tz = pz - tr.z;
        if (tx !== 0 || tz !== 0) tr.heading = Math.atan2(tx, tz);
      }
      tr.x = px; tr.y = py; tr.z = pz; tr.stopped = stationary;
      const kid = !!person.kid, guard = !!person.guard, carry = !!person.carry;
      const sy = kid ? 1 : 0.92 + 0.16 * fposmod(seedId * 0.41421356 + 0.5, 1.0);
      const c = Math.cos(tr.heading), s = Math.sin(tr.heading);
      const deck = onDeck(px, py, pz), oy = py + (deck ? rise : 0);
      spot(1, 0, 0.34, 0.34, px, oy + 0.03, pz);
      const flags = flagsOf(job, kid, guard, carry);
      const col = CLOTH_LIN.get(job) || WHITE;
      const slot = kid ? 2 : (guard ? 3 : 1);
      ensureCap(slot, counts[slot] + 1);
      put(buf, slotOff[slot] + counts[slot] * 20, c, s, 1, sy, 1, px, oy, pz, col[0], col[1], col[2], 1, move, tr.phase, tr.look, flags);
      counts[slot]++;
      if (carry) {
        ensureCap(4, counts[4] + 1);
        put(buf, slotOff[4] + counts[4] * 20, c, s, 1, sy, 1, px, oy, pz, 1, 1, 1, 1, move, tr.phase, tr.look, flags + 4);
        counts[4]++;
      }
    }

    // Rafts (slot 35), their board loads (slot 36), and a raftsman per raft in people (slot 1, before carters).
    const rafts = moving.rafts || [], nRafts = Math.min(rafts.length, 64);
    const raftPose = [];
    for (let i = 0; i < nRafts; i++) {
      const r = rafts[i], ry = r3(r.ry || 0), id = r.id == null ? i : Math.trunc(r.id);
      const rock = Math.sin(clock * 2.1 + id * 1.7) * 0.035; // clock stops at speed 0 -> rocking stops on pause
      const c = Math.cos(ry), s = Math.sin(ry), cr = Math.cos(rock), sr = Math.sin(rock);
      const m00 = c * cr, m01 = -c * sr, m02 = s, m10 = sr, m11 = cr, m20 = -s * cr, m21 = s * sr, m22 = c;
      const ox = r3(r.x), oy = waterY - 0.1, oz = r3(r.z); // lie 0.1 deep in the water (rise_node adds high water)
      raftPose.push({ c, s, m00, m01, m02, m10, m11, m20, m21, m22, ox, oy, oz, id });
      // Raftsman stands at the back on the logs (local y = 0.23) and holds the steering oar (act 10, flags 0).
      const lx = -0.08, ly = 0.23, lz = -1.02;
      const px = ox + m00 * lx + m01 * ly + m02 * lz, py = oy + m10 * lx + m11 * ly, pz = oz + m20 * lx + m21 * ly + m22 * lz;
      ensureCap(1, counts[1] + 1);
      put(buf, slotOff[1] + counts[1] * 20, c, s, 1, 1, 1, px, py, pz, RAFTSMAN_LIN[0], RAFTSMAN_LIN[1], RAFTSMAN_LIN[2], 1,
        10, fposmod(id * 0.618034, 1), posmod(id, 6), 0);
      counts[1]++;
    }

    // Carts (slot 5), carters appended to people (slot 1), cargo loads (slots 12..33).
    const carts = moving.carts || [], nCarts = carts.length;
    counts[5] = nCarts; ensureCap(5, nCarts);
    for (let s = 12; s < SLOT_NAMES.length; s++) counts[s] = 0;
    for (let i = 0; i < nCarts; i++) {
      const cart = carts[i];
      const cx = r3(cart.x), cy = r3(cart.y), cz = r3(cart.z), ry = r3(cart.ry || 0);
      const c = Math.cos(ry), s = Math.sin(ry), deck = onDeck(cx, cy, cz);
      put(buf, slotOff[5] + i * 20, c, s, 1, 1, 1, cx, cy + (deck ? rise : 0), cz, 1, 1, 1, 1, 0, 0, 0, 0);
      spot(c, s, 0.7, 1.05, cx, cy + (deck ? rise : 0) + 0.03, cz);

      const id = cart.id == null ? i : Math.trunc(cart.id);
      let tr = carters.get(id);
      if (!tr) { tr = { x: cx, y: cy, z: cz, phase: 0, last: -1 }; carters.set(id, tr); }
      const dx = cx - tr.x, dy = cy - tr.y, dz = cz - tr.z, dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      tr.x = cx; tr.y = cy; tr.z = cz;
      if (!deck && speed > 0 && dist > 0.001 && dist < 1.0) {
        tr.phase = fposmod(tr.phase + dist / 0.48, 1.0);
        tr.last = clock;
      }
      const walk = !deck && speed > 0 && clock - tr.last < 0.09;
      const good = cart.good ?? null;
      const px = cx + 0.46 * s, pz = cz + 0.46 * c, py = cy + (deck ? rise : 0);
      ensureCap(1, counts[1] + 1);
      put(buf, slotOff[1] + counts[1] * 20, c, s, 1, 1, 1, px, py, pz, CARTER_LIN[0], CARTER_LIN[1], CARTER_LIN[2], 1,
        good != null ? 10 : 9, tr.phase, posmod(id, 6), (walk ? 64 : 0));
      counts[1]++;
      spot(1, 0, 0.34, 0.34, px, py + 0.03, pz);

      if (good != null) {
        const ci = CRATE_KEYS.indexOf('crate' + good);
        if (ci >= 0) {
          const slot = (deck ? 23 : 12) + ci;
          ensureCap(slot, counts[slot] + 1);
          // pose.translated_local(models.cart.anchors.Load) with Load = (0, 0.29, -0.19)
          const lx = cx - 0.19 * s, lz = cz - 0.19 * c, ly = cy + 0.29;
          put(buf, slotOff[slot] + counts[slot] * 20, c, s, 1, 1, 1, lx, ly, lz, 1, 1, 1, 1, 0, 0, 0, 0);
          counts[slot]++;
        }
      }
    }

    // Ships (slot 6), cars (slot 7).
    const ships = moving.ships || [], nShips = ships.length;
    counts[6] = nShips; ensureCap(6, nShips);
    for (let i = 0; i < nShips; i++) {
      const sh = ships[i], ry = r3(sh.ry || 0);
      put(buf, slotOff[6] + i * 20, Math.cos(ry), Math.sin(ry), 1, 1, 1, r3(sh.x), waterY, r3(sh.z), 1, 1, 1, 1, 0, 0, 0, 0);
    }
    const cars = moving.cars || [], nCars = cars.length;
    counts[7] = nCars; ensureCap(7, nCars);
    for (let i = 0; i < nCars; i++) {
      const car = cars[i], ry = r3(car.ry || 0), cx = r3(car.x), cz = r3(car.z);
      const cy = car.y != null ? r3(car.y) : heightAt(cx, cz) + 0.16;
      const p = car.look != null ? PAINT_LIN[clamp(Math.trunc(car.look), 0, 5)] : [0, 0, 0];
      put(buf, slotOff[7] + i * 20, Math.cos(ry), Math.sin(ry), 1, 1, 1, cx, cy, cz, 1, 1, 1, 1, 0, p[0], p[1], p[2]);
    }

    // Trams (slot 8), steps (slot 9), Passengers (slot 10), YoungPassengers (slot 11).
    counts[8] = counts[9] = counts[10] = counts[11] = 0;
    const trams = moving.trams || [];
    for (let i = 0; i < trams.length; i++) {
      const t = trams[i];
      const tx = r3(t.x), ty = r3(t.y) + 0.024, tz = r3(t.z), ry = r3(t.ry || 0);
      const c = Math.cos(ry), s = Math.sin(ry);
      ensureCap(8, counts[8] + 1);
      put(buf, slotOff[8] + counts[8] * 20, c, s, 1, 1, 1, tx, ty, tz, 1, 1, 1, 1, 0, 0, 0, 0);
      counts[8]++;
      const riders = t.riders || [], nr = riders.length;
      for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
        const side = sideIdx === 0 ? -1 : 1;
        if (nr > (side === -1 ? 0 : 1)) {
          const ox = tx + (side * 0.32) * c, oy = ty + 0.115, oz = tz - (side * 0.32) * s;
          ensureCap(9, counts[9] + 1);
          put(buf, slotOff[9] + counts[9] * 20, c, s, 0.25, 0.04, 1.92, ox, oy, oz, STEP_SRGB[0], STEP_SRGB[1], STEP_SRGB[2], 1, 0, 0, 0, 0);
          counts[9]++;
        }
      }
      for (let r = 0; r < nr; r++) {
        const person = riders[r], id = Math.trunc(person.id), side = r % 2 === 0 ? -1 : 1;
        const lx = side * 0.343, lz = (Math.floor(r / 2) - 1.5) * 0.46;
        const ox = tx + lx * c + lz * s, oy = ty + 0.135, oz = tz - lx * s + lz * c;
        const yaw = ry + side * Math.PI / 2, kid = !!person.kid;
        const sy = kid ? 1 : 0.92 + 0.16 * fposmod(id * 0.41421356 + 0.5, 1.0);
        const job = person.job ?? null, flags = flagsOf(job, kid, false, false);
        const col = CLOTH_LIN.get(job) || WHITE;
        const slot = kid ? 11 : 10;
        ensureCap(slot, counts[slot] + 1);
        put(buf, slotOff[slot] + counts[slot] * 20, Math.cos(yaw), Math.sin(yaw), 1, sy, 1, ox, oy, oz,
          col[0], col[1], col[2], 1, 0, fposmod(id * 0.618034, 1.0), posmod(id, 6), flags);
        counts[slot]++;
      }
    }

    // Raft bodies in slot 35 and board stacks in slot 36 (stack height scales with load; left out at load 0).
    counts[SLOT_RAFTS] = nRafts; ensureCap(SLOT_RAFTS, nRafts);
    let nLoads = 0;
    for (let i = 0; i < nRafts; i++) {
      const p = raftPose[i], load = clamp(rafts[i].load ?? 0, 0, 1);
      putM(buf, slotOff[SLOT_RAFTS] + i * 20, p.m00, p.m01, p.m02, p.m10, p.m11, 0, p.m20, p.m21, p.m22, p.ox, p.oy, p.oz);
      if (load > 0.001) {
        ensureCap(SLOT_RAFT_LOADS, nLoads + 1);
        const o = slotOff[SLOT_RAFT_LOADS] + nLoads * 20;
        // Load mesh base sits on log tops at local y = 0.23; scale its Y column by load.
        putM(buf, o, p.m00, p.m01 * load, p.m02, p.m10, p.m11 * load, 0, p.m20, p.m21 * load, p.m22,
          p.ox + p.m01 * 0.23, p.oy + p.m11 * 0.23, p.oz + p.m21 * 0.23);
        nLoads++;
      }
    }
    counts[SLOT_RAFT_LOADS] = nLoads;

    counts[SLOT_SHADOW_SPOTS] = spotCount;
    buf[0] = BLOCK_VERSION; buf[1] = rise; buf[2] = dt; buf[3] = speed; buf[4] = clock; buf[5] = SLOT_NAMES.length;
    for (let s = 0; s < SLOT_NAMES.length; s++) { buf[8 + 2 * s] = counts[s]; buf[8 + 2 * s + 1] = caps[s]; }
    return buf;
  }

  return {
    reset, setState, build, heightAt,
    get buffer() { return buf; },
    get caps() { return caps.slice(); },
    get counts() { return Array.from(counts); },
    get rise() { return rise; },
    get rising() { return rise !== riseTarget; },
    get clock() { return clock; },
    get slotNames() { return SLOT_NAMES.slice(); },
  };
}
