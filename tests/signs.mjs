// Every warning stands where a driver can read it: not in the rock, in water or on a bridge, nor in front of a milestone or another board. node tests/signs.mjs
import assert from 'node:assert/strict';
import { Props } from '../src/view/props.js';
import { Track } from '../src/sim/track.js';
import { EndlessTrack, endlessLevel, LEG } from '../src/sim/endless.js';
import { LEVELS } from '../src/levels.js';
/** The game's own code for putting up boards, without the painting. */
const crew = (track, level) => ({ sim: { track, level }, boards: [], want: 0, face: () => null, sign(f, w, h, z, u, turn, height, to) { this.boards.push({ z, to }); }, fogFrom: Props.prototype.fogFrom, addSlogan: Props.prototype.addSlogan, buildWarnings: Props.prototype.buildWarnings });
function look(name, track, boards, stones) {
  const at = boards.map((q) => q.z).sort((a, b) => a - b);
  at.forEach((z, i) => {
    assert(!track.hang(z), `${name}: a sign in the overhang at ${z}`); assert(!track.gap(z), `${name}: a sign over a gully at ${z}`); assert(!track.water(z, 2), `${name}: a sign in water at ${z}`);
    assert(!stones.some((m) => m > z - 2 && m < z + 7), `${name}: a sign in front of the milestone after ${z}`);
    if (i) assert(z - at[i - 1] >= 3.5, `${name}: two signs at ${at[i - 1]} and ${z}`);
  });
  return at.length;
}
let n = 0, wanted = 0;
for (const level of LEVELS) {
  const track = new Track(level.track, level.hazards), c = crew(track, level), L = track.yard0, falls = level.hazards.filter((h) => h.type === 'rockfall');
  const zones = [...track.zones, ...(track.def.ramps || []).filter((q) => q.grade).map((q) => ({ ...q, type: q.grade > 0 ? 'climb' : 'descent' })), ...c.fogFrom(20, L)];
  c.buildWarnings(zones, falls); n += look(level.id, track, c.boards, level.milestones || []);
  const free = crew(track, level); free.buildWarnings(zones, falls, null, true); wanted += free.boards.length;
}
console.log(`ok   ten roads: ${n} of ${wanted} signs found a place`); assert(n >= wanted * 0.95);
let m = 0, asked = 0;
for (let seed = 1; seed <= 40; seed++) {
  const level = endlessLevel(seed), track = new EndlessTrack(level), c = crew(track, level), free = crew(track, level); track.extend(3200);
  for (let i = 0; i < 30; i++) {
    const leg = track.legs.get(i), { piece } = leg, zones = [...leg.zones, ...(piece?.grade && piece.z >= i * LEG ? [piece] : []), ...c.fogFrom(i * LEG, i * LEG + LEG)], falls = leg.hazards.filter((h) => h.type === 'rockfall');
    c.buildWarnings(zones, falls); free.buildWarnings(zones, falls, null, true);
  }
  m += look(`seed ${seed}`, track, c.boards, Array.from({ length: 30 }, (_, i) => (i + 1) * LEG)); asked += free.boards.length;
}
console.log(`ok   40 endless roads of 3 km: ${m} of ${asked} signs found a place`); assert(m >= asked * 0.95);
console.log('PASS signs');
