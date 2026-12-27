import { smooth, lerp } from './noise.js';
import { turnZones } from './shape.js';

/*
 * Decides what stands on each 100 m of an endless road. Whatever it draws must be passable by a careful driver in any truck:
 * clear road between things, never the same twice running, and nothing that needs a run-up where there is none.
 */
export const LEG = 100;
const CLEAR = 8, APART = 14; // metres free on both sides of a milestone, and free between two things
const DROP_WIDE = 20; // the ledge beside a landslip is wider for this long

/** How far into its worst the road is, 0 to 1. */
export const hardness = (z) => smooth(0, 1500, z);

const ODDS = { slabs: 3, parked: 3, bank: 2, goats: 2, rockfall: 2, slide: 2, bridge: 2.4, oncoming: 2.4, stream: 1.2, mud: 3.5, ice: 3.5, overhang: 2.2, ford: 2, loose: 6 };
const WHOLE = ['bridge', 'oncoming']; // these need a leg to themselves
const ONLY = { mud: ['monsoon'], ice: ['snow'], stream: ['coast', 'monsoon', 'gorge'] };
const KINDS = ['jeep', 'auto', 'tanker', 'tipper', 'bus'];

/**
 * @param n the leg, from 100n to 100n + 100
 * @param rand random numbers for this leg alone
 * @param ctx { theme, last: the kind of thing last met, piece: the climb, descent or hairpin this leg belongs to, gradeOver(a, b), bendOver(a, b): the steepest and the tightest between two places, climbOver(a, b): the gentlest climb between them, bridgeFits(zone) }
 */
export function planLeg(n, rand, { theme, last, piece, gradeOver, bendOver, climbOver, bridgeFits }) {
  const z0 = n * LEG, h = hardness(z0), leg = { n, milestone: n ? z0 : null, zones: [], hazards: [], last, piece: piece || null };
  if (!n) return leg;
  if (piece?.type === 'hairpin') { leg.zones.push(...turnZones(piece)); leg.last = 'hairpin'; return leg; } // that is quite enough
  const span = (a, b) => a + rand() * (b - a), whole = (a, b) => Math.floor(span(a, b + 1));
  const vehicle = () => ({ kind: KINDS[whole(0, KINDS.length - 1)], paint: whole(0, 3) });
  /** Somewhere in [a, b] for something `len` long; of a few tries, the one where `bad` is least, and none at all if that is still over `most`. */
  const spot = (a, b, len, bad = () => 0, most = Infinity) => {
    let best = null, least = Infinity;
    for (let i = 0; i < 8; i++) { const z = span(a, b - len), s = bad(z, z + len); if (s < least) { least = s; best = z; } }
    return least <= most ? best : null;
  };

  // each tries to stand between a and b, and says whether it could
  const make = {
    slabs(a, b) { const len = span(7, lerp(9, 16, h)); leg.zones.push({ type: 'slabs', z: spot(a, b, len), len }); return true; },
    bank(a, b) { const len = span(16, 28); leg.zones.push({ type: 'bank', z: spot(a, b, len), len, amount: lerp(0.5, 1, rand() * (0.4 + 0.6 * h)) }); return true; },
    stream(a, b) { leg.zones.push({ type: 'stream', z: spot(a, b, 8), len: 8 }); return true; },
    overhang(a, b) { const len = span(13, 20), z = spot(a, b, len, bendOver, 1 / 16); if (z === null) return false; leg.zones.push({ type: 'overhang', z, len }); return true; },
    ford(a, b) { // the water pushes, so there is room beside it, and it lies where the road is level and nearly straight
      const len = span(13, 17), z = spot(a, b, len, (p, q) => Math.max(gradeOver(p, q) * 0.8, bendOver(p, q) * 0.7), 0.04);
      if (z === null) return false;
      leg.zones.push({ type: 'ford', z, len }, { type: 'wide-drop', z, len, amount: 1 });
      return true;
    },
    loose(a, b) { // only where it is steep enough to matter
      const len = span(18, 28), z = spot(a, b, len, (p, q) => -climbOver(p, q), -0.12);
      if (z === null) return false;
      leg.zones.push({ type: 'loose', z, len });
      return true;
    },
    slide(a, b) { // it leans the truck towards the drop, and so would a bend
      const len = span(11, 14), z = spot(a, b, DROP_WIDE, bendOver, 1 / 30);
      if (z === null) return false;
      leg.zones.push({ type: 'slide', z: z + (DROP_WIDE - len) / 2, len }, { type: 'wide-drop', z, len: DROP_WIDE, amount: 0.8 });
      return true;
    },
    mud: (a, b) => slippery('mud', a, b),
    ice: (a, b) => slippery('ice', a, b),
    goats(a, b) { leg.hazards.push({ type: 'goats', z: spot(a, b, 9) + 3, count: whole(3, 5) }); return true; },
    rockfall(a, b) { leg.hazards.push({ type: 'rockfall', z: spot(a, b, 12) + 6, count: whole(5, 7 + Math.round(3 * h)) }); return true; },
    parked(a, b) { // a squeeze is never also a hairpin, nor just behind one
      const z = spot(Math.max(a, z0 + 14), Math.min(b, z0 + 86), 16, (p, q) => bendOver(p - 6, q + 2), 1 / 30);
      if (z === null) return false;
      leg.hazards.push({ type: 'parked', ...vehicle(), z: z + 8 });
      return true;
    },
    oncoming() { const bay = spot(z0 + 10, z0 + 44, 20, bendOver) + 10; leg.zones.push({ type: 'wide-wall', z: bay - 10, len: 20, amount: 2.7 }); leg.hazards.push({ type: 'oncoming', ...vehicle(), bay, from: bay + 38 }); return true; },
    bridge() {
      for (let i = 0; i < 6; i++) { const q = { type: 'bridge', z: Math.round(span(z0 + 40, z0 + 74)), len: whole(12, 17), weak: lerp(0.25, 0.5, h) }; if (bridgeFits(q)) return leg.zones.push(q), true; }
      return false;
    },
  };
  const slippery = (type, a, b) => { const len = span(16, 28), z = spot(a, b, len, gradeOver, 0.049); if (z === null) return false; leg.zones.push({ type, z, len }); return true; };

  const place = (a, b, but) => {
    const left = Object.keys(ODDS).filter((k) => k !== leg.last && !but.includes(k) && (!ONLY[k] || ONLY[k].includes(theme)));
    while (left.length) {
      const odds = (k) => ODDS[k] * (!piece && WHOLE.includes(k) ? 3 : 1); // only a leg without a hill or a hairpin has room for these, so there they come more often
      let t = rand() * left.reduce((s, k) => s + odds(k), 0), i = 0;
      while (i < left.length - 1 && (t -= odds(left[i])) > 0) i++;
      const [kind] = left.splice(i, 1);
      if (make[kind](a, b)) return (leg.last = kind);
    }
  };
  const a = z0 + CLEAR, b = z0 + LEG - CLEAR, mid = z0 + LEG / 2, two = rand() < h;
  const wet = piece?.type === 'level' && [rand() < 0.65 ? 'ford' : { monsoon: 'mud', snow: 'ice' }[theme] || 'ford'].find((k) => k !== leg.last && make[k](a, two ? mid - APART / 2 : b)); // what a level stretch is there for
  const first = wet ? (leg.last = wet) : place(a, two ? mid - APART / 2 : b, n < 3 || piece ? WHOLE : []); // the first two legs ask for one small thing each
  if (two && !WHOLE.includes(first)) place(mid + APART / 2, b, WHOLE);
  return leg;
}
