// Drive43 w06 curve-sign placement tests: boards must stand where
// the brake-for-curve lesson needs them — advance boards before
// the planning brake points, chevrons outside the bend facing
// traffic — and nowhere they block the road/canal or a building.
// Run: node --experimental-strip-types src/world/curveSigns.test.ts
const assert = {
  equal: (a: any, b: any) => { if (a !== b) throw new Error(`expected ${b}, got ${a}`); },
  ok: (a: any, m: string) => { if (!a) throw new Error(m); },
};
import { curveSigns, ADVANCE_ARCS_M, CHEVRON_ARCS_M } from './curveSigns.ts';
import { LOOP, roadDist, canalOff } from './height.ts';
import { BUILDING_REGISTRY, visualOBB } from './buildings.ts';
import { planBrakeM, VILLAGE_CURVE_LIMIT_KMH } from '../ui/brakeTeach.ts';

const signs = curveSigns();
console.log(`curve signs: ${signs.length} boards`
  + ` (${signs.filter(s => s.kind === 'advance').length} advance,`
  + ` ${signs.filter(s => s.kind === 'chevron').length} chevron)`);
assert.equal(signs.length, 4 * (ADVANCE_ARCS_M.length + CHEVRON_ARCS_M.length));

// Every board off the tar (roadHalf 4.0) but on the verge, clear
// of the canal/bridge band and of every building footprint.
for (const s of signs) {
  const rd = roadDist(s.x, s.z);
  assert.ok(rd > LOOP.roadHalf + 0.8 && rd < LOOP.roadHalf + 2.2,
    `${s.id} roadDist ${rd.toFixed(2)} on verge`);
  assert.ok(Math.abs(canalOff(s.x, s.z)) > 8,
    `${s.id} clear of canal (off ${canalOff(s.x, s.z).toFixed(1)})`);
  for (const b of BUILDING_REGISTRY) {
    const o = visualOBB(b);
    const c = Math.cos(b.rotY), sn = Math.sin(b.rotY);
    const dx = s.x - (b.x + o.cx * c + o.cz * sn);
    const dz = s.z - (b.z - o.cx * sn + o.cz * c);
    const lx = Math.abs(dx * c - dz * sn), lz = Math.abs(dx * sn + dz * c);
    assert.ok(lx > o.hw + 0.6 || lz > o.hd + 0.6,
      `${s.id} clear of building ${b.id}`);
  }
}

// Advance boards bracket the honest brake points: first board
// before the 120 km/h planning brake point (plan + 0.8 s reaction
// + 17.8 m tight-region offset to the apex), second at/inside
// the 90 km/h point as a repeat. No board promises 90-120 through.
{
  const brakeApexM = (kmh: number) =>
    planBrakeM(kmh, VILLAGE_CURVE_LIMIT_KMH) + kmh / 3.6 * 0.8 + 17.8;
  for (const kmh of [90, 100, 120])
    console.log(`brake point ${kmh}->66: ${brakeApexM(kmh).toFixed(0)}m before apex`);
  assert.ok(-ADVANCE_ARCS_M[0] > brakeApexM(120),
    'first advance board before 120 brake point');
  assert.ok(-ADVANCE_ARCS_M[1] > brakeApexM(90)
    && -ADVANCE_ARCS_M[1] < brakeApexM(100),
    'second advance board repeats lesson near 90 brake point');
}

// Facing + bend direction: board normal opposes the travel
// direction of its approach; +t (cw) bends right, -t left, and
// chevrons sit outside the ellipse (further from centre than
// the centreline point they mark).
for (const s of signs) {
  const cw = s.id.includes('-cw-');
  assert.equal(s.turn, cw ? 'right' : 'left');
  if (s.kind === 'chevron')
    assert.ok(Math.hypot(s.x / LOOP.a, s.z / LOOP.b) > 1,
      `${s.id} outside the bend`);
}
// Chevron posts are shared back-to-back: 8 unique chevron spots,
// each with one board per travel direction.
{
  const spots = new Map<string, number>();
  for (const s of signs.filter(s => s.kind === 'chevron')) {
    const k = `${s.x.toFixed(1)},${s.z.toFixed(1)}`;
    spots.set(k, (spots.get(k) ?? 0) + 1);
  }
  assert.equal(spots.size, 8);
  for (const [k, n] of spots) assert.equal(n, 2);
  console.log(`chevron posts: ${spots.size} shared spots x2 boards`);
}
// Drive44 w16: back-to-back chevron pairs are ONE physical board
// (identical x/z/W/H/Y, yaw + pi = identical OBB volume), so
// testLoop registers one post+board collider per unique spot.
// Pin the identity the dedupe relies on: 24 boards, 16 spots
// (8 advance + 8 chevron), every chevron pair geometrically equal.
{
  const bySpot = new Map<string, typeof signs>();
  for (const s of signs) {
    const k = `${s.x.toFixed(2)},${s.z.toFixed(2)}`;
    bySpot.set(k, [...(bySpot.get(k) ?? []), s]);
  }
  assert.equal(bySpot.size, 16);
  for (const [k, pair] of bySpot) {
    if (pair.length === 1) {
      assert.equal(pair[0].kind, 'advance');
      continue;
    }
    assert.equal(pair.length, 2);
    const [a, b] = pair;
    assert.equal(a.kind, 'chevron'); assert.equal(b.kind, 'chevron');
    assert.ok(a.x === b.x && a.z === b.z && a.boardW === b.boardW
      && a.boardH === b.boardH && a.boardY === b.boardY,
      `${k} chevron pair shares one board volume`);
    const dyaw = Math.abs(Math.atan2(Math.sin(a.yaw - b.yaw),
      Math.cos(a.yaw - b.yaw)));
    assert.ok(Math.abs(dyaw - Math.PI) < 1e-9,
      `${k} chevron pair yaw differs by pi (same OBB)`);
  }
  console.log(`sign colliders: ${signs.length} boards -> ${bySpot.size} spots`);
}
console.log('curveSigns: all checks passed');
