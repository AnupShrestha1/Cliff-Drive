// only the alphabets the game writes in: a browser fetches every part of a font that holds a space, needed or not
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/devanagari-700.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import RAPIER from '@dimforge/rapier3d-compat';
import { loadAssets, loadCargo, loadTruck } from './view/assets.js';
import { Stage } from './view/stage.js';
import { PHONE, fill, filled, fillOnce } from './device.js';
import { PICTURES, SHOW } from './view/quality.js';
import { Readout } from './view/readout.js';
import { LevelView } from './view/levelview.js';
import { PAINTS } from './view/truckview.js';
import { VIEWS } from './view/cameras.js';
import { Sim, DT } from './sim/world.js';
import { LEVELS, ENDLESS, LESSON, jobOn } from './levels.js';
import { Lesson, KNOWS, PRIZE } from './lesson.js';
import { School } from './school.js';
import { endlessLevel, LEG } from './sim/endless.js';
import { TRUCKS, truckById } from './sim/trucks.js';
import { Input } from './input.js';
import { bluntFingers } from './touch.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';
import { SWITCHES, freshSwitches, wire } from './switches.js';
import { Platform } from './platform.js';
import { DEV, isNew, save, store, unlock, payout, worth, due, cash, coatOf, UPGRADES } from './save.js';

if (DEV) unlock({ roads: LEVELS.length, trucks: TRUCKS, paints: PAINTS });

const canvas = document.getElementById('view');
const input = new Input(), audio = new Audio(), ui = new UI(input, act), school = new School(ui);
const IDLE = { throttle: 0, brake: 0, steer: 0, hand: true, tip: 0, horn: false };
let readout, stage, view, sim, mode = 'boot', index = 0, pick = 0, last = 0, acc = 0, slow = 1, idleT = 0;
let sw = freshSwitches(); // what is switched on in the cab
let nag = 0;
let spree = []; // when the last few boulders fell off
let run = null; // this trip: { falls, time, from, stones, damage }
let busy = false, fellT = 0, still = 0;
let craneAt = -1e9; // when R was first pressed: it takes two
const LAST = LEVELS.length; // where the road without an end stands in the list
let shown, towing, hauling; // the truck on screen, whether it has a trailer on, and its load
const SCHOOL = LAST + 1; // and the driving lesson, which is not in it at all
const roadAt = (i) => (i === SCHOOL ? LESSON : i === LAST ? ENDLESS : LEVELS[i]);
let lesson = null, views = 0; // the lesson being given, and how often the camera was changed
const jobAt = (i) => (i === SCHOOL ? plain('tipper') : jobOn(roadAt(i), save.truck)); // every road comes with its own load, and some with a trailer
const plain = (id = save.truck) => ({ truck: truckById(id).id, tow: false, cargo: 'stones' }); // how a truck stands in the workshop
const wear = (j) => { shown = j.truck; towing = j.tow; hauling = j.cargo; };
const worn = (j) => shown === j.truck && towing === j.tow && hauling === j.cargo;
const fetchRig = ({ truck, tow, cargo }) => { const t = truckById(truck); return Promise.all([loadTruck(t.model), tow && loadTruck(t.trailer.model), loadCargo(cargo)]); };
const lost = () => ui.toast('No connection', 'The truck could not be fetched. Try again.');
const newest = () => Math.min(save.open, LAST) - 1; // the furthest of the ten roads that is open
const look = () => ({ truck: shown, paint: coatOf(shown), sides: save.up.sides });

const frames = (n) => new Promise((r) => { const f = () => (n-- > 0 ? (document.hidden ? setTimeout(f, 16) : requestAnimationFrame(f)) : r()); f(); });

async function boot() {
  const portal = Platform.init();
  Platform.onPause = () => audio.hold(true);
  Platform.onResume = () => audio.hold(false);
  stage = new Stage(canvas);
  if (SHOW) readout = new Readout(stage, () => { stage.pace = null; stage.setQuality((stage.quality + 1) % PICTURES.length); if (view) view.low = stage.quality === 0; });
  pick = newest(); index = isNew() ? SCHOOL : pick;
  wear(jobAt(index));
  let first; // the first road is worked out while the models are still on their way: that is seconds on a phone
  const engine = RAPIER.init().then(() => { first = new Sim(RAPIER, { level: roadAt(index), cargo: hauling, truck: shown, trailer: towing, upgrades: save.up }); });
  await Promise.all([portal, engine, loadAssets((f) => ui.loading(0.1 + f * 0.8), truckById(shown).model, towing && truckById(shown).trailer.model, hauling), document.fonts.load('700 40px "Baloo 2"', 'खA'), document.fonts.load('700 40px "Barlow Condensed"'), document.fonts.load('800 40px "Barlow Condensed"')]);
  ui.loading(0.95);
  audio.sound = save.sound; audio.music = save.music;
  await frames(2);
  buildRoad(index, first);
  document.body.classList.remove('booting');
  Platform.ready();
  requestAnimationFrame(loop);
  if (index === SCHOOL) welcome(); else if (save.trips === 0) begin(); else goHome();
  await ui.curtain(false);
}

/** A new road, or the same road again from its start. The endless one is never the same twice. */
function buildRoad(i, made) {
  const level = i === LAST ? endlessLevel(Math.ceil(Math.random() * 1e5)) : roadAt(i), same = view && view.sim.level === level;
  const old = sim;
  sim = made || new Sim(RAPIER, { level, cargo: hauling, truck: shown, trailer: towing, upgrades: save.up, track: same ? view.sim.track : undefined });
  if (same) view.attach(sim, look());
  else { if (view) view.dispose(); view = new LevelView(stage, sim, look()); }
  if (old) old.dispose();
  index = i;
  acc = 0; slow = 1;
  stage.warm();
}

async function travel(i, then, job = jobAt(i)) {
  if (busy) return;
  busy = true;
  Platform.play(false);
  const l = roadAt(i), calm = i === SCHOOL || index === SCHOOL; // no advertisements around the lesson
  await ui.curtain(true, l.name, l.tip);
  try { await fetchRig(job); } catch { busy = false; ui.curtain(false); return lost(); }
  wear(job);
  ui.clear(); ui.showHud(false); school.open(false); lesson = null;
  if (!calm) await Platform.advert();
  await frames(2);
  stage.rise();
  if (view) view.low = stage.quality === 0; // the same road may be driven again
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
  run = { falls: 0, time: 0, from: 4, stones: sim.total, total: sim.total, damage: 0, earned: 0, best: save.far };
  spree = [];
  sw = freshSwitches(view.theme.night);
  view.rig.show = null;
  view.rig.view = VIEWS.includes(save.view) ? save.view : 'chase';
  view.rig.cut();
  ui.clear();
  if (index === SCHOOL) { lesson = new Lesson(sim); school.open(true); if (save.school !== 'done') { save.school = 'on'; store(); } }
  ui.showHud(true, sim, run);
  input.clear();
  idleT = 0;
  Platform.play(true);
}

/** A driver who has never been here: the truck on the lesson road, and one question. */
function welcome() {
  mode = 'welcome';
  view.rig.show = { angle: 0.6, far: 11.5, high: 2, shift: -2.3, low: 1.2, lowTall: 0.2 };
  view.rig.cut();
  school.welcome();
}
/** No harm done: back to where this step of the lesson began, with a full bed. */
async function setBack(why) {
  if (busy) return;
  busy = true; mode = 'wait';
  audio.setHorn(false); school.hide();
  if (why) ui.toast('Have another go', why);
  await school.blink(true);
  ui.clear();
  const old = sim, startZ = lesson.back();
  sim = new Sim(RAPIER, { level: LESSON, cargo: hauling, truck: shown, trailer: false, upgrades: save.up, startZ, track: old.track });
  view.attach(sim, look());
  old.dispose();
  lesson.begin(sim);
  acc = 0; slow = 1; idleT = 0;
  sw = freshSwitches();
  mode = 'drive';
  view.rig.cut();
  ui.showHud(true, sim, run);
  input.clear();
  Platform.play(true);
  await frames(2);
  busy = false;
  school.blink(false);
}
/** Through! The first time there is something in it. */
function graduate() {
  mode = 'done';
  Platform.play(false); Platform.happy();
  const first = save.school !== 'done';
  if (first) save.money += PRIZE;
  save.school = 'done';
  store();
  ui.hint(null); school.hide();
  setTimeout(() => {
    if (mode !== 'done' || index !== SCHOOL) return;
    ui.showHud(false); school.open(false);
    view.rig.show = { angle: 0.95, far: 13, high: 3.4, shift: 3.2, low: 1.6, lowTall: -1.4 };
    school.passed(LEVELS[newest()].name, first);
    if (first) countUp(PRIZE);
  }, 900);
}
/** Out of the lesson: a new driver goes straight to the first road, the others back to the menu. */
function leave() {
  if (save.school !== 'done') save.school = 'skipped';
  store();
  pick = newest();
  travel(pick, save.trips ? goHome : begin);
}

function goHome() {
  mode = 'home';
  Platform.play(false);
  ui.showHud(false); ui.hint(null);
  view.rig.show = { angle: 0.6, far: 11.5, high: 2, shift: -2.3, low: 1.2, lowTall: 0.2 };
  view.rig.cut();
  ui.home(pick);
  stand(pick);
}
/** On the home screen the truck stands ready for the road you are looking at, load and all. */
async function stand(i) {
  const job = jobAt(i);
  try { await fetchRig(job); } catch { return; } // it is asked for again before the drive
  if (mode !== 'home' || pick !== i || busy || worn(job)) return;
  wear(job); refit();
}
/** Into the workshop with your own truck, whatever the last road lent you. */
async function workshop() {
  const job = plain(), open = () => { mode = 'shop'; view.rig.show = { angle: 0.86, far: 13.5, high: 2.7, shift: -0.9, low: 0.6, lowTall: 2 }; ui.shop(shown); };
  if (mode !== 'home') return travel(index >= LAST ? newest() : index, open, job);
  busy = true;
  try { await fetchRig(job); } catch { return lost(); } finally { busy = false; }
  if (!worn(job)) { wear(job); refit(); }
  open();
}

/** Back to the last milestone with whatever was still in the bed when it was passed. */
async function retry() {
  if (busy) return;
  busy = true;
  mode = 'wait';
  await ui.curtain(true, LEVELS[index].name, ['Slow in, slower out.', 'Watch the mirrors. The outer wheels tell you everything.', LEVELS[index].tip][run.falls % 3]);
  ui.clear();
  await frames(2);
  const old = sim;
  sim = new Sim(RAPIER, { level: LEVELS[index], cargo: old.cargo.id, truck: shown, trailer: towing, upgrades: save.up, startZ: run.from, stones: run.stones, total: run.total, track: old.track });
  view.attach(sim, look());
  old.dispose();
  acc = 0; slow = 1;
  sw = { ...sw, engine: true, park: false };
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
  if (lesson) return graduate();
  mode = 'done';
  Platform.play(false);
  const level = LEVELS[index], time = run.time + e.time;
  const r = payout(level, { delivered: e.delivered, total: e.total, damage: run.damage + e.damage, time, falls: run.falls, cargo: sim.cargo.id });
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
    ui.slip(level, r, { ...e, falls: run.falls, cargo: sim.cargo }, index + 1 < LEVELS.length && index + 1 < save.open);
    countUp(r.sum);
  }, 900);
}
/** Lets the money run up on whatever screen is showing it. */
function countUp(sum) {
  const { name } = ui;
  let shown = 0, k = 0;
  const count = setInterval(() => { if (ui.name !== name) return clearInterval(count); shown = Math.min(sum, shown + Math.max(10, sum / 22)); ui.tally(shown); audio.coin(k++); if (shown >= sum) clearInterval(count); }, 55);
}

/** An endless run is over. The money was paid along the way, so there is nothing left to do but look at it. */
function endRun(why) {
  const far = sim.distance;
  save.far = Math.max(save.far, far); store();
  ui.hint(null); ui.showHud(false);
  if (mode === 'done') view.rig.show = { angle: 0.95, far: 13, high: 3.4, shift: 3.2, low: 1.6, lowTall: -1.4 };
  if (run.best && far > run.best) Platform.happy();
  ui.ended(why, { far, best: run.best, earned: run.earned });
  if (run.earned) countUp(run.earned);
}
/** What to ask once the truck lies still at the bottom. */
const over = () => (lesson ? setBack('Stay on the road this time') : sim.level.endless ? endRun('Over the edge!') : ui.gone(sim, run.from));
const asked = () => ui.name === 'gone' || ui.name === 'ended';

function act(what, arg) {
  audio.wake();
  if (busy) return;
  if (what.startsWith('nav-')) return ui.move(what.slice(4));
  if (what === 'back') { if (mode === 'pause' || mode === 'shop') act('pause'); return; }
  if (what !== 'yes' && !what.startsWith('gear-') && (!['retry', 'rescue'].includes(what) || ui.name)) audio.knock();
  if (what === 'pick') { pick = +arg; ui.home(pick); stand(pick); }
  else if (what === 'drive') { if (pick === LAST ? save.open > 1 : pick < save.open) { fillOnce(); travel(pick, begin); } }
  else if (what === 'undev') { const u = new URL(location.href); u.searchParams.delete('dev'); location.replace(u); }
  else if (what === 'tray') ui.tray();
  else if (what === 'fill') fill(!filled());
  else if (what === 'lesson') { fillOnce(); if (mode === 'welcome') begin(); else if (mode === 'home') travel(SCHOOL, begin); }
  else if (what === 'skip') { if (mode === 'welcome') fillOnce(); if (mode === 'welcome' || lesson) leave(); }
  else if (what === 'next') { pick = index === SCHOOL ? newest() : index + 1; travel(pick, begin); }
  else if (what === 'again') travel(index, begin);
  else if (what === 'home') { if (mode === 'home' || mode === 'shop') goHome(); else { pick = index === SCHOOL ? newest() : index; travel(index >= LAST ? newest() : index, goHome, jobAt(pick)); } }
  else if (what === 'shop') workshop();
  else if (what === 'buy') {
    const u = UPGRADES.find((q) => q.id === arg), n = save.up[arg];
    if (n < 3 && save.money >= u.cost[n]) { save.money -= u.cost[n]; save.up[arg]++; store(); audio.coin(3); refit(); ui.shop(shown); } else if (n < 3) ui.toast('Not yet', `${cash(u.cost[n] - save.money)} short. One more trip.`);
  } else if (what === 'paint') {
    const i = +arg;
    if (!save.paints.includes(i)) { if (save.money < PAINTS[i].cost) return ui.toast('Not yet', `${cash(PAINTS[i].cost - save.money)} short. One more trip.`); save.money -= PAINTS[i].cost; save.paints.push(i); audio.coin(3); }
    save.coats[shown] = i; store(); view.truck.setPaint(i); ui.shop(shown);
  } else if (what === 'truck') showTruck(arg);
  else if (what === 'hire') {
    const t = truckById(arg);
    if (save.trucks.includes(t.id)) return;
    if (save.money < t.cost) return ui.toast('Not yet', `${cash(t.cost - save.money)} short. Deliver a few more loads.`);
    save.money -= t.cost; save.trucks.push(t.id); save.truck = t.id; store(); audio.coin(3); ui.shop(shown);
  } else if (what === 'pause') { if (mode === 'drive') { mode = 'pause'; Platform.play(false); audio.setHorn(false); ui.showHud(false); ui.pause(); } else if (mode === 'pause') act('resume'); else if (mode === 'shop') act('home'); }
  else if (what === 'end') { if (mode === 'pause' && sim.level.endless) { mode = 'done'; endRun('Run ended'); } }
  else if (what === 'resume') { mode = 'drive'; ui.clear(); ui.showHud(true, sim, run); input.clear(); Platform.play(true); }
  else if (what === 'rescue') {
    if (sim.level.endless) return; // one life
    if (lesson) { if (mode === 'drive' || mode === 'pause') setBack(); return; }
    const L = sim.load, lose = mode === 'drive' && idleT < 6 && L.inBed + L.chute + L.yard > 0; // R is next to the keys for tipping: one slip must not cost the trip
    if (lose && performance.now() - craneAt > 3000) { craneAt = performance.now(); return ui.toast('Call the crane?', 'Press again to go back to the last milestone'); }
    craneAt = -1e9;
    if (mode === 'drive' || mode === 'pause') { run.time += sim.time; run.damage += sim.truck.damage; retry(); } }
  else if (what === 'retry') { if (mode === 'fallen') retry(); }
  else if (what === 'yes') { if (mode === 'fallen' && !asked()) { if (fellT > 0.8) over(); return; } ui.press(); }
  else if (what === 'view') { if (mode === 'drive') { save.view = view.rig.next(); views++; store(); } }
  else if (what === 'gears') {
    if (mode !== 'drive') return;
    save.manual = !save.manual; save.seen.gears = 1; store();
    ui.toast(save.manual ? 'Manual gears' : 'Automatic gears', !save.manual ? 'The truck changes gear for you' : ui.touching ? 'Change gear with the two arrows' : 'K for a higher gear, J for a lower one');
  } else if (what.startsWith('gear-')) shift(what === 'gear-up' ? 1 : -1);
  else if (what.startsWith('sw-')) flick(what.slice(3));
  else if (what === 'sound' || what === 'music' || what === 'mirror') {
    save[what] = !save[what]; store(); audio.set(save.sound, save.music);
    if (mode === 'pause') ui.pause(); else if (mode === 'home') ui.home(pick);
  }
}
/** A switch in the cab. Every press says what it does now. */
function flick(id) {
  if (mode !== 'drive') return;
  const s = SWITCHES.find((q) => q.id === id), on = (sw[id] = !sw[id]);
  if (id === 'engine') on ? audio.starter() : audio.air();
  else if (id === 'park') audio.air();
  audio.knock();
  if (lesson && id === 'low') return ui.tray(true, 700); // the lesson says what it does
  ui.tray(true);
  ui.toast(on ? s.on : s.off, on ? s.note : s.offNote);
}
const TH = ['', '1st', '2nd', '3rd', '4th', '5th'];
/** A gear change by hand. The clunk comes with the gear itself; if it will not go in, say why. */
function shift(d) {
  if (mode !== 'drive') return;
  if (!save.manual) return ui.toast('Automatic gears', ui.touching ? 'Press A at the top to change gear yourself' : 'Press U to change gear yourself');
  const no = sim.truck.change(d);
  if (no) audio.knock();
  if (no === 'fast') ui.toast(`Too fast for ${TH[sim.truck.gear - 1]}`, 'Slow down first');
  else if (no === 'low') ui.toast('Low range stops at 2nd', 'Switch it off for the higher gears');
  else if (no === 'reverse') ui.toast('In reverse', ui.touching ? 'Press GO for 1st gear' : 'Press W for 1st gear');
}
input.onTap = act;

/** Rolls another truck into the workshop. One you own becomes the one you drive; the rest are only for looking until paid for. */
async function showTruck(id) {
  const t = truckById(id);
  if (t.id === shown) return;
  busy = true;
  ui.fetching(t.id);
  try { await fetchRig(plain(t.id)); } catch { busy = false; ui.shop(shown); return lost(); }
  busy = false;
  wear(plain(t.id));
  if (save.trucks.includes(shown)) { save.truck = shown; store(); }
  refit();
  ui.shop(shown);
}

/** Fit new parts straight away so the truck on show has them. */
function refit() { const old = sim; sim = new Sim(RAPIER, { level: roadAt(index), cargo: hauling, truck: shown, trailer: towing, upgrades: save.up, track: old.track, quick: true }); view.attach(sim, look()); old.dispose(); view.rig.fresh = true; }

/** Something has gone over the side. It costs you, so it had better be funny. */
function spilled() {
  if (lesson) return audio.cargo(sim.cargo.id, 1);
  const left = sim.load.inBed, c = sim.cargo;
  if (sim.level.endless) ui.lose(Math.max(1, due(sim.level, Math.floor(sim.distance / LEG) + 1, sim.total, sim.total, c.id) / sim.total));
  else ui.lose(worth(sim.level, left + 1, sim.total, c.id) - worth(sim.level, left, sim.total, c.id));
  if (c.id === 'goats') audio.bleat(); else audio.cargo(c.id, 1);
  if (c.id !== 'piano') audio.boing();
  const now = sim.time;
  spree = spree.filter((t) => now - t < 3 && t <= now); spree.push(now);
  if (spree.length === Math.max(2, Math.min(5, Math.round(sim.total * 0.3)))) ui.toast(...c.spree);
  else if (spree.length === 1 && now - (sim.joked ?? -99) > 14) { sim.joked = now; ui.toast(c.gone, c.oops[Math.floor(Math.random() * c.oops.length)]); }
}

const NAMES = { bus: 'Bus', tipper: 'Truck', tanker: 'Tanker', jeep: 'Jeep', auto: 'Auto' };
function events() {
  for (const e of sim.events) {
    view.handle(e);
    if (e.type === 'hit') audio.hit(e.dv);
    else if (e.type === 'crack') { if (e.s.kind === 'slab') audio.crack(); else audio.snapPlank(); }
    else if (e.type === 'break') { if (e.s.kind === 'slab') audio.crumble(); else audio.snapPlank(); }
    else if (e.type === 'rockfall') { audio.rumble(); if (mode === 'drive') ui.toast('Rockfall!', 'Rocks coming down ahead'); }
    else if (e.type === 'boulder') audio.stone(1);
    else if (e.type === 'crumble') audio.crumble();
    else if (e.type === 'chute') audio.cargo(sim.cargo.id, 0.8);
    else if (e.type === 'splat') audio.splat();
    else if (e.type === 'smash') audio.smash();
    else if (e.type === 'thud') audio.cargo(sim.cargo.id, 1);
    else if (e.type === 'chute-open') audio.whoosh();
    else if (e.type === 'jump' && Math.random() < 0.7) audio.bleat();
    else if (e.type === 'bleat') audio.bleat();
    else if (e.type === 'honk' || e.type === 'oncoming') { audio.otherHorn(e.v.model !== 'jeep' && e.v.model !== 'auto'); if (e.type === 'oncoming' && mode === 'drive') ui.toast(NAMES[e.v.model] + ' coming!', 'It will pull into the wide bit by the rock. You take the edge.'); }
    if (mode !== 'drive') continue;
    if (e.type === 'spill') spilled(e);
    else if (e.type === 'bonk') audio.bonk(e.v, Math.hypot(e.x - sim.truck.pos.x, e.z - sim.truck.pos.z));
    else if (e.type === 'milestone') {
      audio.bell();
      let news = `${Math.round((sim.track.yard0 - e.z) / 10) * 10} m to go`;
      if (sim.level.endless) { // paid on the spot, and saved: whatever happens next, this much is yours
        const pay = due(sim.level, e.z / LEG, e.stones, sim.total, sim.cargo.id);
        run.earned += pay; save.money += pay; save.far = Math.max(save.far, sim.distance); store();
        news = pay ? `+${cash(pay)}` : `${e.z} m`;
        if (pay) audio.coin(2);
      } else if (e.stones > 0) { run.from = e.z; run.stones = e.stones; } // no use coming back here with an empty truck
      ui.toast(news, e.stones === sim.total ? (sim.total === 1 ? `The ${sim.cargo.one} is still on board` : `Every ${sim.cargo.one} still on board`) : !e.stones ? 'With nothing in the bed' : `${e.stones} of ${sim.total} ${sim.cargo.many} on board`);
    } else if (e.type === 'yard') { audio.bell(); if (!lesson) ui.toast('Dump site', 'You made it. Now tip the load over the edge.'); }
    else if (e.type === 'fallen' && lesson) { mode = 'fallen'; slow = 0.4; fellT = still = 0; audio.setHorn(false); ui.hint(null); school.hide(); }
    else if (e.type === 'fallen') {
      mode = 'fallen'; run.falls++; save.falls++; store();
      run.time += sim.time; run.damage += 6; slow = 0.32;
      Platform.play(false); audio.setHorn(false); ui.hint(null); ui.showHud(false);
      fellT = still = 0;
    } else if (e.type === 'done') { audio.bell(); finish(e); }
    else if (e.type === 'spent') {
      const was = sim;
      mode = 'done'; Platform.play(false);
      setTimeout(() => { if (mode === 'done' && sim === was) endRun('Nothing left to carry'); }, 900);
    }
  }
  sim.events.length = 0;
}

/** What to say at the bottom of the screen, if anything. Lessons come once, at the moment they are useful. */
function coach(inp, dt) {
  const t = sim.truck, z = t.pos.z, seen = save.seen, k = (s) => `<kbd>${s}</kbd>`;
  // first of all, a switch that is stopping the truck
  nag = inp.throttle > 0.3 && (!sw.engine || sw.park) ? nag + dt : 0;
  if (nag > 0.6) return sw.engine ? ui.hint(`The parking brake is on. ${k('X')} lets it off`, 'The parking brake is on. Press PARK') : ui.hint(`The engine is off. ${k('I')} starts it`, 'The engine is off. Press ENGINE');
  if (lesson) return teach(inp, dt);
  if (sim.atYard) {
    if (sim.load.inBed + sim.load.chute + sim.load.yard === 0) return ui.hint('Nothing to tip. The bed is empty.');
    if (t.tilt > 0.1) return sim.load.inBed > (sim.total > 20 ? 1 : 0) ? ui.hint(`Hold ${k('E')} until the bed is empty`, 'Hold TIP UP until the bed is empty') : ui.hint('Done. Counting the load.');
    if (sim.trailer) return sim.atLog ? ui.hint(`Trailer beside the log. Hold ${k('E')} to tip it over the edge`, 'Trailer beside the log. Hold TIP UP') : ui.hint('Drive along the log until the whole trailer is beside it, then stop');
    if (sim.atLog) return ui.hint(`Wheels on the log. Hold ${k('E')} to raise the bed`, 'Wheels on the log. Hold TIP UP');
    if (save.school === 'done' && (sim.yardT = (sim.yardT || 0) + dt) < 12) return ui.hint(null); // they learned this in the lesson: say it only if it takes long
    return ui.hint(`Swing towards the rock, then reverse with ${k('S')} until the back wheels touch the log`, 'Swing towards the rock, then hold BRAKE to reverse until the back wheels touch the log');
  }
  const { endless } = sim.level;
  if (sim.load.inBed === 0) return endless ? ui.hint(null) : ui.hint(`The bed is empty. ${k('R')} goes back to when it was not`, 'The bed is empty. Pause, then "Last milestone"');
  if (!seen.go) { if (z > run.from + (ui.touching ? 2 : 9)) { seen.go = 1; store(); } return ui.hint(`${k('W')} or ${k('↑')} to drive, ${k('A')} ${k('D')} to steer. No rush.`, 'Hold GO to drive. Turn the wheel to steer.'); }
  if (sim.trailer && !seen.tow) { if (z > run.from + 45) { seen.tow = 1; store(); } return ui.hint('A trailer cuts the corner. Swing wide before you turn in.'); }
  if (endless && !seen.endless && z > 14) { if (z > 60) { seen.endless = 1; store(); } return ui.hint('Every milestone pays for what is still in the bed. Go over the edge and the run is over.'); }
  const goat = sim.goats.find((g) => g.state === 'graze' && g.z - z > 0 && g.z - z < 34);
  if (goat) return ui.hint(`Goats. Lean on the horn: ${k('H')}`, 'Goats. Lean on the horn.');
  const tip = sim.cargo.id === 'stones' ? 'heap' : 'load-' + sim.cargo.id; // each load has one thing worth knowing
  if (!seen[tip] && z > 14 && sim.startZ < 14 && !(endless && tip === 'heap')) { // nothing pays double on the endless road
    if (z > 40) { seen[tip] = 1; store(); } return ui.hint(sim.cargo.tip); }
  if (sim.heat > 0.55 && t.speed > 1) return sw.retard && sw.low ? ui.hint('The brakes are hot and fading. Keep off them and let the engine hold the truck')
    : !sw.retard ? ui.hint(`The brakes are hot and fading. ${k('V')} lets the engine hold the truck`, 'The brakes are hot and fading. EXHAUST lets the engine hold the truck')
      : ui.hint(`The brakes are hot and fading. ${k('G')} for low range`, 'The brakes are hot and fading. Press LOW');
  const wade = sim.track.zoneSum('ford', z + 14, 10);
  if (!seen.ford && (wade > 0.2 || seen.fordAt)) { if (wade > 0.2) { seen.fordAt = 1; return ui.hint('Deep water. Go slowly, and steer against the current.'); } seen.ford = 1; delete seen.fordAt; store(); }
  if (!seen.stop && z > 30) { if (inp.brake) { seen.stop = 1; store(); } else if (Math.abs(t.speed) > 5) return ui.hint(`${k('S')} to brake. Hold it to reverse.`, 'BRAKE slows you down. Hold it to reverse.'); }
  const parked = sim.vehicles.find((v) => v.parked && v.trigger === undefined && v.ground.z - z > 0 && v.ground.z - z < 30);
  if (parked && !seen.mirror && save.mirror) { if (parked.ground.z - z < 3) { seen.mirror = 1; store(); } return ui.hint('Squeeze past on the edge side. The mirrors show your back wheels.'); }
  if (!seen.view && z > 60 && !parked) { seen.viewT = (seen.viewT || 0) + dt; if (seen.viewT > 5) { seen.view = 1; store(); } return ui.hint(`${k('C')} changes the camera. Try the cabin.`, 'The camera button changes the view. Try the cabin.'); }
  if (!seen.gears && seen.view && z > 110 && !parked) { seen.gearsT = (seen.gearsT || 0) + dt; if (seen.gearsT > 5) { seen.gears = 1; store(); } return ui.hint(`Want to change gear yourself? ${k('U')}`, 'Want to change gear yourself? Press A at the top.'); }
  // a switch that would help just now
  const once = (id, when, keys, touch) => { if (seen['try-' + id] || sw[id]) return false; if (when) { seen['at-' + id] = 1; ui.tray(true, 1500); ui.hint(keys, touch); return true; } if (seen['at-' + id]) { seen['try-' + id] = 1; store(); } return false; };
  if (once('wipers', view.rig.view === 'cabin' && (sim.level.rain || view.theme.snow) && z < 45, `Can't see? ${k('N')} starts the wipers`, "Can't see? Press WIPERS")) return;
  if (once('lock', sim.track.zoneSum('mud', z + 9, 8) > 0.3, `Mud ahead. ${k('T')} locks the back wheels together for more pull`, 'Mud ahead. DIFF LOCK gives more pull')) return;
  if (once('lock', sim.track.zoneSum('loose', z + 9, 8) > 0.3, `Loose stones on a climb. ${k('T')} locks the back wheels together for more pull`, 'Loose stones on a climb. DIFF LOCK gives more pull')) return;
  if (once('low', sim.track.hy(z + 14) - sim.track.hy(z + 10) > 0.54, `Steep climb. ${k('G')} is low range: slow, but strong`, 'Steep climb. LOW is slow, but strong')) return;
  if (once('retard', t.vel.y < -0.45 && t.speed > 4.5, `Steep hill down. ${k('V')} lets the engine do the braking`, 'Steep hill down. EXHAUST lets the engine do the braking')) return;
  idleT = (inp.throttle > 0.5 || inp.brake > 0.5) && Math.abs(t.speed) < 0.15 ? idleT + dt : 0;
  if (idleT > 6 && endless) return ui.hint(`Stuck? ${k('P')} pauses. From there you can end the run`, 'Stuck? Pause, then "End this run"');
  if (idleT > 6) return ui.hint(`Stuck? ${k('R')} calls the crane back to the last milestone`, 'Stuck? Pause, then "Last milestone"');
  ui.hint(null);
}

/** The lesson's turn: what the driver has just done, and what comes next. */
function teach(inp, dt) {
  ui.hint(null);
  const c = { inp, sw, views, manual: save.manual, mirrors: save.mirror && ['chase', 'far', 'cabin'].includes(view.rig.view), shut: school.shut, blind: view.rig.view === 'cabin', device: ['pad', 'sony'].includes(input.used) ? input.used : ui.touching ? 'touch' : 'keys' };
  const was = lesson.step.id, r = lesson.tick(sim, dt, c);
  if (r === 'back') return void setBack('Too much fell out. Slower this time');
  if (r === 'stuck') return void setBack('Give it more room this time');
  if (r === 'next') { audio.bell(); school.praise(); if (lesson.taught.includes(was) && KNOWS[was]) { for (const k of KNOWS[was]) save.seen[k] = 1; store(); } }
  school.frame(lesson, lesson.now(c));
}

function loop(now) {
  requestAnimationFrame(loop);
  if (PHONE && now - last < 10) return; // a 120 Hz screen: every other picture is plenty, and the phone stays cool
  const ms = now - last, dt = Math.min(0.05, Math.max(0, ms / 1000));
  last = now;
  if (stage.w !== innerWidth || stage.h !== innerHeight) stage.resize(); // looked at every frame: a phone coming back from another app may change its mind about its size without saying so
  if (busy || !sim) return;
  const began = performance.now();
  step(dt);
  const work = performance.now() - began;
  if (stage.watch(ms, work, mode === 'home' || mode === 'shop' || mode === 'welcome')) view.low = stage.quality === 0;
  readout?.frame(ms, work);
}

function step(dt) {
  const hands = input.read(); // always: a gamepad has to work the menus too
  const inp = mode === 'drive' || mode === 'done' || mode === 'fallen' ? hands : { ...IDLE };
  if (mode === 'done') Object.assign(inp, { throttle: 0, brake: sim.truck.speed > 0.4 ? 1 : 0, hand: true, steer: 0, horn: false, tip: sim.truck.tilt > 0 ? 1 : 0 });
  if (mode === 'drive') { wire(inp, sw); inp.manual = save.manual; }
  input.paddles = mode === 'drive' && save.manual && !sim.atYard;
  if (mode !== 'pause') {
    if (mode === 'fallen') { // let the tumble play out before asking anything
      slow += (1 - slow) * Math.min(1, dt * 0.55);
      fellT += dt;
      still = sim.truck.vel.length() < 1.2 ? still + dt : 0;
      if (lesson) { if (fellT > 1.5) setBack('Stay on the road this time'); }
      else if (!asked() && (fellT > 7 || (still > 0.7 && fellT > 2.4))) over();
    }
    acc = Math.min(acc + dt * slow, DT * 4);
    const began = performance.now();
    while (acc >= DT) {
      acc -= DT; sim.step(inp); view.snap(); if (sim.events.length) events(); if (busy) return;
      if (PHONE && performance.now() - began > 18) acc %= DT; // too slow to catch up: run a touch slow rather than fall further behind every frame
    }
  }
  const live = mode === 'drive', cabin = view.rig.view === 'cabin' && !view.rig.show, s = view.rig.view;
  const boxes = ui.mirrorBoxes(live && save.mirror && (!lesson || lesson.shown.has('mirrors')) && (s === 'chase' || s === 'far' || s === 'cabin') && !sim.atYard, sim.track.side);
  if (live) view.lights = sw.lights;
  document.body.classList.toggle('incab', cabin && live);
  view.update(acc / DT, mode === 'pause' ? 0 : dt * slow, { braking: inp.brake > 0.05 && sim.truck.gear > 0, mirror: !!boxes, hazard: live && sw.hazard, wipers: live && sw.wipers });
  audio.setHorn(live && inp.horn);
  audio.update(dt, mode === 'pause' ? null : sim, { theme: view.theme, inp, cabin, active: live || mode === 'fallen', sw: live ? sw : null });
  if (live) { ui.frame(sim); ui.gears(save.manual, sim.truck.advice); coach(inp, dt); ui.switches(sw, nag > 0.6 ? (sw.engine ? 'park' : 'engine') : sim.heat > 0.55 && sim.truck.speed > 1 ? (!sw.retard ? 'retard' : !sw.low ? 'low' : '') : ''); }
  stage.render(boxes);
}

// ---- looking around with the mouse or a finger
let grab = null;
canvas.addEventListener('pointerdown', (e) => { audio.wake(); if (mode === 'fallen' && !asked()) act('yes'); grab = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (!grab || grab.id !== e.pointerId || !view) return; view.rig.drag(e.clientX - grab.x, e.clientY - grab.y); grab.x = e.clientX; grab.y = e.clientY; });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => (grab = null));
bluntFingers();
addEventListener('pointerdown', () => audio.wake(), true);
addEventListener('pointerup', fillOnce, { capture: true, once: true }); // sideways from the very first tap, menus included
for (const n of ['touchend', 'click', 'keydown']) addEventListener(n, () => audio.wake(), true); // an iPhone lets sound start when the finger lifts, not when it lands
const upright = matchMedia('(orientation: portrait) and (pointer: coarse)'); // the "turn your phone" screen is up
upright.addEventListener('change', () => { if (upright.matches && mode === 'drive') act('pause'); });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('pageshow', () => { if (!document.hidden) audio.hold(false); });
document.addEventListener('visibilitychange', () => { audio.hold(document.hidden); if (document.hidden && mode === 'drive' && !window.__test) act('pause'); });

// handles for the automatic play-test
if (import.meta.env.DEV) window.__game = { get sim() { return sim; }, get view() { return view; }, get mode() { return mode; }, get stage() { return stage; }, get busy() { return busy; }, act, step, save, input, ui, audio, store, get lesson() { return lesson; }, get sw() { return sw; } };

boot().catch((e) => { console.error(e); document.getElementById('curtain-tip').textContent = e?.missing ? 'Part of the game did not download. Check your connection and reload the page.' : 'This browser could not start the game. It needs WebGL 2.'; });
