// node tools/pack_truck.mjs in.glb out.glb : a smaller copy of a truck for the web.
// Normals become bytes and texture coordinates 16-bit (KHR_mesh_quantization, which three.js reads by itself).
// Positions keep full precision, because the game bends them when the truck is hit.
import { readFileSync, writeFileSync } from 'node:fs';
const [, , from, to] = process.argv;
const d = readFileSync(from), jl = d.readUInt32LE(12), g = JSON.parse(d.toString('utf8', 20, 20 + jl)), bin = d.subarray(28 + jl);
if ((g.extensionsUsed || []).includes('KHR_mesh_quantization')) throw new Error(from + ' is already packed');
const use = new Map();
for (const m of g.meshes) for (const p of m.primitives) for (const [k, a] of Object.entries(p.attributes)) use.set(a, k);
const owners = new Map();
g.accessors.forEach((a, i) => { if (a.sparse || owners.has(a.bufferView)) throw new Error('unexpected layout: accessor ' + i); owners.set(a.bufferView, i); });
const out = [];
let at = 0;
g.bufferViews.forEach((bv, i) => {
  let data = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
  const a = g.accessors[owners.get(i)], kind = a && use.get(owners.get(i));
  if (a && a.componentType === 5126 && (kind === 'NORMAL' || kind === 'TEXCOORD_0')) {
    const n = kind === 'NORMAL' ? 3 : 2, f = (k) => data.readFloatLE(k * 4), b = Buffer.alloc(a.count * 4);
    if (n === 2) for (let k = 0; k < a.count * 2; k++) if (f(k) < 0 || f(k) > 1) throw new Error('texture coordinate outside 0..1');
    for (let v = 0; v < a.count; v++) for (let c = 0; c < n; c++) {
      if (n === 3) b.writeInt8(Math.round(Math.max(-1, Math.min(1, f(v * 3 + c))) * 127), v * 4 + c);
      else b.writeUInt16LE(Math.round(f(v * 2 + c) * 65535), v * 4 + c * 2);
    }
    data = b;
    a.componentType = n === 3 ? 5120 : 5123;
    a.normalized = true;
    delete a.min; delete a.max; delete a.byteOffset;
    if (n === 3) bv.byteStride = 4;
  }
  bv.byteOffset = at; bv.byteLength = data.length;
  const pad = Buffer.alloc((4 - (data.length % 4)) % 4);
  out.push(data, pad);
  at += data.length + pad.length;
});
g.buffers[0].byteLength = at;
for (const k of ['extensionsUsed', 'extensionsRequired']) g[k] = [...(g[k] || []), 'KHR_mesh_quantization'];
let j = Buffer.from(JSON.stringify(g));
j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
const head = Buffer.alloc(20), bh = Buffer.alloc(8);
head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + j.length + at, 8); head.writeUInt32LE(j.length, 12); head.write('JSON', 16);
bh.writeUInt32LE(at, 0); bh.write('BIN\0', 4);
writeFileSync(to, Buffer.concat([head, j, bh, ...out]));
console.log(to, `${(d.length / 1e6).toFixed(2)} MB -> ${((28 + j.length + at) / 1e6).toFixed(2)} MB`);
