/** The controls you see on the glass are small pictures (public/ui, made in assets-src/controls). */
export const art = (n) => `${import.meta.env.BASE_URL}ui/${n}.webp`;
/** A photograph of a road: the whole picture, or a small one for the strip on the home screen. */
const LENT = { endless: 'mud', lesson: 'quarry' }; // a road that is new every time cannot have its picture taken
export const photo = (id, small) => new URL(`${import.meta.env.BASE_URL}roads/${LENT[id] || id}${small ? '_s' : ''}.webp`, document.baseURI).href;
/** Where the glass is in the mirror picture, in thousandths of the glass's own width and height: how far the housing sticks out on each side. */
export const MIRROR = { w: 720, h: 1104, glass: [72, 110, 480, 720] }; // same numbers as assets-src/controls/mirror.json
const ready = []; // fetched at once, or the first screens come up with bare buttons and no mirror housings
export function dressPage() {
  const s = document.documentElement.style;
  for (const n of ['pedal_go', 'pedal_brake', 'horn', 'rocker_off', 'rocker_on', 'rocker_red', 'button', 'gauge', 'tip_up', 'tip_down', 'boulder', 'truck', 'btn_go', 'btn_dark', 'btn_red', 'star', 'star_no']) s.setProperty('--' + n.replace('_', '-'), `url("${new URL(art(n), document.baseURI)}")`);
  for (const n of ['mirror', 'rocker_on', 'rocker_off', 'rocker_red', 'pedal_go', 'pedal_brake', 'horn', 'tip_up', 'tip_down', 'btn_go', 'btn_dark', 'btn_red', 'star', 'star_no']) { const i = new Image(); i.src = art(n); ready.push(i); }
}
