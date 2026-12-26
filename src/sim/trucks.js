/*
 * Every truck you can drive, in numbers. The physics and the Blender models are both built from these,
 * so a change here means rebuilding the model too (see assets-src/trucks/README.md).
 * Axes: +z forward, +y up, +x the truck's left, origin on the ground. Metres and kilograms.
 * Optional: load (how much of a normal load it takes), R (tyre radius), lock (how far the wheels turn), final (gearing), grip, electric.
 */
const pair = (name, x, z, rest) => [{ name: name + 'L', x, z, ...rest }, { name: name + 'R', x: -x, z, ...rest }];
const steer = { steer: 1, drive: 0, k: 2.3e5, c: 1.9e4, w: 0.11 };
const dual = { steer: 0, drive: 1, k: 3.9e5, c: 2.3e4, w: 0.27 };

export const TRUCKS = [
  {
    id: 'tipper', name: 'Hill Tipper', model: 'truck', cost: 0,
    note: 'Ten tyres, honest brakes. Good at everything, best at nothing.',
    mass: 9000, com: [0, 1.02, 0.5], inertia: [46000, 47000, 11500], power: 1, brake: 1,
    front: 3.95, back: -3.8,
    hinge: [1.15, -3.35], bed: { z0: -3.7, z1: 1.3, x: 1.13, y0: 1.35, y1: 2.45 },
    wheels: [...pair('F', 1.02, 2.6, steer), ...pair('R1', 0.92, -1.28, dual), ...pair('R2', 0.92, -2.65, dual)],
    parts: { frame: [0.5, 0.2, 3.6, 0.92, 0], cab: [1.2, 0.95, 1.05, 1.95, 2.85], nose: [1.2, 0.28, 0.35, 0.75, 3.55] },
    door: [1.24, 1.8, 2.9], mirror: [1.5, 2.1, 3.7], eye: [-0.5, 2.3, 4.0], // eye: just ahead of the windscreen glass
    tin: ['#e8902a', '#1b7a72'],
  },
  {
    id: 'trike', name: 'Three-wheeler', model: 'trike', cost: 1200, load: 0.7,
    note: 'One front wheel. Tiny load, but it turns on a coin.',
    mass: 5400, com: [0, 0.78, 0.4], inertia: [21000, 22000, 7600], power: 0.72, brake: 0.8, lock: 0.8,
    front: 3.3, back: -3.65,
    hinge: [1.15, -3.2], bed: { z0: -3.55, z1: 0.5, x: 1.13, y0: 1.35, y1: 2.25 },
    wheels: [{ name: 'F', x: 0, z: 2.4, ...steer, k: 3.4e5, c: 2.6e4 }, ...pair('R1', 0.99, -2.15, { ...dual, k: 6.2e5, c: 5e4 })],
    parts: { frame: [0.5, 0.2, 2.6, 0.92, -0.95], cab: [0.78, 0.92, 0.82, 1.95, 1.5], nose: [0.66, 0.5, 0.42, 1.1, 2.8] },
    door: [0.8, 1.8, 1.55], mirror: [1.1, 2.1, 2.3], eye: [-0.3, 2.3, 2.62],
    tin: ['#1f7a45', '#f2b41c'],
  },
  {
    id: 'hauler', name: 'Bonnet Hauler', model: 'hauler', cost: 2500,
    note: 'Short, light and turns tight. High sides keep the boulders in.',
    mass: 7200, com: [0, 1.0, 0.55], inertia: [31000, 32000, 9400], power: 0.92, brake: 0.95,
    front: 3.7, back: -3.7,
    hinge: [1.15, -3.25], bed: { z0: -3.6, z1: 0.8, x: 1.13, y0: 1.35, y1: 2.65 },
    wheels: [...pair('F', 1.02, 2.5, steer), ...pair('R1', 0.92, -1.9, { ...dual, k: 7.8e5, c: 4.6e4 })],
    parts: { frame: [0.5, 0.2, 3.45, 0.92, 0], cab: [1.16, 0.92, 0.62, 1.95, 1.62], hood: [0.78, 0.48, 0.62, 1.42, 2.86], nose: [1.1, 0.24, 0.2, 0.75, 3.48] },
    door: [1.2, 1.8, 1.65], mirror: [1.45, 2.15, 2.25], eye: [-0.45, 2.35, 2.45],
    tin: ['#b3221c', '#1e8a4c'],
  },
  {
    id: 'rocket', name: 'Painted Rocket', model: 'rocket', cost: 5000, load: 1.15,
    note: 'Carved, painted and hung with bells. Takes a big load and leans on its soft springs.',
    mass: 8600, com: [0, 1.12, 0.4], inertia: [41000, 42000, 12400], power: 1.05, brake: 0.95,
    front: 3.75, back: -3.8,
    hinge: [1.15, -3.35], bed: { z0: -3.7, z1: 1.0, x: 1.13, y0: 1.35, y1: 2.85 },
    wheels: [...pair('F', 1.02, 2.55, { ...steer, k: 2.1e5, c: 1.6e4 }), ...pair('R1', 0.92, -1.95, { ...dual, k: 7.2e5, c: 3.7e4 })],
    parts: { frame: [0.5, 0.2, 3.5, 0.92, 0], cab: [1.18, 1.05, 0.8, 2.05, 1.95], nose: [1.15, 0.45, 0.5, 0.95, 3.2] },
    door: [1.2, 1.85, 2.0], mirror: [1.5, 2.2, 2.65], eye: [-0.5, 2.35, 2.85],
    tin: ['#c4262e', '#1b6f8c'],
  },
  {
    id: 'euro', name: 'Euro Cab-over', model: 'euro', cost: 7000,
    note: 'Three back axles and the strongest brakes. Smooth, but tall.',
    mass: 10200, com: [0, 1.08, 0.45], inertia: [52000, 53000, 13200], power: 1.12, brake: 1.25,
    front: 3.95, back: -3.8,
    hinge: [1.15, -3.45], bed: { z0: -3.7, z1: 1.3, x: 1.13, y0: 1.35, y1: 2.65 },
    wheels: [...pair('F', 1.02, 2.6, steer), ...pair('R1', 0.92, -0.45, { ...dual, k: 2.7e5, c: 1.8e4 }), ...pair('R2', 0.92, -1.62, { ...dual, k: 2.7e5, c: 1.8e4 }), ...pair('R3', 0.92, -2.79, { ...dual, k: 2.7e5, c: 1.8e4 })],
    parts: { frame: [0.5, 0.2, 3.6, 0.92, 0], cab: [1.2, 1.15, 1.05, 2.15, 2.85], nose: [1.2, 0.3, 0.35, 0.7, 3.55] },
    door: [1.24, 1.85, 2.9], mirror: [1.5, 2.2, 3.7], eye: [0.5, 2.45, 4.05],
    tin: ['#eceff0', '#dfe4e6'], pale: true,
  },
  {
    id: 'army', name: 'Six-by-six', model: 'army', cost: 9500,
    note: 'All six wheels pull, on big mud tyres. Ice and mud hardly bother it.',
    mass: 9800, com: [0, 1.12, 0.45], inertia: [49000, 50000, 12600], power: 1.12, brake: 1.15, grip: 1.14, R: 0.58,
    front: 3.95, back: -3.75,
    hinge: [1.28, -3.3], bed: { z0: -3.65, z1: 0.8, x: 1.13, y0: 1.48, y1: 2.68 },
    wheels: [...pair('F', 1.0, 2.6, { ...steer, drive: 1, k: 2.4e5, c: 2e4, w: 0.13 }), ...pair('R1', 0.98, -1.15, { ...dual, w: 0.15 }), ...pair('R2', 0.98, -2.45, { ...dual, w: 0.15 })],
    parts: { frame: [0.5, 0.2, 3.6, 1.05, 0], cab: [1.16, 0.95, 0.72, 2.05, 1.72], hood: [0.8, 0.45, 0.65, 1.5, 3.0], nose: [1.2, 0.26, 0.2, 0.85, 3.7] },
    door: [1.2, 1.9, 1.85], mirror: [1.5, 2.25, 2.4], eye: [-0.5, 2.45, 2.6],
    tin: ['#5b6236', '#4d5430'],
  },
  {
    id: 'longnose', name: 'Long-nose', model: 'longnose', cost: 12000,
    note: 'The most power there is, behind a very long bonnet. Mind the bends.',
    mass: 10400, com: [0, 1.04, 0.85], inertia: [60000, 61000, 12600], power: 1.35, brake: 1.08,
    front: 4.45, back: -3.8,
    hinge: [1.15, -3.35], bed: { z0: -3.7, z1: 0.9, x: 1.13, y0: 1.35, y1: 2.45 },
    wheels: [...pair('F', 1.02, 3.4, steer), ...pair('R1', 0.92, -1.28, dual), ...pair('R2', 0.92, -2.65, dual)],
    parts: { frame: [0.5, 0.2, 3.9, 0.92, 0.3], cab: [1.16, 0.98, 0.82, 1.98, 1.88], hood: [0.78, 0.5, 0.78, 1.42, 3.45], nose: [1.2, 0.24, 0.16, 0.72, 4.28] },
    door: [1.2, 1.85, 2.2], mirror: [1.5, 2.25, 2.75], eye: [0.45, 2.4, 3.0],
    tin: ['#b51f1a', '#8d1713'],
  },
  {
    id: 'twelve', name: 'Twelve-wheeler', model: 'twelve', cost: 16000, load: 1.25,
    note: 'Two steering axles and the longest bed on the road. Swing wide.',
    mass: 12600, com: [0, 1.06, 0.35], inertia: [76000, 77000, 15500], power: 1.45, brake: 1.4, lock: 0.76,
    front: 4.25, back: -4.05,
    hinge: [1.15, -3.6], bed: { z0: -3.95, z1: 1.55, x: 1.13, y0: 1.35, y1: 2.6 },
    wheels: [...pair('F1', 1.02, 3.1, { ...steer, k: 2.2e5 }), ...pair('F2', 1.02, 1.6, { ...steer, steer: 0.72, k: 2.2e5 }), ...pair('R1', 0.92, -1.55, { ...dual, k: 4.3e5, c: 2.5e4 }), ...pair('R2', 0.92, -2.85, { ...dual, k: 4.3e5, c: 2.5e4 })],
    parts: { frame: [0.5, 0.2, 3.95, 0.92, 0], cab: [1.2, 1.1, 1.0, 2.1, 3.1], nose: [1.2, 0.3, 0.35, 0.7, 3.85] },
    door: [1.24, 1.85, 3.15], mirror: [1.5, 2.2, 4.0], eye: [-0.5, 2.4, 4.35],
    tin: ['#1d4f9c', '#e0861a'],
  },
  {
    id: 'electric', name: 'Electric Tipper', model: 'electric', cost: 22000, load: 1.05, electric: true,
    note: 'Pulls at once, never stops to change gear, and slows itself downhill.',
    mass: 11400, com: [0, 0.86, 0.45], inertia: [57000, 58000, 13200], power: 1.3, brake: 1.25,
    front: 3.95, back: -3.8,
    hinge: [1.15, -3.35], bed: { z0: -3.7, z1: 0.95, x: 1.13, y0: 1.35, y1: 2.6 },
    wheels: [...pair('F', 1.02, 2.6, { ...steer, k: 2.6e5, c: 2.3e4 }), ...pair('R1', 0.92, -1.28, { ...dual, k: 4.1e5, c: 2.6e4 }), ...pair('R2', 0.92, -2.65, { ...dual, k: 4.1e5, c: 2.6e4 })],
    parts: { frame: [0.5, 0.2, 3.6, 0.92, 0], cab: [1.2, 1.1, 0.98, 2.1, 2.9], nose: [1.2, 0.3, 0.35, 0.7, 3.55] },
    door: [1.24, 1.85, 2.9], mirror: [1.5, 2.2, 3.7], eye: [0.5, 2.4, 4.05],
    tin: ['#14a08f', '#2b3640'],
  },
  {
    id: 'dumper', name: 'Quarry Dumper', model: 'dumper', cost: 30000, load: 1.1,
    note: 'Built for the pit. Slow, enormously strong, and nothing stops like it.',
    mass: 14500, com: [0, 1.2, 0.3], inertia: [64000, 65000, 17500], power: 1.55, brake: 1.95, final: 1.45, R: 0.64,
    front: 3.6, back: -3.6,
    hinge: [1.42, -3.1], bed: { z0: -3.5, z1: 0.9, x: 1.13, y0: 1.62, y1: 3.05 },
    wheels: [...pair('F', 1.0, 2.3, { ...steer, k: 3.6e5, c: 3.1e4, w: 0.13 }), ...pair('R1', 0.92, -1.75, { ...dual, k: 1.02e6, c: 6.4e4 })],
    parts: { frame: [0.5, 0.22, 3.3, 1.1, 0], cab: [1.2, 0.8, 0.8, 2.25, 2.0], nose: [1.2, 0.5, 0.4, 1.1, 3.15] },
    door: [0.9, 2.2, 2.05], mirror: [1.5, 2.45, 2.75], eye: [0.5, 2.6, 2.85],
    tin: ['#f0a818', '#eba21a'],
  },
];
/**
 * Side-tipping trailers. Same axes, but the origin is on the ground under the kingpin, so the trailer lies at z < 0.
 * They tip towards the drop, whichever side that is, so the model is the same on the left and the right.
 */
const axle = { steer: 0, drive: 0, k: 3.9e5, c: 2.3e4, w: 0.27 }, light = { ...axle, k: 2.7e5, c: 1.8e4 };
const TRAILERS = {
  hauler: {
    name: 'Quarry side-tipper', cost: 3000, model: 'trailer_hauler', load: 1.25, king: -1.8,
    mass: 4600, com: [0, 1.05, -3.0], inertia: [21000, 22000, 5200], brake: 1, front: 1.0, back: -6.1,
    bed: { z0: -5.9, z1: 0.9, x: 1.13, y0: 1.55, y1: 2.5 }, hinge: [1.2, 1.43], // x (either side), y
    wheels: [...pair('T1', 0.92, -4.05, axle), ...pair('T2', 0.92, -5.35, axle)],
    parts: { chassis: [0.5, 0.1, 3.3, 1.08, -2.6], guard: [1.15, 0.1, 0.08, 0.6, -6.0] },
  },
  euro: {
    name: 'Tri-axle side-tipper', cost: 6000, model: 'trailer_euro', load: 1.35, king: -1.45,
    mass: 5600, com: [0, 1.05, -3.3], inertia: [31000, 32000, 6000], brake: 1.1, front: 1.2, back: -6.9,
    bed: { z0: -6.7, z1: 1.1, x: 1.13, y0: 1.55, y1: 2.5 }, hinge: [1.2, 1.43],
    wheels: [...pair('T1', 0.92, -3.7, light), ...pair('T2', 0.92, -4.9, light), ...pair('T3', 0.92, -6.1, light)],
    parts: { chassis: [0.5, 0.1, 3.7, 1.08, -2.9], guard: [1.15, 0.1, 0.08, 0.6, -6.85] },
  },
  longnose: {
    name: 'Chrome side-tipper', cost: 9000, model: 'trailer_longnose', load: 1.4, king: -1.85,
    mass: 5400, com: [0, 1.05, -3.3], inertia: [30000, 31000, 5900], brake: 1.05, front: 1.2, back: -6.9,
    bed: { z0: -6.7, z1: 1.1, x: 1.13, y0: 1.55, y1: 2.5 }, hinge: [1.2, 1.43],
    wheels: [...pair('T1', 0.92, -4.6, axle), ...pair('T2', 0.92, -6.0, axle)],
    parts: { chassis: [0.5, 0.1, 3.7, 1.08, -2.9], guard: [1.15, 0.1, 0.08, 0.6, -6.85] },
  },
};
export const COUPLING = 1.2; // height of the fifth wheel

export const truckById = (id) => TRUCKS.find((t) => t.id === id) || TRUCKS[0];

/** The wheelbase that matters for steering: front axle to the middle of the back ones. */
for (const t of TRUCKS) {
  const back = t.wheels.filter((w) => !w.steer);
  const front = t.wheels.filter((w) => w.steer);
  t.R ||= 0.52; // most trucks wear the same tyre
  t.rear = back.reduce((s, w) => s + w.z, 0) / back.length;
  t.base = t.wheels[0].z - t.rear;
  t.span = front.reduce((s, w) => s + w.z, 0) / front.length - t.rear; // the same, to the middle of the steered axles
}

/** With its tipping bed lifted off, a truck becomes the tractor that pulls its trailer. */
for (const t of TRUCKS) {
  const r = TRAILERS[t.id];
  if (!r) continue;
  r.rear = r.wheels.reduce((s, w) => s + w.z, 0) / r.wheels.length;
  r.base = -r.rear; // kingpin to the middle of the axles
  r.R = t.R;
  t.trailer = r;
  const off = 1900, mass = t.mass - off, z = (t.mass * t.com[2] + off * 1.2) / mass;
  t.tractor = { ...t, bed: null, mass, com: [0, 0.96, z], inertia: t.inertia.map((q) => q * 0.72), power: t.power * 1.3, grip: 1.15, king: r.king };
}
