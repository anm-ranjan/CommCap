// The country from far above: both towns, the river, and the way between them. Knows only numbers and gives back a picture as text.
import { hash } from './rng.js';

const FAMILIES = 12, WEEKS = 32; // families for one house in the picture, and weeks of work on the road
const r = v => Math.round(v * 10) / 10, mix = (a, b, t) => a + (b - a) * t;
/** A point on the curve through these points, t from 0 to 1 */
function along(pts, t) {
  const s = Math.min(pts.length - 1.0001, Math.max(0, t * (pts.length - 1))), i = Math.floor(s), f = s - i, u = f * f * (3 - 2 * f);
  return [mix(pts[i][0], pts[i + 1][0], u), mix(pts[i][1], pts[i + 1][1], f)];
}
const path = (pts, from = 0, to = 1, n = 40) => Array.from({ length: n + 1 }, (_, i) => along(pts, mix(from, to, i / n)).map(r).join(' ')).join('L');

/**
 * w, h: the whole picture. top, bottom: the part that nothing covers.
 * towns: [{ name, families, here, at }], the port first. road: 'track', 'work' or 'road'. left: weeks of work. flow: loads a week, or null.
 */
export function countryMap({ w, h, top, bottom, towns, road, left = 0, flow = null }) {
  const X = f => w * f, Y = f => mix(top, bottom, f), k = Math.min(1.5, Math.max(0.8, Math.min(w / 390, (bottom - top) / 300))), coast = Y(0.86);
  const river = [[X(0.6), -20], [X(0.52), Y(0.15)], [X(0.57), Y(0.4)], [X(0.46), Y(0.65)], [X(0.52), coast + 30]];
  const way = [[X(0.3), Y(0.66)], [X(0.27), Y(0.5)], [X(0.42), Y(0.36)], [X(0.68), Y(0.3)]]; // from the port up to the inland town
  const homes = [[X(0.25), Y(0.7)], [X(0.76), Y(0.24)]];
  const near = (x, y) => { const t = Math.max(0, Math.min(1, (y + 20) / (coast + 50))); return Math.abs(along(river, t)[0] - x); };
  const free = (x, y) => near(x, y) > 34 * k && homes.every(([a, b]) => Math.abs(a - x) > 88 * k || Math.abs(b - y) > 50 * k) && Array.from({ length: 13 }, (_, i) => along(way, i / 12)).every(([a, b]) => Math.hypot(a - x, b - y) > 20 * k);
  const tree = (x, y, s) => `<path d="M${r(x)} ${r(y - 15 * s)}l${r(5.5 * s)} ${r(14 * s)}h${r(-11 * s)}z" fill="#3f7a45"/><path d="M${r(x)} ${r(y - 15 * s)}l${r(5.5 * s)} ${r(14 * s)}h${r(-5.5 * s)}z" fill="#2f6238"/>`;
  let trees = '';
  const step = 26 * k;
  for (let y = 10; y < coast - 14 * k; y += step) for (let x = 6; x < w; x += step) {
    const i = Math.round(x / step), j = Math.round(y / step), wood = y < Y(0.5) ? 0.5 : 0.13, px = x + (hash(i, j, 5) - 0.5) * step, py = y + (hash(i, j, 6) - 0.5) * step;
    if (hash(i, j, 4) < wood && free(px, py)) trees += tree(px, py, k * (0.8 + hash(i, j, 7) * 0.5));
  }
  const house = (x, y, blue) => { const a = 5.2 * k, b = 5 * k; return `<path d="M${r(x - a)} ${r(y)}h${r(2 * a)}v${r(-b)}h${r(-2 * a)}z" fill="#f4eee0"/><path d="M${r(x - a - 1)} ${r(y - b)}l${r(a / 1.6)} ${r(-b)}h${r(a * 0.75 + 2)}l${r(a / 1.6)} ${r(b)}z" fill="${blue ? '#4b5d70' : '#c0452f'}"/>`; };
  const town = i => {
    const n = Math.max(1, Math.round(towns[i].families / FAMILIES)), wide = Math.max(4, Math.min(11, Math.ceil(Math.sqrt(n * 2.4)))), [x, y] = homes[i], rows = Math.ceil(n / wide);
    let out = '';
    for (let q = 0; q < n; q++) { const row = Math.floor(q / wide), many = Math.min(wide, n - row * wide); out += house(x + (q % wide - (many - 1) / 2) * 13.5 * k + (row % 2 ? 3 : -3) * k, y + (row - (rows - 1) / 2) * 13 * k, hash(q, i, 9) > 0.62); }
    return out;
  };
  const field = (x, y) => `<rect x="${r(x)}" y="${r(y)}" width="${r(36 * k)}" height="${r(13 * k)}" fill="#e6b03c"/><path d="M${r(x)} ${r(y + 4.5 * k)}h${r(36 * k)}m0 ${r(4.5 * k)}h${r(-36 * k)}" stroke="#c98f22" stroke-width="${r(1.4 * k)}"/>`;
  const done = road === 'road' ? 1 : road === 'work' ? 1 - left / WEEKS : 0;
  const line = (d, color, wide, more = '') => `<path d="M${d}" fill="none" stroke="${color}" stroke-width="${r(wide * k)}" stroke-linecap="round" ${more}/>`;
  const carts = flow && done === 1 ? Math.min(9, Math.ceil((flow.grain + flow.cloth / 3 + flow.timber) / 25)) : 0, rafts = flow && done < 1 ? Math.min(5, Math.ceil(flow.timber / 12)) : 0;
  const cart = i => { const [x, y] = along(way, (i + 0.7) / (carts + 0.4)); return `<path d="M${r(x - 4 * k)} ${r(y - 6 * k)}h${r(8 * k)}v${r(4.5 * k)}h${r(-8 * k)}z" fill="#7a5230"/><circle cx="${r(x - 2.4 * k)}" cy="${r(y - k)}" r="${r(1.7 * k)}" fill="#1b2d33"/><circle cx="${r(x + 2.4 * k)}" cy="${r(y - k)}" r="${r(1.7 * k)}" fill="#1b2d33"/>`; };
  const raft = i => { const [x, y] = along(river, 0.34 + (i + 0.5) / rafts * 0.5); return `<path d="M${r(x - 6 * k)} ${r(y)}h${r(12 * k)}m0 ${r(3 * k)}h${r(-12 * k)}m0 ${r(3 * k)}h${r(12 * k)}" stroke="#8a5a32" stroke-width="${r(2.4 * k)}"/>`; };
  const shore = `M-10 ${r(coast + 8 * k)}Q${r(X(0.25))} ${r(coast - 10 * k)} ${r(X(0.5))} ${r(coast + 4 * k)}T${r(w + 10)} ${r(coast - 6 * k)}V${h + 10}H-10Z`;
  return {
    svg: `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><rect width="${w}" height="${h}" fill="#a5c25f"/><path d="M0 0H${w}V${r(Y(0.12))}Q${r(X(0.7))} ${r(Y(0.2))} ${r(X(0.4))} ${r(Y(0.1))}T0 ${r(Y(0.2))}Z" fill="#8fb052"/>${
      line(path(river), '#ecd9a0', 34)}<path d="${shore}" fill="#2f8790" stroke="#ecd9a0" stroke-width="${r(9 * k)}"/>${line(path(river), '#2f8790', 25)}<path d="M${r(X(0.16))} ${r(coast - 4 * k)}v${r(26 * k)}" stroke="#7a5230" stroke-width="${r(5 * k)}"/>${
      done < 1 ? line(path(way, done), '#fff', 2.6, `stroke-dasharray="${r(1 * k)} ${r(8 * k)}"`) : ''}${done > 0 ? line(path(way, 0, done), '#b39a6d', 9) + line(path(way, 0, done), '#e2d0a4', 6) : ''}${
      field(homes[1][0] - 20 * k, homes[1][1] + 38 * k)}${field(homes[1][0] + 24 * k, homes[1][1] + 46 * k)}${trees}${town(1)}${town(0)}${Array.from({ length: carts }, (_, i) => cart(i)).join('')}${Array.from({ length: rafts }, (_, i) => raft(i)).join('')}</svg>`,
    at: [[homes[0][0], homes[0][1] + 34 * k], [homes[1][0], homes[1][1] - 34 * k]], // under the port and above the inland town
    way: [X(0.77), Y(0.62)], // free land beside the river
  };
}
