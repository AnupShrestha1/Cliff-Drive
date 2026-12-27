import * as THREE from 'three';
import { PHONE } from '../device.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { unpack } from './unpack.js';
import { again } from '../fetched.js';

const base = import.meta.env?.BASE_URL ?? './';
export const A = { tex: {}, gltf: {} };

const fetched = (loader, url) => again((u) => loader.loadAsync(u), url);

/** Models are packed small for the way here. */
const models = { loadAsync: async (url) => new GLTFLoader().parseAsync(await unpack(await new THREE.FileLoader().setResponseType('arraybuffer').loadAsync(url)), `${base}models/`) };

/** Trucks are big, so only the one being driven is fetched at the start; the others come when they are looked at, or behind the curtain before their road. */
export function loadTruck(model) {
  return (trucks[model] ||= fetched(models, `${base}models/${model}.glb`).then((g) => { A.gltf[model] = g; }).catch((e) => { delete trucks[model]; throw e; }));
}
const trucks = {};

/** The melons, sofas and the like. A bed of stones needs none of it. */
export const loadCargo = (id) => id !== 'stones' && loadTruck('cargo');

export async function loadAssets(onProgress = () => {}, truck = 'truck', trailer = null, cargo = 'all') {
  const tl = new THREE.TextureLoader();
  const jobs = [];
  const tex = (name, srgb, wrap = true) => jobs.push(fetched(tl, `${base}tex/${name}.webp`).then((t) => {
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = PHONE ? 3 : 8;
    A.tex[name] = t;
  }));
  tex('rock', true); tex('rock_n', false); tex('dirt', true); tex('dirt_n', false); tex('grass', true); tex('foliage', true, false);
  jobs.push(loadTruck(truck));
  if (trailer) jobs.push(loadTruck(trailer));
  if (cargo !== 'stones') jobs.push(loadCargo(cargo));
  for (const n of ['truck_low', 'traffic']) jobs.push(fetched(models, `${base}models/${n}.glb`).then((g) => { A.gltf[n] = g; }).catch((e) => { if (n !== 'traffic') throw e; }));
  let done = 0;
  jobs.forEach((j) => j.then(() => onProgress(++done / jobs.length)));
  await Promise.all(jobs);
  return A;
}
