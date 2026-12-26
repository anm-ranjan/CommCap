// The opponent. It only uses the same public moves and forecasts a player sees.
import { act, movesOn, toward, other, byId, landsOf, setReform, rand, RULES, odds, defenceOf } from './rules.js';

export const STYLES = {
  balanced: { diplomacy: 1, trade: 1, guard: 1, force: 1, relief: 1, noise: 6 },
  peaceful: { diplomacy: 1, trade: 1, guard: 1, force: 0, relief: 1, noise: 6 },
  warlike: { diplomacy: .35, trade: .35, guard: .2, force: 3, relief: 1, noise: 6 },
  careless: { diplomacy: 1, trade: 1, guard: 1, force: 1, relief: 0, noise: 6 },
  random: { diplomacy: 1, trade: 1, guard: 1, force: 1, relief: 1, noise: 400 },
};

/** Best next move for the side to play, or null to end the turn. */
export function chooseMove(g, style = STYLES.balanced) {
  const s = g.side, foe = other(s), b = g.blocs[s];
  if (g.actionsLeft < 1 || g.over || g.pending) return null;
  let best = null;
  for (const t of g.lands) for (const m of movesOn(g, s, t.id)) {
    if (m.blocked) continue;
    const near = toward(t, s), risk = Math.max(0, toward(t, foe) - 35) * 0.25;
    let v = 0, size = 0;
    if (m.type === 'relief') v = t.unrest > 50 ? (t.unrest - 40) * (t.major ? 1.6 : 0.9) : 0;
    else if (m.type === 'force') {
      m.sizes.forEach((z, i) => {
        const p = z.alone * (1 - m.chance) + (z.alone * .35 + z.allied * .65) * m.chance;
        const w = p * 58 - (1 - p) * 50 - z.troops * 0.12 - b.wars * 4 - (t.owner ? 0 : Math.max(0, near) * 0.3) + (t.owner === foe ? 12 : 0) + risk;
        if (w > v) { v = w; size = i; }
      });
    } else if (t.owner === foe) v = t.unrest > 45 ? m.unrest * (t.unrest / 60) + (t.unrest + m.unrest >= 100 ? 40 : 0) : 0;
    else {
      const gain = m.push + (m.perTurn || 0) * 3;
      v = gain * (1 + (near + 40) / 140) - m.cost * (b.funds < 60 ? 0.45 : 0.15) + risk + (near + m.push >= 100 ? 45 : 0) + t.economy * 0.5;
    }
    if (v <= 0 && style.noise < 100) continue;
    v = v * style[m.type] + rand(g) * style.noise;
    if (style[m.type] && v > 4 && (!best || v > best.v)) best = { type: m.type, id: t.id, size, v };
  }
  return best;
}

/** A major power decides how many troops to send when an attacked territory calls. */
export function chooseAid(g) {
  const p = g.pending, base = defenceOf(byId(g, p.id));
  let best = 0, bv = -odds(p.troops, base) * 60;
  for (const f of [0.35, 0.65, 1]) {
    const n = Math.floor(p.max * f), v = -odds(p.troops, base + n) * 60 + (1 - odds(p.troops, base + n)) * 25 - n * 0.35;
    if (n > 0 && v > bv) { bv = v; best = n; }
  }
  return best;
}

/** Reform when citizens are restless and there is money for it. */
export function chooseCourse(g, s = g.side) {
  const own = landsOf(g, s), avg = own.reduce((a, t) => a + t.unrest, 0) / own.length, b = g.blocs[s];
  if (!b.reform && avg > 34 && b.funds > 30) setReform(g, s, true);
  else if (b.reform && (avg < 14 || b.funds < 8)) setReform(g, s, false);
}
