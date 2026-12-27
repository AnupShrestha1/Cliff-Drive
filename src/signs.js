/*
 * Road signs, drawn as SVG. Every road in the game has its own hazard sign, the way a mountain road would.
 * Glyphs are centred on 0,0 and stay inside about 26 units each way.
 */
const line = (d, w = 5) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const flake = [0, 60, 120].map((a) => `<g transform="rotate(${a})">${line('M0-23V23M-7-20 0-13 7-20M-7 20 0 13 7 20', 3.6)}</g>`).join('');
const GLYPH = {
  quarry: '<path d="M-25 17-20 3-9-1 0 8 0 17zM-10-5-6-16 6-19 14-11 12-2 1 5zM4 17 6 6 15 1 25 9 24 17z"/>',
  squeeze: line('M-17 23V8L-7-5V-23M17 23V8L7-5V-23', 6),
  goats: `<path d="M-21-2Q-21-8-14-8H3L10-18H16L24-11 22-7 15-6 11 4V21H6V9H-10V21H-15V6L-20 9z"/>${line('M12-18Q9-26 1-25', 3.2)}`,
  mud: `<path d="M-12-6V-17Q-12-22-7-22H7Q12-22 12-17V-6z"/>${line('M-8 0C-17 7 1 13-8 22M8 0C-1 7 17 13 8 22', 4.4)}`,
  bridge: line('M-25 5H25', 5) + line('M-15-17V19M15-17V19', 4.4) + line('M-25-7-15-15Q0 6 15-15L25-7', 3) + line('M-6 5V-3M0 5V-1M6 5V-3', 2.4),
  night: '<path d="M4-22A22 22 0 1 0 22 9 18 18 0 0 1 4-22zM15-17l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>',
  shelf: '<path d="M-26-6H-4L-9 2-3 8-9 21H-26zM26-1H6L10 6 5 12 9 21H26z"/><path d="M-1 12 4 17 0 23-5 19z"/>',
  nala: '<path d="M-26 22V-18L-17-15-12 0 0 8 5 22zM-6-18 1-21 6-15 2-9-5-11zM8-4 16-7 21 0 16 6 9 4zM12 14 19 11 25 17 22 22H12z"/>',
  snow: flake,
  khatra: '<path d="M-6-25H6L3 6H-3z"/><circle cy="16" r="5.6"/>',
  endless: line('M0 0C-6-11-23-13-23 0S-6 11 0 0 23-13 23 0 6 11 0 0', 6.4),
  lesson: line('M-11-20V18H14', 9),
  fall: '<path d="M-26 24V2H-8L-11 10-6 15-9 24z"/><g transform="translate(6 -4) rotate(42)"><path d="M-15-12H4V3H-15zM6-7H13L17-1V3H6z"/><circle cx="-10" cy="6" r="4"/><circle cx="-1" cy="6" r="4"/><circle cx="12" cy="6" r="4"/></g>',
};
const plate = (fill, edge, inside) => `<svg class="hazard" viewBox="0 0 100 100" aria-hidden="true"><rect x="16" y="16" width="68" height="68" rx="8" transform="rotate(45 50 50)" fill="${fill}"/><rect x="20.500" y="20.500" width="59" height="59" rx="5" transform="rotate(45 50 50)" fill="none" stroke="${edge}" stroke-width="3.600"/>${inside}</svg>`;
/** The yellow diamond for a road, or `fall` for a truck going over the edge. */
export const hazard = (id) => plate('#ffc629', '#191c1a', `<g transform="translate(50 50)" fill="currentColor" color="#191c1a">${GLYPH[id] || GLYPH.khatra}</g>`);

const arrow = (d) => `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="4.400" stroke-linecap="square" aria-hidden="true">${d}</svg>`;
/** Little pictures for the smaller buttons. */
export const ARROW = {
  on: arrow('<path d="M16 28V6M7 14l9-9 9 9"/>'),
  back: arrow('<path d="M22 28V13a6.500 6.500 0 0 0-13 0v12M3 19l6 7 6-7"/>'),
  again: arrow('<path d="M26 16a10 10 0 1 1-4-8M22 2v7h-7"/>'),
  keys: arrow('<path d="M3 9h26v14H3zM8 14h.1M13 14h.1M19 14h.1M24 14h.1M10 19h12"/>'),
  out: arrow('<path d="M28 16H6M14 7l-9 9 9 9"/>'),
};
