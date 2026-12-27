/*
 * The vehicles come in packed (tools/pack_models.py): every number is stored as the step from the one before it, all low bytes first and high bytes after,
 * because that squeezes best, and the whole is then squeezed, so that it is as small from a web host that does not do that itself.
 * This turns such a file back into an ordinary .glb, in a few hundredths of a second.
 * The tests and tools that read those files use it too, so it needs nothing from a browser.
 */
const SIZE = { 5120: 1, 5121: 1, 5123: 2, 5125: 4, 5126: 4 }, LIST = { 5120: Int8Array, 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

/** Browsers have this built in, and do it beside the game; the ones from before 2023 fetch a small helper. */
async function loosen(bytes) {
  if (globalThis.DecompressionStream) return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
  const { unzlibSync } = await import('three/addons/libs/fflate.module.js');
  return unzlibSync(bytes).slice().buffer;
}

/** Takes and returns an ArrayBuffer. A file that is not packed comes back as it is. */
export async function unpack(file) {
  if (new DataView(file).getUint32(0, true) !== 0x4b434150) return file; // PACK
  file = await loosen(new Uint8Array(file, 4));
  const head = new DataView(file), long = head.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, long)));
  const from = new Uint8Array(file, 28 + long), type = [];
  for (const a of json.accessors) type[a.bufferView] = a.componentType;
  let size = 0;
  for (const v of json.bufferViews) { v.was = v.byteOffset; v.byteOffset = size; size += (v.byteLength + 3) & ~3; }
  const steps = json.bufferViews.map((v) => { const { was, extras } = v; delete v.was; delete v.extras; return extras ? [...extras.steps, extras.at] : was; });
  json.buffers[0].byteLength = size;
  const text = new TextEncoder().encode(JSON.stringify(json)), room = (text.length + 3) & ~3, whole = new ArrayBuffer(28 + room + size), out = new DataView(whole), bytes = new Uint8Array(whole);
  [0x46546c67, 2, whole.byteLength, room, 0x4e4f534a].forEach((n, i) => out.setUint32(i * 4, n, true));
  bytes.fill(32, 20, 20 + room); bytes.set(text, 20);
  out.setUint32(20 + room, size, true); out.setUint32(24 + room, 0x004e4942, true);
  json.bufferViews.forEach((v, i) => {
    const start = 28 + room + v.byteOffset, s = steps[i];
    if (!Array.isArray(s)) return bytes.set(from.subarray(s, s + v.byteLength), start);
    const [kind, count, wide, deep, scale, at] = s, to = new LIST[type[i]](whole, start, v.byteLength / SIZE[type[i]]), stride = v.byteStride ? v.byteStride / SIZE[type[i]] : wide, all = count * wide;
    for (let c = 0; c < wide; c++) {
      let last = 0;
      for (let k = 0, p = at + c * count, q = c; k < count; k++, p++, q += stride) {
        let z = from[p];
        for (let b = 1, r = p + all; b < deep; b++, r += all) z |= from[r] << (b * 8);
        const step = z & 1 ? -((z + 1) >>> 1) : z >>> 1;
        if (kind) { last += step; to[q] = scale ? last / scale : last; } else { const v = last - step; to[q] = v; if (v >= last) last = v + 1; } // corners count back from the first point not used yet
      }
    }
  });
  return whole;
}
