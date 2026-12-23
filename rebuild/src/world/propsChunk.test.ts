// Drive44 w15 props core+outer chunk tests: the partition must be
// total and unambiguous (every triangle centroid lands in exactly one
// of the 9 chunks), boundaries must stay where the census measured
// them, and the MEASURED spawn-south frame (Drive45 w02: 297,573
// tris / 128 draws) must stay under the 300k/130 cap minus a small
// reserve — a boundary tweak that rebases the saving away fails,
// and so does a re-measured frame creeping toward the cap.
// Census proof (real buildWorld meshes, main+shadow submission) is in
// the w15 census logs: props 87,072 tris/2 draws -> 72,310/9 at
// spawn-south, total tris preserved at 43,536.
// Run: node --experimental-strip-types src/world/propsChunk.test.ts
const assert = {
  equal: (a: any, b: any) => { if (a !== b) throw new Error(`expected ${b}, got ${a}`); },
  ok: (a: any, m: string) => { if (!a) throw new Error(m); },
};
import { propsChunkKey, PROPS_CHUNKS, PROPS_CORE_HALF_X,
  PROPS_CORE_MID_Z, PROPS_OUTER_MID_Z, PROPS_BUDGET } from './propsChunk.ts';

let pass = 0;
const check = (cond: boolean, m: string) => { assert.ok(cond, m); pass++; };

// Boundaries are the census-measured ones.
assert.equal(PROPS_CORE_HALF_X, 42);
assert.equal(PROPS_CORE_MID_Z, 45);
assert.equal(PROPS_OUTER_MID_Z, 30);
assert.equal(PROPS_CHUNKS.length, 9);
assert.equal(new Set(PROPS_CHUNKS).size, 9);

// Representative centroids land in the intended chunk (spawn/dakghar
// south core, chaupal mid core, canal-north core, far fields outer).
assert.equal(propsChunkKey(-16, 54), 'props-core-s');
assert.equal(propsChunkKey(15, 50), 'props-core-s');
assert.equal(propsChunkKey(-2, 42), 'props-core-mid');
assert.equal(propsChunkKey(0, -20), 'props-core-n');
assert.equal(propsChunkKey(-90, 60), 'props-outer-ws');
assert.equal(propsChunkKey(-90, 10), 'props-outer-wm');
assert.equal(propsChunkKey(-90, -60), 'props-outer-wn');
assert.equal(propsChunkKey(90, 60), 'props-outer-es');
assert.equal(propsChunkKey(90, 10), 'props-outer-em');
assert.equal(propsChunkKey(90, -60), 'props-outer-en');
pass += 10;

// Boundary ownership: core column inclusive, canal line z=0 is mid,
// mid/south seams belong to south. No gaps, no double-ownership —
// the key function is total over the whole map extent and beyond.
assert.equal(propsChunkKey(-42, 50), 'props-core-s');
assert.equal(propsChunkKey(42, 50), 'props-core-s');
assert.equal(propsChunkKey(-42.001, 50), 'props-outer-ws');
assert.equal(propsChunkKey(42.001, 50), 'props-outer-es');
assert.equal(propsChunkKey(0, 0), 'props-core-mid');
assert.equal(propsChunkKey(0, 45), 'props-core-s');
assert.equal(propsChunkKey(-90, 30), 'props-outer-ws');
assert.equal(propsChunkKey(-1, -0.001), 'props-core-n');
pass += 8;
const seen = new Set<string>();
for (let x = -260; x <= 260; x += 3.7)
  for (let z = -260; z <= 260; z += 3.7) {
    const k = propsChunkKey(x, z);
    check(PROPS_CHUNKS.includes(k), `key ${k} at (${x},${z}) not a chunk`);
    seen.add(k);
  }
check(seen.size === 9, `all 9 chunks reachable, got ${seen.size}`);

// Budget: saving is real and the baseline is not rebased
// (45,432 tris x 2 passes before the split; Drive51 w09 added
// the 1,896-tri static dressing to the soup) — cull-delivery
// evidence from the w09 census (74,002 tris / 9 draws props
// submitted at spawn-looking-north, dressing included).
const B = PROPS_BUDGET;
check(B.baselineTris === B.totalTris * 2, 'baseline = total x 2 passes');
check(B.spawnSouthTris < B.baselineTris - 14000,
  `spawn-south saving ${B.baselineTris - B.spawnSouthTris} >= 14k`);
check(B.spawnSouthDraws - 2 <= 7, 'spawn-south adds at most 7 draws');
// Stale projection arithmetic still ties out (292,857 tris / 112
// draws with crop/canopy culls, adjusted by this split's delta) —
// kept only to pin the drift below; it is NOT the budget. These
// tests previously asserted >=20k tris / >=10 draws under cap on
// that projection and stayed green while the real margin fell to
// 2,427 / 2 (Drive45 w02). Do not restore projection assertions.
check(B.staleProjectedTris === 292857 - (B.baselineTris - B.spawnSouthTris),
  'stale projected tris = crop/canopy projection - props saving');
check(B.staleProjectedDraws === 112 + (B.spawnSouthDraws - 2),
  'stale projected draws = crop/canopy projection + added props draws');
// Budget: full frame estimate (Drive45 w02 measured 297,573/128
// on the Drive44 bundle; Drive46+Drive51 w09 trims cut the
// buildWorld census to the 276,051/115 estimate; Drive52 w07
// unchunking -8 draws -> 276,051/107; Drive53 w06 trim
// -15,632 tris / +5 draws -> 260,419/112, margin 39,581/18)
// against cap minus the 15k/8 target-margin reserve. Census-
// delta estimate, not a bundle re-measure. A re-measure beyond
// the reserve FAILS; fix is a trim, never lowering the reserve.
check(B.measuredTris === 259887 && B.measuredDraws === 111,
  `measured spawn-south ${B.measuredTris} tris / ${B.measuredDraws} draws`);
check(B.triCap - B.measuredTris === 40113
  && B.drawCap - B.measuredDraws === 19,
  `margin ${B.triCap - B.measuredTris} tris / ${B.drawCap - B.measuredDraws} draws`);
check(B.measuredTris <= B.triCap - B.triReserve,
  `measured ${B.measuredTris} tris <= cap - ${B.triReserve} reserve`);
check(B.measuredDraws <= B.drawCap - B.drawReserve,
  `measured ${B.measuredDraws} draws <= cap - ${B.drawReserve} reserve`);
// Drift guard: reality vs the stale projection this file used to
// assert. If a trim shrinks this, update the measurement — the
// guard shrinking is the good outcome, deleting it is not.
check(B.measuredTris - B.staleProjectedTris === -16108,
  `drift vs stale projection ${B.measuredTris - B.staleProjectedTris} tris`);
check(B.measuredDraws - B.staleProjectedDraws === -8,
  `drift vs stale projection +${B.measuredDraws - B.staleProjectedDraws} draws`);

console.log(`propsChunk.test: ${pass} PASS`);
