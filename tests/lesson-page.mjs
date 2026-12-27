// The lesson in the real game, in a real browser (Edge or Chrome, hidden, with a throwaway profile): first start, skip,
// passing, replay, a fall, an old save, and that no two things on the screen lie over each other.
//   node tests/lesson-page.mjs first | again | touch 750x330 640x360 ... | mouse 1280x720 ...        PICS=folder keeps pictures
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const part = process.argv.slice(2).join('-') || 'first', PICS = process.env.PICS, wait = (t) => new Promise((r) => setTimeout(r, t));
const exe = [process.env.BROWSER_EXE, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));
if (!exe) { console.log('SKIPPED: no Edge or Chrome here (set BROWSER_EXE)'); process.exit(2); }
let bad = 0;
const check = (ok, what, more = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', what, ok ? '' : more); };

const server = await createServer({ server: { port: 0, strictPort: false, hmr: false, watch: null }, logLevel: 'error', cacheDir: `node_modules/.vite-${part}` });
await server.listen();
const home = `http://localhost:${server.httpServer.address().port}/`;
const dir = mkdtempSync(join(tmpdir(), 'lesson-'));
const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
let ws, id = 0; const open = new Map(), errors = [];
const send = (method, params = {}) => new Promise((ok, no) => { open.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params })); });
async function js(code) {
  const r = await send('Runtime.evaluate', { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function size(w, h, touch) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: touch });
  await send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: 5 });
}
/** Opens the game with this save (null: never been here). */
async function start(save, query = '') {
  await send('Page.navigate', { url: `${home}favicon.none` }); await wait(300);
  await js(`localStorage.clear(); ${save ? `localStorage['khatra-ghat-1'] = ${JSON.stringify(JSON.stringify(save))};` : ''}`);
  await visit(query);
}
async function visit(query = '') {
  await send('Page.navigate', { url: home + query }); await wait(1500);
  await js(`for (let i = 0; i < 200 && !window.__game; i++) await new Promise((r) => setTimeout(r, 200)); window.R = await import('/tests/dev/ride.js'); await R.ready();`);
}
const state = () => js(`const G = __game; return { mode: G.mode, road: G.sim.level.id, school: G.save.school, money: G.save.money, trips: G.save.trips, open: G.save.open, falls: G.save.falls, lesson: G.lesson?.step.id || '', learn: !!document.querySelector('.learn'), screen: document.getElementById('screen').innerText.replace(/\\s+/g, ' ') };`);
const click = (what) => js(`const b = document.querySelector('[data-do="${what}"]'); if (!b) throw new Error('no button ${what}'); b.click(); await new Promise((r) => setTimeout(r, 250)); await R.ready();`);
/** Rides on in short goes, so no call hangs the page. */
async function to(step) { for (let i = 0; i < 40; i++) { const r = await js(`return R.ride((l) => l.step.id === '${step}' && !l.waiting, 6);`); if (r.mode !== 'drive' || r.step === step) break; } await wait(1300); return state(); }
async function pic(name) { if (!PICS) return; mkdirSync(PICS, { recursive: true }); const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); writeFileSync(join(PICS, `${name}.jpg`), Buffer.from(r.data, 'base64')); }

try {
  const port = join(dir, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(port); i++) await wait(100);
  await wait(200);
  const tabs = await (await fetch(`http://127.0.0.1:${readFileSync(port, 'utf8').split('\n')[0]}/json`)).json();
  ws = new WebSocket(tabs.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { const p = open.get(d.id); open.delete(d.id); d.error ? p.no(new Error(d.error.message)) : p.ok(d.result); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
  await send('Page.enable'); await send('Runtime.enable');
  await ({ again, touch: sizes, mouse: sizes }[process.argv[2]] || first)();
  check(!errors.length, 'nothing went wrong in the page', errors.slice(0, 2).join(' | '));
} catch (e) { check(false, 'the test ran to its end', e.stack); }
try { await Promise.race([send('Browser.close'), wait(2000)]); } catch { /* gone already */ }
proc.kill();
await server.close(); await wait(500);
for (const d of [dir, `node_modules/.vite-${part}`]) try { rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* the browser still holds it; it is only a temporary folder */ }
process.exit(bad ? 1 : 0);

async function first() {
  let s;
  await size(750, 330, true);
  await start(null); s = await state();
  check(s.mode === 'welcome' && s.road === 'lesson', 'a new driver is asked first', JSON.stringify(s));
  await click('skip'); s = await state();
  check(s.mode === 'drive' && s.road === 'quarry' && s.school === 'skipped' && !s.lesson, 'Skip goes straight to the first road', JSON.stringify(s));
  await visit(); s = await state();
  check(s.road !== 'lesson', 'and they are not asked again', JSON.stringify(s));
  await start(null, '?dev'); s = await state();
  check(s.road !== 'lesson' && s.mode === 'home', 'developer mode is not sent to school', JSON.stringify(s));

  await start({ trips: 3, open: 2, money: 500 }); s = await state();
  for (const [w, h] of [[640, 360], [915, 412], [1280, 720], [750, 330]]) {
    await size(w, h, true); await wait(500); await pic(`menu-${w}x${h}`);
    const over = await js(`const box = (e) => e.getBoundingClientRect(), all = [...document.querySelectorAll('.home .logo, .purse > *, .about')].map(box), out = []; all.forEach((a, i) => all.slice(i + 1).forEach((b) => { if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) out.push(i); })); return out;`);
    check(!over.length, `the menu has room for the button at ${w}x${h}`, over.join());
  }
  check(s.mode === 'home' && s.learn && s.money === 500, 'an old save opens on the menu, with a button for the lesson', JSON.stringify(s));
  await click('lesson'); s = await state();
  check(s.mode === 'drive' && s.lesson === 'go', 'that button starts it', JSON.stringify(s));
  await to('bumps');
  await js(`const G = __game, orig = G.input.read; G.input.read = () => ({ throttle: 1, brake: 0, steer: -G.sim.track.side, hand: false, tip: 0, horn: false }); for (let t = 0; t < 1800 && (G.mode === 'drive' || G.mode === 'fallen'); t++) G.step(1 / 60); G.input.read = orig; await new Promise((r) => setTimeout(r, 400)); await R.ready();`);
  s = await state();
  check(s.mode === 'drive' && s.lesson && s.falls === 0 && s.money === 500 && !s.screen, 'driving off the edge puts them back, at no cost', JSON.stringify(s));
}

async function again() {
  let s;
  await size(750, 330, true);
  await start({ trips: 3, open: 2, money: 500 });
  await click('lesson'); await to('done-nothing'); await wait(2500); s = await state();
  check(s.mode === 'done' && s.school === 'done' && s.money === 700, 'passing pays once', JSON.stringify(s));
  check(s.trips === 3 && s.open === 2, 'and is not a trip, nor a road', JSON.stringify(s));
  await click('home'); s = await state();
  check(s.mode === 'home' && s.road !== 'lesson', 'back to the menu', JSON.stringify(s));
  await click('lesson'); await to('stop');
  await js(`__game.act('pause'); await new Promise((r) => setTimeout(r, 300));`);
  await click('skip'); s = await state();
  check(s.mode === 'home' && s.school === 'done' && s.money === 700, 'a second go can be left from the pause menu', JSON.stringify(s));
  await start({ trips: 3, open: 2, money: 700, school: 'done' }); await click('lesson');
  await js(`__game.sim.events.push({ type: 'done' });`); await wait(2500); s = await state();
  check(s.mode === 'done' && s.money === 700, 'and passing again does not pay again', JSON.stringify(s));
}

/** Straight to a step with the lesson's own "Back a little"; there the window takes each size in turn. */
async function sizes() {
  const touch = process.argv[2] === 'touch', list = process.argv.slice(3), wrong = Object.fromEntries(list.map((n) => [n, []]));
  const to4 = (name) => size(...name.split('x').map(Number), touch).then(() => wait(700));
  await to4(list[0]); await start(null);
  for (const name of list) { await to4(name); await pic(`${name}-welcome`); }
  await to4(list[0]); await click('lesson');
  await js(`__game.input.read = () => ({ throttle: 0, brake: 0, steer: 0, hand: true, tip: 0, horn: false });`); // stands still while it is measured
  for (const step of ['go', 'look', 'bumps', 'pass', 'low', 'park', 'back']) {
    if (step !== 'go') { await to4(list[0]); await js(`const l = __game.lesson; l.n = l.steps.findIndex((s) => s.id === '${step}'); l.steps.slice(0, l.n + 1).forEach((s) => l.shown.add(s.show)); __game.act('rescue'); await R.ready(); l.n = l.steps.findIndex((s) => s.id === '${step}');`); await to(step); } else await wait(600);
    for (const name of list) {
      await to4(name);
      if (step === 'low' && touch) { await pic(`${name}-low-shut`); await js(`const t = document.getElementById('tray'); if (t.offsetWidth && !document.body.classList.contains('tray')) t.click(); await new Promise((r) => setTimeout(r, 500));`); }
      const r = await js(`
        const seen = (e) => { const c = getComputedStyle(e), b = e.getBoundingClientRect(); return e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && b.width > 4 && b.height > 4 && c.opacity > 0.1; };
        const box = (e) => { const b = e.getBoundingClientRect(); return { n: e.id || e.dataset.do || e.dataset.sw || e.dataset.tip || e.className, l: b.left, t: b.top, r: b.right, b: b.bottom }; };
        const teach = document.querySelector('#teach > *') || document.getElementById('teach');
        const all = [teach, ...document.querySelectorAll('#hud .knob, #hud .sw, #hud .mirror, #mirror, #mirror2, #count, #t-wheel, #t-go, #t-stop, #hud [data-tip]')].filter((e, i, a) => a.indexOf(e) === i && seen(e)).map(box);
        const out = []; // 4: the pictures have a clear edge that wide
        all.forEach((a, i) => { if (a.l < -2 || a.t < -2 || a.r > innerWidth + 2 || a.b > innerHeight + 2) out.push(a.n + ' off the screen'); all.slice(i + 1).forEach((b) => { if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 4) out.push(a.n + ' over ' + b.n + ' (' + [a.t, a.b, b.t, b.b].map(Math.round) + ')'); }); });
        return { out, n: all.length, touch: document.body.classList.contains('touching'), words: teach.innerText, lit: document.querySelectorAll('.lit').length };`);
      await pic(`${name}-${step}`);
      if (r.out.length) wrong[name].push(`${step}: ${r.out.join(', ')}`);
      if (!r.words.trim()) wrong[name].push(`${step}: no words`);
      if (r.touch !== touch) wrong[name].push(`${step}: touching is ${r.touch}`);
    }
  }
  for (const name of list) check(!wrong[name].length, `${name} ${process.argv[2]}: words shown, nothing over anything`, '\n   ' + wrong[name].join('\n   '));
}
