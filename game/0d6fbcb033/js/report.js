// "Report a problem": a tester writes what went wrong and sends or saves one file with the game in it.
// Stands apart from the game, so that it still works when the game does not start. Nothing leaves the page by itself.
const SAVED = 'commcap-town-1',
  MOST = 20, // faults that are kept
  MARK = '=== The game ===';

const faults = [];
let pace = { now: null, least: null },
  asked = false; // whether the page has already offered a report after a fault
const began = Date.now(),
  after = () => Math.round((Date.now() - began) / 1000);

export function remember(what) {
  const text = String(what?.stack ? `${what.message}\n${what.stack}` : (what?.message ?? what)).slice(0, 1200),
    old = faults.find(f => f.text === text);
  if (old) old.times++;
  else {
    faults.push({ text, times: 1, after: after(), week: globalThis.commcap?.S?.week ?? null });
    if (faults.length > MOST) faults.shift();
  }
}

/** The file as text: first what a person wants to read, then the whole game in one line */
export function compose({ words = '', device = '', facts = {}, faults = [], game = null }) {
  return [
    'CommCap: report of a problem',
    '',
    words.trim() || '(nothing written)',
    '',
    `Device: ${device.trim() || 'not given'}`,
    ...Object.entries(facts).map(([k, v]) => `${k}: ${v ?? 'unknown'}`),
    '',
    `Faults of the page: ${faults.length || 'none'}`,
    ...faults.map(f => `- after ${f.after} s, week ${f.week ?? '-'}, ${f.times} times: ${f.text.replace(/\n/g, '\n    ')}`),
    '',
    MARK,
    JSON.stringify(game),
    '',
  ].join('\n');
}
/** The game out of such a file, or null */
export function gameOf(text) {
  const at = text.lastIndexOf('\n' + MARK);
  if (at < 0) return null;
  try {
    return JSON.parse(text.slice(at + MARK.length + 1));
  } catch {
    return null;
  }
}

function currentGame() {
  const c = globalThis.commcap;
  try {
    if (c?.S) return c.R.save(c.S);
  } catch (e) {
    remember(e);
  }
  try {
    return JSON.parse(localStorage.getItem(SAVED));
  } catch {
    return null;
  }
}
function graphics() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'no WebGL 2';
    const x = gl.getExtension('WEBGL_debug_renderer_info'),
      name = gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return 'unknown';
  }
}
function facts() {
  const c = globalThis.commcap,
    S = c?.S,
    version = new URL(document.baseURI).pathname.match(/([0-9a-f]{10})\/$/)?.[1]; // the folder a release lies in
  return {
    Time: new Date().toISOString(),
    Version: version || 'not a release',
    Game: S ? `${S.side === 'plan' ? 'communism' : 'capitalism'}, week ${S.week}, term ${S.term}, ${c.R.country?.() ? 'two towns' : 'one town'}` : 'not started',
    Picture: document.querySelector('#stage canvas') ? c?.picture || 'unknown' : 'none',
    'Pictures a second': `${pace.now ?? '-'} lately, ${pace.least ?? '-'} at the lowest`,
    Browser: navigator.userAgent,
    Screen: `${innerWidth} x ${innerHeight}, ratio ${devicePixelRatio}`,
    Graphics: graphics(),
    'Page open for': `${after()} s`,
  };
}

// How many pictures a second the page really shows, in blocks of five seconds. A hidden page does not count.
function watchPace() {
  let from = 0,
    n = 0;
  const tick = t => {
    requestAnimationFrame(tick);
    if (document.hidden || !globalThis.commcap?.S || !from || t - from > 9000) return (from = t), (n = 0), undefined;
    n++;
    if (t - from < 5000) return;
    const v = Math.round((n * 1000) / (t - from));
    pace = { now: v, least: Math.min(v, pace.least ?? v) };
    from = t;
    n = 0;
  };
  requestAnimationFrame(tick);
}

let box, speedWas;
function build() {
  box = document.createElement('dialog');
  box.id = 'report';
  box.setAttribute('aria-labelledby', 'report-title');
  box.innerHTML = `<h2 id="report-title">Report a problem</h2>
<label>What did you do, and what went wrong?<textarea id="report-words" rows="5" maxlength="4000"></textarea></label>
<label>Which phone or computer is it?<input id="report-device" type="text" maxlength="80" autocomplete="off"></label>
<p class="soft">The report holds your words, your game, the kind of browser and screen, and faults that the page noticed. The game sends nothing by itself. Please pass the file on to the person who invited you.</p>
<div class="acts"><button type="button" class="main" id="report-send" hidden>Send the report</button><button type="button" id="report-save">Save it as a file</button><button type="button" id="report-close">Back to the game</button></div><p id="report-said" role="status"></p>`;
  document.body.append(box);
  const $ = id => box.querySelector('#report-' + id),
    text = () => compose({ words: $('words').value, device: $('device').value, facts: facts(), faults, game: currentGame() }),
    name = () => `commcap-report-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`,
    file = () => new File([text()], name(), { type: 'text/plain' });
  try {
    if (navigator.canShare?.({ files: [new File(['x'], 'x.txt', { type: 'text/plain' })] })) $('send').hidden = false;
  } catch {}
  if ($('send').hidden) $('save').className = 'main';
  $('send').onclick = async () => {
    try {
      await navigator.share({ files: [file()], title: 'CommCap report' });
      $('said').textContent = 'Thank you. The report is on its way.';
    } catch (e) {
      if (e.name !== 'AbortError') $('said').textContent = 'This phone could not send it. Please save it as a file.';
    }
  };
  $('save').onclick = () => {
    const f = file(),
      a = document.createElement('a');
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    $('said').textContent = `Saved as ${f.name}. Please pass it on to the person who invited you.`;
  };
  $('close').onclick = () => box.close();
  box.addEventListener('close', () => {
    if (globalThis.commcap && speedWas != null) globalThis.commcap.speed = speedWas;
    speedWas = null;
  });
  // For whoever reads the reports: with ?reports in the address, a report can be played on
  if (new URLSearchParams(location.search).has('reports')) {
    const l = document.createElement('label'),
      i = document.createElement('input');
    l.textContent = 'Open a report. It replaces the game in this browser.';
    i.type = 'file';
    i.id = 'report-open';
    i.onchange = async () => {
      const game = i.files[0] && gameOf(await i.files[0].text());
      if (game) globalThis.commcap.load(game);
      else $('said').textContent = 'There is no game in this file.';
    };
    l.append(i);
    box.append(l);
  }
}
export function openReport() {
  if (!box) build();
  if (box.open) return;
  box.querySelector('#report-said').textContent = '';
  speedWas = globalThis.commcap?.speed ?? null;
  if (globalThis.commcap) globalThis.commcap.speed = 0;
  box.showModal();
}
/** After a fault, or when the game cannot start: a button that stays until it is used or put away */
function offer() {
  if (asked) return;
  asked = true;
  const p = document.createElement('div');
  p.id = 'fault';
  p.setAttribute('role', 'alert');
  p.innerHTML = '<span>Something went wrong in the game.</span><button type="button" data-report>Report it</button><button type="button" aria-label="Put away">×</button>';
  p.lastChild.onclick = () => p.remove();
  p.children[1].addEventListener('click', () => p.remove());
  document.body.append(p);
}

if (globalThis.document?.documentElement) {
  const fault = e => {
    remember(e);
    offer();
  };
  addEventListener('error', e => {
    if (/ResizeObserver loop/.test(e.message)) return; // browsers say this about harmless delays
    if (e.error || e.message) fault(e.error || e.message);
    else if (e.target?.src || e.target?.href) remember('Could not load ' + (e.target.src || e.target.href));
  }, true);
  addEventListener('unhandledrejection', e => fault(e.reason));
  const say = console.error;
  console.error = (...a) => {
    remember(a.find(x => x instanceof Error) || a.join(' '));
    say.apply(console, a);
  };
  document.addEventListener('click', e => {
    if (e.target.closest?.('[data-report]')) openReport();
  });
  // The game did not start, and the page says so
  const wait = document.getElementById('wait');
  if (wait)
    new MutationObserver(() => {
      if (/could not/.test(wait.textContent)) offer();
    }).observe(wait, { childList: true, characterData: true, subtree: true });
  watchPace();
}
