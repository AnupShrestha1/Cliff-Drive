// A tap on a button must count while another finger holds GO, and must never count twice. node tests/fingers.mjs
const on = {};
globalThis.addEventListener = (n, f) => (on[n] ||= []).push(f);
globalThis.document = { addEventListener() {}, querySelectorAll: () => [] };
const { bluntFingers } = await import('../src/touch.js');
bluntFingers();

const button = (press) => { const b = { clicks: 0, isConnected: true, click() { b.clicks++; }, contains: (o) => o === b, closest: (s) => (s.includes('button') ? b : press && s.includes('#touch') ? b : null) }; return b; };
const down = new Map();
let now = 0;
const fire = (n, id, el, x) => {
  const t = { identifier: id, target: el, clientX: x, clientY: 0 }, e = { changedTouches: [t], touches: [...down.values()], timeStamp: now, cancelable: true, stopped: false, preventDefault() { e.stopped = true; } };
  for (const f of on[n] || []) f(e);
  return e;
};
const press = (id, el, x = 0) => { now += 1000; const t = { identifier: id, target: el, clientX: x, clientY: 0 }; down.set(id, t); fire('touchstart', id, el, x); };
const lift = (id, x) => { now += 1000; const t = down.get(id); down.delete(id); return fire('touchend', id, t.target, x ?? t.clientX); };

let bad = 0;
const check = (name, ok) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', name); };
const go = button(true);
{ const b = button(); press(1, b); const e = lift(1); check('a tap on its own is left to the browser', b.clicks === 0 && !e.stopped); }
{ const b = button(); press(0, go); press(1, b); const e = lift(1); check('a tap counts while GO is held', b.clicks === 1 && e.stopped); lift(0); check('letting go of GO clicks nothing', b.clicks === 1 && go.clicks === 0); }
{ const b = button(); press(0, go); press(1, b); lift(0); const e = lift(1); check('and when GO is let go first', b.clicks === 1 && e.stopped); }
{ const b = button(); press(1, b); press(0, go); const e = lift(1); check('and when GO is pressed during the tap', b.clicks === 1 && e.stopped); lift(0); }
{ const b = button(); press(0, go); press(1, b); const e = lift(1, 60); check('a drag off the button is not a tap', b.clicks === 0 && e.stopped); lift(0); }
{ const b = button(); press(1, b); const e = lift(1); check('afterwards a lone tap is the browser\'s again', b.clicks === 0 && !e.stopped); }
console.log(bad ? `FAIL fingers: ${bad}` : 'PASS fingers');
process.exit(bad ? 1 : 0);
