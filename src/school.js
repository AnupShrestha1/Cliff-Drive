/* What the driving lesson (src/lesson.js) looks like: one line of words, the control it is about lit up, and the screens at either end. Styled by src/school.css. */
import { cash } from './save.js';
import { art } from './ui-art.js';
import { ARROW } from './signs.js';
import { PRIZE } from './lesson.js';

const $ = (id) => document.getElementById(id);
const PARTS = ['look', 'load', 'mirrors', 'switches', 'tip'];
const WHERE = { go: '#t-go', stop: '#t-stop', wheel: '#t-wheel', view: '#hud [data-do="view"]', load: '#count', mirrors: '.mirror', tip: '#t-tip [data-tip="1"]' };
const TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13l5.500 5.500L20 6"/></svg>';

export class School {
  constructor(ui) { this.ui = ui; this.el = $('teach'); this.lit = []; this.key = ''; }

  /** On and off the lesson road. While it is on, only the controls that have been taught are on the screen. */
  open(on) {
    document.body.classList.toggle('school', on);
    if (on) return;
    this.hide();
    for (const p of PARTS) document.body.classList.remove('has-' + p);
  }
  hide() { this.el.hidden = true; this.light(''); this.key = ''; this.good = 0; }

  /** `lesson.now()` every frame, and how far through it is. */
  frame(lesson, now) {
    for (const p of PARTS) document.body.classList.toggle('has-' + p, lesson.shown.has(p));
    if (this.good > performance.now()) return;
    const key = now ? now.words : '-';
    if (key !== this.key) {
      this.key = key;
      this.el.hidden = !now;
      this.el.className = '';
      if (now) this.el.innerHTML = `<b>${now.words}</b><i style="--n:${lesson.n / (lesson.steps.length - 1)}"></i>`;
    }
    this.light(now?.point);
  }
  /** That was right. */
  praise() { this.good = performance.now() + 850; this.key = ''; this.light(''); this.el.hidden = false; this.el.className = 'good'; this.el.innerHTML = `<b>${TICK}Good</b>`; }

  /** On a phone the switches live in a tray, and it may be shut. */
  get shut() { return !this.ui.trayOpen && getComputedStyle($('tray')).display !== 'none'; }
  /** Lights up the real control, wherever it is on this screen. On a phone the switches are in their tray, so first of all the button for that. */
  light(point) {
    let at = WHERE[point] || '';
    if (point === 'low') at = this.shut ? '#tray' : '#panel [data-sw="low"]';
    if (at === this.at) return;
    this.at = at;
    for (const e of this.lit) e.classList.remove('lit');
    this.lit = at ? [...document.querySelectorAll(at)] : [];
    for (const e of this.lit) e.classList.add('lit');
  }

  /** The eyes close for a moment while the truck is put back. */
  blink(shut) { $('blink').classList.toggle('shut', shut); return new Promise((r) => setTimeout(r, shut ? 260 : 0)); }

  /** The very first thing a new driver sees. */
  welcome() {
    this.ui.show('welcome', `<div class="home enter welcome"><img class="logo" src="${art('logo')}" alt="Cliff Drive">
      <div class="about"><h2 class="big">New driver?</h2><p class="facts"><span class="fact">Two minutes, and you are ready for the cliffs</span></p></div>
      <div class="act"><button class="word" data-do="skip">Skip</button><button class="go" data-do="lesson" data-first>Learn to drive</button></div></div>`);
  }
  /** `next`: the road to drive now. `prize`: only the first time. */
  passed(next, prize) {
    this.ui.show('passed', `<div class="paid-out passed"><div class="haul"><div class="plate-l" aria-hidden="true"><b>L</b></div><h2 class="big">You can drive!</h2>
      ${prize ? `<span class="bank"><img src="${art('money')}" alt="" draggable="false"><span id="sum">${cash(0)}</span></span>` : ''}
      <button class="go" data-do="next" data-first>Drive ${next}</button><div class="row"><button class="word" data-do="again">${ARROW.again}Again</button><button class="word" data-do="home">${ARROW.out}All roads</button></div></div></div>`);
    return prize ? PRIZE : 0;
  }
}
