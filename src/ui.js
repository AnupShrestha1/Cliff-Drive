import { boardOf } from './dash.js';
import { LEVELS, ENDLESS } from './levels.js';
import { LEG } from './sim/endless.js';
import { DEV, save, store, cash, price, worth, due, UPGRADES, coatOf, hitched, loaded } from './save.js';
import { PAINTS } from './view/truckview.js';
import { TRUCKS, truckById } from './sim/trucks.js';
import { CARGO, cargoById, fullLoad } from './sim/cargo.js';
import { clamp } from './sim/noise.js';
import { SWITCHES } from './switches.js';
import { art, photo, dressPage, MIRROR } from './ui-art.js';
import { canFill, filled, fill } from './device.js';
import { hazard, ARROW } from './signs.js';

const $ = (id) => document.getElementById(id);
const stars = (n) => `<span class="stars" role="img" aria-label="${n} of 3 stars">${[0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
const pic = (n) => `<img src="${art(n)}" alt="" draggable="false">`;
const bank = (id = '') => `<span class="bank" ${id}>${pic('money')}${cash(save.money)}</span>`;
const I = {
  rock: '<svg viewBox="0 0 32 32"><path d="M4 21 8 10l9-5 9 5 3 10-6 7H10z" fill="#7d868d" stroke="#f3f5f6" stroke-width="2" stroke-linejoin="round"/><path d="m8 10 7 5 11-5M15 15l-5 12M15 15l8 12" fill="none" stroke="#f3f5f6" stroke-width="1.5"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4.4v16H6zM13.6 4H18v16h-4.400z"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.6"/></svg>',
  full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>',
  rockers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="7.500" height="18" rx="2"/><rect x="13.500" y="3" width="7.500" height="18" rx="2"/><path d="M3 12h7.500v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM13.500 5a2 2 0 0 1 2-2H19a2 2 0 0 1 2 2v7h-7.500z" fill="currentColor" stroke="none"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 4 22 15.500H15.500V20h-7v-4.500H2z"/></svg>',
  horn: '<svg viewBox="0 0 32 32" fill="#f3f5f6"><path d="M3 13h5l15-8v22L8 19H3z"/><path d="M26 11q4 5 0 10" stroke="#f3f5f6" stroke-width="2.600" fill="none"/></svg>',
  flag: '<svg viewBox="0 0 24 24"><path d="M5 2v20" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M7 3h14l-4 5 4 5H7z" fill="#ffc629"/></svg>',
  truck: '<svg viewBox="0 0 30 22"><path d="M1 5h17v10H1zM19 7h6l4 5v3H19z" fill="currentColor"/><g fill="#14181b"><circle cx="6" cy="17" r="3.4"/><circle cx="13" cy="17" r="3.4"/><circle cx="24" cy="17" r="3.4"/></g></svg>',
};
const metres = (n) => n.toLocaleString('en-US') + ' m';

/** Everything drawn in HTML. The game tells it what to show; it tells the game what was pressed. */
export class UI {
  constructor(input, act) {
    this.input = input; this.act = act;
    this.screen = $('screen'); this.hud = $('hud'); this.touchEl = $('touch');
    this.screen.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) act(b.dataset.do, b.dataset.arg); else if (e.target.closest('[data-keys]')) this.screen.querySelector('.halt').classList.toggle('taught'); });
    dressPage();
    $('curtain').style.setProperty('--place', `url("${photo('quarry')}")`);
    this.buildHud();
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.setTouch(true); }, true);
    addEventListener('keydown', () => this.setTouch(false), true);
    if (matchMedia('(pointer: coarse)').matches) this.setTouch(true);
  }

  curtain(show, name, tip, bar = false) {
    const c = $('curtain');
    if (show) { const l = [...LEVELS, ENDLESS].find((q) => q.name === name); if (name) { $('curtain-name').textContent = name; $('curtain-sign').innerHTML = hazard(l?.id); } if (l) c.style.setProperty('--place', `url("${photo(l.id)}")`); if (tip) $('curtain-tip').textContent = tip; c.querySelector('.load').classList.toggle('off', !bar); }
    c.classList.toggle('up', !show);
    return new Promise((r) => setTimeout(r, show ? 520 : 60));
  }
  loading(f) { $('bar').style.width = Math.round(f * 100) + '%'; }

  // ---------------------------------------------------------------- while driving
  buildHud() {
    const ticks = Array.from({ length: 9 }, (_, i) => { const a = (-215 + i * 31.25) * (Math.PI / 180), c = Math.cos(a), s = Math.sin(a); return `<path d="M${64 + c * 42} ${64 + s * 42}L${64 + c * 49} ${64 + s * 49}" stroke="#f3f5f6" stroke-width="2.6"/>${i % 2 === 0 ? `<text x="${64 + c * 32}" y="${68 + s * 32}" text-anchor="middle" font-size="13" font-weight="600" fill="#f3f5f6">${i * 5}</text>` : ''}`; }).join('');
    this.hud.innerHTML = `<div class="left"><div class="plate" id="count"><i class="pic"></i><span><b>0</b><small>/0</small></span><em id="cargo">$0</em></div><div id="drops"></div></div>
      <div id="way"><div class="line"></div></div>
      <div id="trek" class="plate"><b></b><em></em><small></small><small></small></div>
      <div class="right"><button class="knob" id="tray" data-do="tray" aria-label="Truck switches" aria-expanded="false" aria-controls="panel">${I.rockers}</button><button class="knob" data-do="view" title="Camera (C)" aria-label="Change camera">${I.eye}</button><button class="knob" id="box" data-do="gears"><b>A</b><small>Gears</small></button><button class="knob" data-do="pause" title="Pause (P)" aria-label="Pause">${I.pause}</button></div>
      <svg id="dial" viewBox="0 0 128 128" font-family="Barlow Condensed"><image href="${art('gauge')}" width="128" height="128"/>${ticks}<text x="64" y="92" text-anchor="middle" font-size="26" font-weight="700" fill="#ffc629" id="gear">1</text><text x="64" y="107" text-anchor="middle" font-size="11.5" font-weight="600" fill="#aeb7bd" id="unit">km/h</text><g id="needle"><path d="M58 67.500 108 64 58 60.500z" fill="#ffc629"/></g><circle cx="64" cy="64" r="6" fill="#f3f5f6"/></svg>
      <div id="panel" role="group" aria-label="Truck controls">${SWITCHES.map((s) => `<button class="sw" data-sw="${s.id}" title="${s.on} (${s.key})" aria-pressed="false"><span class="rock">${s.icon}</span><span class="tag-">${s.label}</span><kbd>${s.key}</kbd></button>`).join('')}</div>
      <div id="shift" role="group" aria-label="Gears" hidden><button class="knob" data-gear="gear-up" title="Higher gear (K)" aria-label="Higher gear">${I.up}<kbd>K</kbd></button><button class="knob" data-gear="gear-down" title="Lower gear (J)" aria-label="Lower gear">${I.up}<kbd>J</kbd></button></div>
      <div id="hint"></div>`;
    this.panel = $('panel');
    // a finger on GO must not stop another finger from flicking a switch, so these act on the press itself
    this.panel.addEventListener('pointerdown', (e) => { const b = e.target.closest('.sw'); if (b) { e.preventDefault(); this.act('sw-' + b.dataset.sw); } });
    this.panel.addEventListener('click', (e) => { const b = e.target.closest('.sw'); if (b && e.detail === 0 && e.pointerType === '') this.act('sw-' + b.dataset.sw); });
    this.box = $('box'); this.shiftEl = $('shift');
    this.shiftEl.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-gear]'); if (b) { e.preventDefault(); this.act(b.dataset.gear); } });
    this.shiftEl.addEventListener('click', (e) => { const b = e.target.closest('[data-gear]'); if (b && e.detail === 0 && e.pointerType === '') this.act(b.dataset.gear); });
    this.hud.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) this.act(b.dataset.do); });
    this.count = $('count'); this.needle = $('needle'); this.gearEl = $('gear'); this.hintEl = $('hint'); this.way = $('way'); this.trek = $('trek');
    const upright = $('turn-it');
    if (canFill()) { upright.hidden = false; $('turn').addEventListener('click', () => fill()); }
    this.touchEl.innerHTML = `<img id="t-wheel" alt="Steering wheel" draggable="false">
      <button id="t-stop" aria-label="Brake and reverse"><i></i><span>BRAKE</span></button><button id="t-go" aria-label="Accelerate"><i></i><span>GO</span></button><button id="t-horn" aria-label="Horn"></button><div id="t-tip" hidden><button data-tip="1" aria-label="Tip up"></button><button data-tip="-1" aria-label="Tip down"></button></div>`;
    const T = this.input.touch, hold = (el, on, off) => {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); el.classList.add('down'); on(); });
      for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, () => { el.classList.remove('down'); off(); });
    };
    hold($('t-go'), () => (T.go = 1), () => (T.go = 0));
    hold($('t-stop'), () => (T.stop = 1), () => (T.stop = 0));
    hold($('t-horn'), () => (T.horn = true), () => (T.horn = false));
    for (const b of $('t-tip').children) hold(b, () => (T.tip = +b.dataset.tip), () => (T.tip = 0));
    // turn the wheel by dragging round it
    const w = $('t-wheel');
    let last = 0, turn = 0, id = null;
    const angle = (e) => { const r = w.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
    const show = () => { w.style.transform = `rotate(${(turn * 180) / Math.PI}deg)`; T.steer = Math.abs(turn) < 0.05 ? 0 : clamp(-turn / 1.75, -1, 1); };
    w.addEventListener('pointerdown', (e) => { e.preventDefault(); id = e.pointerId; w.setPointerCapture(id); last = angle(e); });
    w.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const a = angle(e); let d = a - last; d = Math.atan2(Math.sin(d), Math.cos(d)); last = a; turn = clamp(turn + d, -2, 2); show(); });
    const drop = () => { id = null; const back = () => { if (id !== null) return; turn *= 0.78; if (Math.abs(turn) < 0.02) turn = 0; show(); if (turn) requestAnimationFrame(back); }; back(); };
    w.addEventListener('pointerup', drop); w.addEventListener('pointercancel', drop);
  }

  setTouch(on) {
    if (this.touching === on) return;
    this.touching = on;
    document.body.classList.toggle('touching', on);
    this.touchEl.hidden = !on || this.hud.hidden;
    if (this.hintText) { const t = this.hintText; this.hintText = null; this.hint(t.keys, t.touch); }
  }

  /** `run` is what the endless road wants to know about: { earned, best }. */
  showHud(on, sim, run) {
    this.hud.hidden = !on;
    this.touchEl.hidden = !on || !this.touching;
    if (!on) { $('mirror').hidden = $('mirror2').hidden = true; return; }
    this.shown = {};
    this.span = sim.track.yard0; this.run = run;
    this.endless = !!sim.level.endless;
    this.way.hidden = this.endless; this.trek.hidden = !this.endless;
    this.count.querySelector('.pic').style.backgroundImage = `url("${art(sim.cargo.id)}")`;
    this.way.querySelectorAll('.ms, .me').forEach((e) => e.remove());
    this.marks = sim.level.milestones.map((z) => { const m = document.createElement('div'); m.className = 'ms'; m.style.left = (z / this.span) * 100 + '%'; this.way.append(m); return { z, m }; });
    this.me = document.createElement('div'); this.me.className = 'me'; this.way.append(this.me);
    this.shiftEl.className = sim.track.side > 0 ? 'l' : 'r';
    $('dial').setAttribute('class', sim.track.side > 0 ? 'l' : 'r'); // on the mountain side, so the edge stays in sight
    const src = `${import.meta.env.BASE_URL}dash/wheel_${boardOf(sim.truck.spec.id)}.webp`; // the steering wheel that goes with this truck's dashboard
    if (!$('t-wheel').src.endsWith(src.slice(1))) $('t-wheel').src = src;
    $('t-tip').hidden = true;
  }

  /** On a phone the switches live in a tray, so the road stays clear. It shuts itself once they have been left alone; on bigger screens they are always out. */
  tray(open = !this.trayOpen, stay = 6000) {
    clearTimeout(this.trayT);
    if (open) this.trayT = setTimeout(() => this.tray(false), stay);
    if (this.trayOpen === open) return;
    this.trayOpen = open;
    document.body.classList.toggle('tray', open);
    $('tray').setAttribute('aria-expanded', open);
  }

  /** Lights up the switches that are on. `blink` names one that needs attention. */
  switches(sw, blink) {
    if (blink) this.tray(true);
    const key = JSON.stringify(sw) + blink;
    if (key === this.swKey) return;
    this.swKey = key;
    for (const b of this.panel.children) { const on = sw[b.dataset.sw]; b.classList.toggle('on', !!on); b.classList.toggle('blink', b.dataset.sw === blink); b.setAttribute('aria-pressed', !!on); }
  }

  /** Who changes gear: the letter on the button, and the two arrows when it is the driver. `advice` lights the one that would help. */
  gears(manual, advice = 0) {
    const key = manual + '/' + advice;
    if (key === this.gearKey) return;
    this.gearKey = key;
    this.box.firstChild.textContent = manual ? 'M' : 'A';
    this.box.title = `${manual ? 'Manual' : 'Automatic'} gears (U)`; this.box.setAttribute('aria-label', manual ? 'Manual gears. Switch to automatic' : 'Automatic gears. Switch to manual');
    this.shiftEl.hidden = !manual;
    [1, -1].forEach((d, i) => this.shiftEl.children[i].classList.toggle('now', manual && advice === d));
  }

  frame(sim) {
    if (this.endless) this.frameTrek(sim);
    const s = this.shown, on = sim.load.inBed, tipped = sim.atYard && sim.load.chute + sim.load.yard > 0, have = tipped ? 'c' + sim.load.chute + '/' + sim.load.yard : on;
    if (!this.endless && (s.have !== have || s.total !== sim.total)) { const b = this.count.querySelector('b'); b.textContent = tipped ? sim.load.chute : on; this.count.querySelector('small').textContent = '/' + sim.total; const n = tipped ? sim.load.chute + sim.load.yard * 0.5 : on, flat = price(sim.level, sim.total, sim.cargo.id).flat; $('cargo').textContent = cash(worth(sim.level, n, sim.total, sim.cargo.id)); this.count.classList.toggle('heap', n > flat); s.have = have; s.total = sim.total; }
    const v = Math.abs(sim.truck.speed) * 3.6, a = Math.round(-215 + Math.min(42, v) * 6.25);
    if (a !== s.a) this.needle.setAttribute('transform', `rotate(${(s.a = a)} 64 64)`); // whole degrees: every change repaints the dial
    const g = sim.truck.gear < 0 ? 'R' : String(sim.truck.gear);
    if (g !== s.gear) this.gearEl.textContent = s.gear = g;
    const hot = sim.heat > 0.55; // the words under the gear become a warning lamp
    if (hot !== s.hot) { s.hot = hot; $('unit').textContent = hot ? 'HOT BRAKES' : 'km/h'; $('dial').classList.toggle('hot', hot); }
    if (this.endless) return;
    const at = (clamp(sim.truck.pos.z / this.span, 0, 1) * 100).toFixed(1) + '%';
    if (at !== s.at) this.me.style.left = s.at = at;
    if (!this.endless) for (const m of this.marks) { const d = sim.progress >= m.z; if (m.d !== d) { m.d = d; m.m.classList.toggle('done', d); } }
    if (s.yard !== sim.atYard) { s.yard = sim.atYard; $('t-tip').hidden = !sim.atYard; }
  }
  /** How far, how much, and what the next milestone is good for. */
  frameTrek(sim) {
    const s = this.shown, far = sim.distance, on = sim.load.inBed, n = Math.floor(far / LEG) + 1, { earned, best } = this.run;
    if (s.on !== on || s.n !== n) { this.count.querySelector('b').textContent = s.on = on; this.count.querySelector('small').textContent = '/' + sim.total; $('cargo').textContent = cash(due(sim.level, (s.n = n), on, sim.total, sim.cargo.id)); this.count.classList.remove('heap'); }
    if (s.far === far && s.earned === earned) return;
    s.far = far; s.earned = earned;
    [metres(far), cash(earned), !best ? '' : far > best ? 'New best' : 'Best ' + metres(best), `Milestone in ${metres(n * LEG - far)}`].forEach((t, i) => { const e = this.trek.children[i]; if (e.textContent !== t) e.textContent = t; });
  }
  /** A boulder went over the side: shake the counter and let its price float away. */
  lose(cost) {
    const now = performance.now(), more = this.drop && now - this.drop.at < 450; // several at once make one bigger number
    const d = more ? this.drop.d : document.createElement('div'), sum = more ? this.drop.sum + cost : cost;
    d.textContent = '−' + cash(sum);
    if (!more) { $('drops').append(d); setTimeout(() => d.remove(), 1500); this.drop = { d, at: now, sum }; } else this.drop.sum = sum;
    this.count.classList.remove('lose'); void this.count.offsetWidth; this.count.classList.add('lose'); }

  hint(keys, touch = keys) {
    const t = keys ? { keys, touch } : null;
    if (JSON.stringify(t) === JSON.stringify(this.hintText)) return;
    this.hintText = t;
    if (t) this.hintEl.innerHTML = this.touching ? t.touch : t.keys;
    this.hintEl.classList.toggle('on', !!t);
  }
  toast(big, small = '') {
    const d = document.createElement('div');
    d.textContent = big;
    if (small) { const s = document.createElement('small'); s.textContent = small; d.append(s); }
    $('toast').replaceChildren(d);
    clearTimeout(this.tt);
    this.tt = setTimeout(() => d.remove(), 2700);
  }

  /** Where the glass of the two wing mirrors goes, in screen pixels: the drop side, then the mountain side. The housings are pictures laid round them. */
  mirrorBoxes(show, side) {
    const els = [$('mirror'), $('mirror2')];
    for (const el of els) if (el.hidden !== !show) el.hidden = !show;
    if (!show) { if (this.mk) { this.mk = ''; document.body.style.removeProperty('--under'); } return null; }
    const W = innerWidth, H = innerHeight, key = [W, H, side, this.touching].join();
    if (this.mk === key) return this.boxes;
    this.mk = key;
    // a fifth of the picture at most, whichever way the window is short; below the counter, and below the switches too where they reach that far
    const low = H < 471, plate = this.count.getBoundingClientRect(), sw = this.panel.getBoundingClientRect(), [gx, gy, gw, gh] = MIRROR.glass;
    const h = Math.round(clamp(Math.min(H * (low ? 0.19 : 0.22), W * 0.15), low ? 64 : 72, 260)), w = Math.round((h * gw) / gh), k = w / gw, edge = plate.left;
    const pad = Math.round(edge + gx * k), under = !(low && this.touching) && edge + MIRROR.w * k + 6 > sw.left ? sw.bottom + 12 : plate.bottom + 8, y = Math.round(under + gy * k);
    document.body.style.setProperty('--under', Math.round(under + MIRROR.h * k * (low ? 0.81 : 1) + 8) + 'px');
    const at = (left) => ({ x: left ? pad : W - w - pad, y, w, h, left });
    this.boxes = [at(side < 0), at(side > 0)];
    els.forEach((el, i) => {
      const b = this.boxes[i], pw = MIRROR.w * k;
      if (!el.src) el.src = art('mirror');
      // drawn for the left of the cab; turned over for the right
      Object.assign(el.style, { width: pw + 'px', height: MIRROR.h * k + 'px', top: b.y - gy * k + 'px', left: (b.left ? b.x - gx * k : b.x + w + gx * k - pw) + 'px', transform: b.left ? '' : 'scaleX(-1)', clipPath: low ? 'inset(0 0 19% 0)' : '' }); // no room for the tassel on a phone
    });
    return this.boxes;
  }

  // ---------------------------------------------------------------- screens
  clear() { this.screen.replaceChildren(); this.name = null; }
  show(name, html) { this.name = name; this.screen.innerHTML = html; this.screen.querySelector('[data-first]')?.focus({ preventScroll: true }); }

  /** The button a key or a gamepad would press: the one in focus, or the obvious one. The keys that do this never reach the browser. */
  press() { const f = document.activeElement; (this.screen.contains(f) && f.matches('button') ? f : this.screen.querySelector('[data-first]:not([hidden])'))?.click(); }
  /** On to the nearest button that way. */
  move(way) {
    if (!this.name) return;
    const all = [...this.screen.querySelectorAll('button')].filter((b) => b.offsetParent), from = all.find((b) => b === document.activeElement);
    if (!from) return all[0]?.focus();
    const mid = (b) => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [x0, y0] = mid(from), flat = way === 'left' || way === 'right', s = way === 'left' || way === 'up' ? -1 : 1;
    let best = null, near = 1e9;
    for (const b of all) { const [x, y] = mid(b), on = s * (flat ? x - x0 : y - y0), off = Math.abs(flat ? y - y0 : x - x0), d = on + off * (flat ? 3 : 1); if (b !== from && on > 6 && d < near) { near = d; best = b; } }
    best?.focus();
  }

  home(sel) {
    const end = sel === LEVELS.length, l = end ? ENDLESS : LEVELS[sel], shut = end ? save.open < 2 : sel >= save.open, t = truckById(save.truck), c = cargoById(loaded()), haul = fullLoad(l, c.id, (hitched(t.id) ? t.trailer : t).load ?? 1), fresh = this.name !== 'home', at = this.screen.querySelector('.film')?.scrollLeft;
    new Image().src = photo(l.id); // for the curtain, should they drive it
    this.show('home', `<div class="home ${fresh ? 'enter' : ''}"><img class="logo" src="${art('logo')}" alt="Cliff Drive">
      <div class="purse">${DEV ? '<button class="word" data-do="undev" title="Everything is unlocked. Press to go back to your own game.">Leave dev mode</button>' : ''}${bank()}${this.touching && canFill() ? `<button class="knob" data-do="fill" aria-label="Full screen" aria-pressed="${filled()}">${I.full}</button>` : ''}<button class="knob" data-do="sound" aria-label="Sound" title="Sound">${this.speaker()}</button></div>
      <div class="about"><h2 class="big">${l.name}</h2><p class="facts">${shut ? `<span class="fact">${pic('lock')}Finish ${LEVELS[save.open - 1].name}</span>` : end ? `${save.far ? `<span class="fact pay">Best ${metres(save.far)}</span>` : ''}<span class="fact">${haul} ${haul === 1 ? c.one : c.many}</span><span class="fact">One life</span>` : `<span class="fact pay" aria-label="Pays up to">${pic('money')}${cash(worth(l, haul, haul, c.id))}</span><span class="fact">${haul} ${haul === 1 ? c.one : c.many}</span>`}</p>
        <div class="loads" role="group" aria-label="What to carry">${CARGO.map((q) => { const shut = q.open > save.open; return `<button class="${q.id === c.id ? 'on' : ''} ${shut ? 'shut' : ''}" data-do="cargo" data-arg="${q.id}" aria-pressed="${q.id === c.id}" title="${q.name}: ${q.note}" aria-label="${q.name}. ${shut ? 'Locked until ' + LEVELS[q.open - 1].name + ' is open' : q.note}">${pic(q.id)}${shut ? `<img class="bolt" src="${art('lock')}" alt="">` : ''}</button>`; }).join('')}</div></div>
      <div class="act"><button class="word" data-do="shop">${pic('part_tyres')}Workshop</button><button class="go" data-do="drive" data-first ${shut ? 'hidden' : ''}>Drive</button></div>
      <nav class="film" aria-label="Roads">${LEVELS.map((q, i) => { const shut = i >= save.open; return `<button class="road ${i === sel ? 'on' : ''} ${shut ? 'shut' : ''}" style="--pic:url('${photo(q.id, true)}')" data-do="pick" data-arg="${i}" title="${q.name}" aria-label="${q.name}${shut ? ', locked' : ''}">${shut ? `<img class="bolt" src="${art('lock')}" alt="">` : hazard(q.id) + stars(save.stars[q.id] || 0)}</button>`; }).join('')}<button class="road far ${end ? 'on' : ''} ${save.open < 2 ? 'shut' : ''}" style="--pic:url('${photo('endless', true)}')" data-do="pick" data-arg="${LEVELS.length}" title="Endless" aria-label="Endless${save.open < 2 ? ', locked' : ''}">${save.open < 2 ? `<img class="bolt" src="${art('lock')}" alt="">` : hazard('endless') + (save.far ? `<b>${metres(save.far)}</b>` : '')}</button></nav></div>`);
    if (at) this.screen.querySelector('.film').scrollLeft = at;
    this.screen.querySelector('.road.on')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }
  speaker() { return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M3 9.500h4L12 5v14l-5-4.500H3z" fill="currentColor"/>${save.sound ? '<path d="M15.500 9q2.500 3 0 6M18.500 6.500q4.500 5.500 0 11" stroke-linecap="round"/>' : '<path d="m16 9 6 6m0-6-6 6" stroke-linecap="round"/>'}</svg>`; }

  /** While a truck's model is on its way. */
  fetching(id) { const b = this.screen.querySelector(`.lorry[data-arg="${id}"] small`); if (b) b.textContent = 'Fetching'; }

  shop(id = save.truck, tow = false) {
    const t = truckById(id), r = t.trailer, rigged = save.trailers.includes(t.id), mine = save.trucks.includes(t.id), coat = coatOf(t.id), poor = (c) => (save.money < c ? 'poor' : '');
    const spent = this.name === 'shop' && this.had > save.money; this.had = save.money;
    const carry = tow ? r : t, bar = (label, v, of) => { const lo = Math.min(...of), hi = Math.max(...of); return `<span>${label}</span><i style="--v:${Math.round(12 + (88 * (v - lo)) / (hi - lo))}%"></i>`; }; // from the least of all of them to the most, so no two look alike that are not
    const rigs = [...TRUCKS, ...TRUCKS.flatMap((q) => q.trailer || [])], deep = (q) => q.bed.y1 - q.bed.y0, load = (q) => q.load ?? 1;
    const fleet = TRUCKS.map((q) => { const own = save.trucks.includes(q.id); return `<button class="lorry ${q.id === t.id ? 'on' : ''} ${own ? 'own' : ''}" data-do="truck" data-arg="${q.id}" aria-pressed="${q.id === t.id}" aria-label="${q.name}" title="${q.name}">${pic('truck_' + q.id)}<small>${own ? '' : cash(q.cost)}</small></button>`; }).join('');
    this.show('shop', `<div class="shop"><div class="garage" role="group" aria-label="Trucks">${fleet}</div>
      <div class="purse">${bank()}<button class="word" data-do="home" data-first>Done</button></div>
      <div class="model"><h2 class="big">${t.name}</h2><div class="meters">${bar('Power', t.power, TRUCKS.map((q) => q.power))}${bar('Brakes', t.brake, TRUCKS.map((q) => q.brake))}${bar('Load', load(carry), rigs.map(load))}${bar('Sides', deep(carry), rigs.map(deep))}</div>
        ${r && mine ? `<div class="hitch" role="group" aria-label="What the truck carries"><button class="word ${tow ? '' : 'red'}" data-do="body" data-arg="bed" aria-pressed="${!tow}">Tipper</button><button class="word ${tow ? 'red' : ''}" data-do="body" data-arg="trailer" aria-pressed="${tow}">Trailer</button></div>` : ''}
        ${tow ? `<span class="plus">+${Math.round((r.load - 1) * 100)}% load</span>` : ''}
        ${tow && mine && !rigged ? `<button class="go ${poor(r.cost)}" data-do="rig" data-arg="${t.id}">Buy ${cash(r.cost)}</button>` : ''}${mine ? '' : `<button class="go ${poor(t.cost)}" data-do="hire" data-arg="${t.id}">Buy ${cash(t.cost)}</button>`}</div>
      <div class="tins" ${mine ? '' : 'hidden'}>${PAINTS.map((p, i) => { const own = save.paints.includes(i); return `<button class="tin ${coat === i ? 'on' : ''}" data-do="paint" data-arg="${i}" title="${i || t.id === 'tipper' ? p.name : 'Factory'}" aria-label="${i || t.id === 'tipper' ? p.name : 'Factory'} paint">${own ? '' : cash(p.cost)}<i style="--a:${p.cab || t.tin[0]};--b:${p.body || t.tin[1]}"></i></button>`; }).join('')}</div>
      <div class="wire">${UPGRADES.map((u) => { const n = save.up[u.id], full = n >= 3, c = u.cost[n]; return `<button class="part ${full ? 'full' : poor(c)}" data-do="buy" data-arg="${u.id}" title="${u.name}: ${u.note}" aria-label="${u.name}. ${u.note}. ${n} of 3 fitted. ${full ? '' : cash(c)}">${pic('part_' + u.id)}<b>${u.short}</b><span class="pips">${[0, 1, 2].map((k) => `<i class="${k < n ? 'in' : ''}"></i>`).join('')}</span><strong>${full ? 'Max' : cash(c)}</strong></button>`; }).join('')}</div></div>`);
    if (spent) this.screen.querySelector('.bank').classList.add('paid');
  }

  pause() {
    const f = (k, label) => `<button class="word ${save[k] ? '' : 'off'}" data-do="${k}" aria-pressed="${save[k]}">${label}</button>`, taught = this.name === 'pause' && !!this.screen.querySelector('.taught');
    this.show('pause', `<div class="halt ${taught ? 'taught' : ''}"><img src="${art('goat')}" alt="" draggable="false"><div class="menu"><h2 class="big">Paused</h2><button class="go" data-do="resume" data-first>Keep driving</button>${this.endless ? `<button class="word" data-do="end">${ARROW.out}End this run</button>` : `<button class="word" data-do="rescue">${ARROW.back}Last milestone</button><button class="word" data-do="again">${ARROW.again}Restart</button><button class="word" data-do="home">${ARROW.out}All roads</button>`}
      <div class="flip">${f('sound', 'Sound')}${f('music', 'Radio')}${f('mirror', 'Mirrors')}</div><button class="word" data-keys>${ARROW.keys}Keys</button></div>
      <div class="keys"><kbd>W</kbd><span>Go</span><kbd>S</kbd><span>Brake, reverse</span><kbd>A D</kbd><span>Steer</span><kbd>Space</kbd><span>Handbrake</span><kbd>E Q</kbd><span>Tip bed</span><kbd>H</kbd><span>Horn</span><kbd>C</kbd><span>Camera</span><kbd>U</kbd><span>Auto or manual gears</span><kbd>K J</kbd><span>Gear up, down</span>${this.endless ? '' : '<kbd>R</kbd><span>Last milestone</span>'}<kbd>M</kbd><span>Mirrors</span>${SWITCHES.map((s) => `<kbd>${s.key}</kbd><span>${s.label}</span>`).join('')}</div></div>`);
  }

  gone(sim, from) {
    const lines = ['The crane driver knows you by name.', sim.cargo.over, 'That was the scenic route.', 'The goats saw everything.', 'The mountain wins this one.'];
    this.show('gone', `<div class="gone"><h2 class="big">Over the edge!</h2><p>${lines[save.falls % lines.length]}</p><div class="row"><button class="go" data-do="retry" data-first>${from > 10 ? 'Back to milestone' : 'Try again'}</button><button class="word" data-do="home">${ARROW.out}All roads</button></div></div>`);
  }

  /** The end of an endless run. `why` is the headline. */
  ended(why, { far, best, earned }) {
    this.show('ended', `<div class="paid-out ended"><div class="haul"><h2 class="big">${why}</h2><b class="far">${metres(far)}</b>
      <div class="chips"><span class="chip ${far > best ? 'new' : ''}">${far > best ? 'New best' : `Best <b>${metres(best)}</b>`}</span></div><span class="bank">${pic('money')}<span id="sum">${cash(earned ? 0 : earned)}</span></span>
      <button class="go" data-do="again" data-first>Drive again</button><div class="row"><button class="word" data-do="shop">Workshop</button><button class="word" data-do="home">${ARROW.out}All roads</button></div></div></div>`);
  }

  slip(level, r, info, next) {
    const chip = (t, v) => (v ? `<span class="chip ${v < 0 ? 'bad' : ''}">${t}<b>${v < 0 ? '−' : '+'}${cash(Math.abs(v))}</b></span>` : '');
    this.show('slip', `<div class="paid-out"><div class="haul">${stars(r.stars)}<h2 class="big">${['Short load', 'Delivered', 'Good haul', 'Clean run!'][r.stars]}</h2><span class="bank">${pic('money')}<span id="sum">${cash(0)}</span></span>
      <div class="chips"><span class="chip">${pic(info.cargo.id)}${info.chute + info.yard}/${info.total}<b>+${cash(r.load)}</b></span>${r.heap >= 1 ? `<span class="chip">${Math.floor(r.heap)} at double pay</span>` : ''}${info.yard ? `<span class="chip">${info.yard} spilled, half pay</span>` : ''}${chip('Not a scratch', r.care)}${chip('Fast', r.quick)}${chip('Repairs', -r.repair)}${chip(`Crane ×${info.falls}`, -r.crane)}</div>
      ${next ? '<button class="go" data-do="next" data-first>Next road</button>' : ''}<div class="row"><button class="word" data-do="again" ${next ? '' : 'data-first'}>${ARROW.again}Again</button><button class="word" data-do="shop">Workshop</button><button class="word" data-do="home">${ARROW.out}Roads</button></div></div></div>`);
  }
  tally(v) { const s = $('sum'); if (s) s.textContent = cash(v); }
}
