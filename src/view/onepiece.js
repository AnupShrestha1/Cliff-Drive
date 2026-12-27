import * as THREE from 'three';

/*
 * For phones. A truck is made of a dozen materials, and each moving part of it is drawn once for every material in it: some hundred and fifty
 * steps a picture, more than the whole road round it, and preparing those is what a phone is slow at.
 * All of a truck's materials share one picture and differ only in a few numbers. Here those numbers move into the points of the model, so each
 * moving part is drawn in one go and looks the same as before. Only the glass, which you see through, stays apart.
 */

const LAMPS = ['Lamp_Head', 'Lamp_Brake', 'Lamp_Reverse', 'Lamp_Indicator'];
const byte = (v) => Math.round(THREE.MathUtils.clamp(v, 0, 1) * 255);
const solid = (m) => m && !Array.isArray(m) && !m.transparent && m.isMeshStandardMaterial;
const done = new WeakSet();

/** Joins the pieces of every part of a loaded model, once. `mats`: its materials by name. */
export function join(gltf, mats) {
  const scene = gltf.scene, links = gltf.parser.associations, made = new Map();
  if (done.has(scene)) return;
  done.add(scene);
  const parts = new Map();
  scene.traverse((o) => {
    if (!o.isMesh || !solid(mats[o.material.name])) return;
    // a mesh of several materials becomes a group with one child for each; those have a mesh to their name but no place in the model's own tree
    const lone = links.get(o)?.nodes !== undefined, key = lone ? o : o.parent;
    if (!parts.has(key)) parts.set(key, []);
    parts.get(key).push(o);
  });
  for (const list of parts.values()) {
    const id = list.map((o) => o.geometry.uuid + o.material.name).join(); // wheels share their shape
    if (!made.has(id)) made.set(id, weld(list.map((o) => [o.geometry, mats[o.material.name]])));
    const [first, ...rest] = list;
    first.geometry = made.get(id);
    first.material = WHOLE;
    for (const o of rest) o.removeFromParent();
  }
}
const WHOLE = new THREE.MeshStandardMaterial({ name: 'Whole' });

function weld(list) {
  const points = list.reduce((s, [g]) => s + g.attributes.position.count, 0), corners = list.reduce((s, [g]) => s + (g.index || g.attributes.position).count, 0);
  const pos = new Float32Array(points * 3), nor = new Int8Array(points * 4), uv = new Uint16Array(points * 2), tint = new Uint8Array(points * 4), feel = new Uint8Array(points * 4);
  const index = new (points > 65535 ? Uint32Array : Uint16Array)(corners);
  let at = 0, to = 0;
  for (const [g, m] of list) {
    const { position: p, normal: n, uv: t } = g.attributes, lamp = LAMPS.indexOf(m.name) + 1;
    // square roots, because the darkest colours are only a few steps from black
    const look = [...[m.color.r, m.color.g, m.color.b].map((v) => byte(Math.sqrt(v))), m.map && t ? 255 : 0], touch = [byte(m.roughness), byte(m.metalness), lamp, 0];
    for (let i = 0; i < p.count; i++) {
      const k = at + i;
      pos[k * 3] = p.getX(i); pos[k * 3 + 1] = p.getY(i); pos[k * 3 + 2] = p.getZ(i);
      nor[k * 4] = Math.round(n.getX(i) * 127); nor[k * 4 + 1] = Math.round(n.getY(i) * 127); nor[k * 4 + 2] = Math.round(n.getZ(i) * 127);
      if (t) { uv[k * 2] = Math.round(t.getX(i) * 65535); uv[k * 2 + 1] = Math.round(t.getY(i) * 65535); }
      tint.set(look, k * 4);
      feel.set(touch, k * 4);
    }
    const c = g.index ? g.index.count : p.count;
    for (let i = 0; i < c; i++) index[to + i] = at + (g.index ? g.index.getX(i) : i);
    at += p.count; to += c;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
  g.setAttribute('tint', new THREE.BufferAttribute(tint, 4, true));
  g.setAttribute('feel', new THREE.BufferAttribute(feel, 4));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  return g;
}

/** The one material a joined truck wears. The lamps keep their own (`mats`): whoever turns those up or down has them glow here too. */
export function whole(mats) {
  const m = new THREE.MeshStandardMaterial({ name: 'Whole', map: mats.Paint_Cab.map, roughness: 1, metalness: 1 }), lamps = LAMPS.map(() => new THREE.Color());
  m.onBeforeCompile = (s) => {
    s.uniforms.lamps = { value: lamps };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 tint, feel;\nvarying vec4 vTint;\nvarying vec2 vFeel;\nflat varying int vLamp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = vec4(tint.rgb * tint.rgb, tint.a); vFeel = feel.xy / 255.0; vLamp = int(feel.z + 0.5);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 lamps[4];\nvarying vec4 vTint;\nvarying vec2 vFeel;\nflat varying int vLamp;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= vTint.rgb * mix(vec3(1.0), texture2D(map, vMapUv).rgb, vTint.a);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFeel.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFeel.y;')
      .replace('#include <emissivemap_fragment>', 'if (vLamp > 0) totalEmissiveRadiance += lamps[vLamp - 1];');
  };
  m.customProgramCacheKey = () => 'whole';
  m.onBeforeRender = () => LAMPS.forEach((k, i) => lamps[i].copy(mats[k].emissive).multiplyScalar(mats[k].emissiveIntensity));
  return m;
}
