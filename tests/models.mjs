/*
 * The packed models the game loads (public/models) against the ones they were made from (assets-src): the same names, materials and triangles,
 * every point where it was, and small enough to send. After changing a model: python tools/pack_models.py
 */
import fs from 'node:fs';
import { unpack } from '../src/view/unpack.js';

const LIST = { 5120: Int8Array, 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }, TOP = { 5120: 127, 5121: 255, 5123: 65535 };
const NEAR = { POSITION: 0.0001, NORMAL: 0.006, TEXCOORD_0: 0.00002 }; // metres; a byte's worth of direction; a twentieth of a pixel
const FROM = { truck: 'truck/truck', truck_low: 'truck/truck_low', traffic: 'traffic/traffic', cargo: 'cargo/cargo' };
let bad = 0, sum = 0;
const say = (ok, text) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', text); };
const bytes = (path) => new Uint8Array(fs.readFileSync(new URL('../' + path, import.meta.url)));

function open(file) {
  const long = new DataView(file).getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, long))), bin = file.slice(28 + long);
  return { j, read(i, raw) {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = LIST[a.componentType], n = WIDE[a.type], size = T.BYTES_PER_ELEMENT;
    const all = new T(bin.slice(0, bin.byteLength - (bin.byteLength % 4))), at = ((v.byteOffset || 0) + (a.byteOffset || 0)) / size, step = (v.byteStride || n * size) / size, by = !raw && a.normalized ? 1 / TOP[a.componentType] : 1;
    return { n, count: a.count, get: (k, c) => all[at + k * step + c] * by };
  } };
}
for (const f of fs.readdirSync(new URL('../public/models/', import.meta.url)).filter((q) => q.endsWith('.glb'))) {
  const name = f.slice(0, -4), packed = bytes(`public/models/${f}`), sent = packed.length / 1e6; sum += sent;
  const path = FROM[name] || (name.startsWith('trailer_') ? `trucks/trailers/${name.slice(8)}` : `trucks/${name}/truck`), A = open(bytes(`assets-src/${path}.glb`).buffer), B = open(await unpack(packed.buffer)), off = {};
  let wrong = JSON.stringify([A.j.nodes, A.j.materials]) === JSON.stringify([B.j.nodes, B.j.materials]) && A.j.meshes.length === B.j.meshes.length ? '' : 'other names or materials';
  A.j.meshes.forEach((m, i) => m.primitives.forEach((p, k) => {
    const q = B.j.meshes[i]?.primitives[k], I = A.read(p.indices, true), J = q && B.read(q.indices, true);
    if (!q || I.count !== J.count || p.material !== q.material || Object.keys(p.attributes).sort().join() !== Object.keys(q.attributes).sort().join()) { wrong ||= `shape ${m.name} is another one`; return; }
    for (const key in p.attributes) {
      const a = A.read(p.attributes[key]), b = B.read(q.attributes[key]); let far = off[key] || 0;
      for (let t = 0; t < I.count; t++) { const u = I.get(t, 0), w = J.get(t, 0); for (let c = 0; c < a.n; c++) { const d = Math.abs(a.get(u, c) - b.get(w, c)); if (!(d <= far)) far = d; } }
      off[key] = far;
    }
  }));
  for (const [key, far] of Object.entries(off)) if (!(far <= (NEAR[key] ?? 0.004))) wrong ||= `${key} is off by ${far}`;
  say(!wrong, `${name}: ${wrong || `as it was built, nothing moved more than ${(off.POSITION * 1000).toFixed(2)} mm`}, ${sent.toFixed(2)} MB`);
  if (sent > 1) say(false, `${name} is too big to send`);
}
say(sum < 7, `all of them together: ${sum.toFixed(2)} MB`);
{ // a browser without the built-in way gets the same
  const file = bytes('public/models/truck_low.glb').buffer, a = await unpack(file), had = globalThis.DecompressionStream;
  delete globalThis.DecompressionStream;
  say(Buffer.from(a).equals(Buffer.from(await unpack(file))), 'older browsers unpack the same');
  globalThis.DecompressionStream = had;
}
process.exit(bad ? 1 : 0);
