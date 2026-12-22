// B19/60 planted-faults test (L3 §4 B5 acceptance): the probe must catch
// a deleted collider, a shrunk box and an r=0 prop before it is trusted
// to say zero. Plus the other L3 §1 failure classes.
// Run: node --test tools/penetration-probe.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runProbe, defaultManifest } from './penetration-probe.mjs';

const clone = () => structuredClone(defaultManifest());
const entry = (m, id) => m.entries.find(e => e.id === id);
// L1 faults don't need the full fuzz; keep the suite fast
const FAST = { quick: true, substeps: 3000, aimedBudget: 0, seed: 28 };
const caught = (report, layer, idPart) =>
  report.failures.some(f => f.layer === layer && f.id.includes(idPart));

test('clean fixture: ZERO across all four layers', () => {
  const r = runProbe(clone(), { seed: 28, substeps: 60000 });
  assert.equal(r.failures.length, 0, JSON.stringify(r.worst20, null, 2));
  assert.equal(r.layers.L1.coveragePct, 100);
  assert.equal(r.layers.L2.maxResidual, 0);
  assert.ok(r.layers.L3.aimedRuns > 1000, 'aimed fuzz actually ran');
  assert.ok(r.layers.L3.substeps >= 60000);
  assert.equal(r.layers.L4.screenshotMatrix.length, 32); // 8 angles x 4 districts
});

test('planted fault 1: deleted collider is caught (L1)', () => {
  const m = clone();
  entry(m, 'house-a@15,50').collider = null; // no nonSolidReason
  const r = runProbe(m, FAST);
  assert.ok(caught(r, 'L1', 'house-a'), JSON.stringify(r.worst20));
  assert.ok(r.layers.L1.coveragePct < 100);
});

test('planted fault 2: shrunk box is caught (L1 mismatch)', () => {
  const m = clone();
  const c = entry(m, 'house-a@15,50').collider;
  c.hw *= 0.7; c.hd *= 0.7; // visual now extends metres beyond collider
  const r = runProbe(m, FAST);
  assert.ok(caught(r, 'L1', 'house-a'), JSON.stringify(r.worst20));
});

test('planted fault 3: r=0 prop is caught (L1 degenerate)', () => {
  const m = clone();
  entry(m, 'charpai-dadi@-11,54').collider = { kind: 'circle', x: -11, z: 54, r: 0 };
  const r = runProbe(m, FAST);
  assert.ok(caught(r, 'L1', 'charpai-dadi'), JSON.stringify(r.worst20));
});

test('planted fault 4: GLB load-fail invisible wall is caught (L1)', () => {
  const m = clone();
  entry(m, 'haveli@-2,38').visual = null; // collider stays, visual never arrives
  const r = runProbe(m, FAST);
  assert.ok(caught(r, 'L1', 'haveli'), JSON.stringify(r.worst20));
});

test('planted fault 5: enlarged collider invisible wall is caught (L1)', () => {
  const m = clone();
  entry(m, 'cone@5,55').collider.r = 0.6; // visual base r=0.32
  const r = runProbe(m, FAST);
  assert.ok(caught(r, 'L1', 'cone'), JSON.stringify(r.worst20));
});

test('planted fault 6: narrowed door gap is caught (L3)', () => {
  const m = clone();
  entry(m, 'dakghar-wall-l').collider.x = -20.25;
  entry(m, 'dakghar-wall-l').visual.x = -20.25;
  entry(m, 'dakghar-wall-r').collider.x = -15.75;
  entry(m, 'dakghar-wall-r').visual.x = -15.75;
  m.doors[0].width = 0.5;
  const r = runProbe(m, FAST);
  assert.ok(caught(r, 'L3', 'dakghar-door'), JSON.stringify(r.worst20));
});

test('planted fault 7: steppable without stepUp is caught (L1)', () => {
  const m = clone();
  entry(m, 'chabutra@-2,44.7').stepUp = 0; // chaupal becomes unclimbable wall
  const r = runProbe(m, FAST);
  assert.ok(caught(r, 'L1', 'chabutra'), JSON.stringify(r.worst20));
});

test('planted fault 8: parapet circle-chain gap is caught (L3 squeeze)', () => {
  const m = clone();
  const i = m.entries.findIndex(e => e.id === 'parapet-bridge-s');
  m.entries.splice(i, 1,
    ...[-13, -11.2, -9.4, -7.6, -5.8].map((x, k) => ({
      id: `parapet-chain#${k}`, cls: 'hard', role: 'parapet', chain: 'parapet-chain',
      visual: { kind: 'circle', x, z: 3.6, r: 0.4 },
      collider: { kind: 'circle', x, z: 3.6, r: 0.4 },
      y0: 0, y1: 1, material: 'concrete', stepUp: 0,
    }))); // 1.8m spacing, r=0.4 -> 1.0m surface gap >= hero diameter
  const r = runProbe(m, FAST);
  assert.ok(caught(r, 'L3', 'parapet-chain'), JSON.stringify(r.worst20));
});

test('planted fault 9: soft solid (dung/sacks class) is caught (L1)', () => {
  const m = clone();
  const e = entry(m, 'dung-stack@-26,50');
  e.cls = 'soft'; e.material = 'dung'; // shipped Drive31: hero walked through 1.2m stack
  const r = runProbe(m, FAST);
  assert.ok(caught(r, 'L1', 'dung-stack'), JSON.stringify(r.worst20));
});

test('planted fault 10: human-scale nonSolid portal is caught (L1)', () => {
  const m = clone();
  m.entries.push({ id: 'dakghar-portal', cls: 'nonSolid', material: 'wood',
    y0: 0, y1: 2.78, stepUp: 0,
    nonSolidReason: 'portal jambs/lintel flank the door opening',
    visual: { kind: 'obb', x: -30, z: 50, hw: 1.31, hd: 0.41, rot: 0 },
    collider: { kind: 'obb', x: -30, z: 50, hw: 1.31, hd: 0.41, rot: 0 } });
  const r = runProbe(m, FAST);
  assert.ok(caught(r, 'L1', 'dakghar-portal'), JSON.stringify(r.worst20));
});

test("today's discrete 60Hz push-out (no substep cap) is measurably worse", () => {
  // Drive29 w06: tunnel detection is now target-specific (centre
  // crosses the TARGET interior). The old any-shape detection
  // false-flagged dense clusters and was the only reason discrete
  // "failed" this sparse fixture: at 60Hz every agent step
  // (<=0.55m) is smaller than its radius, so push-out genuinely
  // does not tunnel here. What discrete DOES do is squeeze/residual
  // worse in pockets — assert that ordering, never bless it as equal.
  const capped = runProbe(clone(), { ...FAST, aimedBudget: 60000 });
  const discrete = runProbe(clone(), { ...FAST, aimedBudget: 60000, substepTravel: 999 });
  // Drive32 w09: maxResidual saturates at a 0.7m squeeze pocket in
  // both models and non-squeeze residual is 0 in both (vehiclePushable
  // props no longer exempt: vehicles aim at charpai/crate pockets).
  // The ordering that survives is squeeze count (82 vs 68 measured).
  assert.ok(discrete.layers.L3.maxResidual >= capped.layers.L3.maxResidual);
  assert.ok(discrete.layers.L3.squeezes > capped.layers.L3.squeezes,
    'discrete must squeeze more in corner pockets');
});

test('Drive44 w16: dakghar slab cluster does not tunnel truck through postbox', () => {
  // Shipped seed-29 failure, translated +78,-94 into the fixture:
  // floor (.14) + apron (.12) + track (.06) steppable slabs around
  // a hard postbox, wall and mail-bags. Modelling ground slabs as
  // vehicle walls oscillated the truck centre (r1.1, 17.3m/s,
  // dir 9/16) through the postbox; substep travel .10 tunnelled
  // too, so the fix is the vehicle step-over law (slabs <=0.20m),
  // mirrored from runtime VEHICLE_STEP_OVER_M — not smaller steps.
  const m = clone();
  const E = (id, cls, shape, y1) => ({ id, cls, visual: structuredClone(shape),
    collider: shape, y0: 0, y1, material: 'concrete',
    stepUp: cls === 'steppable' ? 0.35 : 0 });
  m.entries.push(
    E('test:floor', 'steppable', { kind: 'obb', x: 60, z: -50, hw: 4.65, hd: 4.13, rot: 0 }, 0.14),
    E('test:apron', 'steppable', { kind: 'obb', x: 60, z: -44.1, hw: 5, hd: 1.3, rot: 0 }, 0.12),
    E('test:track', 'steppable', { kind: 'capsule', ax: 60, az: -29.5, bx: 60, bz: -44.5, r: 2 }, 0.06),
    E('test:wall', 'hard', { kind: 'obb', x: 62.95, z: -45.695, hw: 2.05, hd: 0.175, rot: 0 }, 4.09),
    E('test:mailbags', 'hard', { kind: 'obb', x: 62.55, z: -44.05, hw: 0.85, hd: 0.55, rot: 0 }, 0.85),
    E('test:postbox', 'hard', { kind: 'obb', x: 63.9, z: -44.57, hw: 0.32, hd: 0.32, rot: 0 }, 1.15));
  for (const a of m.entries.slice(-6)) for (const b of m.entries.slice(-6))
    if (a.id < b.id) m.overlapWhitelist.push([a.id, b.id, 'dakghar cluster fixture']);
  const r = runProbe(m, { seed: 29, quick: true, substeps: 3000, aimedBudget: 60000 });
  assert.equal(r.failures.length, 0, JSON.stringify(r.worst20, null, 2));
});
