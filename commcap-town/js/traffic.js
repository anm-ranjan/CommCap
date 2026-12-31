// Trams with their riders, cars, ships, and politics in the street: where they are. Knows no graphics, reads the state, never changes it.
// view.js and godot.js draw the same traffic. Who walks where comes from life.js.
import { SIZE, track, heightAt } from './town.js';
import { linked } from './rules.js';

const SIDE = { cutter: '#2f5f9a', spender: '#8a4a9a', hard: '#a82a24', reform: '#2f8a5a' }, PROTEST = '#e0a02f';
/** Colours of cars, and of the clothes at a rally */
export const PAINT = ['#c8452f', '#2d6f8a', '#edb33c', '#4d7a4a', '#f3e8d2', '#7b5a8c'];

/** Where each of the twelve stands: at their work or home, each at a different building */
export function makeSpots(town) {
  const used = new Set(), spot = {};
  const W = { themba: ['kiln'], palesa: ['cottage', 'quarry', 6], baraka: ['farm', 'quarry'], ines: ['shop', 'old'], tomas: ['cottage', 'old', 9], nandi: ['clinic', 'old'], rosa: ['school', 'old'], karel: ['cottage', 'old', 24], amara: ['mill'], davi: ['cottage', 'harbour', 15], jonah: ['harbour'], yara: ['cottage', 'harbour', 3] };
  for (const id in W) {
    const [kind, d, n = 0] = W[id], l = town.lots.filter(b => b.kind === kind && (!d || b.district === d) && !used.has(b.id));
    spot[id] = l[n % l.length];
    used.add(spot[id].id);
  }
  return spot;
}

export function makeTraffic(town, life) {
  const link = town.link, [m1, m2] = town.roads;
  /** The main road from the harbour over the bridge, as [x, y, z] */
  const trunk = [...m1.pts.map((p, i) => [p[0], m1.y[i], p[1]]), ...m2.pts.slice(1).map((p, i) => [p[0], m2.y[i + 1], p[1]])];
  const cut0 = m1.pts.length + link.from - 4, cut1 = m1.pts.length + link.to + 3;
  // Road samples are about half a unit apart. Start clear of the crossing
  // so even the first frame of a town without a bridge has two queues.
  const last = trunk.length - 2, clearance = 5.6; // leave a full car length even on the inside of a right angle
  const drives = Array.from({ length: 16 }, (_, i) => {
    const t = (i % 8 + .5) / 8;
    return { s: i < 8 ? 1 + t*(cut0-1) : cut1 + t*(last-cut1), sign: i%2 ? 1 : -1,
      speed: 2.6 + (i%4)*.3, turn: 0 };
  });
  let lane = .5;
  function drive(open, dt) {
    // All slots keep their place when the number of cars changes.
    for (const c of drives) {
      if (c.turn) {
        c.turn += dt * 1.6 / lane;
        if (c.turn >= Math.PI) { c.turn = 0; c.sign *= -1; }
        continue;
      }
      const g = c.sign;
      const end = g > 0 ? (!open && c.s <= cut0 ? cut0 : last) : (!open && c.s >= cut1 ? cut1 : 1);
      let step = Math.min(c.speed * dt * 2, Math.abs(end-c.s));
      for (const lead of drives) {
        const gap = (lead.s-c.s)*g;
        if (gap > 0 && (lead.sign === g || lead.turn)) step = Math.min(step, Math.max(0, gap-clearance));
      }
      // Drain cars already crossing before turning across the exit lane.
      if (!open && (end === cut0 || end === cut1) && drives.some(other =>
          other.sign !== g && (other.s-end)*g > -clearance && (other.s-end)*g < cut1-cut0))
        step = Math.min(step, Math.max(0, Math.abs(end-c.s)-clearance));
      c.s += g*step;
      if (c.s === end) c.turn = Number.EPSILON;
    }
  }
  const rides = [{ s: 4, v: 3 }, { s: trunk.length * 0.6, v: -3 }];
  const LINES = Object.keys(town.land || {}), shuttles = Object.fromEntries(LINES.map((d, i) => [d, { pts: track(town, d), s: 5, v: 3, i }])); // one tram goes to and fro on each line to new land
  const fleet = Array.from({ length: 3 }, () => ({ t: -1 }));
  const P = town.pier, end = SIZE, sea = P && [[P.x + 34 > end - 6 ? P.x - 30 : P.x + 34, end - 3], [P.x + 14, end - 5], [P.x + 2.6, P.z1 - 3]];
  const route = t => { const [a, b, c] = sea, u = 1 - t; return [0, 1].map(q => u * u * a[q] + 2 * u * t * b[q] + t * t * c[q]); };
  const along = (pts, s) => { s = Math.max(0, Math.min(pts.length - 1.001, s)); const j = Math.floor(s), f = s - j, a = pts[j], b = pts[j + 1]; return [0, 1, 2].map(q => a[q] + (b[q] - a[q]) * f); };
  /** A tram at s on a line: its place, its direction, and where its steps are */
  const tram = (id, pts, s, line) => { const p = along(pts, s), a = along(pts, s - 0.7), b = along(pts, s + 0.7); return { id, line, pts, s, x: p[0], y: p[1], z: p[2], ry: Math.atan2(b[0] - a[0], b[2] - a[2]) }; };

  /** k: seconds of picture time, 0 when paused */
  function tick(S, k) {
    const open = linked(S);
    const delta = (S.tram ? .5 : .33) - lane;
    lane += Math.sign(delta)*Math.min(k, Math.abs(delta));
    for (let left = k; left > 0; left -= 1/30) drive(open, Math.min(left, 1/30));
    if (S.tram) {
      const L = trunk.length - 3, [a, b] = rides;
      if (Math.abs(a.s - b.s) < 5 && (b.s - a.s) * (a.v - b.v) > 0) for (const r of rides) r.v = -r.v;
      for (const r of rides) {
        r.s += r.v * k * (S.bridge.shut ? 0 : 2);
        if (r.s < 2) { r.s = 2; r.v = Math.abs(r.v); }
        if (r.s > L) { r.s = L; r.v = -Math.abs(r.v); }
      }
    }
    for (const d of LINES) {
      const r = shuttles[d], L = r.pts.length - 2;
      if (!S.lines?.[d]) continue;
      r.s += r.v * k * 2;
      if (r.s < 5) { r.s = 5; r.v = Math.abs(r.v); } // it stops short of the main road, where the other trams pass
      if (r.s > L - 1) { r.s = L - 1; r.v = -Math.abs(r.v); }
    }
    for (const f of fleet) if (f.t >= 0 && (f.t += k * 0.085) > 2.6) f.t = -1;
    tickRafts(S, k);
  }
  const count = S => Math.min(16, Math.ceil((S.life?.drive || 0) * 40)); // cars appear one by one as families buy them
  function cars(S) {
    return drives.slice(0, count(S)).map((c, i) => {
      const [x,y,z] = along(trunk, c.s), a = along(trunk,c.s-1.6), b = along(trunk,c.s+1.6);
      const heading = Math.atan2(b[0]-a[0], b[2]-a[2]) + (c.sign < 0 ? Math.PI : 0) + c.turn;
      return { x: x-lane*Math.cos(heading), y: y+.05, z: z+lane*Math.sin(heading), ry: heading, look: (i*5)%6 };
    });
  }
  const trams = S => [...(S.tram ? rides.map((r, i) => tram(i, trunk, r.s, 'main')) : []), ...LINES.filter(d => S.lines?.[d]).map(d => tram(2 + shuttles[d].i, shuttles[d].pts, shuttles[d].s, d))];
  /** The figures on each tram: as many as are really on their way. Two trams share those on the main road. */
  function riders(list) {
    return list.map(t => { const all = life.people.filter(f => f.mode === 'road' && f.ride === t.line); return (t.line === 'main' ? all.filter(f => f.i % 2 === t.id) : all).slice(0, 8); });
  }
  /** Where a rider stands on the steps, for a picture that places them itself */
  function step(t, j) {
    const s = t.s + (Math.floor(j / 2) - 1.5) * 0.7, p = along(t.pts, s), a = along(t.pts, s - 0.7), b = along(t.pts, s + 0.7), l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, o = j % 2 ? 0.25 : -0.25;
    return [p[0] - ((b[2] - a[2]) / l) * o, p[1] + 0.2, p[2] + ((b[0] - a[0]) / l) * o];
  }
  /** A ship comes in, lies at the pier and leaves again */
  function sail() { const f = P && fleet.find(f => f.t < 0); if (f) f.t = 0; }
  const shipPose = (ft, i = 0) => {
    const t = ft < 1 ? ft : ft < 1.6 ? 1 : 2.6 - ft, q = 1 - (1 - t) * (1 - t), a = route(q), b = route(Math.min(1, q + 0.01)), c = route(Math.max(0, q - 0.01));
    return { i, x: a[0], z: a[1], ry: Math.atan2(b[0] - c[0], b[1] - c[1]) };
  };
  const ships = () => fleet.flatMap((f, i) => f.t < 0 ? [] : [shipPose(f.t, i)]);

  const street = (x, z) => { let r = null, j = 0, d = 1e9; for (const q of town.roads) q.pts.forEach((p, i) => { const e = Math.hypot(p[0] - x, p[1] - z); if (e < d) { d = e; r = q; j = i; } }); return [r, j]; };
  const spot = makeSpots(town), hall = town.lots.find(b => b.kind === 'hall'), mill = town.lots.find(b => b.kind === 'mill');
  let key = '', shown = { people: [], boards: [] };
  /** A rally where the opponent campaigns, pickets at the gate, a crowd at the town hall, posters. The same object while nothing changes. */
  function rally(S) {
    const F = S.foe, at = [], pulls = Object.values(F.pull), sum = pulls.reduce((a, b) => a + b, 0) / 12;
    if (F.focus && !F.power) { const b = spot[F.focus.id]; at.push([b.x, b.z, 8 + Math.min(20, Math.round(F.pull[F.focus.id])), SIDE[F.k], 3, 'rival']); }
    if (S.strike) { const b = S.strike.at === 'mill' ? mill : town.lots.find(l => l.kind === (S.strike.at === 'port' ? 'harbour' : S.strike.at)) || mill; at.push([b.x, b.z, 18, PROTEST, 4, 'strike']); }
    if (S.over2 > 4 && hall) at.push([hall.x, hall.z, 24, PROTEST, 5]);
    if (F.power && S.week < F.busy) { const g = S.groups.find(g => F.pull[g.id] === Math.max(...pulls)); if (g) at.push([spot[g.id].x, spot[g.id].z, 12, '#edb33c', 2, 'rival']); }
    const posters = F.power ? 3 : Math.min(6, Math.round(sum * 0.6)), now = JSON.stringify([at, posters, F.k]);
    if (now === key) return shown;
    key = now;
    const people = [], boards = [];
    const put = (r, j, o, turn, color, more) => { const q = Math.max(0, Math.min(r.pts.length - 2, j)), a = r.pts[q], b = r.pts[q + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return { x: a[0] - (dz / l) * o, y: r.y[q] + 0.05, z: a[1] + (dx / l) * o, ry: Math.atan2(dx, dz) + turn, color, ...more }; };
    // Shift the whole formation at a dead end. Search nearby rows if
    // another formation or a poster already occupies the same place.
    function place(list, r, j, offset, turn, color, extra) {
      const n = r.pts.length - 1;
      for (let k = 0; k < 2*n; k++) {
        const row = j + (k%2 ? 1 : -1)*Math.ceil(k/2);
        if (row < 0 || row >= n) continue;
        const p = put(r, row, offset, turn, color, extra);
        if (list.every(q => (q.x-p.x)**2 + (q.z-p.z)**2 > .04)) {
          list.push(p);
          return;
        }
      }
    }
    for (const [x, z, size, color, signs, topic] of at) {
      const [r, j] = street(x, z), w = Math.min(r.pts.length-1, Math.ceil(size/4));
      const first = Math.max(0, Math.min(j-(w>>1), r.pts.length-1-w));
      for (let i=0; i<size && people.length<72; i++)
        place(people, r, first+Math.floor(i/4), ((i%4)-1.5)*.26, i, i%3 ? PAINT[i%6] : color, { topic });
      for (let i=0; i<signs && boards.length<24; i++)
        place(boards, r, first+Math.floor((i+.5)*w/signs), i%2 ? .3 : -.3, 1.57, color, { held:true });
    }
    ['harbour','old','quarry'].forEach((d,q) => {
      const [r,j] = street(...town.heart[d]);
      for (let i=0; i<Math.ceil((posters-q)/3) && boards.length<24; i++)
        place(boards, r, Math.max(0,Math.min(r.pts.length-2,j+4+i*5-(j>r.pts.length/2 ? 14 : 0))), .85, 0, SIDE[F.k], { held:false });
    });
    return (shown = { people, boards });
  }
  // ---------- Timber rafts on the river (step 5). Pure picture state: advanced only by tick(S, k), no chance, no clock. ----------
  const isInland = !!town.inland, waterY = town.waterY || 0;
  const riverX = z => {
    const r = town.river || [], zz = Math.max(0, Math.min(r.length - 1, z)), j = Math.floor(zz), f = zz - j;
    return r.length ? r[j] + ((r[Math.min(r.length - 1, j + 1)] ?? r[j]) - r[j]) * f : SIZE / 2;
  };
  const m2r = town.roads[1], linkR = town.link;
  const pillarIdx = [];
  for (let i = linkR.b0 + 5; i <= linkR.b1 - 4; i += 7) pillarIdx.push(i); // same pillars as view.js
  const pillars = pillarIdx.map(i => ({ x: m2r.pts[i][0], z: m2r.pts[i][1] }));
  const bp0 = m2r.pts[linkR.b0], bp1 = m2r.pts[linkR.b1];
  const bl = Math.hypot(bp1[0] - bp0[0], bp1[1] - bp0[1]) || 1, bu = [(bp1[0] - bp0[0]) / bl, (bp1[1] - bp0[1]) / bl];
  const bry = Math.atan2(bu[0], bu[1]); // local Z of a box with this yaw runs along the bridge
  let bridgeX = bp0[0], bridgeZ = bp0[1], bestD = Infinity;
  for (let k = 0; k <= 100; k++) {
    const t = k / 100, x = bp0[0] + (bp1[0] - bp0[0]) * t, z = bp0[1] + (bp1[1] - bp0[1]) * t, d = Math.abs(x - riverX(z));
    if (d < bestD) { bestD = d; bridgeX = x; bridgeZ = z; }
  }
  // Pillar gap nearest the river's middle: rafts bend to pass between its two pillars.
  const byU = pillars.map(p => ({ p, u: (p.x - bridgeX) * bu[0] + (p.z - bridgeZ) * bu[1] })).sort((a, b) => a.u - b.u);
  const riverU = (riverX(bridgeZ) - bridgeX) * bu[0];
  let gapU = 0, gapBest = Infinity, gapLeftU = -1.75, gapRightU = 1.75;
  for (let i = 0; i + 1 < byU.length; i++) {
    const mid = (byU[i].u + byU[i + 1].u) / 2, d = Math.abs(mid - riverU);
    if (d < gapBest) { gapBest = d; gapU = mid; gapLeftU = byU[i].u; gapRightU = byU[i + 1].u; }
  }
  const gapWorldX = bridgeX + gapU * bu[0];
  const gapLoX = bridgeX + (gapLeftU + 1.35) * bu[0], gapHiX = bridgeX + (gapRightU - 1.35) * bu[0];
  const bridgeBump = z => {
    const t = Math.abs(z - bridgeZ);
    if (t <= 4) return 1;
    if (t >= 12) return 0;
    return 0.5 + 0.5 * Math.cos(Math.PI * (t - 4) / 8);
  };
  // Safe centre x interval per integer z so a 1.2-wide raft keeps >= 0.3 of water beside its whole length.
  const safeMin = new Float64Array(SIZE + 1), safeMax = new Float64Array(SIZE + 1);
  {
    const L = new Float64Array(SIZE + 1), R = new Float64Array(SIZE + 1);
    for (let z = 0; z <= SIZE; z++) {
      const rx = riverX(z);
      let l = rx, r = rx;
      while (l > 0.25 && heightAt(town.h, l - 0.25, z) < waterY) l -= 0.25;
      while (r < SIZE - 0.25 && heightAt(town.h, r + 0.25, z) < waterY) r += 0.25;
      L[z] = l; R[z] = r;
    }
    for (let z = 0; z <= SIZE; z++) {
      const a = Math.max(0, z - 2), b = Math.min(SIZE, z + 2);
      let l = L[z], r = R[z];
      for (let q = a; q <= b; q++) { l = Math.max(l, L[q]); r = Math.min(r, R[q]); }
      safeMin[z] = l + 1.05; safeMax[z] = r - 1.05;
    }
  }
  const safeAt = z => {
    const zz = Math.max(0, Math.min(SIZE, z)), j = Math.floor(zz), f = zz - j, j1 = Math.min(SIZE, j + 1);
    return [safeMin[j] + (safeMin[j1] - safeMin[j]) * f, safeMax[j] + (safeMax[j1] - safeMax[j]) * f];
  };
  function pathX(z, laneOff) {
    const w = bridgeBump(z), target = Math.max(gapLoX, Math.min(gapHiX, gapWorldX + laneOff));
    const x = riverX(z) * (1 - w) + target * w;
    const [smin, smax] = safeAt(z);
    return Math.max(smin, Math.min(smax, x));
  }
  function pathPoseZ(z, laneOff) {
    const x = pathX(z, laneOff), dx = pathX(z + 0.7, laneOff) - pathX(z - 0.7, laneOff);
    return { x, z, ry: Math.atan2(dx, 1.4) };
  }
  // dz that moves about dist ground units along the path from z.
  function stepDz(z, laneOff, dist) {
    if (dist <= 0) return 0;
    const x0 = pathX(z, laneOff), slope = pathX(z + 0.5, laneOff) - pathX(z - 0.5, laneOff);
    let dz = dist / Math.sqrt(1 + slope * slope);
    for (let i = 0; i < 3; i++) {
      const d = Math.hypot(pathX(z + dz, laneOff) - x0, dz) || 1e-9;
      dz *= dist / d;
    }
    return dz;
  }

  // 2D oriented-box gap (conservative SAT separation; negative when overlapping).
  // Box local X axis is (c, -s), local Z axis is (s, c) for yaw with cos c, sin s.
  function obbGap(ax, az, ac, as, ahx, ahz, bx, bz, bc, bs, bhx, bhz) {
    const axes = [[ac, -as], [as, ac], [bc, -bs], [bs, bc]];
    let gap = -Infinity;
    const dx = bx - ax, dz = bz - az;
    for (const [ux, uz] of axes) {
      const ra = ahx * Math.abs(ux * ac - uz * as) + ahz * Math.abs(ux * as + uz * ac);
      const rb = bhx * Math.abs(ux * bc - uz * bs) + bhz * Math.abs(ux * bs + uz * bc);
      const g = Math.abs(dx * ux + dz * uz) - (ra + rb);
      if (g > gap) gap = g;
    }
    return gap;
  }

  const fp = m2r.pts[linkR.b0], fq = m2r.pts[linkR.b1], fl = Math.hypot(fq[0] - fp[0], fq[1] - fp[1]) || 1;
  const ferryXYT = (b, tt) => {
    const g = 0.16 + tt * 0.68, e = b.o ? -1.9 : 1.9;
    return [fp[0] + (fq[0] - fp[0]) * g - ((fq[1] - fp[1]) / fl) * e, fp[1] + (fq[1] - fp[1]) * g + ((fq[0] - fp[0]) / fl) * e];
  };
  // Piecewise-linear bounds on future ferry route parameter b.t for any life.tick(dt) sequence with dt <= maxDt.
  // life.js rests 3 s (plus up to one tick overshoot) and clamps b.t at 0/1 (losing up to dt of travel per leg).
  function ferryBoundTl(b, horizon, latest, maxDt) {
    const ts = [0], vs = [b.t];
    let tt = b.t, dir = b.dir, t = 0, rest = Math.max(0, b.rest) + (latest && b.rest > 0 ? maxDt : 0);
    while (t < horizon) {
      t += rest; ts.push(t); vs.push(tt);
      const leg = (dir > 0 ? 1 - tt : tt) / 0.16 + (latest ? maxDt : 0);
      t += leg; tt = dir > 0 ? 1 : 0; ts.push(t); vs.push(tt);
      dir = -dir; rest = 3 + (latest ? maxDt : 0);
    }
    return { ts, vs };
  }
  function tlAt(tl, tSec) {
    const ts = tl.ts, vs = tl.vs;
    if (tSec <= 0) return vs[0];
    for (let i = 1; i < ts.length; i++) if (tSec <= ts[i]) {
      const u = (tSec - ts[i - 1]) / Math.max(1e-9, ts[i] - ts[i - 1]);
      return vs[i - 1] + (vs[i] - vs[i - 1]) * u;
    }
    return vs[vs.length - 1];
  }

  const RAFT_SPEED = 1.2, CROSS_SPEED = 1.8, RAFT_GAP = 7.5, RAFT_STEP = 1 / 30;
  const LANE_MARGIN = 2.6, FERRY_CLEAR = 0.5, LANE_OFFS = [-0.35, -0.15, 0.05, 0.25, 0.4];
  let raftList = [], raftSeen = null, raftNextId = 1, lastLoads = 30, raftWanted = 0;
  let raftPicTime = 0, bucketStart = 0, bucketLoads = 0, weekBuckets = [], weekLen = 4, weekLenSet = false;
  let lastDeltaPic = null, lastSWeek = null, seenWeekChange = false, initialSpreadDone = false, pendingSpread = false, sinceStart = 0, maxRecentK = 0.1;

  // Fixed ferry-lane z bounds over both possible ferry lanes (e = +-1.9) and the whole route g in [0.16, 0.84].
  let laneMinZ = Infinity, laneMaxZ = -Infinity;
  for (const g of [0.16, 0.5, 0.84]) for (const e of [-1.9, 1.9]) {
    const bz = fp[1] + (fq[1] - fp[1]) * g + ((fq[0] - fp[0]) / fl) * e;
    laneMinZ = Math.min(laneMinZ, bz); laneMaxZ = Math.max(laneMaxZ, bz);
  }
  const HOLD_Z = laneMinZ - LANE_MARGIN, CLEAR_Z = laneMaxZ + LANE_MARGIN;
  const HW_LIMIT = Math.min(bridgeZ + 3.2, HOLD_Z);

  // In the port ships cross the river mouth on their way between the sea and the pier. Rafts end at the
  // river mouth before the ship lane (never on the pier side), with >= 4 of static OBB clearance to the whole
  // ship route, so no ship can ever touch a raft whatever its sailing time.
  const shipSamples = [];
  if (P) for (let q = 0; q <= 1.0001; q += 0.01) {
    const a = route(q), b = route(Math.min(1, q + 0.01)), c = route(Math.max(0, q - 0.01));
    shipSamples.push({ x: a[0], z: a[1], ry: Math.atan2(b[0] - c[0], b[1] - c[1]) });
  }
  let raftEndZ = SIZE;
  if (P) for (let z = 60; z <= SIZE; z += 0.5) {
    let clear = true;
    for (let zz = Math.max(60, z - 3); zz <= z && clear; zz += 0.5) {
      const p = pathPoseZ(zz, 0), pc = Math.cos(p.ry), ps = Math.sin(p.ry);
      if (shipSamples.some(s => obbGap(p.x, p.z, pc, ps, 0.6, 1.6, s.x, s.z, Math.cos(s.ry), Math.sin(s.ry), 0.75, 3.4) < 4.0)) clear = false;
    }
    if (!clear) { raftEndZ = z - 0.5; break; }
  }
  const RIVER_TIME = raftEndZ / RAFT_SPEED;

  function crossGapFor(z0, laneOff, ferries, tlsLo, tlsHi, clearZ) {
    let mg = Infinity, z = z0, t = 0;
    const dt = 0.05, bc = Math.cos(bry), bs = Math.sin(bry);
    for (let it = 0; it < 500; it++) {
      const p = pathPoseZ(z, laneOff), pc = Math.cos(p.ry), ps = Math.sin(p.ry);
      for (let f = 0; f < ferries.length; f++) {
        const ta = tlAt(tlsLo[f], t), tb = tlAt(tlsHi[f], t);
        for (const u of [0, 0.2, 0.4, 0.6, 0.8, 1]) {
          const [bx, bz] = ferryXYT(ferries[f], ta + (tb - ta) * u);
          const g = obbGap(p.x, p.z, pc, ps, 0.6, 1.6, bx, bz, bc, bs, 0.65, 1.1);
          if (g < mg) mg = g;
        }
        if (mg < FERRY_CLEAR) return mg; // unsafe already: no need to scan the rest of the crossing
      }
      if (z >= clearZ || t > 20) break;
      z += stepDz(z, laneOff, CROSS_SPEED * dt);
      t += dt;
    }
    return mg;
  }

  const raftLoad = () => Math.round(Math.max(0.25, Math.min(1, 0.35 + 0.65 * (lastLoads / 60))) * 1000) / 1000;
  function makeRaft(z, laneOff) {
    const p = pathPoseZ(z, laneOff);
    return { id: raftNextId++, z: p.z, x: p.x, ry: p.ry, laneOff, crossing: false, load: raftLoad() };
  }

  // Once per view, on the first new timber week: put the wanted number on free places already spread out.
  function placeInitialSpread(wanted) {
    if (wanted <= 0) return true;
    const maxZ = raftEndZ - 4, minZ = 6;
    const placed = [];
    for (let i = 0; i < wanted; i++) {
      const ideal = maxZ - (i + 0.5) * (maxZ - minZ) / wanted;
      let found = null;
      for (let d = 0; d <= 40 && !found; d += 2) {
        for (const z of (d === 0 ? [ideal] : [ideal - d, ideal + d])) {
          if (z < minZ || z > maxZ) continue;
          if (z > HOLD_Z - 4 && z < CLEAR_Z + 4) continue; // never in the ferry lanes
          if (Math.abs(z - bridgeZ) < 10) continue; // never under the bridge
          const p = pathPoseZ(z, 0);
          if (raftList.concat(placed).some(q => Math.hypot(q.x - p.x, q.z - p.z) < RAFT_GAP + 0.5)) continue;
          found = z; break;
        }
      }
      if (found !== null) placed.push(makeRaft(found, LANE_OFFS[(raftNextId + i) % LANE_OFFS.length]));
    }
    for (const r of placed) raftList.push(r);
    return placed.length > 0;
  }

  function stepRafts(S, h, maxDt) {
    const ferries = life.boats.filter(b => b.on);
    const holdZ = HOLD_Z, clearZ = CLEAR_Z, hwLimit = HW_LIMIT;
    let tlsLo = null, tlsHi = null;
    const ensureTls = () => {
      if (tlsLo) return;
      tlsLo = ferries.map(b => ferryBoundTl(b, 22, false, maxDt));
      tlsHi = ferries.map(b => ferryBoundTl(b, 22, true, maxDt));
    };

    // Leaders (larger z) move first so followers react to their new places.
    const order = raftList.slice().sort((a, b) => b.z - a.z);
    for (const r of order) {
      const laneOff = r.laneOff || 0, full = RAFT_SPEED * h, holdTarget = holdZ - 0.03;
      let dist = 0;
      if (r.crossing) {
        dist = CROSS_SPEED * h; // committed ferry crossing never stops until past clearZ
        if (r.z >= clearZ) r.crossing = false;
      } else if (S.water && r.z <= hwLimit) {
        dist = 0; // high water: rafts before the bridge wait (also with a built bridge and no ferries)
      } else {
        dist = full;
        if (ferries.length && r.z < clearZ) {
          if (r.z + stepDz(r.z, laneOff, dist) > holdTarget) {
            ensureTls();
            if (crossGapFor(r.z, laneOff, ferries, tlsLo, tlsHi, clearZ) >= FERRY_CLEAR) {
              r.crossing = true; dist = CROSS_SPEED * h;
            } else {
              let lo = 0, hi = dist;
              for (let it = 0; it < 12; it++) { const m = (lo + hi) / 2; if (r.z + stepDz(r.z, laneOff, m) <= holdTarget) lo = m; else hi = m; }
              dist = lo;
            }
          }
        }
      }
      // Keep spacing between rafts; committed crossings keep a smaller floor so they never stall beside ferries.
      const minSep = r.crossing ? 4.6 : RAFT_GAP;
      while (dist > 0.0001) {
        const dz = stepDz(r.z, laneOff, dist), p = pathPoseZ(r.z + dz, laneOff);
        let ok = true;
        for (const q of raftList) if (q !== r && Math.hypot(q.x - p.x, q.z - p.z) < minSep) { ok = false; break; }
        if (ok) break;
        dist *= 0.5;
      }
      if (dist <= 0.0001) dist = 0;
      if (dist > 0) {
        r.z += stepDz(r.z, laneOff, dist);
        const p = pathPoseZ(r.z, laneOff);
        r.x = p.x; r.z = p.z; r.ry = p.ry;
      }
    }
    // Remove rafts that reached the southern edge (inland) or the river mouth before the ship lane (port).
    raftList = raftList.filter(r => r.z < raftEndZ - 0.05);

    sinceStart += h;
    if (pendingSpread && !S.water) {
      if (placeInitialSpread(raftWanted)) { pendingSpread = false; sinceStart = RIVER_TIME / Math.max(1, raftWanted); }
    }
    const interval = RIVER_TIME / Math.max(1, raftWanted);
    if (!S.water && raftWanted > 0 && raftList.length < raftWanted && sinceStart >= interval) {
      const off = LANE_OFFS[raftNextId % LANE_OFFS.length], p = pathPoseZ(0, off);
      if (raftList.every(q => Math.hypot(q.x - p.x, q.z - p.z) >= RAFT_GAP)) {
        raftList.push(makeRaft(0, off));
        sinceStart = 0;
      }
    } else if (sinceStart > interval) sinceStart = interval;
  }

  function tickRafts(S, k) {
    if (!S.local) {
      raftList = []; raftSeen = null; raftWanted = 0;
      raftPicTime = 0; bucketStart = 0; bucketLoads = 0; weekBuckets = []; weekLen = 4; weekLenSet = false;
      lastDeltaPic = null; lastSWeek = null; seenWeekChange = false; initialSpreadDone = false; pendingSpread = false; sinceStart = 0; maxRecentK = 0.1;
      return;
    }
    maxRecentK = Math.max(0.1, Math.min(0.5, Math.max(k, maxRecentK * 0.98)));
    const now = raftPicTime + Math.max(0, k);
    const total = isInland ? (S.local.sent || 0) : (S.local.got || 0);
    let delta = 0;
    if (raftSeen === null) raftSeen = total; // loaded game: difference to last week unknown, first rafts after new timber
    else if (total > raftSeen) { delta = total - raftSeen; raftSeen = total; }
    else if (total < raftSeen) raftSeen = total;

    // Weekly buckets: actual S.week changes are authoritative once seen (never roll by time between them).
    // The partial baseline before the first S.week change (or before the first delta without S.week) is not a week.
    if (lastSWeek === null) lastSWeek = S.week;
    if (S.week !== lastSWeek) {
      if (typeof S.week === 'number' && typeof lastSWeek === 'number' && S.week > lastSWeek && S.week - lastSWeek < 20) {
        if (seenWeekChange) {
          weekBuckets.push(bucketLoads);
          for (let k = 1; k < S.week - lastSWeek; k++) weekBuckets.push(0);
          if (weekBuckets.length > 4) weekBuckets.splice(0, weekBuckets.length - 4);
        }
        bucketLoads = 0; bucketStart = now; seenWeekChange = true;
      }
      lastSWeek = S.week;
    } else if (!seenWeekChange && lastDeltaPic !== null) {
      let guard = 0;
      while (now - bucketStart >= weekLen && guard++ < 20) {
        weekBuckets.push(bucketLoads); bucketLoads = 0; bucketStart += weekLen;
        if (weekBuckets.length > 4) weekBuckets.splice(0, weekBuckets.length - 4);
      }
    }
    if (delta > 0) {
      if (lastDeltaPic !== null && !seenWeekChange) {
        const dtD = now - lastDeltaPic;
        if (dtD >= 0.5 && dtD <= 30 && (!weekLenSet || dtD <= weekLen * 1.5)) { weekLen = dtD; weekLenSet = true; }
      }
      if (lastDeltaPic === null && !seenWeekChange) bucketStart = now;
      lastDeltaPic = now; lastLoads = delta; bucketLoads += delta;
      if (!initialSpreadDone) { initialSpreadDone = true; pendingSpread = true; }
    }
    const recent = weekBuckets.slice(-3).concat([bucketLoads]);
    const meanLoads = recent.reduce((a, b) => a + b, 0) / recent.length;
    raftWanted = meanLoads > 0 ? Math.min(6, Math.ceil(meanLoads / 10 - 1e-6)) : 0;

    if (S.local.carts > 100) { // road built: timber goes by cart, no rafts on the river
      raftList = []; pendingSpread = false; sinceStart = 0;
      raftPicTime = now;
      return;
    }
    const maxDt = Math.max(0.1, maxRecentK);
    for (let left = Math.max(0, k); left > 1e-9; left -= RAFT_STEP) {
      const h = Math.min(left, RAFT_STEP);
      stepRafts(S, h, maxDt);
      raftPicTime += h;
    }
  }

  function rafts(S) {
    if (!S.local || S.local.carts > 100) return [];
    const y = waterY + (S.water ? 0.95 : 0);
    return raftList.map(r => ({ id: r.id, x: Math.round(r.x * 1000) / 1000, y: Math.round(y * 1000) / 1000, z: Math.round(r.z * 1000) / 1000, ry: Math.round(r.ry * 10000) / 10000, load: r.load }));
  }

  return { tick, cars, trams, riders, step, sail, ships, rafts, rally, spot, trunk, shuttles, LINES };
}
