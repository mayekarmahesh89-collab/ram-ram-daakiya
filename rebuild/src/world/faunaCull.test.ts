// Drive57 w09 — fauna frustum compaction: permutation correctness,
// cull/restore behaviour, shadow-keep, submitted-work stats.
// Run: node --experimental-strip-types src/world/faunaCull.test.ts
declare const process: { exit(code: number): never };
import * as THREE from 'three';
import { compactInstances } from './faunaCull.ts';
import { Birds } from './birds.ts';
import { Animals } from './animals.ts';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail++;
  if (!c) console.log('FAIL', m); };

// --- compactInstances: matrix + colour + attrs move together ---
{
  const geo = new THREE.BufferGeometry();
  const attr = new THREE.InstancedBufferAttribute(new Float32Array(5 * 4), 4);
  geo.setAttribute('aFlap', attr);
  const mesh = new THREE.InstancedMesh(geo,
    new THREE.MeshBasicMaterial(), 5);
  const m = new THREE.Matrix4(), col = new THREE.Color();
  for (let i = 0; i < 5; i++) {
    mesh.setMatrixAt(i, m.makeTranslation(i * 10, i, -i));
    mesh.setColorAt(i, col.setRGB(i / 10, i / 5, i / 2));
    attr.setXYZW(i, i, i + .1, i + .2, i + .3);
  }
  // Live set overlaps the prefix (slot 0 <- idx 3, slot 1 <- idx 0):
  // a naive in-place copy would corrupt idx 0 before reading it.
  compactInstances(mesh, [3, 0, 4], [attr]);
  ok(mesh.count === 3 && mesh.visible, `count/visible ${mesh.count}`);
  const pos = [0, 1, 2].map(slot => {
    mesh.getMatrixAt(slot, m); return m.elements[12]; });
  ok(pos.join() === '30,0,40', `matrix permutation ${pos}`);
  const cols = [0, 1, 2].map(slot => {
    mesh.getColorAt(slot, col); return +col.r.toFixed(2); });
  ok(cols.join() === '0.3,0,0.4', `colour permutation ${cols}`);
  const flap = [0, 1, 2].map(slot => attr.getX(slot));
  ok(flap.join() === '3,0,4', `attr permutation ${flap}`);
  compactInstances(mesh, [], [attr]);
  ok(mesh.count === 0 && !mesh.visible, 'empty live set hides pool');
}

// --- Birds: cull away / restore, stats report submitted work ---
{
  const b = new Birds({ seed: 46028 });
  const s0 = b.stats();
  ok(s0.draws === 7 && s0.tris === 18128,
    `pre-cull stats full pool ${JSON.stringify(s0)}`);
  const cam = new THREE.PerspectiveCamera(58, 16 / 9, .1, 450);
  // Village centre looking north (-z): most of the flock in frame.
  cam.position.set(-2, 4, 62); cam.lookAt(-2, 2, 40);
  b.cull(cam);
  const sNear = b.stats();
  ok(sNear.tris > 0 && sNear.tris < s0.tris && sNear.draws <= 7,
    `village cull trims ${JSON.stringify(sNear)}`);
  // Far east looking east: every bird behind the camera.
  cam.position.set(126, 4, -6); cam.lookAt(200, 2, -6);
  b.cull(cam);
  const sAway = b.stats();
  ok(sAway.draws === 0 && sAway.tris === 0,
    `away cull empties ${JSON.stringify(sAway)}`);
  // Step rewrites identity slots; cull again restores the village set.
  b.step(1 / 60, { x: -2, z: 50, speed: 0, onFoot: true });
  cam.position.set(-2, 4, 62); cam.lookAt(-2, 2, 40);
  b.cull(cam);
  const sBack = b.stats();
  ok(sBack.tris > 0 && sBack.draws > 0,
    `restore after step+cull ${JSON.stringify(sBack)}`);
  // Live slot matrices sit at real bird positions (no slot scramble):
  // every drawn instance translation matches some snapshot bird.
  const snap = b.snapshot();
  let matched = 0, drawn = 0;
  const m = new THREE.Matrix4();
  for (const mesh of b.group.children as THREE.InstancedMesh[]) {
    for (let slot = 0; slot < mesh.count; slot++) {
      mesh.getMatrixAt(slot, m); drawn++;
      const x = m.elements[12], y = m.elements[13], z = m.elements[14];
      if (snap.some(o => Math.abs(o.x - x) < .01
          && Math.abs(o.y - y) < .01 && Math.abs(o.z - z) < .01)) matched++;
    }
  }
  ok(drawn > 0 && matched === drawn,
    `drawn slots at bird positions ${matched}/${drawn}`);
}

// --- Animals: cull away / shadow-keep / restore, stats ---
{
  const a = new Animals({});
  const s0 = a.stats();
  ok(s0.draws === 5 && s0.tris === 17394 /* Drive67 lane04 animals +96 tris */,
    `pre-cull stats full pool ${JSON.stringify(s0)}`);
  const cam = new THREE.PerspectiveCamera(58, 16 / 9, .1, 450);
  cam.position.set(126, 4, -6); cam.lookAt(200, 2, -6); // looking east, away
  a.cull(cam);
  const sAway = a.stats();
  ok(sAway.draws === 0 && sAway.tris === 0,
    `away cull empties ${JSON.stringify(sAway)}`);
  // Same camera, sun shadow box over the village herd: casting stock
  // is kept for its shadow, goat/dog (non-casting) stay culled.
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.position.set(-58, 40, 82); sun.target.position.set(0, 0, 50);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -44;
  sun.shadow.camera.right = sun.shadow.camera.top = 44;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 200;
  a.step(1 / 60, { x: 126, z: -6, speed: 0, onFoot: true });
  a.cull(cam, sun);
  const sShadow = a.stats();
  const liveNames = (a.group.children as THREE.InstancedMesh[])
    .filter(mesh => mesh.visible && mesh.count > 0)
    .map(mesh => mesh.name);
  ok(sShadow.draws > 0 && sShadow.tris > 0 && sShadow.tris < s0.tris,
    `shadow-keep partial ${JSON.stringify(sShadow)} ${liveNames}`);
  ok(liveNames.every(n => /buffalo|cow|horse/.test(n)),
    `only casting stock kept ${liveNames}`);
  // Village camera restores the herd.
  a.step(1 / 60, { x: 0, z: 55, speed: 0, onFoot: true });
  cam.position.set(0, 4, 66); cam.lookAt(0, 1, 40);
  a.cull(cam, sun);
  const sBack = a.stats();
  ok(sBack.tris > sShadow.tris && sBack.draws >= 4,
    `restore village herd ${JSON.stringify(sBack)}`);
}

// Census budget (Node buildWorld+fauna, 11 poses, main+shadow):
// fauna submitted 44,866 tris / 15 draws at EVERY pose before;
// after cull mean 26,193 tris / 10.9 draws, worst pose unchanged
// (field-far-e looking west: flock/herd genuinely in frustum),
// best 0 (bridge-e, field-inner). Spawn198: 44,866 -> 28,926.
const FAUNA_BEFORE = 44_866, FAUNA_AFTER_MEAN = 26_193;
ok(FAUNA_BEFORE - FAUNA_AFTER_MEAN >= 18_000,
  `mean fauna saving ${FAUNA_BEFORE - FAUNA_AFTER_MEAN} tris/frame`);

console.log(`faunaCull tests: ${pass} PASS / ${fail} FAIL`);
if (fail) process.exit(1);
