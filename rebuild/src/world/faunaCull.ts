// Drive57 w09 — per-instance frustum compaction for the fauna pools.
//
// Birds (7 species, 71 instances, 18,128 tris) and animals (5 species,
// 17 instances, 17,258 tris + 9,480 shadow-pass tris for the casting
// stock) were the last uncompacted InstancedMesh pools in the world:
// frustumCulled=false by necessity (instances span the village), so
// every individual submitted every frame from every viewpoint —
// 44,866 tris / 15 draws measured at all 11 census poses (spawn,
// chaupal, ford, bridge-e, field-far-e, ...), 18-28% of the frame,
// including poses where the whole flock/herd is behind the camera.
// Trees/crops/houses already compact (testLoop updateWorldInstances /
// updateHouseInstances); fauna could not reuse that path because the
// per-instance shader attributes (aFlap / aAnim / aLife*) and tints
// must move with each matrix, and the matrices are rewritten by
// step() each frame at identity slots.
//
// Contract: step() writes every individual at its identity slot idx
// (unchanged), then cull(cam[, sun]) — called once per frame after
// the camera is final, before render — permutes the live individuals
// into slots [0..count) and hides empty species. The next step()
// rewrites identity slots in full, so cull must run again before the
// next render (main.ts does, beside updateWorldInstances). Without
// cull (headless tests, probes) the pools submit in full exactly as
// before. Culling is a conservative bounding-sphere frustum test
// only — no distance cap — so the rendered image is identical; a
// culled individual is wholly outside the frustum (and, for casting
// stock, outside the shadow frustum too, so its shadow cannot pop).
import * as THREE from 'three';

/** Permute live identity slots into the drawn prefix of an
 *  InstancedMesh, carrying instanceColor and every per-instance
 *  attribute with each matrix. Reads all live rows before writing
 *  any slot, so liveIdx may overlap the prefix arbitrarily. */
export function compactInstances(mesh: THREE.InstancedMesh,
    liveIdx: number[],
    attrs: THREE.InstancedBufferAttribute[] = []): void {
  const rows: { name: string; attr: THREE.InstancedBufferAttribute;
    data: Float32Array }[] = [];
  const grab = (name: string, attr: THREE.InstancedBufferAttribute) => {
    const size = attr.itemSize, data = new Float32Array(liveIdx.length * size);
    liveIdx.forEach((idx, slot) => data.set(
      (attr.array as Float32Array).subarray(idx * size, (idx + 1) * size),
      slot * size));
    rows.push({ name, attr, data });
  };
  grab('matrix', mesh.instanceMatrix);
  if (mesh.instanceColor) grab('color', mesh.instanceColor);
  attrs.forEach((a, i) => grab('attr' + i, a));
  for (const { attr, data } of rows) {
    (attr.array as Float32Array).set(data);
    attr.clearUpdateRanges();
    if (liveIdx.length > 0) {
      attr.addUpdateRange(0, data.length);
      attr.needsUpdate = true;
    }
  }
  mesh.count = liveIdx.length;
  mesh.visible = liveIdx.length > 0;
}

const _frustum = new THREE.Frustum();
const _mat = new THREE.Matrix4();
const _sphere = new THREE.Sphere();

/** Camera frustum for a final-pose camera (matrixWorld refreshed). */
export function cameraFrustum(cam: THREE.PerspectiveCamera): THREE.Frustum {
  cam.updateMatrixWorld();
  return _frustum.setFromProjectionMatrix(_mat.multiplyMatrices(
    cam.projectionMatrix, cam.matrixWorldInverse));
}

const _shadowFrustum = new THREE.Frustum();

/** Sun shadow frustum (shadow camera matrices refreshed first, as in
 *  updateHouseInstances — they are otherwise last frame's). */
export function shadowFrustum(sun: THREE.DirectionalLight): THREE.Frustum {
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  // The renderer refreshes the ortho projection inside the shadow
  // pass; cull runs before render, so do it here or frame 1 (and
  // headless use) tests against the default +-5 m box.
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.updateMatrices(sun);
  return _shadowFrustum.setFromProjectionMatrix(_mat.multiplyMatrices(
    sun.shadow.camera.projectionMatrix,
    sun.shadow.camera.matrixWorldInverse));
}

/** Conservative sphere-vs-frustum test at a world centre. */
export function sphereLive(frustum: THREE.Frustum,
    x: number, y: number, z: number, r: number): boolean {
  _sphere.center.set(x, y, z);
  _sphere.radius = r;
  return frustum.intersectsSphere(_sphere);
}
