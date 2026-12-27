/*
 * Every road is authored by hand from a handful of numbers. z is metres from the quarry.
 * hi is the name painted on the milestones out on the road; name is what the menus say.
 * zones change the ground itself; hazards are things standing or moving on it. ramps are long hills (grade: metres up for each metre of road),
 * turns are hairpins (dir: 1 into a gully, -1 round a spur) and fog hangs wherever it says.
 * Each road is one job: cargo is what it carries (src/sim/cargo.js). With tow it goes on a trailer, pulled by your truck if it can, or by the one named, lent for the trip.
 * pay is what a bed of boulders would earn there; dearer loads multiply it, so it does not rise from road to road, but what the trip pays does (tests/pay.mjs).
 */
import { hairpin } from './sim/shape.js';
import { truckById } from './sim/trucks.js';

const wide = (z, len = 14, amount = 1) => ({ type: 'wide-drop', z: z - len / 2, len, amount });
const bay = (z, len = 16, amount = 2.4) => ({ type: 'wide-wall', z: z - len / 2, len, amount });

/** The road without an end, as the menus know it. The road itself is made up afresh for every run, in src/sim/endless.js. */
export const ENDLESS = {
  id: 'endless', name: 'Endless', hi: 'अनंत', stones: 60, cargo: 'stones', pay: 7000, // here pay only tells what one load is worth against another
  tip: 'One life. Every milestone pays for what is still in the bed.',
};

/**
 * The driving lesson: a wide, short road that is not one of the ten. `places` says where its lessons are (src/lesson.js): the first bump, the parked truck,
 * and where the hill begins and ends. The holes are dug by hand, so they are where the lesson says.
 */
export const LESSON = {
  id: 'lesson', name: 'Driving lesson', hi: 'पहला दिन', theme: 'coast', pay: 0, par: 200, stones: 30, cargo: 'stones',
  tip: 'Nothing here can go wrong for long.',
  track: { seed: 11, length: 360, half: 3.5, bends: [[8, 150], [1, 62]], hills: [[1.4, 170]], rough: 0.7,
    holes: [[0, -1.2, 0.9], [4, 1.1, 0.95], [9, -0.6, 1], [13, 1.3, 0.9], [18, 0.2, 1.05], [23, -1.1, 0.95]].map(([z, u, r]) => ({ z: 112 + z, u, r, d: 0.15 })),
    ramps: [{ z: 206, len: 86, grade: -0.15 }], zones: [], places: { bumps: 112, truck: 172, hill: 212, end: 290 } },
  hazards: [{ type: 'parked', kind: 'tipper', z: 172, paint: 1, gap: 3.9 }],
  milestones: [],
};

export const LEVELS = [
  {
    id: 'quarry', name: 'Quarry Road', hi: 'खदान रोड', theme: 'coast', pay: 900, par: 85, stones: 60, cargo: 'stones',
    tip: 'Someone broke down on the ledge. Squeeze past on the outside.',
    track: { seed: 11, length: 300, half: 2.75, bends: [[11, 140], [2, 61]], hills: [[2, 170]], potholes: 4, rough: 0.8, zones: [] },
    hazards: [{ type: 'parked', kind: 'tanker', z: 175, paint: 2 }],
    milestones: [120],
  },
  {
    id: 'squeeze', name: 'The Squeeze', hi: 'तंग गली', theme: 'coast', pay: 1200, par: 125, stones: 62, cargo: 'melons',
    tip: 'Cracked slabs hold for about a second. Keep rolling or stay by the rock.',
    track: { seed: 23, length: 370, half: 2.55, side: -1, bends: [[14, 130], [2.4, 57]], hills: [[3, 160]], potholes: 6, rough: 1, zones: [{ type: 'slabs', z: 188, len: 9 }, { type: 'bank', z: 220, len: 24, amount: 0.7 }] },
    hazards: [{ type: 'parked', kind: 'tipper', z: 120, paint: 1 }, { type: 'parked', kind: 'bus', z: 268, paint: 3 }],
    milestones: [90, 160, 240],
  },
  {
    id: 'goats', name: 'Goat Bend', hi: 'बकरी मोड़', theme: 'coast', pay: 1500, par: 138, stones: 64, cargo: 'goats',
    tip: 'Press the horn. The goats know what it means, and so do drivers coming the other way.',
    track: { seed: 37, length: 430, half: 2.5, bends: [[17, 125], [2.6, 59]], hills: [[4, 170], [1, 52]], grade: 0.02, potholes: 8, rough: 1.1, zones: [bay(230, 20, 2.7), { type: 'slabs', z: 318, len: 7 } ] },
    hazards: [{ type: 'goats', z: 112, count: 5 }, { type: 'oncoming', kind: 'bus', from: 268, bay: 230, paint: 1 }, { type: 'parked', kind: 'auto', z: 352, paint: 0 }],
    milestones: [90, 165, 262, 335],
  },
  {
    id: 'mud', name: 'Red Mud', hi: 'लाल कीचड़', theme: 'monsoon', rain: 0.6, pay: 1300, par: 170, stones: 64, cargo: 'sofas', tow: 'hauler',
    tip: 'Mud grips the wheels and landslips tip you outwards. Slow is fast.',
    track: { seed: 41, length: 450, half: 2.6, side: -1, steep: 1.7, bends: [[15, 135], [2.6, 63]], hills: [[4, 150], [1, 58]], potholes: 7, rough: 1.15, zones: [{ type: 'mud', z: 78, len: 30 }, { type: 'stream', z: 158, len: 7 }, { type: 'slide', z: 214, len: 13 }, wide(220, 20, 0.8), { type: 'mud', z: 292, len: 26 } ] },
    hazards: [{ type: 'parked', kind: 'jeep', z: 122, paint: 1 }, { type: 'goats', z: 262, count: 3 }, { type: 'parked', kind: 'tipper', z: 352, paint: 3 }],
    milestones: [66, 140, 190, 280, 334],
  },
  {
    id: 'bridge', name: 'Plank Bridge', hi: 'लकड़ी का पुल', theme: 'monsoon', rain: 0.3, pay: 1400, par: 162, stones: 66, cargo: 'piano',
    tip: 'Two logs hold the bridge up. Keep your wheels on them.',
    track: { seed: 58, length: 460, half: 2.5, steep: 1.4, bends: [[16, 140], [2.4, 61]], hills: [[4, 180]], grade: -0.02, potholes: 8, rough: 1.15, zones: [{ type: 'bridge', z: 128, len: 12, weak: 0.3 }, { type: 'bank', z: 190, len: 26, amount: 0.8 }, bay(262, 20, 2.7), { type: 'slabs', z: 322, len: 9 }, { type: 'bridge', z: 372, len: 15, weak: 0.4 }], fog: [{ z: 168, len: 130 }] },
    hazards: [{ type: 'rockfall', z: 212, count: 6 }, { type: 'oncoming', kind: 'jeep', from: 300, bay: 262, paint: 0 }],
    milestones: [104, 158, 244, 344],
  },
  {
    id: 'night', name: 'Night Shift', hi: 'रात की पाली', theme: 'monsoon', night: true, rain: 1, pay: 2200, par: 160, stones: 68, cargo: 'sofas',
    tip: 'Watch for headlights on the rock face before you see the truck.',
    track: { seed: 66, length: 470, half: 2.5, side: -1, steep: 1.3, bends: [[17, 130], [2.6, 58]], hills: [[4, 160], [1, 50]], potholes: 9, rough: 1.2, zones: [{ type: 'stream', z: 92, len: 7 }, bay(176, 20, 2.7), { type: 'slabs', z: 236, len: 9 }, { type: 'slide', z: 292, len: 12 }, wide(298, 18, 0.7), bay(372, 20, 2.7)] },
    hazards: [{ type: 'oncoming', kind: 'tipper', from: 214, bay: 176, paint: 2 }, { type: 'oncoming', kind: 'bus', from: 410, bay: 372, paint: 2 }],
    milestones: [80, 200, 270, 330],
  },
  {
    id: 'shelf', name: 'Broken Shelf', hi: 'टूटा छज्जा', theme: 'gorge', pay: 2200, par: 178, stones: 68, cargo: 'melons', tow: 'euro',
    tip: 'The outside half of this road is only resting there.',
    track: { seed: 74, length: 480, half: 2.42, bends: [[18, 135], [2.7, 60]], hills: [[5, 170], [1.1, 55]], potholes: 9, rough: 1.25, zones: [{ type: 'slabs', z: 84, len: 11 }, { type: 'slabs', z: 196, len: 16 }, { type: 'bank', z: 244, len: 30, amount: 1 }, { type: 'slabs', z: 308, len: 9 }, { type: 'slabs', z: 396, len: 11 }] },
    hazards: [{ type: 'parked', kind: 'tanker', z: 142, paint: 1 }, { type: 'parked', kind: 'bus', z: 362, paint: 0 }],
    milestones: [72, 116, 178, 236, 292, 338],
  },
  {
    id: 'nala', name: 'Rockfall Gully', hi: 'पत्थर नाला', theme: 'gorge', pay: 5300, par: 378, stones: 70, cargo: 'stones',
    tip: 'Dust on the wall means stones are on their way. The water pushes you to the edge.',
    track: { seed: 83, length: 690, half: 2.45, side: -1, bends: [[18, 140], [2.8, 62]], hills: [[6, 190], [1.2, 57]], grade: 0.025, potholes: 9, rough: 1.3,
      ramps: [{ z: 134, len: 92, grade: 0.15 }, { z: 376, len: 54, grade: 0 }, { z: 432, len: 92, grade: -0.15 }], turns: [{ z: 332, dir: 1, r: 11 }],
      zones: [{ type: 'slide', z: 100, len: 14 }, wide(107, 20, 0.8), { type: 'loose', z: 164, len: 26 }, { type: 'bridge', z: 252, len: 16, weak: 0.45 }, { type: 'ford', z: 398, len: 14 }, wide(405, 14), bay(566, 20, 2.7), { type: 'slabs', z: 634, len: 9 }] },
    hazards: [{ type: 'rockfall', z: 72, count: 6 }, { type: 'rockfall', z: 240, count: 8 }, { type: 'oncoming', kind: 'tanker', from: 604, bay: 566, paint: 0 }, { type: 'rockfall', z: 616, count: 9 }],
    milestones: [60, 124, 234, 282, 384, 426, 536, 624],
  },
  {
    id: 'snow', name: 'Snow Line', hi: 'बर्फ़ रेखा', theme: 'snow', pay: 3400, par: 325, stones: 70, cargo: 'goats', tow: 'longnose',
    tip: 'Down the long hill in low range. Hot brakes stop nothing.',
    track: { seed: 92, length: 760, half: 2.45, bends: [[17, 145], [2.6, 66]], hills: [[6, 200], [1.2, 61]], grade: 0.03, potholes: 8, rough: 1.2,
      ramps: [{ z: 172, len: 98, grade: 0.165 }, { z: 500, len: 108, grade: -0.165 }], turns: [{ z: 430, dir: -1, r: 10.5 }], fog: [{ z: 340, len: 190 }],
      zones: [{ type: 'ice', z: 88, len: 20 }, { type: 'overhang', z: 284, len: 16 }, bay(326, 20, 2.7), { type: 'slabs', z: 482, len: 9 }, { type: 'ice', z: 632, len: 20 }, { type: 'bridge', z: 672, len: 14, weak: 0.4 }] },
    hazards: [{ type: 'parked', kind: 'tipper', z: 144, paint: 2 }, { type: 'oncoming', kind: 'bus', from: 364, bay: 326, paint: 3 }, { type: 'goats', z: 662, count: 4 }],
    milestones: [76, 124, 164, 274, 350, 380, 476, 619, 700],
  },
  {
    id: 'khatra', name: 'Danger Pass', hi: 'खतरा घाट', theme: 'gorge', pay: 3700, par: 456, stones: 72, cargo: 'piano',
    tip: 'Every driver here has a story about this road. Go and get yours.',
    track: { seed: 107, length: 1040, half: 2.4, side: -1, bends: [[19, 145], [3, 63]], hills: [[7, 210], [1.3, 58]], grade: 0.02, potholes: 10, rough: 1.35,
      ramps: [{ z: 158, len: 112, grade: 0.185 }, { z: 640, len: 122, grade: -0.185 }], turns: [{ z: 380, dir: -1, r: 10.2 }, { z: 822, dir: 1, r: 10.2 }], fog: [{ z: 330, len: 150 }, { z: 770, len: 170 }],
      zones: [{ type: 'slabs', z: 82, len: 9 }, { type: 'loose', z: 192, len: 28 }, { type: 'bridge', z: 450, len: 17, weak: 0.5 }, bay(530, 20, 2.7), { type: 'ford', z: 584, len: 15 }, wide(591.5, 15), { type: 'overhang', z: 612, len: 18 }, { type: 'slabs', z: 908, len: 14 }, { type: 'bank', z: 930, len: 18, amount: 1 }, { type: 'bridge', z: 966, len: 15, weak: 0.5 }] },
    hazards: [{ type: 'parked', kind: 'bus', z: 132, paint: 1 }, { type: 'rockfall', z: 288, count: 10 }, { type: 'oncoming', kind: 'tipper', from: 568, bay: 530, paint: 3 }, { type: 'goats', z: 632, count: 5 }, { type: 'parked', kind: 'tanker', z: 889, paint: 2 }],
    milestones: [70, 130, 276, 328, 430, 496, 576, 636, 768, 872, 936, 994],
  },
];

/** What goes out on this road when `truck` is yours: which truck, whether it pulls a trailer, and what is on board. */
export function jobOn(level, truck) {
  const able = !level.tow || !!truckById(truck).trailer;
  return { truck: able ? truckById(truck).id : level.tow, tow: !!level.tow, cargo: level.cargo, lent: !able };
}

/**
 * Bridges, passing bays and parked vehicles are placed by hand, then nudged (14 m, or 32 m for a bridge) to the straightest bit of
 * road nearby, so a squeeze is never also a hairpin.
 */
export function prepare(level, Track) {
  if (level.ready) return level;
  const t = new Track(level.track);
  const bend = (a, b) => {
    let k = 0;
    for (let z = a; z <= b; z += 1) k = Math.max(k, Math.abs(t.curvature(z)));
    return k;
  };
  const taken = [...level.track.zones.filter((q) => ['slabs', 'slide', 'stream', 'mud', 'ford', 'overhang', 'loose'].includes(q.type)), ...(level.track.ramps || [])].map((q) => ({ z: q.z + q.len / 2, half: q.len / 2 }));
  for (const q of level.track.turns || []) taken.push({ z: q.z, half: hairpin(q.r).half });
  const place = (z, half, reach = 14) => {
    let best = 0, score = 1e9;
    for (let d = -reach; d <= reach; d += 1) {
      if (z + d < 40 || z + d > t.yard0 - 26 || taken.some((q) => Math.abs(q.z - z - d) < q.half + half + 3)) continue;
      const s = bend(z + d - half - 5, z + d + half + 4) + Math.abs(d) * 0.0006;
      if (s < score) { score = s; best = d; }
    }
    taken.push({ z: z + best, half });
    return best;
  };
  const zones = level.track.zones.map((q) => ({ ...q })), hazards = level.hazards.map((h) => ({ ...h }));
  for (const q of zones) if (q.type === 'bridge') q.z += place(q.z + q.len / 2, q.len / 2 + 2, 32);
  for (const h of hazards) {
    if (h.type === 'oncoming') {
      const d = place(h.bay, 10), z = zones.find((q) => q.type === 'wide-wall' && Math.abs(q.z + q.len / 2 - h.bay) < 3);
      h.bay += d;
      h.from += d;
      if (z) z.z += d;
    } else if (h.type === 'parked') h.z += place(h.z, 7);
  }
  // milestones sit on clear road, a little way before whatever comes next
  const busy = [...taken, ...zones.filter((q) => q.type !== 'wide-wall' && q.type !== 'bridge').map((q) => ({ z: q.z + q.len / 2, half: q.len / 2 }))];
  const milestones = level.milestones.map((m) => {
    for (let d = 0; d < 40; d++) for (const s of [-1, 1]) if (!busy.some((q) => Math.abs(q.z - m - s * d) < q.half + 9)) return m + s * d;
    return m;
  });
  return Object.assign(level, { ready: true, hazards, milestones: [...new Set(milestones)].sort((a, b) => a - b), track: { ...level.track, zones } });
}
