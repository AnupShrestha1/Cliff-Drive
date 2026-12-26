import * as THREE from 'three';
import { buildSky } from './terrain.js';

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
    this.mirrorCam = new THREE.PerspectiveCamera(50, 0.7, 0.05, 900);
    this.scene.add(this.camera);
    this.sun = new THREE.DirectionalLight('#fff', 3);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.045;
    this.hemi = new THREE.HemisphereLight('#fff', '#888', 1);
    this.scene.add(this.sun, this.sun.target, this.hemi);
    this.scene.fog = new THREE.FogExp2('#ccd', 0.002);
    // the wing mirror is drawn to its own small picture, then flipped onto the screen like real glass
    this.glass = new THREE.WebGLRenderTarget(256, 384, { type: THREE.HalfFloatType, samples: 2 });
    this.glassScene = new THREE.Scene();
    this.glassCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).translate(0, 0, -1), new THREE.MeshBasicMaterial({ map: this.glass.texture, fog: false, depthTest: false }));
    const uv = quad.geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    quad.frustumCulled = false;
    this.glassScene.add(quad);
    this.frame = 0;
    this.quality = 2; // 2 full, 1 lighter, 0 lightest
    this.pixel = 1;
    this.slow = 0;
    this.setQuality(2);
    this.resize();
  }

  setQuality(q) {
    this.quality = q;
    const size = [1024, 1536, 2048][q], half = [16, 20, 24][q], s = this.sun.shadow;
    s.mapSize.set(size, size);
    if (s.map) { s.map.dispose(); s.map = null; }
    Object.assign(s.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 120 });
    s.camera.updateProjectionMatrix();
    this.half = half;
    this.resize();
  }

  resize(w = innerWidth, h = innerHeight) {
    this.w = Math.max(1, w);
    this.h = Math.max(1, h);
    const cap = [1, 1.35, 1.75][this.quality];
    this.pixel = Math.min(devicePixelRatio || 1, cap);
    this.renderer.setPixelRatio(this.pixel);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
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

  render(mirror) {
    const r = this.renderer;
    r.info.reset();
    this.sky.position.copy(this.camera.position);
    r.setViewport(0, 0, this.w, this.h);
    r.setScissorTest(false);
    r.shadowMap.autoUpdate = true;
    r.render(this.scene, this.camera);
    if (mirror) {
      const { x, y, w, h } = mirror, k = this.pixel;
      if (this.glass.width !== Math.round(w * k) || this.glass.height !== Math.round(h * k)) this.glass.setSize(Math.round(w * k), Math.round(h * k));
      r.autoClear = true;
      if (this.frame++ % 2 === 0) {
        r.shadowMap.autoUpdate = false;
        this.mirrorCam.aspect = w / h;
        this.mirrorCam.updateProjectionMatrix();
        this.sky.position.copy(this.mirrorCam.position);
        r.setRenderTarget(this.glass);
        r.render(this.scene, this.mirrorCam);
        r.setRenderTarget(null);
      }
      r.setViewport(x, this.h - y - h, w, h);
      r.setScissor(x, this.h - y - h, w, h);
      r.setScissorTest(true);
      r.render(this.glassScene, this.glassCam);
      r.setScissorTest(false);
    }
  }

  /** Steps quality down if the machine cannot keep up, and back up again if that turns out not to help (a 30 Hz screen, say). */
  watch(ms) {
    if (ms > 120 || this.settled) return;
    this.avg = this.avg === undefined ? ms : this.avg + (ms - this.avg) * 0.02;
    this.clock = (this.clock || 0) + ms;
    if (this.clock < 3000) return;
    if (this.before && this.avg > this.before * 0.87) { this.setQuality(this.quality + 1); this.settled = true; return; }
    this.before = 0;
    if (this.avg > 23 && this.quality > 0) { this.before = this.avg; this.setQuality(this.quality - 1); this.avg = undefined; }
    this.clock = 0;
  }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
