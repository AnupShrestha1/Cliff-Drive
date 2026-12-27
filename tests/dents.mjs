// Hard blows bend the bodywork where they land, light ones leave no mark, and nothing of it stays behind for the next truck.
// usage: node tests/dents.mjs [phone]
import assert from 'node:assert/strict';
import fs from 'node:fs';
const phone = process.argv[2] === 'phone';
globalThis.matchMedia = () => ({ matches: phone });
globalThis.self = globalThis;
const pen = new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === 'measureText' ? () => ({ width: 10 }) : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: (o, k, v) => ((o[k] = v), true) });
globalThis.document = { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }), addEventListener() {} };

const THREE = await import('three');
const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { A } = await import('../src/view/assets.js');
const { TRUCKS } = await import('../src/sim/trucks.js');
const { unpack } = await import('../src/view/unpack.js');
const { TruckView } = await import('../src/view/truckview.js');
const { bend, blow, layers } = await import('../src/view/dents.js');
const { TrailerView } = await import('../src/view/trailerview.js');

/** The model without its pictures, which node cannot open. */
async function load(name) {
  const d = Buffer.from(await unpack(new Uint8Array(fs.readFileSync(new URL(`../public/models/${name}.glb`, import.meta.url))).buffer)), n = d.readUInt32LE(12), j = JSON.parse(d.subarray(20, 20 + n));
  delete j.images; delete j.textures; delete j.samplers;
  for (const m of j.materials) { delete m.pbrMetallicRoughness?.baseColorTexture; delete m.emissiveTexture; delete m.normalTexture; }
  let s = JSON.stringify(j); while (Buffer.byteLength(s) % 4) s += ' ';
  const head = Buffer.alloc(20), text = Buffer.from(s), bin = d.subarray(20 + n);
  d.copy(head, 0, 0, 20); head.writeUInt32LE(20 + text.length + bin.length, 8); head.writeUInt32LE(text.length, 12);
  const all = Buffer.concat([head, text, bin]), g = await new GLTFLoader().parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), '');
  const map = new THREE.Texture({ width: 2048, height: 2048 });
  g.scene.traverse((o) => { if (o.isMesh && !('map' in o.material && /^(Chrome|Interior|Glass|Lamp_[BRI])/.test(o.material.name))) o.material.map = map; });
  return (A.gltf[name] = g);
}

const v = new THREE.Vector3(), m = new THREE.Matrix4(), xyz = (x, y, z) => new THREE.Vector3(x, y, z);
/** Every point of every mesh of a vehicle, in its own space. */
function points(view) {
  const out = new Map(), home = m.copy(view.root.matrixWorld).invert().clone();
  view.root.updateMatrixWorld(true);
  view.root.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position, to = home.clone().multiply(o.matrixWorld), a = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(to).toArray(a, i * 3);
    out.set(o, a);
  });
  return out;
}
/** How far the points have moved: the most, how many by more than a centimetre, and how far from the blow the furthest of them is. */
function moved(view, was, at) {
  const now = points(view); let most = 0, many = 0, far = 0; const parts = new Set();
  for (const [o, a] of was) {
    const b = now.get(o);
    for (let i = 0; i < a.length; i += 3) { // the points it had come first, whatever has been cut since
      const d = Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]);
      if (d > 1e-5) { far = Math.max(far, Math.hypot(a[i] - at.x, a[i + 1] - at.y, a[i + 2] - at.z)); let q = o; while (q && !q.userData.part) q = q.parent; parts.add(q?.name); }
      if (d > 0.01) many++;
      most = Math.max(most, d);
    }
  }
  return { most, many, far, parts };
}
const sum = (gltf) => { let s = 0; gltf.scene.traverse((o) => { if (o.isMesh) { const p = o.geometry.attributes.position, n = o.geometry.attributes.normal; for (let i = 0; i < p.count; i++) s += p.getX(i) + p.getY(i) * 2 + p.getZ(i) * 3 + n.getX(i); s += o.geometry.index.count; } }); return s; };
/** Points that have come out as nonsense. */
const hurt = (view) => { let bad = 0; view.root.traverse((o) => { if (!o.isMesh || !o.userData.own) return; const g = o.geometry, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) if (!Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i)) || Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) > 0.03) bad++; for (const q of g.index.array) if (q >= p.count) bad++; }); return bad; };

{ // a blow from the side leaves the nose as deep as it was
  await load('truck');
  const t = new TruckView(0, 0, TRUCKS[0]), was = points(t), at = xyz(0.5, 1, TRUCKS[0].front);
  for (let i = 0; i < 4; i++) t.dent(at, xyz(0, 0, -1), 6);
  const deep = moved(t, was, at).most;
  t.dent(at, xyz(-1, 0, 0), 2);
  assert(deep > 0.4 && moved(t, was, at).most > deep - 0.01, 'one dent does not undo another');
}
{ // paint half a millimetre off the metal is lifted when the two bend, or the metal shows through it; the halves of one slightly twisted face are not
  const sheet = (w, z) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, w, 4, 4)); o.geometry.translate(0, 0, z); o.userData.part = true; return o; }, one = new THREE.Matrix4();
  const hit = (o) => { bend(o, one, xyz(0, 0, 0.05), xyz(0, 0, -1), blow(2.5), 0.3, () => 1); return o.geometry.attributes.position; };
  const metal = sheet(2, 0.0006), paint = sheet(1.9, 0.0011);
  layers([metal, paint]);
  const gap = hit(paint).getZ(12) - hit(metal).getZ(12); // the middle one of 25
  assert(gap > 0.002, `paint is lifted off dented metal (${(gap * 1000).toFixed(1)} mm)`);
  const face = () => { const o = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4)); o.geometry.attributes.position.setZ(0, 0.0008); o.userData.part = true; return o; }, a = face(), b = face();
  layers([a]);
  const P = hit(a), Q = hit(b); let off = 0;
  for (let i = 0; i < P.count; i++) off = Math.max(off, Math.abs(P.getZ(i) - Q.getZ(i)));
  assert(off < 1e-6, 'the two halves of one face are not taken for paint on metal');
}
{ // the planks and posts of raised sides are shapes of their own from the start: a blow that only just reaches one, too far off to cut it finer, bends it without a fault
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.09)), { R } = blow(6), one = new THREE.Matrix4();
  post.userData.own = true;
  for (const f of [0.99, 0.97, 0.95, 0.9, 0.5, 0]) bend(post, one, xyz(0, -0.15 - R * f, 0), xyz(-1, 0, 0), blow(6), 0.2);
  const root = new THREE.Group(); root.add(post);
  assert.equal(hurt({ root }), 0, 'planks bend too');
}
const times = [];
for (const spec of TRUCKS) {
  const gltf = await load(spec.model);
  new TruckView(0, 0, spec).dispose(); // on phones the pieces are joined at the first
  const whole = sum(gltf), B = spec.bed, z = spec.door[2];
  const blows = { nose: [xyz(0.5, 1, spec.front), xyz(0, 0, -1)], door: [xyz(1.22, 1.6, z), xyz(-1, 0, 0)], bed: [xyz(B.x + 0.05, (B.y0 + B.y1) / 2, (B.z0 + B.z1) / 2), xyz(-1, 0, 0)], back: [xyz(0.3, (B.y0 + B.y1) / 2, B.z0), xyz(0, 0, 1)] };
  const line = [];
  for (const [name, [at, dir]] of Object.entries(blows)) {
    const t = new TruckView(0, 1, spec), was = points(t);
    t.dent(at, dir, 0.5);
    assert.equal(moved(t, was, at).most, 0, `${spec.id}: a bump on the ${name} leaves no mark`);
    const t0 = performance.now();
    t.dent(at, dir, 2);
    times.push(performance.now() - t0);
    const r = moved(t, was, at);
    assert(r.most > (/bed|back/.test(name) ? 0.06 : 0.08) && r.many > 20, `${spec.id}: a hard blow on the ${name} shows (${r.many} points, ${r.most.toFixed(2)} m)`);
    assert(r.far < 1.25, `${spec.id}: only round the blow on the ${name} (${r.far.toFixed(2)} m away)`);
    for (const p of r.parts) assert(!/^(Wheel|Steering|Ram|Cam)/.test(p), `${spec.id}: ${p} is not bodywork`);
    for (let i = 0; i < 12; i++) t.dent(at, dir, 6);
    const w = moved(t, was, at);
    assert(w.most <= 0.462, `${spec.id}: it never caves in (${w.most.toFixed(3)} m)`); // 0.45, and paint may be lifted off that by a centimetre    assert.equal(hurt(t), 0, `${spec.id}: every point is somewhere and faces somewhere`);
    t.dispose();
    line.push(`${name} ${(r.most * 100).toFixed(0)}`);
  }
  assert.equal(sum(gltf), whole, `${spec.id}: the model the next truck is made from is untouched`);
  const next = new TruckView(0, 0, spec); let own = 0;
  next.root.traverse((o) => { if (o.userData.own) own++; });
  assert.equal(own, 0, `${spec.id}: a new truck has no dents`);
  if (spec.trailer) {
    const tg = await load(spec.trailer.model), tow = new TruckView(0, 0, spec, true), tr = new TrailerView(tow, 0, spec.trailer), tw = sum(tg), b = spec.trailer.bed;
    const was = points(tr), at = xyz(b.x + 0.05, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
    tr.dent(at, xyz(-1, 0, 0), 2);
    const r = moved(tr, was, at);
    assert(r.most > 0.06 && r.many > 20 && r.far < 1.25, `${spec.id}: the trailer bends too (${r.many} points, ${r.most.toFixed(2)} m)`);
    assert.equal(sum(tg), tw);
    line.push(`trailer ${(r.most * 100).toFixed(0)}`);
  }
  console.log('ok  ', spec.id.padEnd(9), 'cm:', line.join(', '));
}
times.sort((a, b) => a - b);
console.log(`ok   ${phone ? 'phone' : 'computer'}: a blow takes ${times[times.length >> 1].toFixed(1)} ms, at most ${times.at(-1).toFixed(1)}`);
