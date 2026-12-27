/**
 * Is this a phone or a tablet: a finger for a pointer, and a small graphics chip that also has to stay cool?
 * Decided once, at the start. In development `?phone` pretends, and `?phone=0` pretends not.
 */
const ask = import.meta.env?.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('phone') : null;
export const PHONE = ask !== null ? ask !== '0' : typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** Full screen, turned sideways and held there. iPhones do not offer it to web pages; there the buttons for it stay hidden. */
const root = typeof document === 'undefined' ? null : document.documentElement;
export const canFill = () => !!root?.requestFullscreen && document.fullscreenEnabled;
export const filled = () => !!document.fullscreenElement;
export async function fill(on = true) {
  try {
    if (!on) return void (await document.exitFullscreen());
    if (!filled()) await root.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation?.lock?.('landscape');
  } catch { /* the browser said no: play on in the window */ }
}
let asked = false;
/** Once a visit, at the first tap, or as the first road starts if the browser refused that. Whoever leaves full screen after that is not dragged back. Never inside a game portal's frame, which has its own button. */
export function fillOnce() { if (asked || !PHONE || window.top !== window || !canFill()) return; asked = true; if (!filled()) fill().then(() => (asked = filled())); }
