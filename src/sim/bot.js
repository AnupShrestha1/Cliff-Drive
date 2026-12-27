import { clamp } from './noise.js';
/** A careful robot driver, used by the tests to prove that every road can be driven. */
export class Bot {
  /** `berth`: how many metres more than it needs it leaves beside a parked vehicle, where the road has them to spare. */
  constructor(sim, { pace = 1, berth = 0 } = {}) { this.sim = sim; this.pace = pace; this.berth = berth; this.still = 0; }
  lane(z) { // where across the road to aim for
    const { track, vehicles } = this.sim;
    let lo = -(track.halfDrop(z) - track.slabCut(z)) + 1.35, hi = track.halfWall(z) - 1.4;
    if (track.zoneSum('slide', z, 5) > 0.2) hi = Math.min(hi, 0.1);
    if (track.gap(z) > 0 || track.zoneSum('bridge', z, 9) > 0.1) return 0;
    for (const o of vehicles) {
      const oz = o.ground.z;
      if (z > oz - o.h[2] - 11 && z < oz + o.h[2] + 6) {
        const u = track.uAt(o.ground.x, oz);
        if (u > 0) { hi = Math.min(hi, u - o.h[0] - 1.25 - 0.28); if (this.berth && hi > lo) hi = Math.max((lo + hi) / 2, hi - this.berth); } else lo = Math.max(lo, u + o.h[0] + 1.25 + 0.28);
      }
    }
    if (lo > hi) return (lo + hi) / 2;
    const k = track.curvature(z) * track.side; // the nose swings out, so the back axle rides the inside
    this.want = clamp(0.1 + k * (this.sim.trailer ? 7.5 + this.sim.trailer.spec.base ** 2 * 0.3 : 7.5) * (track.turnNear(z) ? 0.4 : 1), lo, hi); // a trailer cuts in further still
    return this.want;
  }
  /** With a trailer: run along the edge until the whole trailer is beside the log, stop, tip. */
  pour() {
    const { sim } = this, { truck, trailer, track, chute } = sim, inp = { throttle: 0, brake: 0, steer: 0, hand: false, tip: 0, horn: false };
    const f = truck.toWorld(0, 0, 1, truck.pos.clone()).sub(truck.pos), side = track.side, v = truck.speed, B = trailer.spec.bed;
    const head = Math.atan2(f.x * side, f.z) - Math.atan(track.slope(truck.pos.z)) * side;
    this.phase ||= 'in';
    if (this.phase === 'in') {
      inp.steer = clamp((chute.u + 1.75 - track.uAt(truck.pos.x, truck.pos.z)) * 0.5 - head * 1.8, -1, 1) * side;
      const left = (chute.z0 + chute.z1) / 2 + 1.5 - (trailer.pos.z + (B.z0 + B.z1) / 2);
      if (left < 0.3) this.phase = 'halt';
      inp.throttle = v < Math.min(2.6, 0.5 + left) ? 0.5 : 0; inp.brake = v > Math.min(3.2, 0.9 + left) ? 0.4 : 0;
    } else if (this.phase === 'halt') { inp.brake = 1; if (v < 0.1) this.phase = 'tip'; } else inp.tip = 1;
    return inp;
  }
  /** In the yard: hug the edge, swing towards the rock, reverse square to the log, tip. */
  yard() {
    const { sim } = this, { truck, track } = sim, inp = { throttle: 0, brake: 0, steer: 0, hand: false, tip: 0, horn: false };
    const f = truck.toWorld(0, 0, 1, truck.pos.clone()).sub(truck.pos), side = track.side, v = truck.speed;
    const head = Math.atan2(f.x * side, f.z) - Math.atan(track.slope(truck.pos.z)) * side; // 0 along the road, + towards the rock
    this.phase ||= 'in';
    const u = track.uAt(truck.pos.x, truck.pos.z);
    if (this.phase === 'in') {
      const go = truck.pos.z > sim.chute.z0 - 1;
      if (go) this.phase = 'swing';
      inp.steer = clamp((-1.6 - u) * 0.35 - head * 1.6, -1, 1) * side;
      inp.throttle = v < 2.6 ? 0.5 : 0; inp.brake = v > 3.2 ? 0.4 : 0;
    } else if (this.phase === 'swing') {
      inp.steer = side; inp.throttle = v < 2.2 ? 0.55 : 0;
      if (head > 1.3 || u > 7) this.phase = 'halt';
    } else if (this.phase === 'halt') { inp.brake = 1; inp.steer = 0; if (v < 0.15) this.phase = 'back'; }
    else if (this.phase === 'back') {
      if (sim.atLog) { this.phase = 'tip'; return inp; }
      inp.brake = v > -1.5 ? 0.6 : 0; inp.steer = clamp((head - 1.5) * 1.6, -1, 1) * side;
    } else inp.tip = 1;
    return inp;
  }
  input() {
    if (this.sim.atYard) return this.sim.trailer ? this.pour() : this.yard();
    const { sim } = this, { truck, track } = sim;
    const z = truck.pos.z, v = Math.max(0, truck.speed);
    const inp = { throttle: 0, brake: 0, steer: 0, hand: false, tip: 0, horn: false };
    // walk along the road itself: on a steep diagonal a metre of road is much less than a metre of z
    const ahead = (d) => { let q = z; for (let i = 0; i < 6; i++) q += (d / 6) / Math.hypot(1, track.slope(q)); return q; };
    const round = !!track.turnNear(z); // in a hairpin, or on the way in or out: slowly, eyes just ahead, and straight back onto the line
    const look = round ? 4.4 + v * 0.35 : 5.2 + v * 0.55, zt = ahead(look), most = round ? 2.4 : 1.2;
    const off = clamp(this.lane(z) - track.uAt(truck.pos.x, z), -most, most); // chasing a point ahead cuts corners, so lean back onto the line
    const p = track.roadPoint(this.lane(zt) + off * 0.9, zt, {});
    const loc = truck.toLocal(sim._t || (sim._t = truck.pos.clone()), truck.pos.clone());
    sim._t.set(p.x, p.y, p.z);
    truck.toLocal(sim._t, loc);
    const dz = loc.z - truck.spec.rear, d2 = dz * dz + loc.x * loc.x;
    const ang = Math.atan((2 * truck.spec.base * loc.x) / d2);
    inp.steer = clamp((round ? 1.7 : 1) * ang / (0.66 / (1 + v * 0.055)), -1, 1); // several back axles would rather go straight on
    let want = 7 * this.pace;
    for (let s = 0; s < 26; s += 2) {
      const vc = Math.sqrt(0.95 / Math.max(0.004, Math.abs(track.curvature(ahead(s))))) * this.pace;
      want = Math.min(want, Math.sqrt(vc * vc + 1.8 * Math.max(0, s - 3)));
    }
    for (const t of ['slabs', 'bridge', 'slide', 'mud', 'stream', 'bank', 'ice', 'ford']) if (track.zoneSum(t, z + 5, 9) > 0.2) want = Math.min(want, 3 * this.pace);
    for (const o of sim.vehicles) {
      const gap = o.ground.z - o.h[2] - z - truck.spec.front;
      if (gap > -9 && gap < 22) want = Math.min(want, o.parked ? 1.8 + Math.max(0, gap) * 0.15 : o.live && z < o.bay - 14 ? 1.5 : Math.max(0, gap - 9) * 0.25);
      if (o.live && !o.parked && z > o.bay - 26) want = 0;
    }
    for (const g of sim.goats) if (!g.quit && g.state !== 'safe' && g.z > z && g.z - z < 28) { inp.horn = true; if (g.z - z < 13) want = 0; }
    for (const s of sim.loose) if (s.kind === 'boulder' && s.body) { const t = s.body.translation(); if (t.z > z && t.z - z < 14 && t.y < truck.pos.y + 1.2 + Math.max(0, t.z - z - truck.spec.front) * 9 && Math.hypot(...Object.values(s.body.linvel())) > 1.2) want = 0; } // one that landed in the bed comes along for the ride
    if (track.heights) { // long hills: in low range up and down, with the engine holding it back
      const g = Math.max(-Math.tan(track.pitch(z)), -Math.tan(track.pitch(z + 12)));
      inp.retard = g > 0.05; inp.low = g > 0.12 || g < -0.13; inp.lock = track.zoneSum('loose', z, 6) > 0.1;
      if (g > 0.12) want = Math.min(want, 3.6 * this.pace);
    }
    if (round || track.turnNear(ahead(9))) want = Math.min(want, 2.3 * this.pace);
    const e = want - v;
    if (e > 0) inp.throttle = clamp(e * 0.6 + 0.15, 0, 1);
    else if (e < -0.5 && v > 0.3) inp.brake = clamp(-e * 0.35, 0, 0.8);
    this.still = v < 0.1 ? this.still + 1 / 60 : 0;
    return inp;
  }
}
