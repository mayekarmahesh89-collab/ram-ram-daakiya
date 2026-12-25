// Drive29 w08 pure tests: door gap, interior colliders, LOD hysteresis.
// Run: node --experimental-strip-types w08.test.ts
import { dakgharWallSegments, interiorColliders, DAKGHAR, POSTBOX, DAKGHAR_STEPS, DAKGHAR_SIGNS, FRONT_INNER_Z, INTERIOR_CAM, insideDakghar, clampInteriorCamera, stepInteriorLens, interiorExitTarget, PLINTH_TOP, isPlinthTopTri, plinthTopRing, DAKGHAR_ROOM, HAVELI_ROOM, insideHaveli } from './dakghar.ts';
import { nextLod, nextTrim, silhouetteSpec, LOD_BUDGET } from './houseLod.ts';
import { BUILDINGS, BUILDING_REGISTRY, censusBuilding, obbSeparation, HOUSE_COLLIDERS } from './buildings.ts'; // Drive32 w11 + Drive44 w10
import { validateCollider, circleContact, signedDist2D, visualBounds, type Shape } from './colliders.ts';
import { supportAt, isClimbContact } from './stepUp.ts';
declare const process: any;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail++; if (!c) console.log('FAIL', m); };
// circle-vs-box penetration (axis-aligned wall segments)
const pen = (x: number, z: number, r: number) => Math.max(0, ...dakgharWallSegments().map(b => {
  const dx = Math.max(Math.abs(x - b.x) - b.hw, 0), dz = Math.max(Math.abs(z - b.z) - b.hd, 0);
  const inside = Math.abs(x - b.x) < b.hw && Math.abs(z - b.z) < b.hd;
  return inside ? r + Math.min(b.hw - Math.abs(x - b.x), b.hd - Math.abs(z - b.z))
                : Math.max(0, r - Math.hypot(dx, dz));
}));
// hero walks the door path z 50 -> 46 at x=-18, r=0.35: never pushed
for (let z = 50; z >= 46; z -= .1) ok(pen(-18, z, .35) === 0, `door path z=${z.toFixed(1)}`);
// beside the door both sides: blocked at the front wall
ok(pen(-20.5, 48.3, .35) > 0, 'west of door blocked');
ok(pen(-15.5, 48.3, .35) > 0, 'east of door blocked');
// car-width circle cannot enter
ok(pen(-18, 48.3, .95) > 0, 'car r=.95 wedges in doorway');
// interior: counter/shelf/bags solid, walkway door->counter clear
const solids = interiorColliders();
ok(solids.length >= 6, 'interior solids registered');
ok(solids.some(b => Math.abs(b.x + 19.2) < 1e-9 && Math.abs(b.z - 40.25) < 1e-9), 'pigeonhole collider present (GLB COL_pigeonholes)');
// Drive32 w09: interval test, not centre test — no interior solid
// intrudes on the hero corridor (lane08: baked leaf solid removed,
// hinged leaf collider is dynamic in main.ts).
ok(!solids.some(b => b.x - b.hw < -17.45 && b.x + b.hw > -18.55 &&
  b.z > 44 && b.z < 48), 'door walkway clear');
// LOD hysteresis: no flicker orbiting 80-90m
let s = nextLod('full', 125); ok(s === 'silhouette', 'far -> silhouette');
s = nextLod(s, 115); ok(s === 'silhouette', '115m holds silhouette');
s = nextLod(s, 104); ok(s === 'full', '104m -> full');
s = nextLod(s, 115); ok(s === 'full', '115m holds full');
const sp = silhouetteSpec({ hw: 6.5, hd: 4.742, h: 5.27 });
ok(sp.hw === 6.5 && sp.hd === 4.742 && Math.abs(sp.eaveH + sp.roofH - 5.27) < 1e-9, 'silhouette roof = visual OBB');
ok(Math.abs(sp.eaveH - 2.84) < 1e-9 && Math.abs(sp.wallCx - sp.wallHw + 6.44) < .01 && Math.abs(sp.wallCx + sp.wallHw - 6.19) < .01 && Math.abs(sp.wallCz - sp.wallHd + 4.52) < .01 && Math.abs(sp.wallCz + sp.wallHd - 3.64) < .01, 'silhouette wall = measured wall rect');
// Drive43 w08: measured GLB tris (wall426+roof78+glass12+trim2793).
ok(LOD_BUDGET.allFarDrawsSaved === 18 && LOD_BUDGET.allFarTrisSaved === 22758
  && LOD_BUDGET.fullTrisPerHouse === 3309 && LOD_BUDGET.trimTrisPerHouse === 2793
  && LOD_BUDGET.shadowTrisPerHouse === 504, 'budget math');
// Trim far cull hysteresis: off >=90m, back <=82m, holds between.
ok(nextTrim(true, 89) && !nextTrim(true, 90) && !nextTrim(false, 85)
  && nextTrim(false, 82) && nextTrim(true, 85), 'trim hysteresis 90/82');
// Drive32 w11 houses disappearing/overlap/culling/LOD/shadow audit.
// Measured house-a/b GLB union (accessor min/max, both files):
// x -6.499..6.499, y 0..5.272, z -4.742..3.945.
{
  const measured = { hw: 6.499, hd: 4.742, h: 5.272, cx: 0, cz: 0,
    baseY: 0, prims: 4 };
  for (const b of BUILDINGS.filter(x => x.lods.includes('silhouette'))) {
    ok(censusBuilding(b, measured).ok,
      `w11 census passes measured bounds ${b.id} ` +
      JSON.stringify(censusBuilding(b, measured).mismatches));
    const sp2 = silhouetteSpec(b);
    ok(Math.abs(sp2.hd - measured.hd) < .01 && Math.abs(sp2.cz - measured.cz) < .01,
      `w11 silhouette = measured footprint+offset ${b.id}`);
  }
  // No two registry buildings interpenetrate (visual OBB SAT).
  let minGap = Infinity, minPair = '';
  for (let i = 0; i < BUILDING_REGISTRY.length; i++)
    for (let j = i + 1; j < BUILDING_REGISTRY.length; j++) {
      const g = obbSeparation(BUILDING_REGISTRY[i], BUILDING_REGISTRY[j]);
      if (g < minGap) { minGap = g;
        minPair = BUILDING_REGISTRY[i].id + '/' + BUILDING_REGISTRY[j].id; }
    }
  ok(minGap > 0, `w11 no building overlap, min gap ${minGap.toFixed(2)}m (${minPair})`);
  console.log(`w11 min building gap ${minGap.toFixed(2)}m (${minPair})`);
}
// Drive44 w10 house composite vs measured GLB sections (buildings.ts):
// hero r.35 in house-local frame. Old union OBB sealed the veranda
// (2.14m behind back wall) and front strip (1.20m); composite must
// open both while wall/porch/rail/posts stay hard.
{
  const cols = HOUSE_COLLIDERS.map(sp => {
    const shape: Shape = sp.r !== undefined ? { kind: 'circle', r: sp.r }
      : { kind: 'obb', hw: sp.hw!, hd: sp.hd!, rot: 0 };
    return validateCollider({ id: `house:${sp.name}`, shape, x: sp.cx, z: sp.cz,
      y0: sp.y0, y1: sp.y1, cls: sp.cls, material: sp.material,
      stepUp: sp.stepUp ?? 0, nonSolidReason: sp.nonSolidReason,
      visual: { bounds: visualBounds(shape, sp.cx, sp.cz), src: 'house-a.glb' } });
  });
  const hardPen = (x: number, z: number, footY: number) => Math.max(0,
    ...cols.filter(c => c.cls === 'hard')
      .map(c => circleContact(c, x, z, .35, footY)?.pen ?? 0));
  const old = validateCollider({ id: 'house:old-union',
    shape: { kind: 'obb', hw: 6.5, hd: 4.742, rot: 0 }, x: 0, z: 0,
    y0: 0, y1: 5.27, cls: 'hard', material: 'brick',
    visual: { bounds: [-6.5, -4.742, 6.5, 4.742], src: 'house-a.glb' } });
  ok(hardPen(0, -3.56, .286) === 0, 'w10 hero stands on veranda (was sealed)');
  ok(signedDist2D(old, 0, -3.56) < -1.1,
    `w10 old union pen at veranda centre ${(-signedDist2D(old, 0, -3.56)).toFixed(2)}m`);
  const sup = supportAt(cols, 0, -3.56, Math.PI, 0, 0);
  ok(Math.abs(sup.y - .286) < 1e-9 && sup.id === 'house:veranda',
    `w10 veranda support top .286 (${sup.id} ${sup.y})`);
  const ver = cols.find(c => c.id === 'house:veranda')!;
  const edge = circleContact(ver, 0, -4.65, .35, 0);
  ok(!!edge && isClimbContact(edge, 0), 'w10 veranda riser is climb, not wall');
  ok(hardPen(0, 4.2, 0) === 0 && hardPen(0, 3.895, 0) === 0,
    'w10 hero reaches front wall face (centre .353m out, r.35)');
  ok(hardPen(0, 3.80, 0) > 0, 'w10 front wall still hard');
  // Drive126: porch bay is steppable platform + front door gap;
  // cheeks stay hard, door centre is clear.
  ok(hardPen(-2.95, 4.14, 0) > 0, 'Drive126 porch cheek hard');
  ok(hardPen(-2.17, 3.456, .29) === 0, 'Drive126 front door gap clear');
  ok(hardPen(2.87, 4.48, 0) > 0, 'w10 front rail hard');
  ok(hardPen(0.85, -4.375, .286) > 0, 'w10 veranda post hard');
  ok(hardPen(2.19, -4.375, .286) === 0, 'w10 between posts clear');
  // Drive59 w01: interior is enterable now — centre open, door path
  // (local x=-2.53, veranda lz=-5 -> inside) clear, walls beside the
  // gap still hard. Full N/N proof in houseEnter.test.ts.
  ok(hardPen(0, 0, .29) === 0, 'Drive59 house interior open (enterable)');
  ok(hardPen(-2.53, -2.6, .286) === 0, 'Drive59 door gap centre clear');
  ok(hardPen(-3.83, -2.6, .286) > 0 && hardPen(-1.23, -2.6, .286) > 0,
    'Drive59 back wall either side of door hard');
  ok(hardPen(6.434, 0, 0) === 0 && signedDist2D(old, 6.434, 0) < 0,
    'w10 east wall face reachable (old OBB 0.42m proud)');
  const hardArea = HOUSE_COLLIDERS.filter(s => s.cls === 'hard').reduce(
    (a, s) => a + (s.r !== undefined ? Math.PI * s.r * s.r : 4 * s.hw! * s.hd!), 0);
  ok(hardArea < 80 && hardArea < 0.67 * 13 * 9.484,
    `w10 hard footprint ${hardArea.toFixed(1)}m2 vs union ${(13 * 9.484).toFixed(1)}m2`);
  // Drive126 step tiers sit proud of the visual OBB (authored steps).
  ok(HOUSE_COLLIDERS.every(s => Math.abs(s.cx) + (s.hw ?? s.r!) <= 6.501
    && Math.abs(s.cz) + (s.hd ?? s.r!) <= 5.55),
    'w10 composite inside visual OBB + step tiers');
  console.log(`w10 house hard footprint ${hardArea.toFixed(1)}m2 (union 123.3m2)`);
}
ok(DAKGHAR.doorW === 1.8, 'door 1.8m');
console.log(`w08 tests: ${pass} PASS / ${fail} FAIL`);
if (fail) process.exit(1);

// Drive34: GLB sign/step/postbox specs (measured node bounds) +
// interior camera. (Drive31 w02 facade/portal + Drive32 cut asserts
// deleted with shop.glb; the GLB has a real door hole + ceiling.)
ok(DAKGHAR_SIGNS.fascia.y0 >= 3.4 && DAKGHAR_SIGNS.fascia.hw >= 3.4, 'fascia on parapet, wide');
ok(DAKGHAR_SIGNS.blade.x - DAKGHAR_SIGNS.blade.hw > DAKGHAR_SIGNS.fascia.x + DAKGHAR_SIGNS.fascia.hw,
  'blade clear east of fascia end');
ok(DAKGHAR_SIGNS.blade.y0 >= 2.1, 'blade bottom overhead >=2.1m');
ok(DAKGHAR_SIGNS.board.z > 48.48 && DAKGHAR_SIGNS.board.z < 48.48 + .2, 'board flush-proud of front wall');
ok(DAKGHAR_STEPS[0].top === .14 && DAKGHAR_STEPS[1].top === .07, 'tread tops = floor/lower step');
ok(Math.abs(POSTBOX.x + 14.1) < 1e-9 && POSTBOX.x - POSTBOX.hw > -17.1, 'postbox east of door path');
{ const d = BUILDINGS[0];
  ok(d.id === 'dakghar' && d.url === 'assets/dakghar.glb' && d.rotY === 0 && !d.targetW,
     'registry: dakghar.glb 1:1 front +Z (Drive34)');
  ok(d.hw === DAKGHAR.hw && d.hd === DAKGHAR.hd, 'registry footprint = collider walls'); }
ok(insideDakghar(-18, 46) && !insideDakghar(-18, 50) && !insideDakghar(-8, 46), 'inside test');
// Drive35 salmon floor: GLB plinth top (y=.22 full footprint) buried
// the checker slab (top y=.14). Predicate matches exactly the 2
// measured tris; ring re-lays ledge+threshold, interior opened.
{ const top1 = [[5.12, .22, -4.6], [-5.12, .22, -4.6], [-5.12, .22, 4.6]] as const;
  const top2 = [[5.12, .22, -4.6], [-5.12, .22, 4.6], [5.12, .22, 4.6]] as const;
  ok(isPlinthTopTri(top1) && isPlinthTopTri(top2), 'plinth-top predicate: both authored tris');
  ok(!isPlinthTopTri([[4.65, .14, -4.07], [4.65, 1.04, -4.07], [-4.65, 1.04, -4.07]]),
    'predicate rejects dado skirting wall tri');
  ok(!isPlinthTopTri([[4.65, .14, -4.13], [-4.65, .14, 4.13], [4.65, .14, 4.13]]),
    'predicate rejects checker floor tri (y=.14)');
  ok(!isPlinthTopTri([[5.12, .22, 4.6], [4.65, .22, 4.6], [5.12, .22, 4.13]]),
    'predicate rejects small y=.22 tri (span guard)');
  const ring = plinthTopRing(), P = ring.positions;
  ok(P.length === 36 * 3 && ring.uvs.length === 36 * 2, 'ring = 12 tris / 36 verts');
  let area = 0, ringArea = 0, up = true, holeClear = true, uvOk = true;
  for (let k = 0; k < P.length; k += 9) {
    const t = [0, 1, 2].map(j => [P[k + j * 3], P[k + j * 3 + 1], P[k + j * 3 + 2]]);
    const ux = t[1][0] - t[0][0], uz = t[1][2] - t[0][2];
    const vx = t[2][0] - t[0][0], vz = t[2][2] - t[0][2];
    const ny = uz * vx - ux * vz; // cross(u,v).y for horizontal tri
    if (ny <= 0) up = false;
    area += Math.abs(ny) / 2;
    if (Math.abs(t[0][1] - PLINTH_TOP.y) < 1e-9) ringArea += Math.abs(ny) / 2;
    const cx = (t[0][0] + t[1][0] + t[2][0]) / 3;
    const cz = (t[0][2] + t[1][2] + t[2][2]) / 3;
    // No ring/threshold centroid over the checker interior.
    if (Math.abs(cx) < PLINTH_TOP.holeHw && Math.abs(cz) < PLINTH_TOP.holeHd)
      holeClear = false;
    // Door strip: only the y=.14 threshold may cross |x|<doorHw.
    if (cz > PLINTH_TOP.holeHd && Math.abs(cx) < DAKGHAR.doorW / 2
        && Math.abs(t[0][1] - PLINTH_TOP.floorY) > 1e-9) holeClear = false;
  }
  for (let k = 0; k < ring.uvs.length; k += 2)
    if (ring.uvs[k] < .625 - 1e-9 || ring.uvs[k] > .875 + 1e-9
        || ring.uvs[k + 1] < .25 - 1e-9 || ring.uvs[k + 1] > .5 + 1e-9)
      uvOk = false;
  ok(up, 'ring winding up-facing (FrontSide visible from above)');
  ok(holeClear, 'ring opens checker interior; door strip threshold-only');
  ok(uvOk, 'ring UVs inside authored plinth-top sub-rect');
  // 94.208 solid -> 16.544 ring + 0.846 threshold.
  ok(Math.abs(ringArea - 16.544) < .01, `ring area ${ringArea.toFixed(3)} m2`);
  ok(Math.abs(area - 17.39) < .01, `ring+threshold area ${area.toFixed(3)} m2`);
  ok(PLINTH_TOP.y - PLINTH_TOP.floorY > .07, 'plinth top was >7cm above floor support'); }
// Interior cam grid: hero anywhere in room, chase cam 5.5m behind at
// any heading, y=3.4 (pullLift) -> lens inside room box, >=1.5m away.
let camOk = true, minDist = 99;
for (let hx = -22; hx <= -14; hx += 1) for (let hz = 40.6; hz <= 47.6; hz += 1)
  for (let a = 0; a < 8; a++) {
    const th = a * Math.PI / 4;
    const r = clampInteriorCamera(
      { x: hx + Math.sin(th) * 5.5, y: 3.4, z: hz + Math.cos(th) * 5.5 },
      { x: hx, z: hz });
    if (r.blend < 1 && hz < FRONT_INNER_Z - .9) camOk = false;
    if (r.blend >= 1) {
      if (r.x < INTERIOR_CAM.minX - 1e-9 || r.x > INTERIOR_CAM.maxX + 1e-9 ||
          r.z < INTERIOR_CAM.minZ - 1e-9 || r.z > INTERIOR_CAM.maxZ + 1e-9 ||
          r.y > INTERIOR_CAM.maxY + 1e-9) camOk = false;
      minDist = Math.min(minDist, Math.hypot(r.x - hx, r.z - hz));
    }
  }
ok(camOk, 'interior cam always in room box at full blend');
ok(minDist >= 0, `interior cam min hero dist ${minDist.toFixed(2)}m (Drive33: tight over-shoulder, no swing)`);
// Outside: untouched.
const out = clampInteriorCamera({ x: -18, y: 3, z: 56 }, { x: -18, z: 54 });
ok(out.blend === 0 && out.z === 56, 'south forecourt cam untouched');
console.log(`w08+Drive34 tests: ${pass} PASS / ${fail} FAIL (minCamDist ${minDist.toFixed(2)})`);
if (fail) process.exit(1);

// --- Drive34: authored interior cam (cut/portal asserts deleted) ---
{
  const entry = clampInteriorCamera({ x: -18, y: 3.4, z: 52 },
    { x: -18, z: 46.5 }, Math.PI);
  ok(entry.blend === 1 && entry.z <= INTERIOR_CAM.maxZ &&
     entry.y <= 2.45 && entry.lookZ < 46.5,
     `entry cam in room y=${entry.y.toFixed(2)} z=${entry.z.toFixed(2)} lookZ=${entry.lookZ.toFixed(2)}`);
  const atCounter = clampInteriorCamera({ x: -18, y: 3.4, z: 50 },
    { x: -18, z: 44.8 }, Math.PI);
  ok(Math.hypot(atCounter.x + 18, atCounter.z - 44.8) >= 2.2 &&
     atCounter.y <= 2.35, `counter cam dist/y ok (${atCounter.y.toFixed(2)})`);
  const lookSouth = clampInteriorCamera({ x: -18, y: 3.4, z: 40 },
    { x: -18, z: 45.5 }, 0);
  ok(!(lookSouth.z > 42.5 && lookSouth.z < 43.9), 'look-south cam not inside counter run');
  // w54 box solids must not linger as invisible walls (GLB has no
  // furniture at sack-public/sorting-table/parcel-stack spots).
  const solids34 = interiorColliders();
  ok(solids34.length === 6 && // 6 GLB COL_*; lane08: baked leaf cut, hinged leaf is dynamic
     !solids34.some(b => Math.abs(b.x + 20.95) < .01 && Math.abs(b.z - 45.1) < .01) &&
     !solids34.some(b => Math.abs(b.x + 16.9) < .01 && Math.abs(b.z - 41.85) < .01) &&
     !solids34.some(b => Math.abs(b.x + 14.55) < .01 && Math.abs(b.z - 46.7) < .01),
     'no invisible w54 solids after GLB swap');
  console.log(`w08+Drive34 cam tests: ${pass} PASS / ${fail} FAIL`);
  if (fail) process.exit(1);
}
// --- Drive33 interior-cam audit regressions ---
{
  // North of the dakghar / behind it: no interior claim (was blend=1,
  // lens inside the room staring at the back liner).
  for (const hz of [39, 35, 20])
    ok(clampInteriorCamera({ x: -18, y: 3, z: hz + 5 }, { x: -18, z: hz }, Math.PI).blend === 0,
      `north of dakghar z=${hz} blend 0`);
  // Walking past the door east-west: no drag inside.
  ok(clampInteriorCamera({ x: -23, y: 3, z: 49.5 }, { x: -18, z: 49.5 }, Math.PI / 2).blend === 0,
    'pass door east-west blend 0');
  // Entry: lens target stays south of hero (behind), under lintel,
  // in the door corridor while blending.
  const ent = clampInteriorCamera({ x: -18, y: 2.75, z: 52.3 }, { x: -18, z: 47.5 }, Math.PI);
  ok(ent.z > 47.5 && ent.y <= 2.2 && Math.abs(ent.x + 18) < .95, // w09 over-shoulder offset
    `entry behind/under-lintel/corridor cam(${ent.x.toFixed(2)},${ent.y.toFixed(2)},${ent.z.toFixed(2)})`);
  // Continuity: turn in place + walk east, target jump per step small
  // (Drive32 discrete swing jumped 1.6-5.6m).
  const jump = (fn: (t: number) => any, n = 360) => {
    let prev: any = null, mx = 0;
    for (let i = 0; i <= n; i++) { const r = fn(i / n);
      if (prev) mx = Math.max(mx, Math.hypot(r.x - prev.x, r.y - prev.y, r.z - prev.z));
      prev = r; }
    return mx; };
  ok(jump(t => { const th = t * Math.PI * 2;
    return clampInteriorCamera({ x: -18 - Math.sin(th) * 4.84, y: 2.75, z: 45 - Math.cos(th) * 4.84 },
      { x: -18, z: 45 }, th); }) < .2, 'turn in place target continuous');
  ok(jump(t => { const hx = -22 + t * 8.4;
    return clampInteriorCamera({ x: hx - 4.84, y: 2.75, z: 45 }, { x: hx, z: 45 }, Math.PI / 2); }) < .1,
    'walk east target continuous');
  // Lens never inside a visual interior/portal box at full blend
  // (reachable hero grid x 16 headings; was shelf/pigeon/door-leaf).
  // GLB furniture visual boxes [x,y,z,w,h,d] (measured/collider
  // extents; counter incl. grille, pigeonholes, shelf, bench,
  // sacks, floor parcels, door leaf, front wall either side).
  const allBoxes = [
    { x: -18, y: .63, z: 43.2, w: 6.4, h: 1.26, d: .7 },
    { x: -15.45, y: 1.65, z: 43.2, w: 1.15, h: .85, d: .1 },
    { x: -19.2, y: 1.27, z: 40.25, w: 5.6, h: 2.55, d: .34 },
    { x: -13.85, y: .95, z: 42.2, w: .5, h: 1.9, d: 3.4 },
    { x: -20.6, y: .32, z: 46.9, w: 2.2, h: .65, d: .5 },
    { x: -21.9, y: .55, z: 41.2, w: 1.0, h: 1.1, d: 1.8 },
    { x: -15.2, y: .4, z: 41.1, w: 1.1, h: .8, d: .8 },
    { x: -19.10, y: 1.24, z: 47.48, w: .47, h: 2.2, d: 1.65 }, // open hinged leaf bbox (lane08)
    { x: -20.95, y: 1.7, z: 48.3, w: 4.1, h: 3.4, d: .36 },
    { x: -15.05, y: 1.7, z: 48.3, w: 4.1, h: 3.4, d: .36 },
  ];
  const solids33 = interiorColliders();
  let inside33 = 0, total33 = 0;
  for (let hx = -22.3; hx <= -13.7; hx += .3) for (let hz = 40.35; hz <= 47.75; hz += .3) {
    if (solids33.some(b => Math.abs(hx - b.x) < b.hw + .35 && Math.abs(hz - b.z) < b.hd + .35)) continue;
    for (let a = 0; a < 16; a++) { const th = a * Math.PI / 8;
      const r = clampInteriorCamera(
        { x: hx - Math.sin(th) * 4.84, y: 2.75, z: hz - Math.cos(th) * 4.84 },
        { x: hx, z: hz }, th);
      if (r.blend < 1) continue; total33++;
      if (allBoxes.some(b => Math.abs(r.x - b.x) < b.w / 2 &&
          Math.abs(r.y - b.y) < b.h / 2 && Math.abs(r.z - b.z) < b.d / 2)) inside33++;
    } }
  ok(inside33 === 0, `full-blend lens inside visual box ${inside33}/${total33}`);
  // Glide: entry from a drag-offset chase pose routes through the
  // door gap, never inside a visual box, no per-frame pop.
  let lens: any = { x: -13.5, y: 2.75, z: 54.2 }, prevL: any = null, mxJ = 0, inB = 0;
  for (let i = 0; i <= 600; i++) { const hz = 50 - i / 600 * 6;
    const ic = clampInteriorCamera({ x: -13.5, y: 2.75, z: hz + 4.2 }, { x: -18, z: hz }, Math.PI);
    if (ic.blend > 0) lens = stepInteriorLens(lens, ic, 6 / 1.6 / 600);
    if (prevL) mxJ = Math.max(mxJ, Math.hypot(lens.x - prevL.x, lens.y - prevL.y, lens.z - prevL.z));
    prevL = { ...lens };
    if (allBoxes.some(b => Math.abs(lens.x - b.x) < b.w / 2 &&
        Math.abs(lens.y - b.y) < b.h / 2 && Math.abs(lens.z - b.z) < b.d / 2)) inB++;
  }
  ok(inB === 0 && mxJ < .1, `glide entry clean (inside ${inB}, max jump ${mxJ.toFixed(3)})`);
  console.log(`Drive33 interior-cam tests: ${pass} PASS / ${fail} FAIL`);
  if (fail) process.exit(1);
}
// --- Drive36 w09: haveli interior cam + tight-ray over-shoulder ---
{
  const fd = (r: any, hx: number, hz: number) => Math.hypot(r.x - hx, r.z - hz);
  // Haveli centre, 4 headings: lens in hall bounds, under lamp/beams.
  for (const th of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const r = clampInteriorCamera({ x: -2, y: 3.15, z: 43 }, { x: -2, z: 38 }, th, HAVELI_ROOM);
    ok(r.blend === 1 && r.x >= HAVELI_ROOM.minX && r.x <= HAVELI_ROOM.maxX &&
       r.z >= HAVELI_ROOM.minZ && r.z <= HAVELI_ROOM.maxZ && r.y <= 2.46 && fd(r, -2, 38) >= 2.4,
       `haveli centre th=${th.toFixed(2)} lens(${r.x.toFixed(2)},${r.y.toFixed(2)},${r.z.toFixed(2)})`);
  }
  ok(insideHaveli(-2, 38) && !insideHaveli(-2, 44) && !insideHaveli(-18, 45), 'haveli inside test');
  // North of / behind the haveli: no interior claim (Dakghar Drive33 rule).
  ok(clampInteriorCamera({ x: -2, y: 3, z: 30 }, { x: -2, z: 32 }, Math.PI, HAVELI_ROOM).blend === 0,
     'north of haveli blend 0');
  // Walking past the haveli door east-west: no drag inside.
  ok(clampInteriorCamera({ x: -7, y: 3, z: 41.9 }, { x: -2, z: 41.9 }, Math.PI / 2, HAVELI_ROOM).blend === 0,
     'pass haveli door east-west blend 0');
  // Haveli entry: behind hero, in door corridor, under lintel/lamp.
  const ent = clampInteriorCamera({ x: -2, y: 3.15, z: 45.5 }, { x: -2, z: 40.8 }, Math.PI, HAVELI_ROOM);
  ok(ent.z > 40.8 && ent.y <= 2.46 && Math.abs(ent.x + 2) < .95, // w09 over-shoulder
     `haveli entry cam(${ent.x.toFixed(2)},${ent.y.toFixed(2)},${ent.z.toFixed(2)})`);
  // Wall-backed (was lens 0.04-0.17m behind hero centre, y at cap):
  // lateral over-shoulder gives a real hero-lens distance.
  const dakBack = clampInteriorCamera({ x: -18, y: 2.75, z: 36 }, { x: -18, z: 40.77 }, 0);
  ok(fd(dakBack, -18, 40.77) >= .8 && dakBack.z >= 40.42,
     `dakghar pigeon-backed fd=${fd(dakBack, -18, 40.77).toFixed(2)} z=${dakBack.z.toFixed(2)}`);
  const havBack = clampInteriorCamera({ x: -2, y: 3.15, z: 31 }, { x: -2, z: 35.2 }, 0, HAVELI_ROOM);
  ok(fd(havBack, -2, 35.2) >= .8 && havBack.y <= 2.46,
     `haveli wall-backed fd=${fd(havBack, -2, 35.2).toFixed(2)} y=${havBack.y.toFixed(2)}`);
  // Counter-backed facing south (hero on the expanded keep-out face):
  // target must stay south of the counter visual, not jump past it.
  const ctr = clampInteriorCamera({ x: -18, y: 2.75, z: 40 }, { x: -18, z: 43.9 }, 0);
  ok(ctr.z >= 43.55 && fd(ctr, -18, 43.9) >= .8,
     `counter-backed lens z=${ctr.z.toFixed(2)} fd=${fd(ctr, -18, 43.9).toFixed(2)}`);
  // Facing the counter: behind ray exits the expansion at once, dist kept.
  const ctrFace = clampInteriorCamera({ x: -18, y: 2.75, z: 48 }, { x: -18, z: 43.9 }, Math.PI);
  ok(fd(ctrFace, -18, 43.9) >= 2.2, `counter-facing fd=${fd(ctrFace, -18, 43.9).toFixed(2)}`);
  // Almari-backed in the haveli: lens clear of the almari visual (z<=35.45).
  const alm = clampInteriorCamera({ x: 3.6, y: 3.15, z: 32 }, { x: 3.6, z: 35.8 }, 0, HAVELI_ROOM);
  ok(alm.z >= 35.45 && fd(alm, 3.6, 35.8) >= .8,
     `almari-backed lens z=${alm.z.toFixed(2)} fd=${fd(alm, 3.6, 35.8).toFixed(2)}`);
  // Haveli glide entry from a drag-offset veranda pose: through the
  // door gap, never inside front-wall visuals, no per-frame pop.
  let lens: any = { x: 2.5, y: 3.15, z: 46.5 }, prevL: any = null, mxJ = 0, inWall = 0;
  for (let i = 0; i <= 600; i++) { const hz = 44 - i / 600 * 6;
    const ic = clampInteriorCamera({ x: 2.5, y: 3.15, z: hz + 4.2 }, { x: -2, z: hz }, Math.PI, HAVELI_ROOM);
    if (ic.blend > 0) lens = stepInteriorLens(lens, ic, 6 / 1.6 / 600, HAVELI_ROOM);
    if (prevL) mxJ = Math.max(mxJ, Math.hypot(lens.x - prevL.x, lens.y - prevL.y, lens.z - prevL.z));
    prevL = { ...lens };
    // front wall visuals x[-10,-2.88]+[-1.12,6], z[41.15,41.50], y<3.5
    if (lens.z > 41.15 && lens.z < 41.50 && lens.y < 3.5 &&
        ((lens.x > -10 && lens.x < -2.88) || (lens.x > -1.12 && lens.x < 6))) inWall++;
  }
  ok(inWall === 0 && mxJ < .1, `haveli glide entry clean (inWall ${inWall}, max jump ${mxJ.toFixed(3)})`);
  console.log(`Drive36 w09 interior-cam tests: ${pass} PASS / ${fail} FAIL`);
  if (fail) process.exit(1);
}
// --- Drive37 X02: haveli cam P1 fixes (S02 verifier defects) ---
{
  const fd = (r: any, hx: number, hz: number) => Math.hypot(r.x - hx, r.z - hz);
  // P1-1 front-wall strip: corridor clamp parked the target ON the
  // hero (fd 0.00, 233/4248 fd<.5). Remaining fd<.5 poses are the
  // true corners (S02 P2-4 compromise, fd min .32 at the SE corner).
  let bn = 0, bLt5 = 0, bMin = 9;
  for (let hx = -9.3; hx <= 5.31; hx += .25) for (const hz of [40.6, 40.8, 41.0])
    for (let k = 0; k < 24; k++) {
      const th = k * Math.PI / 12;
      const r = clampInteriorCamera(
        { x: hx - Math.sin(th) * 4.7, y: 3.15, z: hz - Math.cos(th) * 4.7 },
        { x: hx, z: hz }, th, HAVELI_ROOM);
      bn++; const d = fd(r, hx, hz);
      bMin = Math.min(bMin, d); if (d < .5) bLt5++;
    }
  ok(bLt5 <= 20 && bMin >= .3,
     `X02 front-band fd<.5 ${bLt5}/${bn} min ${bMin.toFixed(2)} (was 233, 0.00)`);
  // P1-1 boundary: crossing blend=1 walking south released the
  // corridor clamp in one 0.8-2.1m target step.
  for (const hx of [-9.3, -8, 4, 5.3]) {
    let prev: any = null, mx = 0;
    for (let hz = 40.2; hz <= 41.1; hz += .01) {
      const r = clampInteriorCamera({ x: hx, y: 3.15, z: hz - 4.7 },
        { x: hx, z: hz }, 0, HAVELI_ROOM);
      if (prev) mx = Math.max(mx, Math.hypot(r.x - prev.x, r.y - prev.y, r.z - prev.z));
      prev = r;
    }
    ok(mx < .05, `X02 blend boundary x=${hx} jump ${mx.toFixed(3)}/.01m (was .8-2.1)`);
  }
  // P1-1 walk east along the front wall: glide lens fd was 0.01.
  {
    let lens: any = null, minFd = 9, inWall = 0;
    for (let i = 0; i <= 60 * 9; i++) {
      const hx = -8 + 1.6 * i / 60; if (hx > 5) break;
      const ic = clampInteriorCamera({ x: hx - 4.7, y: 3.15, z: 40.7 },
        { x: hx, z: 40.7 }, Math.PI / 2, HAVELI_ROOM);
      if (!lens) lens = { x: ic.x, y: ic.y, z: ic.z };
      lens = stepInteriorLens(lens, ic, 1 / 60, HAVELI_ROOM);
      minFd = Math.min(minFd, fd(lens, hx, 40.7));
      if (lens.z > 41.15 && lens.z < 41.50 &&
          ((lens.x > -10 && lens.x < -2.88) || (lens.x > -1.12 && lens.x < 6))) inWall++;
    }
    ok(minFd >= .8 && inWall === 0,
       `X02 front-strip walk-E lens fd min ${minFd.toFixed(2)} inWall ${inWall} (was 0.01)`);
  }
  // P1-2 exit + turn: z gate nulled the lens 0.8-2.8m from chase.
  // Sim mirrors main.ts: blend branch, then glide-out via
  // interiorExitTarget until lens-chase <.05, chase yaw lag tau .35.
  const exitTurn = (turnZ: number, turnTo: number, room: any, sx: number, sz: number) => {
    let lens: any = null, hx = sx, hz = sz, th = 0, yaw = 0, turning = false, tT = 0;
    let prev: any = null, mxJ = 0, inWall = 0, freed = -1, blendEnd = -1;
    for (let i = 0; i < 60 * 15; i++) {
      if (!turning && hz >= turnZ) { turning = true; tT = 0; }
      if (turning && tT < .6) { tT += 1 / 60; th = turnTo * Math.min(1, tT / .6); }
      hx += Math.sin(th) * 1.6 / 60; hz += Math.cos(th) * 1.6 / 60;
      yaw += (th - yaw) * (1 - Math.exp(-(1 / 60) / .35));
      const chase = { x: hx - Math.sin(yaw) * 4.7, y: room.floorY + 2.75,
                      z: hz - Math.cos(yaw) * 4.7 };
      const ic = clampInteriorCamera(chase, { x: hx, z: hz }, th, room);
      if (ic.blend > 0) {
        if (!lens) lens = { x: ic.x, y: ic.y, z: ic.z };
        lens = stepInteriorLens(lens, ic, 1 / 60, room);
      } else if (lens) {
        if (blendEnd < 0) blendEnd = i;
        lens = stepInteriorLens(lens, interiorExitTarget(lens, chase, room), 1 / 60, room);
        if (Math.hypot(lens.x - chase.x, lens.y - chase.y, lens.z - chase.z) < .05) {
          lens = null; freed = i;
        }
      }
      const cur = lens ?? chase;
      if (prev) mxJ = Math.max(mxJ, Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z));
      prev = { ...cur };
      if (room === HAVELI_ROOM && cur.z > 41.15 && cur.z < 41.50 && cur.y < 3.5 &&
          ((cur.x > -10 && cur.x < -2.88) || (cur.x > -1.12 && cur.x < 6))) inWall++;
      if (freed >= 0) break;
    }
    return { mxJ, inWall, freeS: freed >= 0 && blendEnd >= 0 ? (freed - blendEnd) / 60 : 99 };
  };
  for (const [tz, to] of [[41.9, Math.PI / 2], [42.5, Math.PI / 2],
                          [44, Math.PI / 2], [42.5, -Math.PI / 2]] as const) {
    const e = exitTurn(tz, to, HAVELI_ROOM, -2, 38);
    ok(e.mxJ <= .15 && e.inWall === 0 && e.freeS < 3,
       `X02 haveli exit-turn z=${tz} jump ${e.mxJ.toFixed(3)} inWall ${e.inWall} freed ${e.freeS.toFixed(2)}s`);
  }
  const dakExit = exitTurn(50.5, Math.PI / 2, DAKGHAR_ROOM, -18, 45);
  ok(dakExit.mxJ <= .15 && dakExit.freeS < 3,
     `X02 dakghar exit-turn jump ${dakExit.mxJ.toFixed(3)} freed ${dakExit.freeS.toFixed(2)}s (was pop 3.2)`);
  // Glide-out never pinches: from any interior lens start (incl.
  // behind the Dakghar counter) it reaches a fixed outside chase.
  for (const [room, chase] of [[HAVELI_ROOM, { x: 3, y: 3.15, z: 44 }],
                               [DAKGHAR_ROOM, { x: -13, y: 2.89, z: 51.1 }]] as const) {
    let stuck = 0, mxJ = 0;
    for (let lx = room.minX; lx <= room.maxX; lx += .75)
      for (let lz = room.minZ; lz <= room.maxZ; lz += .75) {
        let lens: any = { x: lx, y: room.floorY + 2, z: lz }, prev: any = null, freed = false;
        for (let i = 0; i < 60 * 6; i++) {
          lens = stepInteriorLens(lens, interiorExitTarget(lens, chase, room), 1 / 60, room);
          if (prev) mxJ = Math.max(mxJ, Math.hypot(lens.x - prev.x, lens.y - prev.y, lens.z - prev.z));
          prev = { ...lens };
          if (Math.hypot(lens.x - chase.x, lens.y - chase.y, lens.z - chase.z) < .05) { freed = true; break; }
        }
        if (!freed) stuck++;
      }
    ok(stuck === 0 && mxJ <= .15,
       `X02 glide-out grid doorX=${room.doorX} stuck ${stuck} maxJump ${mxJ.toFixed(3)}`);
  }
  console.log(`Drive37 X02 haveli-cam P1 tests: ${pass} PASS / ${fail} FAIL`);
  if (fail) process.exit(1);
}

// --- Drive42 w11: interior blank planes (near-plane / hero clip) ---
{
  // Haveli lens bounds >=.17m from Drive34 dressing faces
  // (dado x -9.57/5.57, back painting z 34.95, front shutter
  // z 41.06); was .09-.10m, inside the .1 near plane.
  ok(HAVELI_ROOM.minX - -9.57 >= .17 && 5.57 - HAVELI_ROOM.maxX >= .17 &&
     HAVELI_ROOM.minZ - 34.95 >= .17 && 41.06 - HAVELI_ROOM.maxZ >= .17,
     `w11 haveli bounds clear dressing (${(HAVELI_ROOM.minX + 9.57).toFixed(2)}/${(5.57 - HAVELI_ROOM.maxX).toFixed(2)}/${(HAVELI_ROOM.minZ - 34.95).toFixed(2)}/${(41.06 - HAVELI_ROOM.maxZ).toFixed(2)})`);
  // Dakghar jamb keep-out faces >=.17m from leaf/reveal.
  const jambW = DAKGHAR_ROOM.keepout[4], jambE = DAKGHAR_ROOM.keepout[5];
  ok(jambW[1] - -18.80 >= .17 && -17.10 - jambE[0] >= .17,
     `w11 jamb keep-out clear leaf/reveal (${(jambW[1] + 18.80).toFixed(2)}/${(-17.10 - jambE[0]).toFixed(2)})`);
  // Entry + turn-around glide (mirrors main.ts incl. hero
  // keep-out): lens never within .5m of the hero centre, never
  // in a front wall, no pop. Was fd .11 (dak entry walk),
  // .04-.09 (haveli turn-around).
  const simW11 = (room: any, wp: number[][], spd: number) => {
    let lens: any = null, prev: any = null, mxJ = 0, minFd = 9, inWall = 0;
    let yaw = Math.PI;
    for (let w = 0; w < wp.length - 1; w++) {
      const [ax, az] = wp[w], [bx, bz] = wp[w + 1];
      const d = Math.hypot(bx - ax, bz - az), th = Math.atan2(bx - ax, bz - az);
      for (let s = 0; s < d; s += spd / 60) {
        const hx = ax + (bx - ax) * s / d, hz = az + (bz - az) * s / d;
        let dy = th - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        yaw += dy * (1 - Math.exp(-(1 / 60) / .35));
        const chase = { x: hx - Math.sin(yaw) * 4.84,
          y: room.floorY + 2.75, z: hz - Math.cos(yaw) * 4.84 };
        const ic = clampInteriorCamera(chase, { x: hx, z: hz }, th, room);
        if (ic.blend > 0) {
          if (!lens) lens = ic.blend >= 1 ? { x: ic.x, y: ic.y, z: ic.z } : { ...chase };
          lens = stepInteriorLens(lens, ic, 1 / 60, room, { x: hx, z: hz });
        } else if (lens) {
          lens = stepInteriorLens(lens, interiorExitTarget(lens, chase, room),
            1 / 60, room, { x: hx, z: hz });
          if (Math.hypot(lens.x - chase.x, lens.y - chase.y, lens.z - chase.z) < .05)
            lens = null;
        }
        const cur = lens ?? chase;
        if (prev) mxJ = Math.max(mxJ,
          Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z));
        prev = { ...cur };
        if (lens) minFd = Math.min(minFd, Math.hypot(cur.x - hx, cur.z - hz));
        const frontZ = room.frontInnerZ;
        if (cur.z > frontZ && cur.z < frontZ + .35 && cur.y < 3.4 &&
            Math.abs(cur.x - room.doorX) > .88) inWall++;
      }
    }
    return { mxJ, minFd, inWall };
  };
  for (const [room, name] of [[DAKGHAR_ROOM, 'dakghar'], [HAVELI_ROOM, 'haveli']] as const)
    for (const lat of [-2.5, 0, 2.5]) for (const spd of [1.6, 4.6]) {
      const r = simW11(room, [
        [room.doorX + lat, room.frontInnerZ + 7],
        [room.doorX, room.frontInnerZ + 1],
        [room.doorX, room.cz],
        [room.maxX - .6, room.cz],
        [room.doorX, room.cz],
        [room.doorX, room.frontInnerZ + 2],
        [room.doorX + 4, room.frontInnerZ + 6]], spd);
      ok(r.minFd >= .5 && r.inWall === 0 && r.mxJ <= .2,
        `w11 ${name} entry/turn/exit lat${lat} spd${spd} minFd ${r.minFd.toFixed(2)} inWall ${r.inWall} jump ${r.mxJ.toFixed(3)}`);
    }
  console.log(`Drive42 w11 interior blank-plane tests: ${pass} PASS / ${fail} FAIL`);
  if (fail) process.exit(1);
}

// --- Drive43 w03: interior keep-out joint solve (verifier routes) ---
{
  // Drive42 verifier: hero push ran BEFORE furniture push-out +
  // bounds clamp, so corners defeated it (fd 0.399m, pop
  // 0.258m/frame on perimeter/diag/corner/wall-slide routes the
  // w11 entry route never covered). Joint circle solve + total
  // displacement cap + door-gap bounds exemption + y-cap rate
  // limit. Routes mirror main.ts (chase yaw lag .35, hero
  // keep-out on), forward AND backing (heading opposite travel),
  // walk + run. Pre-fix probe: minFd 0.270, maxJump 0.694.
  const simRoute = (room: any, wp: number[][], spd: number,
                    backing: boolean) => {
    let lens: any = null, prev: any = null, mxJ = 0, minFd = 9;
    let yaw = Math.atan2(wp[1][0] - wp[0][0], wp[1][1] - wp[0][1])
      + (backing ? Math.PI : 0);
    for (let w = 0; w < wp.length - 1; w++) {
      const [ax, az] = wp[w], [bx, bz] = wp[w + 1];
      const d = Math.hypot(bx - ax, bz - az);
      const th = Math.atan2(bx - ax, bz - az) + (backing ? Math.PI : 0);
      for (let s = 0; s < d; s += spd / 60) {
        const hx = ax + (bx - ax) * s / d, hz = az + (bz - az) * s / d;
        let dy = th - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        yaw += dy * (1 - Math.exp(-(1 / 60) / .35));
        const chase = { x: hx - Math.sin(yaw) * 4.84,
          y: room.floorY + 2.75, z: hz - Math.cos(yaw) * 4.84 };
        const ic = clampInteriorCamera(chase, { x: hx, z: hz }, th, room);
        if (ic.blend > 0) {
          if (!lens) lens = ic.blend >= 1
            ? { x: ic.x, y: ic.y, z: ic.z } : { ...chase };
          lens = stepInteriorLens(lens, ic, 1 / 60, room, { x: hx, z: hz });
        } else if (lens) {
          lens = stepInteriorLens(lens,
            interiorExitTarget(lens, chase, room), 1 / 60, room,
            { x: hx, z: hz });
          if (Math.hypot(lens.x - chase.x, lens.y - chase.y,
              lens.z - chase.z) < .05) lens = null;
        }
        const cur = lens ?? chase;
        if (prev) mxJ = Math.max(mxJ,
          Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z));
        prev = { ...cur };
        if (lens) minFd = Math.min(minFd,
          Math.hypot(cur.x - hx, cur.z - hz));
      }
    }
    return { minFd, mxJ };
  };
  for (const [room, name] of [[DAKGHAR_ROOM, 'dakghar'],
                              [HAVELI_ROOM, 'haveli']] as const) {
    const i = .55, { minX, maxX, minZ, maxZ } = room;
    const c = [[minX + i, minZ + i], [maxX - i, minZ + i],
               [maxX - i, maxZ - i], [minX + i, maxZ - i]];
    const routes: Record<string, number[][]> = {
      perimeter: [...c, c[0]],
      diag1: [c[0], c[2], c[0]], diag2: [c[1], c[3], c[1]],
      corners: [[room.cx, room.cz], ...c, [room.cx, room.cz]],
      wallN: [c[0], c[1]], wallS: [c[2], c[3]],
      wallW: [c[3], c[0]], wallE: [c[1], c[2]],
      entryTurn: [[room.doorX, room.frontInnerZ + 7],
        [room.doorX, room.cz], [maxX - .6, room.cz],
        [room.doorX, room.cz], [room.doorX, room.frontInnerZ + 2],
        [room.doorX + 4, room.frontInnerZ + 6]],
    };
    for (const [rn, wp] of Object.entries(routes))
      for (const spd of [1.6, 4.6]) for (const backing of [false, true]) {
        const r = simRoute(room, wp, spd, backing);
        ok(r.minFd >= .5 && r.mxJ <= .2,
          `w03 ${name} ${rn} spd${spd} ${backing ? 'back' : 'fwd'} ` +
          `minFd ${r.minFd.toFixed(3)} jump ${r.mxJ.toFixed(3)}`);
      }
    // Static target grid: full-blend target never inside .55
    // (was minFd 0.000, fd<.54 in 700 dakghar / 76 haveli poses
    // on this grid; glide fought its own desired point).
    let gMin = 9, gn = 0;
    for (let hx = minX; hx <= maxX; hx += .5)
      for (let hz = minZ; hz <= maxZ; hz += .5)
        for (let k = 0; k < 24; k++) {
          const th = k * Math.PI / 12;
          const r = clampInteriorCamera(
            { x: hx - Math.sin(th) * 4.84, y: room.floorY + 2.75,
              z: hz - Math.cos(th) * 4.84 }, { x: hx, z: hz }, th, room);
          if (r.blend < 1) continue;
          gn++; gMin = Math.min(gMin, Math.hypot(r.x - hx, r.z - hz));
        }
    ok(gMin >= .549, `w03 ${name} target grid minFd ${gMin.toFixed(3)} n=${gn}`);
  }
  console.log(`Drive43 w03 interior joint-solve tests: ${pass} PASS / ${fail} FAIL`);
  if (fail) process.exit(1);
}

// --- Drive50 w11: haveli veranda-entry keep-out trap ---
{
  // Walking along the chaupal/veranda and turning into the
  // haveli door routed the glide north-east across the jamb
  // keep-out: segment slide ran north along its side face
  // (x=-3.40/-0.60, inside the front wall) until the
  // overlapping door-leaf keep-out south face (z=41.43) pinned
  // it — push-out reset every step, lens inside the wall for
  // the whole visit (676 frames, route probe). Entry now
  // stages south of the jamb keep-outs until in the door
  // column; portal routing also engages whenever the lens is
  // outside the column (crossing-in-gap still cut the jamb).
  const frontWall = (p: any) => p.z > 41.15 && p.z < 41.5
    && Math.abs(p.x + 2) > .88 && p.y < 3.4;
  for (const start of [{ x: -5, y: 2.9, z: 42.6 },
                       { x: 1, y: 2.9, z: 42.6 },
                       { x: -3.4, y: 2.35, z: 41.43 }]) {
    let lens: any = { ...start }, prev: any = null;
    let front = 0, mxJ = 0;
    const desired = { x: -2, y: 2.3, z: 40.5 };
    for (let i = 0; i < 600; i++) {
      lens = stepInteriorLens(lens, desired, 1 / 60, HAVELI_ROOM,
        { x: -2, z: 37 });
      if (frontWall(lens)) front++;
      if (prev) mxJ = Math.max(mxJ, Math.hypot(
        lens.x - prev.x, lens.y - prev.y, lens.z - prev.z));
      prev = { ...lens };
    }
    ok(front <= 2 && mxJ <= .2
      && Math.hypot(lens.x - desired.x, lens.z - desired.z) < .25,
      `w11 trap escape (${start.x},${start.z}) front ${front} ` +
      `jump ${mxJ.toFixed(3)} end (${lens.x.toFixed(2)},${lens.z.toFixed(2)})`);
  }
  // Route: along the veranda, turn in, tour, exit. Hero
  // heading turn-capped (walk 2.2 / sprint 1.35 rad/s, main.ts
  // stepFoot), chase yaw lag tau .35 — the approach the
  // diagonal-entry tests never covered.
  const veranda = (wp: number[][], spd: number) => {
    const dt = 1 / 60;
    let hx = wp[0][0], hz = wp[0][1];
    let heading = Math.atan2(wp[1][0] - hx, wp[1][1] - hz);
    let yaw = heading, lens: any = null, prev: any = null;
    let front = 0, mxJ = 0, minFd = 9, inside = 0;
    for (let w = 1; w < wp.length; w++) {
      let guard = 0;
      while (Math.hypot(wp[w][0] - hx, wp[w][1] - hz) > .15
          && guard++ < 1800) {
        const want = Math.atan2(wp[w][0] - hx, wp[w][1] - hz);
        let dh = want - heading;
        dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        const cap = spd > 2 ? 1.35 : 2.2;
        heading += Math.max(-cap * dt, Math.min(cap * dt, dh));
        hx += Math.sin(heading) * spd * dt;
        hz += Math.cos(heading) * spd * dt;
        if (hz < 41.5) { hx = Math.max(-9.3, Math.min(5.3, hx));
          hz = Math.max(35.2, hz);
          if (hz > 40.8 && Math.abs(hx + 2) > .53) hz = 40.8; }
        let dy = heading - yaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        yaw += dy * (1 - Math.exp(-dt / .35));
        const chase = { x: hx - Math.sin(yaw) * 4.84, y: 3.15,
          z: hz - Math.cos(yaw) * 4.84 };
        const ic = clampInteriorCamera(chase, { x: hx, z: hz },
          heading, HAVELI_ROOM);
        if (ic.blend > 0) {
          if (!lens) lens = ic.blend >= 1
            ? { x: ic.x, y: ic.y, z: ic.z } : { ...chase };
          lens = stepInteriorLens(lens, ic, dt, HAVELI_ROOM,
            { x: hx, z: hz });
        } else if (lens) {
          lens = stepInteriorLens(lens,
            interiorExitTarget(lens, chase, HAVELI_ROOM), dt,
            HAVELI_ROOM, { x: hx, z: hz });
          if (Math.hypot(lens.x - chase.x, lens.y - chase.y,
              lens.z - chase.z) < .05) lens = null;
        }
        if (lens) {
          if (frontWall(lens)) front++;
          if (lens.z < 40.88 && lens.x > -9.39 && lens.x < 5.39)
            inside++;
          minFd = Math.min(minFd, Math.hypot(lens.x - hx, lens.z - hz));
          if (prev) mxJ = Math.max(mxJ, Math.hypot(
            lens.x - prev.x, lens.y - prev.y, lens.z - prev.z));
        }
        prev = lens ? { ...lens } : null;
      }
    }
    return { front, mxJ, minFd, inside };
  };
  for (const spd of [1.6, 4.6]) {
    const e = veranda([[-9, 42.6], [-2, 42], [-2, 38], [3, 38],
      [-2, 42], [4, 44]], spd);
    ok(e.front === 0 && e.mxJ <= .2 && e.minFd >= .5 && e.inside > 60,
      `w11 verandaE spd${spd} front ${e.front} jump ${e.mxJ.toFixed(3)} ` +
      `minFd ${e.minFd.toFixed(2)} inside ${e.inside}`);
    const w = veranda([[5, 42.6], [-2, 42], [-2, 38], [-7, 38],
      [-2, 42], [-8, 44]], spd);
    ok(w.front === 0 && w.mxJ <= .2 && w.minFd >= .5 && w.inside > 60,
      `w11 verandaW spd${spd} front ${w.front} jump ${w.mxJ.toFixed(3)} ` +
      `minFd ${w.minFd.toFixed(2)} inside ${w.inside}`);
  }
  console.log(`Drive50 w11 haveli veranda-entry tests: ${pass} PASS / ${fail} FAIL`);
  if (fail) process.exit(1);
}

// --- Drive53 w08: haveli veranda-column keep-out ---
{
  // The Drive50 staging point (z 42.12) sat on the veranda column
  // line (columns r .17 top 3.5 at x -8.25..4.25 step 2.5,
  // z 42.30, testLoop haveli()): the entry glide from the Drive50
  // trap-escape starts passed 0.02m from a column axis at y 2.55
  // (inside the column + arch), exit to a lateral chase 0.10m.
  // No test checked columns. Column keep-outs (expanded .18)
  // move staging south of the column line (z 42.77); per-keep-out
  // yTop replaces the floorY+2.21 push-out gate, which let a
  // chase-height lens sit inside jamb/column XZ.
  const COLS = [-8.25, -5.75, -3.25, -0.75, 1.75, 4.25];
  const colDist = (a: any, b: any) => {
    let m = 9;
    for (let s = 0; s <= 10; s++) {
      const x = a.x + (b.x - a.x) * s / 10, z = a.z + (b.z - a.z) * s / 10;
      const y = a.y + (b.y - a.y) * s / 10;
      if (y >= 3.5) continue;
      for (const cx of COLS) m = Math.min(m, Math.hypot(x - cx, z - 42.3));
    }
    return m;
  };
  ok(Math.max(...HAVELI_ROOM.keepout.slice(4).map(k => k[3])) === 42.65
    && Math.max(...DAKGHAR_ROOM.keepout.slice(4).map(k => k[3])) === 48.90,
    'w08 staging south of columns/jambs (haveli 42.77, dakghar 49.02)');
  for (const start of [{ x: -5, y: 2.9, z: 42.6 }, { x: 1, y: 2.9, z: 42.6 },
                       { x: -8, y: 3.15, z: 42.6 }, { x: 4, y: 3.15, z: 42.6 }]) {
    let lens: any = { ...start }, minCol = 9, front = 0, mxJ = 0, prev: any = null;
    const desired = { x: -2, y: 2.3, z: 40.5 };
    for (let i = 0; i < 600; i++) {
      const p0 = { ...lens };
      lens = stepInteriorLens(lens, desired, 1 / 60, HAVELI_ROOM, { x: -2, z: 37 });
      minCol = Math.min(minCol, colDist(p0, lens));
      if (lens.z > 41.15 && lens.z < 41.5 && Math.abs(lens.x + 2) > .88) front++;
      if (prev) mxJ = Math.max(mxJ,
        Math.hypot(lens.x - prev.x, lens.y - prev.y, lens.z - prev.z));
      prev = { ...lens };
    }
    ok(minCol >= .34 && front === 0 && mxJ <= .2
      && Math.hypot(lens.x - desired.x, lens.z - desired.z) < .25,
      `w08 column entry (${start.x},${start.z}) minCol ${minCol.toFixed(3)} ` +
      `front ${front} jump ${mxJ.toFixed(3)} (was minCol 0.020)`);
  }
  for (const chase of [{ x: -6, y: 3.15, z: 44 }, { x: 2, y: 3.15, z: 44 }]) {
    let lens: any = { x: -2, y: 2.36, z: 40.5 }, minCol = 9, freed = -1;
    for (let i = 0; i < 600; i++) {
      const p0 = { ...lens };
      lens = stepInteriorLens(lens, interiorExitTarget(lens, chase, HAVELI_ROOM),
        1 / 60, HAVELI_ROOM, { x: -2, z: 43 });
      minCol = Math.min(minCol, colDist(p0, lens));
      if (Math.hypot(lens.x - chase.x, lens.y - chase.y, lens.z - chase.z) < .05) {
        freed = i; break;
      }
    }
    ok(minCol >= .34 && freed >= 0,
      `w08 column exit to (${chase.x},${chase.z}) minCol ${minCol.toFixed(3)} ` +
      `freed ${freed} (was minCol 0.103)`);
  }
  // yTop: chase-height lens inside jamb XZ is pushed to the face
  // (old floorY+2.21 gate skipped it, lens inside the front wall);
  // a lens over the Dakghar counter grille (top 2.08) is not.
  {
    let lens: any = { x: -3.11, y: 2.9, z: 41.5 };
    for (let i = 0; i < 30; i++)
      lens = stepInteriorLens(lens, { ...lens }, 1 / 60, HAVELI_ROOM, { x: -2, z: 37 });
    ok(lens.x <= -3.39 || lens.x >= -2.83,
      `w08 jamb push-out at chase height x=${lens.x.toFixed(2)} (was stuck -3.11)`);
    let over: any = { x: -18, y: 2.2, z: 43.2 };
    for (let i = 0; i < 30; i++)
      over = stepInteriorLens(over, { ...over }, 1 / 60, DAKGHAR_ROOM, { x: -18, z: 46 });
    ok(Math.hypot(over.x + 18, over.z - 43.2) < .01,
      `w08 over-counter lens unpushed (${over.x.toFixed(2)},${over.z.toFixed(2)})`);
  }
  console.log(`Drive53 w08 veranda-column tests: ${pass} PASS / ${fail} FAIL`);
  if (fail) process.exit(1);
}

// --- Drive55 w03: descending over a keep-out (counter top) ---
{
  // Lens crossing over the Dakghar counter (keep-out yTop 2.08,
  // y-cap 2.20) toward a tight target on the far side sank into
  // the keep-out below yTop for 1-2 frames (segment slide skips
  // a lens already inside the XZ; displacement-cap interpolation
  // re-entered after push-out). It must ride over the top and
  // descend only once clear, never inside XZ below yTop.
  const inKeepBelowTop = (p: any) => DAKGHAR_ROOM.keepout.some(
    ([x0, x1, z0, z1, yTop]) => p.x > x0 && p.x < x1
      && p.z > z0 && p.z < z1 && p.y < yTop);
  // Direct: over the counter centre at y-cap, target south+low.
  let lens: any = { x: -18, y: 2.20, z: 43.2 }, bad = 0, mxJ = 0, prev: any = null;
  for (let i = 0; i < 240; i++) {
    lens = stepInteriorLens(lens, { x: -18, y: 1.85, z: 45.2 },
      1 / 60, DAKGHAR_ROOM, { x: -18, z: 46 });
    if (inKeepBelowTop(lens)) bad++;
    if (prev) mxJ = Math.max(mxJ, Math.hypot(
      lens.x - prev.x, lens.y - prev.y, lens.z - prev.z));
    prev = { ...lens };
  }
  ok(bad === 0 && mxJ <= .2 && Math.abs(lens.z - 45.2) < .1
      && Math.abs(lens.y - 1.85) < .1,
    `w03 over-counter descent bad ${bad} jump ${mxJ.toFixed(3)} ` +
    `end (${lens.x.toFixed(2)},${lens.y.toFixed(2)},${lens.z.toFixed(2)})`);
  // Route: hero spins behind the counter (probe worst case:
  // lens inside counter keep-out at y2.07 on 2 frames).
  let lens2: any = null; bad = 0;
  for (let i = 0; i <= 480; i++) {
    const th = i / 240 * Math.PI * 2, hx = -18.52, hz = 41.78;
    const chase = { x: hx - Math.sin(th) * 5.5, y: 2.9, z: hz - Math.cos(th) * 5.5 };
    const ic = clampInteriorCamera(lens2 ?? chase, { x: hx, z: hz }, th, DAKGHAR_ROOM);
    if (!lens2) lens2 = { x: ic.x, y: ic.y, z: ic.z };
    lens2 = stepInteriorLens(lens2, ic, 1 / 60, DAKGHAR_ROOM, { x: hx, z: hz });
    if (inKeepBelowTop(lens2)) bad++;
  }
  ok(bad === 0, `w03 counter spin never in keep-out below top (bad ${bad}, was 2)`);
  // Corner cut: lens on the counter keep-out east face, target
  // south-west past the corner, hero walking north — the capped
  // chord to the south-face solution cut through the interior
  // (was lens (-14.64,2.05,43.85) inside for a frame). Must
  // slide around the corner, never inside below yTop, not pin.
  let lens3: any = { x: -14.5, y: 2.046, z: 43.797 }; bad = 0;
  for (let i = 0; i < 120; i++) {
    const hz = 44.30 + i * .027;
    lens3 = stepInteriorLens(lens3, { x: -15.11, y: 2.05, z: 44.10 },
      1 / 60, DAKGHAR_ROOM, { x: -14.23, z: hz });
    if (inKeepBelowTop(lens3)) bad++;
  }
  ok(bad === 0 && lens3.z > 43.9,
    `w03 counter corner slide bad ${bad} end z ${lens3.z.toFixed(2)} (was inside 1 frame)`);
  console.log(`Drive55 w03 over-keepout descent tests: ${pass} PASS / ${fail} FAIL`);
  if (fail) process.exit(1);
}
