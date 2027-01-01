// Packed (.gz) downloads for the engine and the rules wasm, unpacked in the page with DecompressionStream.
// No imports: ui.js and trial3d.js import this module first so it wraps fetch before core.js asks for commcap.wasm.
// The wrapper is removed again after the engine has started (or failed to start).

let origFetch = null, active = false, watch = null;

const baseURI = () => globalThis.document?.baseURI || globalThis.location?.href || 'http://localhost/';
const hrefOf = raw => new URL(raw, baseURI()).href;
const gzHref = href => { const u = new URL(href); u.pathname += '.gz'; return u.href; };

function report() {
  if (!watch?.onProgress) return;
  let loaded = 0, total = 0, unknown = false;
  for (const s of watch.stats.values()) {
    loaded += s.loaded;
    if (s.total > 0) total += s.total; else unknown = true;
  }
  const key = unknown ? `${loaded}|?` : `${loaded}|${total}`;
  if (key !== watch.lastKey) { watch.lastKey = key; watch.onProgress(loaded, unknown ? 0 : total); }
}

/** Streams a response body, counting network bytes read and unpacking gzip only when 1f 8b is still there. */
function unpackBody(res, onBytes, onDone) {
  const reader = res.body.getReader();
  const first = [];
  let n = 0, finished = false;
  const finish = () => { if (!finished) { finished = true; onDone?.(); } };
  return (async () => {
    while (n < 2) {
      const r = await reader.read();
      if (r.done) break;
      first.push(r.value); n += r.value.byteLength; onBytes(r.value.byteLength);
    }
    const head = new Uint8Array(n);
    let at = 0;
    for (const c of first) { head.set(c, at); at += c.byteLength; }
    const packed = head[0] === 0x1f && head[1] === 0x8b;
    let sent = false;
    const raw = new ReadableStream({
      async pull(c) {
        try {
          if (!sent) { sent = true; if (head.length) c.enqueue(head); return; }
          const r = await reader.read();
          if (r.done) { finish(); c.close(); return; }
          onBytes(r.value.byteLength);
          c.enqueue(r.value);
        } catch (e) { finish(); throw e; }
      },
      cancel(reason) { finish(); return reader.cancel(reason); },
    });
    return packed ? raw.pipeThrough(new DecompressionStream('gzip')) : raw;
  })();
}

async function fetchPacked(url, mime, track) {
  const w = track ? watch : null;
  if (w) { w.pending++; w.lastByte = performance.now(); }
  try {
    const res = await origFetch.call(globalThis, url, { credentials: 'same-origin' });
    if (!res.ok) { const e = new Error(`Failed loading ${url} (${res.status})`); e.status = res.status; throw e; }
    let stat = null;
    if (w) {
      const enc = res.headers.get('Content-Encoding') || '';
      // With Content-Encoding: gzip the browser already unpacked the body, so wire byte counts are not visible per chunk.
      stat = { loaded: 0, total: enc.includes('gzip') ? 0 : (Number(res.headers.get('Content-Length')) || 0) };
      w.stats.set(url, stat);
    }
    const stream = await unpackBody(res, n => {
      if (w) w.lastByte = performance.now();
      if (stat) { stat.loaded += n; report(); }
    }, () => { if (w) { w.pending--; w.lastByte = performance.now(); } });
    return new Response(stream, { status: 200, headers: { 'Content-Type': mime } });
  } catch (e) {
    if (w) { w.pending--; w.lastByte = performance.now(); }
    throw e;
  }
}

function wrappedFetch(input, init) {
  const raw = typeof input === 'string' ? input : input?.url || '';
  let u;
  try { u = new URL(raw, baseURI()); } catch { return origFetch.call(globalThis, input, init); }
  if (watch && (u.href === watch.baseHref + '.wasm' || u.href === watch.baseHref + '.pck')) {
    const mime = u.href.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream';
    const w = watch;
    return fetchPacked(gzHref(u.href), mime, true).catch(err => {
      w.onError?.(err);
      // Keep Godot's internal loader promise pending so its retry chain never rejects unhandled after we fall back.
      return new Promise(() => {});
    });
  }
  if (u.pathname.endsWith('/commcap.wasm')) {
    return fetchPacked(gzHref(u.href), 'application/wasm', false).catch(() => origFetch.call(globalThis, input, init));
  }
  return origFetch.call(globalThis, input, init);
}

export function installPackedFetch() {
  if (active || typeof globalThis.fetch !== 'function' || typeof globalThis.DecompressionStream !== 'function') return;
  origFetch = globalThis.fetch;
  globalThis.fetch = wrappedFetch;
  active = true;
}

export function uninstallPackedFetch() {
  if (active && origFetch) globalThis.fetch = origFetch;
  active = false; watch = null;
}

export function watchEngine(base, { onProgress, onError } = {}) {
  installPackedFetch();
  watch = { baseHref: hrefOf(base), onProgress, onError, stats: new Map(), lastKey: '', pending: 0, lastByte: performance.now() };
}

/** Download activity for the stall watchdog: how many engine files are still arriving and when a byte last came. */
export function engineDownloadState() {
  return watch ? { pending: watch.pending, lastByte: watch.lastByte } : { pending: 0, lastByte: performance.now() };
}

export function unwatchEngine() {
  watch = null;
}

/** Loads town.js from town.js.gz (inline script, removed after running), or plain town.js when .gz or inline fails. */
export async function loadEngineScript(base) {
  const baseHref = hrefOf(base), gz = gzHref(baseHref + '.js');
  let ran = false;
  try {
    const res = await fetchPacked(gz, 'text/javascript', true);
    const code = await res.text();
    const s = document.createElement('script');
    s.textContent = code;
    document.head.append(s);
    s.remove();
    ran = typeof window.Engine === 'function';
  } catch { ran = false; }
  if (!ran) {
    if (watch) for (const k of [...watch.stats.keys()]) if (k === gz) watch.stats.delete(k);
    await new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = base + '.js'; s.onload = ok; s.onerror = () => no(new Error('Cannot load ' + s.src));
      document.head.append(s);
    });
  }
  if (typeof window.Engine !== 'function') throw new Error('Engine script did not define window.Engine');
}

// Self-install on evaluation: imported first by ui.js and trial3d.js, before core.js starts fetching commcap.wasm.
installPackedFetch();
