import { LEVELS } from './levels.js';
import { save, store, rupees, UPGRADES } from './save.js';
import { PAINTS } from './view/truckview.js';
import { clamp } from './sim/noise.js';

const $ = (id) => document.getElementById(id);
const flower = '<svg viewBox="0 0 40 40"><g fill="#f08a12">' + Array.from({ length: 10 }, (_, i) => `<ellipse cx="20" cy="8.6" rx="5.4" ry="8" transform="rotate(${i * 36} 20 20)"/>`).join('') + '</g><g fill="#ffbe2e">' + Array.from({ length: 8 }, (_, i) => `<ellipse cx="20" cy="12.6" rx="4" ry="6" transform="rotate(${i * 45 + 14} 20 20)"/>`).join('') + '</g><circle cx="20" cy="20" r="4.4" fill="#c0501a"/></svg>';
const flowers = (n) => `<span class="flowers" aria-label="${n} of 3 marigolds">${[0, 1, 2].map((i) => (i < n ? flower : flower.replace('<svg', '<svg class="no"'))).join('')}</span>`;
const I = {
  rock: '<svg viewBox="0 0 32 32"><path d="M4 21 8 10l9-5 9 5 3 10-6 7H10z" fill="#6f675b" stroke="#17130e" stroke-width="2.4" stroke-linejoin="round"/><path d="m8 10 7 5 11-5M15 15l-5 12M15 15l8 12" fill="none" stroke="#17130e" stroke-width="1.7"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4.4v16H6zM13.6 4H18v16h-4.400z"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.6"/></svg>',
  horn: '<svg viewBox="0 0 32 32" fill="#fff6df"><path d="M3 13h5l15-8v22L8 19H3z"/><path d="M26 11q4 5 0 10" stroke="#fff6df" stroke-width="2.600" fill="none"/></svg>',
  truck: '<svg viewBox="0 0 30 22"><path d="M1 5h17v10H1zM19 7h6l4 5v3H19z" fill="currentColor"/><g fill="#17130e"><circle cx="6" cy="17" r="3.4"/><circle cx="13" cy="17" r="3.4"/><circle cx="24" cy="17" r="3.4"/></g></svg>',
};
const metres = (n) => (n >= 1000 ? (n / 1000).toFixed(1) + ' km' : Math.max(0, Math.round(n / 10) * 10) + ' m');

/** Everything drawn in HTML. The game tells it what to show; it tells the game what was pressed. */
export class UI {
  constructor(input, act) {
    this.input = input; this.act = act;
    this.screen = $('screen'); this.hud = $('hud'); this.touchEl = $('touch');
    this.screen.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) act(b.dataset.do, b.dataset.arg); });
    this.buildHud();
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.setTouch(true); }, true);
    addEventListener('keydown', () => this.setTouch(false), true);
    if (matchMedia('(pointer: coarse)').matches) this.setTouch(true);
  }

  curtain(show, name, tip, bar = false) {
    const c = $('curtain');
    if (show) { if (name) $('curtain-name').textContent = name; if (tip) $('curtain-tip').textContent = tip; c.querySelector('.load').classList.toggle('off', !bar); }
    c.classList.toggle('up', !show);
    return new Promise((r) => setTimeout(r, show ? 520 : 60));
  }
  loading(f) { $('bar').style.width = Math.round(f * 100) + '%'; }

  // ---------------------------------------------------------------- while driving
  buildHud() {
    const ticks = Array.from({ length: 9 }, (_, i) => { const a = (-215 + i * 31.25) * (Math.PI / 180), c = Math.cos(a), s = Math.sin(a); return `<path d="M${64 + c * 46} ${64 + s * 46}L${64 + c * 54} ${64 + s * 54}" stroke="#f6ecd4" stroke-width="2.6"/>${i % 2 === 0 ? `<text x="${64 + c * 35}" y="${68 + s * 35}" text-anchor="middle" font-size="13" font-weight="600" fill="#f6ecd4">${i * 5}</text>` : ''}`; }).join('');
    this.hud.innerHTML = `<div class="left"><div class="plate" id="count">${I.rock}<span><b>0</b><small>/0</small></span></div></div>
      <div id="way"><div class="line"></div></div>
      <div class="right"><button class="knob" data-do="view" title="Camera (C)" aria-label="Change camera">${I.eye}</button><button class="knob" data-do="pause" title="Pause (P)" aria-label="Pause">${I.pause}</button></div>
      <svg id="dial" viewBox="0 0 128 128" font-family="Barlow Condensed"><circle cx="64" cy="64" r="60" fill="#17130e" stroke="#f2a91c" stroke-width="4"/>${ticks}<text x="64" y="92" text-anchor="middle" font-size="26" font-weight="700" fill="#f5c518" id="gear">1</text><text x="64" y="107" text-anchor="middle" font-size="11.5" font-weight="600" fill="#cbbf9f">km/h</text><g id="needle"><path d="M64 67.500 112 64 64 60.500z" fill="#e2392c"/></g><circle cx="64" cy="64" r="6" fill="#f2a91c"/></svg>
      <div id="hint"></div>`;
    this.hud.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) this.act(b.dataset.do); });
    this.count = $('count'); this.needle = $('needle'); this.gearEl = $('gear'); this.hintEl = $('hint'); this.way = $('way');
    this.touchEl.innerHTML = `<svg id="t-wheel" viewBox="0 0 160 160" aria-label="Steering wheel"><g id="t-spin"><circle cx="80" cy="80" r="69" fill="none" stroke="#0e0c09" stroke-width="20"/><circle cx="80" cy="80" r="69" fill="none" stroke="#423b33" stroke-width="13"/><path d="M80 80 14 68M80 80l66-12M80 80v66" stroke="#2a2520" stroke-width="13" stroke-linecap="round"/><path d="M62 14h9M89 14h9" stroke="#c0261b" stroke-width="13"/><circle cx="80" cy="80" r="21" fill="#17130e" stroke="#f2a91c" stroke-width="4"/></g></svg>
      <button id="t-stop" aria-label="Brake and reverse">BRAKE</button><button id="t-go" aria-label="Accelerate">GO</button><button id="t-horn" aria-label="Horn">${I.horn}</button><div id="t-tip" hidden><button data-tip="1">TIP UP</button><button data-tip="-1">DOWN</button></div>`;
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
    const show = () => { $('t-spin').setAttribute('transform', `rotate(${(turn * 180) / Math.PI} 80 80)`); T.steer = Math.abs(turn) < 0.05 ? 0 : clamp(-turn / 1.75, -1, 1); };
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

  showHud(on, sim) {
    this.hud.hidden = !on;
    this.touchEl.hidden = !on || !this.touching;
    if (!on) { $('mirror').hidden = true; return; }
    this.shown = {};
    this.span = sim.track.yard0;
    this.way.querySelectorAll('.ms, .me').forEach((e) => e.remove());
    this.marks = sim.level.milestones.map((z) => { const m = document.createElement('div'); m.className = 'ms'; m.style.left = (z / this.span) * 100 + '%'; this.way.append(m); return { z, m }; });
    this.me = document.createElement('div'); this.me.className = 'me'; this.me.innerHTML = I.truck; this.way.append(this.me);
    $('dial').setAttribute('class', sim.track.side > 0 ? 'l' : 'r'); // the dial sits on the mountain side, the mirror on the other
    $('t-tip').hidden = true;
  }

  frame(sim) {
    const s = this.shown, on = sim.load.inBed, tipped = sim.atYard && sim.load.chute + sim.load.yard > 0, have = tipped ? 'c' + sim.load.chute : on;
    if (s.have !== have || s.total !== sim.total) { const b = this.count.querySelector('b'); b.textContent = tipped ? sim.load.chute : on; this.count.querySelector('small').textContent = '/' + sim.total; s.have = have; s.total = sim.total; }
    const v = Math.abs(sim.truck.speed) * 3.6, a = -215 + Math.min(42, v) * 6.25;
    this.needle.setAttribute('transform', `rotate(${a.toFixed(1)} 64 64)`);
    const g = sim.truck.gear < 0 ? 'R' : String(sim.truck.gear);
    if (g !== s.gear) this.gearEl.textContent = s.gear = g;
    this.me.style.left = clamp(sim.truck.pos.z / this.span, 0, 1) * 100 + '%';
    for (const m of this.marks) { const d = sim.progress >= m.z; if (m.d !== d) { m.d = d; m.m.classList.toggle('done', d); } }
    if (s.yard !== sim.atYard) { s.yard = sim.atYard; $('t-tip').hidden = !sim.atYard; }
  }
  lose() { this.count.classList.remove('lose'); void this.count.offsetWidth; this.count.classList.add('lose'); }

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

  /** Where the wing mirror's glass goes, in screen pixels. */
  mirrorBox(show, side) {
    const el = $('mirror');
    if (el.hidden !== !show) el.hidden = !show;
    if (!show) return null;
    const W = innerWidth, H = innerHeight, tall = H > W, h = Math.round(clamp(H * (tall ? 0.17 : 0.34), 104, 300)), w = Math.round(h * 0.68), pad = this.touching ? 14 : 24;
    const x = side > 0 ? W - w - pad - 9 : pad + 9, y = Math.round(this.touching ? 78 : H * 0.17 + 30);
    const key = [x, y, w, h].join();
    if (this.mk !== key) { this.mk = key; Object.assign(el.style, { left: x - 9 + 'px', top: y - 9 + 'px', width: w + 18 + 'px', height: h + 18 + 'px' }); }
    return { x, y, w, h };
  }

  // ---------------------------------------------------------------- screens
  clear() { this.screen.replaceChildren(); this.name = null; }
  show(name, html) { this.name = name; this.screen.innerHTML = html; this.screen.querySelector('[data-first]')?.focus({ preventScroll: true }); }

  home(sel) {
    const l = LEVELS[sel], shut = sel >= save.open;
    this.show('home', `<div class="home"><header><h1 class="sign">खतरा घाट<small>KHATRA GHAT</small></h1></header>
      <div class="purse"><span class="plate">${rupees(save.money)}</span><button class="knob" data-do="sound" aria-label="Sound" title="Sound">${this.speaker()}</button></div>
      <div class="about"><h2>${l.hi}<span>${l.name}</span></h2><p class="facts">${metres(l.track.length - 40)} · ${l.stones} boulders · pays ${rupees(l.pay)}${save.stars[l.id] ? ' ' + flowers(save.stars[l.id]) : ''}</p><p>${shut ? 'Deliver on the road before this one to open it.' : l.tip}</p></div>
      <div class="act"><button class="word" data-do="shop">Workshop</button><button class="go" data-do="drive" data-first ${shut ? 'hidden' : ''}>चलो!<small>Drive</small></button></div>
      <nav class="stones" aria-label="Roads">${LEVELS.map((q, i) => `<button class="ms-btn ${i === sel ? 'on' : ''} ${i >= save.open ? 'shut' : ''}" data-do="pick" data-arg="${i}" aria-label="${q.name}${i >= save.open ? ', closed' : ''}"><b>${i + 1}</b><span>${q.hi}</span>${i < save.open ? flowers(save.stars[q.id] || 0) : ''}</button>`).join('')}</nav></div>`);
    this.screen.querySelector('.ms-btn.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }
  speaker() { return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M3 9.500h4L12 5v14l-5-4.500H3z" fill="currentColor"/>${save.sound ? '<path d="M15.500 9q2.500 3 0 6M18.500 6.500q4.500 5.500 0 11" stroke-linecap="round"/>' : '<path d="m16 9 6 6m0-6-6 6" stroke-linecap="round"/>'}</svg>`; }

  shop() {
    this.show('shop', `<div class="shop"><header><h1 class="sign">मिस्त्री<small>WORKSHOP</small></h1></header>
      <div class="purse home" style="inset:auto;background:none;position:absolute;right:var(--pad);top:var(--top)"><span class="plate">${rupees(save.money)}</span> <button class="word" data-do="home" data-first>Done</button></div>
      <div class="tins">${PAINTS.map((p, i) => { const own = save.paints.includes(i); return `<button class="tin ${save.paint === i ? 'on' : ''}" data-do="paint" data-arg="${i}" aria-label="${p.name} paint"><span>${p.name}</span>${own ? '' : `<small>${rupees(p.cost)}</small>`}<i style="--a:${p.cab || '#e8902a'};--b:${p.body || '#1b7a72'}"></i></button>`; }).join('')}</div>
      <div class="wire">${UPGRADES.map((u) => { const n = save.up[u.id], full = n >= 3, c = u.cost[n]; return `<button class="tag ${full ? 'full' : save.money < c ? 'poor' : ''}" data-do="buy" data-arg="${u.id}"><b>${u.name}</b><span>${u.note}</span><span class="pips" aria-label="${n} of 3 fitted">${'●'.repeat(n)}${'○'.repeat(3 - n)}</span><strong>${full ? 'Fitted' : rupees(c)}</strong></button>`; }).join('')}</div></div>`);
  }

  pause() {
    const f = (k, label) => `<button class="word ${save[k] ? '' : 'off'}" data-do="${k}" aria-pressed="${save[k]}">${label}</button>`;
    this.show('pause', `<div class="board"><h2>CHAI BREAK</h2><div class="rows"><button class="word" data-do="resume" data-first>Keep driving</button><button class="word plain" data-do="rescue">Back to last milestone</button><button class="word plain" data-do="again">Restart this road</button><button class="word plain" data-do="home">All roads</button></div>
      <div class="flip">${f('sound', 'Sound')}${f('music', 'Radio')}${f('mirror', 'Mirror')}</div>
      <div class="keys"><kbd>W</kbd><span>Accelerate</span><kbd>S</kbd><span>Brake, reverse</span><kbd>A D</kbd><span>Steer</span><kbd>Space</kbd><span>Handbrake</span><kbd>E Q</kbd><span>Tip bed up, down</span><kbd>H</kbd><span>Horn</span><kbd>C</kbd><span>Camera</span><kbd>R</kbd><span>Last milestone</span><kbd>L</kbd><span>Lights</span><kbd>M</kbd><span>Mirror</span></div></div>`);
  }

  gone(sim, from) {
    const lines = ['The crane driver knows you by name.', 'The boulders arrived. Just not here.', 'That was the scenic route.', 'The goats saw everything.', 'The mountain wins this one.'];
    this.show('gone', `<div class="gone"><h2>गया!</h2><p>${lines[save.falls % lines.length]}</p><div class="row"><button class="go" data-do="retry" data-first>फिर से<small>${from > 10 ? 'From the last milestone' : 'From the quarry'}</small></button><button class="word plain" data-do="home">All roads</button></div></div>`);
  }

  slip(level, r, info, next) {
    const row = (t, v) => (v ? `<dt>${t}</dt><dd class="${v < 0 ? 'bad' : ''}">${v < 0 ? '−' : ''}${rupees(Math.abs(v))}</dd>` : '');
    const half = info.yard ? `<dt>${info.yard} left on the yard floor</dt><dd>half pay</dd>` : '';
    this.show('slip', `<div class="slipwrap"><div class="slip"><h2>WEIGHBRIDGE SLIP<small>तौल पर्ची · ${level.hi}</small></h2>${r.stars === 3 ? '<div class="stamp">OK<br>TESTED</div>' : r.stars === 0 ? '<div class="stamp">SHORT<br>LOAD</div>' : ''}
      ${flowers(r.stars)}<dl><dt>${info.chute + info.yard} of ${info.total} boulders delivered</dt><dd>${rupees(r.load)}</dd>${half}${row('Not a scratch', r.care)}${row('Before time', r.quick)}${row('Panel beating', -r.repair)}${row(`Crane, ${info.falls} ${info.falls === 1 ? 'fall' : 'falls'}`, -r.crane)}<dt class="sum">In hand</dt><dd class="sum" id="sum">${rupees(0)}</dd></dl>
      <div class="row">${next ? '<button class="word main" data-do="next" data-first>Next road</button>' : ''}<button class="word plain" data-do="again" ${next ? '' : 'data-first'}>Drive it again</button><button class="word" data-do="shop">Workshop</button><button class="word plain" data-do="home">All roads</button></div></div></div>`);
  }
  tally(v) { const s = $('sum'); if (s) s.textContent = rupees(v); }
}
