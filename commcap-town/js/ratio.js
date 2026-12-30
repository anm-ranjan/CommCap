// Adaptive pixel ratio for the Godot canvas. Pure logic: no DOM, so Node can test it with rows of times.
// The page keeps text, markers and taps in CSS pixels; only the canvas backing store changes size.

export const LEVELS = [2, 1.5, 1.25, 1];

export function fixedRatio(search) {
  const v = Number(new URLSearchParams(search || '').get('ratio'));
  return v >= 1 && v <= 2 ? v : 0;
}

/**
 * Judges a 3 s window by its trimmed mean (slowest 10% left out, so single very long pictures do not count).
 * Steps down when the mean stays above 20 ms. A step that brings less than 3% gain (and is not already fast)
 * is undone, but not locked for good: it is tried again after 30 s, at most 3 failed attempts in all.
 * A steady 30 fps battery-saver cap brings 0% gain, so it returns to the start level and stays there.
 * Goes up at most once in a session, after 20 s of quiet fast pictures.
 */
export function makeRatio({ dpr = 1, fixed = 0, onChange = () => {} } = {}) {
  const start = Math.min(2, Math.max(1, dpr || 1));
  const isFixed = fixed >= 1 && fixed <= 2 ? fixed : 0;
  const windowMs = 3000, settleMs = 1200, sustainMs = 1000;
  const downMs = 20, gainMin = 0.03, fastMs = 20, trim = 0.1;
  const maxFail = 3, retryMs = 30000, upMs = 15, quietMs = 20000;

  let current = isFixed || start;
  let samples = [], lastT = null, ignoreUntil = 0, lastEval = 0, active = true;
  let slowSince = null, quietSince = null, pending = null, lastMean = 0, lastMedian = 0;
  let failures = 0, retryAfter = 0, upUsed = false, upCount = 0;

  function stats() {
    const a = samples.map(s => s.dt).sort((x, y) => x - y);
    const keep = Math.max(1, Math.ceil(a.length * (1 - trim)));
    let sum = 0;
    for (let i = 0; i < keep; i++) sum += a[i];
    const mid = a.length >> 1;
    return { mean: sum / keep, median: a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2 };
  }

  function settle(now) {
    samples = []; lastT = now; ignoreUntil = now + settleMs;
    slowSince = null; quietSince = null; lastEval = 0;
  }

  function change(next, now) {
    current = next;
    onChange(current);
    settle(now);
  }

  return {
    get ratio() { return current; },
    get mean() { return lastMean; },
    get median() { return lastMedian; },
    get locked() { return failures >= maxFail; },
    get failures() { return failures; },
    /** Leave out pictures after loading, a new town, a return from background or a size change. */
    reset(now = 0) { pending = null; settle(now); },
    /** Canvas backing size changed (also after a ratio step): settle without cancelling a trial. */
    resized(now = 0) { settle(now); },
    setActive(on, now = 0) { active = on; if (on) settle(now); else lastT = null; },
    frame(now) {
      if (!active) { lastT = now; return; }
      if (lastT == null) { lastT = now; return; }
      const dt = now - lastT;
      lastT = now;
      if (now < ignoreUntil) return;
      if (dt <= 0 || dt > 1000) { samples = []; slowSince = null; return; } // long stall / background gap
      samples.push({ t: now, dt });
      while (samples.length && samples[0].t < now - windowMs) samples.shift();
      if (now - lastEval < 250) return;
      lastEval = now;
      if (now - samples[0].t < windowMs - 200 || samples.length < 20) return;
      const s = stats();
      lastMean = s.mean; lastMedian = s.median;
      if (isFixed) return;

      if (pending) {
        const gain = (pending.beforeMean - s.mean) / pending.beforeMean;
        const from = pending.from;
        pending = null;
        if (gain < gainMin && s.mean > fastMs) {
          failures++;
          retryAfter = now + retryMs;
          change(from, now);
        }
        return;
      }
      if (failures >= maxFail) return;

      if (now >= retryAfter && s.mean > downMs && current > 1) {
        quietSince = null;
        if (slowSince == null) slowSince = now;
        if (now - slowSince >= sustainMs) {
          const next = LEVELS.find(l => l < current - 1e-3);
          if (next != null) {
            pending = { from: current, beforeMean: s.mean };
            change(next, now);
          }
        }
        return;
      }
      slowSince = null;

      if (!upUsed && current < start - 1e-3 && s.mean < upMs) {
        if (quietSince == null) quietSince = now;
        if (now - quietSince >= quietMs) {
          const nextUp = LEVELS.slice().reverse().find(l => l > current + 1e-3 && l <= start + 1e-3);
          upUsed = true;
          upCount++;
          quietSince = null;
          if (nextUp != null) change(nextUp, now);
        }
      } else quietSince = null;
    },
    info() {
      return { ratio: current, mean: +lastMean.toFixed(2), median: +lastMedian.toFixed(2), locked: failures >= maxFail, fixed: !!isFixed, upUsed, upCount, failures };
    },
  };
}
