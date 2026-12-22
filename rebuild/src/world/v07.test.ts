// Drive32 v07 Haryana detail: site clearance gates (pure).
// Run: node --experimental-strip-types src/world/v07.test.ts
declare const process: any;
import { CHAUPAL_MOODHAS, MOODHA_H, SACRED_PEEPAL, SACRED_PEEPAL_COLLIDER,
  TUBEWELL, PROP_SPOTS,
  FOOTPRINTS, visualOBB }
  from './buildings.ts';
import { JOHAD, johadE, roadDist, trackDist, FIELD_RECTS } from './height.ts';
import { seedSeats } from './seats.ts';
import * as THREE from 'three';
import { makeTrees } from './trees.ts';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => {
  c ? pass++ : fail++; if (!c) console.log('FAIL', m);
};

// Chaupal: moodhas on chabutra (-2,44.7 hw5.2 hd1.7), clear of the two
// charpai beds and the x=2 track, hookah point (-2,45.35) reachable.
for (const m of CHAUPAL_MOODHAS) {
  ok(Math.abs(m.x + 2) + .30 <= 5.2 && Math.abs(m.z - 44.7) + .30 <= 1.7,
    `moodha ${m.x},${m.z} fully on chabutra`);
  ok(trackDist(m.x, m.z).d > 2.2, `moodha ${m.x} clear of track`);
}
for (const c of PROP_SPOTS.filter(s => s.kind === 'charpai' && s.y)) {
  for (const m of CHAUPAL_MOODHAS)
    ok(Math.hypot(m.x - c.x, m.z - c.z) > 1.15,
      `moodha ${m.x} clear of charpai ${c.x},${c.z}`);
}
ok(MOODHA_H === .42, 'moodha height .42');
const moodhaSeats = seedSeats().filter(s => s.type === 'moodha');
ok(moodhaSeats.length === 3 &&
  moodhaSeats.every((s, i) => s.x === CHAUPAL_MOODHAS[i].x &&
    s.z === CHAUPAL_MOODHAS[i].z), 'moodha seats match built spots');

// Peepal: ring r1.65 west of chabutra (edge -7.2), clear of handpump
// (-10,51) and haveli wall (z<=41.5), shade reach over chaupal west end.
ok(SACRED_PEEPAL.x + 1.65 < -7.2, 'peepal ring clear of chabutra');
ok(Math.hypot(SACRED_PEEPAL.x + 10, SACRED_PEEPAL.z - 51) > 3.5,
  'peepal clear of handpump');
ok(SACRED_PEEPAL.z - 1.65 > 41.5, 'peepal ring south of haveli wall');
ok(roadDist(SACRED_PEEPAL.x, SACRED_PEEPAL.z) > 8,
  'peepal clear of road loop');
ok(johadE(SACRED_PEEPAL.x, SACRED_PEEPAL.z) > 1.6, 'peepal clear of johad');

// Tubewell: outside johad basin, off road/track, khal end inside the
// sarson field rect (38,22) it irrigates.
ok(johadE(TUBEWELL.x, TUBEWELL.z) > 1.45, 'tubewell clear of johad basin');
ok(roadDist(TUBEWELL.x, TUBEWELL.z) > 10, 'tubewell clear of road');
ok(trackDist(TUBEWELL.x, TUBEWELL.z).d > 6, 'tubewell clear of track');
const khalEnd = { // local (11.2,.72) rotated by ry, place() transform
  x: TUBEWELL.x + 11.2 * Math.cos(TUBEWELL.ry) + .72 * Math.sin(TUBEWELL.ry),
  z: TUBEWELL.z - 11.2 * Math.sin(TUBEWELL.ry) + .72 * Math.cos(TUBEWELL.ry),
};
const sarson = FIELD_RECTS[3];
ok(Math.abs(khalEnd.x - sarson.x) < sarson.w / 2 &&
  Math.abs(khalEnd.z - sarson.z) < sarson.d / 2,
  `khal end ${khalEnd.x.toFixed(1)},${khalEnd.z.toFixed(1)} inside sarson field`);

// Johad anchors: ghat slabs/pots on west rim, perch east, wallow SE clay.
ok(johadE(JOHAD.x - 8.55, JOHAD.z - 1.5) > .85 &&
  johadE(JOHAD.x - 8.55, JOHAD.z - 1.5) < 1.1, 'wash slab on ghat shore');
ok(johadE(JOHAD.x + 8.6, JOHAD.z - 2.8) > 1.0, 'perch on east rim');
const wallowE = johadE(JOHAD.x + 6.4, JOHAD.z + 4.3);
ok(wallowE > .85 && wallowE < 1.1, 'wallow on SE clay ring');

// Drive33 foliage-in-interior: no branch/cluster/leaf instance may
// intersect any registry building volume (sacred peepal crown vs
// Dakghar east liner / haveli), and pruning must stay surgical:
// tree count, colliders and near-all instances survive.
{
  const trees = makeTrees(new THREE.Scene());
  ok(trees.treeCount === 103, `tree count ${trees.treeCount} (was 103)`);
  ok(trees.colliders.length === 103, 'trunk colliders unchanged');
  ok(trees.colliders.some(c => Math.abs(c.x - SACRED_PEEPAL.x) < .01 &&
    Math.abs(c.z - SACRED_PEEPAL.z) < .01), 'sacred peepal trunk stays');
  const vols = FOOTPRINTS.map(b => {
    const v = visualOBB(b), cos = Math.cos(b.rotY), sin = Math.sin(b.rotY);
    return { cx: b.x + v.cx * cos + v.cz * sin,
             cz: b.z - v.cx * sin + v.cz * cos,
             cos, sin, hw: v.hw, hd: v.hd, h: v.h };
  });
  const hits = (x: number, y: number, z: number, r: number) =>
    vols.some(b => {
      const dx = x - b.cx, dz = z - b.cz;
      const lx = dx * b.cos - dz * b.sin, lz = dx * b.sin + dz * b.cos;
      const ex = Math.max(Math.abs(lx) - b.hw, 0);
      const ez = Math.max(Math.abs(lz) - b.hd, 0);
      const ey = Math.max(-y, 0, y - b.h);
      return ex * ex + ey * ey + ez * ez < r * r;
    });
  const margin: Record<string, number> = {
    'trees-clusters': .06, 'trees-leafCards': .085 };
  const m4 = new THREE.Matrix4(), p = new THREE.Vector3(),
    q = new THREE.Quaternion(), sc = new THREE.Vector3(),
    c = new THREE.Vector3(), tip = new THREE.Vector3();
  for (const child of trees.group.children) {
    const mesh = child as THREE.InstancedMesh;
    if (!mesh.isInstancedMesh) continue;
    if (mesh.name === 'trees-trunks' || mesh.name === 'trees-contactDiscs') {
      ok(mesh.count === 103, `${mesh.name} count ${mesh.count}`);
      continue;
    }
    mesh.geometry.computeBoundingSphere();
    const bs = mesh.geometry.boundingSphere!;
    let bad = 0, roomCentres = 0;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m4); m4.decompose(p, q, sc);
      if (mesh.name === 'trees-branches') {
        tip.set(.16, 1, 0).applyMatrix4(m4);
        const r = .23 * Math.max(Math.abs(sc.x), Math.abs(sc.z)) + .15;
        for (let t = 0; t <= 24 && !bad; t++) {
          c.lerpVectors(p, tip, t / 24);
          if (hits(c.x, c.y, c.z, r)) bad++;
        }
      } else {
        c.copy(bs.center).applyMatrix4(m4);
        const r = bs.radius * Math.max(Math.abs(sc.x), Math.abs(sc.y),
          Math.abs(sc.z)) + (margin[mesh.name] ?? 0);
        if (hits(c.x, c.y, c.z, r)) bad++;
        if (c.x > -22.6 && c.x < -13.4 && c.y > .14 && c.y < 3.1 &&
            c.z > 39.9 && c.z < 48.1) roomCentres++;
      }
    }
    ok(bad === 0, `${mesh.name}: ${bad} instances inside a building`);
    ok(roomCentres === 0, `${mesh.name}: ${roomCentres} centres in Dakghar room`);
    ok(mesh.count > 1000, `${mesh.name} count ${mesh.count} (prune surgical)`);
  }
}

// Drive51 w13: sacred peepal bark must fit its collider. The probe
// manifest sets visual = collider shape, so it cannot catch a trunk
// mesh that outgrows r.76 -- measure the shipped instance directly:
// sample every trunk-triangle edge, max horizontal extent from the
// collider centre in the body band above the ring (y.39-1.7).
// Was 1.42m (hero overlapped bark by .57m at hip height on the ring);
// SACRED_TRUNK_K scales the one trunk inside the whitewash.
{
  const trees = makeTrees(new THREE.Scene());
  const mesh = trees.group.children.find(
    c => (c as THREE.InstancedMesh).name === 'trees-trunks') as THREE.InstancedMesh;
  const idx = trees.colliders.findIndex(c =>
    Math.abs(c.x - SACRED_PEEPAL.x) < .01 && Math.abs(c.z - SACRED_PEEPAL.z) < .01);
  const m4 = new THREE.Matrix4(); mesh.getMatrixAt(idx, m4);
  const pos = mesh.geometry.getAttribute('position');
  const index = mesh.geometry.index!;
  const v = (i: number) => new THREE.Vector3().fromBufferAttribute(pos, i);
  let extent = 0;
  for (let i = 0; i < index.count; i += 3) {
    const tri = [v(index.getX(i)), v(index.getX(i + 1)), v(index.getX(i + 2))]
      .map(p => p.applyMatrix4(m4));
    for (let e = 0; e < 3; e++) {
      const a = tri[e], b = tri[(e + 1) % 3];
      for (let k = 0; k <= 40; k++) {
        const px = a.x + (b.x - a.x) * k / 40;
        const py = a.y + (b.y - a.y) * k / 40;
        const pz = a.z + (b.z - a.z) * k / 40;
        if (py >= SACRED_PEEPAL_COLLIDER.y0 && py <= 1.7)
          extent = Math.max(extent,
            Math.hypot(px - SACRED_PEEPAL.x, pz - SACRED_PEEPAL.z));
      }
    }
  }
  console.log(`sacred peepal bark extent y.39-1.7: ${extent.toFixed(3)}m ` +
    `(collider r${SACRED_PEEPAL_COLLIDER.r})`);
  ok(extent <= SACRED_PEEPAL_COLLIDER.r + .02,
    `sacred bark ${extent.toFixed(3)}m inside collider r${SACRED_PEEPAL_COLLIDER.r} (no walk-through skin)`);
  ok(extent >= .55,
    `sacred trunk still mighty (${extent.toFixed(3)}m, whitewash not an empty shell)`);
}

console.log(`v07 tests: ${pass} PASS / ${fail} FAIL`);
if (fail) process.exit(1);
