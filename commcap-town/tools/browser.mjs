// Plays the game in a real Firefox on Jarvis, in a hidden window. Works only where Firefox and geckodriver are installed.
// import { open } from '/archive/CommCap/commcap-town/tools/browser.mjs'; const b = await open('http://127.0.0.1:8077/');
// b.click(css), b.run(script, ...args) in the page, b.shot('file.png'), b.wait(ms), and always b.close() at the end.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
/** Without the desktop's display even a hidden Firefox has no 3D graphics, and over ssh nobody sets it */
export async function open(url, { width = 390, height = 844, port = 4470, visible = false } = {}) {
  const driver = spawn('/snap/bin/geckodriver', ['--port', String(port)], { stdio: 'ignore', env: { XDG_RUNTIME_DIR: `/run/user/${process.getuid()}`, WAYLAND_DISPLAY: 'wayland-0', ...process.env } }), base = `http://127.0.0.1:${port}/session`;
  const call = async (method, path, body) => { const r = await fetch(base + path, { method, body: body && JSON.stringify(body), headers: { 'content-type': 'application/json' } }), j = await r.json(); if (!r.ok) throw new Error(`${j.value.error}: ${j.value.message}`); return j.value; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let s; for (let i = 0; !s; i++) try { s = await call('POST', '', { capabilities: { alwaysMatch: { browserName: 'firefox', 'moz:firefoxOptions': { args: visible ? [] : ['-headless'], prefs: { 'webgl.force-enabled': true, 'webgl.disabled': false, 'gfx.webrender.software': !visible } } } } }); } catch (e) { if (i > 20) { driver.kill(); throw e; } await wait(300); }
  const id = '/' + s.sessionId, run = (script, ...args) => call('POST', id + '/execute/sync', { script, args });
  const extra = async () => run('return [outerWidth - innerWidth, outerHeight - innerHeight]');
  await call('POST', id + '/url', { url }); const [w, h] = await extra(); await call('POST', id + '/window/rect', { width: Math.max(500, width) + w, height: height + h });
  if (width < 500) { // Firefox makes no window this narrow, so the game runs in a frame
    await run("document.documentElement.innerHTML = '<body style=\"margin:0;background:#888\"></body>'; const f = document.createElement('iframe'); f.src = arguments[0]; f.style.cssText = `border:0;width:${arguments[1]}px;height:${arguments[2]}px`; document.body.append(f)", url, width, height);
    await call('POST', id + '/frame', { id: 0 });
  }
  return { run, wait, shot: async file => writeFileSync(file, Buffer.from(await call('GET', id + '/screenshot'), 'base64')),
    click: async css => { const e = await call('POST', id + '/element', { using: 'css selector', value: css }); await call('POST', `${id}/element/${Object.values(e)[0]}/click`, {}); },
    close: async () => { await call('DELETE', id).catch(() => {}); driver.kill(); } };
}
