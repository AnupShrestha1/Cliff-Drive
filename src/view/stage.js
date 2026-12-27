import * as THREE from 'three';
import { buildSky } from './terrain.js';
import { PHONE } from '../device.js';
import { FIXED, MOST, PICTURES, dots, Pace, remember, remembered, START } from './quality.js';
import { smooth } from '../sim/noise.js';

/** The renderer, the light and the air. One stage lives for the whole visit; levels come and go on it. */
export class Stage {
  constructor(canvas) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.92;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.info.autoReset = false;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(52, 1, 0.12, 3200);
    this.mirrorCams = [0, 1].map(() => new THREE.PerspectiveCamera(50, 0.7, 0.05, PHONE ? 260 : 900)); // the drop side, then the mountain side
    this.camera.layers.enable(1); // what is inside the cab, which the mirrors do not see (cabview.js)
    this.scene.add(this.camera);
    this.sun = new THREE.DirectionalLight('#fff', 3);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.045;
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 1);
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.scene.fog = new THREE.FogExp2('#ccd', 0.002);
    // each wing mirror is drawn to its own small picture, then flipped onto the screen like real glass
    this.glass = [0, 1].map(() => new THREE.WebGLRenderTarget(256, 384, { type: THREE.HalfFloatType, samples: 2 }));
    this.glassScene = new THREE.Scene();
    this.glassCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).translate(0, 0, -1), (this.glassMat = new THREE.MeshBasicMaterial({ map: this.glass[0].texture, fog: false, depthTest: false })));
    const uv = quad.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    quad.frustumCulled = false;
    this.glassScene.add(quad);
    this.frame = 0;
    this.pixel = 1;
    this.slow = 0;
    this.pace = PHONE && FIXED === null ? new Pace({ top: MOST, ...remembered() }) : null;
    this.setQuality(FIXED ?? this.pace?.level ?? START);
    this.resize();
  }

  setQuality(q) {
    this.quality = q; // the lightest is 0: see quality.js
    const { shadow: size, half } = PICTURES[q], s = this.sun.shadow;
    if (s.mapSize.x !== size || !PHONE) { s.mapSize.set(size, size); if (s.map) { s.map.dispose(); s.map = null; } }
    Object.assign(s.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 120 });
    s.camera.updateProjectionMatrix();
    this.half = half;
    this.resize();
  }

  resize(w = innerWidth, h = innerHeight) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    this.pixel = dots(this.quality, this.w, this.h, devicePixelRatio || 1);
    this.renderer.setPixelRatio(this.pixel);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
  }

  /** How thick the fog is, 0 (none but the haze every road has) to 1 (you see some 35 m, or a little more with the headlights on). */
  setFog(k, lights) {
    const t = this.theme, thick = lights ? 0.04 : 0.05;
    this.scene.fog.density = t.density * Math.pow(Math.max(1, thick / t.density), k);
    this.sky.material.uniforms.haze.value = smooth(0.1, 0.8, k);
    this.sun.intensity = t.sunI * (1 - 0.6 * k);
  }

  setTheme(t) {
    this.theme = t;
    if (this.sky) { this.scene.remove(this.sky); this.sky.geometry.dispose(); this.sky.material.dispose(); }
    this.sky = buildSky(t);
    this.scene.add(this.sky);
    this.scene.fog.color.set(t.fog);
    this.scene.fog.density = t.density;
    this.scene.background = new THREE.Color(t.fog);
    this.sun.color.set(t.sun);
    this.sun.intensity = t.sunI;
    this.hemi.color.set(t.amb[0]);
    this.hemi.groundColor.set(t.amb[1]);
    this.hemi.intensity = t.amb[2];
    this.sunDir = new THREE.Vector3(...t.sunDir).normalize();
    // reflections for paint, chrome and glass come from the sky itself
    const pm = new THREE.PMREMGenerator(this.renderer), s = new THREE.Scene(), dome = buildSky(t);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(90, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: t.amb[1] }));
    floor.position.y = -6;
    s.add(dome, floor);
    if (this.env) this.env.dispose();
    this.env = pm.fromScene(s, 0.02, 0.1, 200);
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = t.night ? 0.12 : 0.4;
    pm.dispose();
  }

  /** Keeps the shadow map centred on the action, snapped to whole texels so edges do not shimmer. */
  aimSun(at) {
    const texel = (this.half * 2) / this.sun.shadow.mapSize.x, d = this.sunDir;
    const right = _a.set(0, 1, 0).cross(d).normalize(), up = _b.crossVectors(d, right);
    const x = Math.round(at.dot(right) / texel) * texel, y = Math.round(at.dot(up) / texel) * texel, z = at.dot(d);
    this.sun.target.position.set(0, 0, 0).addScaledVector(right, x).addScaledVector(up, y).addScaledVector(d, z);
    this.sun.position.copy(this.sun.target.position).addScaledVector(d, 60);
    this.sun.target.updateMatrixWorld();
  }

  /** Builds every shader on this road while the shutter is still down, or the first bus or goat to come into sight would freeze the picture. */
  warm() { this.renderer.compile(this.scene, this.camera); }

  /**
   * Has every program made that this scene needs, for the screen, for a mirror (which needs its own) and for the sun's shadows.
   * All of them are started before any is waited for, so the machine can work on many at a time.
   */
  rehearse() {
    const r = this.renderer, [glass] = this.glass, [cam] = this.mirrorCams, mirror = (what) => { r.setRenderTarget(glass); r[what](this.scene, cam); r.setRenderTarget(null); };
    this.warm(); mirror('compile');
    this.rehearseShadows();
    this.render(); mirror('render');
  }
  /**
   * Every shadow is drawn with one material, and three.js only looks for the program that fits when it goes from single things to rows of the
   * same thing, or to rows in many colours. Whatever comes first after such a change decides, so here each kind gets to be the first.
   */
  rehearseShadows() {
    const g = new THREE.BoxGeometry(0.1, 0.1, 0.1), all = new THREE.Group(), map = new THREE.Texture(), away = new THREE.PerspectiveCamera(1, 1, 0.01, 0.02);
    const add = (o) => { o.castShadow = true; all.add(o); return o; }, row = (m) => add(new THREE.InstancedMesh(g, m, 1));
    row(new THREE.MeshBasicMaterial());
    for (const side of [THREE.FrontSide, THREE.DoubleSide]) for (const m of [new THREE.MeshBasicMaterial({ side }), new THREE.MeshBasicMaterial({ side, map })]) { add(new THREE.Mesh(g, m)); row(m); row(m).setColorAt(0, new THREE.Color()); }
    for (const o of all.children) if (o.isInstancedMesh) o.setMatrixAt(0, new THREE.Matrix4());
    all.position.copy(this.sun.target.position);
    away.position.set(0, 1e4, 0);
    this.scene.add(all);
    this.renderer.render(this.scene, away); // only the sun sees them
    this.scene.remove(all);
    for (const o of all.children) if (o.isInstancedMesh) o.dispose();
    g.dispose();
  }

  /** `mirrors`: where each wing mirror goes on screen, in the order of mirrorCams. */
  render(mirrors) {
    const r = this.renderer;
    r.info.reset();
    this.sky.position.copy(this.camera.position);
    r.setViewport(0, 0, this.w, this.h);
    r.setScissorTest(false);
    r.shadowMap.autoUpdate = true;
    r.render(this.scene, this.camera);
    if (!mirrors) return;
    // they take turns, so a frame never pays for more than one; a slow machine rests every other frame too
    const turn = this.frame++, every = this.quality && !PHONE ? 1 : 2;
    [].concat(mirrors).forEach(({ x, y, w, h }, i) => {
      const k = this.pixel, glass = this.glass[i], cam = this.mirrorCams[i], gw = Math.round(w * k), gh = Math.round(h * k);
      const resized = glass.width !== gw || glass.height !== gh;
      if (resized) glass.setSize(gw, gh);
      r.autoClear = true;
      if (resized || turn % (2 * every) === i * every) {
        r.shadowMap.autoUpdate = false;
        cam.aspect = w / h;
        cam.updateProjectionMatrix();
        this.sky.position.copy(cam.position);
        r.setRenderTarget(glass);
        r.render(this.scene, cam);
        r.setRenderTarget(null);
      }
      this.glassMat.map = glass.texture;
      r.setViewport(x, this.h - y - h, w, h);
      r.setScissor(x, this.h - y - h, w, h);
      r.setScissorTest(true);
      r.render(this.glassScene, this.glassCam);
      r.setScissorTest(false);
    });
  }

  /** Behind the shutter a phone that did well may go up a level. */
  rise() { if (this.pace?.up()) this.follow(); }
  follow() { this.setQuality(this.pace.level); remember(this.pace); return true; }

  /**
   * Steps quality down while the machine cannot keep up. Screens show 60, 30 or 20 pictures a second and nothing in between, so one step often
   * looks like no help at all: judge only once every step has been tried, and go back up if even the lightest is no faster (a 30 Hz screen, say).
   * Returns true when it changed something. Phones have their own way of choosing: Pace, in quality.js.
   */
  watch(ms, work, calm) {
    if (PHONE) {
      const p = this.pace, back = p?.back;
      if (p?.frame(ms, work, calm)) return this.follow();
      if (p && p.back !== back) remember(p); // it goes back later, but if the player leaves now, that is where the next visit starts
      return false;
    }
    if (this.settled) return false;
    this.long = ms > 120 ? (this.long || 0) + 1 : 0;
    if (this.long && this.long < 6) return false; // one long frame is a hiccup; a row of them is a very slow machine
    ms = Math.min(ms, 250);
    this.clock = (this.clock || 0) + ms;
    if (this.clock < 400) return false; // the frames just after a change are never typical
    this.avg = this.avg === undefined ? ms : this.avg + (ms - this.avg) * 0.02;
    if (this.clock < 2600) return false;
    const { avg } = this;
    this.clock = 0; this.avg = undefined;
    if (avg <= 21) return false;
    this.first ||= { avg, quality: this.quality };
    if (this.quality > 0) { this.setQuality(this.quality - 1); return true; }
    this.settled = true;
    if (avg < this.first.avg * 0.87) return false;
    this.setQuality(this.first.quality);
    return true;
  }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
