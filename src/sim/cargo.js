/*
 * What a truck can carry. Which road carries what is in src/levels.js. Boulders are the everyday load; the others pay more and each misbehaves in its own way.
 *   pay    how much a full load is worth, against a full load of boulders (a piano has no heap to pay double, so its number is higher)
 *   pair   what each is worth when a trailer brings two, against one on its own: a trailer is not twice the work
 *   size   half width, height and length of one piece, metres (round ones: smallest and largest radius)
 *   grip   friction on the move: [resting in the bed, up on the heap]
 *   roll   how hard the round ones are to set rolling
 *   hop    how high a bump throws the heap, boulders = 1
 */
export const CARGO = [
  {
    id: 'stones', one: 'boulder', many: 'boulders', name: 'Boulders', pay: 1, hop: 1,
    note: 'Honest rocks. They bounce.',
    tip: 'Every boulder you deliver is worth money. The ones on the heap pay double.',
    count: (n, load) => Math.round(n * load),
    gone: 'Boulder overboard', spree: ['Avalanche!', 'The road behind you is now a quarry'],
    oops: ['Butterfingers', 'That one had your lunch money in it', 'Somebody downhill just got a free rock', 'The goats will want to talk about this', 'It was looking at you when it left', 'Gravity sends its thanks'],
    over: 'The boulders arrived. Just not here.',
  },
  {
    id: 'melons', one: 'watermelon', many: 'watermelons', name: 'Watermelons', pay: 1.2, hop: 0.7, ball: true,
    note: 'They roll, and they only fall once.',
    tip: 'Watermelons roll. Slow down before the bend, not in it.',
    count: (n, load) => Math.round(n * 0.9 * load), size: [0.3, 0.37], mass: 62, grip: [0.7, 0.7], roll: 5,
    gone: 'Splat', spree: ['Fruit salad!', 'Someone fetch a very long spoon'],
    oops: ['Five a day, all at once', 'The ants have called a meeting', 'Smooth road? Smoothie road', 'That was the ripe one', 'Seeds for next year, then'],
    over: 'It is mostly juice now.',
  },
  {
    id: 'goats', one: 'goat', many: 'goats', name: 'Goats', pay: 1.35, hop: 1.1, upright: true,
    note: 'They jump when you honk. Parachutes included.',
    tip: 'Goats get restless when you hurry, and they jump when you honk.',
    count: (n, load) => Math.round(n * 0.38 * load), size: [0.2, 0.4, 0.37], gap: [0.24, 0.05, 0.16], mass: 95, grip: [0.6, 0.35],
    gone: 'Goat overboard', spree: ['Mass resignation!', 'They have formed a union'],
    oops: ['It had an appointment', 'It says it was pushed', 'It prefers to walk', 'It has done this before', 'It left without signing out'],
    over: 'All goats are fine. They packed parachutes.',
  },
  {
    id: 'sofas', one: 'sofa', many: 'sofas', name: 'Sofas', pay: 1.5, hop: 0.7,
    note: 'Piled high, and they slide for miles.',
    tip: 'Nothing holds the top row of sofas. Take the bumps gently.',
    count: (n, load) => Math.round(10 * load), size: [0.92, 0.42, 0.42], gap: [0, 0.02, 0.02], mass: 300, grip: [0.6, 0.7], // close enough for five in a short bed: a third layer never stays on
    deck: 0.76, // the straw lifts the upper row clear of the side boards
    gone: 'Sofa on the loose', spree: ['Living room!', 'The road is now fully furnished'],
    oops: ['It is overtaking you', 'It had the remote in it', 'Free seating with a view', 'That one was a sofa bed'],
    over: 'At least everyone had somewhere to sit.',
  },
  {
    id: 'piano', one: 'piano', many: 'pianos', name: 'Grand piano', pay: 2.8, pair: 0.75, hop: 1.05,
    note: 'All or nothing. Please do not drop it.',
    tip: 'The piano is on wheels. Smooth on the wheel, soft on the brakes.',
    count: (n, load) => Math.ceil(load), size: [0.74, 0.5, 0.86], gap: [0, 0, 0.3], mass: 620, grip: [0.2, 0.2], // it is on castors, but must hold on the steepest climb (0.185)
    deck: 0.05, // it rides on straw bales, this far below the top of the side boards
    gone: 'Piano down', spree: ['Encore!', 'That was both of them'],
    oops: ['In B flat. Very flat', 'It ended on a low note', 'The concert is cancelled', 'That was the loud pedal'],
    over: 'The last note was held for a very long time.',
  },
];
export const cargoById = (id) => CARGO.find((c) => c.id === id) || CARGO[0];
/** How many pieces make a full load on this road, `load` being how much more a trailer takes. */
export const fullLoad = (level, id, load = 1) => cargoById(id).count(level.stones ?? 34, load);

/** Where each piece of a boxy load starts, in rows and layers from the headboard back. x, y above the floor, z. */
export function stack(cargo, n, B, floor = 0) {
  // a single piece goes towards the tailgate, where it can be seen past the cab
  const [hx, hy, hz] = cargo.size, [gx, gy, gz] = cargo.gap, long = B.z1 - B.z0, w = hx * 2 + gx, d = hz * 2 + gz;
  const across = Math.max(1, Math.floor((B.x * 2 - 0.04 + gx) / w)), rows = Math.max(1, Math.min(n, Math.floor((long - 0.1 + gz) / d))), per = across * rows, out = [];
  const layers = Math.ceil(n / per), pitch = rows > 1 ? Math.min(d * 1.18, (long - 0.12 - hz * 2) / (rows - 1)) : 0;
  for (let i = 0; i < n; i++) {
    const layer = Math.floor(i / per), k = i % per, left = Math.min(per, n - layer * per), full = Math.ceil(left / across), row = Math.floor(k / across), col = k % across;
    // a short top layer sits in the middle, over the joints of the one below
    const inRow = Math.min(across, left - row * across);
    out.push({ x: (col - (inRow - 1) / 2) * w, y: floor + hy + 0.02 + layer * (hy * 2 + gy), z: (B.z0 + B.z1) / 2 - (n === 1 ? long * 0.16 : 0) + ((full - 1) / 2 - row) * pitch, layer, layers });
  }
  return out;
}
