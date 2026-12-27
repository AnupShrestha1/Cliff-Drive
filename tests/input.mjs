// What the keys and the gamepad mean, without a browser. node tests/input.mjs ; exits 1 if something is wrong
const on = {}; let pads = [];
globalThis.addEventListener = (n, f) => (on[n] = f);
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });
const { Input } = await import('../src/input.js');
const input = new Input(); let taps = [], bad = 0;
input.onTap = (t) => taps.push(t);
const key = (code, more = {}) => { let stopped = false; taps = []; on.keydown({ code, preventDefault: () => (stopped = true), ...more }); return { taps, stopped }; };
const check = (what, ok) => { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) bad = 1; };

let r = key('KeyR'); check('R calls the crane', r.taps.join() === 'rescue' && r.stopped);
for (const m of ['ctrlKey', 'metaKey', 'altKey']) { r = key('KeyR', { [m]: true }); check(`${m} + R is left to the browser`, !r.taps.length && !r.stopped); }
key('KeyS', { ctrlKey: true }); check('Ctrl + S does not brake', input.read().brake === 0);
r = key('Enter'); check('Enter says yes', r.taps.join() === 'yes');
r = key('Space'); check('Space says yes', r.taps.includes('yes'));
r = key('ArrowLeft'); check('an arrow also moves about in a menu', r.taps.includes('nav-left'));
on.blur(); check('losing the window lets go of everything', input.read().steer === 0);

const pad = { connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0 })) }; pads = [pad];
const press = (i) => { pad.buttons[i].value = 1; taps = []; input.read(); input.read(); pad.buttons[i].value = 0; const t = taps; input.read(); return t; };
check('pad A says yes, once', press(0).join() === 'yes');
check('pad B goes back', press(1).includes('back'));
check('pad Start pauses', press(9).join() === 'pause');
check('pad cross moves about in a menu', press(14).includes('nav-left') && press(12).includes('nav-up'));
taps = []; pad.axes[0] = 1; input.read(); input.read(); check('the stick moves once a push', taps.join() === 'nav-right');
taps = []; pad.axes[0] = 0; check('the right stick asks for manual gears', press(11).join() === 'gears');
pad.buttons[5].value = 1; check('pad shoulder tips the bed', input.read().tip === 1); pad.buttons[5].value = 0;
input.paddles = true; check('and changes gear when the gears are manual', press(5).join() === 'gear-up' && press(4).join() === 'gear-down');
pad.buttons[5].value = 1; check('without tipping the bed', input.read().tip === 0); pad.buttons[5].value = 0;
check('U, K and J', key('KeyU').taps.join() + key('KeyK').taps.join() + key('KeyJ').taps.join() === 'gearsgear-upgear-down');
process.exit(bad);
