// Drive32 v06: passenger registry audit (seated.ts PASSENGER_SEATS is
// the one geometry truth; seats.ts stub deleted). Reach law mirrors
// playerSitPose: leg <=.776, arm <=.544. Surface existence on the GLBs
// is NOT proven here — ?passenger=1 staging + screenshot gate owed.
// Run: node --experimental-strip-types src/world/seated.test.ts
declare const process: any;
import * as THREE from 'three';
import { PASSENGER_SEATS, PASSENGER_SURFACES, passengerReachErrors,
  passengerSurfaceErrors, SEAT, SEATED_MATRIX, seatedPose, passengerPose,
  seatLocalPos, PALM, palmWristOffset, KNOB_PALM_OFF,
  updateSteerVisual, resolvePassengerStaging } from './seated.ts';
import { handFrameQuat, palmAngleDeg } from './palmFrame.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const all = Object.entries(PASSENGER_SEATS)
  .flatMap(([v, seats]) => seats.map(s => ({ v, s })));
chk('9 passenger seats, every vehicle covered',
  all.length === 9 && Object.keys(PASSENGER_SEATS).length === 6 &&
  Object.values(PASSENGER_SEATS).every(s => s.length >= 1),
  all.map(({ s }) => s.id).join(','));
chk('seat ids unique',
  new Set(all.map(({ s }) => s.id)).size === all.length);
const errs = passengerReachErrors();
chk('reach: leg<=.776 arm<=.544 all seats', errs.length === 0, errs.join('; '));
// No passenger pelvis inside the driver pelvis (same-vehicle overlap).
for (const { v, s } of all) {
  const d = SEAT[v as keyof typeof SEAT].seat;
  const dist = Math.hypot(s.pos[0] - d[0], s.pos[1] - d[1], s.pos[2] - d[2]);
  // Tandem seats (cycle carrier/scooter pillion) sit chest-to-back:
  // pelvis gap .39/.50 with driver leaned fwd is the real geometry;
  // bench/cab/bed passengers must clear the driver by >=.45.
  const min = v === 'cycle' || v === 'scooter' ? .35 : .45;
  chk(`clear of driver ${s.id}`, dist >= min, dist.toFixed(2));
}
// Grounded contact fixes (driver SEAT comments are the source):
const byId = (id: string) => all.find(({ s }) => s.id === id)!.s;
chk('pickup cab passenger on cushion .64 / floor pan .46',
  byId('pickup-cab').pos[1] === .64 &&
  byId('pickup-cab').footL[1] === .46 && byId('pickup-cab').footR[1] === .46);
chk('scooter pillion on saddle ray top .889 (seat .89)',
  byId('scooter-pillion').pos[1] === .89);
// Drive32 w87 surface gate (per w42 audit, triangle-raycast
// re-measure): every butt/foot socket within 2cm of its measured
// surface (GLB ray top / code prop / tub), cab cushion+pan cover
// driver+passenger. Print the measured cm table, worst first.
const surfErrs = passengerSurfaceErrors();
chk('surface: butt/feet <=2cm all 9 seats + cab coverage',
  surfErrs.length === 0, surfErrs.join('; '));
for (const { s } of all) {
  const m = PASSENGER_SURFACES[s.id];
  const cm = (a: number, b: number) => ((a - b) * 100).toFixed(1);
  console.log(`  ${s.id} butt ${cm(s.pos[1], m.butt)}cm ` +
    `footL ${cm(s.footL[1], m.footL)}cm footR ${cm(s.footR[1], m.footR)}cm (${m.src})`);
}
chk('tractor passenger left mudguard (+x = left, not driver side)',
  byId('tractor-mudguard-l').pos[0] > 0);
// Drive32 w33 ?passenger=<vehicleId|seatId> staging resolver (w32
// defects 1-2): every seat reachable by id, every vehicle by id,
// legacy 1 = current vehicle's first seat, unknown = stage nothing.
for (const { v, s } of all) {
  const r = resolvePassengerStaging(s.id, 'pickup');
  chk(`stage by seatId ${s.id}`, r?.vehicle === v && r?.seatId === s.id);
}
for (const [v, seats] of Object.entries(PASSENGER_SEATS)) {
  const r = resolvePassengerStaging(v, 'pickup');
  chk(`stage by vehicleId ${v} = first seat`,
    r?.vehicle === v && r?.seatId === seats[0].id);
}
chk('legacy ?passenger=1 = current first seat',
  resolvePassengerStaging('1', 'auto')?.seatId === 'auto-bench-l' &&
  resolvePassengerStaging('', 'truck')?.seatId === 'truck-cab' &&
  resolvePassengerStaging(null, 'cycle')?.seatId === 'cycle-carrier');
chk('second seats reachable (w32 unreachable 3)',
  resolvePassengerStaging('auto-bench-r', 'pickup')?.vehicle === 'auto' &&
  resolvePassengerStaging('pickup-bed-l', 'cycle')?.seatId === 'pickup-bed-l' &&
  resolvePassengerStaging('pickup-bed-r', 'cycle')?.seatId === 'pickup-bed-r');
chk('case/space tolerant, unknown stages nothing',
  resolvePassengerStaging(' Tractor-Mudguard-L ', 'pickup')?.vehicle === 'tractor' &&
  resolvePassengerStaging('nope', 'pickup') === null &&
  resolvePassengerStaging('pickup-bed', 'pickup') === null &&
  resolvePassengerStaging('0', 'pickup') === null);
console.log(fail ? `${fail} FAIL` : 'v06 ALL PASS');
if (fail) process.exit(1);
// Drive32 w08 seated IK contact invariants (measured cm in
// hidden_files/drive32/w08/REPORT.md). Run:
// node --experimental-strip-types src/world/seated.test.ts
let pass = 0, fail2 = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail2++; if (!c) console.log('FAIL', m); };
const v = () => new THREE.Vector3();
const emptyPose = (): any => ({ weight: 0, lean: 0, torsoYaw: 0, headYaw: 0,
  headRoll: 0, handL: v(), handR: v(), footL: v(), footR: v(), gripL: v(),
  gripR: v(), soleL: v(), soleR: v(), fingerL: v(), fingerR: v(),
  palmL: v(), palmR: v(),
  gripKind: 'bar', steerRad: 0,
  footTiltL: 0, footTiltR: 0, left: v(), up: v(), fwd: v() });
// Full-lock road-wheel angles (sim/vehicles.ts SPECS steerDeg).
// Drive36 w06: scooter/auto were 36/34 — true lock 41/42 was never
// asserted. Keep in sync with vehicles.ts steerDeg.
const LOCK: Record<string, number> = { pickup: 42, cycle: 38, tractor: 36,
  scooter: 41, auto: 42, truck: 32 };
for (const [id, s] of Object.entries(SEAT)) {
  ok(s.entryDur >= .85 && s.entryDur <= 1.35, `${id} entryDur in master-plan band`);
  // Palm law (Drive51 w11): wrist target is exactly the per-grip
  // palmWristOffset from the grip point, straight and both locks
  // (contactErr measures palm vs grip via pose.palmOffL/R).
  for (const wd of [0, LOCK[id], -LOCK[id]]) {
    const mesh = new THREE.Group();
    const pose = seatedPose(mesh, id as any, wd, 1, 0, 0, 0, 0, emptyPose());
    ok(Math.abs(pose.handL.distanceTo(pose.gripL) -
        palmWristOffset(id as any)) < 1e-9 &&
       pose.palmOffL === palmWristOffset(id as any),
      `${id} wd${wd} wristL palmOff from grip (w11)`);
    ok(Math.abs(pose.handR.distanceTo(pose.gripR) -
        palmWristOffset(id as any)) < 1e-9 &&
       pose.palmOffR === palmWristOffset(id as any),
      `${id} wd${wd} wristR palmOff from grip (w11)`);
    // Ankle target is ANKLE_H (.145) from the sole contact point.
    ok(Math.abs(pose.footL.distanceTo(pose.soleL) - .145) < 1e-9,
      `${id} wd${wd} ankleL ANKLE_H from sole`);
    ok(Math.abs(pose.footR.distanceTo(pose.soleR) - .145) < 1e-9,
      `${id} wd${wd} ankleR ANKLE_H from sole`);
    // Grips stay on their steering circle (radius about pivot kept).
    const piv = new THREE.Vector3(...s.pivot);
    const r0 = new THREE.Vector3(...s.gripL).distanceTo(piv);
    ok(Math.abs(pose.gripL.distanceTo(piv) - r0) < 1e-9,
      `${id} wd${wd} gripL on steer circle`);
  }
  // Pelvis law: group origin seat+.09-.886 (butt on seat surface).
  const lp = seatLocalPos(id as any, v());
  ok(Math.abs(lp.y - (s.seat[1] + .09 - .886)) < 1e-12, `${id} seatLocalPos law`);
}
// Drive32 w08 regressions: tractor ratio 2.2 put the far palm
// 13.06cm off the rim at lock (arm demand 122%); cycle grips
// +-.23/lean .90 put it 2.07cm off (102%). Measured fixes:
ok(SEAT.tractor.steerRatio === 2.2, 'tractor steerRatio 2.2 (w44 kept, w66b PASS)');
ok(SEAT.tractor.lean >= .54, 'tractor lean >= .54 (w44)');
ok(Math.abs(SEAT.cycle.gripL[0]) <= .19 && SEAT.cycle.lean <= .60 &&
  SEAT.cycle.gripL[2] <= .20 && SEAT.cycle.gripL[1] >= 1.05,
  'cycle upright swept grips + lean (Drive34, was w08 tuck)');
// w85 saddle prop
{
  const mesh = new THREE.Group();
  updateSteerVisual(mesh, 'cycle', 0);
  const props = mesh.userData.contactProps as THREE.Mesh[];
  ok(Array.isArray(props) && props.length === 3, 'cycle contactProps pads+saddle (w85)');
  const bb = new THREE.Box3().setFromBufferAttribute(props[2].geometry.attributes.position as any);
  ok(bb.max.y >= SEAT.cycle.seat[1] && bb.max.y <= SEAT.cycle.seat[1] + .01, `saddle top ${bb.max.y.toFixed(3)} ~= seat.y (w85)`);
  ok(bb.min.z <= -.42 && bb.max.z >= -.02 && bb.max.x >= .08, `saddle span z[${bb.min.z.toFixed(2)},${bb.max.z.toFixed(2)}] (w85)`);
}
// Tractor lock gains are bar-size, not wheel-size.
{
  const pose = seatedPose(new THREE.Group(), 'tractor', 36, 1, 0, 0, 0, 0, emptyPose());
  ok(pose.lean >= .85, `tractor lock lean ${pose.lean.toFixed(2)} >= .85`);
  ok(Math.abs(pose.torsoYaw) >= .35, `tractor lock torsoYaw ${pose.torsoYaw.toFixed(2)}`);
}
// Drive33 cycle-pose: lock lean is not a tuck (was 1.46rad with
// w44 gain stacked on w08/w85 base lean); hip slide + head
// counter-pitch carry the reach instead. Straight pose unchanged.
{
  const lock = seatedPose(new THREE.Group(), 'cycle', 38, 1, 0, 0, 0, 0, emptyPose());
  ok(lock.lean <= .62, `cycle lock lean ${lock.lean.toFixed(2)} <= .62/35.5deg (Drive34)`);
  ok(Math.abs((lock.hipsFwd ?? 0) - .03) < 1e-9, 'cycle lock hipsFwd .03 (Drive34)');
  ok((lock.headPitch ?? 0) < -.2, `cycle headPitch ${lock.headPitch?.toFixed(2)} counter-pitch (Drive33/34)`);
  const straight = seatedPose(new THREE.Group(), 'cycle', 0, 1, 0, 0, 0, 0, emptyPose());
  ok(straight.lean === SEAT.cycle.lean && straight.lean <= .60 &&
    straight.hipsFwd === 0,
    'cycle straight lean upright, hips centred (Drive34)');
  const part = seatedPose(new THREE.Group(), 'cycle', 19, 1, 0, 0, 0, 0, emptyPose());
  ok(part.lean > straight.lean && part.lean < lock.lean,
    `cycle partial-lock lean ${part.lean.toFixed(2)} between straight/lock (Drive34)`);
  // Swept-bar companion: group at steer pivot, rotates with steer,
  // grip socket rides the same circle the palms follow.
  const mesh = new THREE.Group();
  updateSteerVisual(mesh, 'cycle', 38);
  const bar = mesh.userData.cycleBar as THREE.Group;
  ok(!!bar && Math.abs(bar.rotation.y - 38 * Math.PI / 180) < 1e-9,
    'cycle swept bar rotates with steer (Drive34)');
  const gripAtLock = new THREE.Vector3(
    SEAT.cycle.gripL[0] - SEAT.cycle.pivot[0],
    SEAT.cycle.gripL[1] - SEAT.cycle.pivot[1],
    SEAT.cycle.gripL[2] - SEAT.cycle.pivot[2])
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), bar.rotation.y)
    .add(new THREE.Vector3(...SEAT.cycle.pivot));
  ok(gripAtLock.distanceTo(lock.gripL) < 1e-9,
    'cycle swept grip == palm socket at lock (Drive34)');
  const other = seatedPose(new THREE.Group(), 'scooter', 36, 1, 0, 0, 0, 0, emptyPose());
  ok(other.hipsFwd === 0 && other.headPitch === 0,
    'non-cycle hipsFwd/headPitch zero (Drive33)');
}
// Passenger pose fills contact-truth fields (was stale driver data).
for (const [id, seats] of Object.entries(PASSENGER_SEATS))
  for (const seat of seats) {
    const pose = emptyPose();
    pose.gripL.set(99, 99, 99); pose.soleL.set(99, 99, 99);
    passengerPose(new THREE.Group(), seat, 1, pose);
    ok(pose.gripL.x !== 99 && pose.soleL.x !== 99,
      `${id}/${seat.id} passenger grip/sole set`);
    ok(Math.abs(pose.gripL.distanceTo(pose.handL) - PALM) < 1e-9 &&
       pose.palmOffL === PALM && pose.palmOffR === PALM,
      `${id}/${seat.id} passenger palm law, no stale driver offset (w11)`);
    ok(Math.abs(pose.footL.distanceTo(pose.soleL) - .145) < 1e-9,
      `${id}/${seat.id} passenger ankle law`);
  }
ok(SEATED_MATRIX.length === 24, 'seated matrix 6 veh x side/rear x straight/lock');
// Drive36 w06: finger-dir rotation + crank/shift sweeps. The headline
// defect was wheel-vehicle fingers fixed while grips rotated steerRad
// about the column; palm/ankle laws alone cannot see it (tautology),
// so assert the direction itself.
for (const [id, s] of Object.entries(SEAT)) {
  const axis = new THREE.Vector3(...s.pivotAxis).normalize();
  const straight = seatedPose(new THREE.Group(), id as any, 0, 1, 0, 0, 0, 0, emptyPose());
  for (const wd of [-LOCK[id], -LOCK[id] / 2, LOCK[id] / 2, LOCK[id]]) {
    const pose = seatedPose(new THREE.Group(), id as any, wd, 1, 0, 0, 0, 0, emptyPose());
    ok(Math.abs(pose.fingerL.length() - 1) < 1e-9 &&
       Math.abs(pose.fingerR.length() - 1) < 1e-9,
      `${id} wd${wd} finger dirs unit`);
    // Rotation about the pivot axis preserves the axis component.
    ok(Math.abs(pose.fingerL.dot(axis) - straight.fingerL.dot(axis)) < 1e-9 &&
       Math.abs(pose.fingerR.dot(axis) - straight.fingerR.dot(axis)) < 1e-9,
      `${id} wd${wd} finger axis-component invariant`);
    // And the direction must actually move with steer (w06 regression:
    // wheel vehicles previously returned the straight dir at lock).
    ok(pose.fingerL.angleTo(straight.fingerL) > .1 &&
       pose.fingerR.angleTo(straight.fingerR) > .1,
      `${id} wd${wd} finger dirs rotate with steer`);
    ok(Math.abs(pose.handL.distanceTo(pose.gripL) -
        palmWristOffset(id as any)) < 1e-9 &&
       Math.abs(pose.handR.distanceTo(pose.gripR) -
        palmWristOffset(id as any)) < 1e-9,
      `${id} wd${wd} wrist palmOff from grip (sweep, w11)`);
  }
}
// Cycle crank: 8 phases, ankle law + pedal circle at every phase
// (previously crankPhase=0 only — top/bottom pedal untested).
for (let i = 0; i < 8; i++) {
  const ph = i * Math.PI / 4;
  const pose = seatedPose(new THREE.Group(), 'cycle', 38, 1, 0, 0, ph, 0, emptyPose());
  ok(Math.abs(pose.footL.distanceTo(pose.soleL) - .145) < 1e-9 &&
     Math.abs(pose.footR.distanceTo(pose.soleR) - .145) < 1e-9,
     `cycle crank ${i} ankle law at lock`);
  const c = SEAT.cycle.crank!;
  ok(Math.abs(Math.hypot(pose.soleL.y - c[1], pose.soleL.z - c[2]) - .12) < 1e-9,
     `cycle crank ${i} sole on pedal circle`);
}
// Tractor shift: gripR reaches the knob at shiftT=.5 with knob-grasp
// finger dir, at straight and both locks (previously shiftT=0 only).
for (const wd of [0, 36, -36]) {
  const pose = seatedPose(new THREE.Group(), 'tractor', wd, 1, 0, 0, 0, .5, emptyPose());
  ok(pose.gripR.distanceTo(new THREE.Vector3(-.33, 1.50, -.52)) < 1e-9,
     `tractor wd${wd} shift gripR on knob`);
  const knobDir = new THREE.Vector3(0, -.75, -.65).normalize();
  ok(pose.fingerR.angleTo(knobDir) < 1e-9,
     `tractor wd${wd} shift fingerR is knob grasp`);
  ok(Math.abs(pose.handR.distanceTo(pose.gripR) - KNOB_PALM_OFF) < 1e-9 &&
     pose.palmOffR === KNOB_PALM_OFF,
     `tractor wd${wd} shift wrist KNOB_PALM_OFF from knob (w11)`);
}
// Drive37 S01 palm frame: finger axis alone left roll to the Idle
// clip and palm-point contactErr is roll-blind (point on the axis).
// Assert (a) authored palm dirs themselves, (b) the frame solver
// lands BOTH axes from any clip roll, (c) the angle metric catches
// the 84deg roll mutation contactErr cannot see.
{
  // (a) Straight-pose palm dirs are the authored literals, unit and
  // perpendicular to finger; at lock they rotate with steer about
  // the pivot axis (axis component invariant, direction moves).
  for (const [id, s] of Object.entries(SEAT)) {
    const axis = new THREE.Vector3(...s.pivotAxis).normalize();
    const straight = seatedPose(new THREE.Group(), id as any, 0, 1, 0, 0, 0, 0, emptyPose());
    const wantL = s.wheel ? new THREE.Vector3(-.8, 0, .6).normalize()
      : new THREE.Vector3(0, -.65, .75).normalize();
    const wantR = s.wheel ? new THREE.Vector3(.8, 0, .6).normalize()
      : wantL;
    ok(straight.palmL.angleTo(wantL) < 1e-9 &&
       straight.palmR.angleTo(wantR) < 1e-9,
      `${id} straight palm dirs authored (S01)`);
    for (const wd of [-LOCK[id], LOCK[id]]) {
      const pose = seatedPose(new THREE.Group(), id as any, wd, 1, 0, 0, 0, 0, emptyPose());
      ok(Math.abs(pose.palmL.length() - 1) < 1e-9 &&
         Math.abs(pose.palmL.dot(pose.fingerL)) < 1e-9 &&
         Math.abs(pose.palmR.dot(pose.fingerR)) < 1e-9,
        `${id} wd${wd} palm unit + perp to finger (S01)`);
      ok(Math.abs(pose.palmL.dot(axis) - straight.palmL.dot(axis)) < 1e-9 &&
         pose.palmL.angleTo(straight.palmL) > .1 &&
         pose.palmR.angleTo(straight.palmR) > .1,
        `${id} wd${wd} palm dirs rotate with steer (S01)`);
    }
  }
  // Tractor knob: palm over the knob at shift peak, both locks.
  for (const wd of [0, 36, -36]) {
    const pose = seatedPose(new THREE.Group(), 'tractor', wd, 1, 0, 0, 0, .5, emptyPose());
    ok(pose.palmR.angleTo(new THREE.Vector3(0, -.65, .75).normalize()) < 1e-9,
      `tractor wd${wd} shift palmR over knob (S01)`);
  }
  // Passenger palms down, never stale driver frame.
  for (const [id, seats] of Object.entries(PASSENGER_SEATS))
    for (const seat of seats) {
      const pose = emptyPose();
      pose.palmL.set(99, 99, 99); pose.palmR.set(99, 99, 99);
      passengerPose(new THREE.Group(), seat, 1, pose);
      ok(pose.palmL.angleTo(new THREE.Vector3(0, -.65, .75).normalize()) < 1e-9 &&
         pose.palmR.angleTo(pose.palmL) < 1e-9,
        `${id}/${seat.id} passenger palms down (S01)`);
    }
  // (b)+(c) Solver + metric, on the measured bone axes (assets.ts).
  const FINGER_LOCAL = new THREE.Vector3(0, .90, -.43).normalize();
  const PALM_LOCAL = new THREE.Vector3(-.09, -.425, -.889).normalize();
  for (const [id] of Object.entries(SEAT))
    for (const wd of [0, LOCK[id], -LOCK[id]]) {
      const pose = seatedPose(new THREE.Group(), id as any, wd, 1, 0, 0, 0, 0, emptyPose());
      for (const [finger, palm] of [[pose.fingerL, pose.palmL],
                                    [pose.fingerR, pose.palmR]] as const) {
        const q = handFrameQuat(FINGER_LOCAL, PALM_LOCAL, finger, palm,
          new THREE.Quaternion());
        const fGot = FINGER_LOCAL.clone().applyQuaternion(q);
        // Palm floor .013deg: measured PALM_LOCAL is .0002 rad off
        // perpendicular to FINGER_LOCAL; gate is 5deg, assert .05.
        ok(fGot.angleTo(finger) < 1e-6 &&
           palmAngleDeg(q, PALM_LOCAL, palm) < .05,
          `${id} wd${wd} frame solver lands finger+palm (S01)`);
        // Mutation: roll the solved hand 84deg about the finger
        // axis — the original defect. Palm point (wrist+finger*PALM)
        // is unchanged, so contactErr stays ~0; palmAngleDeg must
        // read ~84. If this ever passes at <5, the gate is blind.
        const qBad = new THREE.Quaternion()
          .setFromAxisAngle(finger, 84 * Math.PI / 180).multiply(q);
        const palmPt = finger.clone().multiplyScalar(PALM);
        const palmPtBad = FINGER_LOCAL.clone().applyQuaternion(qBad)
          .multiplyScalar(PALM);
        ok(palmPt.distanceTo(palmPtBad) < 1e-9 &&
           Math.abs(palmAngleDeg(qBad, PALM_LOCAL, palm) - 84) < 1e-4,
          `${id} wd${wd} 84deg roll: contact blind, palmAng sees it (S01)`);
      }
    }
}
// Drive42 w15: hero invisible in fallback cab. assets.ts fallback
// cab box used an unnamed opaque material and ensureCabGlass only
// ran for pickup/auto/truck, so on every cabbed vehicle the seated
// hero was sealed in a solid box until the GLB swapped in (forever
// on loadError). Guard both halves: fallback material is named
// 'glass', and updateSteerVisual clears glass on ALL vehicles
// (cycle/scooter/tractor GLBs have no glass mat: no-op there).
{
  // @ts-ignore node builtin in test
  const { readFileSync } = await import('node:fs');
  const assetsSrc = readFileSync(new URL('./assets.ts', import.meta.url), 'utf8');
  ok(/fallbackGlassMat\.name = 'glass'/.test(assetsSrc),
    'fallback cab material named glass (w15)');
  for (const id of Object.keys(SEAT)) {
    const shared = new THREE.MeshStandardMaterial({
      name: 'glass', transparent: false, opacity: .9 });
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), shared);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ name: 'headlights_glass', opacity: .9 }));
    const mesh = new THREE.Group(); mesh.add(cab, lamp);
    updateSteerVisual(mesh, id as any, 0);
    const m = cab.material as THREE.MeshStandardMaterial;
    ok(m !== shared && m.opacity === .2 && m.transparent && !m.depthWrite,
      `${id} fallback/GLB glass cleared for seated hero (w15)`);
    ok(shared.opacity === .9, `${id} shared glass material not mutated (w15)`);
    ok((lamp.material as THREE.MeshStandardMaterial).opacity === .9,
      `${id} headlights_glass untouched (w15)`);
  }
}
console.log(`seated tests: ${pass} PASS / ${fail2} FAIL`);
if (fail2) process.exit(1);
// Drive43 w03 palm geometry (non-tautological): anatomical palm
// centre (PALM_CENTRE .055, independent of PALM .03) vs actual
// grip tube surface, dense steer sweep to full lock both ways.
// The |wrist-grip|==PALM asserts above are true by construction;
// this fails if PALM, fingerDir, a grip socket, or wheelR moves.
{
  const { palmSurfaceGap, PALM_CENTRE } = await import('./seated.ts');
  let worstLo = 9, worstHi = -9;
  for (const [id] of Object.entries(SEAT)) {
    for (let k = -8; k <= 8; k++) {
      const wd = LOCK[id] * k / 8;
      const pose = seatedPose(new THREE.Group(), id as any, wd, 1, 0, 0, 0, 0, emptyPose());
      for (const [hand, finger, grip] of
          [[pose.handL, pose.fingerL, pose.gripL],
           [pose.handR, pose.fingerR, pose.gripR]] as const) {
        const { gap, centrelineErr } =
          palmSurfaceGap(id as any, hand, finger, grip, wd);
        worstLo = Math.min(worstLo, gap); worstHi = Math.max(worstHi, gap);
        // Band (Drive51 w11): |gap| <= 2mm. Was [-4,+12]mm, which
        // hid bar palms floating +5..6.7mm while wheel palms
        // speared -2.4mm under one PALM offset; per-grip
        // palmWristOffset now centres every vehicle at ~-0.5mm
        // (flesh compression). Scooter/auto tube r .020 is assumed
        // (unmeasured GLB tube): +-2mm here absorbs that assumption
        // only if the real tube is within 2mm of .020 — screenshot
        // gate still decides.
        ok(gap >= -.002 && gap <= .002,
          `${id} wd${wd.toFixed(1)} palm-centre surface gap ${(gap * 1000).toFixed(1)}mm (w03)`);
        ok(centrelineErr <= .005,
          `${id} wd${wd.toFixed(1)} grip socket on tube centreline ${(centrelineErr * 1000).toFixed(1)}mm (w03)`);
      }
    }
  }
  console.log(`  w03 palm surface gap range ${(worstLo * 1000).toFixed(1)}..${(worstHi * 1000).toFixed(1)}mm (PALM_CENTRE ${PALM_CENTRE})`);
  // Tractor shift knob: palm centre vs knob sphere surface.
  for (const wd of [0, 36, -36]) {
    const pose = seatedPose(new THREE.Group(), 'tractor', wd, 1, 0, 0, 0, .5, emptyPose());
    const { gap } = palmSurfaceGap('tractor', pose.handR, pose.fingerR,
      pose.gripR, wd, true);
    ok(gap >= -.002 && gap <= .002,
      `tractor wd${wd} knob palm gap ${(gap * 1000).toFixed(1)}mm (w03/w11, was -5mm)`);
  }
  // Drive51 w11 regression: the old single PALM=.03 wrist law
  // MUST fail the tightened band on bar vehicles (float) and the
  // knob (spear) — if it ever passes, the band went slack again.
  for (const id of ['cycle', 'scooter', 'auto'] as const) {
    const p = seatedPose(new THREE.Group(), id, 0, 1, 0, 0, 0, 0, emptyPose());
    const wristOld = p.gripL.clone().addScaledVector(p.fingerL, -PALM);
    const gOld = palmSurfaceGap(id, wristOld, p.fingerL, p.gripL, 0).gap;
    ok(gOld > .002,
      `${id} old PALM=.03 floats ${(gOld * 1000).toFixed(1)}mm > band (w11)`);
  }
  {
    const p = seatedPose(new THREE.Group(), 'tractor', 0, 1, 0, 0, 0, .5, emptyPose());
    const wristOld = p.gripR.clone().addScaledVector(p.fingerR, -PALM);
    const gOld = palmSurfaceGap('tractor', wristOld, p.fingerR, p.gripR, 0, true).gap;
    ok(gOld < -.002,
      `knob old PALM=.03 spears ${(gOld * 1000).toFixed(1)}mm < band (w11)`);
    // Shift blend: palmOffR travels rim->knob with the hand, never
    // jumps (contactErr would step mid-shift).
    const mid = seatedPose(new THREE.Group(), 'tractor', 0, 1, 0, 0, 0, .25, emptyPose());
    ok((mid.palmOffR ?? 0) > KNOB_PALM_OFF &&
       (mid.palmOffR ?? 0) < palmWristOffset('tractor'),
      `tractor shift-blend palmOffR ${(mid.palmOffR ?? 0).toFixed(4)} between knob/rim (w11)`);
  }
  // Mutation sensitivity: wrist 30mm short along finger, or
  // finger axis rotated 50deg, MUST fail the gap band — proves
  // the gate is not the old tautology in new clothes.
  const pose = seatedPose(new THREE.Group(), 'pickup', 42, 1, 0, 0, 0, 0, emptyPose());
  const short = pose.handL.clone().addScaledVector(pose.fingerL, -.03);
  const gShort = palmSurfaceGap('pickup', short, pose.fingerL, pose.gripL, 42).gap;
  ok(gShort < -.002 || gShort > .002,
    `w03 mutation: wrist 30mm short fails gap band (${(gShort * 1000).toFixed(1)}mm)`);
  const rotFinger = pose.fingerL.clone()
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), 50 * Math.PI / 180);
  const g2 = palmSurfaceGap('pickup', pose.handL, rotFinger, pose.gripL, 42).gap;
  ok(g2 < -.002 || g2 > .002,
    `w03 mutation: finger 50deg off fails gap band (${(g2 * 1000).toFixed(1)}mm)`);
}
// Drive43 w03 fallback glass geometry: real fallbackVehicle, not
// synthetic box + source regex. Open vehicles have NO glass;
// cabbed vehicles have thin panes only, no shadow, depthWrite
// off, and seat/grip sockets are not inside any glass volume.
{
  const { fallbackVehicle } = await import('./assets.ts');
  for (const [id, s] of Object.entries(SEAT)) {
    const { group } = fallbackVehicle(id);
    const glass: THREE.Mesh[] = [];
    group.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh && (m.material as THREE.Material).name === 'glass')
        glass.push(m);
    });
    const open = id === 'cycle' || id === 'scooter' || id === 'tractor';
    ok(open ? glass.length === 0 : glass.length === 5,
      `${id} fallback glass panes ${glass.length} (w03 ${open ? 'open, none' : '5 panes'})`);
    for (const m of glass) {
      const bb = new THREE.Box3().setFromObject(m);
      const size = bb.getSize(new THREE.Vector3());
      ok(Math.min(size.x, size.y, size.z) <= .031 && !m.castShadow &&
         !(m.material as THREE.MeshStandardMaterial).depthWrite,
        `${id} pane thin/no-shadow/no-depthWrite ${size.x.toFixed(2)}x${size.y.toFixed(2)}x${size.z.toFixed(2)} (w03)`);
      for (const pt of [s.seat, s.gripL, s.gripR])
        ok(!bb.containsPoint(new THREE.Vector3(...pt)),
          `${id} seat/grip socket outside glass pane (w03)`);
    }
  }
  // Glass name narrowing: glass_lamp/glass_mirror untouched,
  // window_glass cleared, headlights_glass untouched.
  for (const [name, cleared] of [['glass_lamp', false],
      ['glass_mirror', false], ['window_glass', true],
      ['headlights_glass', false], ['glass', true]] as const) {
    const mesh = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ name, opacity: .9 }));
    mesh.add(m);
    updateSteerVisual(mesh, 'pickup', 0);
    const op = (m.material as THREE.MeshStandardMaterial).opacity;
    ok(cleared ? op === .2 : op === .9,
      `glass name '${name}' ${cleared ? 'cleared' : 'untouched'} (w03)`);
  }
}
// Drive44 w09: prompt-tap parity with E dispatch. seatLine outranks
// vehAction for promptAction, but trySeat silently refuses when a
// gaadi is closer than the seat — the tap must fall through to
// tryEnter like KeyE does, else tap does nothing under a live
// "Tap E — gaadi mein baitho" prompt line.
{
  // @ts-ignore node builtin in test
  const { readFileSync } = await import('node:fs');
  const mainSrc = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
  ok(/promptAction === 'sit'\) \{ if \(!trySeat\(\)\) tryEnter\(\); \}/.test(mainSrc),
    'prompt tap sit falls through to enter (Drive44 w09)');
  ok(/!tryParcel\(\) && !trySeat\(\)\) tryEnter\(\)/.test(mainSrc),
    'E dispatch seat->enter fallthrough (Drive44 w09)');
}
// Drive49 w15: low-back bench — interior tub vinyl top (backrest)
// must stay <= seatY+.46 so the seated torso shows over it through
// the rear glass from the chase lens (was seatY+.55, torso grid
// 6% visible in the GLB raycast probe), and >= seatY+.40 so the
// bench still reads as back support, not a cushion lip.
for (const id of ['pickup', 'truck'] as const) {
  const mesh = new THREE.Group();
  updateSteerVisual(mesh, id, 0);
  const tub = mesh.userData.contactProps as THREE.Mesh[];
  const top = new THREE.Box3().setFromObject(tub[0]).max.y;
  const seatY = SEAT[id].seat[1];
  ok(top <= seatY + .46 && top >= seatY + .40,
    `${id} tub backrest top ${top.toFixed(3)} = seatY+${(top - seatY).toFixed(3)} in [.40,.46] (Drive49 w15)`);
}
// Drive52 w02: truck rear-window discard rect = the modelled
// glass pane (x+-.62, y1.62-2.08, z.97; wall z.91-.96 padded
// .88-1.02). Predicate must open the driver-head ray's wall
// crossing (x-.42, y~1.9, z.94) and nothing else: cargo top
// (y1.42), cab roof (y2.295), door glass plane (x-.93) and the
// wall below the pane (torso, y1.56) all stay solid. Source
// guard: the shader wiring lives in assets.ts treatVehicle.
{
  const { TRUCK_REAR_WINDOW, truckRearWindowDiscard } =
    await import('./assets.ts');
  const w = TRUCK_REAR_WINDOW;
  ok(w.halfW === .62 && w.y0 === 1.62 && w.y1 === 2.08
    && w.z0 <= .91 && w.z1 >= .97,
    `truck rear window rect = pane x+-.62 y1.62-2.08 z${w.z0}-${w.z1} (Drive52 w02)`);
  ok(truckRearWindowDiscard({ x: -.42, y: 1.91, z: .94 })
    && truckRearWindowDiscard({ x: -.45, y: 2.07, z: .97 }),
    'driver head wall crossing discarded (Drive52 w02)');
  ok(!truckRearWindowDiscard({ x: -.42, y: 1.42, z: .94 })
    && !truckRearWindowDiscard({ x: -.42, y: 2.295, z: .94 })
    && !truckRearWindowDiscard({ x: -.93, y: 1.85, z: 1.65 })
    && !truckRearWindowDiscard({ x: -.42, y: 1.56, z: .90 })
    && !truckRearWindowDiscard({ x: 0, y: 1.42, z: -2.58 }),
    'cargo/roof/door/below-pane/tail stay solid (Drive52 w02)');
  // @ts-ignore node builtin in test
  const { readFileSync } = await import('node:fs');
  const assetsSrc = readFileSync(new URL('./assets.ts', import.meta.url), 'utf8');
  ok(assetsSrc.includes("id === 'truck' && kind === 'paint'")
    && assetsSrc.includes('drive52-w02-truck-rear-window')
    && assetsSrc.includes('discard;'),
    'truck paint shader discard wired (Drive52 w02)');
}
console.log(`seated tests +Drive43 w03: ${pass} PASS / ${fail2} FAIL`);
if (fail2) process.exit(1);
