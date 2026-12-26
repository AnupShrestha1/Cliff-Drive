import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import RAPIER from '@dimforge/rapier3d-compat';
import { loadAssets } from './view/assets.js';
import { Stage } from './view/stage.js';
import { LevelView } from './view/levelview.js';
import { PAINTS } from './view/truckview.js';
import { VIEWS } from './view/cameras.js';
import { Sim, DT } from './sim/world.js';
import { LEVELS } from './levels.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';
import { Platform } from './platform.js';
import { save, store, payout, rupees, UPGRADES } from './save.js';

const canvas = document.getElementById('view');
const input = new Input(), audio = new Audio(), ui = new UI(input, act);
const IDLE = { throttle: 0, brake: 0, steer: 0, hand: true, tip: 0, horn: false };
let stage, view, sim, mode = 'boot', index = 0, pick = 0, last = 0, acc = 0, slow = 1, idleT = 0;
let run = null; // this trip: { falls, time, from, stones, damage }
let busy = false, fellT = 0, still = 0;

const frames = (n) => new Promise((r) => { const f = () => (n-- > 0 ? (document.hidden ? setTimeout(f, 16) : requestAnimationFrame(f)) : r()); f(); });

async function boot() {
  const portal = Platform.init();
  Platform.onPause = () => audio.hold(true);
  Platform.onResume = () => audio.hold(false);
  stage = new Stage(canvas);
  await Promise.all([portal, RAPIER.init(), loadAssets((f) => ui.loading(0.1 + f * 0.8)), document.fonts.load('700 40px "Baloo 2"', 'खA'), document.fonts.load('800 40px "Baloo 2"', 'खA'), document.fonts.load('700 40px "Barlow Condensed"')]);
  ui.loading(0.95);
  audio.sound = save.sound; audio.music = save.music;
  index = pick = Math.min(save.open - 1, LEVELS.length - 1);
  await frames(2);
  buildRoad(index);
  document.body.classList.remove('booting');
  Platform.ready();
  requestAnimationFrame(loop);
  if (save.trips === 0) begin(); else goHome();
  await ui.curtain(false);
}

/** A new road, or the same road again from its start. */
function buildRoad(i) {
  const level = LEVELS[i], same = view && view.sim.level === level;
  const old = sim;
  sim = new Sim(RAPIER, { level, upgrades: save.up, track: same ? view.sim.track : undefined });
  if (same) view.attach(sim, { paint: save.paint, sides: save.up.sides });
  else { if (view) view.dispose(); view = new LevelView(stage, sim, { paint: save.paint, sides: save.up.sides }); }
  if (old) old.dispose();
  index = i;
  acc = 0; slow = 1;
}

async function travel(i, then) {
  if (busy) return;
  busy = true;
  Platform.play(false);
  const l = LEVELS[i];
  await ui.curtain(true, `${l.hi} · ${l.name}`, l.tip);
  ui.clear(); ui.showHud(false);
  await Platform.advert();
  await frames(2);
  buildRoad(i);
  then();
  view.update(1, 0.016);
  stage.render();
  await frames(2);
  busy = false;
  ui.curtain(false);
}

function begin() {
  mode = 'drive';
  run = { falls: 0, time: 0, from: 4, stones: sim.total, damage: 0 };
  view.rig.show = null;
  view.rig.view = VIEWS.includes(save.view) ? save.view : 'chase';
  view.rig.cut();
  ui.clear();
  ui.showHud(true, sim);
  input.clear();
  idleT = 0;
  Platform.play(true);
}

function goHome() {
  mode = 'home';
  Platform.play(false);
  ui.showHud(false); ui.hint(null);
  view.rig.show = { angle: 0.6, far: 11.5, high: 2, shift: -2.3, low: 1.2, lowTall: 0.2 };
  view.rig.cut();
  ui.home(pick);
}

/** Back to the last milestone with whatever was still in the bed when it was passed. */
async function retry() {
  if (busy) return;
  busy = true;
  mode = 'wait';
  await ui.curtain(true, LEVELS[index].hi + ' · ' + LEVELS[index].name, ['Slow in, slower out.', 'Watch the mirror. The outer wheels tell you everything.', LEVELS[index].tip][run.falls % 3]);
  ui.clear();
  await frames(2);
  const old = sim;
  sim = new Sim(RAPIER, { level: LEVELS[index], upgrades: save.up, startZ: run.from, stones: run.stones, track: old.track });
  view.attach(sim, { paint: save.paint, sides: save.up.sides });
  old.dispose();
  acc = 0; slow = 1;
  mode = 'drive';
  view.rig.cut();
  ui.showHud(true, sim);
  input.clear();
  Platform.play(true);
  await frames(2);
  busy = false;
  ui.curtain(false);
}

function finish(e) {
  mode = 'done';
  Platform.play(false);
  const level = LEVELS[index], time = run.time + e.time;
  const r = payout(level, { delivered: e.delivered, total: e.total, damage: run.damage + e.damage, time, falls: run.falls });
  const opened = r.stars > 0 && index + 1 >= save.open && index + 1 < LEVELS.length;
  if (opened) save.open = index + 2;
  save.money += r.sum; save.trips++;
  save.stars[level.id] = Math.max(save.stars[level.id] || 0, r.stars);
  save.best[level.id] = Math.min(save.best[level.id] || 1e9, Math.round(time));
  store();
  if (r.stars === 3) Platform.happy();
  ui.hint(null);
  setTimeout(() => {
    if (mode !== 'done') return;
    ui.showHud(false);
    view.rig.show = { angle: 0.95, far: 13, high: 3.4, shift: 3.2, low: 1.6, lowTall: -1.4 };
    ui.slip(level, r, { ...e, falls: run.falls }, index + 1 < LEVELS.length && index + 1 < save.open);
    let shown = 0, k = 0;
    const count = setInterval(() => { shown = Math.min(r.sum, shown + Math.max(10, r.sum / 22)); ui.tally(shown); audio.coin(k++); if (shown >= r.sum) clearInterval(count); }, 55);
  }, 900);
}

function act(what, arg) {
  audio.wake();
  if (busy) return;
  if (!['yes', 'retry', 'rescue'].includes(what) || ui.name) audio.knock();
  if (what === 'pick') { pick = +arg; ui.home(pick); }
  else if (what === 'drive') { if (pick < save.open) travel(pick, begin); }
  else if (what === 'next') { pick = index + 1; travel(pick, begin); }
  else if (what === 'again') travel(index, begin);
  else if (what === 'home') { if (mode === 'home' || mode === 'shop') { mode = 'home'; view.rig.show.angle = 0.6; goHome(); } else { pick = index; travel(index, goHome); } }
  else if (what === 'shop') { const open = () => { mode = 'shop'; view.rig.show = { angle: 0.86, far: 11, high: 2.6, shift: 1.4, low: 0.7, lowTall: -0.6 }; ui.shop(); }; if (mode === 'home') open(); else travel(index, open); }
  else if (what === 'buy') {
    const u = UPGRADES.find((q) => q.id === arg), n = save.up[arg];
    if (n < 3 && save.money >= u.cost[n]) { save.money -= u.cost[n]; save.up[arg]++; store(); audio.coin(3); refit(); ui.shop(); } else if (n < 3) ui.toast('Not yet', `${rupees(u.cost[n] - save.money)} short. One more trip.`);
  } else if (what === 'paint') {
    const i = +arg;
    if (!save.paints.includes(i)) { if (save.money < PAINTS[i].cost) return ui.toast('Not yet', `${rupees(PAINTS[i].cost - save.money)} short. One more trip.`); save.money -= PAINTS[i].cost; save.paints.push(i); audio.coin(3); }
    save.paint = i; store(); view.truck.setPaint(i); ui.shop();
  } else if (what === 'pause') { if (mode === 'drive') { mode = 'pause'; Platform.play(false); audio.setHorn(false); ui.showHud(false); ui.pause(); } else if (mode === 'pause') act('resume'); }
  else if (what === 'resume') { mode = 'drive'; ui.clear(); ui.showHud(true, sim); input.clear(); Platform.play(true); }
  else if (what === 'rescue') { if (mode === 'drive' || mode === 'pause') { run.time += sim.time; run.damage += sim.truck.damage; retry(); } }
  else if (what === 'retry') { if (mode === 'fallen') retry(); }
  else if (what === 'yes') { if (mode === 'fallen' && ui.name !== 'gone') { if (fellT > 0.8) ui.gone(sim, run.from); return; } const b = ui.screen.querySelector('[data-first]'); if (b && !ui.screen.contains(document.activeElement)) act(b.dataset.do, b.dataset.arg); }
  else if (what === 'view') { if (mode === 'drive') { save.view = view.rig.next(); store(); } }
  else if (what === 'lights') view.lights = !view.lights;
  else if (what === 'sound' || what === 'music' || what === 'mirror') {
    save[what] = !save[what]; store(); audio.set(save.sound, save.music);
    if (mode === 'pause') ui.pause(); else if (mode === 'home') ui.home(pick);
  }
}
input.onTap = act;

/** Fit new parts straight away so the truck on show has them. */
function refit() { const old = sim; sim = new Sim(RAPIER, { level: LEVELS[index], upgrades: save.up, track: old.track }); view.attach(sim, { paint: save.paint, sides: save.up.sides }); old.dispose(); view.rig.fresh = true; }

const NAMES = { bus: 'Bus', tipper: 'Truck', tanker: 'Tanker', jeep: 'Jeep', auto: 'Auto' };
function events() {
  for (const e of sim.events) {
    view.handle(e);
    if (e.type === 'hit') audio.hit(e.dv);
    else if (e.type === 'crack') { if (e.s.kind === 'slab') audio.crack(); else audio.snapPlank(); }
    else if (e.type === 'break') { if (e.s.kind === 'slab') audio.crumble(); else audio.snapPlank(); }
    else if (e.type === 'rockfall') { audio.rumble(); if (mode === 'drive') ui.toast('पत्थर!', 'Rocks coming down ahead'); }
    else if (e.type === 'boulder') audio.stone(1);
    else if (e.type === 'crumble') audio.crumble();
    else if (e.type === 'chute') audio.stone(0.8);
    else if (e.type === 'bleat') audio.bleat();
    else if (e.type === 'honk' || e.type === 'oncoming') { audio.otherHorn(e.v.model !== 'jeep' && e.v.model !== 'auto'); if (e.type === 'oncoming' && mode === 'drive') ui.toast(NAMES[e.v.model] + ' coming!', 'It will pull into the wide bit by the rock. You take the edge.'); }
    if (mode !== 'drive') continue;
    if (e.type === 'spill') { ui.lose(); audio.stone(1); }
    else if (e.type === 'milestone') {
      if (e.stones > 0) { run.from = e.z; run.stones = e.stones; } // no use coming back here with an empty truck
      audio.bell();
      ui.toast(`${Math.round((sim.track.yard0 - e.z) / 10) * 10} m to go`, e.stones === sim.total ? 'Every boulder still on board' : !e.stones ? 'With nothing in the bed' : `${e.stones} of ${sim.total} boulders on board`);
    } else if (e.type === 'yard') { audio.bell(); ui.toast('पहुँच गए!', 'You made it. Now tip the load over the edge.'); }
    else if (e.type === 'fallen') {
      mode = 'fallen'; run.falls++; save.falls++; store();
      run.time += sim.time; run.damage += 6; slow = 0.32;
      Platform.play(false); audio.setHorn(false); ui.hint(null); ui.showHud(false);
      fellT = still = 0;
    } else if (e.type === 'done') { audio.bell(); finish(e); }
  }
  sim.events.length = 0;
}

/** What to say at the bottom of the screen, if anything. Lessons come once, at the moment they are useful. */
function coach(inp, dt) {
  const t = sim.truck, z = t.pos.z, seen = save.seen, k = (s) => `<kbd>${s}</kbd>`;
  if (sim.atYard) {
    if (sim.load.inBed + sim.load.chute + sim.load.yard === 0) return ui.hint('Nothing to tip. The clerk is not impressed.');
    if (t.tilt > 0.1) return ui.hint(sim.load.inBed > 1 ? `Hold ${k('E')} until the bed is empty` : 'Done. Paper is being stamped.', sim.load.inBed > 1 ? 'Hold TIP UP until the bed is empty' : 'Done. Paper is being stamped.');
    if (sim.atLog) return ui.hint(`Wheels on the log. Hold ${k('E')} to raise the bed`, 'Wheels on the log. Hold TIP UP');
    return ui.hint(`Swing towards the rock, then reverse with ${k('S')} until the back wheels touch the log`, 'Swing towards the rock, then hold BRAKE to reverse until the back wheels touch the log');
  }
  if (sim.load.inBed === 0) return ui.hint(`The bed is empty. ${k('R')} goes back to when it was not`, 'The bed is empty. Pause, then "Back to last milestone"');
  if (!seen.go) { if (z > run.from + 9) { seen.go = 1; store(); } return ui.hint(`${k('W')} or ${k('↑')} to drive, ${k('A')} ${k('D')} to steer. No rush.`, 'Hold GO to drive. Turn the wheel to steer.'); }
  const goat = sim.goats.find((g) => g.state === 'graze' && g.z - z > 0 && g.z - z < 34);
  if (goat) return ui.hint(`Goats. Lean on the horn: ${k('H')}`, 'Goats. Lean on the horn.');
  if (!seen.stop && z > 30) { if (inp.brake) { seen.stop = 1; store(); } else if (Math.abs(t.speed) > 5) return ui.hint(`${k('S')} to brake. Hold it to reverse.`, 'BRAKE slows you down. Hold it to reverse.'); }
  const parked = sim.vehicles.find((v) => v.parked && v.trigger === undefined && v.ground.z - z > 0 && v.ground.z - z < 30);
  if (parked && !seen.mirror && save.mirror) { if (parked.ground.z - z < 3) { seen.mirror = 1; store(); } return ui.hint('Squeeze past on the edge side. The mirror shows your outer wheels.'); }
  if (!seen.view && z > 60 && !parked) { seen.viewT = (seen.viewT || 0) + dt; if (seen.viewT > 5) { seen.view = 1; store(); } return ui.hint(`${k('C')} changes the camera. Try the cabin.`, 'The camera button changes the view. Try the cabin.'); }
  idleT = (inp.throttle > 0.5 || inp.brake > 0.5) && Math.abs(t.speed) < 0.15 ? idleT + dt : 0;
  if (idleT > 6) return ui.hint(`Stuck? ${k('R')} calls the crane back to the last milestone`, 'Stuck? Pause, then "Back to last milestone"');
  ui.hint(null);
}

function loop(now) {
  requestAnimationFrame(loop);
  const ms = now - last, dt = Math.min(0.05, Math.max(0, ms / 1000));
  last = now;
  if (busy || !sim) return;
  step(dt);
  if (stage.watch(ms)) view.low = stage.quality === 0;
}

function step(dt) {
  const inp = mode === 'drive' || mode === 'done' || mode === 'fallen' ? input.read() : { ...IDLE };
  if (mode === 'done') Object.assign(inp, { throttle: 0, brake: 1, steer: 0, horn: false, tip: sim.truck.tilt > 0 ? 1 : 0 });
  if (mode !== 'pause') {
    if (mode === 'fallen') { // let the tumble play out before asking anything
      slow += (1 - slow) * Math.min(1, dt * 0.55);
      fellT += dt;
      still = sim.truck.vel.length() < 1.2 ? still + dt : 0;
      if (ui.name !== 'gone' && (fellT > 7 || (still > 0.7 && fellT > 2.4))) ui.gone(sim, run.from);
    }
    acc = Math.min(acc + dt * slow, DT * 4);
    while (acc >= DT) { acc -= DT; sim.step(inp); view.snap(); if (sim.events.length) events(); if (busy) return; }
  }
  const live = mode === 'drive', cabin = view.rig.view === 'cabin' && !view.rig.show, s = view.rig.view;
  const box = ui.mirrorBox(live && save.mirror && (s === 'chase' || s === 'cabin') && !sim.atYard, sim.track.side);
  view.update(acc / DT, mode === 'pause' ? 0 : dt * slow, { braking: inp.brake > 0.05 && sim.truck.gear > 0, mirror: !!box });
  audio.setHorn(live && inp.horn);
  audio.update(dt, mode === 'pause' ? null : sim, { theme: view.theme, inp, cabin, active: live || mode === 'fallen' });
  if (live) { ui.frame(sim); coach(inp, dt); }
  stage.render(box);
}

// ---- looking around with the mouse or a finger
let grab = null;
canvas.addEventListener('pointerdown', (e) => { audio.wake(); if (mode === 'fallen') act('yes'); grab = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (!grab || grab.id !== e.pointerId || !view) return; view.rig.drag(e.clientX - grab.x, e.clientY - grab.y); grab.x = e.clientX; grab.y = e.clientY; });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => (grab = null));
addEventListener('pointerdown', () => audio.wake(), true);
addEventListener('keydown', () => audio.wake(), true);
addEventListener('resize', () => stage?.resize());
addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => { audio.hold(document.hidden); if (document.hidden && mode === 'drive' && !window.__test) act('pause'); });

// handles for the automatic play-test
if (import.meta.env.DEV) window.__game = { get sim() { return sim; }, get view() { return view; }, get mode() { return mode; }, get stage() { return stage; }, get busy() { return busy; }, act, step, save, input, ui, audio, store };

boot().catch((e) => { console.error(e); document.getElementById('curtain-tip').textContent = 'This browser could not start the game. It needs WebGL 2.'; });
