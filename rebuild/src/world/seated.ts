// Drive24 W13: seated-hero sockets + steering visual + hand/foot targets.
// Master plan Gate 3: enter/exit 0.85-1.35s, IK error <5mm, sockets
// ik_hand/ik_foot/seat/entry/steer_pivot. GLB anchors are partly wrong
// (drive23 w13 audit: cycle seat->grip 1.09m, scooter grips asymmetric
// by 18cm, pickup/truck have no grips at all), so this table is the
// single source of truth until the Blender pass back-ports corrected
// sockets into the GLBs. Game-local coords: forward +Z, driver -X,
// left +X.
// Drive25 seated fix: the old table was reach-checked against a
// modelled shoulder and was wrong — FK probe on the real hero.glb rig
// (rest pose, applySeated replica, steer 0/±full lock, crank 4 phases)
// measured shoulder->grip up to 0.675m (cycle lock) vs arm
// 0.271+0.273=0.544m, hip->bottom-pedal 0.893m vs leg 0.776m, and
// pickup pagdi top ~1.90m vs 1.65m roof. Table below is probe-locked:
// shoulder->grip <=0.52m and hip->foot <=0.76m at straight AND full
// lock (IK clamp 0.98x reach = 0.533/0.760m), pickup head top ~1.60m
// under the 1.62m glass/roof line. The other half of the 0.13-0.21m
// seatedErr was a temp-aliasing bug in assets.ts aimBone (see there).
// Still verify each vehicle in real Chrome (worst frame first): the
// probe is rest-pose, the Idle clip shifts shoulders a few cm, which
// the <=0.52m margin is there to absorb.
// Drive28 B2 measured sockets (hidden_files/drive28/builders/B2/
// REPORT.md): every point below was measured against GLB triangle
// surfaces in game coords (model.rotation.y=PI, no scale), not the
// anchor nodes. Where geometry itself was unreachable/asymmetric
// (cycle saddle+grips, scooter right grip, truck painted glass) the
// socket assumes the companion GLB surgery in B2/geometry_fix.py;
// without it those three vehicles fail palm/butt contact by the
// amounts in the report — do not ship sockets alone and claim contact.
// Drive27 W06 seated contact: the table's foot points are CONTACT
// surfaces (floor/pedal/floorboard), but the IK target is the ankle
// bone origin, which sits 0.117m above the sole in hero.glb (LeftFoot
// y .117, sole y 0, toe +0.208 ahead of the ankle). Targets were fed
// raw, so every sole was buried ~12cm in the floor/pedal. seatedPose
// now lifts ankle targets ANKLE_H above the contact point (constant
// +Y, incl. on the cycle crank: a flat foot's ankle stays above the
// pedal, it does not orbit with it). Hip->foot only shrinks (tractor
// ~0.78 -> ~0.69m approx), so the Drive25 reach probe still holds.
// Hands: grip points are WRIST origins; palm/fingers extend ~8cm
// past the wrist, so a rim centred on the grip plane spears the
// wrist. The code wheel is offset along its column axis away from
// the driver (rim in the palm) and its radius now equals the grip
// radial offset exactly (tractor .21->.20, truck .23->.21), so the
// palm centre tracks the rim circle at every lock angle.
import * as THREE from 'three';
import type { VehicleId } from '../sim/vehicles';
import type { SeatedPose } from './assets';

export interface SeatSocket {
  seat: [number, number, number];   // seat surface centre (pelvis sits +0.09)
  lean: number;                     // spine forward lean, radians
  gripL: [number, number, number];  // hand targets at zero steer
  gripR: [number, number, number];
  footL: [number, number, number];
  footR: [number, number, number];
  entryDur: number;                 // master plan 0.85-1.35s
  steerRatio: number;               // visual steer / road-wheel angle
  // Steering pivot the grips rotate about (bar/wheel centre line).
  pivot: [number, number, number];
  pivotAxis: [number, number, number]; // game-local, unit
  wheelR?: number;                  // code-built wheel radius (cab only)
  wheel?: boolean;                  // steering-wheel vehicle (torso gains);
                                    // tractor rim is merged GLB geometry,
                                    // grips ride its circle, NO code wheel
                                    // (Drive27 torus was a 2nd wheel 15cm
                                    // from the merged centre (0,1.70,.10))
  crank?: [number, number, number]; // cycle pedal crank centre
}

export const SEAT: Record<VehicleId, SeatSocket> = {
  // B2 measured: GLB saddle top y.937 z-.75..-.46, grips centre
  // (+-.26,1.00,.47), crank anchor (0,.269,-.235). Anchor-to-anchor
  // arm reach .847m straight / .910 lock vs arm .544 — unreachable
  // at any lean. geometry_fix.py moves saddle +0.34z/-0.055y (top
  // .882, z-.41..-.12) + swept-back grips -0.14z (centre z.33) +
  // seat-post/bar-sweep tubes. Socket = moved geometry: butt on
  // saddle top .882 (seat .88), palm on grip centre, crank = anchor.
  // FK reach straight .436, lock far .526 (clamp .533), leg .714.
  // w03: lean .68->.90 (arm at full extension, palm law needs
  // shoulder fwd), grips inboard on tube (surf 10.6mm) for lock.
  // Drive32 w08 measured (hero.glb replica, cross-checked in-game):
  // lean .90/grips +-.23 = far palm 2.07cm off grip at 38deg lock
  // (arm demand 102% of reach, IK clamp). Lean .94 + grips +-.19
  // (bar tube continuous to +-.273) = palm 0.00cm, demand 95%.
  // Drive34 cycle-lean: lean 1.00 (57deg spine bend, torso ~31deg,
  // elbows ~150deg near-straight) was a racing tuck on a roadster.
  // Upright needs the grips to come to the rider, not the rider to
  // the grips: swept-back bar (ensureContactProps companion tubes +
  // leather grips at the sockets, GLB flat-bar grips hidden) puts
  // grips 15cm back / 7cm up, seat->grip .45m horizontal, grip
  // 20cm above seat. Lean .55 + lock gain .05 (seatedPose) =
  // 31.5deg straight / 34.4deg full lock spine bend, torso
  // ~17/19deg, head 52/51cm above hips, elbows ~115/138-146deg,
  // contact err 0mm dense steer x crank 8 (drive34/cycle-lean
  // probe, real IK). Seat/crank/foot anchors unchanged.
  // Drive32 w85 (w47: hips forward/above saddle): GLB saddle is
  // two narrow pads (rear top .856 z-.41..-.39, nose .882
  // z-.14..-.12, w85 measured) with no centreline top face between
  // them — pelvis at z-.24 sat over the trough/post head, rear pad
  // exposed behind/below the kurta. Seat back/down to the sit
  // centroid (z-.27, y.87) + lean 1.00 keeps palm reach (w08/w44
  // lock gains unchanged); ensureContactProps adds the visible
  // saddle whose top == seat.y under the butt.
  cycle: { seat: [0, .87, -.27], lean: .55, gripL: [.19, 1.07, .18],
    gripR: [-.19, 1.07, .18], footL: [.16, .29, -.235], footR: [-.16, .29, -.235],
    entryDur: .85, steerRatio: 1, pivot: [0, .823, .47], pivotAxis: [0, 1, 0],
    crank: [0, .269, -.235] },
  // B2 measured: saddle top .872-.890 z-.60..-.10, floorboard top
  // .321 (sole .32 = 1mm), left grip surface (+.301,1.038,.305).
  // Right grip does not exist in GLB (bar one-sided, mirror stalk
  // only x[-.30,-.15) y>1.128); geometry_fix.py mirrors the left
  // grip cluster. Socket symmetric on measured left tube.
  // FK straight .431, lock far .492, leg .540.
  scooter: { seat: [0, .87, -.08], lean: .38, gripL: [.31, 1.03, .30],
    gripR: [-.31, 1.03, .30], footL: [.17, .32, .02], footR: [-.17, .32, .02],
    entryDur: .85, steerRatio: 1, pivot: [0, .904, .409], pivotAxis: [0, 1, 0] },
  // B2 measured: merged wheel centre (0,1.70,.10) surface-dist 1mm,
  // rim radial mean .192; cushion surface 1.350 at z-.41, footboard
  // top .769 at (+-.18,-.08). Grips = rim circle at 9/3 o'clock;
  // no code wheel. Drive30 rim-split restored steerRatio 2.2 with
  // a rotating rim, but torso gains were never re-checked against
  // it: Drive32 v11 measured hands 135mm off the rim at full lock
  // (far reach .669m vs .533 clamp). Drive32 w44: lean .50->.54
  // (straight reach was .535, past clamp, err phase-dependent)
  // + tractor lean/yaw gains in seatedPose; lock err 0mm, dense-
  // steer worst 1.3mm, phase reps <=2.4mm (w44 sweep/verify).
  // Anchor seat/grips/foot (1.39,-.60)/(+-.23,1.70,.10)/(.72,.05)
  // gave arm .633 / leg .924 — anchors are not contact points.
  tractor: { seat: [0, 1.37, -.48], lean: .54, gripL: [.19, 1.70, .10],
    gripR: [-.19, 1.70, .10], footL: [.18, .77, -.08], footR: [-.18, .77, -.08],
    entryDur: 1.05, steerRatio: 2.2, pivot: [0, 1.70, .10], // w44 kept over w08 1.4 (w66b tractor PASS)
    pivotAxis: [0, .94, -.34], wheel: true },
  // B2 measured: bar tube (+-.25,1.016,.634) in steering_assembly,
  // cushion surface .667 at z.32, floor top .283 at (+-.16,.52).
  // Grip anchors (+-.496,.95,.646) are bar ENDS: lock far-arm .733.
  // Hands inboard on the tube; sole .285 = floor+2mm (was +17mm).
  // FK straight .304, lock far .401 (ratio 1.6 kept), leg .434.
  // w03: cushion plateau top .776; seat was .66 = cushion bottom,
  // butt buried 116mm. Seat .76 = 16mm cushion compression.
  auto: { seat: [0, .76, .28], lean: .25, gripL: [.245, 1.01, .63],
    gripR: [-.245, 1.01, .63], footL: [.16, .285, .52], footR: [-.16, .285, .52],
    entryDur: 1.05, steerRatio: 1.6, pivot: [0, .27, 1.04],
    pivotAxis: [0, .945, -.326] },
  // B2 measured: NO interior geometry (hollow shell; seat point
  // 221mm from nearest surface, glass y1.117-1.619 z-.903..1.101,
  // shell floor plane y.457). Interior tub is code-built contact
  // geometry (ensureContactProps): cushion top = seat .64, floor
  // top .46, pedals at z.50. Seat .68->.64: pagdi top ~1.56 vs
  // roof 1.619 = ~59mm clearance (L5 proposed >=50; was ~20).
  // Sole .38 was 77mm BELOW the shell floor plane; now .46 on pan.
  pickup: { seat: [-.38, .64, .15], lean: .10, gripL: [-.19, .94, .52],
    gripR: [-.57, .94, .52], footL: [-.24, .46, .46], footR: [-.52, .46, .46],
    entryDur: 1.25, steerRatio: 2.0, pivot: [-.38, .94, .52],
    pivotAxis: [0, .94, -.34], wheelR: .19, wheel: true },
  // B2 measured: hollow cab, seat 374mm from shell, no floor under
  // seat/foot rays, painted-on glass (single atlas). Companion
  // geometry_fix.py alpha-cuts the 4 painted window islands and
  // adds a 'glass' pane prim; interior tub code-built as pickup:
  // bench top = seat 1.12, floor top .62, pedals z1.93 (measured
  // surface (+-.61,.620,1.929)). Head top ~2.04, roof 2.295.
  truck: { seat: [-.45, 1.12, 1.54], lean: .14, gripL: [-.24, 1.32, 1.82],
    gripR: [-.66, 1.32, 1.82], footL: [-.28, .62, 1.90], footR: [-.62, .62, 1.90],
    entryDur: 1.25, steerRatio: 1.9, pivot: [-.45, 1.32, 1.82],
    pivotAxis: [0, .94, -.34], wheelR: .21, wheel: true },
};

const _v = new THREE.Vector3(), _p = new THREE.Vector3(),
  _a = new THREE.Vector3(), _q = new THREE.Quaternion();

// Rotate a game-local point about the steering pivot line by the
// visual steer angle. Sign: wheelDeg>0 = left turn; about +Y the
// left grip (+X) swings back (-Z), about the up-back column axis
// the wheel turns counter-clockwise as the driver sees it.
function steerPoint(out: THREE.Vector3, s: SeatSocket,
                    pt: [number, number, number], wheelDeg: number) {
  _p.set(...s.pivot); _a.set(...s.pivotAxis).normalize();
  _q.setFromAxisAngle(_a, wheelDeg * Math.PI / 180 * s.steerRatio);
  return out.set(...pt).sub(_p).applyQuaternion(_q).add(_p);
}

// Ankle bone origin height above the sole (hero.glb: .117); .11
// leaves 7mm for toe-down on pedals instead of hovering.
const ANKLE_H = .145; // w03: skinned sole verts dip 37-42mm below sole point at .11 (roll unsolved); .145 puts lowest vert ~on surface. assets soleErr must match.
// Drive29 w03 palm law: palm point = wrist + PALM * fingerDir, and
// the wrist target is grip - PALM * fingerDir, so the palm point
// lands ON the grip contact point by construction. The Drive28
// offsets (bar: wrist 40mm behind + 20mm above the tube; wheel:
// wrist PALM_OFF toward the driver, rim offset PALM_OFF the other
// way) put the modelled palm 79mm (bar) / 61mm (wheel) from the
// grip point — contactErr measured it, but nothing surfaced
// contactErr, so it never ran (w03 harness: 79-82mm all vehicles).
// PALM .03 (not the .055 palm-centre model): cycle arm is at full
// extension to the grips (w03 probe: .04 left wrist 46mm short).
// assets.ts palmErr MUST use the same offset or contactErr lies
// again — it reads SeatedPose.palmOffL/R (Drive51 w11), undefined
// = PALM (passenger/charpai knees, no tube to wrap).
export const PALM = .03;
// Drive51 w11: one PALM for every grip kind cannot contact all
// tubes. Palm centre sits PALM_CENTRE-offset past the grip along
// the finger axis; its distance to the tube centreline scales by
// how perpendicular the finger axis is to the tube: bar fingers
// (down/back, ~perp to the bar) left the centre 23.7-25mm from
// the centreline = +5.0..+6.7mm FLOATING off the tube surface,
// wheel fingers (toward centre+driver) put it 15.6-17.4mm out =
// -0.6..-2.4mm spearing the rim, knob -5.0mm into the sphere
// (palmSurfaceGap, dense steer sweep — same at every lock, the
// finger/grip pair rotates rigidly). Per-vehicle wrist offsets
// below solve gap ~= -0.5mm (palm flesh compressed on the tube)
// for every vehicle + the shift knob; seated.test.ts gates
// |gap| <= 2mm (was [-4,+12]mm, which hid the bar float).
// Wrist moves <=7.5mm vs PALM: bar wrists up/forward (reach
// ~neutral: forward costs, up refunds), wheel/knob wrists toward
// the driver (reach shrinks). Screenshot gate still decides the
// skinned hand; this only centres the modelled palm on the tube.
const PALM_OFF: Record<VehicleId, number> = {
  cycle: .0375, scooter: .0355, auto: .0355,   // bar tubes
  tractor: .030, pickup: .0267, truck: .0267,  // wheel rims
};
export const KNOB_PALM_OFF = .0255; // tractor shift knob sphere
export function palmWristOffset(id: VehicleId): number {
  return PALM_OFF[id];
}
// Drive43 w03: anatomical palm centre along the finger axis
// (fingers ~8cm past wrist). Deliberately NOT PALM: the seated
// test asserting |wrist-grip| == PALM is true by construction of
// seatedPose and cannot detect the palm surface floating off or
// spearing the grip (Drive42 verifier). palmSurfaceGap below
// measures this independent point against the actual grip
// GEOMETRY (rim circle / bar axis / knob sphere, tube radii from
// the code-built props), so changing PALM, fingerDir, a grip
// socket, or wheelR can fail it. Still not skinned-vertex proof:
// no hero GLB is posed here; screenshot matrix remains the gate.
export const PALM_CENTRE = .055;
export const RIM_TUBE_R = .018; // ensureSteerWheel torus tube
/** Gap (m) between the anatomical palm centre and the grip tube
 *  surface, vehicle-local coords: >0 floating, <0 spearing.
 *  centrelineErr = grip socket distance from the tube centreline
 *  (rim circle for wheel vehicles, bar axis line, knob centre).
 *  Bar tube radii: cycle leather grip .017 (cycleSweptBar),
 *  scooter/auto .020 assumed GLB tube (unmeasured — the gap band
 *  in the test is wide enough to absorb +-5mm here). Tractor rim
 *  radius .192 = B2 measured radial mean, tube assumed .018. */
export function palmSurfaceGap(id: VehicleId,
    wrist: THREE.Vector3, finger: THREE.Vector3,
    grip: THREE.Vector3, wheelDeg: number, shift = false):
    { gap: number; centrelineErr: number } {
  const s = SEAT[id];
  const pc = wrist.clone().addScaledVector(finger, PALM_CENTRE);
  if (shift) { // tractor gear knob sphere r .03 (ensureContactProps)
    const knob = new THREE.Vector3(-.33, 1.50, -.52);
    return { gap: pc.distanceTo(knob) - .03,
             centrelineErr: grip.distanceTo(knob) };
  }
  const steerRad = wheelDeg * Math.PI / 180 * s.steerRatio;
  const axis = new THREE.Vector3(...s.pivotAxis).normalize();
  if (s.wheel) {
    const R = s.wheelR ?? .192, pivot = new THREE.Vector3(...s.pivot);
    const toCircle = (p: THREE.Vector3) => {
      const rel = p.clone().sub(pivot), ax = rel.dot(axis);
      return Math.hypot(Math.sqrt(Math.max(0, rel.lengthSq() - ax * ax)) - R, ax);
    };
    return { gap: toCircle(pc) - RIM_TUBE_R,
             centrelineErr: toCircle(grip) };
  }
  // Bar axis at zero steer, rotated with the grips. Cycle grips
  // sit on the swept-back leather cylinders (axis b->grip socket
  // in cycleSweptBar); scooter/auto bars run along X.
  let barAxis: THREE.Vector3, tubeR: number;
  if (id === 'cycle') {
    const side = grip.x >= 0 ? 1 : -1;
    const g = side > 0 ? s.gripL : s.gripR;
    barAxis = new THREE.Vector3(g[0] - side * .245, g[1] - 1.045,
      g[2] - .255).normalize();
    tubeR = .017;
  } else { barAxis = new THREE.Vector3(1, 0, 0); tubeR = .020; }
  barAxis.applyAxisAngle(axis, steerRad);
  const rel = pc.clone().sub(grip);
  const dist = rel.addScaledVector(barAxis, -rel.dot(barAxis)).length();
  return { gap: dist - tubeR, centrelineErr: 0 };
}
// Finger direction in vehicle-local axes (Drive36 w06: SINGLE source,
// exported to assets.ts via SeatedPose.fingerL/R — the old two-file
// mirror contract kept wheel fingers fixed at lock). Base dir (bar:
// down/back under the tube; wheel: toward driver + wheel centre) is
// rotated about the steering pivot axis by steerRad, the same rotation
// steerPoint gives the grips: the centre-seeking component tracks the
// rim, the column component is invariant. Bar vehicles with a tilted
// column (auto) also gain the correct axis instead of world-Y yaw;
// cycle/scooter pivotAxis is Y, unchanged.
const _axis = new THREE.Vector3();
function fingerDirLocal(wheel: boolean, side: number, steerRad: number,
                        pivotAxis: [number, number, number],
                        out: THREE.Vector3) {
  if (wheel) out.set(-.6 * side, 0, -.8).normalize();
  else out.set(0, -.75, -.65).normalize();
  return out.applyAxisAngle(_axis.set(...pivotAxis).normalize(), steerRad);
}
// Tractor gear-knob grasp: fingers down/back over the knob, not the
// wheel-rim dir. Blended by the same k that lerps gripR to the knob.
const KNOB_DIR = new THREE.Vector3(0, -.75, -.65).normalize();
// Drive37 S01 palm normal (direction the palm surface faces, into
// the grip), vehicle-local, perpendicular to fingerDirLocal by
// construction and rotated about the pivot axis by the same
// steerRad, so the palm tracks the rim/bar at lock instead of
// keeping clip roll (assets.ts alignDir solved finger axis only;
// palm-point contactErr is roll-blind). Bar/knee/knob: palm down
// and forward into the tube from above, fingers curling down/back
// under it. Wheel at 9/3: palms face each other — toward wheel
// centre and forward into the rim, fingers toward centre+driver.
function palmDirLocal(wheel: boolean, side: number, steerRad: number,
                      pivotAxis: [number, number, number],
                      out: THREE.Vector3) {
  if (wheel) out.set(-.8 * side, 0, .6).normalize();
  else out.set(0, -.65, .75).normalize();
  return out.applyAxisAngle(_axis.set(...pivotAxis).normalize(), steerRad);
}
const KNOB_PALM = new THREE.Vector3(0, -.65, .75).normalize();
// Ankle target = sole contact + ANKLE_H along the sole normal for
// the foot tilt (toe-up pedal: normal tilts back). Drive28 added
// constant +Y, so soleErr read 49mm (cycle crank tilt .45) / 60mm
// (pedal tilt .55) and the toe buried in the pedal/floorboard.
function ankleLocal(sole: [number, number, number], tilt: number):
    [number, number, number] {
  return [sole[0], sole[1] + ANKLE_H * Math.cos(tilt),
          sole[2] - ANKLE_H * Math.sin(tilt)];
}

const contactMat = new THREE.MeshStandardMaterial({
  color: 0x3a332c, roughness: .55, metalness: .15 });

/** Merge transformed primitives into ONE geometry (1 draw): rim +
 *  spokes + hub + column was 4 draws and read as a floating 6-spoke
 *  ring with nothing connecting it to the dash (Drive26 w13). */
function mergedGeo(parts: [THREE.BufferGeometry, THREE.Matrix4][]) {
  let total = 0;
  const flat = parts.map(([g, m]) => {
    const f = (g.index ? g.toNonIndexed() : g).applyMatrix4(m);
    total += f.attributes.position.count;
    return f;
  });
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
  let o = 0;
  for (const f of flat) {
    pos.set(f.attributes.position.array as Float32Array, o * 3);
    nor.set(f.attributes.normal.array as Float32Array, o * 3);
    o += f.attributes.position.count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return geo;
}
const _e = new THREE.Euler();
function part(geo: THREE.BufferGeometry, x: number, y: number, z: number,
              rx = 0, ry = 0, rz = 0): [THREE.BufferGeometry, THREE.Matrix4] {
  return [geo, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(_e.set(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1))];
}

/** Code-built steering wheel for tractor/pickup/truck (merged in GLB,
 *  cannot rotate). Rim + 3 spokes (9/3 o'clock under the palms, one
 *  down) + hub + column to the dash, merged = 1 draw, no shadow.
 *  Centre AT the grip pivot (Drive29 w03): the rim centreline
 *  passes through the grip contact points. The old -PALM_OFF axial
 *  offset put the rim tube 37mm from the palm surface.
 *  Idempotent per mesh via userData.steerWheel. */
export function ensureSteerWheel(mesh: THREE.Group, id: VehicleId) {
  const s = SEAT[id];
  if (!s.wheelR || mesh.userData.steerWheel) return;
  const R = s.wheelR, axis = new THREE.Vector3(...s.pivotAxis).normalize();
  const parts: [THREE.BufferGeometry, THREE.Matrix4][] = [
    part(new THREE.TorusGeometry(R, RIM_TUBE_R, 8, 28), 0, 0, 0),
    part(new THREE.CylinderGeometry(.035, .04, .05, 12), 0, 0, 0, Math.PI / 2),
    // Column: from hub away from the driver (-Z local = -axis) into
    // the dash/cockpit body, so the wheel is connected, not floating.
    part(new THREE.CylinderGeometry(.022, .026, .42, 10), 0, 0, -.23, Math.PI / 2),
  ];
  for (const a of [0, Math.PI, -Math.PI / 2]) // spokes to grips + down
    parts.push(part(new THREE.BoxGeometry(R, .03, .018),
      Math.cos(a) * R / 2, Math.sin(a) * R / 2, 0, 0, 0, a));
  const wheel = new THREE.Mesh(mergedGeo(parts), contactMat);
  wheel.position.set(...s.pivot);
  // Wheel plane normal = column axis (tilted back toward driver).
  wheel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
  wheel.userData.baseQ = wheel.quaternion.clone();
  mesh.add(wheel);
  mesh.userData.steerWheel = wheel;
}

/** Contact props the GLBs lack (Drive27): tractor gear lever (the
 *  shift hand grabbed air beside the seat) and cycle pedal pads
 *  (feet circled the crank over a static/no pedal). 1 merged draw
 *  each; cycle pads are repositioned per frame in seatedPose. */
const vinylMat = new THREE.MeshStandardMaterial({
  color: 0x4a3f36, roughness: .78, metalness: 0 });
const dashMat = new THREE.MeshStandardMaterial({
  color: 0x35302b, roughness: .85, metalness: 0 });

/** B2 interior tub for hollow cabs (pickup/truck GLBs have no seat,
 *  floor or dash geometry — measured 221/374mm from seat socket to
 *  nearest shell surface). Butt/sole contact must be against
 *  VISIBLE geometry, so cushion top == SEAT.seat.y and floor top ==
 *  SEAT.foot.y by construction; pedals sit under the toe. Merged
 *  per material = 2 draws, player+parked mesh only (traffic keeps
 *  the hollow shell it has today). Boxes are deliberately plain:
 *  they read through glass at chase distance, not as a modelled
 *  interior — Blender interior remains the upgrade path. */
function interiorTub(id: VehicleId): THREE.Mesh[] {
  const s = SEAT[id];
  // Drive32 w87: tub centred on the CAB (cx=0), not the driver.
  // Centred on the driver (pickup cx=-.38 W=1.30, truck cx=-.45
  // W=1.55) the cushion edge stopped at x=.27/.325 and the pan at
  // x=.395/.45, so the cab passenger (x=.38/.45, footL x=.52/.62)
  // sat 11/12.5cm OFF the cushion with a foot off the pan (w42
  // audit). At cx=0 the same widths span pickup cushion +-.65 /
  // pan +-.775 and truck cushion +-.775 / pan +-.90: driver AND
  // passenger butt+feet on visible geometry, inside the shell
  // (bbox x +-.97 / -1.10..1.14). Pedals stay at driver feet.
  const cx = 0, seatY = s.seat[1], seatZ = s.seat[2];
  const floorY = s.footL[1], footZ = s.footL[2];
  const W = id === 'truck' ? 1.55 : 1.30;      // bench width
  const dashZ = footZ + (id === 'truck' ? .22 : .30);
  const vinyl = new THREE.Mesh(mergedGeo([
    // cushion (top == seatY), backrest, seat base to floor.
    // Drive49 w15: LOW-back bench (top seatY+.44, was +.55/1.19m
    // pickup). Raycast probe on the real pickup GLB + tub from the
    // default chase lens (0,3.15,-6.32): hero head band is 0%
    // visible (roof occludes — camera-pitch lever, not this fix)
    // and the full torso grid only 6% visible, the old backrest
    // being the second occluder behind the rear glass. Top +.44
    // (old-pickup low bench, still 44cm of back support) lifts
    // chase torso visibility 6%->25% and rear-3/4 40%->48%.
    part(new THREE.BoxGeometry(W, .12, .52), cx, seatY - .06, seatZ + .02),
    part(new THREE.BoxGeometry(W, .46, .12), cx, seatY + .21, seatZ - .28, -.16),
    part(new THREE.BoxGeometry(W * .92, seatY - floorY, .44),
      cx, (seatY + floorY) / 2 - .05, seatZ),
  ]), vinylMat);
  const dash = new THREE.Mesh(mergedGeo([
    // floor pan (top == floorY), dash slab, pedal pair under toes
    part(new THREE.BoxGeometry(W + .25, .05, dashZ - seatZ + .75),
      cx, floorY - .025, (dashZ + seatZ - .35) / 2),
    part(new THREE.BoxGeometry(W + .25, .30, .34),
      cx, seatY + .34, dashZ + .10),
    part(new THREE.BoxGeometry(.11, .20, .03),
      s.footL[0], floorY + .09, footZ + .10, -.55),
    part(new THREE.BoxGeometry(.11, .20, .03),
      s.footR[0], floorY + .09, footZ + .10, -.55),
  ]), dashMat);
  vinyl.castShadow = dash.castShadow = false;
  return [vinyl, dash];
}

/** Cylinder between two game-local points (rack/step supports). */
function tube(a: [number, number, number], b: [number, number, number],
              r: number): [THREE.BufferGeometry, THREE.Matrix4] {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va), len = dir.length();
  return [new THREE.CylinderGeometry(r, r, len, 8),
    new THREE.Matrix4().compose(va.add(vb).multiplyScalar(.5),
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0), dir.normalize()),
      new THREE.Vector3(1, 1, 1))];
}

const saddleMat = new THREE.MeshStandardMaterial({
  color: 0x5a3d28, roughness: .72, metalness: 0 });

/** Lofted bicycle saddle (w85): cross-sections along Z, rounded
 *  top (edge drop .028), flat underside 55mm below the sit top.
 *  Sections [dz from seat.z, halfWidth, topDy from seat.y]: wide
 *  rear (dz -.17..-.02, covers GLB rear pad z-.41) tapering to a
 *  narrow nose (dz +.25, z-.02) between the thighs. */
function cycleSaddleGeo(): THREE.BufferGeometry {
  const s = SEAT.cycle, seatY = s.seat[1], seatZ = s.seat[2];
  const secs: [number, number, number][] = [
    // Top dy +.005 sit zone (cloth compression: butt centroid
    // measured seat.y+.7cm, w85 harness); mid/nose wider+higher
    // than the GLB pads' side quads (x+-.055, top to .882) so the
    // black fin between pads does not poke past the prop.
    [-.175, .030, -.013], [-.155, .082, .001], [-.10, .088, .005],
    [-.03, .080, .005], [.04, .062, .004], [.11, .058, .008],
    [.18, .052, .006], [.24, .040, 0], [.265, .020, -.010],
  ];
  const across = [-1, -.66, -.33, 0, .33, .66, 1];
  const ring = (sec: [number, number, number]) => {
    const [dz, hw, dy] = sec, pts: [number, number, number][] = [];
    for (const a of across)
      pts.push([a * hw, seatY + dy - .028 * a * a, seatZ + dz]);
    pts.push([hw * .92, seatY - .055, seatZ + dz],
             [-hw * .92, seatY - .055, seatZ + dz]);
    return pts; // 0..6 top L->R, 7 bottom R, 8 bottom L
  };
  const rings = secs.map(ring), pos: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  };
  for (let i = 0; i < rings.length - 1; i++) {
    const A = rings[i], B = rings[i + 1];
    for (let j = 0; j < 6; j++) quad(A[j], B[j], B[j + 1], A[j + 1]); // top
    quad(A[6], B[6], B[7], A[7]); // right side
    quad(A[7], B[7], B[8], A[8]); // underside
    quad(A[8], B[8], B[0], A[0]); // left side
  }
  const cap = (R: [number, number, number][], flip: boolean) => {
    for (let j = 1; j < R.length - 1; j++)
      flip ? pos.push(...R[0], ...R[j + 1], ...R[j])
           : pos.push(...R[0], ...R[j], ...R[j + 1]);
  };
  cap(rings[0], true); cap(rings[rings.length - 1], false);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',
    new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Drive34 swept-back roadster bar: steel tubes from the GLB flat
 *  bar ends (+-.255,1.005,.335, iron tube in mesh_1-merged) sweeping
 *  back/up to leather grips centred ON the SEAT grip sockets, so
 *  palm contact is against visible geometry at the new upright
 *  reach. Group origin = steer pivot; updateSteerVisual rotates it
 *  about Y by the same angle steerPoint gives the hands, so grips
 *  and palms stay together at lock. The GLB leather grip mesh
 *  (mesh_1_2, seat_leather, |x| .24-.30 at z.33) is hidden there —
 *  two grip pairs would read as a mistake, not a brace. */
const barSteelMat = new THREE.MeshStandardMaterial({
  color: 0x8a8d90, roughness: .45, metalness: .6 });
function cycleSweptBar(): THREE.Group {
  const s = SEAT.cycle, pv = s.pivot;
  const rel = (pt: [number, number, number]): [number, number, number] =>
    [pt[0] - pv[0], pt[1] - pv[1], pt[2] - pv[2]];
  const steel: [THREE.BufferGeometry, THREE.Matrix4][] = [];
  const leather: [THREE.BufferGeometry, THREE.Matrix4][] = [];
  for (const side of [1, -1]) {
    const a: [number, number, number] = [side * .255, 1.005, .335];
    const b: [number, number, number] = [side * .245, 1.045, .255];
    const g: [number, number, number] =
      side > 0 ? [...s.gripL] : [...s.gripR];
    steel.push(tube(rel(a), rel(b), .011), tube(rel(b), rel(g), .011));
    // Grip cylinder along the sweep direction, centred on socket.
    const dir = new THREE.Vector3(g[0] - b[0], g[1] - b[1], g[2] - b[2])
      .normalize().multiplyScalar(.06);
    leather.push(tube(
      rel([g[0] - dir.x, g[1] - dir.y, g[2] - dir.z]),
      rel([g[0] + dir.x, g[1] + dir.y, g[2] + dir.z]), .017));
  }
  const grp = new THREE.Group();
  grp.add(new THREE.Mesh(mergedGeo(steel), barSteelMat),
          new THREE.Mesh(mergedGeo(leather), saddleMat));
  grp.position.set(...pv);
  grp.traverse(o => { o.castShadow = false; });
  return grp;
}

function ensureContactProps(mesh: THREE.Group, id: VehicleId) {
  if (mesh.userData.contactProps) return;
  if (id === 'pickup' || id === 'truck') {
    const tub = interiorTub(id);
    for (const m of tub) mesh.add(m);
    mesh.userData.contactProps = tub;
  } else if (id === 'tractor') {
    // Lever from the seatbox up to the shift knob point seatedPose
    // lerps the right hand to (-.33,1.50,-.52) (B2: beside the
    // measured seat (0,1.37,-.48), inside arm reach).
    // Drive32 w87: + passenger step plate (top y=.66, x .43..81,
    // z -.36..-.20) for the mudguard passenger: triangle raycast
    // found NO flat board under the old feet (+-.48/.74,.76,-.18 —
    // no surface / buried in the .95 fender slope); the GLB slope
    // under the plate tops at .65, so the plate reads as the step.
    const lever = new THREE.Mesh(mergedGeo([
      part(new THREE.CylinderGeometry(.011, .014, .22, 8),
        -.33, 1.40, -.545, .42),
      part(new THREE.SphereGeometry(.03, 10, 8), -.33, 1.50, -.52),
      part(new THREE.BoxGeometry(.38, .025, .16), .62, .6475, -.28),
      tube([.46, .64, -.28], [.40, .40, -.28], .012),
      tube([.78, .64, -.28], [.72, .42, -.30], .012),
    ]), contactMat);
    mesh.add(lever);
    mesh.userData.contactProps = lever;
  } else if (id === 'cycle') {
    const padGeo = new THREE.BoxGeometry(.10, .018, .18);
    const pads = [new THREE.Mesh(padGeo, contactMat),
                  new THREE.Mesh(padGeo, contactMat)];
    const saddle = new THREE.Mesh(cycleSaddleGeo(), saddleMat); // w85
    saddle.castShadow = false;
    for (const p of [...pads, saddle]) mesh.add(p);
    mesh.userData.contactProps = [...pads, saddle];
    const bar = cycleSweptBar(); // Drive34 upright swept bar
    mesh.add(bar);
    mesh.userData.cycleBar = bar;
    // Drive32 w87: carrier rack + pillion pegs. The GLB has NO
    // carrier platform — triangle raycast at the old socket
    // (0,.78,-.62) hits only the narrow mudguard strip (x~0,
    // top .661), butt floating 11.9cm, feet (+-.18,.30,-.52) over
    // air. Rack slats top y=.679 (seat socket .68), peg tops .30.
    const rack = new THREE.Mesh(mergedGeo([
      ...[-.80, -.71, -.62, -.53, -.44].map(z =>
        part(new THREE.BoxGeometry(.34, .018, .035), 0, .67, z)),
      part(new THREE.BoxGeometry(.03, .018, .42), .155, .67, -.62),
      part(new THREE.BoxGeometry(.03, .018, .42), -.155, .67, -.62),
      tube([.14, .66, -.80], [.04, .35, -.72], .009),
      tube([-.14, .66, -.80], [-.04, .35, -.72], .009),
      tube([.14, .66, -.44], [.04, .55, -.40], .009),
      tube([-.14, .66, -.44], [-.04, .55, -.40], .009),
      part(new THREE.CylinderGeometry(.015, .015, .16, 10),
        .17, .285, -.52, 0, 0, Math.PI / 2),
      part(new THREE.CylinderGeometry(.015, .015, .16, 10),
        -.17, .285, -.52, 0, 0, Math.PI / 2),
    ]), contactMat);
    mesh.add(rack);
  } else if (id === 'scooter') {
    // Drive32 w87: pillion pegs (tops y=.38 at +-.20,-.40). The old
    // foot points were INSIDE the body side panel (raycast surface
    // .647 at x=.20,z=-.40, sole .38 buried 27cm in the flank);
    // no peg geometry existed. Pegs span x .11..29 each side.
    const pegs = new THREE.Mesh(mergedGeo([
      part(new THREE.CylinderGeometry(.015, .015, .18, 10),
        .20, .365, -.40, 0, 0, Math.PI / 2),
      part(new THREE.CylinderGeometry(.015, .015, .18, 10),
        -.20, .365, -.40, 0, 0, Math.PI / 2),
      tube([.13, .36, -.40], [.10, .27, -.33], .010),
      tube([-.13, .36, -.40], [-.10, .27, -.33], .010),
    ]), contactMat);
    mesh.add(pegs);
    mesh.userData.contactProps = pegs;
  }
}

/** Cab visibility (Drive27): assets.ts glass is opacity .42-.55
 *  DoubleSide and the pickup's base colour is near-black, so from
 *  the chase camera the seated hero sat behind two ~50% black veils
 *  (rear window + windshield = ~75% darkening). The PLAYER gaadi
 *  (only mesh updateSteerVisual runs on) gets clear glass: opacity
 *  .20, pale blue-grey. Materials are cloned before mutation (the
 *  fallback cab shares a module material; GLB clones are per-mesh
 *  but cloning keeps that from ever mattering). Runs every call but
 *  only clones once per material — the GLB swaps in after the
 *  fallback, so a one-shot flag would miss the real glass. Truck
 *  glass comes from the B2 GLB surgery (alpha-cut painted windows
 *  + pane prim named 'glass'); without that GLB the truck driver
 *  stays invisible — do not hack depthTest to fake it. */
function ensureCabGlass(mesh: THREE.Group, id: VehicleId) {
  // B2: truck joins once geometry_fix.py adds its 'glass' pane prim
  // (painted windows alpha-cut in the atlas). On an un-fixed truck
  // GLB there is no glass material, so this stays a no-op — the
  // driver-invisible failure then remains visible, not hidden.
  // Drive42 w15: no vehicle whitelist. Cycle/scooter/tractor GLBs
  // have no 'glass' material (verified in shipped GLBs), so this is
  // a no-op on the real models — but their fallback bodies DO have
  // a cab box (assets.ts fallbackGlassMat, now named 'glass'), and
  // the whitelist left the seated hero sealed inside that opaque
  // box until the GLB swapped in (forever on loadError).
  mesh.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!mat.isMeshStandardMaterial || mat.userData.cabGlass) return;
    // Drive43 w03: pane names only ('glass', '*_glass'), not any
    // material containing glass — a 'glass_lamp'/'glass_mirror'
    // on cycle/scooter/tractor must not be cleared to .20.
    if (!/(^|_)glass$/i.test(mat.name)
        || /headlight|lamp|mirror/i.test(mat.name)) return;
    const clear = mat.clone();
    clear.userData.cabGlass = true;
    clear.color.set(0x9fb6bd);
    clear.transparent = true;
    clear.opacity = .20;
    clear.alphaTest = 0;
    clear.depthWrite = false;
    clear.roughness = .08;
    m.material = clear;
    m.castShadow = false;
  });
}

/** Turn every steering visual on the player mesh: GLB steer node
 *  (cycle/scooter, set by assets.ts), auto column pivot, code wheel.
 *  Road-wheel yaw stays in main.ts; cycle/scooter front tyre is a
 *  child of the steer node and is flagged steerByParent there so it
 *  is not yawed twice. */
/** Drive30 W04: swing the GLB driver door (pickup/truck hinge node
 *  from the Blender split). angle rad, 0 = shut. No-op on the
 *  fallback body / open vehicles. */
export function setDoorAngle(mesh: THREE.Group, angle: number) {
  const hinge = mesh.userData.doorHinge as THREE.Object3D | undefined;
  if (hinge) hinge.rotation.y = angle;
}

export function updateSteerVisual(mesh: THREE.Group, id: VehicleId,
                                  wheelDeg: number) {
  const s = SEAT[id], rad = wheelDeg * Math.PI / 180;
  // Drive30 W04: tractor GLB rim on its pivot empty (inside the PI
  // model wrap, so the game pivotAxis maps to (-x,y,-z) in GLB
  // space). Same angle steerPoint gives the hands.
  const rim = mesh.userData.steerRimPivot as THREE.Object3D | undefined;
  if (rim) {
    _a.set(-s.pivotAxis[0], s.pivotAxis[1], -s.pivotAxis[2]).normalize();
    rim.quaternion.setFromAxisAngle(_a, rad * s.steerRatio);
  }
  const node = mesh.userData.steerNode as THREE.Object3D | undefined;
  if (node) node.rotation.y = rad; // inside model PI wrap, matches wheel code
  const pivot = mesh.userData.steerPivot as THREE.Object3D | undefined;
  if (pivot) pivot.rotation.y = rad * s.steerRatio; // auto column axis = local Y
  ensureSteerWheel(mesh, id);
  ensureContactProps(mesh, id); // Drive27 lever/pedals
  if (id === 'cycle') {
    const bar = mesh.userData.cycleBar as THREE.Group | undefined;
    if (bar) bar.rotation.y = rad; // grips ride steerPoint's circle
    const node2 = mesh.userData.steerNode as THREE.Object3D | undefined;
    if (node2 && mesh.userData.cycleBarGlb !== node2) {
      mesh.userData.cycleBarGlb = node2;
      node2.traverse(o => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.name === 'mesh_1_2' &&
            (m.material as THREE.MeshStandardMaterial).name ===
              'seat_leather')
          m.visible = false; // Drive34: grips moved to swept bar
      });
    }
  }
  ensureCabGlass(mesh, id);     // Drive27 see the driver in the cab
  const wheel = mesh.userData.steerWheel as THREE.Group | undefined;
  if (wheel) {
    _a.set(...s.pivotAxis).normalize();
    _q.setFromAxisAngle(_a, rad * s.steerRatio);
    wheel.quaternion.copy(_q).multiply(wheel.userData.baseQ);
  }
}

/** Fill a SeatedPose (world-space targets) for the player vehicle.
 *  Call after mesh pose is set; updates matrixWorld once. crankPhase
 *  (radians, cycle only) and shiftT (0..1 tractor gear-lever reach,
 *  right hand leaves the wheel) are driven by main.ts. */
export function seatedPose(mesh: THREE.Group, id: VehicleId,
    wheelDeg: number, weight: number, headYaw: number, headRoll: number,
    crankPhase: number, shiftT: number, out: SeatedPose): SeatedPose {
  const s = SEAT[id];
  mesh.updateMatrixWorld(true);
  const toWorld = (pt: [number, number, number], dst: THREE.Vector3) =>
    dst.set(...pt).applyMatrix4(mesh.matrixWorld);
  // Hands follow the rotating grips, not the static socket.
  // Drive29 w03 palm law (see PALM): wrist = grip - PALM*fingerDir
  // in vehicle-local axes, fingerDir mirroring assets.ts. Grip
  // points stay the true contact points for contactErr().
  const steerRad = wheelDeg * Math.PI / 180 * s.steerRatio;
  const fdL = fingerDirLocal(!!s.wheel, 1, steerRad, s.pivotAxis,
    new THREE.Vector3());
  const fdR = fingerDirLocal(!!s.wheel, -1, steerRad, s.pivotAxis,
    new THREE.Vector3());
  const pdL = palmDirLocal(!!s.wheel, 1, steerRad, s.pivotAxis,
    new THREE.Vector3()); // S01: palm frame, not clip roll
  const pdR = palmDirLocal(!!s.wheel, -1, steerRad, s.pivotAxis,
    new THREE.Vector3());
  // Drive51 w11 per-grip wrist offset (see PALM_OFF); carried on
  // the pose so assets.ts palmErr measures against the same law.
  let offR = palmWristOffset(id);
  out.palmOffL = palmWristOffset(id);
  const wristOff = (v: THREE.Vector3, fd: THREE.Vector3, off: number) =>
    v.addScaledVector(fd, -off);
  steerPoint(_v, s, s.gripL, wheelDeg);
  out.gripL.copy(_v).applyMatrix4(mesh.matrixWorld);
  out.handL.copy(wristOff(_v, fdL, out.palmOffL))
    .applyMatrix4(mesh.matrixWorld);
  out.fingerL.copy(fdL).transformDirection(mesh.matrixWorld);
  out.palmL.copy(pdL).transformDirection(mesh.matrixWorld);
  steerPoint(_v, s, s.gripR, wheelDeg);
  out.gripR.copy(_v).applyMatrix4(mesh.matrixWorld);
  if (id === 'tractor' && shiftT > 0) {
    // Right hand to the gear lever beside the seat and back.
    // B2 knob (-.33,1.50,-.52): beside measured seat, in reach.
    const k = Math.sin(Math.min(1, shiftT) * Math.PI);
    _v.lerp(new THREE.Vector3(-.33, 1.50, -.52), k);
    out.gripR.copy(_v).applyMatrix4(mesh.matrixWorld);
    fdR.lerp(KNOB_DIR, k).normalize(); // w06: grasp, not rim dir
    pdR.lerp(KNOB_PALM, k).normalize(); // S01: palm over the knob
    offR += (KNOB_PALM_OFF - offR) * k; // w11: knob gap, not rim gap
  }
  out.palmOffR = offR;
  out.handR.copy(wristOff(_v, fdR, offR)).applyMatrix4(mesh.matrixWorld);
  out.fingerR.copy(fdR).transformDirection(mesh.matrixWorld);
  out.palmR.copy(pdR).transformDirection(mesh.matrixWorld);
  if (s.crank) { // feet on the crank circle, opposite phases
    const r = .12, c = s.crank; // Drive25: .17 put bottom pedal past leg reach
    // Drive27: ankle ANKLE_H above the pedal, constant +Y (flat foot
    // does not orbit); pedal pads ride the contact point under it.
    const ly = c[1] + Math.sin(crankPhase) * r, lz = c[2] + Math.cos(crankPhase) * r;
    const ry = c[1] - Math.sin(crankPhase) * r, rz = c[2] - Math.cos(crankPhase) * r;
    // Toe follows the pedal: tilt peaks at front/back of stroke.
    out.footTiltL = Math.cos(crankPhase) * .45;
    out.footTiltR = -Math.cos(crankPhase) * .45;
    toWorld(ankleLocal([c[0] + .16, ly, lz], out.footTiltL), out.footL);
    toWorld(ankleLocal([c[0] - .16, ry, rz], out.footTiltR), out.footR);
    toWorld([c[0] + .16, ly, lz], out.soleL);
    toWorld([c[0] - .16, ry, rz], out.soleR);
    const pads = mesh.userData.contactProps as THREE.Mesh[] | undefined;
    if (Array.isArray(pads)) {
      pads[0].position.set(c[0] + .16, ly - .009, lz + .02);
      pads[1].position.set(c[0] - .16, ry - .009, rz + .02);
    }
  } else { // foot points are contact surfaces, target is ankle
    // B2 sole angle: floorboards flat, pedals toe-up.
    out.footTiltL = out.footTiltR =
      (id === 'scooter' || id === 'auto') ? 0 : .55;
    toWorld(ankleLocal(s.footL, out.footTiltL), out.footL);
    toWorld(ankleLocal(s.footR, out.footTiltR), out.footR);
    toWorld(s.footL, out.soleL);
    toWorld(s.footR, out.soleR);
  }
  out.gripKind = s.wheel ? 'wheel' : 'bar';
  out.steerRad = steerRad;
  // Vehicle axes in world space for spine lean / head / IK poles.
  out.left.set(1, 0, 0).transformDirection(mesh.matrixWorld);
  out.up.set(0, 1, 0).transformDirection(mesh.matrixWorld);
  out.fwd.set(0, 0, 1).transformDirection(mesh.matrixWorld);
  out.weight = weight;
  const lockK = Math.min(1, Math.abs(wheelDeg) / 35);
  // Bar vehicles: lean in + torso yaw at lock or the far hand
  // leaves the grip. Drive25 probe: gain .4 left cycle/scooter/auto
  // far-hand reach 0.58-0.68m at lock (arm 0.544m); bar gain .7
  // (cap .55 rad) + pulled-in grips brings it under the IK clamp.
  // Wheel vehicles keep a smaller gain (wheel rim swing is smaller).
  // Drive32 w44 (v11: tractor 135mm / cycle 27mm at full lock):
  // tractor grips rotate 79deg at lock (ratio 2.2) so it needs
  // bar-vehicle-plus torso gains, not the smallest wheel gains —
  // lean gain .35 (51deg at lock) + yawGain 1.05 (37.8deg twist)
  // puts far reach .525m, lock err 0mm. Ratio cut tested and
  // rejected: 1.6/yaw.7 still 21.8mm and rim under-rotates.
  // Cycle: lean is the lever (yaw >.85 hurts, far shoulder rolls
  // off the grip axis); lean gain .46 (77.9deg at lock, lock-only
  // via lockK) -> worst 4.7mm over crank 8 x phase reps.
  // Drive33 cycle-pose: w44's .46 was calibrated at lean .90/grips
  // +-.23; w08 (lean .94, grips +-.19) + w85 (lean 1.00, seat back
  // to -.27) then stacked more reach margin on top, so lock lean
  // compounded to 1.46rad/83.7deg — torso near-horizontal, head
  // pitched at the front wheel, kurta hem lifted off the saddle
  // rear (contact 0mm, pose a tuck). Rebalance: gain .16 (lock
  // lean 1.16rad/66.5deg) + hips slide 4.5cm toward the saddle
  // nose at lock (what a rider does in a tight turn; butt centroid
  // stays over the w85 prop's wide rear, pelvis height unchanged,
  // so no hover) + neck counter-pitch in assets.ts. Probe
  // (drive33/cycle-pose): lock/straight contact err 0mm dense
  // steer x crank 8, elbows ~145-151deg at lock.
  // Drive34: cycle gain .16->.05 on the upright base .55 — lock
  // lean .60rad/34.4deg (was 1.16/66.5); swept grips + 3cm hip
  // slide carry lock reach, contact 0mm (probe).
  const leanGain = id === 'tractor' ? .35 : id === 'cycle' ? .05
    : s.wheel ? .08 : .30;
  out.lean = s.lean + leanGain * lockK;
  const yawGain = id === 'tractor' ? 1.05 : s.wheel ? .45 : .85,
    yawCap = id === 'tractor' ? .7 : s.wheel ? .4 : .65;
  out.torsoYaw = Math.max(-yawCap, Math.min(yawCap,
    wheelDeg * Math.PI / 180 * yawGain));
  out.headYaw = headYaw; out.headRoll = headRoll;
  // Cycle-only pose fields (assets.ts applySeated); zero elsewhere
  // so a reused pose never carries them into another vehicle.
  out.hipsFwd = id === 'cycle' ? .03 * lockK : 0; // Drive34 (was .045)
  out.headPitch = id === 'cycle' ? -.45 * out.lean : 0;
  return out;
}

/** Hero group local position when seated (parent = vehicle mesh):
 *  group origin sits hips-rest-height below the pelvis, pelvis
 *  0.09m above the seat surface. */
export function seatLocalPos(id: VehicleId, out: THREE.Vector3) {
  const s = SEAT[id];
  return out.set(s.seat[0], s.seat[1] + .09 - .886, s.seat[2]);
}

// ── Drive28 B32 (L5 Task 5): passenger seat registry v1 ──────────
// Data + proof poses only, no new gameplay (L5). Supersedes the
// B45 one-seat-per-vehicle stub in world/seats.ts PASSENGER_SEATS
// (no feet/grips/facing, no auto bench x2 / pickup bed x2): the
// integrator should delete that stub or re-export this table, not
// keep two truths. Drive32 v06: stub DELETED, this table is the one
// truth; occupancy = seats.ts PassengerRegistry (main.ts injects ids),
// proof staging = ?passenger=1 (hero rides first seat, screenshot gate). Coordinates are [proposed] from the SEAT driver
// table geometry above (same game-local frame: forward +Z, left
// +X) and MUST pass the seated screenshot gate (side+rear, butt
// contact <=2cm, feet planted) before any passenger ships — the
// GLB anchors are partly wrong (header), so these are sockets to
// verify, not measured facts. Hands default to knees/waist/rail
// points inside the 0.544m arm reach from the seated shoulder.
export type PassengerSeatType = 'pillion' | 'carrier' | 'bench'
  | 'bed' | 'mudguard' | 'cab';
export interface PassengerSeat {
  id: string;
  type: PassengerSeatType;
  /** Seat surface centre (pelvis sits +0.09, seatLocalPos law). */
  pos: [number, number, number];
  /** Facing yaw, game heading convention (0 = forward +Z). */
  facing: number;
  /** Seat surface height = pos[1]; kept explicit for registry UIs. */
  height: number;
  footL: [number, number, number]; // contact surfaces, ankle +ANKLE_H
  footR: [number, number, number];
  handL: [number, number, number]; // wrist targets (knees/waist/rail)
  handR: [number, number, number];
  lean: number;
}
const P = (id: string, type: PassengerSeatType,
  pos: [number, number, number], footL: [number, number, number],
  footR: [number, number, number], handL: [number, number, number],
  handR: [number, number, number], lean = .12): PassengerSeat =>
  ({ id, type, pos, facing: 0, height: pos[1], footL, footR, handL, handR, lean });

export const PASSENGER_SEATS: Record<VehicleId, PassengerSeat[]> = {
  // Drive32 w87 surface fix (per w42 GLB audit, re-measured by
  // TRIANGLE raycast — w42 sampled vertices only, which inverted
  // two verdicts: the auto bench face and pickup bed rail span
  // their sockets with no vertex inside r, so "no surface" /
  // "+8.2cm float" were really butt buried 11cm / 3.5cm in real
  // geometry). Every socket below now sits on a measured surface
  // (PASSENGER_SURFACES, gated <=2cm in seated.test.ts): GLB ray
  // top, code prop top (rack/pegs/step, ensureContactProps), or
  // interior-tub cushion/pan. Screenshot gate still owed.
  cycle: [P('cycle-carrier', 'carrier', [0, .68, -.62],
    [.18, .30, -.52], [-.18, .30, -.52], [.16, .90, -.40], [-.16, .90, -.40], .14)],
  // Saddle ray top .889 at z-.58 (w42 vertex .917 was the rear
  // hump at z<-.7); seat .89 = +1mm. Feet on code pegs (above).
  scooter: [P('scooter-pillion', 'pillion', [0, .89, -.58],
    [.20, .38, -.40], [-.20, .38, -.40], [.20, 1.07, -.28], [-.20, 1.07, -.28], .30)],
  // Mudguard crest is at z~-.74 (ray 1.168 at x.62), NOT z-.55
  // where the old socket hung over the arch cutout (ray: ground
  // .13). Feet on the code step plate top .66.
  tractor: [P('tractor-mudguard-l', 'mudguard', [.62, 1.17, -.74],
    [.52, .66, -.28], [.72, .66, -.28], [.80, 1.41, -.52], [.46, 1.41, -.52], .12)],
  auto: [
    // Bench cushion plateau ray .808, z -.87..-.43, x +-.52; the
    // old socket (.68,-.45) was buried 11cm inside its front lip.
    // Seat .80 = 8mm compression. Floor ray .307 outer / .285
    // inner at z-.05 (sloped pan), foot y follows the slope.
    P('auto-bench-l', 'bench', [.32, .80, -.62],
      [.46, .30, -.05], [.18, .29, -.05], [.46, 1.06, -.40], [.18, 1.06, -.40]),
    P('auto-bench-r', 'bench', [-.32, .80, -.62],
      [-.18, .29, -.05], [-.46, .30, -.05], [-.18, 1.06, -.40], [-.46, 1.06, -.40]),
  ],
  pickup: [
    // Cab passenger mirrors driver contact geometry — cushion top
    // .64, floor pan .46; w87 tub recentring (above) puts both
    // under x=.38 / feet x=.52,.24 instead of off the edge.
    P('pickup-cab', 'cab', [.38, .64, .15],
      [.52, .46, .42], [.24, .46, .42], [.52, .92, .36], [.24, .92, .36], .10),
    // Bed rail top ray .987 at x.58 (rail x .50..68, floor .701);
    // old socket .95 was 3.7cm INSIDE the rail, feet .78 dangling
    // 7.9cm over the floor with the outer foot in the wall slope.
    // Perch on the rail, feet inboard on the bed floor.
    P('pickup-bed-l', 'bed', [.58, .985, -1.55],
      [.44, .70, -1.15], [.28, .70, -1.15], [.72, 1.24, -1.34], [.44, 1.24, -1.34], .08),
    P('pickup-bed-r', 'bed', [-.58, .985, -1.55],
      [-.28, .70, -1.15], [-.44, .70, -1.15], [-.44, 1.24, -1.34], [-.72, 1.24, -1.34], .08),
  ],
  truck: [P('truck-cab', 'cab', [.45, 1.12, 1.54],
    [.62, .62, 1.86], [.28, .62, 1.86], [.62, 1.38, 1.76], [.28, 1.38, 1.76], .10)],
};

/** Drive32 w33 proof staging resolver for ?passenger=<value> (w32
 *  report defects 1-2: ?passenger=1 only ever reached the current
 *  vehicle's first seat — pickup-cab on a fresh boot — so 8 of 9 B32
 *  seats, incl. auto-bench-r / pickup-bed-l / pickup-bed-r, had no
 *  screenshot route). Pure: main.ts does the vehicle swap + claim.
 *  - '' / '1' / 'true'  legacy: first seat of the current vehicle
 *  - a VehicleId        that vehicle, its first passenger seat
 *  - a seatId           that exact seat, vehicle inferred
 *  - anything else      null: stage nothing, never invent a seat
 *  Case/space-insensitive; seat ids win over vehicle ids (no overlap
 *  today, but exactness first if the table grows). */
export function resolvePassengerStaging(
    value: string | null, current: VehicleId):
    { vehicle: VehicleId; seatId: string } | null {
  const q = (value ?? '').trim().toLowerCase();
  if (q === '' || q === '1' || q === 'true')
    return { vehicle: current, seatId: PASSENGER_SEATS[current][0].id };
  for (const [vehicle, seats] of Object.entries(PASSENGER_SEATS))
    for (const s of seats)
      if (s.id === q) return { vehicle: vehicle as VehicleId, seatId: s.id };
  if (q in PASSENGER_SEATS) {
    const vehicle = q as VehicleId;
    return { vehicle, seatId: PASSENGER_SEATS[vehicle][0].id };
  }
  return null;
}

/** Drive32 v06 registry audit: every passenger seat reach-checked the
 *  same way playerSitPose is — hip(+-.10 lat, pelvis-.02)->ankle
 *  (contact+ANKLE_H) <= leg .776, shoulder(+-.18, surface+.62, lean
 *  shift +.06 fwd)->hand <= arm .544. Returns violations, [] = clean.
 *  Pure table math; seated.test.ts gates it. Screenshot gate still owed
 *  for surface existence (butt/feet on real geometry). */
export function passengerReachErrors(): string[] {
  const out: string[] = [];
  const d3 = (a: number[], b: number[]) =>
    Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  for (const seats of Object.values(PASSENGER_SEATS))
    for (const s of seats) {
      const pelvis = [s.pos[0], s.pos[1] + .09, s.pos[2]];
      const legs: [string, number[], number][] = [
        ['L', s.footL, .10], ['R', s.footR, -.10]];
      for (const [side, f, lat] of legs) {
        const d = d3([pelvis[0] + lat, pelvis[1] - .02, pelvis[2]],
          [f[0], f[1] + ANKLE_H, f[2]]);
        if (d > .776) out.push(`${s.id} leg${side} ${d.toFixed(3)}>.776`);
      }
      const arms: [string, number[], number][] = [
        ['L', s.handL, .18], ['R', s.handR, -.18]];
      for (const [side, h, lat] of arms) {
        const d = d3([s.pos[0] + lat, s.pos[1] + .62, s.pos[2] + .06], h);
        if (d > .544) out.push(`${s.id} arm${side} ${d.toFixed(3)}>.544`);
      }
      if (s.height !== s.pos[1]) out.push(`${s.id} height!=pos[1]`);
    }
  return out;
}

/** Drive32 w87: measured surface height under each passenger
 *  socket (butt / footL / footR), game-local Y at the socket x/z.
 *  'glb' = triangle raycast top of the shipped GLB (model
 *  rotation.y=PI; audit script + measured table in the w87
 *  report), 'prop' = code contact-prop top in ensureContactProps,
 *  'tub' = interiorTub cushion/pan top. This is the contract the
 *  screenshot gate checks visually; passengerSurfaceErrors locks
 *  socket-vs-surface so a future socket edit cannot silently
 *  re-float a butt. If a GLB is re-exported, re-raycast and update
 *  these numbers — do not move sockets to match stale surfaces. */
export const PASSENGER_SURFACES: Record<string,
    { butt: number; footL: number; footR: number; src: string }> = {
  'cycle-carrier': { butt: .679, footL: .300, footR: .300, src: 'prop rack/pegs' },
  'scooter-pillion': { butt: .889, footL: .380, footR: .380, src: 'glb saddle/prop pegs' },
  'tractor-mudguard-l': { butt: 1.168, footL: .660, footR: .660, src: 'glb mudguard/prop step' },
  'auto-bench-l': { butt: .808, footL: .307, footR: .285, src: 'glb bench/floor' },
  'auto-bench-r': { butt: .808, footL: .285, footR: .307, src: 'glb bench/floor' },
  'pickup-cab': { butt: .640, footL: .460, footR: .460, src: 'tub cushion/pan' },
  'pickup-bed-l': { butt: .987, footL: .701, footR: .701, src: 'glb rail/floor' },
  'pickup-bed-r': { butt: .987, footL: .701, footR: .701, src: 'glb rail/floor' },
  'truck-cab': { butt: 1.120, footL: .620, footR: .620, src: 'tub cushion/pan' },
};

/** Butt/feet gap gate: |socket - measured surface| <= 2cm on all
 *  9 seats (negative = cushion compression / slight bury). Also
 *  cab coverage: cushion+pan half-widths (interiorTub cx=0) must
 *  cover driver and passenger butt/feet x with >=5cm to spare. */
export function passengerSurfaceErrors(): string[] {
  const out: string[] = [];
  for (const seats of Object.values(PASSENGER_SEATS))
    for (const s of seats) {
      const m = PASSENGER_SURFACES[s.id];
      if (!m) { out.push(`${s.id} no measured surface`); continue; }
      const gaps: [string, number][] = [
        ['butt', s.pos[1] - m.butt],
        ['footL', s.footL[1] - m.footL],
        ['footR', s.footR[1] - m.footR]];
      for (const [k, g] of gaps)
        if (Math.abs(g) > .02)
          out.push(`${s.id} ${k} gap ${(g * 100).toFixed(1)}cm`);
    }
  const tub: [VehicleId, number, number][] = [
    ['pickup', 1.30 / 2, (1.30 + .25) / 2],
    ['truck', 1.55 / 2, (1.55 + .25) / 2]];
  for (const [id, cushionHalf, panHalf] of tub) {
    const pax = PASSENGER_SEATS[id][0];
    for (const [who, x] of [['driver', SEAT[id].seat[0]],
                            ['passenger', pax.pos[0]]] as const)
      if (Math.abs(x) + .05 > cushionHalf)
        out.push(`${id} ${who} butt x${x} off cushion`);
    for (const [who, x] of [['driver', SEAT[id].footL[0]],
                            ['passenger', pax.footL[0]]] as const)
      if (Math.abs(x) + .05 > panHalf)
        out.push(`${id} ${who} foot x${x} off pan`);
  }
  return out;
}

/** Passenger group local position (parent = vehicle mesh), same
 *  pelvis law as seatLocalPos: origin .886 below pelvis, pelvis
 *  .09 above the seat surface. Butt contact by construction;
 *  screenshot gate still has to prove the surface is really there. */
export function passengerLocalPos(seat: PassengerSeat, out: THREE.Vector3) {
  return out.set(seat.pos[0], seat.pos[1] + .09 - .886, seat.pos[2]);
}

/** Fill a SeatedPose for a passenger (world-space targets), so the
 *  existing assets.ts applySeated IK path poses NPC/hero passengers
 *  with no new IK code. Call after mesh pose is set. */
export function passengerPose(mesh: THREE.Group, seat: PassengerSeat,
    weight: number, out: SeatedPose): SeatedPose {
  mesh.updateMatrixWorld(true);
  const toWorld = (pt: [number, number, number], dst: THREE.Vector3) =>
    dst.set(...pt).applyMatrix4(mesh.matrixWorld);
  toWorld(seat.handL, out.handL); toWorld(seat.handR, out.handR);
  toWorld([seat.footL[0], seat.footL[1] + ANKLE_H, seat.footL[2]], out.footL);
  toWorld([seat.footR[0], seat.footR[1] + ANKLE_H, seat.footR[2]], out.footR);
  // Drive32 w08: contact-truth fields were left stale from the
  // previous driver pose, so contactErr() measured passengers
  // against the driver's grips/soles. Hand targets are wrist
  // targets (knees/rail): grip = wrist + PALM along the bar
  // finger direction, sole = foot contact surface, flat tilt.
  out.palmOffL = out.palmOffR = PALM; // w11: no stale driver offset
  const fd = fingerDirLocal(false, 1, 0, [0, 1, 0], _a);
  out.gripL.copy(out.handL).addScaledVector(
    _v.copy(fd).applyQuaternion(mesh.getWorldQuaternion(_q)), PALM);
  out.gripR.copy(out.handR).addScaledVector(
    _v.copy(fingerDirLocal(false, -1, 0, [0, 1, 0], _a))
      .applyQuaternion(mesh.getWorldQuaternion(_q)), PALM);
  out.fingerL.copy(fd).transformDirection(mesh.matrixWorld);
  out.fingerR.copy(fingerDirLocal(false, -1, 0, [0, 1, 0], _a))
    .transformDirection(mesh.matrixWorld);
  // S01: palms down on knees/rail, never stale driver palm frame.
  out.palmL.copy(palmDirLocal(false, 1, 0, [0, 1, 0], _a))
    .transformDirection(mesh.matrixWorld);
  out.palmR.copy(palmDirLocal(false, -1, 0, [0, 1, 0], _a))
    .transformDirection(mesh.matrixWorld);
  toWorld(seat.footL, out.soleL); toWorld(seat.footR, out.soleR);
  out.gripKind = 'bar'; out.steerRad = 0;
  out.footTiltL = out.footTiltR = 0;
  out.left.set(1, 0, 0).transformDirection(mesh.matrixWorld);
  out.up.set(0, 1, 0).transformDirection(mesh.matrixWorld);
  out.fwd.set(0, 0, 1).transformDirection(mesh.matrixWorld);
  out.weight = weight; out.lean = seat.lean; out.torsoYaw = 0;
  out.headYaw = 0; out.headRoll = 0;
  out.hipsFwd = 0; out.headPitch = 0; // Drive33: no stale cycle pose
  return out;
}

// ── Drive28 B32: seated screenshot matrix (L5 Task 5) ────────────
// The evidence contract as data for the screenshot harness: every
// vehicle x side+rear x straight+full-lock, worst frame first.
// Acceptance: IK offset <1.5cm hands/feet (v2; seated header target
// <5mm), butt-on-seat gap <=2cm [proposed], head clearance >=5cm
// in pickup/truck cabs [proposed], enter/exit 0.85-1.35s (SEAT
// entryDur). Passenger proof poses: one side shot per registry
// seat, butt <=2cm, feet planted. NOT Chrome-verified by B32.
export interface SeatedMatrixShot {
  vehicle: VehicleId; view: 'side' | 'rear';
  steer: 'straight' | 'full-lock'; entryDur: number;
  ikMaxM: number; buttGapMaxM: number; headClearMinM: number | null;
}
export const SEATED_MATRIX: SeatedMatrixShot[] =
  (Object.keys(SEAT) as VehicleId[]).flatMap(vehicle =>
    (['side', 'rear'] as const).flatMap(view =>
      (['straight', 'full-lock'] as const).map(steer => ({
        vehicle, view, steer, entryDur: SEAT[vehicle].entryDur,
        ikMaxM: .015, buttGapMaxM: .02,
        headClearMinM: vehicle === 'pickup' || vehicle === 'truck' ? .05 : null,
      }))));
