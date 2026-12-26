import * as THREE from 'three';
import { THEMES, NIGHT } from './themes.js';
import { buildTerrain } from './terrain.js';
import { Props, buildStream } from './props.js';
import { TruckView } from './truckview.js';
import { Particles, Weather } from './fx.js';
import { CameraRig } from './cameras.js';
import { clamp } from '../sim/noise.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
export function themeOf(level) {
  const t = { ...THEMES[level.theme] };
  t.wetness = level.rain ? 0.55 : 0;
  if (level.night) Object.assign(t, NIGHT, { night: true });
  if (level.rain) t.cloud = 1.1;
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
    this.terrain = buildTerrain(sim.track, this.theme, { low: stage.quality < 2 });
    this.static.add(this.terrain.root);
    this.streams = sim.track.zones.filter((z) => z.type === 'stream').map((z) => { const m = buildStream(sim.track, z, this.theme); this.static.add(m); return { m, z }; });
    stage.scene.add(this.static);
    this.fx = new Particles(stage.scene, this.theme);
    this.weather = new Weather(stage.scene, { rain: sim.level.rain || 0, snow: this.theme.snow ? 0.8 : 0 });
    this.rig = new CameraRig(stage.camera, stage.mirrorCam);
    this.time = 0;
    this.mist = 0;
    this.attach(sim, opts);
  }

  attach(sim, { paint = 0, sides = 0 } = {}) {
    if (this.truck) this.drop();
    this.sim = sim;
    this.props = new Props(sim, this.theme, { low: this.low });
    this.truck = new TruckView(paint, sides);
    this.stage.scene.add(this.props.root, this.truck.root);
    this.lights = this.theme.night;
    this.smashed = false;
    this.snap(); this.snap();
    this.rig.cut();
    this.update(1, 0.016, { cut: true });
  }

  drop() {
    this.stage.scene.remove(this.props.root, this.truck.root);
    this.props.dispose();
    this.truck.dispose();
  }

  snap() { this.truck.snap(this.sim.truck); this.props.snap(); }

  /** Turns what happened in the physics into things you can see. */
  handle(e) {
    const { fx, sim, rig } = this, dust = this.dust;
    if (e.type === 'hit') {
      this.truck.dent(e.local, e.dir, e.dv);
      rig.shake = Math.max(rig.shake, Math.min(0.5, e.dv * 0.09));
      fx.puff(e.p, Math.min(14, 3 + e.dv * 3), 0.3, { color: dust, size: 0.35 + e.dv * 0.08, grow: 1.6, life: 1.1, alpha: 0.5, burst: 1.5 + e.dv * 0.4 });
      fx.puff(e.p, Math.min(16, 2 + e.dv * 4), 0.2, { color: e.other === 'vehicle' ? '#d9d4c8' : '#8d8478', size: 0.045, grow: 0, life: 1, alpha: 1, burst: 3 + e.dv, lift: 3, fall: 9.8, drag: 0.2, hard: 1 });
      if (sim.truck.damage > 45 && !this.smashed) { this.smashed = true; this.truck.smashGlass(); fx.puff(sim.truck.toWorld(0, 2.3, 3.6, _a), 40, 0.7, { color: '#cfeef0', size: 0.05, grow: 0, life: 1.6, alpha: 0.9, burst: 4, lift: 3, fall: 9.8, drag: 0.1, hard: 1 }); }
    } else if (e.type === 'part') this.props.addLoose(e.s, this.truck.detach(e.s.name, e.s.at));
    else if (e.type === 'boulder') { this.props.addLoose(e.s); const t = e.s.body.translation(); fx.puff(t, 5, 0.7, { color: dust, size: 0.7, grow: 1.6, life: 1.6, alpha: 0.5 }); }
    else if (e.type === 'rockfall') { for (let i = 0; i < 10; i++) { sim.track.wallPoint(3 + (i % 6), e.z + (Math.random() - 0.5) * 9, _a); fx.puff(_a, 2, 0.8, { color: dust, size: 0.7, grow: 1.8, life: 2.4, alpha: 0.5, vy: -1.5 }); } }
    else if (e.type === 'crumble') fx.puff(e, 14, e.r, { color: '#a59a8a', size: 0.4, grow: 1.6, life: 1, alpha: 0.6, burst: 2 });
    else if (e.type === 'crack' || e.type === 'break') { const p = e.s.p; fx.puff(p, e.type === 'break' ? (e.s.kind === 'slab' ? 16 : 5) : 3, 0.8, { color: e.s.kind === 'slab' ? dust : '#7d6448', size: 0.35, grow: 1.4, life: 1.3, alpha: 0.5 }); }
    else if (e.type === 'chute') fx.puff(e, 3, 0.4, { color: dust, size: 0.45, grow: 1.4, life: 1.2, alpha: 0.4 });
    else if (e.type === 'milestone') { this.props.passed(e.z); const m = this.props.milestones.find((q) => q.z === e.z); if (m) for (let i = 0; i < 26; i++) fx.add({ x: m.m.position.x, y: m.m.position.y + 1.2, z: m.m.position.z, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 4, color: ['#ff8a0c', '#ffc02a', '#e2311f'][i % 3], size: 0.07, grow: 0, life: 1.7, alpha: 1, hard: 1, fall: 4.5, drag: 1.2 }); }
  }

  get dust() { return this.theme.snow ? '#e6eaee' : this.theme.wetness ? '#8f6a4c' : this.theme.far === 'coast' ? '#d6c4a0' : '#c9b99d'; }

  emit(dt) { // steady dust, spray, smoke and drifting mist
    const { sim, fx } = this, { truck, track } = sim, sp = Math.abs(truck.speed);
    for (const w of truck.wheels) {
      if (!w.contact || !w.on) continue;
      const wet = track.wet(w.point.z), rate = Math.min(1, sp * 0.13) + (w.sliding ? 0.6 : 0);
      if (Math.random() > rate * dt * (wet > 0.3 ? 40 : 17)) continue;
      _a.copy(w.point);
      if (track.zoneSum('stream', _a.z, 1) > 0.4) fx.puff(_a, 2, 0.25, { color: '#dfe9ea', size: 0.12, grow: 0.7, life: 0.6, alpha: 0.6, burst: 1.4, lift: 2, fall: 6 });
      else if (wet > 0.3) fx.puff(_a, 1, 0.15, { color: '#6b4027', size: 0.05, grow: 0, life: 0.8, alpha: 1, burst: 1.6, lift: 2.4, fall: 9, hard: 1, drag: 0.2 });
      else fx.puff(_a, 1, 0.15, { color: this.dust, size: 0.3, grow: 1.1, life: 1.7, alpha: this.theme.wetness ? 0.1 : 0.26, vx: truck.vel.x * 0.15, vz: truck.vel.z * 0.15 });
      // grit runs off the edge from under the outer wheels
      const u = track.uAt(_a.x, _a.z);
      if (u < -(track.edge(_a.z) - 0.5) && Math.random() < 0.5) fx.puff(track.roadPoint(-track.edge(_a.z), _a.z, _b), 2, 0.2, { color: '#8a7d68', size: 0.05, grow: 0, life: 1.6, alpha: 1, vx: -track.side * 0.9, burst: 0.5, lift: 0.4, fall: 9.8, hard: 1, drag: 0.1 });
    }
    if (!truck.dead && Math.random() < dt * (7 + truck.throttle * 26)) {
      truck.toWorld(-0.32, 0.87, -3.8, _a);
      fx.add({ x: _a.x, y: _a.y, z: _a.z, vy: 0.5, vx: (Math.random() - 0.5) * 0.4 - truck.vel.x * 0.1, vz: (Math.random() - 0.5) * 0.4, color: truck.throttle > 0.7 && truck.rpm < 1500 ? '#4a4642' : '#8b8680', size: 0.1, grow: 0.8, life: 1.1, alpha: 0.04 + truck.throttle * 0.09, drag: 1 });
    }
    if (truck.damage > 50 && Math.random() < dt * 12) { truck.toWorld(0, 1.5, 3.8, _a); fx.add({ x: _a.x, y: _a.y, z: _a.z, vy: 1.3, color: '#d9dcdc', size: 0.25, grow: 1.2, life: 1.8, alpha: 0.32 }); }
    for (const s of this.streams) if (Math.abs(s.z.z - truck.pos.z) < 70 && Math.random() < dt * 14) { const z = s.z.z + s.z.len / 2 + (Math.random() - 0.5) * 2; track.roadPoint(track.halfWall(z) - 0.1, z, _a); fx.puff(_a, 1, 0.4, { color: '#e6eeee', size: 0.4, grow: 0.9, life: 1.3, alpha: 0.32, lift: 1 }); }
    // cloud drifting through the valley below
    if (this.theme.far !== 'coast' && !this.low && (this.mist -= dt) < 0) {
      this.mist = 0.9;
      const z = truck.pos.z + Math.random() * 130 - 25;
      fx.add({ x: truck.pos.x - track.side * (24 + Math.random() * 60), y: track.hy(z) - 16 - Math.random() * 36, z, vx: 0.8, vz: -0.9, color: this.theme.night ? '#5b6a80' : '#e9eeee', size: 11 + Math.random() * 9, grow: 0.35, life: 17, alpha: 0.24, drag: 0, spin: 0.02 });
    }
  }

  update(a, dt, { braking = false, mirror = false } = {}) {
    this.time += dt;
    const { sim, stage } = this;
    this.truck.update(a, sim.truck, { braking, lights: this.lights, time: this.time, hazard: sim.state === 'fallen' });
    this.props.update(a, dt, this.time);
    this.terrain.tick(this.time);
    for (const s of this.streams) s.m.material.uniforms.t.value = this.time;
    if (dt > 0) this.emit(dt);
    this.fx.update(dt);
    this.rig.update(dt, this.truck, sim);
    this.weather.update(this.time, stage.camera.position);
    if (mirror) this.rig.aimMirror(this.truck, sim.track.side);
    _a.copy(this.truck.root.position).lerp(this.rig.look, 0.35);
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
