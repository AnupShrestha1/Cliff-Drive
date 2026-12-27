import * as THREE from 'three';
import { PHONE } from '../device.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const base = import.meta.env?.BASE_URL ?? './';
export const A = { tex: {}, gltf: {} };

/** Web hosts now and then refuse a file for a moment, and one missing file would stop the whole game: ask again, a little later each time. */
const fetched = async (loader, url) => {
  for (const wait of [500, 1500, 4000]) {
    try { return await loader.loadAsync(url); } catch { await new Promise((ok) => setTimeout(ok, wait)); }
  }
  try { return await loader.loadAsync(url); } catch { throw Object.assign(new Error(`Could not load ${url}`), { missing: true }); }
};

/** Trucks are big, so only the one being driven is fetched at the start; the others come when they are looked at. */
export function loadTruck(model) {
  return (trucks[model] ||= fetched(new GLTFLoader(), `${base}models/${model}.glb`).then((g) => { A.gltf[model] = g; }).catch((e) => { delete trucks[model]; throw e; }));
}
const trucks = {};

export async function loadAssets(onProgress = () => {}, truck = 'truck', trailer = null) {
  const tl = new THREE.TextureLoader(), gl = new GLTFLoader();
  const jobs = [];
  const tex = (name, srgb, wrap = true) => jobs.push(fetched(tl, `${base}tex/${name}.webp`).then((t) => {
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = PHONE ? 3 : 8;
    A.tex[name] = t;
  }));
  tex('rock', true); tex('rock_n', false); tex('dirt', true); tex('dirt_n', false); tex('grass', true); tex('foliage', true, false);
  jobs.push(loadTruck(truck));
  if (trailer) jobs.push(loadTruck(trailer).catch(() => {})); // without it the truck drives with its own bed
  for (const n of ['truck_low', 'traffic', 'cargo']) jobs.push(fetched(gl, `${base}models/${n}.glb`).then((g) => { A.gltf[n] = g; }).catch((e) => { if (n !== 'traffic') throw e; }));
  let done = 0;
  jobs.forEach((j) => j.then(() => onProgress(++done / jobs.length)));
  await Promise.all(jobs);
  return A;
}
