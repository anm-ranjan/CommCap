// Which town picture the page shows: ?view=godot or ?view=old in the address wins over the saved setting.
// Pure choice logic plus small browser helpers, so Node can test every combination.

export const PICTURE_KEY = 'commcap-town-picture'; // 'new' or 'simple'; never part of a saved game

/**
 * Returns 'godot' or 'old'.
 * Address (?view=old / ?view=godot) beats the localStorage setting; a browser that cannot run Godot gets 'old'.
 */
export function choosePicture({ search = '', stored = null, canGodot = true } = {}) {
  if (!canGodot) return 'old';
  const v = new URLSearchParams(search || '').get('view');
  if (v === 'old') return 'old';
  if (v === 'godot') return 'godot';
  if (stored === 'simple') return 'old';
  return 'godot'; // 'new', missing or unknown setting: the Godot town is the normal picture
}

/** True when the browser has WebGL 2, WebAssembly and DecompressionStream. Frees the probe context at once. */
export function canUseGodot(env = globalThis) {
  try {
    if (typeof env.DecompressionStream !== 'function' || !env.WebAssembly) return false;
    const doc = env.document;
    if (!doc || typeof doc.createElement !== 'function') return false;
    const c = doc.createElement('canvas');
    if (!c || typeof c.getContext !== 'function') return false;
    const gl = c.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension?.('WEBGL_lose_context')?.loseContext?.();
    return true;
  } catch {
    return false;
  }
}

export function readSetting(storage = globalThis.localStorage) {
  try {
    const v = storage?.getItem(PICTURE_KEY);
    return v === 'simple' || v === 'new' ? v : null;
  } catch {
    return null;
  }
}

export function writeSetting(value, storage = globalThis.localStorage) {
  try {
    storage?.setItem(PICTURE_KEY, value === 'simple' ? 'simple' : 'new');
    return true;
  } catch {
    return false;
  }
}

/** Settings block on the "What happened, And settings" page. Plain words, also for a town up the river. */
export function pictureSettingHtml(stored = readSetting()) {
  const current = stored === 'simple' ? 'simple' : 'new';
  const b = (v, label) => `<button data-go="picture" data-v="${v}" aria-pressed="${current === v}">${label}</button>`;
  return `<h3>Town picture</h3><div class="acts">${b('new', 'New')}${b('simple', 'Simple')}</div><p class="soft">The simple picture is easier on an old phone.</p>`;
}
