import { PHONE } from '../device.js';

/*
 * How fine the picture is, by level, lightest first. `pixel`: at most this many dots for each point of the screen (phones have two or three).
 * `most`: and no more than this many in all, as every dot is work and some phones have far more points than others; but never coarser than level 1.
 * `shadow`: size of the shadow map, and `half` how far from the truck shadows reach. The rest goes into a road when it is built:
 * `sides`: rock is projected from the front as well as from the side, `thick`: how much grows, `soft`: leaves with smooth edges,
 * `rubble`: the stones by the road throw shadows.
 */
const COMPUTER = [
  { pixel: 1, shadow: 1024, half: 16, thick: 0.55 },
  { pixel: 1.35, shadow: 1536, half: 20, thick: 0.55 },
  { pixel: 1.75, shadow: 2048, half: 24, thick: 1, sides: true, rubble: true },
];
const POCKET = [
  { pixel: 1, shadow: 768, half: 15, thick: 0.55, sides: true, soft: true },
  { pixel: 1.3, shadow: 1024, half: 16, thick: 0.55, sides: true, soft: true },
  { pixel: 1.75, most: 1.4e6, shadow: 1024, half: 18, thick: 0.8, sides: true, soft: true, rubble: true },
  { pixel: 2.2, most: 1.9e6, shadow: 1536, half: 22, thick: 1, sides: true, soft: true, rubble: true },
];
export const PICTURES = PHONE ? POCKET : COMPUTER;
/** Where a game starts, and how far up a phone may go by itself: smooth comes before sharp, so the finest level is only for `?gfx`. */
export const START = PHONE ? 1 : 2, MOST = 2;
/** Dots for each point of a screen of `w` by `h` points that has `ratio` real ones. */
export const dots = (q, w, h, ratio) => { const { pixel, most } = PICTURES[q]; return Math.min(ratio, most ? Math.max(PICTURES[1].pixel, Math.min(pixel, Math.sqrt(most / (w * h)))) : pixel); };

/** `?gfx=0` to `3` holds a phone at one level, `?gfx` leaves the choice to the game; either way the level and the speed are shown. */
const ask = PHONE && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('gfx') : null;
export const SHOW = ask !== null;
export const FIXED = /^[0-3]$/.test(ask || '') ? +ask : null;

/**
 * Finds the best level a phone keeps up with. A screen shows a picture every 17 ms, or every 33 when the phone saves its battery, and nothing in
 * between, so a slow phone and a slow screen look alike until lighter levels have been tried: if even the lightest is no faster, it is the screen.
 * Down goes at any time. Up goes only in a `calm` moment (the menu, or behind the shutter), and never to a level that proved too much. That holds
 * for going back after a lighter level was no help, too: until then `back` is the level to return to.
 */
export class Pace {
  constructor({ level = START, top = PICTURES.length - 1, ceiling = top } = {}) {
    Object.assign(this, { top, ceiling: Math.min(top, ceiling), level: Math.min(level, top, ceiling), beat: 17, tried: null, back: null, good: 0, fails: {} });
    this.fresh();
  }
  fresh() { this.clock = this.sum = this.work = this.n = this.long = 0; }

  /** One picture: `ms` since the last one, of which the game itself was busy for `work`. Returns true if the level changed. */
  frame(ms, work = 0, calm = false) {
    this.long = ms > 120 ? this.long + 1 : 0;
    if (this.long && this.long < 6) return false; // one long picture is a hiccup; a row of them is a very slow phone
    ms = Math.min(ms, 250);
    this.clock += ms;
    if (this.clock < 400) return false; // the first ones after a change are never typical
    this.sum += ms; this.work += work; this.n++;
    if (this.clock < 2600) return false;
    const avg = this.sum / this.n, busy = this.work / this.n;
    this.fresh();
    if (calm && this.back !== null) return this.up();
    if (avg < this.beat * 0.8) this.beat = Math.max(17, avg); // no longer saving its battery
    if (avg <= this.beat * 1.24) {
      if (this.tried) this.found(); else if (!calm) this.good++; // the menu is light work and proves nothing
      return calm && this.up();
    }
    this.good = 0;
    this.tried ||= { avg, level: this.level };
    if (this.level > 0) { this.level--; return true; }
    const { tried } = this;
    this.tried = null;
    if (avg < tried.avg * 0.87) { this.beat = Math.max(this.beat, avg); this.ceiling = 0; this.back = null; return false; } // lighter did help, if not enough: this is all the phone can do
    this.beat = avg; // the screen's own pace, or the game's sums and not its picture: a lighter picture is no help
    if (busy > avg * 0.6) { this.ceiling = 0; this.back = null; return false; }
    if (tried.level > 0) this.back = tried.level;
    return calm && this.back !== null && this.up();
  }
  /** Lighter did help, so the level above was too much. It gets one more chance, as something else may have kept the phone busy. */
  found() { const q = this.level + 1; this.tried = null; if ((this.fails[q] = (this.fails[q] || 0) + 1) > 1) this.ceiling = this.level; }
  /** Back to where it was, or one level up if the last drive went well. No higher than it was while the phone saves its battery. */
  up() {
    if (this.back !== null) { this.level = this.back; this.back = null; this.good = 0; this.fresh(); return true; }
    if (this.good < 3 || this.tried || this.beat > 20 || this.level >= this.ceiling) return false;
    this.good = 0; this.level++; this.fresh();
    return true;
  }
}

const KEY = 'khatra-ghat-picture', WEEK = 6048e5;
/** What this phone managed last time. After a week it may try again: it may have been a hot day. */
export function remembered() { try { const q = JSON.parse(localStorage.getItem(KEY)); return q && Date.now() - q.at < WEEK ? { level: q.level, ceiling: q.ceiling } : {}; } catch { return {}; } }
export function remember({ level, back, ceiling, top }, at = Date.now()) {
  level = back ?? level;
  try { const q = JSON.parse(localStorage.getItem(KEY)); if (q && q.ceiling === ceiling && ceiling < top) at = q.at; localStorage.setItem(KEY, JSON.stringify({ level, ceiling, at })); } catch { /* a private window: it will find out again */ }
}
