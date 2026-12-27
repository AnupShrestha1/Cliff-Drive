/*
 * Fingers are blunter than buttons. A touch that lands just beside a control counts for the nearest one, so everything has a bigger
 * touch area than its picture, and two neighbours never fight over the ground between them. New buttons get this without asking.
 * Nothing here answers to a mouse.
 */
export const SLOP = 22; // how far beside a control a finger may land, in pixels
const CONTROL = 'button, #t-wheel, #turn';
const PRESS = '#touch, #panel, #shift'; // what is in here acts on the press itself; the rest waits for the finger to lift

/** From a point to a control: { x, y, w, h }, round or square. Nought when inside. */
export function gap(x, y, r) {
  if (r.round) return Math.max(0, Math.hypot(x - r.x - r.w / 2, y - r.y - r.h / 2) - r.w / 2);
  return Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h));
}
function box(el) {
  const r = el.getBoundingClientRect();
  if (el.id !== 't-wheel') return { x: r.left, y: r.top, w: r.width, h: r.height };
  const d = el.offsetWidth; // its box grows as it turns, the wheel does not
  return { x: r.left + (r.width - d) / 2, y: r.top + (r.height - d) / 2, w: d, h: d, round: true };
}
/** The control under the finger, or the nearest within reach. */
function aim(target, x, y) {
  const on = target.closest?.(CONTROL);
  if (on) return on;
  if (target.closest?.('#curtain')) return null;
  let best = null, near = SLOP;
  for (const el of document.querySelectorAll('button, #t-wheel')) {
    if (!el.getClientRects().length || el.closest('#turn, #curtain')) continue;
    const d = gap(x, y, box(el));
    if (d < near && getComputedStyle(el).visibility === 'visible') { near = d; best = el; }
  }
  return best;
}

export function bluntFingers() {
  let passing = false; // the press is being handed on
  addEventListener('pointerdown', (e) => {
    if (passing || e.pointerType !== 'touch') return;
    const el = aim(e.target, e.clientX, e.clientY);
    if (!el || el.contains(e.target) || !el.closest(PRESS)) return;
    e.stopPropagation(); // not a drag of the camera as well
    passing = true;
    try { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: e.pointerId, pointerType: 'touch', isPrimary: e.isPrimary, clientX: e.clientX, clientY: e.clientY, button: 0, buttons: 1 })); } finally { passing = false; }
  }, true);

  // Taps. Safari on an iPhone zooms in on a double tap, whatever the page says, unless the second one is refused; a refused tap makes no click, so we make it.
  // Nor does a tap while another finger is down, on GO say: browsers only click for a finger on its own.
  const down = new Map();
  let last = -1e9;
  addEventListener('touchstart', (e) => {
    const many = e.touches.length > 1;
    for (const t of e.changedTouches) down.set(t.identifier, { x: t.clientX, y: t.clientY, el: aim(t.target, t.clientX, t.clientY) });
    if (many) for (const from of down.values()) from.many = true;
  }, { capture: true, passive: true });
  addEventListener('touchcancel', (e) => { for (const t of e.changedTouches) down.delete(t.identifier); }, true);
  addEventListener('touchend', (e) => {
    const quick = e.timeStamp - last < 500;
    last = e.timeStamp;
    for (const t of e.changedTouches) {
      const from = down.get(t.identifier);
      down.delete(t.identifier);
      const el = from?.el, tap = from && Math.hypot(t.clientX - from.x, t.clientY - from.y) < 12, click = el && !el.closest(PRESS);
      if (click && el.contains(t.target) && !quick && !from.many) continue; // an ordinary tap: the browser makes the click
      if (!e.cancelable) continue; // the list was being scrolled
      e.preventDefault();
      if (click && tap && el.isConnected) el.click();
    }
  }, { capture: true, passive: false });
  for (const n of ['dblclick', 'gesturestart']) document.addEventListener(n, (e) => e.preventDefault(), { passive: false }); // and no pinching either
}
