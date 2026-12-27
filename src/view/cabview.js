import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { A } from './assets.js';
import { PHONE } from '../device.js';
import { clamp } from '../sim/noise.js';
import CABS from './cabs.json' with { type: 'json' };

/*
 * The inside of the cab, seen from the driver's seat. The cab itself is the truck's own model; this brings it to life: needles over its painted
 * dials, wipers that wipe, rain on the windscreen, a picture in the wing mirrors and a goat that nods on the dashboard.
 * cabs.json says where all of that goes in each truck. It is measured from the models by tools/measure_cabs.mjs.
 */

/** Where the driver's eyes are [left, up, forward], how far down they look, and where the goat stands [left, forward]. */
const SEAT = {
  tipper: { at: [-0.587, 2.44, 2.42], tip: -0.15, goat: [-0.08, 3.52] },
  trike: { at: [-0.3, 2.36, 1.32], tip: -0.14, goat: [0.2, 2.25] },
  hauler: { at: [-0.54, 2.4, 1.08], tip: -0.17, goat: [0.0, 2.0] },
  rocket: { at: [-0.5, 2.4, 1.6], tip: -0.15, goat: [0.2, 2.52] },
  euro: { at: [0.555, 2.5, 2.42], tip: -0.14, goat: [-0.2, 3.5] },
  army: { at: [-0.5, 2.44, 1.3], tip: -0.17, goat: [0.15, 2.2] },
  longnose: { at: [0.52, 2.5, 1.58], tip: -0.2, goat: [-0.1, 2.5] },
  twelve: { at: [-0.5, 2.46, 2.72], tip: -0.14, goat: [0.35, 3.72] },
  electric: { at: [0.5, 2.46, 2.42], tip: -0.14, goat: [-0.15, 3.5] },
  dumper: { at: [0.45, 2.64, 1.58], tip: -0.15, goat: [-0.2, 2.6] },
};
export function seatOf(id) {
  const { at, tip } = SEAT[id], C = CABS[id], feet = C.screen ? [[C.screen.at, Math.hypot(...C.screen.y) / 2]] : Object.values(C.dials).map((d) => [d.at, d.r]);
  const low = Math.max(...feet.map(([p, r]) => Math.atan2(at[1] - p[1] + r, p[2] - at[2]))) + 0.02; // how far down one has to see to have every dial whole
  return { at: new THREE.Vector3(...at), tip, low, fov: 62 };
}

const INSIDE = 1; // the layer all this is on: the mirrors do not see it, or they would look into themselves
const FROM = (225 * Math.PI) / 180, SWEEP = (270 * Math.PI) / 180; // where every needle starts, and how far it can go
const HOT = 0.55; // brakes begin to fade here (Truck.fade)
const INK = '#f6f1df', DIM = '#b9c1c6', FACES = {
  speed: { max: 40, step: 10, minor: 4, label: 'km/h', big: true },
  rpm: { max: 30, step: 5, minor: 2, label: 'rpm x100', big: true, red: [0.82, 1] },
  load: { label: 'LOAD', ends: ['0', 'FULL'], red: [0, 0.25] },
  truck: { label: 'TRUCK', ends: ['0', 'OK'], red: [0, 0.25] },
  heat: { label: 'BRAKES', ends: ['C', 'H'], red: [HOT / 1.2, 1] },
};
const CELL = { speed: [0, 0, 256], rpm: [256, 0, 256], load: [0, 256, 128], truck: [128, 256, 128], heat: [256, 256, 128] };
const still = (o) => { o.userData.still = true; o.layers.set(INSIDE); return o; };
const v3 = () => new THREE.Vector3(), _a = v3(), _b = v3();

/** Takes the wipers off the cab of a loaded model, once, and hangs them on their own spindles. */
export function takeWipers(model, id) {
  if (model.wipers) return;
  model.wipers = true;
  const cab = model.scene.getObjectByName('Cab'), list = CABS[id].wipers, meshes = [];
  cab.traverse((o) => { if (o.isMesh && o.geometry.index) meshes.push(o); });
  const hangers = list.map((w, i) => { const g = new THREE.Group(); g.name = 'Wiper_' + i; g.position.fromArray(w.at).sub(cab.position); cab.add(g); return g; });
  for (const m of meshes) {
    const g = m.geometry, p = g.attributes.position, idx = g.index.array, rest = [], own = list.map(() => []);
    const box = new Int8Array(p.count).fill(-1), boxes = list.flatMap((w, k) => w.boxes.map((b) => [b, k]));
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + cab.position.x, y = p.getY(i) + cab.position.y, z = p.getZ(i) + cab.position.z;
      for (const [b, k] of boxes) if (x >= b[0] && x <= b[3] && y >= b[1] && y <= b[4] && z >= b[2] && z <= b[5]) { box[i] = k; break; }
    }
    for (let i = 0; i < idx.length; i += 3) { const k = box[idx[i]]; (k >= 0 && box[idx[i + 1]] === k && box[idx[i + 2]] === k ? own[k] : rest).push(idx[i], idx[i + 1], idx[i + 2]); }
    if (rest.length === idx.length) continue;
    g.setIndex(new THREE.BufferAttribute(new idx.constructor(rest), 1));
    own.forEach((tris, k) => {
      if (!tris.length) return;
      const part = new THREE.BufferGeometry();
      for (const n in g.attributes) part.setAttribute(n, g.attributes[n]); // the same points, only fewer of them drawn
      part.setIndex(new THREE.BufferAttribute(new idx.constructor(tris), 1));
      part.boundingSphere = new THREE.Sphere(_a.fromArray(list[k].at).sub(cab.position).clone(), 1.1);
      const o = new THREE.Mesh(part, m.material);
      o.position.copy(hangers[k].position).negate();
      o.userData.still = true;
      hangers[k].add(o);
    });
  }
}

export class CabView {
  constructor(tv) {
    const { spec } = tv, C = (this.C = CABS[spec.id]);
    this.tv = tv; this.id = spec.id; this.own = [];
    const cab = tv.n.Cab, root = (this.root = new THREE.Group());
    root.position.copy(cab.position).negate(); // cabs.json counts from the truck's own zero point
    root.visible = false;
    cab.add(root);
    this.v = { speed: 0, rpm: 0, load: 0, truck: 0, heat: 0 };
    if (C.screen) this.buildScreen(); else this.buildDials();
    this.buildWipers();
    this.buildMirrors();
    this.buildGoat();
    this.glassWas = tv.mats.Glass.opacity;
  }
  keep(...list) { this.own.push(...list); return list[0]; }
  canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = this.keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; return [c.getContext('2d'), t]; }
  mesh(geo, mat, to = this.root) { const m = still(new THREE.Mesh(this.keep(geo), mat)); to.add(m); return m; }

  // ---- dials
  /** A flat place on the dashboard: x to the right, y up, z towards the driver. */
  spot(d, lift) {
    const g = new THREE.Group(), x = _a.fromArray(d.x).normalize(), y = _b.fromArray(d.y).normalize().negate(), z = v3().crossVectors(x, y);
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    g.position.fromArray(d.at).addScaledVector(z, lift);
    this.root.add(g);
    return g;
  }
  buildDials() {
    const k = (this.k = PHONE ? 1 : 2), [g, tex] = this.canvas(512 * k, 384 * k);
    this.ink = g; this.tex = tex; tex.anisotropy = 4;
    g.scale(k, k); g.textAlign = 'center';
    this.faceMat = this.keep(new THREE.MeshBasicMaterial({ map: tex, fog: false }));
    this.needleMat = this.keep(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    const paint = (geo, c) => { const col = new THREE.Color(c), n = geo.attributes.position.count; geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [col.r, col.g, col.b][i % 3]), 3)); return geo.index ? geo.toNonIndexed() : geo; };
    const arrow = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.22, -0.07, 0, 0.82, -0.02, 0, 0.82, 0.02, 0, -0.22, -0.07, 0, 0.82, 0.02, 0, -0.22, 0.07, 0], 3)), cap = new THREE.CircleGeometry(0.11, 20).translate(0, 0, 0.02);
    cap.deleteAttribute('uv'); cap.deleteAttribute('normal');
    const needle = mergeGeometries([paint(arrow, '#ff5a24'), paint(cap, '#5b6469')]);
    this.needles = {};
    for (const [name, d] of Object.entries(this.C.dials)) {
      const at = this.spot(d, 0.003), [cx, cy, s] = CELL[name], face = new THREE.CircleGeometry(d.r, 40), uv = face.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + uv.getX(i) * s) / 512, 1 - (cy + (1 - uv.getY(i)) * s) / 384);
      this.mesh(face, this.faceMat, at);
      const n = (this.needles[name] = this.mesh(needle, this.needleMat, at));
      n.scale.setScalar(d.r); n.position.z = 0.004;
    }
    this.said = {};
    for (const name of Object.keys(this.C.dials)) this.face(name);
  }
  /** Paints one dial. `gear` and `hot` are words on it that change. */
  face(name, gear = '1', hot = false) {
    const { ink: g } = this, F = FACES[name], [x, y, s] = CELL[name], R = s / 2, n = F.big ? (F.max / F.step) * F.minor : 8;
    const at = (r, f) => { const a = FROM - f * SWEEP; return [Math.cos(a) * r * R, -Math.sin(a) * r * R]; };
    const say = (t, u, v, size, color = INK, weight = 600) => { g.font = `${weight} ${size * R}px "Barlow Condensed", sans-serif`; g.fillStyle = color; g.fillText(t, u, v); };
    g.save(); g.beginPath(); g.rect(x, y, s, s); g.clip(); g.translate(x + R, y + R);
    const back = g.createRadialGradient(0, -R * 0.3, R * 0.1, 0, 0, R); back.addColorStop(0, '#22282b'); back.addColorStop(1, '#0b0e10');
    g.fillStyle = back; g.fillRect(-R, -R, s, s);
    g.lineWidth = R * 0.07; g.strokeStyle = '#8f989c'; g.beginPath(); g.arc(0, 0, R * 0.965, 0, 7); g.stroke();
    if (F.red) { g.strokeStyle = '#d8351f'; g.lineWidth = R * 0.08; g.beginPath(); g.arc(0, 0, R * 0.84, -(FROM - F.red[0] * SWEEP), -(FROM - F.red[1] * SWEEP)); g.stroke(); }
    for (let i = 0; i <= n; i++) {
      const f = i / n, major = F.big ? i % F.minor === 0 : i % 4 === 0, [a, b] = at(0.88, f), [c, d] = at(major ? 0.72 : 0.79, f);
      g.strokeStyle = INK; g.lineWidth = R * (major ? 0.05 : 0.026); g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke();
      if (major && F.big) { const [p, q] = at(0.53, f); say(String((i / F.minor) * F.step), p, q + R * 0.09, 0.27); }
    }
    if (F.big) {
      const lone = !this.C.dials.rpm;
      say(F.label, 0, R * 0.36, 0.17, DIM);
      if (name === 'rpm') say(gear, 0, R * 0.78, 0.5, '#ffc629', 700);
      if (name === 'speed') { if (lone) say(gear, 0, R * 0.65, 0.36, '#ffc629', 700); say('BRAKES', 0, R * (lone ? 0.84 : 0.66), 0.18, hot ? '#ff4a33' : '#3a2826', 700); }
    } else {
      say(F.label, 0, R * 0.66, 0.32, name === 'heat' && hot ? '#ff4a33' : INK);
      say(F.ends[0], -R * 0.42, R * 0.24, 0.26, DIM); say(F.ends[1], R * 0.42, R * 0.24, 0.26, DIM);
    }
    g.restore();
    this.tex.needsUpdate = true;
  }

  /** The two newest trucks have a screen instead, with everything on it. */
  buildScreen() {
    const { screen: S } = this.C, w = Math.hypot(...S.x), h = Math.hypot(...S.y), W = PHONE ? 640 : 1024, [g, tex] = this.canvas(W, Math.round((W * h) / w));
    this.ink = g; this.tex = tex; tex.anisotropy = 4;
    g.scale(W / 1000, W / 1000); this.H = (1000 * h) / w;
    this.faceMat = this.keep(new THREE.MeshBasicMaterial({ map: tex, fog: false }));
    this.mesh(new THREE.PlaneGeometry(w, h), this.faceMat, this.spot(S, 0.003));
    this.wait = 0;
  }
  drawScreen(gear, hot) {
    const { ink: g, v, H } = this, tone = this.id === 'electric' ? '#59f7cf' : '#5cc2ff', key = [Math.round(v.speed * 40), Math.round(v.rpm * 60), gear, hot, Math.round(v.load * 20), Math.round(v.truck * 20), Math.round(v.heat * 20)].join();
    if (key === this.key) return;
    this.key = key;
    const say = (t, x, y, size, color = '#f4fbff', weight = 600) => { g.font = `${weight} ${size}px "Barlow Condensed", sans-serif`; g.fillStyle = color; g.fillText(t, x, y); };
    const ring = (x, f, big, small, red) => {
      const y = H * 0.5, R = H * 0.41, arc = (a, b, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, R, -(FROM - a * SWEEP), -(FROM - b * SWEEP)); g.stroke(); };
      arc(0, 1, '#22343d', 16); if (red) arc(red, 1, '#7a2a1c', 16); arc(0, clamp(f, 0.004, 1), red && f > red ? '#ff5a35' : tone, 16);
      say(big, x, y + 26, 104, '#fff', 700); say(small, x, y + 66, 32, tone);
    };
    const bar = (y, name, f, bad) => { say(name, 500 - 98, y + 17, 25, DIM); g.fillStyle = '#22343d'; g.fillRect(455, y, 150, 17); g.fillStyle = bad ? '#ff5a35' : tone; g.fillRect(455, y, 150 * clamp(f, 0, 1), 17); };
    const back = g.createLinearGradient(0, 0, 0, H); back.addColorStop(0, '#0a1d29'); back.addColorStop(1, '#03080c');
    g.textAlign = 'center'; g.fillStyle = back; g.fillRect(0, 0, 1000, H);
    ring(185, v.speed, String(Math.round(v.speed * 40)), 'km/h');
    ring(815, v.rpm, String(Math.round(v.rpm * 30)), this.id === 'electric' ? 'motor' : 'rpm x100', 0.82);
    say(gear, 500, H * 0.4, 112, '#ffc629', 700);
    const y = H * 0.52, step = H * 0.13;
    bar(y, 'LOAD', v.load, v.load < 0.25); bar(y + step, 'TRUCK', v.truck, v.truck < 0.25); bar(y + step * 2, 'BRAKES', v.heat, hot);
    this.tex.needsUpdate = true;
  }

  // ---- windscreen
  buildWipers() {
    const { glass: G, wipers } = this.C;
    this.arms = wipers.map((w, i) => this.tv.n['Wiper_' + i]);
    for (const a of this.arms) a.traverse((o) => { o.castShadow = false; });
    this.axis = v3().set(0, -G.lean, 1).normalize(); // straight out of the glass
    this.arc = wipers.length === 1 ? 1.95 : 1.4;
    this.sweep = this.swing = 0;
    // rain is painted on a picture that lies on the panes themselves, so the pillars and the dashboard hide it as they should
    const w = G.hi[0] - G.lo[0], h = (G.hi[1] - G.lo[1]) * Math.hypot(1, G.lean), W = PHONE ? 640 : 1280, [g, tex] = this.canvas(W, Math.round((W * h) / w));
    tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
    this.wet = { g, tex, w, h, S: W / w, drops: [], dirty: false };
    const pos = [], uv = [], p = [v3(), v3(), v3()], n = v3(), eye = this.tv.eye.at, off = this.tv.n.Glass.position;
    this.tv.n.Glass.traverse((o) => {
      if (!o.isMesh) return;
      const P = o.geometry.attributes.position, I = o.geometry.index;
      for (let i = 0; i < I.count; i += 3) {
        p.forEach((q, k) => q.fromBufferAttribute(P, I.getX(i + k)).add(off));
        n.crossVectors(_a.subVectors(p[1], p[0]), _b.subVectors(p[2], p[0])).normalize();
        if (Math.abs(n.z) < 0.6 || p.some((q) => q.z < eye.z)) continue;
        for (const q of p) { pos.push(q.x, q.y, q.z - 0.004); uv.push((G.hi[0] - q.x) / w, (q.y - G.lo[1]) / (G.hi[1] - G.lo[1])); }
      }
    });
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    this.wetMat = this.keep(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.pane = this.mesh(geo, this.wetMat);
    this.pane.renderOrder = 5; this.pane.visible = false;
    const make = (paint) => { const c = document.createElement('canvas'); c.width = c.height = 48; paint(c.getContext('2d')); return c; };
    this.bead = make((x) => {
      let q = x.createRadialGradient(24, 30, 3, 24, 24, 23); q.addColorStop(0, 'rgba(225,238,244,.34)'); q.addColorStop(0.72, 'rgba(150,172,184,.3)'); q.addColorStop(0.9, 'rgba(24,34,40,.5)'); q.addColorStop(1, 'rgba(24,34,40,0)');
      x.fillStyle = q; x.fillRect(0, 0, 48, 48);
      q = x.createRadialGradient(17, 15, 0, 17, 15, 8); q.addColorStop(0, 'rgba(255,255,255,.85)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, 48, 48);
    });
    this.flake = make((x) => { const q = x.createRadialGradient(24, 24, 2, 24, 24, 23); q.addColorStop(0, 'rgba(255,255,255,.92)'); q.addColorStop(0.55, 'rgba(246,250,252,.62)'); q.addColorStop(1, 'rgba(246,250,252,0)'); x.fillStyle = q; x.fillRect(0, 0, 48, 48); });
  }
  /** One stroke out and back takes 1.3 s; switched off in the middle of one, the arms go home first. Returns how far out they were before. */
  wipe(dt, on) {
    const was = this.swing;
    if (on || this.sweep > 0) { this.sweep += dt / 1.3; if (this.sweep >= 1) this.sweep = on ? this.sweep - 1 : 0; }
    this.swing = (1 - Math.cos(this.sweep * Math.PI * 2)) / 2;
    if (was !== this.swing) this.arms.forEach((a, i) => a.quaternion.setFromAxisAngle(this.axis, this.C.wipers[i].to * this.swing * this.arc));
    return was;
  }
  /** Rain, or snow, settles on the glass (all in metres, from the driver's top left corner); the wipers push it off again. */
  rain(dt, fall, snow, was) {
    const { g, tex, w, h, S } = this.wet, { glass: G, wipers } = this.C, { drops } = this.wet;
    if (fall) for (let n = fall * dt * 75 + Math.random(); n >= 1 && drops.length < 420; n--) drops.push({ x: Math.random() * w, y: Math.random() * h, r: (snow ? 0.007 : 0.005) + Math.random() ** 2 * 0.011, run: !snow && Math.random() < 0.12 ? 0.04 + Math.random() * 0.09 : 0 });
    if (!drops.length && !this.wet.dirty) { this.pane.visible = false; return; }
    this.pane.visible = this.tv.n.Glass.visible;
    const a = was * this.arc, b = this.swing * this.arc, lo = Math.min(a, b) + 0.02, hi = Math.max(a, b) + 0.2, moving = was !== this.swing;
    const gone = (d) => moving && wipers.some((q) => { const dx = (G.hi[0] - d.x - q.at[0]) * q.to, dy = h - d.y - (q.at[1] - G.lo[1]), t = Math.atan2(dy, dx), r = Math.hypot(dx, dy); return t > lo && t < hi && r < q.reach + 0.02 && r > 0.1; });
    this.wet.drops = drops.filter((d) => { if (d.run) d.y += d.run * dt; return d.y < h && !gone(d); });
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    const pic = snow ? this.flake : this.bead;
    for (const d of this.wet.drops) { const r = d.r * S, long = d.run ? 1.5 : 1; g.drawImage(pic, d.x * S - r, d.y * S - r * long, r * 2, r * 2 * long); }
    this.wet.dirty = this.wet.drops.length > 0;
    tex.needsUpdate = true;
  }

  // ---- mirrors and the goat
  buildMirrors() {
    const M = this.C.mirror;
    this.panes = [1, -1].map((s) => {
      const hang = this.tv.n[s > 0 ? 'Mirror_L' : 'Mirror_R'], w = M.hi[0] - M.lo[0], h = M.hi[1] - M.lo[1];
      const geo = new THREE.PlaneGeometry(w * 0.97, h * 0.97).rotateY(Math.PI), uv = geo.attributes.uv; // it looks back; and left and right change places, as in any mirror
      for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
      const m = this.mesh(geo, this.keep(new THREE.MeshBasicMaterial({ fog: false })), hang);
      m.position.set((s * (M.lo[0] + M.hi[0])) / 2, (M.lo[1] + M.hi[1]) / 2, M.lo[2] - 0.004);
      m.visible = false;
      return m;
    });
  }
  /** Shows in the wing mirrors what the two mirror cameras see: `glass`, the drop side first. */
  reflect(glass, side) {
    this.panes.forEach((m, i) => {
      m.visible = !!glass;
      if (!glass) return;
      const t = glass[(i === 0) === (side < 0) ? 0 : 1].texture;
      if (m.material.map !== t) { m.material.map = t; m.material.needsUpdate = true; }
    });
  }
  buildGoat() {
    const src = A.gltf.traffic?.scene.getObjectByName('Goat');
    if (!src) return;
    const { goat: [x, z], at: eye } = SEAT[this.id], G = (this.goat = new THREE.Group()), size = 0.2, body = [];
    src.updateMatrixWorld(true);
    const back = src.matrixWorld.clone().invert(), head = src.getObjectByName('Goat_Head');
    let mat;
    src.traverse((o) => { if (!o.isMesh) return; mat ||= o.material; if (o !== head && o.parent !== head) body.push(o.geometry.clone().applyMatrix4(o.matrixWorld.clone().premultiply(back))); });
    this.mesh(mergeGeometries(body), mat, G);
    const own = [];
    head.traverse((o) => { if (o.isMesh) own.push(o.geometry); });
    this.nodder = new THREE.Group(); this.nodder.position.copy(head.position); G.add(this.nodder);
    for (const g of own) this.nodder.add(still(new THREE.Mesh(g, mat)));
    // it stands on whatever is under that place on the dashboard
    const { tv } = this, ray = new THREE.Raycaster(new THREE.Vector3(x, eye[1] - 0.05, z), new THREE.Vector3(0, -1, 0)), hits = [];
    tv.root.updateMatrixWorld(true);
    tv.n.Cab.traverse((o) => { if (o.isMesh && !o.userData.still) o.raycast(ray, hits); });
    hits.sort((a, b) => a.distance - b.distance);
    G.position.set(x, hits[0] ? hits[0].point.y : eye[1] - 0.45, z);
    G.scale.setScalar(size);
    G.rotation.y = Math.atan2(eye[0] - x, eye[2] - z) + 0.5;
    this.root.add(G);
    this.nod = { x: 0, v: 0, y: 0, w: 0 };
  }

  /** `on`: the driver's view is what is on screen. `glass`: the two mirror pictures, if they are being drawn. */
  update(on, dt, sim, { night = false, fall = 0, snow = false, wipers = false, glass = null } = {}) {
    const t = sim.truck, { v, tv } = this, was = this.wipe(dt, wipers);
    if (this.root.visible !== on) { this.root.visible = on; tv.mats.Glass.opacity = on ? 0.05 : this.glassWas; tv.bounce.position.y = on ? 3.4 : 2.2; this.was = null; if (!on) this.wet.drops.length = 0; this.wet.dirty = true; }
    // (from the seat, the glow of the headlamps on the road comes from above the roof, or it would light up the ceiling)
    this.reflect(on ? glass : null, sim.track.side);
    if (!on) return;
    const go = (k, f, rate = 9) => { v[k] += (clamp(f, 0, 1.03) - v[k]) * Math.min(1, dt * rate); };
    go('speed', (Math.abs(t.speed) * 3.6) / 40); go('rpm', t.dead ? 0 : t.rpm / 3000);
    go('load', sim.load.inBed / Math.max(1, sim.total), 4); go('truck', 1 - t.damage / 100, 4); go('heat', sim.heat / 1.2, 4);
    const gear = t.gear < 0 ? 'R' : String(t.gear), hot = sim.heat > HOT;
    if (this.C.screen) { if ((this.wait -= dt) <= 0) { this.wait = 0.08; this.drawScreen(gear, hot); } }
    else {
      for (const k in this.needles) this.needles[k].rotation.z = FROM - v[k] * SWEEP;
      if (this.said.gear !== gear || this.said.hot !== hot) { this.said = { gear, hot }; for (const k of ['speed', 'rpm', 'heat']) if (this.needles[k]) this.face(k, gear, hot); }
    }
    const lit = night ? 0.62 : 0.9;
    this.faceMat.color.setScalar(lit); this.needleMat?.color.setScalar(night ? 0.8 : 1);
    this.wetMat.color.setScalar(night ? 0.3 : 1);
    if (dt <= 0) return;
    this.rain(dt, fall, snow, was);
    // bumps, brakes and bends shove the goat's head about on its spring
    if (!this.goat) return;
    const now = { s: t.speed, y: t.vel.y }, w = this.was || now, push = clamp((now.s - w.s) / dt, -14, 14), jolt = clamp((now.y - w.y) / dt, -30, 30), N = this.nod, h = Math.min(dt, 1 / 30);
    this.was = now;
    N.v += (-150 * N.x - 2.6 * N.v + push * 26 + jolt * 9) * h; N.x = clamp(N.x + N.v * h, -20, 20);
    N.w += (-120 * N.y - 2.2 * N.w + t.steer * t.speed * 60 + jolt * 5) * h; N.y = clamp(N.y + N.w * h, -20, 20);
    this.nodder.rotation.set(N.x * 0.03, 0, N.y * 0.025);
  }

  /** Is this point of the cab (in the truck's space) where the driver sits? Blows from outside leave it alone, or the dashboard would come through the dials. */
  shields(p) { const z = this.C.screen ? this.C.screen.at[2] : this.C.dials.speed.at[2]; return Math.abs(p.x) < 0.98 && p.y > 1.2 && p.y < 2.75 && p.z < z + 0.14 && p.z > z - 1.7; }

  dispose() { for (const o of this.own) o.dispose(); }
}
