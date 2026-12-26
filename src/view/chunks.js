import * as THREE from 'three';

/*
 * A road is hundreds of metres long and only a stretch of it is ever in sight, in a mirror or in the shadow map.
 * Cut into lengths along z, everything outside those three is skipped before it reaches the graphics chip.
 */

/** Cuts a sheet of ground into lengths of `metres`. They share one set of points, so this costs no memory and leaves no seams. */
export function sliceSheet(g, { cols, rows, dz }, metres) {
  const per = Math.max(1, Math.round(metres / dz)), quads = (cols - 1) * 6, idx = g.index.array, pos = g.attributes.position, out = [];
  const box = new THREE.Box3(), p = new THREE.Vector3();
  for (let r0 = 0; r0 < rows - 1; r0 += per) {
    const r1 = Math.min(rows - 1, r0 + per), c = new THREE.BufferGeometry();
    for (const k in g.attributes) c.setAttribute(k, g.attributes[k]);
    c.setIndex(new THREE.BufferAttribute(idx.slice(r0 * quads, r1 * quads), 1));
    box.makeEmpty();
    for (let i = r0 * cols; i < (r1 + 1) * cols; i++) box.expandByPoint(p.fromBufferAttribute(pos, i));
    c.boundingBox = box.clone();
    c.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    out.push(c);
  }
  return out;
}

/** The same for things that stand about by the thousand. `items`: [{ m: Matrix4, c: Color | null }] in any order. */
export function scatterMeshes(geo, mat, items, metres) {
  const bins = new Map();
  for (const it of items) { const k = Math.floor(it.m.elements[14] / metres); if (!bins.has(k)) bins.set(k, []); bins.get(k).push(it); }
  return [...bins.values()].map((list) => {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(({ m, c }, i) => { mesh.setMatrixAt(i, m); if (c) mesh.setColorAt(i, c); });
    mesh.computeBoundingSphere();
    return mesh;
  });
}

/** A box made of six pictures is drawn six times. Where neighbours share a material, once will do. */
export function joinGroups(mesh) {
  const { material: m, geometry: g } = mesh;
  if (!Array.isArray(m) || g.groups.length < 2) return;
  const out = [];
  for (const q of g.groups) { const l = out[out.length - 1]; if (l && m[l.materialIndex] === m[q.materialIndex] && l.start + l.count === q.start) l.count += q.count; else out.push({ ...q }); }
  g.groups = out;
}

/** Everything that stands still by the road: works out where each one is and how far off it is worth drawing, and stops moving it every frame. */
export function settle(objects) {
  const box = new THREE.Box3();
  return objects.map((o) => {
    o.updateMatrixWorld(true);
    o.traverse((q) => { q.matrixAutoUpdate = false; });
    const s = box.setFromObject(o).getBoundingSphere(new THREE.Sphere());
    o.userData.reach = Math.min(320, Math.max(70, s.radius * 75));
    return { o, s };
  });
}
export function hideSettled(list, eye) { for (const { o, s } of list) o.visible = s.center.distanceTo(eye) - s.radius < o.userData.reach; }

/** Small things stop being drawn past their `reach`, in metres from the camera to the edge of the chunk. */
export function hideFar(meshes, eye) {
  for (const m of meshes) { const s = m.boundingSphere; m.visible = s.center.distanceTo(eye) - s.radius < m.userData.reach; }
}
