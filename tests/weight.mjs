/*
 * Is the game still light enough for the web? Builds it, weighs it as the web host sends it (gzip), and lets a hidden Edge or Chrome start it as somebody
 * who has never been here, up to the moment the lesson can be driven. The limits are in docs/DESIGN.md. About half a minute.
 *   node tests/weight.mjs            fails when a limit is passed, or when a file is missing or fetched twice
 *   node tests/weight.mjs list       also prints every file of a first start
 */
import { build } from 'vite';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const LIMIT = { first: 5, sent: 20, unpacked: 30 }; // million bytes
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const wait = (t) => new Promise((r) => setTimeout(r, t)), mb = (n) => (n / 1e6).toFixed(2) + ' MB';
const dir = mkdtempSync(join(tmpdir(), 'weight-')), out = join(dir, 'site'), files = {};
let bad = 0, proc, server;
const check = (ok, what) => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', what); };
const within = (kind, n, what) => check(n <= LIMIT[kind] * 1e6, what);
const biggest = (list) => list.sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, s]) => `${n} ${mb(s)}`).join(', ');

try {
  await build({ logLevel: 'error', build: { outDir: out, emptyOutDir: true } });
  for (const e of readdirSync(out, { recursive: true, withFileTypes: true })) if (e.isFile()) {
    const path = join(e.parentPath, e.name), body = readFileSync(path), zip = !/\.(webp|woff2)$/.test(e.name);
    files['/' + relative(out, path).replaceAll('\\', '/')] = { body: zip ? gzipSync(body, { level: 6 }) : body, zip, raw: body.length, type: TYPE[extname(e.name)] || 'application/octet-stream' };
  }
  const all = Object.entries(files), sum = (f) => all.reduce((n, [, q]) => n + f(q), 0), raw = sum((q) => q.raw), sent = sum((q) => q.body.length);
  within('unpacked', raw, `the whole game is ${mb(raw)} unpacked, in ${all.length} files (at most ${LIMIT.unpacked}). Biggest: ${biggest(all.map(([n, q]) => [n, q.raw]))}`);
  within('sent', sent, `the whole game is ${mb(sent)} to send (at most ${LIMIT.sent}). Biggest: ${biggest(all.map(([n, q]) => [n, q.body.length]))}`);

  const exe = [process.env.BROWSER_EXE, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));
  if (!exe) { console.log('SKIPPED: the first start, for there is no Edge or Chrome here (set BROWSER_EXE)'); bad ||= 2; throw null; }
  const asked = [], missing = [];
  server = http.createServer((q, s) => {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html';
    const f = files[p];
    if (!f) { missing.push(p); s.statusCode = 404; return s.end(); }
    asked.push([p, f.body.length]);
    s.writeHead(200, { 'content-type': f.type, 'cache-control': 'max-age=600', ...(f.zip && { 'content-encoding': 'gzip' }) }); s.end(f.body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(dir, 'browser')}`, '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
  let port; for (let i = 0; i < 100 && !port; i++) { await wait(200); try { port = readFileSync(join(dir, 'browser', 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { /* not up yet */ } }
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'), ws = new WebSocket(page.webSocketDebuggerUrl), open = new Map();
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  ws.onmessage = (e) => { const m = JSON.parse(e.data); open.get(m.id)?.(m.result); open.delete(m.id); };
  let id = 0; const send = (method, params = {}) => new Promise((r) => { open.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const until = async (code) => { for (let i = 0; i < 180; i++) { if ((await send('Runtime.evaluate', { expression: code, returnByValue: true })).result?.value) return true; await wait(500); } return false; };
  await send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true }); // a phone also fetches the steering wheel
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` });
  const asks = await until(`!!document.querySelector('#curtain.up') && !!document.querySelector('[data-do="lesson"]')`);
  if (asks) await send('Runtime.evaluate', { expression: `document.querySelector('[data-do="lesson"]').click()` });
  check(asks && await until(`!document.getElementById('hud').hidden`), 'somebody new gets to the lesson');
  await wait(2500); // for the last few pictures
  const first = asked.reduce((n, [, s]) => n + s, 0), twice = asked.map(([p]) => p).filter((p, i, a) => a.indexOf(p) !== i);
  if (process.argv[2] === 'list') for (const [p, s] of [...asked].sort((a, b) => b[1] - a[1])) console.log(String(s).padStart(9), p);
  within('first', first, `a first start fetches ${mb(first)}, in ${asked.length} files (at most ${LIMIT.first}). Biggest: ${biggest([...asked])}`);
  check(!twice.length, `nothing is fetched twice ${twice}`);
  check(!missing.length, `nothing is missing ${missing}`);
  await Promise.race([send('Browser.close'), wait(2000)]);
} catch (e) { if (e) { console.error(e); bad = 1; } }
proc?.kill(); server?.close(); await wait(500);
try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch { /* the browser still holds it: the system clears it away */ }
process.exit(bad === 2 ? 2 : bad ? 1 : 0);
