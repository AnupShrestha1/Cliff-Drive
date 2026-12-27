import * as THREE from 'three';
import { THEMES, NIGHT } from './themes.js';
import { buildTerrain } from './terrain.js';
import { EndlessTerrain } from './endlessterrain.js';
import { Props, buildStream } from './props.js';
import { TruckView } from './truckview.js';
import { TrailerView } from './trailerview.js';
import { Particles, Weather } from './fx.js';
import { CameraRig } from './cameras.js';
import { clamp } from '../sim/noise.js';
import { truckById } from '../sim/trucks.js';
import { PHONE } from '../device.js';
import { PICTURES } from './quality.js';
import { joinGroups, settle, hideSettled } from './chunks.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
export function themeOf(level) {
  const t = { ...THEMES[level.theme] };
  t.wetness = level.rain ? 0.55 : 0;
  if (level.night) Object.assign(t, NIGHT, { night: true });
  if (level.rain) t.cloud = 1.1;
  if (level.endless) t.density = Math.max(t.density, 0.0035); // haze hides where the road has not been made yet, 600 m on
  t.sunDir = [-(level.track.side || 1) * Math.abs(t.sunDir[0]), t.sunDir[1], t.sunDir[2]]; // light always falls on the ledge
  return t;
}

/** Everything you see on one road. Survives restarts from a milestone; only the moving things are rebuilt. */
export class LevelView {
  constructor(stage, sim, opts) {
    this.stage = stage;
    this.theme = themeOf(sim.level);
    this.low = stage.quality === 0;
    stage.setTheme(this.theme);
    this.static = new THREE.Group();
    const how = { look: PICTURES[stage.quality], z: sim.truck.pos.z };
    this.terrain = sim.level.endless ? new EndlessTerrain(sim.track, this.theme, how) : buildTerrain(sim.track, this.theme, how);
    this.static.add(this.terrain.root);
    this.streams = sim.track.zones.filter((z) => z.type === 'stream' || z.type === 'ford').map((z) => { const m = buildStream(sim.track, z, this.theme); this.static.add(m); return { m, z }; });
    stage.scene.add(this.static);
    this.fx = new Particles(stage.scene, this.theme);
    this.weather = new Weather(stage.scene, { rain: sim.level.rain || 0, snow: this.theme.snow ? 0.8 : 0 });
    this.rig = new CameraRig(stage.camera, stage.mirrorCams);
    this.time = 0;
    this.mist = 0;
    this.attach(sim, opts);
    if (this.props.legs) this.rehearse();
  }

  /** Draws one of everything that is still to come, once, or the first of each would hold up the picture when it appears. */
  rehearse() {
    const all = this.props.sample();
    this.stage.scene.add(all);
    this.stage.rehearse();
    this.stage.scene.remove(all);
    this.props.free(all);
  }

  attach(sim, { paint = 0, sides = 0, truck } = {}) {
    if (this.truck) this.drop();
    this.sim = sim;
    this.props = new Props(sim, this.theme, { low: this.low });
    this.props.root.traverse((o) => { if (o.isMesh) joinGroups(o); });
    const spec = truckById(truck);
    this.truck = new TruckView(paint, sides, spec, !!sim.trailer);
    this.trailer = this.truck.trailer = sim.trailer ? new TrailerView(this.truck, sides, sim.trailer.spec) : null;
    this.stage.scene.add(this.props.root, this.truck.root);
    if (this.trailer) this.stage.scene.add(this.trailer.root);
    if (PHONE) this.lighten();
    if (this.props.legs) for (const q of this.props.legs.values()) this.dress(q);
    this.lights = this.theme.night;
    this.smashed = false;
    this.fog = null; // whatever it is where this run begins
    this.snap(); this.snap();
    this.rig.cut();
    this.update(1, 0.016, { cut: true });
  }

  /** For a phone. By day no pixel pays for headlamps nobody can see, and nuts, handles and hooves throw no shadow of their own. */
  lighten() {
    for (const v of [this.truck, this.trailer, this.props]) if (v) this.thin(v.root);
    // one round shadow a wheel: the tyre's
    for (const v of [this.truck, this.trailer]) for (const k in v?.n) if (k.startsWith('Wheel_')) {
      const parts = [];
      v.n[k].traverse((o) => { if (o.isMesh && o.castShadow) parts.push(o); });
      parts.sort((a, b) => b.geometry.boundingSphere.radius - a.geometry.boundingSphere.radius).slice(1).forEach((o) => { o.castShadow = false; });
    }
    this.still = this.props.legs ? [] : this.settled(this.props.root);
  }
  thin(root) {
    root.traverse((o) => {
      if (o.isLight && !this.theme.night) o.visible = false;
      if (!o.isMesh || o.isInstancedMesh || !o.castShadow) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere.radius < 0.42) o.castShadow = false;
    });
  }
  /** Whatever in a group of props will never move. */
  settled(root) {
    const P = this.props, moves = new Set([...P.goats.map((q) => q.m), ...P.slabs.map((q) => q.m), ...P.milestones.map((q) => q.m), ...P.traffic.filter((q) => q.o.trigger !== undefined).map((q) => q.g)]);
    return settle(root.children.filter((o) => !moves.has(o) && !o.isInstancedMesh)); // instanced things may be the load, which goes along
  }
  /** The same for a stretch of an endless road that has just been put up. */
  dress(leg) {
    leg.to.traverse((o) => { if (o.isMesh) joinGroups(o); });
    if (PHONE) { this.thin(leg.to); leg.still = this.settled(leg.to); }
  }

  drop() {
    this.stage.scene.remove(this.props.root, this.truck.root);
    if (this.trailer) { this.stage.scene.remove(this.trailer.root); this.trailer.dispose(); this.trailer = null; }
    this.props.dispose();
    this.truck.dispose();
  }

  snap() { this.truck.snap(this.sim.truck); this.trailer?.snap(this.sim.trailer); this.props.snap(); }

  /** Turns what happened in the physics into things you can see. */
  handle(e) {
    const { fx, sim, rig } = this, dust = this.dust;
    if (e.type === 'trot') this.props.addGoat(e.g, e.g.id);
    if (this.props.cargo?.handle(e, fx)) return;
    if (e.type === 'hit') {
      (e.trailer ? this.trailer : this.truck).dent(e.local, e.dir, e.dv);
      this.props.dented = !!(this.trailer || this.truck).bedDented;
      rig.shake = Math.max(rig.shake, Math.min(0.5, e.dv * 0.09));
      fx.puff(e.p, Math.min(14, 3 + e.dv * 3), 0.3, { color: dust, size: 0.35 + e.dv * 0.08, grow: 1.6, life: 1.1, alpha: 0.5, burst: 1.5 + e.dv * 0.4 });
      fx.puff(e.p, Math.min(16, 2 + e.dv * 4), 0.2, { color: e.other === 'vehicle' ? '#d9d4c8' : '#8d8478', size: 0.045, grow: 0, life: 1, alpha: 1, burst: 3 + e.dv, lift: 3, fall: 9.8, drag: 0.2, hard: 1 });
      if (sim.truck.damage > 45 && !this.smashed) { this.smashed = true; this.truck.smashGlass(); fx.puff(sim.truck.toWorld(0, 2.3, sim.truck.spec.mirror[2] - 0.1, _a), 40, 0.7, { color: '#cfeef0', size: 0.05, grow: 0, life: 1.6, alpha: 0.9, burst: 4, lift: 3, fall: 9.8, drag: 0.1, hard: 1 }); }
    } else if (e.type === 'part') this.props.addLoose(e.s, (e.s.name.startsWith('Wheel_T') ? this.trailer : this.truck).detach(e.s.name, e.s.at));
    else if (e.type === 'boulder') { this.props.addLoose(e.s); const t = e.s.body.translation(); fx.puff(t, 5, 0.7, { color: dust, size: 0.7, grow: 1.6, life: 1.6, alpha: 0.5 }); }
    else if (e.type === 'rockfall') { for (let i = 0; i < 10; i++) { sim.track.wallPoint(3 + (i % 6), e.z + (Math.random() - 0.5) * 9, _a); fx.puff(_a, 2, 0.8, { color: dust, size: 0.7, grow: 1.8, life: 2.4, alpha: 0.5, vy: -1.5 }); } }
    else if (e.type === 'crumble') fx.puff(e, 14, e.r, { color: '#a59a8a', size: 0.4, grow: 1.6, life: 1, alpha: 0.6, burst: 2 });
    else if (e.type === 'crack' || e.type === 'break') { const p = e.s.p; fx.puff(p, e.type === 'break' ? (e.s.kind === 'slab' ? 16 : 5) : 3, 0.8, { color: e.s.kind === 'slab' ? dust : '#7d6448', size: 0.35, grow: 1.4, life: 1.3, alpha: 0.5 }); }
    else if (e.type === 'spill') fx.puff(e, 4, 0.3, { color: dust, size: 0.3, grow: 1.6, life: 0.9, alpha: 0.45, burst: 1.5 });
    else if (e.type === 'bonk') { fx.puff(e, 4, 0.3, { color: dust, size: 0.4, grow: 1.5, life: 0.9, alpha: 0.45, burst: 1.2 }); fx.puff(e, 5, 0.2, { color: '#8d8478', size: 0.05, grow: 0, life: 0.8, alpha: 1, burst: 2.5, lift: 2.5, fall: 9.8, drag: 0.2, hard: 1 }); }
    else if (e.type === 'chute') fx.puff(e, 3, 0.4, { color: dust, size: 0.45, grow: 1.4, life: 1.2, alpha: 0.4 });
    else if (e.type === 'milestone') { this.props.passed(e.z); const m = this.props.milestones.find((q) => q.z === e.z); if (m) for (let i = 0; i < 26; i++) fx.add({ x: m.m.position.x, y: m.m.position.y + 1.2, z: m.m.position.z, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 4, color: ['#ff8a0c', '#ffc02a', '#e2311f'][i % 3], size: 0.07, grow: 0, life: 1.7, alpha: 1, hard: 1, fall: 4.5, drag: 1.2 }); }
  }

  get flows() { return this.props.legs ? this.props.streams : this.streams; }
  get dust() { return this.theme.snow ? '#e6eaee' : this.theme.wetness ? '#8f6a4c' : this.theme.far === 'coast' ? '#d6c4a0' : '#c9b99d'; }

  emit(dt) { // steady dust, spray, smoke and drifting mist
    const { sim, fx } = this, { truck, track } = sim, sp = Math.abs(truck.speed);
    for (const w of sim.wheels) {
      if (!w.contact || !w.on) continue;
      const wet = track.wet(w.point.z), rate = Math.min(1, sp * 0.13) + (w.sliding ? 0.6 : 0);
      if (Math.random() > rate * dt * (wet > 0.3 ? 40 : 17)) continue;
      _a.copy(w.point);
      if (track.zoneSum('ford', _a.z, 1) > 0.4) fx.puff(_a.setY(_a.y + 0.45), 3, 0.5, { color: '#e4eef0', size: 0.16, grow: 0.9, life: 0.7, alpha: 0.6, burst: 1 + sp * 0.5, lift: 1.2 + sp * 0.35, fall: 7 });
      else if (track.zoneSum('stream', _a.z, 1) > 0.4) fx.puff(_a, 2, 0.25, { color: '#dfe9ea', size: 0.12, grow: 0.7, life: 0.6, alpha: 0.6, burst: 1.4, lift: 2, fall: 6 });
      else if (wet > 0.3) fx.puff(_a, 1, 0.15, { color: '#6b4027', size: 0.05, grow: 0, life: 0.8, alpha: 1, burst: 1.6, lift: 2.4, fall: 9, hard: 1, drag: 0.2 });
      else fx.puff(_a, 1, 0.15, { color: this.dust, size: 0.3, grow: 1.1, life: 1.7, alpha: this.theme.wetness ? 0.1 : 0.26, vx: truck.vel.x * 0.15, vz: truck.vel.z * 0.15 });
      // grit runs off the edge from under the outer wheels
      const u = track.uAt(_a.x, _a.z);
      if (u < -(track.edge(_a.z) - 0.5) && Math.random() < 0.5) fx.puff(track.roadPoint(-track.edge(_a.z), _a.z, _b), 2, 0.2, { color: '#8a7d68', size: 0.05, grow: 0, life: 1.6, alpha: 1, vx: -track.side * 0.9, burst: 0.5, lift: 0.4, fall: 9.8, hard: 1, drag: 0.1 });
    }
    // brakes that have had too much: thin smoke at first, then a good deal of it
    for (const rig of this.trailer ? [truck, sim.trailer] : [truck]) if (rig.heat > 0.5) for (const w of rig.wheels) if (w.on && Math.random() < dt * (rig.heat - 0.45) * 26) {
      rig.toWorld(w.x * 1.15, 0.5, w.z, _a);
      fx.add({ x: _a.x, y: _a.y, z: _a.z, vx: (Math.random() - 0.5) * 0.4, vy: 0.9, vz: (Math.random() - 0.5) * 0.4, color: '#b9b6b2', size: 0.22, grow: 1, life: 1.6, alpha: Math.min(0.42, (rig.heat - 0.4) * 0.6), drag: 0.8 });
    }
    if (this.fog > 0.3 && Math.random() < dt * 5 * this.fog) { // shreds of it blow across the road
      const z = truck.pos.z + 4 + Math.random() * 30;
      track.roadPoint((Math.random() - 0.5) * 9, z, _a);
      fx.add({ x: _a.x, y: _a.y + 0.6 + Math.random() * 2.4, z, vx: track.side * 1.1, vz: -0.5, color: this.theme.fog, size: 2.6 + Math.random() * 2.4, grow: 0.5, life: 4.5, alpha: 0.16, drag: 0, spin: 0.05 });
    }
    if (!truck.dead && !truck.off && !truck.spec.electric && Math.random() < dt * (7 + truck.throttle * 26)) {
      const pipe = this.truck.n.Exhaust.position;
      truck.toWorld(pipe.x, pipe.y, pipe.z, _a);
      fx.add({ x: _a.x, y: _a.y, z: _a.z, vy: 0.5, vx: (Math.random() - 0.5) * 0.4 - truck.vel.x * 0.1, vz: (Math.random() - 0.5) * 0.4, color: truck.throttle > 0.7 && truck.rpm < 1500 ? '#4a4642' : '#8b8680', size: 0.1, grow: 0.8, life: 1.1, alpha: 0.04 + truck.throttle * 0.09, drag: 1 });
    }
    if (truck.damage > 50 && Math.random() < dt * 12) { truck.toWorld(0, 1.5, truck.spec.front - 0.15, _a); fx.add({ x: _a.x, y: _a.y, z: _a.z, vy: 1.3, color: '#d9dcdc', size: 0.25, grow: 1.2, life: 1.8, alpha: 0.32 }); }
    for (const s of this.flows) if (Math.abs(s.z.z - truck.pos.z) < 70 && Math.random() < dt * 14) { const z = s.z.z + s.z.len / 2 + (Math.random() - 0.5) * 2; track.roadPoint(track.halfWall(z) - 0.1, z, _a); fx.puff(_a, 1, 0.4, { color: '#e6eeee', size: 0.4, grow: 0.9, life: 1.3, alpha: 0.32, lift: 1 }); }
    // cloud drifting through the valley below
    if (this.theme.far !== 'coast' && !this.low && (this.mist -= dt) < 0) {
      this.mist = 0.9;
      const z = truck.pos.z + Math.random() * 130 - 25;
      fx.add({ x: truck.pos.x - track.side * (24 + Math.random() * 60), y: track.hy(z) - 16 - Math.random() * 36, z, vx: 0.8, vz: -0.9, color: this.theme.night ? '#5b6a80' : '#e9eeee', size: 11 + Math.random() * 9, grow: 0.35, life: 17, alpha: 0.24, drag: 0, spin: 0.02 });
    }
  }

  update(a, dt, { braking = false, mirror = false, hazard = false, wipers = false } = {}) {
    this.time += dt;
    const { sim, stage } = this;
    const lamps = { braking, lights: this.lights, time: this.time, hazard: hazard || sim.state === 'fallen' };
    this.truck.update(a, sim.truck, lamps);
    this.trailer?.update(a, sim.trailer);
    const { snow, night } = this.theme;
    this.truck.cab.update(this.rig.view === 'cabin' && !this.rig.show && sim.state !== 'fallen', dt, sim, { night, snow, fall: snow ? 0.8 : sim.level.rain || 0, wipers, glass: mirror && stage.glass });
    const fresh = this.props.legs && this.props.follow();
    if (fresh) this.dress(fresh);
    this.props.update(a, dt, this.time);
    if (PHONE) {
      const eye = stage.camera.position;
      hideSettled(this.still, eye);
      if (this.props.legs) for (const q of this.props.legs.values()) hideSettled(q.still, eye);
      for (const q of this.props.goats) if (q.m.visible) q.m.visible = q.m.position.distanceTo(eye) < 130;
      for (const q of [...this.props.slabs, ...this.props.milestones]) q.m.visible = q.m.position.distanceTo(eye) < 130;
      for (const q of this.props.traffic) if (q.o.trigger !== undefined) q.g.visible = q.g.position.distanceTo(eye) < 260;
    }
    const mist = sim.track.fogAt(sim.truck.pos.z);
    this.fog = this.fog === null ? mist : this.fog + (mist - this.fog) * Math.min(1, dt * 1.5);
    stage.setFog(this.fog, this.lights);
    this.terrain.update?.(sim.truck.pos.z);
    this.terrain.tick(this.time, stage.camera.position);
    for (const s of this.flows) s.m.material.uniforms.t.value = this.time;
    if (dt > 0) this.emit(dt);
    this.fx.update(dt);
    this.rig.update(dt, this.truck, sim);
    this.weather.update(this.time, stage.camera.position);
    if (mirror) this.rig.aimMirrors(this.truck, sim.track.side);
    _a.copy(this.truck.root.position);
    if (this.trailer) _a.lerp(this.trailer.root.position, 0.5);
    _a.lerp(this.rig.look, this.trailer ? 0.15 : 0.35);
    stage.aimSun(_a);
  }

  dispose() {
    this.drop();
    this.stage.scene.remove(this.static, this.fx.mesh);
    if (this.weather.mesh) this.stage.scene.remove(this.weather.mesh);
    this.static.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); } });
    this.fx.mesh.geometry.dispose();
  }
}
