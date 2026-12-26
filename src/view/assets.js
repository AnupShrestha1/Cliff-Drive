import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const base = import.meta.env?.BASE_URL ?? './';
export const A = { tex: {}, gltf: {} };

export async function loadAssets(onProgress = () => {}) {
  const tl = new THREE.TextureLoader(), gl = new GLTFLoader();
  const jobs = [];
  const tex = (name, srgb, wrap = true) => jobs.push(tl.loadAsync(`${base}tex/${name}.webp`).then((t) => {
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    A.tex[name] = t;
  }));
  tex('rock', true); tex('rock_n', false); tex('dirt', true); tex('dirt_n', false); tex('grass', true); tex('foliage', true, false);
  for (const n of ['truck', 'truck_low', 'traffic']) jobs.push(gl.loadAsync(`${base}models/${n}.glb`).then((g) => { A.gltf[n] = g; }).catch((e) => { if (n !== 'traffic') throw e; }));
  let done = 0;
  jobs.forEach((j) => j.then(() => onProgress(++done / jobs.length)));
  await Promise.all(jobs);
  return A;
}
