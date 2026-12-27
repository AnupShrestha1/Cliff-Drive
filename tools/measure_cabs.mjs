/*
 * Measures the cabs of the truck models and writes src/view/cabs.json: where the live dials, the wipers, the rain and the mirrors go.
 * Run it from the project folder after changing a truck: node tools/measure_cabs.mjs   (with --check it only says what is out of date)
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TRUCKS } from '../src/sim/trucks.js';

const SIZE = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
export function readModel(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  const read = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = SIZE[a.componentType], k = N[a.type], step = (v.byteStride || k * T.BYTES_PER_ELEMENT) / T.BYTES_PER_ELEMENT, at = (v.byteOffset || 0) + (a.byteOffset || 0), raw = new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + ((a.count - 1) * step + k) * T.BYTES_PER_ELEMENT)); return { k, count: a.count, get: (q) => Array.from({ length: k }, (_, c) => raw[q * step + c] / (a.normalized ? 2 ** (8 * T.BYTES_PER_ELEMENT) - 1 : 1)) }; };
  return { j, read, node: (name) => j.nodes.find((o) => o.name === name) };
}
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), len = (a) => Math.hypot(...a);

/** Where the picture `rect` [x, y, w, h] (of 2048) sits on part `name`: `o` its top left corner in space, `x` and `y` along its sides, whole length. */
export function place(model, name, rect) {
  const o = model.node(name), t = o.translation || [0, 0, 0], S = 2048, [x, y, w, h] = rect, hits = [];
  for (const p of model.j.meshes[o.mesh].primitives) {
    if (p.attributes.TEXCOORD_0 === undefined) continue;
    const P = model.read(p.attributes.POSITION), U = model.read(p.attributes.TEXCOORD_0), I = model.read(p.indices);
    for (let i = 0; i < I.count; i += 3) {
      const v = [0, 1, 2].map((k) => I.get(i + k)[0]), uv = v.map((q) => { const [a, b] = U.get(q); return [a * S, b * S]; });
      if (uv.some(([a, b]) => a < x - 1 || a > x + w + 1 || b < y - 1 || b > y + h + 1)) continue;
      const q = v.map((k) => add(P.get(k), t)), e = uv.map((k) => sub(k, uv[0])), det = e[1][0] * e[2][1] - e[2][0] * e[1][1];
      if (Math.abs(det) < 1) continue;
      const A = sub(q[1], q[0]), B = sub(q[2], q[0]);
      const gx = A.map((_, c) => (A[c] * e[2][1] - B[c] * e[1][1]) / det), gy = A.map((_, c) => (B[c] * e[1][0] - A[c] * e[2][0]) / det); // metres for each pixel
      hits.push({ area: Math.abs(det), o: add(add(q[0], gx, x - uv[0][0]), gy, y - uv[0][1]), x: gx.map((c) => c * w), y: gy.map((c) => c * h) });
    }
  }
  hits.sort((a, b) => b.area - a.area);
  return hits[0] && { ...hits[0], n: hits.length };
}


const root = (p) => fileURLToPath(new URL('../' + p, import.meta.url));
// Which painted dial each live one covers: a tile of its own, or [x, y, radius] in pixels on the strip called "dash". Screens are covered whole.
const strip = (i) => ({ tile: [1024 + 80.5 + i * 168.5 - 53, 1175, 106, 106] });
const six = { rpm: strip(0), load: strip(1), truck: strip(2), heat: strip(4), speed: strip(5) };
const eight = { speed: { tile: 'dial0' }, rpm: { tile: 'dial1' }, truck: { tile: 'dial2' }, load: { tile: 'dial3' }, heat: { tile: 'dial5' } };
const DIALS = {
  tipper: { speed: [99, 82, 72], load: [245, 82, 53], truck: [393, 82, 53], heat: [696, 82, 53], rpm: [875, 82, 72] },
  trike: { speed: { tile: 'dial' } },
  hauler: six, rocket: six, army: eight, longnose: eight,
  twelve: { rpm: [423, 150, 133], speed: [703, 150, 133], load: [935, 100, 73], heat: [1087, 100, 73], truck: [162, 160, 122] },
  dumper: { rpm: [157, 150, 128], speed: [432, 150, 128], truck: [648, 99, 74], heat: [815, 99, 74], load: [982, 99, 74] },
  euro: 'screen', electric: 'screen',
};
const mid = (b) => b.lo.map((v, i) => (v + b.hi[i]) / 2), size = (b) => b.lo.map((v, i) => b.hi[i] - v);
const around = (list) => ({ lo: [0, 1, 2].map((i) => Math.min(...list.map((v) => v[i]))), hi: [0, 1, 2].map((i) => Math.max(...list.map((v) => v[i]))) });

/** The separate pieces a part is built of, in one material, each with its box. */
function pieces(M, prim, off) {
  const P = M.read(prim.attributes.POSITION), I = M.read(prim.indices), id = new Map(), up = [], of = [], out = new Map();
  const find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  for (let i = 0; i < P.count; i++) { const k = P.get(i).map((c) => Math.round(c * 5000)).join(); if (!id.has(k)) { id.set(k, up.length); up.push(up.length); } of.push(id.get(k)); }
  for (let i = 0; i < I.count; i += 3) { const t = [0, 1, 2].map((k) => find(of[I.get(i + k)[0]])), m = Math.min(...t); for (const q of t) up[q] = m; }
  for (let i = 0; i < P.count; i++) { const r = find(of[i]); if (!out.has(r)) out.set(r, []); out.get(r).push(add(P.get(i), off)); }
  return [...out.values()].map(around);
}

/** The panes of the windscreen, as triangles: whatever faces forward, ahead of the driver. */
function windscreen(M, eye) {
  const g = M.node('Glass'), off = g.translation || [0, 0, 0], out = [];
  for (const p of M.j.meshes[g.mesh].primitives) {
    const P = M.read(p.attributes.POSITION), I = M.read(p.indices);
    for (let i = 0; i < I.count; i += 3) {
      const v = [0, 1, 2].map((k) => add(P.get(I.get(i + k)[0]), off)), a = sub(v[1], v[0]), b = sub(v[2], v[0]);
      const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      if (Math.abs(n[2]) > 0.6 * len(n) && v.every((q) => q[2] > eye[2])) out.push(v);
    }
  }
  return out;
}
/** How far forward the glass is at (x, y), or at the nearest corner of it. */
function glassAt(tris, x, y) {
  let best = [9, 0];
  for (const [a, b, c] of tris) {
    const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]), u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d;
    if (u >= -0.001 && v >= -0.001 && u + v <= 1.001) return u * a[2] + v * b[2] + (1 - u - v) * c[2];
    for (const q of [a, b, c]) { const r = Math.hypot(q[0] - x, q[1] - y); if (r < best[0]) best = [r, q[2]]; }
  }
  return best[1];
}

function measure(t) {
  const from = t.id === 'tipper' ? 'assets-src/truck/' : `assets-src/trucks/${t.id}/`; // the model as it was built: the packed copy is rounded a little
  const M = readModel(root(from + 'truck.glb')), L = JSON.parse(fs.readFileSync(root(from + 'layout.json')));
  const eye = M.node('Cam_Driver').translation, cab = M.node('Cab'), off = cab.translation || [0, 0, 0], r = (a) => a.map((v) => +v.toFixed(4)), out = {};
  // dials: centre, direction to the right, direction down, radius (a screen: half its width and height)
  const D = DIALS[t.id], spot = (rect, what) => { const p = place(M, 'Cab', rect); if (!p) throw new Error(`${t.id}: no ${what} dial found`); return p; };
  if (D === 'screen') { const p = spot(L.dash, 'screen'); out.screen = { at: r(add(add(p.o, p.x, 0.5), p.y, 0.5)), x: r(p.x), y: r(p.y) }; }
  else {
    out.dials = {};
    for (const [k, q] of Object.entries(D)) {
      if (q.tile) { const p = spot(typeof q.tile === 'string' ? L[q.tile] : q.tile, k); out.dials[k] = { at: r(add(add(p.o, p.x, 0.5), p.y, 0.5)), x: r(p.x.map((c) => c / len(p.x))), y: r(p.y.map((c) => c / len(p.y))), r: +(len(p.x) * 0.49).toFixed(4) }; continue; }
      const p = spot(L.dash, k), [, , w, h] = L.dash;
      out.dials[k] = { at: r(add(add(p.o, p.x, q[0] / w), p.y, q[1] / h)), x: r(p.x.map((c) => c / len(p.x))), y: r(p.y.map((c) => c / len(p.y))), r: +Math.max((q[2] / w) * len(p.x), (q[2] / h) * len(p.y)).toFixed(4) };
    }
  }
  const tris = windscreen(M, eye), G = around(tris.flat()), cx = (G.lo[0] + G.hi[0]) / 2;
  const lean = (glassAt(tris, cx, G.hi[1] - 0.01) - glassAt(tris, cx, G.lo[1] + 0.01)) / (G.hi[1] - G.lo[1] - 0.02);
  out.glass = { lo: r(G.lo), hi: r(G.hi), lean: +lean.toFixed(4) };
  // wipers: small things just outside the foot of the windscreen. The round one of each is what it turns on.
  const bits = [];
  for (const p of M.j.meshes[cab.mesh].primitives) {
    if (!/^(Rubber|DarkMetal|Steel)$/.test(M.j.materials[p.material].name)) continue;
    for (const b of pieces(M, p, off)) {
      const c = mid(b), s = size(b), above = c[1] - G.lo[1];
      if (above > -0.07 && above < 0.17 && s[1] < 0.16 && s[2] < 0.12 && c[0] > G.lo[0] && c[0] < G.hi[0] && b.hi[2] > glassAt(tris, c[0], Math.max(c[1], G.lo[1])) + 0.02) bits.push({ ...b, c, s });
    }
  }
  const hub = (b) => b.s[0] < 0.07 && Math.abs(b.s[0] - b.s[1]) < 0.004 && b.c[1] < G.lo[1] + 0.06, hubs = bits.filter(hub);
  out.wipers = hubs.map((h) => {
    const mine = bits.filter((b) => !hub(b) && (hubs.length === 1 || Math.sign(b.c[0]) === Math.sign(h.c[0]))), all = around(mine.flatMap((b) => [b.lo, b.hi]));
    const tip = Math.abs(all.lo[0] - h.c[0]) > Math.abs(all.hi[0] - h.c[0]) ? all.lo : all.hi;
    return { at: r(h.c), to: tip[0] < h.c[0] ? -1 : 1, reach: +Math.abs(tip[0] - h.c[0]).toFixed(3), low: +(all.lo[1] - h.c[1]).toFixed(3), boxes: [h, ...mine].map((b) => [...r(b.lo.map((v) => v - 0.001)), ...r(b.hi.map((v) => v + 0.001))]) };
  });
  // mirrors: the glass of the left one, the hindmost large pane that faces back; the right one is the same the other way round
  const m = M.node('Mirror_L'), panes = new Map();
  for (const p of M.j.meshes[m.mesh].primitives) {
    if (M.j.materials[p.material].name !== 'Chrome') continue;
    const P = M.read(p.attributes.POSITION), I = M.read(p.indices);
    for (let i = 0; i < I.count; i += 3) {
      const v = [0, 1, 2].map((k) => P.get(I.get(i + k)[0])), a = sub(v[1], v[0]), b = sub(v[2], v[0]), n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      if (n[2] > -0.95 * len(n) || len(n) < 0.03) continue;
      const z = v[0][2].toFixed(3), q = panes.get(z) || { area: 0, v: [] };
      q.area += len(n) / 2; q.v.push(...v); panes.set(z, q);
    }
  }
  const all = [...panes.values()], most = Math.max(...all.map((q) => q.area)), pane = all.filter((q) => q.area > most / 2).map((q) => around(q.v)).sort((a, b) => a.lo[2] - b.lo[2])[0];
  if (pane) out.mirror = { lo: r(pane.lo), hi: r(pane.hi) };
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const all = Object.fromEntries(TRUCKS.map((t) => [t.id, measure(t)])), file = root('src/view/cabs.json'), text = '{\n' + Object.entries(all).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`).join(',\n') + '\n}\n';
  for (const [k, v] of Object.entries(all)) console.log(k.padEnd(9), v.screen ? 'screen' : Object.keys(v.dials).join(' '), '| wipers', v.wipers.map((w) => `${w.boxes.length} bits, reach ${w.reach}`).join('; '), '| mirror', v.mirror ? 'yes' : 'NO', '| lean', v.glass.lean);
  if (process.argv.includes('--check')) { const same = fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text; console.log(same ? 'PASS cabs.json is up to date' : 'FAIL cabs.json is out of date: run node tools/measure_cabs.mjs'); process.exit(same ? 0 : 1); }
  fs.writeFileSync(file, text);
}
