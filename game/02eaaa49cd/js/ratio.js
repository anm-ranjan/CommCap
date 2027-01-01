// Adaptive quality ladder for the Godot town. Pure logic: no DOM, so Node and both phone simulations test it.
// Rungs: 1 full picture, 2 simpler shadows, 3 dark spots only, then pixel ratio 1.5, 1.25, 1 (those below start ratio).
// c.ratio stays the numeric pixel ratio (simulations read it); c.level and c.shadowLevel drive the page.
// A lower rung is only kept after an A-B-B-A to-and-fro comparison with a clear gain; failed searches return to the rung where the search began.

export function fixedRatio(search) {
  try {
    const v = parseFloat(new URLSearchParams(search).get('ratio'));
    return Number.isFinite(v) && v >= 1 && v <= 2 ? v : 0;
  } catch { return 0; }
}

export function fixedLevel(search) {
  try {
    const v = parseInt(new URLSearchParams(search).get('level'), 10);
    return Number.isInteger(v) && v >= 1 && v <= 6 ? v : 0;
  } catch { return 0; }
}

export function makeRatio({ dpr = 1, fixed = 0, fixedLevel: fixedLvl = 0, onChange = () => {} } = {}) {
  const start = Math.min(2, Math.max(1, dpr || 1));
  const rungs = [
    { level: 1, ratio: start, shadow: 1 },
    { level: 2, ratio: start, shadow: 2 },
    { level: 3, ratio: start, shadow: 3 },
    { level: 4, ratio: 1.5, shadow: 3 },
    { level: 5, ratio: 1.25, shadow: 3 },
    { level: 6, ratio: 1, shadow: 3 },
  ];
  const isFixed = !!(fixed >= 1 || fixedLvl >= 1);
  let idx = 0;
  if (fixedLvl >= 1) { const k = rungs.findIndex(r => r.level === fixedLvl); idx = k >= 0 ? k : 0; }

  const windowMs = 3000, settleMs = 1000, sustainMs = 800, downMs = 22;
  const switchSettleMs = 350, blockMs = 1200, minGain = 0.09, minBlockSamples = 12;
  const maxFail = 3, retryMs = 45000, initialDelayMs = 19000, resumeDelayMs = 45000, upMs = 15, quietMs = 20000;

  let mode = 'idle', baseIdx = idx, candIdx = idx, bPhase = 0, phaseMeans = [];
  let blockSamples = [], winSamples = [], lastT = null, ignoreUntil = 0, blockEnd = 0, lastEval = 0;
  let slowSince = null, quietSince = null, retryAfter = initialDelayMs, failures = 0, upUsed = false, lastMean = 0, lastMedian = 0;
  let active = true;

  const trimMean = list => {
    if (!list.length) return 0;
    const a = list.map(s => s.dt).sort((x, y) => x - y);
    const keep = Math.max(1, Math.ceil(a.length * 0.9)); // leave out the slowest 10% (single very long pictures)
    let sum = 0;
    for (let i = 0; i < keep; i++) sum += a[i];
    return sum / keep;
  };
  const medianOf = list => {
    if (!list.length) return 0;
    const a = list.map(s => s.dt).sort((x, y) => x - y);
    return a.length % 2 ? a[a.length >> 1] : (a[(a.length >> 1) - 1] + a[a.length >> 1]) / 2;
  };

  function applyRung(i) {
    const changed = i !== idx;
    idx = i;
    if (changed) onChange(rungs[idx].ratio, rungs[idx].level, rungs[idx].shadow);
  }
  function settle(now, ms = settleMs) {
    winSamples = []; blockSamples = []; lastT = now; ignoreUntil = now + ms; slowSince = null; quietSince = null; lastEval = 0;
  }
  function enterPhase(rungIdx, now) {
    applyRung(rungIdx);
    blockSamples = [];
    lastT = now;
    ignoreUntil = now + switchSettleMs;
    blockEnd = ignoreUntil + blockMs;
  }
  function abortCompare(now) {
    if (mode !== 'compare') return;
    mode = 'idle';
    applyRung(baseIdx);
    settle(now);
  }
  function startSearch(now) {
    let next = idx + 1;
    while (next < rungs.length && rungs[next].ratio > rungs[idx].ratio + 1e-3) next++;
    if (next >= rungs.length) { failures++; retryAfter = now + retryMs; applyRung(idx); settle(now); return; }
    mode = 'compare'; baseIdx = idx; candIdx = next; bPhase = 0; phaseMeans = [];
    enterPhase(baseIdx, now);
  }

  return {
    get ratio() { return fixed >= 1 ? fixed : rungs[idx].ratio; },
    get level() { return rungs[idx].level; },
    get shadowLevel() { return rungs[idx].shadow; },
    get mean() { return lastMean; },
    get median() { return lastMedian; },
    get locked() { return failures >= maxFail; },
    reset(now = 0) { abortCompare(now); mode = 'idle'; settle(now); },
    resized(now = 0) { if (mode === 'idle') settle(now); },
    setActive(on, now = 0) {
      if (!on) { abortCompare(now); active = false; lastT = null; winSamples = []; blockSamples = []; return; }
      const wasActive = active;
      active = true; settle(now);
      // After a real return from the background, leave the picture alone for a while before searching again.
      if (!wasActive) retryAfter = Math.max(retryAfter, now + resumeDelayMs);
    },
    frame(now) {
      if (!active) { lastT = now; return; }
      if (lastT == null) { lastT = now; return; }
      const dt = now - lastT; lastT = now;
      if (now < ignoreUntil) return;
      if (dt <= 0 || dt > 1000) { blockSamples = []; winSamples = []; return; }
      const sample = { t: now, dt };
      blockSamples.push(sample);
      winSamples.push(sample);
      while (winSamples.length && winSamples[0].t < now - windowMs) winSamples.shift();

      if (mode === 'compare') {
        if (now < blockEnd) return;
        // Never judge a block with too few pictures (e.g. after throttling or a stall).
        if (blockSamples.length < minBlockSamples) { abortCompare(now); return; }
        phaseMeans[bPhase] = trimMean(blockSamples);
        bPhase++;
        if (bPhase < 4) { enterPhase((bPhase === 1 || bPhase === 2) ? candIdx : baseIdx, now); return; }
        // A-B-B-A bracket: both pairs have the same mean time, so slow load drift cancels out.
        const mA1 = phaseMeans[0], mB1 = phaseMeans[1], mB2 = phaseMeans[2], mA2 = phaseMeans[3];
        const meanA = (mA1 + mA2) / 2, meanB = (mB1 + mB2) / 2;
        const clearGain = meanA > 0 && meanB > 0 && meanB <= meanA * (1 - minGain);
        if (clearGain) {
          applyRung(candIdx);
          mode = 'idle'; settle(now);
          return;
        }
        // Next lower candidate that does not raise pixel ratio above the baseline.
        let next = candIdx + 1;
        while (next < rungs.length && rungs[next].ratio > rungs[baseIdx].ratio + 1e-3) next++;
        if (next < rungs.length) {
          candIdx = next;
          bPhase = 0; phaseMeans = [];
          enterPhase(baseIdx, now);
        } else {
          // No lower rung gave a clear gain: back to the rung where the search began, retry later at most twice more.
          failures++;
          retryAfter = now + retryMs;
          mode = 'idle';
          applyRung(baseIdx);
          settle(now);
        }
        return;
      }

      if (now - lastEval < 250) return;
      lastEval = now;
      if (winSamples.length >= 20 && now - winSamples[0].t >= windowMs - 200) {
        lastMean = trimMean(winSamples);
        lastMedian = medianOf(winSamples);
      } else return;
      if (isFixed || failures >= maxFail) return;

      if (now >= retryAfter && lastMean > downMs && idx < rungs.length - 1) {
        quietSince = null;
        if (slowSince == null) slowSince = now;
        if (now - slowSince >= sustainMs) startSearch(now);
        return;
      }
      slowSince = null;
      if (!upUsed && idx > 0 && lastMean < upMs) {
        if (quietSince == null) quietSince = now;
        if (now - quietSince >= quietMs) {
          upUsed = true; quietSince = null;
          applyRung(idx - 1); settle(now);
        }
      } else quietSince = null;
    },
    info() {
      return { ratio: fixed >= 1 ? fixed : rungs[idx].ratio, level: rungs[idx].level, shadowLevel: rungs[idx].shadow, mean: +lastMean.toFixed(2), median: +lastMedian.toFixed(2), locked: failures >= maxFail, fixed: isFixed, failures, upUsed };
    },
  };
}
