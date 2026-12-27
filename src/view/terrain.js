import * as THREE from 'three';
import { rng, noise2, noise1, fbm2, ridged3, smooth, clamp, lerp } from '../sim/noise.js';
import { A } from './assets.js';
import { PHONE } from '../device.js';
import { PICTURES, START } from './quality.js';
import { sliceSheet, scatterMeshes, hideFar } from './chunks.js';

/** Ground material: rock, dirt and grass blended per vertex and projected from the sides, so cliffs never look stretched. */
export function groundMaterial(theme, look) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0, color: '#ffffff' });
  const u = {
    tRock: { value: A.tex.rock }, tRockN: { value: A.tex.rock_n }, tDirt: { value: A.tex.dirt }, tDirtN: { value: A.tex.dirt_n }, tGrass: { value: A.tex.grass },
    cRock: { value: new THREE.Color(theme.rock) }, cDirt: { value: new THREE.Color(theme.dirt) }, cGrass: { value: new THREE.Color(theme.grass) }, uSnow: { value: theme.snow || 0 },
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 mixw; varying vec4 vMix; varying vec3 vWp; varying vec3 vWn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = mixw; vWp = (modelMatrix * vec4(position, 1.)).xyz; vWn = normalize(mat3(modelMatrix) * normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vMix; varying vec3 vWp; varying vec3 vWn;
      uniform sampler2D tRock, tRockN, tDirt, tDirtN, tGrass; uniform vec3 cRock, cDirt, cGrass; uniform float uSnow;
      vec3 gN; float gWet;`)
      .replace('#include <map_fragment>', `
      vec3 wn = normalize(vWn);
      vec2 ux = vWp.zy / 10.5, uz = vWp.xy / 10.5 + .37, ug = vWp.xz;
      float kz = smoothstep(.35, .75, abs(wn.z) / (abs(wn.x) + abs(wn.z) + .001));
      vec3 rk = texture2D(tRock, ux).rgb; vec3 rn = texture2D(tRockN, ux).xyz * 2. - 1.;
      vec3 nr = vec3(0., rn.y, rn.x);
      ${!look.sides ? '' : `if (kz > .01) { rk = mix(rk, texture2D(tRock, uz).rgb, kz); vec3 r2 = texture2D(tRockN, uz).xyz * 2. - 1.; nr = mix(nr, vec3(r2.x, r2.y, 0.), kz); }`}
      float macro = texture2D(tRock, ux * .173 + .2).g;
      float fine = texture2D(tRock, (kz > .5 ? uz : ux) * 3.7 + .1).g; rk *= mix(.8, 1.22, fine);
      ${PHONE ? '' : 'rk = mix(rk, texture2D(tRock, ux * .41 + .6).rgb, .3);'}
      rk *= mix(.62, 1.35, macro) * cRock;
      vec3 dt = texture2D(tDirt, ug / 3.3).rgb; vec3 dn = texture2D(tDirtN, ug / 3.3).xyz * 2. - 1.;
      dt *= mix(.8, 1.2, ${PHONE ? 'macro' : 'texture2D(tDirt, ug / 23.).g * 1.35'}) * cDirt;
      vec3 gr = texture2D(tGrass, ug / 3.9).rgb * mix(.72, 1.3, ${PHONE ? 'macro' : 'texture2D(tGrass, ug / 31.).g * 2.'}) * 1.35 * cGrass;
      float away = smoothstep(45., 240., distance(vWp, cameraPosition)); // far off, one blade pattern repeated a thousand times is all you see: melt it into broad patches
      vec2 uw = mat2(.8, .6, -.6, .8) * ug;
      if (away > .01) gr = mix(gr, texture2D(tGrass, uw / 5., 5.).rgb * 1.35 * cGrass * mix(.7, 1.35, ${PHONE ? 'texture2D(tRock, uw / 310.).g' : 'texture2D(tRock, uw / 310.).g * .6 + texture2D(tRock, ug.yx / 97. + .3).g * .5'}), away);
      gr = mix(gr, vec3(.70, .75, .82) * (.8 + .3 * macro), uSnow);
      // let the rock's own relief decide where grass and dirt settle
      float hgt = dot(rk, vec3(.33));
      float g = smoothstep(.3, .7, vMix.z + (hgt - .35) * -.7 + (gr.g - .3) * .4);
      float d = smoothstep(.3, .7, vMix.y + (dt.g - .5) * .35) * smoothstep(.22, .5, wn.y);
      vec3 col = mix(rk, dt, d); col = mix(col, gr, g * (1. - d * .35));
      gWet = vMix.w;
      col *= mix(1., .5, gWet); col *= vMix.x;
      diffuseColor.rgb *= col;
      gN = normalize(wn + nr * .95 * (1. - d) * (1. - g) + vec3(dn.x, 0., dn.y) * .8 * d * (1. - gWet * .5) + vec3(dn.y, 0., dn.x) * .25 * g);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .28, gWet * .85);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);');
  };
  m.customProgramCacheKey = () => 'ground' + (look.sides ? 0 : 1) + (PHONE ? 'p' : '');
  return m;
}

/** Runs a piece of work that was written to be done in slices from start to end at once. */
export function rush(work) { let r; do r = work.next(); while (!r.done); return r.value; }

/** A sheet of ground as something to draw. `pad`: that many rows at each end are only there to get the light right, and are not drawn. */
export const sheetGeometry = (...a) => rush(sheetWork(...a));
export function* sheetWork(track, s, name, theme, pad = 0) {
  const g = new THREE.BufferGeometry();
  let P = s.pos;
  if (name === 'road') { // the cliffs have half as many rows: where the road plunges into a gully, line the rows in between up with them or daylight shows through
    P = s.pos.slice();
    const w = s.cols * 3;
    for (let r = 1; r < s.rows - 1; r += 2) {
      const z = s.z0 + r * s.dz;
      if (Math.abs(track.gap(z - s.dz) - track.gap(z + s.dz)) < 0.01) continue;
      for (let k = 0; k < w; k++) P[r * w + k] = (s.pos[(r - 1) * w + k] + s.pos[(r + 1) * w + k]) / 2;
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setIndex(new THREE.BufferAttribute(s.idx, 1));
  g.computeVertexNormals();
  const quads = (s.cols - 1) * 6;
  if (pad) g.setIndex(new THREE.BufferAttribute(s.idx.slice(pad * quads, (s.rows - 1 - pad) * quads), 1));
  const n = s.pos.length / 3, w = new Float32Array(n * 4), nor = g.attributes.normal.array, seed = track.seed;
  for (let i = 0; i < n; i++) {
    if (i % 200 === 199) yield;
    const x = s.pos[i * 3], y = s.pos[i * 3 + 1], z = s.pos[i * 3 + 2], ny = nor[i * 3 + 1], u = s.u[i];
    let shade = 1, dirt = 0, grass = 0, wet = 0;
    const patch = fbm2(x * 0.11 + z * 0.13, y * 0.1 + z * 0.05, seed + 70, 3);
    if (name === 'road') {
      const hd = track.halfDrop(z), hw = track.halfWall(z), e = Math.min(u + hd, hw - u);
      const yard = track.inYard(z);
      dirt = 1;
      const crown = Math.exp(-((u / 0.42) ** 2)) * 0.5;
      grass = clamp((0.55 - e) * 1.1 + patch * 0.9 + crown * (0.6 + patch), 0, 1) * clamp(theme.green * 1.5, 0.35, 1) * (1 - yard) * (1 - Math.min(1, track.zoneSum('mud', z, 3) + track.water(z, 3) + track.zoneSum('loose', z, 3)));
      if (theme.snow) grass = clamp(track.zoneSum('ice', z, 4) * 0.5 + (0.9 - e) * 0.9 + patch * 0.5, 0, 1);
      wet = clamp(track.wet(z) * (0.8 + patch) + (theme.wetness || 0) * (0.35 + patch * 0.8) + track.zoneSum('ice', z, 4) * 0.9, 0, 1);
      const rut = Math.exp(-(((Math.abs(u) - 0.98) / 0.34) ** 2));
      shade = (1 + 0.14 * track.zoneSum('loose', z, 3)) - rut * 0.16 * (1 - yard) - 0.12 * smooth(0.5, 0, e) - 0.35 * track.gap(z);
      if (track.gap(z) > 0.2) { dirt = 0.2; grass = 0; }
      const slide = track.zoneSum('slide', z, 4);
      if (slide > 0.05) dirt = 1;
    } else {
      const d = Math.abs(u);
      const flat = smooth(0.3, 0.78, ny);
      grass = clamp(flat * (0.35 + theme.green) + patch * 1.1 - 0.28 + theme.green * 0.55 * (track.steep > 1.2 ? 1 : 0.6) - 0.3, 0, 1);
      if (theme.snow) grass = clamp(smooth(0.18, 0.6, ny) + patch * 0.6 - 0.1, 0, 1);
      dirt = clamp((name === 'drop' ? 1.2 - d * 1.1 : 0.9 - d * 0.9) + (flat - 0.5) * 0.35 + patch * 0.3, 0, 1);
      const water = track.water(z, 2);
      wet = clamp(water * smooth(0.9, 0.2, Math.abs(patch)) * (name === 'wall' ? smooth(40, 10, u) : smooth(30, 0, d)) + (theme.wetness || 0) * 0.5 * (0.5 + patch), 0, 1);
      if (water > 0.4) grass *= 0.4;
      const cave = ridged3(z * 0.33, y * 0.24, 4.5, seed + (name === 'drop' ? 44 : 64), 2);
      shade = lerp(1.08, 0.62, smooth(0.62, 0.32, cave)) * (name === 'wall' ? 0.82 + 0.18 * smooth(0, 3, u) : 1);
    }
    w[i * 4] = shade; w[i * 4 + 1] = dirt; w[i * 4 + 2] = grass; w[i * 4 + 3] = wet;
  }
  g.setAttribute('mixw', new THREE.BufferAttribute(w, 4));
  return g;
}

const CELLS = { // foliage atlas: u0, v0, u1, v1, width, height in metres, planes
  dry: [0, 0.75, 0.25, 1, 1.7, 1.7], shrub: [0.25, 0.75, 0.5, 1, 1.9, 1.9], tuft: [0.5, 0.75, 0.75, 1, 0.9, 0.9], flower: [0.75, 0.75, 1, 1, 1.5, 1.5],
  tree: [0, 0, 0.5, 0.5, 7, 7], pine: [0.5, 0, 0.75, 0.5, 4.2, 8.4], bare: [0.75, 0, 1, 0.5, 2.7, 5.4],
};
function plantGeometry([u0, v0, u1, v1, w, h], planes) {
  const pos = [], uv = [], nor = [], idx = [];
  for (let i = 0; i < planes; i++) {
    const a = (i / planes) * Math.PI, c = (Math.cos(a) * w) / 2, s = (Math.sin(a) * w) / 2, b = pos.length / 3;
    pos.push(-c, -0.06 * h, -s, c, -0.06 * h, s, c, h * 0.94, s, -c, h * 0.94, -s);
    uv.push(u0 + 0.003, v0 + 0.003, u1 - 0.003, v0 + 0.003, u1 - 0.003, v1 - 0.003, u0 + 0.003, v1 - 0.003);
    for (const [k, y] of [[-1, 0.55], [1, 0.55], [1, 1], [-1, 1]]) { const l = Math.hypot(c * k, y * w, s * k); nor.push((c * k) / l, (y * w) / l, (s * k) / l); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

export function buildTerrain(track, theme, { look = PICTURES[START] } = {}) {
  const root = new THREE.Group(), L = track.length;
  const mat = groundMaterial(theme, look);
  const main = track.build();
  const add = (sheets, cut = 80) => {
    for (const [name, s] of Object.entries(sheets)) {
      for (const g of sliceSheet(sheetGeometry(track, s, name, theme), s, cut)) {
        const m = new THREE.Mesh(g, mat);
        m.receiveShadow = true;
        m.castShadow = name !== 'drop';
        root.add(m);
      }
    }
  };
  add(main);
  add(track.build([-194, -14], 3), 999);
  add(track.build([L + 14, L + 194], 3), 999);

  const waterY = track.hy(L / 2) + theme.waterY;
  root.add(new THREE.Mesh(rush(valleyWork(track, theme, { nx: 44, nz: 72, zA: -700, zB: L + 700, waterY, bend: (z) => track.cx(clamp(z, 0, L)) })), mat));

  const water = waterMesh(track, theme, waterY);
  water.position.z = L / 2;
  root.add(water);

  const flora = new Flora(theme, look);
  for (const m of rush(flora.grow(track, [main], { z0: -30, span: L + 60, len: L }, rng(track.seed + 5), waterY, 80))) root.add(m);
  return { root, mat, water, waterY, tick: (t, eye) => { flora.uTime.value = t; water.material.uniforms.uTime.value = t; if (eye) hideFar(flora.small, eye); } };
}

/** The far side of the valley, nx points out by nz along, from zA to zB; with `pad`, a row more at each end that only the light needs. */
export function* valleyWork(track, theme, { nx, nz, zA, zB, waterY, bend, pad = 0 }) {
  const side = -track.side, x0 = 95, kind = theme.far, rows = nz + pad * 2;
  const pos = new Float32Array(nx * rows * 3), idx = [], mixw = new Float32Array(nx * rows * 4);
  for (let j = 0; j < rows; j++) {
    if (pad) yield;
    for (let i = 0; i < nx; i++) {
      const n = j * nx + i, t = i / 43, out = x0 + Math.pow(t, 1.55) * 1500, z = lerp(zA, zB, (j - pad) / (nz - 1));
      const rg = ridged3(out * 0.0034, 0.3, z * 0.0034, track.seed + 90, 5), f = fbm2(out * 0.011, z * 0.011, track.seed + 91, 4);
      let y;
      if (kind === 'coast') { const isle = fbm2(out * 0.0021 + 3, z * 0.0021, track.seed + 92, 3); y = waterY - 16 + smooth(0.12, 0.62, isle) * (90 + rg * 70) * smooth(380, 900, out) + f * 7 * smooth(0.1, 0.3, isle); }
      else {
        const bank = smooth(kind === 'hills' ? 150 : 120, kind === 'hills' ? 760 : 520, out);
        y = waterY - 3 + smooth(118, 160, out) * 6 + bank * (kind === 'hills' ? 40 + rg * 210 : 30 + rg * 430) + f * (6 + 26 * bank);
      }
      pos[n * 3] = side * out + bend(z) * 0.4; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z;
      const high = smooth(90, 230, y - waterY);
      mixw[n * 4] = 0.95; mixw[n * 4 + 1] = 0.1; mixw[n * 4 + 2] = clamp(theme.snow ? high * 1.2 + f * 0.4 : theme.green * 0.9 + f * 0.8 - high * 0.35 + 0.12, 0, 1); mixw[n * 4 + 3] = 0;
      if (i < nx - 1 && j < rows - 1) { const a = n, b = n + 1, c = n + nx, d = c + 1; if (side > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('mixw', new THREE.BufferAttribute(mixw, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (pad) g.setIndex(idx.slice(pad * (nx - 1) * 6, (rows - 1 - pad) * (nx - 1) * 6));
  return g;
}

/** Sea or river. */
export function waterMesh(track, theme, waterY) {
  const coast = theme.far === 'coast', water = new THREE.Mesh(new THREE.PlaneGeometry(coast ? 3600 : 420, 3600, 1, 1).rotateX(-Math.PI / 2), waterMaterial(theme));
  water.position.set(-track.side * (coast ? 1700 : 235), waterY, 0);
  return water;
}

/** What grows on the cliffs, and the rubble along the ledge. One set of leaves and stones serves a whole road. */
export class Flora {
  /** `sprout`: plants further off along the road than the second number (metres from the camera) are not there, and by the first they are full grown. */
  constructor(theme, look, sprout) {
    this.theme = theme; this.look = look;
    this.uTime = { value: 0 };
    this.small = []; // what a phone stops drawing further off, where it would be a pixel or two
    this.shapes = {};
    const leaf = (this.leaf = new THREE.MeshLambertMaterial({ map: A.tex.foliage, alphaTest: 0.42, alphaToCoverage: !!look.soft, side: THREE.DoubleSide, color: theme.leaf || '#d8d2c0' }));
    leaf.customProgramCacheKey = () => 'leaf' + (sprout || ''); // three.js goes by the words of the function below, which are the same with and without `sprout`
    leaf.onBeforeCompile = (s) => {
      s.uniforms.uTime = this.uTime;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
      { vec3 o = instanceMatrix[3].xyz; float k = max(0., position.y) * .035; transformed.x += sin(uTime * 1.7 + o.x * .7 + o.z * .4) * k; transformed.z += cos(uTime * 1.3 + o.z * .6) * k * .6;${sprout ? ` transformed *= 1. - smoothstep(${sprout[0].toFixed(1)}, ${sprout[1].toFixed(1)}, o.z - cameraPosition.z);` : ''} }
      #endif`)
        .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>`);
      // both faces of a leaf card are lit the same way
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif');
    };
    this.stone = rockGeometry(3, PHONE ? 0 : 1);
    this.stoneMat = rubbleMaterial(theme);
  }

  dispose() { for (const g of [this.stone, ...Object.values(this.shapes)]) g.dispose(); }

  /**
   * Plants `len` metres' worth on the given sheets of ground, with verges and rubble along the road from z0 on for `span` metres.
   * Returns meshes, cut into lengths of `cut` metres.
   */
  *grow(track, sheets, { z0, span, len }, r, waterY, cut) {
    const { theme, look: { thick, rubble: shade } } = this, out = [];
    // ---- plants, placed where the ground is not too steep
    const lists = Object.fromEntries(Object.keys(CELLS).map((k) => [k, []]));
    const put = (type, x, y, z, s) => lists[type].push([x, y, z, s, r() * 6.28, 0.78 + r() * 0.42]);
    const P = theme.plants, p = {};
    for (let k = 0; k < len * 11 * thick; k++) { // verges
      if (k % 80 === 79) yield;
      const z = z0 + r() * span, wallSide = r() < 0.45, e = Math.pow(r(), 1.6) * 0.8;
      if (track.gap(z) > 0.05 || track.inYard(z) > 0.2 || track.slabCut(z) > 0.1 || track.water(z, 3) > 0.2) continue;
      if (noise2(z * 0.16, wallSide ? 3 : 9, track.seed + 80) < -0.12) continue;
      const u = wallSide ? track.halfWall(z) - e * 0.5 + 0.15 : -(track.edge(z) - e * 0.6);
      track.roadPoint(u, z, p);
      if (r() < P.tuft) put('tuft', p.x, p.y, z, 0.45 + r() * 0.75);
      if (r() < 0.035 * P.flower + 0.02 * P.dry && !(track.zoneSum('narrow', z) > 0)) put(r() < 0.6 ? 'dry' : 'flower', p.x + (wallSide ? track.side * 0.4 : 0), p.y, z, 0.35 + r() * 0.3);
    }
    const scatter = function* (sheet, count, pick) {
      const { pos: q, idx: ix } = sheet, tris = ix.length / 3;
      for (let k = 0; k < count; k++) {
        if (k % 160 === 159) yield;
        const t = Math.floor(r() * tris) * 3, a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
        let f = r(), g = r(); if (f + g > 1) { f = 1 - f; g = 1 - g; }
        const at = (o) => q[a + o] + (q[b + o] - q[a + o]) * f + (q[c + o] - q[a + o]) * g;
        const e1 = [q[b] - q[a], q[b + 1] - q[a + 1], q[b + 2] - q[a + 2]], e2 = [q[c] - q[a], q[c + 1] - q[a + 1], q[c + 2] - q[a + 2]];
        const nx1 = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz1 = e1[0] * e2[1] - e1[1] * e2[0];
        pick(at(0), at(1), at(2), Math.abs(ny) / (Math.hypot(nx1, ny, nz1) || 1), Math.abs(sheet.u[ix[t]]));
      }
    };
    const total = ((len / 100) * 900 * thick) / sheets.length;
    const clump = (x, y, z) => smooth(-0.12, 0.34, fbm2(z * 0.055 + 7, y * 0.075 + x * 0.02, track.seed + 95, 3));
    for (const { drop } of sheets) yield* scatter(drop, total * 1.9, (x, y, z, up, d) => {
      if (d < 0.9 || y < waterY + 1.5 || r() > clump(x, y, z)) return;
      const q = r() * (0.35 + up * 1.5);
      if (up < 0.16) return;
      const big = smooth(4, 40, d);
      if (d > 9 && q > 0.42 && r() < P.tree * (0.25 + big)) put('tree', x, y, z, 0.6 + r() * 0.75);
      else if (d > 7 && q > 0.3 && r() < P.pine * (0.2 + big)) put('pine', x, y, z, 0.7 + r() * 0.8);
      else if (r() < P.shrub) put('shrub', x, y, z, 0.35 + r() * r() * (1.5 + big * 2));
      else if (r() < P.dry) put('dry', x, y, z, 0.35 + r() * r() * (1.5 + big * 1.8));
      else if (r() < P.tuft * 0.5) put('tuft', x, y, z, 0.7 + r() * 1.2);
      else if (r() < P.bare) put('bare', x, y, z, 0.7 + r() * 0.6);
    });
    for (const { wall } of sheets) yield* scatter(wall, total * 1.7, (x, y, z, up, d) => {
      if (d < 1.2 || up < 0.17 || r() > clump(x, y, z)) return;
      const lean = 0.35 + up;
      if (d > 9 && r() < P.tree * lean * 0.8) put('tree', x, y, z, 0.55 + r() * 0.65);
      else if (d > 9 && r() < P.pine * lean) put('pine', x, y, z, 0.7 + r() * 0.8);
      else if (r() < P.shrub * lean) put('shrub', x, y, z, 0.3 + r() * r() * 1.4);
      else if (r() < P.dry * lean) put('dry', x, y, z, 0.3 + r() * r() * 1.4);
      else if (r() < P.tuft * lean * 0.7) put('tuft', x, y, z, 0.6 + r() * 1.1);
      else if (r() < P.flower * lean) put('flower', x, y, z, 0.4 + r() * 0.7);
    });
    const dummy = new THREE.Object3D();
    const strew = (geo, mat, items, { cast, reach }) => {
      for (const m of scatterMeshes(geo, mat, items, cut)) {
        m.castShadow = cast;
        m.receiveShadow = true;
        if (PHONE && reach) { m.userData.reach = reach; this.small.push(m); }
        out.push(m);
      }
    };
    for (const [type, list] of Object.entries(lists)) {
      if (!list.length) continue;
      yield;
      const items = list.map(([x, y, z, s, a, c]) => {
        dummy.position.set(x, y, z);
        dummy.rotation.set((r() - 0.5) * 0.16, a, (r() - 0.5) * 0.16);
        dummy.scale.set(s, s * (0.85 + r() * 0.3), s);
        dummy.updateMatrix();
        return { m: dummy.matrix.clone(), c: new THREE.Color().setRGB(c, c * (0.95 + r() * 0.1), c * 0.95) };
      });
      const tall = type === 'tree' || type === 'pine' || type === 'bare';
      strew((this.shapes[type] ||= plantGeometry(CELLS[type], type === 'tuft' ? 2 : 3)), this.leaf, items, { cast: PHONE ? tall : type !== 'tuft', reach: type === 'tuft' ? 70 : tall ? 0 : 150 });
    }

    // ---- rubble along the ledge
    const n = Math.floor(len * 2.6 * thick), rubble = [], from = z0 === -30 ? -10 : z0, over = z0 === -30 ? span - 40 : span;
    for (let i = 0; i < n; i++) {
      if (i % 80 === 0) yield;
      const z = from + r() * over, wallSide = r() < 0.62;
      const off = Math.abs(r() + r() - 1) * 0.7;
      const u = wallSide ? track.halfWall(z) + 0.1 - off * 0.6 : -(track.edge(z) - 0.12 - off * 0.5);
      track.roadPoint(u, z, p);
      const s = 0.05 + Math.pow(r(), 3) * (wallSide ? 0.32 : 0.16);
      dummy.position.set(p.x, p.y + s * 0.25 - (track.gap(z) > 0.05 ? 50 : 0), z);
      dummy.rotation.set(r() * 6, r() * 6, r() * 6);
      dummy.scale.set(s * (0.8 + r() * 0.6), s * (0.6 + r() * 0.5), s * (0.8 + r() * 0.6));
      dummy.updateMatrix();
      rubble.push({ m: dummy.matrix.clone() });
    }
    strew(this.stone, this.stoneMat, rubble, { cast: !!shade, reach: 60 });
    return out;
  }
}

/** A broken stone with flat faces and box-projected texture. */
export function rockGeometry(seed, detail = 1) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.78 + 0.34 * ridged3(x * 1.1, y * 1.1, z * 1.1, seed, 2);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  return boxUV(g, 0.45);
}
export function boxUV(g, scale) {
  g.computeVertexNormals();
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(p, i), b = new THREE.Vector3().fromBufferAttribute(p, i + 1), c = new THREE.Vector3().fromBufferAttribute(p, i + 2);
    const n = b.clone().sub(a).cross(c.clone().sub(a)), ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    [a, b, c].forEach((q, k) => {
      const [s, t] = ax > ay && ax > az ? [q.z, q.y] : ay > az ? [q.x, q.z] : [q.x, q.y];
      uv[(i + k) * 2] = s * scale; uv[(i + k) * 2 + 1] = t * scale;
    });
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
export function rubbleMaterial(theme) {
  return new THREE.MeshStandardMaterial({ map: A.tex.rock, normalMap: A.tex.rock_n, color: new THREE.Color(theme.rock).multiplyScalar(0.95), roughness: 0.95 });
}

function waterMaterial(theme) {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, deep: { value: new THREE.Color(theme.water[0]) }, shallow: { value: new THREE.Color(theme.water[1]) }, sun: { value: new THREE.Vector3(...theme.sunDir).normalize() }, sunC: { value: new THREE.Color(theme.sun) }, sky: { value: new THREE.Color(theme.sky[1]) }, glint: { value: Math.min(1, theme.sunI / 3) },
    }]),
    fog: true,
    vertexShader: `varying vec3 w; #include <fog_pars_vertex>
      void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; vec4 mvPosition = viewMatrix * p; gl_Position = projectionMatrix * mvPosition; #include <fog_vertex>
      }`.replace('varying vec3 w; #include', 'varying vec3 w;\n#include').replace('mvPosition; #include', 'mvPosition;\n#include'),
    fragmentShader: `varying vec3 w; uniform float uTime, glint; uniform vec3 deep, shallow, sun, sunC, sky;
      #include <fog_pars_fragment>
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.98,78.23))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float wv(vec2 p){ return n(p*.09+uTime*.05)*.55 + n(p*.23-uTime*.11)*.3 + n(p*.7+uTime*.25)*.15; }
      void main(){
        vec2 p = w.xz; float a = wv(p), dx = wv(p+vec2(.7,0.))-a, dz = wv(p+vec2(0.,.7))-a;
        vec3 N = normalize(vec3(-dx*1.6, 1., -dz*1.6)), V = normalize(cameraPosition - w);
        float fr = pow(1. - max(0., dot(N, V)), 4.);
        vec3 c = mix(deep, shallow, smoothstep(.35, .75, a));
        c = mix(c, sky, .12 + .62 * fr);
        c += sunC * pow(max(0., dot(reflect(-V, N), sun)), 90.) * 1.4 * glint;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

export function buildSky(theme) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: new THREE.Color(theme.sky[0]) }, b: { value: new THREE.Color(theme.sky[1]) }, c: { value: new THREE.Color(theme.fog) }, sun: { value: new THREE.Vector3(...theme.sunDir).normalize() }, sunC: { value: new THREE.Color(theme.sun) }, k: { value: theme.night ? 0.25 : 1 }, haze: { value: 0 }, cloud: { value: theme.cloud ?? 0.5 }, stars: { value: theme.night ? 1 : 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 a, b, c, sun, sunC; uniform float k, haze, cloud, stars;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float s = 0., q = .5; for(int i=0;i<5;i++){ s += q*n(p); p = p*2.03+7.; q *= .5; } return s; }
      void main(){
        vec3 v = normalize(d); float y = max(0., v.y);
        vec3 col = mix(c, b, smoothstep(0., .22, y)); col = mix(col, a, smoothstep(.15, .75, y));
        vec2 q = v.xz / (y + .16); float f = smoothstep(.62 - cloud * .25, .95 - cloud * .2, fbm(q * 1.15 + 3.));
        col = mix(col, mix(b * .85, vec3(1.) * (.25 + .75 * k), .75), f * smoothstep(.02, .25, y) * .8);
        float s = max(0., dot(v, sun)); col += sunC * (pow(s, 900.) * 6. + pow(s, 12.) * .14) * k;
        vec2 g = floor(v.xz / (y + .3) * 90.); col += stars * step(.9965, h(g)) * h(g + 3.) * smoothstep(.08, .4, y) * (1. - f);
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(c, 1.)).rgb, 1. - pow(1. - haze, 4.)); // last, as fog is on everything else, and as soon as it hides far mountains, so that the two match
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 20), m);
  s.frustumCulled = false;
  s.renderOrder = -10;
  return s;
}
