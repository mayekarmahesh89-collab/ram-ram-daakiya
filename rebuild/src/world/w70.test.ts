// Drive32 w70 Haryana detail: site clearance gates (pure).
// Run: node --experimental-strip-types src/world/w70.test.ts
declare const process: any;
import { W70_TOKA, W70_AKHARA, W70_KIRANA, W70_KHEL, W70_BIJUKA,
  W70_SINTEX, w70RoofY } from './w70.ts';
import { BUILDINGS, PROP_SPOTS } from './buildings.ts';
import { johadE, roadDist, trackDist, FIELD_RECTS } from './height.ts';

let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => {
  c ? pass++ : fail++; if (!c) console.log('FAIL', m);
};
const clear = (p: { x: number; z: number }, road: number, track: number, name: string) => {
  ok(roadDist(p.x, p.z) > road, `${name} clear of road (${roadDist(p.x, p.z).toFixed(1)})`);
  ok(trackDist(p.x, p.z).d > track, `${name} clear of track (${trackDist(p.x, p.z).d.toFixed(1)})`);
};
// Point outside every building visual OBB expanded by pad (house frame).
const outsideBuildings = (x: number, z: number, pad: number) =>
  BUILDINGS.every(b => {
    const dx = x - b.x, dz = z - b.z, c = Math.cos(b.rotY), s = Math.sin(b.rotY);
    const lx = dx * c - dz * s - b.cx, lz = dx * s + dz * c - b.cz;
    return Math.abs(lx) > b.hw + pad || Math.abs(lz) > b.hd + pad;
  });

clear(W70_TOKA, 8, 2.5, 'toka');
ok(johadE(W70_TOKA.x, W70_TOKA.z) > 1.35, 'toka clear of johad basin');
ok(outsideBuildings(W70_TOKA.x, W70_TOKA.z, .9), 'toka clear of house OBBs');
ok(Math.hypot(W70_TOKA.x - 1.2, W70_TOKA.z - 44.9) > 3, 'toka clear of chaupal charpai');

clear(W70_AKHARA, 8, 3, 'akhara');
ok(johadE(W70_AKHARA.x, W70_AKHARA.z) > 1.5, 'akhara clear of johad basin');
ok(W70_AKHARA.x - W70_AKHARA.r > 4, 'akhara pit east of x=2 track band');
ok(Math.hypot(W70_AKHARA.x - 6, W70_AKHARA.z - 34.5) > W70_AKHARA.r + 1,
  'akhara clear of haveli SE corner');
ok(outsideBuildings(W70_AKHARA.x, W70_AKHARA.z, W70_AKHARA.r), 'akhara clear of houses');

clear(W70_KIRANA, 8, 2.5, 'kirana');
// Seth (-12,49.5) stands behind the shelf line (kirana z-0.87 back face),
// handpump (-10,51) and crate stack (-12.5,52) stay outside the counter.
ok(W70_KIRANA.z - .87 - 49.5 > .5, 'Seth clear behind kirana shelves');
for (const s of PROP_SPOTS.filter(s =>
  Math.hypot(s.x - W70_KIRANA.x, s.z - W70_KIRANA.z) < 4))
  // counter OBB (hw1.3 hd.3) + prop radius: crates/sacks sit in front
  // under the cantilevered awning as shop dressing, never inside it.
  ok(Math.abs(s.x - W70_KIRANA.x) > 1.75 || Math.abs(s.z - W70_KIRANA.z) > .75,
    `kirana clear of ${s.kind}@${s.x},${s.z}`);

clear(W70_KHEL, 8, 3, 'khel');
ok(johadE(W70_KHEL.x, W70_KHEL.z) > 1.2, 'khel outside johad basin/clay');
ok(Math.hypot(W70_KHEL.x - 33, W70_KHEL.z - 31) > 4,
  'khel clear of v07 tubewell kotha/motor/hauz');
ok(outsideBuildings(W70_KHEL.x, W70_KHEL.z, 1.3), 'khel clear of house OBBs');

ok(W70_BIJUKA.length === 3, 'bijuka x3');
for (const b of W70_BIJUKA) {
  clear(b, 8, 2.5, `bijuka@${b.x},${b.z}`);
  const inField = FIELD_RECTS.some(f => {
    const dx = b.x - f.x, dz = b.z - f.z, c = Math.cos(f.r), s = Math.sin(f.r);
    return Math.abs(dx * c - dz * s) < f.w / 2 - 2 &&
      Math.abs(dx * s + dz * c) < f.d / 2 - 2;
  });
  ok(inField, `bijuka@${b.x},${b.z} inside a crop field (not bund/road)`);
  ok(outsideBuildings(b.x, b.z, 2), `bijuka@${b.x},${b.z} clear of houses`);
}

// Sintex: stand legs land on the silhouette pyramid between eave and
// ridge, tank top clears the ridge so it reads at LOD distance.
for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
  const y = w70RoofY(W70_SINTEX.lx + sx * .45, W70_SINTEX.lz + sz * .45);
  ok(y > 5.27 * .62 && y < W70_SINTEX.standTop, `sintex leg roofY ${y.toFixed(2)} sane`);
}
ok(W70_SINTEX.standTop + W70_SINTEX.h > 5.27, 'sintex top above ridge');
ok(BUILDINGS.filter(b => b.lods.includes('silhouette')).length === 6,
  'six GLB houses get a tank (haveli already has one)');

console.log(`w70 tests: ${pass} PASS / ${fail} FAIL`);
if (fail) process.exit(1);
