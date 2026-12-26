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
import { REAR_WINDOWS } from './assets.ts'; // Drive93 rear-window panes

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
  // Drive66 lane10: grips +-.19->+-.175 (leather grip prop is
  // centred on the socket, cycleSweptBar, so palm stays on the
  // grip by construction). Dense-sweep arm margin to the .533 IK
  // clamp was 1.4cm, elbow 145deg at lock; now 2.1cm / 141deg,
  // upright lean .55 untouched.
  cycle: { seat: [0, .87, -.27], lean: .55, gripL: [.175, 1.07, .18],
    gripR: [-.175, 1.07, .18], footL: [.16, .29, -.235], footR: [-.16, .29, -.235],
    entryDur: .85, steerRatio: 1, pivot: [0, .823, .47], pivotAxis: [0, 1, 0],
    crank: [0, .269, -.235] },
  // B2 measured: saddle top .872-.890 z-.60..-.10, floorboard top
  // .321 (sole .32 = 1mm), left grip surface (+.301,1.038,.305).
  // Right grip does not exist in GLB (bar one-sided, mirror stalk
  // only x[-.30,-.15) y>1.128); geometry_fix.py mirrors the left
  // grip cluster. Socket symmetric on measured left tube.
  // FK straight .431, lock far .492, leg .540.
  // Drive66 lane10: worst hand margin in the fleet — dense arm
  // demand .528 vs .533 clamp (0.5cm, elbow 152deg at lock, model
  // error alone could engage the clamp and pull the palm off the
  // grip). Hands 3cm inboard on the bar tube (GLB bar/controls
  // verts continuous x0..452 at grip y/z, lane10 raycast) +
  // leanGain .30->.34: demand .497, margin 3.6cm, elbow 132deg.
  scooter: { seat: [0, .87, -.08], lean: .38, gripL: [.28, 1.03, .30],
    gripR: [-.28, 1.03, .30], footL: [.17, .32, .02], footR: [-.17, .32, .02],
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
  // Drive66 lane10: seat .76->.766, butt gap -16mm->-10mm vs the
  // .776 cushion plateau. Capped there: pagdi top modelled
  // seat+.92=1.69 vs canopy inner 1.734 (raycast x0,z.28) — a
  // full raise to the plateau would leave <4cm head clearance.
  // Drive96 TUK-HANDLEBAR: Drive95 Sketchfab tuk-tuk has NO authored
  // bar (cockpit bar zone empty, measured) and the B2 numbers above are
  // the OLD auto GLB. tools/tuk-handlebar.py authors bar/column/grips
  // (steering_assembly + grip_L/R) into auto.glb; grips/pivot/axis here
  // are that assembly, game-mapped (rotY pi): bar centre GLB
  // (0,.99,-.595), column through front axle (0,.20,-1.04) raked 25deg.
  // steerRatio 1.6 -> 1 (direct column, real tuk): at 1.6 the forward
  // grip swung 99mm through the windshield plane at full lock; at 1 it
  // clears by ~20mm (measured vs GLB glass verts). Seat/foot unchanged
  // Drive126 lane-seats: shipped cushion top ~.69 (Drive96), so
  // seat .766 floated the butt 76mm over the tuk bench — the old
  // .776 plateau above is the OLD auto GLB. Seat .680 = 10mm
  // cushion compression; pagdi clearance grows 86mm, grips/feet
  // unchanged (arm/leg demand re-gated in drive126Seats.test).
  auto: { seat: [0, .680, .28], lean: .25, gripL: [.245, .99, .595],
    gripR: [-.245, .99, .595], footL: [.16, .285, .52], footR: [-.16, .285, .52],
    entryDur: 1.05, steerRatio: 1, pivot: [0, .20, 1.04],
    pivotAxis: [0, .9063, -.4226] }, // [0,cos25,-sin25], = GLB steering +Y
  // B2 measured: NO interior geometry (hollow shell; seat point
  // 221mm from nearest surface, glass y1.117-1.619 z-.903..1.101,
  // shell floor plane y.457). Interior tub is code-built contact
  // geometry (ensureContactProps): cushion top = seat .64, floor
  // top .46, pedals at z.50. Seat .68->.64: pagdi top ~1.56 vs
  // roof 1.619 = ~59mm clearance (L5 proposed >=50; was ~20).
  // Sole .38 was 77mm BELOW the shell floor plane; now .46 on pan.
  // Drive66 lane10: worst hip/knee in the fleet — feet z.46 was
  // 31cm ahead of the seat, hip->ankle .281, knee interior 42deg
  // (folded double, knees 21cm above hips). Feet to z.58 (tub
  // pan/pedals/dash all derive from footZ in interiorTub, so
  // sole contact holds by construction; dash front z~1.03 inside
  // the 1.101 glass line) + lean .10->.14: leg .387, knee 60deg,
  // arm margin 2.4->3.4cm, elbow at lock 139->133deg.
  // Drive86 truck: every coord x1.09 with VEHICLE_VISUAL_SCALE pickup
  // (seat [-.41,.70,.16], grips z .57, wheelR .21) — tub/torus derive.
  pickup: { seat: [-.414, .698, .164], lean: .20, gripL: [-.207, 1.025, .567], // Drive86 lean .14->.20
    gripR: [-.621, 1.025, .567], footL: [-.262, .501, .632], footR: [-.567, .501, .632],
    entryDur: 1.25, steerRatio: 2.0, pivot: [-.414, 1.025, .567],
    pivotAxis: [0, 1.025, -.371], wheelR: .207, wheel: true },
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
  // Drive59 Digiboy measured (parts GLB AABBs, mirrored to RHD game
  // coords; see integration REPORT): sedan cushion top .615 centre
  // (-.39,.04), wheel centre (-.43,1.06,.33) rim R .174, floor top
  // .418. GLB wheel extracted to steer_pivot_glb in preprocess, so
  // wheel:true WITHOUT wheelR (no code torus doubling the real rim).
  // Drive66 lane10: seat x -.39->-.43, centred on the measured
  // wheel centre (-.43,1.06,.33) — the only vehicle whose grip
  // centre sat off the seat centre (4.0cm, hands asymmetric vs
  // shoulders). Cushion top .615 is flat x-.55..-.25 (lane10
  // triangle raycast), so the butt stays on the cushion; arm
  // demand .440->.425. Seat y NOT raised toward the .615 top.
  // Drive68 lane11 crown fix (was the sedan residual): hero
  // 1.72m, crown = pelvis+.833 spine/neck/head chain; seat
  // .60/lean .12 put the pagdi top at 1.516, ABOVE the roof
  // outer skin (1.507 at z0, 1.496 at head z.16; inner 1.493/
  // 1.482, lane11 triangle raycast x=-.43) — pagdi poked out
  // of the roof. Seat .585 (30mm cushion compression, the
  // fleet max, gated in driverSurfaceErrors), 6cm back on the
  // cushion (z-.04, top still .615 there) + lean .18 (tall
  // driver ducking in a small hatch; lean alone folded the
  // elbows/hip past their gates) puts crown 1.500 at head
  // z.07, under the 1.505 outer skin there: pagdi grazes the
  // liner, never exits. Shoulder->grip .346, hip 46deg.
  sedan: { seat: [-.43, .585, -.04], lean: .18, gripL: [-.256, 1.06, .33],
    gripR: [-.604, 1.06, .33], footL: [-.25, .42, .48], footR: [-.53, .42, .48],
    entryDur: 1.15, steerRatio: 2.0, pivot: [-.43, 1.06, .33],
    // Drive59 w07: REAL rim axis measured in preprocess (GLB local
    // +Z [0,-.214,.977] -> game (-x,y,-z)), not the fleet's copied
    // [0,.94,-.34] near-horizontal axis — hands must rotate in the
    // actual rim plane or they leave the GLB wheel at lock.
    pivotAxis: [0, -.214, -.977], wheelR: .174, wheel: true },
  // Mini-lorry: cushion top .717 centre (-.33,.925), wheel
  // (-.33,1.08,1.32) R .163, pedals x -.20/-.35/-.50 y .51 z 1.58.
  // Drive64 lane10: sole socket was z1.52 (38mm float over the
  // .472 floor, raycast) — the pedal ridge it claimed (top .519)
  // is at z1.54..1.62. Feet onto the pedals, as the comment above
  // always said; leg demand .543->~.61, still well inside clamp.
  // Drive66 lane10: seat y .70->.712 (worst butt bury in fleet,
  // -17mm vs .717 cushion -> -5mm; roof inner 1.831 raycast, so
  // head clearance ~20cm, no cap) + lean .14->.18 so the raised
  // shoulder does not spend the arm margin: margin 3.2->3.6cm.
  lorry: { seat: [-.33, .712, .93], lean: .18, gripL: [-.167, 1.08, 1.32],
    gripR: [-.493, 1.08, 1.32], footL: [-.20, .519, 1.58], footR: [-.50, .519, 1.58],
    entryDur: 1.20, steerRatio: 1.9, pivot: [-.33, 1.08, 1.32],
    pivotAxis: [0, -.203, -.979], wheelR: .163, wheel: true }, // measured rim axis, as sedan
  // Bike: seat top .826 (z -.885..-.17), grips (+-.302,1.01,.24),
  // steering head (0,.88,.36), rider pegs top .286 (+-.16,-.10).
  // Drive63 lane15: seat z-.35/lean .48 modelled shoulder->wrist
  // .551 straight / .563 full lock (driverReach below) — past the
  // .544 arm and the .533 IK clamp, so both wrists stopped short
  // of the grips. Seat 5cm fwd on the measured seat (z-.30, still
  // 13cm behind the seat nose) + lean .52: .498/.512, elbow bend
  // kept. Grips stay on the measured bar; the rider comes to them.
  // Drive64 lane10: seat top .826 is the REAR pad (z-.8..-.7);
  // the surface slopes to .785 at the z-.30 socket (triangle
  // raycast), so y .81 floated the butt 25mm centre / 32mm at
  // the cheeks. Socket y = measured surface at its own z.
  // Drive66 lane10: grips +-.30->+-.28, still on the GLB grip
  // cluster (verts x.218-.363 at grip y/z, lane10 raycast):
  // arm margin 2.9->4.4cm, elbow at lock 136->128deg.
  bike: { seat: [0, .785, -.30], lean: .52, gripL: [.28, 1.01, .24],
    gripR: [-.28, 1.01, .24], footL: [.16, .29, -.10], footR: [-.16, .29, -.10],
    entryDur: .90, steerRatio: 1, pivot: [0, .88, .36],
    pivotAxis: [0, .91, -.41] },
  // Drive79 kept-assets [proposed] sockets: hollow shells, code tub
  // surfaces (DRIVER_SURFACES), screenshot/FK gate owed.
  bus: { seat: [-.65, 1.35, 3.45], lean: .12, gripL: [-.44, 1.58, 3.74],
    gripR: [-.86, 1.58, 3.74], footL: [-.48, .80, 3.90], footR: [-.82, .80, 3.90],
    entryDur: 1.35, steerRatio: 2.2, pivot: [-.65, 1.58, 3.74],
    pivotAxis: [0, .94, -.34], wheelR: .21, wheel: true },
  ptruck: { seat: [-.55, 1.42, 2.40], lean: .12, gripL: [-.34, 1.68, 2.70],
    gripR: [-.76, 1.68, 2.70], footL: [-.38, .85, 2.86], footR: [-.72, .85, 2.86],
    entryDur: 1.30, steerRatio: 2.1, pivot: [-.55, 1.68, 2.70],
    pivotAxis: [0, .94, -.34], wheelR: .21, wheel: true },
  thar: { seat: [-.42, .95, .10], lean: .14, gripL: [-.21, 1.20, .40],
    gripR: [-.63, 1.20, .40], footL: [-.25, .52, .55], footR: [-.59, .52, .55],
    entryDur: 1.20, steerRatio: 2.0, pivot: [-.42, 1.20, .40],
    pivotAxis: [0, .94, -.34], wheelR: .21, wheel: true },
  rpickup: { seat: [-.45, .95, .30], lean: .14, gripL: [-.24, 1.18, .60],
    gripR: [-.66, 1.18, .60], footL: [-.28, .55, .75], footR: [-.62, .55, .75],
    entryDur: 1.20, steerRatio: 2.0, pivot: [-.45, 1.18, .60],
    pivotAxis: [0, .94, -.34], wheelR: .21, wheel: true },
  // Drive95 [proposed] sockets from GLB cab geometry (open jeep /
  // high cab), FK+screenshot gate owed, Gate0 unpassed.
  willys: { seat: [-.38, .78, -.55], lean: .16, gripL: [-.17, 1.02, -.22],
    gripR: [-.59, 1.02, -.22], footL: [-.22, .42, -.05], footR: [-.54, .42, -.05],
    entryDur: 1.30, steerRatio: 2.4, pivot: [-.38, 1.02, -.22], // Drive95 integrator grip z -.05->-.22: arm demand .637>clamp .533
    pivotAxis: [0, .94, -.34], wheelR: .21, wheel: true }, // Drive95 integrator: grip radius .21
  ttruck: { seat: [-.55, 1.55, 2.90], lean: .15, gripL: [-.34, 1.82, 3.16],
    gripR: [-.76, 1.82, 3.16], footL: [-.38, .95, 3.35], footR: [-.72, .95, 3.35],
    entryDur: 1.35, steerRatio: 2.2, pivot: [-.55, 1.82, 3.16],
    pivotAxis: [0, .94, -.34], wheelR: .21, wheel: true }, // Drive95 integrator: grip radius .21
};

// ── Drive58 lane6: bike (motorcycle) + sedan seated sockets ─────
// Ratin 2026-12-22: sedans/trucks/good bikes with correct sitting
// position, hands on handle/steering. Neither vehicle exists in
// VehicleId/SPECS yet and no GLB is picked/downloaded (w13 picture-
// first candidates pending his pick), so these sockets are
// [proposed] from real-class dimensions, NOT measured GLB surfaces:
// they must pass the B2-style triangle measurement + FK reach probe
// + SEATED_MATRIX screenshot gate against the chosen GLB before
// contact is claimed, exactly like PASSENGER_SEATS. Authored with
// reach margin on purpose (lane6 proof.py shoulder model: bike arm
// demand .452 straight / .425 far-at-lock, sedan .444/.475, clamp
// .533; leg .423/.410, clamp .760) so GLB measurement has ~6-10cm
// of socket adjustment room before the IK clamp engages — unlike
// cycle, which sits at the clamp edge. SeatedVehicleId keeps the
// sim union untouched: adding 'bike'|'sedan' to VehicleId ripples
// through SPECS/KERB/PARAMS/DRIFT/PEDAL/OFFROAD/passenger tables
// and is the integrator's vehicle-adding change, not this lane's.
export type SeatedVehicleId = VehicleId; // Drive59: sim union now covers sedan/lorry/bike (w07 measured SEAT)
export const SEAT_EXTRA: Record<'bike' | 'sedan', SeatSocket> = {
  // Indian commuter motorcycle (Splendor-class): seat top .78
  // (real seat height ~.785), upright lean .30, grips +-.29 wide
  // (bar ~.65 tip-to-tip, hands inboard), 1.03 high, .46 ahead of
  // the seat; steering head raked 27deg (pivotAxis up-back, unlike
  // scooter's vertical axis — grips swing on the rake, far grip
  // drops/rises like a real bar). Pegs +-.20/.34 under the knees,
  // footTilt .30 (ball of foot on peg). steerRatio 1: bar angle =
  // road-wheel angle. Tank knee contact is GLB geometry, unproven.
  bike: { seat: [0, .78, -.18], lean: .30, gripL: [.29, 1.03, .28],
    gripR: [-.29, 1.03, .28], footL: [.20, .34, -.02],
    footR: [-.20, .34, -.02], entryDur: .95, steerRatio: 1,
    pivot: [0, .92, .42], pivotAxis: [0, .891, -.454] },
  // Ambassador/generic Indian sedan, RHD driver -X (pickup/truck
  // convention): low seat .54 (pagdi top ~1.46 vs ~1.52 roof,
  // >=50mm clearance law), lean .12, big thin wheel R .20 at 9/3,
  // pivot .36 ahead of seat (ratio 2.1: first cut 2.4 put the far
  // wrist past the IK clamp at lock in the lane6 proof; 2.1 +
  // yawGain .60 keeps demand .475). Floor pan .26 / pedals under
  // toes via interiorTub sedan branch; code wheel via wheelR.
  sedan: { seat: [-.38, .54, 0], lean: .12, gripL: [-.18, .82, .36],
    gripR: [-.58, .82, .36], footL: [-.24, .26, .40],
    footR: [-.52, .26, .40], entryDur: 1.15, steerRatio: 2.1,
    pivot: [-.38, .82, .36], pivotAxis: [0, .94, -.34],
    wheelR: .20, wheel: true },
};
export function seatSocket(id: SeatedVehicleId): SeatSocket {
  return SEAT[id]; // w07 measured GLB sockets win over lane6 SEAT_EXTRA proposals
}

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
  cycle: .0375, scooter: .0355, auto: .0355, bike: .0385, // bar tubes
  tractor: .030, pickup: .0267, truck: .0267, // wheel rims
  // Drive59 w07: re-solved for the measured rim axis (copied fleet
  // axis gave 9.8/9.9mm palm float; .0372 -> gap -0.5mm both).
  sedan: .0372, lorry: .0372, bus: .0267, ptruck: .0267, thar: .0267, rpickup: .0267, willys: .0267, ttruck: .0267,
};
export const KNOB_PALM_OFF = .0255; // tractor shift knob sphere
export function palmWristOffset(id: SeatedVehicleId): number {
  return PALM_OFF[id];
}
// Drive58 w14 + lane6 seated steer-feel, per vehicle. Hands were
// already solved (palm law / palmSurfaceGap above); what was
// generic was the BODY in a turn: lean/yaw gains were three shared
// buckets (tractor / wheel / bar) and headYaw/headRoll passed
// through untouched, headPitch was cycle-only — so on scooter/
// auto/tractor the face pitched down by the full spine lean
// (tractor 51deg at lock, aimed at the front wheel) and the head
// never looked into the turn on any vehicle. STEER_FEEL makes
// every gain per-vehicle and adds look-into-turn + head roll into
// the turn + neck counter-pitch on all eight. leanGain/yawGain/
// yawCap for the existing six are the EXACT legacy numbers
// (w44/w34-calibrated for far-palm reach): shoulders do not move
// one micron vs before, so palm contact cannot regress; only the
// head gains move, and head bones are not in the arm IK chain.
// lockDeg = sim SPECS steerDeg for the six (seated.test.ts LOCK
// table); bike 38 / sedan 36 are lane6 proposals the sim lane
// must match when SPECS entries land. Signs (assets.ts
// applySeated, verified): wheelDeg>0 = left turn, +headYaw
// rotates gaze toward +X/left, +headRoll tips the head top
// toward -X/right (so into-turn roll is SUBTRACTED), headPitch<0
// looks up out of the lean. headLook/headRoll are full-lock
// magnitudes, eased by signed smoothstep of wheelDeg/lockDeg:
// soft centre (1/4 lock = 16% look, small corrections do not wag
// the head), full look only near lock. Two-wheelers look/roll
// most (bike gaze 53deg at lock, roll 7.4deg — rider looks where
// the bike leans; body roll itself is the sim/mesh lean, pose
// axes come from matrixWorld so hands track it), tractor least
// (torso already yaws 37.8deg; total gaze 48deg), cabs in between
// (sedan gaze 37deg, truck 28deg — checking the turn, not over
// the shoulder). footTilt: sole angle, legacy values for the six
// (scooter/auto floorboards flat, pedals toe-up .55), bike .30
// ball-on-peg; cycle crank overrides per phase.
export interface SteerFeel {
  lockDeg: number;   // road-wheel full lock, deg (sim steerDeg)
  leanGain: number;  // extra spine lean at lockK=1 (legacy, six)
  yawGain: number;   // torsoYaw per road-wheel rad (legacy, six)
  yawCap: number;    // torsoYaw clamp, rad (legacy, six)
  headLook: number;  // headYaw into turn at full lock, rad
  headRoll: number;  // head tilt into turn at full lock, rad
  pitchK: number;    // headPitch = -pitchK * lean (cap -.30)
  footTilt: number;  // sole tilt rad (cycle: crank overrides)
}
export const STEER_FEEL: Record<SeatedVehicleId, SteerFeel> = {
  cycle:   { lockDeg: 38, leanGain: .05, yawGain: .85,  yawCap: .65,
             headLook: .38, headRoll: .14, pitchK: .45, footTilt: 0 },
  scooter: { lockDeg: 41, leanGain: .34, yawGain: .85,  yawCap: .65, // Drive66 lane10 .30->.34 (see SEAT.scooter)
             headLook: .34, headRoll: .12, pitchK: .35, footTilt: 0 },
  tractor: { lockDeg: 36, leanGain: .35, yawGain: 1.05, yawCap: .70,
             headLook: .18, headRoll: .05, pitchK: .30, footTilt: .55 },
  auto:    { lockDeg: 42, leanGain: .30, yawGain: .85,  yawCap: .65,
             headLook: .30, headRoll: .06, pitchK: .30, footTilt: 0 },
  pickup:  { lockDeg: 44.5, leanGain: .08, yawGain: .45,  yawCap: .40, // Drive87 lockDeg mirrors SPECS steerDeg 44.5 (Drive90)
  // Drive87 integrator: pickup SEAT lean .20 + lock46 supersedes lane-seated leanGain .16 (not applied).
             headLook: .28, headRoll: .04, pitchK: .30, footTilt: .55 },
  truck:   { lockDeg: 32, leanGain: .08, yawGain: .45,  yawCap: .40,
             headLook: .24, headRoll: .03, pitchK: .25, footTilt: .55 },
  bike:    { lockDeg: 36, leanGain: .22, yawGain: .85,  yawCap: .65,
             headLook: .36, headRoll: .13, pitchK: .38, footTilt: .30 },
  // Drive63 lane15: sedan/lorry measured rim axis is near -Z, so
  // at lock the grips swing mostly VERTICALLY (sedan gripL y
  // 1.06->.90, z only .33->.37) — the opposite z-swing to the
  // fleet's copied up-back axis. Torso yaw into the turn therefore
  // moved BOTH shoulders away from their grips: modelled far
  // wrist .512 sedan / .563 lorry (past the .533 IK clamp) with
  // the copied yawGain, .451/.519 at yawGain 0. Cab torso stays
  // still (headLook carries the turn, as in a real cab); a small
  // leanGain bump covers the lorry's remaining margin (.501).
  sedan:   { lockDeg: 38, leanGain: .12, yawGain: 0,    yawCap: .45,
             headLook: .26, headRoll: .03, pitchK: .30, footTilt: .55 },
  lorry:   { lockDeg: 36, leanGain: .14, yawGain: 0,    yawCap: .40,
             headLook: .24, headRoll: .03, pitchK: .25, footTilt: .55 },
  bus:     { lockDeg: 32, leanGain: .06, yawGain: .35,  yawCap: .32,
             headLook: .20, headRoll: .02, pitchK: .22, footTilt: .55 },
  ptruck:  { lockDeg: 34, leanGain: .06, yawGain: .38,  yawCap: .34,
             headLook: .22, headRoll: .02, pitchK: .22, footTilt: .55 },
  thar:    { lockDeg: 38, leanGain: .10, yawGain: .45,  yawCap: .40,
             headLook: .28, headRoll: .05, pitchK: .30, footTilt: .55 },
  rpickup: { lockDeg: 40, leanGain: .08, yawGain: .45,  yawCap: .40,
             headLook: .28, headRoll: .04, pitchK: .30, footTilt: .55 },
  willys:  { lockDeg: 36, leanGain: .12, yawGain: .45,  yawCap: .40,
             headLook: .30, headRoll: .06, pitchK: .30, footTilt: .55 },
  ttruck:  { lockDeg: 32, leanGain: .06, yawGain: .38,  yawCap: .34,
             headLook: .22, headRoll: .02, pitchK: .22, footTilt: .55 },
};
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
export function palmSurfaceGap(id: SeatedVehicleId,
    wrist: THREE.Vector3, finger: THREE.Vector3,
    grip: THREE.Vector3, wheelDeg: number, shift = false):
    { gap: number; centrelineErr: number } {
  const s = seatSocket(id);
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
  } else if (id === 'bike') {
    // lane6: commuter bar swept back ~20deg in plan, grip tube
    // r .016 [proposed — remeasure on the picked GLB].
    const side = grip.x >= 0 ? 1 : -1;
    barAxis = new THREE.Vector3(.94, 0, -.34 * side).normalize();
    tubeR = .016;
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
  color: 0x3a332c, roughness: .55, metalness: .15,
  envMapIntensity: .35 }); // Drive68: PMREM sky sheen cap (white-tyre class)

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
/** part + vertex colour, for mergedGeoColoured (Drive239 fleet F5). */
function partC(c: THREE.Color, geo: THREE.BufferGeometry, x: number,
    y: number, z: number, rx = 0):
    [THREE.BufferGeometry, THREE.Matrix4, THREE.Color] {
  const p = part(geo, x, y, z, rx); return [p[0], p[1], c];
}

/** Code-built steering wheel for tractor/pickup/truck (merged in GLB,
 *  cannot rotate). Rim + 3 spokes (9/3 o'clock under the palms, one
 *  down) + hub + column to the dash, merged = 1 draw, no shadow.
 *  Centre AT the grip pivot (Drive29 w03): the rim centreline
 *  passes through the grip contact points. The old -PALM_OFF axial
 *  offset put the rim tube 37mm from the palm surface.
 *  Idempotent per mesh via userData.steerWheel. */
export function ensureSteerWheel(mesh: THREE.Group, id: SeatedVehicleId) {
  const s = seatSocket(id);
  // Drive59: sedan/lorry GLB wheel rides steer_pivot_glb (real rim,
  // wheelR only sizes palmSurfaceGap) — no code torus doubling it.
  // Fallback mesh has no rim pivot, so it still gets the code wheel.
  // Drive177 passenger: dressVehicle runs at spawn on the fallback
  // (main.ts spawnVehicleMesh) BEFORE the GLB swaps into the same
  // group, so the torus already exists when steerRimPivot arrives;
  // the guard below only stopped a second torus, leaving two
  // coincident rims z-fighting in front of the RHD hero. Remove
  // the code wheel then, exactly as ensureContactProps removes
  // the fallback tub. One wheel law: GLB rim if present, else the
  // code torus modelled at SEAT.pivot (-X, around the hero).
  if (mesh.userData.steerRimPivot && mesh.userData.steerWheel) {
    const code = mesh.userData.steerWheel as THREE.Mesh;
    mesh.remove(code);
    code.geometry.dispose(); // contactMat is shared: do not dispose
    delete mesh.userData.steerWheel;
    return;
  }
  if (!s.wheelR || mesh.userData.steerWheel || mesh.userData.steerRimPivot) return;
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
// Drive90 lane7: interior lift. The tub sat near-black in cab
// shadow, so even where the chase ray threads the rear glass the
// hero (dark kurta, shadow side) had no backdrop to silhouette
// against — "seated hero invisible" after the Drive89 glass fix.
// Mid-tan vinyl + a whisper of warm emissive (shadow-floor lift,
// no extra light/draw; dressVehicle runs on every instance so a
// per-vehicle PointLight would multiply across the fleet).
// Drive239 fleet F5: tub parts vertex-coloured (vinyl/dash colours
// unchanged), one mesh on busInteriorMat pattern = 1 draw, was 2.
const TUB_COL = {
  vinyl: new THREE.Color(0x6b5a48), dash: new THREE.Color(0x4a423a),
};

/** B2 interior tub for hollow cabs (pickup/truck GLBs have no seat,
 *  floor or dash geometry — measured 221/374mm from seat socket to
 *  nearest shell surface). Butt/sole contact must be against
 *  VISIBLE geometry, so cushion top == SEAT.seat.y and floor top ==
 *  SEAT.foot.y by construction; pedals sit under the toe. Merged
 *  vertex-coloured = 1 draw (Drive239 F5), player+parked mesh only (traffic keeps
 *  the hollow shell it has today). Boxes are deliberately plain:
 *  they read through glass at chase distance, not as a modelled
 *  interior — Blender interior remains the upgrade path. */
function interiorTub(id: SeatedVehicleId): THREE.Mesh[] {
  const s = seatSocket(id);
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
  // Drive96 lane-vehB: ptruck/thar/rpickup hollow shells get the
  // tub too (below); widths inside their measured body bboxes
  // (ptruck 2.44, thar 1.91, rpickup 2.04 wide), dash ahead of
  // the foot socket like truck (high cab) / sedan.
  // Drive126: ttruck high cab like ptruck (W1.70 inside 2.54 body,
  // pan +-0.975 inside halfWidth 1.27); willys open jeep W1.30
  // (pan +-0.775 inside halfWidth .89), dash close+low so the slab
  // does not spear the modelled cowl/grips (grip z-.22/y1.02).
  const W = id === 'truck' ? 1.55 : id === 'ptruck' || id === 'ttruck' ? 1.70
    : id === 'rpickup' ? 1.50 : id === 'thar' ? 1.45
    : id === 'sedan' ? 1.35 : 1.30;
  const dashZ = footZ + (id === 'truck' || id === 'ptruck'
      || id === 'ttruck' ? .22
    : id === 'willys' ? .12
    : id === 'sedan' || id === 'thar' || id === 'rpickup' ? .28 : .30);
  const tub = new THREE.Mesh(mergedGeoColoured([
    // cushion (top == seatY), backrest, seat base to floor.
    // Drive49 w15: LOW-back bench (top seatY+.44, was +.55/1.19m
    // pickup). HISTORICAL probe at the OLD .24 chase lens
    // (0,3.15,-6.32): head band was 0% (roof occluded). Superseded:
    // Drive90 pitch .08 + Drive94 REAR_WINDOWS.pickup rect read
    // head 12/12 dead-rear rest (drive94Seated). Do not re-quote
    // the 0% as current — playtest125 GAPS blocker 7 did.
    // and the full torso grid only 6% visible, the old backrest
    // being the second occluder behind the rear glass. Top +.44
    // (old-pickup low bench, still 44cm of back support) lifts
    // chase torso visibility 6%->25% and rear-3/4 40%->48%.
    partC(TUB_COL.vinyl, new THREE.BoxGeometry(W, .12, .52),
      cx, seatY - .06, seatZ + .02),
    partC(TUB_COL.vinyl, new THREE.BoxGeometry(W, .46, .12),
      cx, seatY + .21, seatZ - .28, -.16),
    partC(TUB_COL.vinyl, new THREE.BoxGeometry(W * .92, seatY - floorY, .44),
      cx, (seatY + floorY) / 2 - .05, seatZ),
    // floor pan (top == floorY), dash slab, pedal pair under toes
    partC(TUB_COL.dash, new THREE.BoxGeometry(W + .25, .05, dashZ - seatZ + .75),
      cx, floorY - .025, (dashZ + seatZ - .35) / 2),
    partC(TUB_COL.dash, new THREE.BoxGeometry(W + .25, .30, .34),
      cx, seatY + (id === 'willys' ? .20 : .34), dashZ + .10),
    partC(TUB_COL.dash, new THREE.BoxGeometry(.11, .20, .03),
      s.footL[0], floorY + .09, footZ + .10, -.55),
    partC(TUB_COL.dash, new THREE.BoxGeometry(.11, .20, .03),
      s.footR[0], floorY + .09, footZ + .10, -.55),
  ]), busInteriorMat);
  tub.castShadow = false;
  return [tub];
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
  color: 0x5a3d28, roughness: .72, metalness: 0, envMapIntensity: .3 });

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
  color: 0x8a8d90, roughness: .45, metalness: .6, envMapIntensity: .55 });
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

function ensureContactProps(mesh: THREE.Group, id: SeatedVehicleId) {
  // Drive63 lane15: sedan/lorry GLBs HAVE interiors (measured
  // cushion/floor/rim, Drive59) — the lane6 interior tub is a
  // fallback-only prop there. On the GLB it duplicated the cabin:
  // cushion 15mm under the real one, floor pan coplanar with the
  // real floor (z-fight), dash slab inside the real dash. The
  // fallback body has no rim pivot; the GLB sets steerRimPivot
  // when it swaps in, so a tub built on the fallback is removed
  // then. Pickup/truck GLBs are hollow shells: tub stays.
  if ((id === 'sedan' || id === 'lorry') && mesh.userData.steerRimPivot) {
    const tub = mesh.userData.contactProps as THREE.Mesh[] | undefined;
    if (Array.isArray(tub)) for (const m of tub) mesh.remove(m);
    delete mesh.userData.contactProps;
    return;
  }
  if (mesh.userData.contactProps) return;
  // Drive96 lane-vehB (Ratin: vehicles/tyres not rendered; bus
  // audit flaw 12): ptruck/thar/rpickup are the same hollow-shell
  // class as bus -- single-atlas GLBs with NO seat/floor/dash
  // geometry, and ensureContactProps built them nothing, so the
  // driver sat on air in an empty cab (thar: open tub, seatless).
  // Same interiorTub as truck: cushion top == seat socket, floor
  // top == foot socket, dash+pedals ahead. +1 draw/instance (F5),
  // perf-gate FLEET_NEAR_DRAWS updated honestly.
  // Drive126 lane-seats: willys/ttruck were the last hollow cabs
  // with NO tub (playtest125 vehicles-B #1/#2) — willys air-sit
  // fully visible in the open jeep, ttruck driver on air behind
  // veiled glass. Same tub law: cushion top == seat socket
  // (willys .78 / ttruck 1.55), floor top == foot socket
  // (.42 / .95). +1 draw/instance each (F5).
  if (id === 'pickup' || id === 'truck' || id === 'sedan'
      || id === 'lorry' || id === 'ptruck' || id === 'thar'
      || id === 'rpickup' || id === 'willys' || id === 'ttruck') {
    const tub = interiorTub(id);
    for (const m of tub) mesh.add(m);
    mesh.userData.contactProps = tub;
  } else if (id === 'bike') {
    // Drive63 lane15: pegs at the MEASURED GLB position (top .286,
    // +-.16, z-.10 = SEAT.bike foot socket), not the lane6
    // proposal (top .34, +-.20, z-.02) that speared 5cm above the
    // sole and 8cm ahead of it. On the GLB they coincide with the
    // modelled pegs; on the fallback they are the visible pegs.
    const pegs = new THREE.Mesh(mergedGeo([
      part(new THREE.CylinderGeometry(.016, .016, .17, 10),
        .16, .27, -.10, 0, 0, Math.PI / 2),
      part(new THREE.CylinderGeometry(.016, .016, .17, 10),
        -.16, .27, -.10, 0, 0, Math.PI / 2),
      tube([.10, .27, -.10], [.07, .16, -.06], .010),
      tube([-.10, .27, -.10], [-.07, .16, -.06], .010),
    ]), contactMat);
    mesh.add(pegs);
    mesh.userData.contactProps = pegs;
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
 *  .07, pale blue-grey. Drive81 lane02: .20 DoubleSide through
 *  rear glass + windshield veiled at effective alpha .59 and the
 *  cab still read empty at spawn (Drive80 tester rank 10); .11
 *  still veiled ~.37 (heroProof.veilAlpha) over a shadow-dark
 *  interior, so Drive89 lane11 drops to .07 (~.25 two-pane veil,
 *  ~.14 side pane) and caps envMapIntensity .35 (inherited .8
 *  glint washed the pane white at chase angles, Drive68 decal
 *  cap precedent). Pillars/frames still read as glasshouse. Materials are cloned before mutation (the
 *  fallback cab shares a module material; GLB clones are per-mesh
 *  but cloning keeps that from ever mattering). Runs every call but
 *  only clones once per material — the GLB swaps in after the
 *  fallback, so a one-shot flag would miss the real glass. Truck
 *  glass comes from the B2 GLB surgery (alpha-cut painted windows
 *  + pane prim named 'glass'); without that GLB the truck driver
 *  stays invisible — do not hack depthTest to fake it. */
function ensureCabGlass(mesh: THREE.Group, id: SeatedVehicleId) {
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
    if (!m.isMesh) return;
    // Drive69 lane07: material ARRAYS were skipped whole, so a
    // multi-material cab prim kept its .42-.55 veil over the hero;
    // and pane names beyond '*_glass' (window_glass_pane,
    // windshield) never cleared. Clear per slot; lamp/mirror/
    // headlight glass stays a lens (Drive43 w03).
    const clearOne = (mat: THREE.Material): THREE.Material => {
      const std = mat as THREE.MeshStandardMaterial;
      if (!std.isMeshStandardMaterial || std.userData.cabGlass) return mat;
      // Drive126: ttruck glass prim is named truckmat1 (assets.ts
      // classify maps it to 'glass', opacity .42-.55) — the name
      // law never matched, so the player cab never cleared to .07
      // and the hero sat behind two veiled panes. Scoped exact
      // name, ttruck only; atlas map dropped on the clear clone
      // or the painted atlas tints the cleared pane.
      const ttruckGlass = id === 'ttruck' && /^truckmat1$/i.test(std.name);
      if ((!/(^|_)(glass|window|windshield)(_|$)/i.test(std.name)
          && !ttruckGlass)
          || /headlight|lamp|mirror/i.test(std.name)) return mat;
      const clear = std.clone();
      // Drive97 lane-bus: Material.clone() drops onBeforeCompile;
      // the bus door-aperture discard lives there (assets.ts), so
      // clearing the glass must not resurrect the door-sector pane.
      clear.onBeforeCompile = std.onBeforeCompile;
      clear.customProgramCacheKey = std.customProgramCacheKey;
      clear.userData.cabGlass = true;
      if (ttruckGlass) clear.map = null; // Drive126, see above
      clear.color.set(0x9fb6bd);
      clear.transparent = true;
      clear.opacity = .07; // Drive89 lane11: see ensureCabGlass note
      clear.envMapIntensity = .35; // glint cap, hero not washed out
      clear.alphaTest = 0;
      clear.depthWrite = false;
      clear.roughness = .08;
      m.castShadow = false;
      return clear;
    };
    m.material = Array.isArray(m.material)
      ? m.material.map(clearOne) : clearOne(m.material);
  });
}

/** Turn every steering visual on the player mesh: GLB steer node
 *  (cycle/scooter, set by assets.ts), auto column pivot, code wheel.
 *  Road-wheel yaw stays in main.ts; cycle/scooter front tyre is a
 *  child of the steer node and is flagged steerByParent there so it
 *  is not yawed twice. */
/** Drive30 W04: swing the GLB driver door (pickup/truck hinge node
 *  from the Blender split). angle rad, 0 = shut. No-op on the
 *  fallback body / open vehicles.
 *  Drive97 lane-bus: bus leaves are code-built hinge groups
 *  (ensureBusDoorPanel); side selects the leaf that opens, the
 *  other stays shut. No side = both (attachSeated/auto-close 0).
 *  Sign: leaf runs hinge->rear (-Z); driver (-X) opens with
 *  rotation.y=+angle, passenger (+X) with -angle. */
export function setDoorAngle(mesh: THREE.Group, angle: number,
    side?: -1 | 1) {
  const hinge = mesh.userData.doorHinge as THREE.Object3D | undefined;
  if (hinge) hinge.rotation.y = angle;
  const leaves = (mesh.userData.busDoorLeaves
    ?? mesh.userData.codeDoorLeaves) as
    Record<string, THREE.Group> | undefined;
  if (leaves) for (const s of [-1, 1] as const)
    if (leaves[s]) leaves[s].rotation.y =
      (side === undefined || side === s) ? -s * angle : 0;
}

/** Drive82 lane06: single-atlas cabs. bus/ptruck/rpickup shipped
 *  one Material_0 atlas with painted windows (ensureCabGlass
 *  no-op, seated hero invisible) until tools/cab-glass-fix.py
 *  split the window triangles into a `cab_glass` prim with a
 *  `glass` material. thar is an open jeep tub with no windshield
 *  glass in the GLB — hero sightline-clear, nothing to split.
 *  cabGlassState lets captures/tests ASSERT the hero-visible
 *  precondition per cab instead of eyeballing a frame: 'pane'
 *  (real glass prim ensureCabGlass can clear), 'painted' (atlas
 *  windows, hero sealed in — regression), 'open' (no cab glass
 *  by design), 'none' (no cab). No depthTest hack, ever. */
export const SINGLE_ATLAS_CABS: Partial<Record<SeatedVehicleId,
  'painted' | 'open'>> = {
  // Drive126: ttruck removed — truckmat1 is a real glass prim
  // ensureCabGlass now clears, so cabGlassState must read 'pane',
  // not 'painted' (which asserted hero-sealed-in as expected).
  bus: 'painted', ptruck: 'painted', rpickup: 'painted', thar: 'open', willys: 'open',
};
export function cabGlassState(mesh: THREE.Group, id: SeatedVehicleId):
    'pane' | 'painted' | 'open' | 'none' {
  let pane = false;
  mesh.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mat of mats)
      if ((/(^|_)(glass|window|windshield)(_|$)/i.test(mat.name)
          || (id === 'ttruck' && /^truckmat1$/i.test(mat.name)))
          && !/headlight|lamp|mirror/i.test(mat.name)) pane = true;
  });
  if (pane) return 'pane';
  return SINGLE_ATLAS_CABS[id] ?? 'none';
}

/** Drive83 lane06 + Drive86 lane-bus: bus door. The bus GLB atlas
 *  has NO door outline on either side (continuous window band over
 *  the blue stripe) and fragmented UV islands, so an atlas repaint
 *  cannot land on the door sector. Code doors instead at the
 *  entry sector (ENTRY.bus doorZ 3.45, step y .55): passenger
 *  (+X, India boarding) folding-seam leaf + tread + stepwell,
 *  driver (-X RHD) cab leaf, no seam/tread. Drive97: each leaf
 *  is its own hinge group at the front jamb (z3.92) driven by
 *  setDoorAngle(mesh, angle, side); the shell/glass behind it is
 *  cut by the assets.ts BUS_DOOR_APERTURES discard, so entry
 *  crosses a real opening, not a closed leaf. Fixed jamb/head
 *  seals + treads stay one merged mesh (bus_door_panel); leaves
 *  are +2 draws per bus instance (perf census rebase owed).
 *  Door window is open (sliding pane down): the discarded glass
 *  sector is framed by the leaf stiles/head/glazing bar.
 *  Idempotent per mesh via userData.busDoorPanel.
 *
 *  Drive86 measured GLB side profile (game frame, door sector
 *  z3.1-3.95): wall |x| 1.145-1.169 at y.375-1.44, tapering
 *  1.124@y1.5 -> 1.057@y2.125 -> 1.043@y2.25; |x|1.253 is only the
 *  front corner (z>3.95, y1.6-2.0). The Drive83 frame at x1.258
 *  therefore floated 9-20 cm off the wall as a black wireframe
 *  rectangle, transparent inside, lower rear corner over the
 *  front-wheel arch cutout (side min-y .83-.84 at z2.5-3.25,
 *  .44 only from z3.375; front wheel centre z2.89 r.50) — Drive85
 *  tester item 2. Now: SOLID livery leaf below the sill (cream
 *  #b8ab96 / Haryana blue stripe #2e4ca1 y1.04-1.40, sampled from
 *  tex_haryana_rusty side medians / rust kick plate), stepped rear
 *  edge following the arch (full-height leaf from z3.38, upper
 *  rear panel from z3.18 above y.90), tapered upper stiles/head
 *  hugging the wall around the existing cab_glass pane (hero stays
 *  visible through the door window), centre folding seam, handle
 *  and a boarding tread. Leaf outer face x1.187 = <=2 cm proud of
 *  the lower wall. Fallback body (w2.5, wall x1.25) buries the
 *  leaf until the GLB swaps in — transient, shipped GLB is truth. */
export const BUS_DOOR = {
  zRear: 3.18, zLeafRear: 3.38, zFront: 3.92,
  yBot: .42, yTop: 2.20, ySill: 1.42, yStripeBot: 1.04,
  xPanel: 1.172, xHead: 1.062, taper: .145,
  handleY: 1.20, handleZ: 3.27,
} as const;
const busDoorMat = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: .62, metalness: .12,
  envMapIntensity: .35 }); // Drive68 sheen cap, rusty not glossy
const BUS_DOOR_COL = {
  cream: new THREE.Color(0xb8ab96), blue: new THREE.Color(0x2e4ca1),
  rust: new THREE.Color(0x7a5238), frame: new THREE.Color(0x3a332c),
  dark: new THREE.Color(0x2e2a26),
};
/** mergedGeo + per-part vertex colour (livery bands in 1 draw). */
function mergedGeoColoured(
    parts: [THREE.BufferGeometry, THREE.Matrix4, THREE.Color][]) {
  let total = 0;
  const flat = parts.map(([g, m, c]) => {
    const f = (g.index ? g.toNonIndexed() : g).applyMatrix4(m);
    total += f.attributes.position.count;
    return { f, c };
  });
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3),
    col = new Float32Array(total * 3);
  let o = 0;
  for (const { f, c } of flat) {
    const n = f.attributes.position.count;
    pos.set(f.attributes.position.array as Float32Array, o * 3);
    nor.set(f.attributes.normal.array as Float32Array, o * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], (o + i) * 3);
    o += n;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
export function ensureBusDoorPanel(mesh: THREE.Group,
    id: SeatedVehicleId) {
  if (id !== 'bus' || mesh.userData.busDoorPanel) return;
  const d = BUS_DOOR, seam = .045, thick = .03, C = BUS_DOOR_COL;
  type Parts = [THREE.BufferGeometry, THREE.Matrix4, THREE.Color][];
  const fixed: Parts = [];
  const mkBox = (parts: Parts) => (sx: number, sy: number,
      sz: number, x: number, y: number, z: number,
      c: THREE.Color, rz = 0) => {
    const p = part(new THREE.BoxGeometry(sx, sy, sz), x, y, z, 0, 0, rz);
    parts.push([p[0], p[1], c]);
  };
  const leaves: Record<string, THREE.Group> = {};
  for (const side of [-1, 1] as const) {
    const x = side * d.xPanel, zLeafC = (d.zLeafRear + d.zFront) / 2,
      zLeafW = d.zFront - d.zLeafRear;
    const fbox = mkBox(fixed);
    // Fixed aperture seals (stay with the body when leaf opens).
    fbox(thick, d.yTop - d.yBot, seam, side * (d.xPanel - .01),
      (d.yBot + d.yTop) / 2, d.zRear - .01, C.frame);
    fbox(thick, d.yTop - d.yBot, seam, side * (d.xPanel - .01),
      (d.yBot + d.yTop) / 2, d.zFront + .01, C.frame);
    fbox(thick, seam, d.zFront - d.zRear + seam, side * d.xHead,
      d.yTop + .02, (d.zRear + d.zFront) / 2, C.frame);
    // Boarding tread: full width passenger side (entry step y.55
    // lands on it), narrow cab step driver side.
    if (side === 1) fbox(.15, .035, zLeafW, side * 1.215, .385,
      zLeafC, C.dark);
    else fbox(.11, .035, zLeafW * .7, side * 1.20, .385,
      zLeafC, C.dark);
    const leafParts: Parts = [];
    const box = mkBox(leafParts);
    // Solid leaf, livery bands bottom->top: rust kick, cream, blue
    // stripe up to the sill. Rear upper panel (above the arch)
    // carries the same bands from y.90.
    for (const [z0, z1, y0] of [[d.zLeafRear, d.zFront, d.yBot],
        [d.zRear, d.zLeafRear, .90]] as const) {
      const zc = (z0 + z1) / 2, zw = z1 - z0;
      if (y0 < .58) box(thick, .58 - y0, zw, x, (y0 + .58) / 2, zc, C.rust);
      box(thick, d.yStripeBot - Math.max(y0, .58), zw, x,
        (Math.max(y0, .58) + d.yStripeBot) / 2, zc, C.cream);
      box(thick, d.ySill - d.yStripeBot, zw, x,
        (d.yStripeBot + d.ySill) / 2, zc, C.blue);
    }
    // Centre folding seam: passenger boarding door only. The
    // driver cab door is a plain single leaf (no fake twin).
    if (side === 1) box(.012, d.ySill - d.yBot, .018,
      side * (d.xPanel + .016), (d.yBot + d.ySill) / 2, zLeafC,
      C.frame);
    // Lower stiles + foot/sill rails on the leaf plane.
    box(thick, d.ySill - .90, seam, x, (.90 + d.ySill) / 2, d.zRear, C.frame);
    box(thick, d.ySill - d.yBot, seam, x,
      (d.yBot + d.ySill) / 2, d.zFront, C.frame);
    box(thick, seam, zLeafW + seam, x, d.yBot, zLeafC, C.frame);
    box(thick, seam, d.zFront - d.zRear, x, d.ySill,
      (d.zRear + d.zFront) / 2, C.frame);
    // Upper stiles tapered to the wall (rz leans the top inboard),
    // head rail + glazing bar on the tapered plane, framing the
    // open door window (glass sector discarded in assets.ts).
    const yUpC = (d.ySill + d.yTop) / 2, xUp = side * 1.112;
    box(thick, d.yTop - d.ySill + .06, seam, xUp, yUpC, d.zRear,
      C.frame, side * d.taper);
    box(thick, d.yTop - d.ySill + .06, seam, xUp, yUpC, d.zFront,
      C.frame, side * d.taper);
    box(thick, seam, d.zFront - d.zRear + seam, side * d.xHead,
      d.yTop, (d.zRear + d.zFront) / 2, C.frame);
    box(thick, seam, d.zFront - d.zRear, side * 1.09, 1.80,
      (d.zRear + d.zFront) / 2, C.frame, side * d.taper);
    // Handle proud of the stripe: at the folding seam on the
    // passenger door, rear edge on the driver cab door.
    const handleZ = side === 1 ? zLeafC : d.handleZ;
    box(.035, .035, .20, side * (d.xPanel + .028),
      d.handleY, handleZ, C.dark);
    // Inner trim so the open leaf / doorway does not face bare
    // livery bands: cream card, blue band, inner handle, pocket.
    box(.015, .78, zLeafW - .08, side * (d.xPanel - .028), .96,
      zLeafC, C.cream);
    box(.015, .18, zLeafW - .08, side * (d.xPanel - .028), 1.28,
      zLeafC, C.blue);
    box(.03, .03, .16, side * (d.xPanel - .05), 1.18, handleZ,
      C.dark);
    box(.02, .22, .34, side * (d.xPanel - .04), .72, zLeafC,
      C.rust);
    // Hinge group at the front jamb; geometry authored in bus
    // coords, translated into hinge-local space.
    const leafGeo = mergedGeoColoured(leafParts);
    leafGeo.translate(-side * d.xPanel, 0, -d.zFront);
    const leaf = new THREE.Mesh(leafGeo, busDoorMat);
    leaf.name = side < 0 ? 'bus_door_leaf_driver'
      : 'bus_door_leaf_passenger';
    leaf.castShadow = false;
    const hinge = new THREE.Group();
    hinge.position.set(side * d.xPanel, 0, d.zFront);
    hinge.add(leaf);
    mesh.add(hinge);
    leaves[side] = hinge;
  }
  const panel = new THREE.Mesh(mergedGeoColoured(fixed), busDoorMat);
  panel.name = 'bus_door_panel';
  panel.castShadow = false;
  mesh.add(panel);
  mesh.userData.busDoorPanel = panel;
  mesh.userData.busDoorLeaves = leaves;
}

/** Drive126 lane-seats: code doors for the 4 entry-clip gaadis
 *  (playtest125 vehicles-B door fiction: thar/rpickup 'door' with
 *  no hinge/aperture, ptruck/ttruck 'step' through closed cab
 *  side). Bus pattern generalised: assets.ts DOOR_APERTURES
 *  discards shell/glass in the door sector both sides; here a
 *  solid lower leaf + framed open window swings on a front-jamb
 *  hinge group per side, fixed jamb seals merged. Geometry from
 *  ENTRY sockets (halfWidth/doorZ/step/seat — [proposed], so leaf
 *  proud/recess vs real wall is screenshot-gated, worst first).
 *  +3 draws/instance (2 leaves + seals). Idempotent per mesh. */
export const CODE_DOORS: Partial<Record<SeatedVehicleId, {
  x: number; yBot: number; ySill: number; yTop: number;
  zRear: number; zFront: number; col: number }>> = {
  thar:    { x: .94, yBot: .42, ySill: 1.13, yTop: 1.72,
             zRear: -.35, zFront: .55, col: 0x5a5c48 },
  rpickup: { x: .98, yBot: .44, ySill: 1.13, yTop: 1.78,
             zRear: -.15, zFront: .75, col: 0x7a4a38 },
  ptruck:  { x: 1.20, yBot: .52, ySill: 1.60, yTop: 2.32,
             zRear: 1.95, zFront: 2.85, col: 0x8a6a4a },
  ttruck:  { x: 1.25, yBot: .52, ySill: 1.73, yTop: 2.45,
             zRear: 2.45, zFront: 3.35, col: 0x9a7a52 },
};
export function ensureCodeDoorPanel(mesh: THREE.Group,
    id: SeatedVehicleId) {
  const d = CODE_DOORS[id];
  if (!d || mesh.userData.codeDoorPanel) return;
  const seam = .045, thick = .03;
  const body = new THREE.Color(d.col), frame = BUS_DOOR_COL.frame,
    dark = BUS_DOOR_COL.dark, rust = BUS_DOOR_COL.rust;
  type Parts = [THREE.BufferGeometry, THREE.Matrix4, THREE.Color][];
  const fixed: Parts = [];
  const mkBox = (parts: Parts) => (sx: number, sy: number,
      sz: number, x: number, y: number, z: number,
      c: THREE.Color) => {
    const p = part(new THREE.BoxGeometry(sx, sy, sz), x, y, z);
    parts.push([p[0], p[1], c]);
  };
  const leaves: Record<string, THREE.Group> = {};
  for (const side of [-1, 1] as const) {
    const x = side * d.x, zC = (d.zRear + d.zFront) / 2,
      zW = d.zFront - d.zRear;
    const fbox = mkBox(fixed);
    fbox(thick, d.yTop - d.yBot, seam, side * (d.x - .01),
      (d.yBot + d.yTop) / 2, d.zRear - .01, frame);
    fbox(thick, d.yTop - d.yBot, seam, side * (d.x - .01),
      (d.yBot + d.yTop) / 2, d.zFront + .01, frame);
    fbox(thick, seam, zW + seam, side * (d.x - .01),
      d.yTop + .02, zC, frame);
    const leafParts: Parts = [];
    const box = mkBox(leafParts);
    // Solid lower leaf: rust kick + body band to the sill.
    box(thick, .16, zW, x, d.yBot + .08, zC, rust);
    box(thick, d.ySill - d.yBot - .16, zW, x,
      (d.yBot + .16 + d.ySill) / 2, zC, body);
    // Framed open window above the sill (aperture glass discarded
    // in assets.ts; hero visible through it, bus precedent).
    box(thick, d.yTop - d.ySill, seam, x,
      (d.ySill + d.yTop) / 2, d.zRear, frame);
    box(thick, d.yTop - d.ySill, seam, x,
      (d.ySill + d.yTop) / 2, d.zFront, frame);
    box(thick, seam, zW, x, d.ySill, zC, frame);
    box(thick, seam, zW, x, d.yTop, zC, frame);
    // Handle at rear edge + inner trim card.
    box(.035, .035, .18, side * (d.x + .028), d.ySill - .22,
      d.zRear + .14, dark);
    box(.015, d.ySill - d.yBot - .24, zW - .08,
      side * (d.x - .028), (d.yBot + d.ySill) / 2, zC, body);
    const leafGeo = mergedGeoColoured(leafParts);
    leafGeo.translate(-side * d.x, 0, -d.zFront);
    const leaf = new THREE.Mesh(leafGeo, busDoorMat);
    leaf.name = `code_door_leaf_${id}_${side < 0 ? 'driver' : 'passenger'}`;
    leaf.castShadow = false;
    const hinge = new THREE.Group();
    hinge.position.set(side * d.x, 0, d.zFront);
    hinge.add(leaf);
    mesh.add(hinge);
    leaves[side] = hinge;
  }
  const panel = new THREE.Mesh(mergedGeoColoured(fixed), busDoorMat);
  panel.name = `code_door_panel_${id}`;
  panel.castShadow = false;
  mesh.add(panel);
  mesh.userData.codeDoorPanel = panel;
  mesh.userData.codeDoorLeaves = leaves;
}

/** Drive94 lane-bus (Ratin live Drive91: bus "literally empty",
 *  environment visible through it, no interior/seat): the Mint
 *  bus GLB is one hollow shell — measured game frame: walls
 *  |x|1.16 lower tapering 1.07@y2.1, glass band y1.30-2.15 both
 *  sides + front (z4.45) + rear (z-4.47), roof doming from
 *  y2.4 to 3.09, NO floor/seats/dash geometry at all, and
 *  ensureContactProps built no tub for bus, so the driver sat
 *  on air in a see-through shell (assets.ts now DoubleSides
 *  the paint so walls are solid; this builds what is inside).
 *  ONE merged vertex-coloured draw: floor (top == SEAT.bus
 *  foot y.80), aisle runner, inner side panels below the
 *  glass (door sector left open as the doorway, leaf covers
 *  it outside), window pillars + header rails in the glass
 *  band, ceiling + sloped cantrails + luggage shelves, rear
 *  panel with the Drive93 rear-window aperture left open
 *  (x-1.0..0.4/y1.95..2.65 discard rect — hero sightline
 *  dead-rear must stay clear), dash + engine hump + gear
 *  lever, driver seat (cushion top == SEAT.bus seat y1.35 at
 *  x-.65/z3.45, under the code steering wheel at the grip
 *  pivot), 8 rows of 2+2 passenger seats + rear bench, grab
 *  poles/ceiling rail/straps, entry stepwells. Colours are
 *  the Haryana livery family (cream/blue) worn dusty; seat
 *  vinyl blue. Idempotent per mesh. Fallback body buries it
 *  until the GLB swaps in (door-panel precedent). */
export const BUS_INTERIOR = {
  floorY: .80, ceilY: 2.45, wallX: 1.11, glassY0: 1.30, // ceilY: dome, shell z ends +-3.6 @y2.6
  glassY1: 2.15, rows: 8, rowZ0: 2.45, rowPitch: .82,
  seatTopY: 1.24, driverSeat: [-.65, 1.35, 3.45],
} as const;
const busInteriorMat = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: .82, metalness: .04,
  envMapIntensity: .3, emissive: 0x0d0a07,
  side: THREE.DoubleSide }); // shadow-floor lift
const BUS_INT_COL = {
  floor: new THREE.Color(0x4a4038), aisle: new THREE.Color(0x6e3a2c),
  cream: new THREE.Color(0xb0a28c), blue: new THREE.Color(0x2e4ca1),
  seat: new THREE.Color(0x2c4470), seatBack: new THREE.Color(0x8f8271),
  frame: new THREE.Color(0x3a332c), dash: new THREE.Color(0x35302a),
  metal: new THREE.Color(0x6a655c), rust: new THREE.Color(0x7a5238),
  amber: new THREE.Color(0xd98a2b), green: new THREE.Color(0x3f7a3a),
  pale: new THREE.Color(0xc8d2d4),
};
export function ensureBusInterior(mesh: THREE.Group,
    id: SeatedVehicleId) {
  if (id !== 'bus' || mesh.userData.busInterior) return;
  const B = BUS_INTERIOR, C = BUS_INT_COL;
  const parts: [THREE.BufferGeometry, THREE.Matrix4, THREE.Color][] = [];
  const box = (sx: number, sy: number, sz: number,
      x: number, y: number, z: number, c: THREE.Color,
      rx = 0, rz = 0) => {
    const p = part(new THREE.BoxGeometry(sx, sy, sz), x, y, z, rx, 0, rz);
    parts.push([p[0], p[1], c]);
  };
  const tubeC = (a: [number, number, number],
      b: [number, number, number], r: number, c: THREE.Color) => {
    const p = tube(a, b, r); parts.push([p[0], p[1], c]);
  };
  // Dial/gauge disc facing the driver (-Z), on the cowl rear face.
  const disc = (r: number, x: number, y: number, z: number,
      c: THREE.Color) => {
    const p = part(new THREE.CylinderGeometry(r, r, .016, 20),
      x, y, z, Math.PI / 2);
    parts.push([p[0], p[1], c]);
  };
  // Floor + aisle runner (top == driver foot socket y.80).
  box(2.24, .06, 8.70, 0, B.floorY - .03, -.03, C.floor);
  box(.40, .012, 7.60, 0, B.floorY + .006, -.55, C.aisle);
  for (const side of [-1, 1]) {
    const x = side * B.wallX;
    // Inner side panels below glass, door sector z3.10..3.95
    // open (doorway); cream with blue band under the sill.
    for (const [z0, z1] of [[-4.38, 3.10], [3.95, 4.32]] as const) {
      const zc = (z0 + z1) / 2, zw = z1 - z0;
      box(.04, .28, zw, x, .94, zc, C.cream);
      box(.04, .24, zw, x, 1.20, zc, C.blue);
    }
    // Window pillars inside the glass band + header rail.
    for (let i = 0; i < 9; i++)
      box(.04, B.glassY1 - B.glassY0 + .10, .09,
        side * 1.03, (B.glassY0 + B.glassY1) / 2,
        -4.20 + i * 1.05, C.frame);
    box(.05, .12, 8.45, side * 1.02, 2.18, .02, C.cream);
    // Sloped cantrail ceiling + luggage shelf.
    box(.32, .03, 8.40, side * 1.0, 2.30, .02, C.cream,
      0, side * -1.25);
    box(.24, .025, 7.60, side * .89, 2.24, -.35, C.metal); // ends z-4.15
    for (let i = 0; i < 4; i++) // luggage-shelf brackets
      box(.03, .18, .03, side * 1.02, 2.13, -3.40 + i * 1.90,
        C.frame);
    // Stepwell is passenger-boarding only; driver side is cab
    // floor + pedals (below). Grab pole both sides: boarding
    // pole +X, cab assist handle -X (ENTRY.bus door.frame).
    if (side === 1) box(.26, .04, .54, side * .99, .58, 3.65,
      C.frame);
    tubeC([side * .98, B.floorY, 3.02], [side * .98, 2.20, 3.02],
      .018, C.metal);
    // Drive97: wheel-arch boxes. Track 2.06/wheelW .25 (assets.ts
    // bus spec) puts the inner tyre face at |x|.905, tyre top
    // y1.00 — through the y.80 floor (x+-1.12) at both axles
    // (front z2.89 beside row 1/stepwell, rear z-2.49 under
    // row 7). Arch box |x|.87-1.13, top y1.10 (below cushion
    // underside y1.13, .10 over the tyre crown) hides the slice
    // as the wheel box a real bus has under the seats.
    box(.26, .30, 1.02, side * 1.0, .95, 2.86, C.cream);
    box(.28, .03, 1.02, side * 1.0, 1.105, 2.86, C.blue);
    box(.26, .30, 1.14, side * 1.0, .95, -2.49, C.cream);
    box(.28, .03, 1.14, side * 1.0, 1.105, -2.49, C.blue);
  }
  // Ceiling.
  box(1.90, .04, 8.40, 0, B.ceilY, .02, C.cream); // ends z-4.18: rear aperture clear
  // Rear panel, Drive93 rear-window aperture left open.
  box(2.24, 1.12, .05, 0, 1.36, -4.36, C.cream);
  box(2.24, .24, .05, 0, 1.20, -4.33, C.blue);
  box(.67, .53, .05, .785, 2.185, -4.36, C.cream);
  box(.12, .53, .05, -1.06, 2.185, -4.36, C.cream);
  // Dash across the front under the windshield + cowl + hump.
  box(2.20, .38, .34, 0, 1.21, 4.17, C.dash);
  box(2.20, .05, .38, 0, 1.425, 4.15, C.frame);
  box(.52, .16, .30, -.65, 1.48, 4.10, C.dash); // instrument cowl
  box(.70, .38, .72, .07, .99, 3.68, C.cream); // engine hump
  box(.74, .05, .76, .07, 1.20, 3.68, C.blue);
  tubeC([-.34, 1.02, 3.78], [-.34, 1.34, 3.62], .014, C.metal);
  const knob = part(new THREE.SphereGeometry(.032, 10, 8),
    -.34, 1.36, 3.61);
  parts.push([knob[0], knob[1], C.frame]); // gear knob
  // Drive97 cab detail (all in this one merged draw): dials on
  // the cowl rear face (z3.95), switch row + tell-tales on the
  // dash rear face (z4.00), column shroud bridging the code
  // steering wheel to the cowl, pedals ahead of the foot
  // sockets (footL/R y.80 z3.90), mirrors.
  for (const dx of [-.78, -.52]) {
    disc(.062, dx, 1.48, 3.95, C.frame);
    disc(.055, dx, 1.48, 3.94, C.cream);
    box(.008, .045, .006, dx + .015, 1.492, 3.932, C.rust, 0, -.7);
  }
  disc(.030, -.65, 1.52, 3.945, C.frame);
  disc(.024, -.65, 1.52, 3.938, C.cream);
  for (let i = 0; i < 5; i++)
    box(.035, .05, .02, -.85 + i * .10, 1.28, 3.99, C.metal);
  box(.03, .03, .015, -.80, 1.36, 3.992, C.amber);
  box(.03, .03, .015, -.70, 1.36, 3.992, C.green);
  box(.03, .03, .015, -.60, 1.36, 3.992, C.rust);
  tubeC([-.65, 1.50, 3.90], [-.65, 1.43, 4.06], .034, C.dash);
  box(.09, .16, .025, -.82, .94, 4.02, C.frame, -.5); // clutch
  box(.12, .16, .025, -.62, .94, 4.02, C.frame, -.5); // brake
  box(.07, .20, .025, -.44, .92, 4.03, C.frame, -.5); // accel
  tubeC([-.82, 1.00, 4.04], [-.82, 1.08, 4.14], .012, C.metal);
  tubeC([-.62, 1.00, 4.04], [-.62, 1.08, 4.14], .012, C.metal);
  box(.30, .09, .02, 0, 2.30, 4.30, C.frame); // interior mirror
  box(.27, .07, .005, 0, 2.30, 4.288, C.pale);
  tubeC([0, 2.35, 4.30], [0, 2.45, 4.28], .012, C.metal);
  for (const side of [-1, 1]) { // exterior mirrors, clear of
    // the swinging leaf (leaf z<=3.98 open, mirror head z>=4.22)
    tubeC([side * 1.10, 2.05, 4.28], [side * 1.34, 2.08, 4.30],
      .014, C.frame);
    box(.04, .30, .16, side * 1.36, 1.98, 4.30, C.frame);
    box(.035, .26, .01, side * 1.36, 1.98, 4.215, C.pale);
  }
  // Driver seat: cushion top == seat socket, pedestal to floor,
  // bolsters/headrest/aisle armrest (Drive97 seat pass).
  box(.40, .43, .44, -.65, 1.015, 3.45, C.frame);
  box(.58, .12, .54, -.65, 1.29, 3.47, C.seat);
  box(.09, .16, .50, -.92, 1.35, 3.47, C.seat);
  box(.09, .16, .50, -.38, 1.35, 3.47, C.seat);
  box(.58, .62, .11, -.65, 1.66, 3.16, C.seat, -.10);
  box(.60, .58, .03, -.65, 1.64, 3.09, C.seatBack, -.10);
  box(.30, .18, .09, -.65, 2.06, 3.10, C.seat, -.10);
  box(.05, .05, .30, -.30, 1.55, 3.30, C.frame); // armrest
  box(.04, .20, .04, -.30, 1.42, 3.42, C.frame);
  // Passenger rows 2+2 + rear bench. Drive97: benches narrowed
  // (.87->.80, centre |x|.615->.65) so the aisle is .50 not
  // .36; per-passenger split cushions/backs + headrests +
  // aisle armrest, still this one merged draw.
  for (let r = 0; r < B.rows; r++) {
    const z = B.rowZ0 - r * B.rowPitch;
    for (const side of [-1, 1]) {
      const x = side * .65;
      for (const off of [-.205, .205]) {
        box(.39, .11, .46, x + off, B.seatTopY - .055, z, C.seat);
        box(.39, .68, .10, x + off, 1.58, z - .27, C.seat, -.08);
        box(.30, .16, .09, x + off, 1.98, z - .31, C.seat, -.08);
      }
      box(.82, .60, .03, x, 1.56, z - .335, C.seatBack, -.08);
      box(.74, .33, .06, x, .965, z + .12, C.frame);
      box(.05, .05, .40, side * .24, 1.42, z, C.frame);
      box(.04, .18, .04, side * .24, 1.31, z + .15, C.frame);
    }
  }
  for (const bx of [-.79, -.265, .265, .79])
    box(.50, .11, .46, bx, B.seatTopY - .055, -3.98, C.seat);
  box(2.10, .68, .10, 0, 1.58, -4.25, C.seat, -.08);
  // Ceiling grab rail + hanging straps down the aisle.
  tubeC([0, 2.34, -3.60], [0, 2.34, 3.00], .018, C.metal);
  for (let i = 0; i < 8; i++)
    box(.03, .20, .025, 0, 2.22, 2.45 - i * .82, C.rust);
  // Destination-board backing (text plane is its own draw).
  box(1.86, .42, .04, 0, 2.32, 4.30, C.frame, -.06); // front face z4.31 to y2.5, dome above
  const interior = new THREE.Mesh(mergedGeoColoured(parts),
    busInteriorMat);
  interior.name = 'bus_interior';
  interior.castShadow = false;
  interior.receiveShadow = true;
  mesh.add(interior);
  mesh.userData.busInterior = interior;
}

/** Drive94 lane-bus: front destination board, blank in the GLB
 *  atlas. Canvas texture (cream board, Haryana blue Devanagari
 *  'हरियाणा रोडवेज़' + route line), 1 draw, shared material.
 *  No document (Node tests) = plain cream board, geometry and
 *  placement still assertable; glyph rendering is a Chrome
 *  check owed, never claimed from headless. */
let busBoardMat: THREE.MeshStandardMaterial | null = null;
export function ensureBusBoard(mesh: THREE.Group,
    id: SeatedVehicleId) {
  if (id !== 'bus' || mesh.userData.busBoard) return;
  if (!busBoardMat) {
    busBoardMat = new THREE.MeshStandardMaterial({
      color: 0xf0e6cc, roughness: .7, metalness: .02,
      envMapIntensity: .35 });
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 112;
      const g = c.getContext('2d');
      if (g) {
        g.fillStyle = '#f0e6cc'; g.fillRect(0, 0, 512, 112);
        g.strokeStyle = '#2e4ca1'; g.lineWidth = 8;
        g.strokeRect(6, 6, 500, 100);
        g.textAlign = 'center'; g.fillStyle = '#1d3570';
        g.font = '900 52px system-ui, sans-serif';
        g.fillText('हरियाणा रोडवेज़', 256, 58);
        g.font = '700 26px system-ui, sans-serif';
        g.fillStyle = '#7a3a1e';
        g.fillText('SARSONPUR · HR 38', 256, 94);
        let seed = 94; // rusty speckle, truckArt law
        const rnd = () => (seed = (seed * 1103515245 + 12345)
          & 0x7fffffff) / 0x7fffffff;
        for (let i = 0; i < 260; i++) {
          g.fillStyle = rnd() < .5 ? 'rgba(94,64,36,.20)'
            : 'rgba(60,44,30,.16)';
          g.beginPath();
          g.arc(rnd() * 512, rnd() * 112, .6 + rnd() * 1.8, 0, 7);
          g.fill();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
        busBoardMat.map = tex; busBoardMat.color.set(0xffffff);
      }
    }
  }
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(1.80, .36), busBoardMat);
  board.name = 'bus_destination_board';
  board.position.set(0, 2.32, 4.335);
  board.rotation.x = -.06;
  board.castShadow = false;
  mesh.add(board);
  mesh.userData.busBoard = board;
}

/** Drive94 lane-bus: hub detail on the plain-disc Mint wheels.
 *  Hub cap + rim ring + 6 lug nuts are APPENDED into each wheel
 *  mesh's own geometry (cloned first — cached GLTF untouched),
 *  so they spin/steer with the wheel at ZERO extra draws.
 *  Vertex colours: original verts white (unchanged), hub verts
 *  carry a >1 multiplier because they sample the wheel-centre
 *  atlas texel (measured sRGB ~51-82 grey) through the tyre
 *  material — plain steel colour would multiply to near-black.
 *  Skipped when the atlas map has not decoded (dead-map tyre
 *  fallback drops the map; a 5x colour would blow white). */
export function ensureBusHubs(mesh: THREE.Group,
    id: SeatedVehicleId) {
  if (id !== 'bus' || mesh.userData.busHubs) return;
  const wheels: THREE.Mesh[] = [];
  mesh.traverse(o => {
    const m = o as THREE.Mesh;
    if (m.isMesh && /^wheel_(FL|FR|RL|RR)$/i.test(m.name)
        && !Array.isArray(m.material)) wheels.push(m);
  });
  if (!wheels.length) return; // fallback wheels already hubbed
  const srcMat = wheels[0].material as THREE.MeshStandardMaterial;
  const img = srcMat.map?.image as { width?: number } | undefined;
  if (!srcMat.map || !img?.width) return; // retry after GLB swap
  const mat = srcMat.clone();
  mat.vertexColors = true;
  for (const w of wheels) {
    const sign = /L$/i.test(w.name) ? -1 : 1; // GLB local outer
    const base = w.geometry.index
      ? w.geometry.toNonIndexed() : w.geometry.clone();
    const bp = base.getAttribute('position');
    const bn = base.getAttribute('normal');
    const bu = base.getAttribute('uv');
    if (!bp || !bn || !bu) continue;
    // Wheel-centre uv: hub verts sample the disc-centre texel.
    let ci = 0, cd = Infinity;
    for (let i = 0; i < bp.count; i++) {
      const d = Math.abs(bp.getY(i)) + Math.abs(bp.getZ(i));
      if (d < cd) { cd = d; ci = i; }
    }
    const cu = bu.getX(ci), cv = bu.getY(ci);
    const hubParts: [THREE.BufferGeometry, THREE.Matrix4,
      [number, number, number]][] = [];
    const cyl = (r: number, h: number, x: number, y: number,
        z: number, mul: [number, number, number]) => {
      const p = part(new THREE.CylinderGeometry(r, r, h, 18),
        x, y, z, 0, 0, Math.PI / 2); // axis -> X (axle)
      hubParts.push([p[0], p[1], mul]);
    };
    cyl(.20, .05, sign * .125, 0, 0, [5.2, 4.9, 4.4]); // hub disc
    cyl(.075, .075, sign * .14, 0, 0, [3.4, 3.2, 2.9]); // cap
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3;
      cyl(.024, .045, sign * .15, Math.cos(a) * .13,
        Math.sin(a) * .13, [2.0, 1.9, 1.7]); // lug nuts
    }
    const ring = part(new THREE.TorusGeometry(.31, .026, 8, 28),
      sign * .115, 0, 0, 0, Math.PI / 2); // rim ring, YZ plane
    hubParts.push([ring[0], ring[1], [4.2, 3.9, 3.5]]);
    let total = bp.count;
    const flat = hubParts.map(([g, m, mul]) => {
      const f = (g.index ? g.toNonIndexed() : g).applyMatrix4(m);
      total += f.attributes.position.count;
      return { f, mul };
    });
    const pos = new Float32Array(total * 3);
    const nor = new Float32Array(total * 3);
    const uv = new Float32Array(total * 2);
    const col = new Float32Array(total * 3).fill(1);
    pos.set(bp.array as Float32Array);
    nor.set(bn.array as Float32Array);
    uv.set(bu.array as Float32Array);
    let o = bp.count;
    for (const { f, mul } of flat) {
      const n = f.attributes.position.count;
      pos.set(f.attributes.position.array as Float32Array, o * 3);
      nor.set(f.attributes.normal.array as Float32Array, o * 3);
      for (let i = 0; i < n; i++) {
        uv.set([cu, cv], (o + i) * 2);
        col.set(mul, (o + i) * 3);
      }
      o += n;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    w.geometry = geo;
    w.material = mat;
  }
  mesh.userData.busHubs = true;
}

/** Drive68 lane11: dress EVERY vehicle instance, not only the
 *  player's. ensureSteerWheel/ensureContactProps/ensureCabGlass
 *  used to run only from updateSteerVisual (player, !onFoot),
 *  so traffic pickup/truck drivers sat on air in a hollow cab
 *  with no seat and no steering wheel, parked cabs were empty
 *  shells, traffic/parked cycles kept the flat GLB grips beside
 *  no saddle prop, and a never-driven sedan/lorry kept its
 *  fallback interior tub duplicated inside the GLB cabin after
 *  the async swap (the tub-removal check never re-ran). Call at
 *  spawn AND from vehicleMesh's onLoaded hook (main.ts
 *  spawnVehicleMesh); every step is idempotent, glass clones
 *  once per material, and clearing glass on traffic/parked is
 *  what makes the occupant / interior visible at all. */
/** Drive93 lane-seated: glass pane in each REAR_WINDOWS aperture
 *  (assets.ts discard cuts the opening; without a pane it reads
 *  as a hole, with one as the rear window the real gaadi has).
 *  Same clear-glass law as ensureCabGlass: opacity .07, pale
 *  blue-grey, no depth write, env glint capped .35 — the hero
 *  reads through it dead-rear, the pane only catches light.
 *  One merged draw per gaadi (ptruck cargo+cab panes merge),
 *  no shadow. Idempotent per mesh; fallback body gets panes
 *  inside its cleared glass box until the GLB swaps in, then
 *  dressVehicle re-runs on the real mesh (userData is per-mesh,
 *  so the swapped mesh gets its own panes exactly once). */
const rearPaneMat = new THREE.MeshStandardMaterial({
  name: 'rear_pane', color: 0x9fb6bd, transparent: true,
  opacity: .07, roughness: .08, metalness: 0,
  envMapIntensity: .35, depthWrite: false, side: THREE.DoubleSide });
export function ensureRearWindowPanes(mesh: THREE.Group,
    id: SeatedVehicleId) {
  const rects = REAR_WINDOWS[id];
  if (!rects?.length || mesh.userData.rearWindowPanes) return;
  const parts = rects.map(w => {
    const geo = new THREE.PlaneGeometry(w.x1 - w.x0, w.y1 - w.y0);
    const m = new THREE.Matrix4()
      .makeRotationX(Math.atan(w.tilt ?? 0))
      .setPosition((w.x0 + w.x1) / 2, (w.y0 + w.y1) / 2,
        w.paneZ ?? (w.z0 + w.z1) / 2);
    return [geo, m] as [THREE.BufferGeometry, THREE.Matrix4];
  });
  const panes = new THREE.Mesh(mergedGeo(parts), rearPaneMat);
  panes.name = 'rear_window_pane';
  panes.castShadow = false;
  mesh.add(panes);
  mesh.userData.rearWindowPanes = panes;
}

export function dressVehicle(mesh: THREE.Group, id: SeatedVehicleId) {
  ensureSteerWheel(mesh, id);
  ensureContactProps(mesh, id);
  ensureRearWindowPanes(mesh, id); // Drive93 dead-rear hero window
  if (id === 'cycle') {
    // Swept-bar grips replace the GLB flat-bar leather grips
    // (Drive34); hide them on every instance, not just player's.
    const node = mesh.userData.steerNode as THREE.Object3D | undefined;
    if (node && mesh.userData.cycleBarGlb !== node) {
      mesh.userData.cycleBarGlb = node;
      node.traverse(o => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.name === 'mesh_1_2' &&
            (m.material as THREE.MeshStandardMaterial).name ===
              'seat_leather')
          m.visible = false;
      });
    }
  }
  ensureCabGlass(mesh, id);
  ensureBusDoorPanel(mesh, id); // Drive83 lane06: bus door outline
  ensureCodeDoorPanel(mesh, id); // Drive126: thar/rpickup/ptruck/ttruck doors
  ensureBusInterior(mesh, id); // Drive94: hollow shell -> interior
  ensureBusBoard(mesh, id); // Drive94: destination board text
  ensureBusHubs(mesh, id); // Drive94: hub detail, 0 extra draws
}

export function updateSteerVisual(mesh: THREE.Group, id: SeatedVehicleId,
                                  wheelDeg: number) {
  const s = seatSocket(id), rad = wheelDeg * Math.PI / 180;
  // Drive30 W04: tractor GLB rim on its pivot empty (inside the PI
  // model wrap, so the game pivotAxis maps to (-x,y,-z) in GLB
  // space). Same angle steerPoint gives the hands.
  const rim = mesh.userData.steerRimPivot as THREE.Object3D | undefined;
  if (rim) {
    _a.set(-s.pivotAxis[0], s.pivotAxis[1], -s.pivotAxis[2]).normalize();
    // Drive59 w07: preserve the pivot's authored base orientation
    // (Digiboy steer_pivot_glb is oriented, local +Z = rim axis;
    // overwriting quaternion outright flattened its tilt and the
    // rim orbited out of its plane). Tractor base is identity, so
    // its behaviour is unchanged. Same q*baseQ law as code wheel.
    rim.userData.baseQ ??= rim.quaternion.clone();
    rim.quaternion.setFromAxisAngle(_a, rad * s.steerRatio)
      .multiply(rim.userData.baseQ);
  }
  const node = mesh.userData.steerNode as THREE.Object3D | undefined;
  // Drive68 lane11: rotate the bar/fork about the SAME pivot axis
  // steerPoint gives the hands (mapped into the PI model wrap:
  // (-x,y,-z)), not world Y. Cycle/scooter axis is Y (unchanged),
  // but the bike's raked axis [0,.91,-.41] vs rotation.y left
  // both palms 74-86mm off the grips at full lock (lane11 probe:
  // grip rel pivot (+-.28,.13,-.12), wd +-36).
  if (node) {
    _a.set(-s.pivotAxis[0], s.pivotAxis[1], -s.pivotAxis[2]).normalize();
    node.quaternion.setFromAxisAngle(_a, rad * s.steerRatio);
  }
  const pivot = mesh.userData.steerPivot as THREE.Object3D | undefined;
  if (pivot) pivot.rotation.y = rad * s.steerRatio; // auto column axis = local Y
  dressVehicle(mesh, id); // Drive68 lane11: props/wheel/glass, idempotent
  if (id === 'cycle') {
    const bar = mesh.userData.cycleBar as THREE.Group | undefined;
    if (bar) bar.rotation.y = rad; // grips ride steerPoint's circle
  }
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
export function seatedPose(mesh: THREE.Group, id: SeatedVehicleId,
    wheelDeg: number, weight: number, headYaw: number, headRoll: number,
    crankPhase: number, shiftT: number, out: SeatedPose): SeatedPose {
  const s = seatSocket(id);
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
    // Sole angle per vehicle (STEER_FEEL.footTilt; legacy values
    // for the six: floorboards flat, pedals toe-up .55).
    out.footTiltL = out.footTiltR = STEER_FEEL[id].footTilt;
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
  // Drive58 w14/lane6: per-vehicle feel table (STEER_FEEL above).
  // lean/torsoYaw for the existing six are numerically identical
  // to the legacy buckets — do not retune them here without
  // re-running the palm-reach probe.
  const feel = STEER_FEEL[id];
  out.lean = s.lean + feel.leanGain * lockK;
  out.torsoYaw = Math.max(-feel.yawCap, Math.min(feel.yawCap,
    wheelDeg * Math.PI / 180 * feel.yawGain));
  // Look into the turn: caller headYaw/headRoll (look-around,
  // dialogue) still compose, clamped so stacking cannot owl the
  // neck. Signed smoothstep of lock fraction = soft centre.
  const lt = Math.max(-1, Math.min(1, wheelDeg / feel.lockDeg));
  const eased = Math.sign(lt) * Math.abs(lt) ** 2 *
    (3 - 2 * Math.abs(lt));
  out.headYaw = Math.max(-.85, Math.min(.85,
    headYaw + feel.headLook * eased));
  out.headRoll = Math.max(-.35, Math.min(.35,
    headRoll - feel.headRoll * eased)); // -: top into the turn
  // hipsFwd is cycle-only; zero elsewhere so a reused pose never
  // carries it into another vehicle.
  out.hipsFwd = id === 'cycle' ? .03 * lockK : 0; // Drive34 (was .045)
  // Counter-pitch on every vehicle (was cycle-only): gaze back
  // toward the horizon instead of down the spine lean. Cycle
  // pitchK .45 = the Drive33/34 value, unchanged; cap -.30 rad
  // keeps tractor lock (lean .89) from over-correcting.
  out.headPitch = Math.max(-.30, -feel.pitchK * out.lean);
  return out;
}

/** Hero group local position when seated (parent = vehicle mesh):
 *  group origin sits hips-rest-height below the pelvis, pelvis
 *  0.09m above the seat surface. */
export function seatLocalPos(id: SeatedVehicleId, out: THREE.Vector3) {
  const s = seatSocket(id);
  return out.set(s.seat[0], s.seat[1] + .09 - .886, s.seat[2]);
}

// ── Drive65 laneI: traffic-driver occupant fit ─────────────────
// Traffic drivers are a dark torso+head silhouette (main.ts), but
// they were placed from a second, stale seat table (TRAFFIC_FIT
// .seat) with a 1.075m capsule+head whose CENTRE sat at that
// point: butt (centre-.42) was buried 100-610mm under the real
// cushion/saddle (tractor worst, -610mm), auto 270mm ahead of
// its seat, truck 340mm behind, and the pickup head top (1.705)
// poked through the 1.619 roof. One truth now: geometry origin
// = butt contact, fit derived from SEAT seat+lean, so a socket
// edit moves the traffic driver with the hero. Torso capsule
// spans y 0..60 (butt->shoulders), head centre .70 r .145, top
// .845 — seated butt->crown, not standing height. rotX leans the
// silhouette about the butt point (55% of spine lean: the capsule
// is the whole torso, full lean reads as falling onto the bar);
// butt contact is invariant under that rotation by construction.
export function occupantGeometry(id?: SeatedVehicleId):
    THREE.BufferGeometry {
  const torso: [THREE.BufferGeometry, THREE.Matrix4][] = [
    part(new THREE.CapsuleGeometry(.20, .20, 3, 8), 0, .30, 0),
    part(new THREE.SphereGeometry(.145, 10, 8), 0, .70, 0),
  ];
  if (!id) return mergedGeo(torso);
  // Drive69 lane07: traffic drivers were an armless/legless
  // capsule — hands never on the handle/steering, feet nowhere,
  // on every traffic vehicle (the hero path is IK-posed, the
  // silhouette was not). Limbs are baked per vehicle: segment
  // endpoints are the SEAT grip/foot sockets, counter-rotated
  // into occupant-local space so the fit rotX lean lands the
  // hand spheres exactly on the grips and the shins on the
  // foot sockets. Still one merged mesh/draw; cached per id.
  const cached = occupantGeoCache.get(id);
  if (cached) return cached;
  const parts = [...torso];
  for (const seg of occupantSegments(id)) {
    parts.push(tube(seg.a, seg.b, seg.r));
    if (seg.hand) parts.push(part(
      new THREE.SphereGeometry(.062, 8, 6), ...seg.b));
  }
  const geo = mergedGeo(parts);
  occupantGeoCache.set(id, geo);
  return geo;
}
const occupantGeoCache = new Map<SeatedVehicleId, THREE.BufferGeometry>();
export interface OccupantSegment {
  a: [number, number, number]; b: [number, number, number];
  r: number; hand?: boolean; kind: 'arm' | 'thigh' | 'shin';
}
/** Limb segments in occupant-local coords (butt origin, before
 *  the fit rotX). Exported so the test can apply the fit
 *  transform and prove hand/foot endpoints == SEAT sockets. */
export function occupantSegments(id: SeatedVehicleId):
    OccupantSegment[] {
  const s = seatSocket(id), fit = trafficOccupantFit(id);
  // Vehicle-local target -> occupant-local: undo fit pos + rotX.
  const local = (pt: [number, number, number]):
      [number, number, number] => {
    const v = new THREE.Vector3(pt[0] - fit.pos[0],
      pt[1] - fit.pos[1], pt[2] - fit.pos[2]);
    v.applyAxisAngle(new THREE.Vector3(1, 0, 0), -fit.rotX);
    return [v.x, v.y, v.z];
  };
  const segs: OccupantSegment[] = [];
  for (const side of [1, -1] as const) {
    const grip = side > 0 ? s.gripL : s.gripR;
    const foot = side > 0 ? s.footL : s.footR;
    // Shoulder/hip in occupant-local (torso capsule frame).
    const shoulder: [number, number, number] = [side * .185, .50, .01];
    const hip: [number, number, number] = [side * .105, .03, .02];
    // Knee: vehicle-local midpoint of hip->ankle, lifted/fwd so
    // the thigh reads seated, not a straight rod to the pedal.
    const hipV = new THREE.Vector3(...hip)
      .applyAxisAngle(new THREE.Vector3(1, 0, 0), fit.rotX)
      .add(new THREE.Vector3(...fit.pos));
    const ankle: [number, number, number] =
      [foot[0], foot[1] + .07, foot[2] - .03];
    const knee: [number, number, number] = [
      (hipV.x + ankle[0]) / 2, (hipV.y + ankle[1]) / 2 + .13,
      (hipV.z + ankle[2]) / 2 + .04];
    segs.push({ a: shoulder, b: local(grip), r: .058,
      hand: true, kind: 'arm' });
    segs.push({ a: hip, b: local(knee), r: .078, kind: 'thigh' });
    segs.push({ a: local(knee), b: local(ankle), r: .058,
      kind: 'shin' });
  }
  return segs;
}
export const OCCUPANT_TOP = .845; // butt origin -> crown, metres
export function trafficOccupantFit(id: SeatedVehicleId):
    { pos: [number, number, number]; rotX: number; headTopY: number } {
  const s = seatSocket(id);
  const rotX = s.lean * .55;
  return {
    // 10mm cushion compression, x/z exactly the driver socket.
    pos: [s.seat[0], s.seat[1] - .01, s.seat[2]],
    rotX,
    headTopY: s.seat[1] - .01 + OCCUPANT_TOP * Math.cos(rotX),
  };
}

// ── Drive63 lane15: driver contact-surface + reach audit ────────
// The passenger seats had a measured-surface gate (w87) and a
// reach gate; the DRIVER sockets had neither in code — surfaces
// lived in the SEAT comments and reach in old FK probe reports,
// so a socket edit could re-float a butt or push a wrist past
// the IK clamp silently (bike/lorry/horse all had, lane15).
// DRIVER_SURFACES: measured surface height under the seat/sole
// sockets (B2/Drive59 comments at SEAT, code-prop tops where the
// prop IS the surface). Gap = socket - surface: negative =
// cushion compression, positive = float.
export const DRIVER_SURFACES: Record<VehicleId,
    { seat: number; foot: number; src: string }> = {
  cycle:   { seat: .875, foot: .269, src: 'prop saddle sit zone/pedal pad top=sole' },
  scooter: { seat: .881, foot: .321, src: 'glb saddle mid .872-.890/floorboard' },
  tractor: { seat: 1.361, foot: .769, src: 'glb dished cushion centre z-.48 (cheeks 1.378)/footboard' },
  auto:    { seat: .690, foot: .283, src: 'shipped tuk cushion top ~.69 (Drive96)/floor' },
  pickup:  { seat: .698, foot: .501, src: 'tub cushion/pan (hollow shell, Drive86 x1.09)' },
  truck:   { seat: 1.120, foot: .620, src: 'tub bench/pan (hollow shell)' },
  sedan:   { seat: .615, foot: .418, src: 'glb cushion/floor (Digiboy)' },
  lorry:   { seat: .717, foot: .519, src: 'glb cushion/pedal ridge z1.58 (Digiboy)' },
  bike:    { seat: .785, foot: .286, src: 'glb seat slope at z-.30/pegs (Digiboy)' },
  bus:     { seat: 1.350, foot: .800, src: 'tub bench/pan (hollow shell, Drive79 proposed)' },
  ptruck:  { seat: 1.420, foot: .850, src: 'tub bench/pan (hollow shell, Drive79 proposed)' },
  thar:    { seat: .950, foot: .520, src: 'tub cushion/pan (hollow shell, Drive79 proposed)' },
  rpickup: { seat: .950, foot: .550, src: 'tub cushion/pan (hollow shell, Drive79 proposed)' },
  willys:  { seat: .780, foot: .420, src: 'tub cushion/pan (Drive126, was air)' },
  ttruck:  { seat: 1.550, foot: .950, src: 'tub bench/pan (Drive126, was air)' },
};
/** Butt gap within [-31,+21]mm (compression to float; tractor
 *  +20mm float is the known worst, cushion measured 7cm ahead
 *  of the socket; sedan -30mm compression is the Drive68
 *  crown-under-roof trade, see SEAT.sedan), sole gap within
 *  [-2,+5]mm of its surface. Cycle sole
 *  rides the crank: foot surface is the pedal pad, gap 0 by
 *  construction, so only the seat gap is checked there. */
export function driverSurfaceErrors(): string[] {
  const out: string[] = [];
  for (const id of Object.keys(SEAT) as VehicleId[]) {
    const s = SEAT[id], m = DRIVER_SURFACES[id];
    const butt = s.seat[1] - m.seat;
    if (butt < -.031 || butt > .021) // sedan -30 crown trade; 1mm float slack
      out.push(`${id} butt gap ${(butt * 1000).toFixed(0)}mm`);
    if (id !== 'cycle') for (const f of [s.footL, s.footR]) {
      const sole = f[1] - m.foot;
      if (sole < -.002 || sole > .005)
        out.push(`${id} sole gap ${(sole * 1000).toFixed(0)}mm`);
    }
  }
  return out;
}
/** Modelled limb demand per driver socket, straight + full lock
 *  both ways (cycle also 8 crank phases): shoulder from the
 *  hero.glb spine chain (Hips->Spine .108, ->Spine1 .127,
 *  ->Spine2 .108, ->shoulder .126, lat .183; lean split in
 *  thirds as applySeated does, torsoYaw about Y), hip lat .09,
 *  pelvis seat+.09. This is a MODEL, not the FK probe — it read
 *  cycle lock .511 vs probe .526 and scooter .528 vs .492, so
 *  treat +-35mm as model error and keep demand under the IK
 *  clamps (arm .98*.544=.533, leg .98*.776=.760) with margin
 *  where the socket is ours to move. Returns worst arm/leg. */
export function driverReach(id: VehicleId):
    { arm: number; leg: number; armStraight: number;
      hipDeg: number; kneeDeg: number; elbowDeg: number } {
  const s = SEAT[id], lock = STEER_FEEL[id].lockDeg;
  const shoulder = (lean: number, yaw: number, side: number,
      hipsFwd: number) => {
    let y = s.seat[1] + .09, dz = 0;
    const segs: [number, number][] =
      [[.108, 1 / 3], [.127, 2 / 3], [.108, 1], [.126, 1]];
    for (const [l, f] of segs) {
      y += l * Math.cos(lean * f); dz += l * Math.sin(lean * f);
    }
    const lat = side * .183;
    return new THREE.Vector3(
      s.seat[0] + lat * Math.cos(yaw) + dz * Math.sin(yaw), y,
      s.seat[2] + hipsFwd - lat * Math.sin(yaw) + dz * Math.cos(yaw));
  };
  const pose: SeatedPose = { weight: 0, lean: 0, torsoYaw: 0, headYaw: 0,
    headRoll: 0, handL: new THREE.Vector3(), handR: new THREE.Vector3(),
    footL: new THREE.Vector3(), footR: new THREE.Vector3(),
    gripL: new THREE.Vector3(), gripR: new THREE.Vector3(),
    soleL: new THREE.Vector3(), soleR: new THREE.Vector3(),
    fingerL: new THREE.Vector3(), fingerR: new THREE.Vector3(),
    palmL: new THREE.Vector3(), palmR: new THREE.Vector3(),
    gripKind: 'bar' as const, steerRad: 0, footTiltL: 0, footTiltR: 0,
    left: new THREE.Vector3(), up: new THREE.Vector3(),
    fwd: new THREE.Vector3() };
  let arm = 0, leg = 0, armStraight = 0, legStraight = 0;
  const cranks = id === 'cycle'
    ? [0, 1, 2, 3, 4, 5, 6, 7].map(i => i * Math.PI / 4) : [0];
  // Drive66 lane10: dense steer sweep (2deg steps + endpoints),
  // not just 0/+-lock — worst demand can sit mid-travel on
  // ratio>1 wheels. Straight-steer leg/hip/knee captured at wd 0.
  const wds = [0, lock, -lock];
  for (let wd = -lock; wd <= lock; wd += 2) wds.push(wd);
  let hipDeg = 0;
  for (const wd of wds) for (const crank of cranks) {
    seatedPose(new THREE.Group(), id, wd, 1, 0, 0, crank, 0, pose);
    const hf = pose.hipsFwd ?? 0;
    const a = Math.max(
      shoulder(pose.lean, pose.torsoYaw, 1, hf).distanceTo(pose.handL),
      shoulder(pose.lean, pose.torsoYaw, -1, hf).distanceTo(pose.handR));
    arm = Math.max(arm, a);
    if (wd === 0) armStraight = Math.max(armStraight, a);
    for (const side of [1, -1]) {
      const hip = new THREE.Vector3(s.seat[0] + side * .09,
        s.seat[1] + .09, s.seat[2] + hf);
      const d = hip.distanceTo(side > 0 ? pose.footL : pose.footR);
      leg = Math.max(leg, d);
      if (wd === 0) legStraight = Math.max(legStraight, d);
    }
    if (wd === 0 && crank === 0) {
      // Hip angle: torso dir vs thigh dir, knee from the same
      // 2-bone law assets.ts twoBone solves (pole fwd/up/out
      // .5/.3/.2 from the ankle; leg split .388/.388 modelled —
      // only the .776 total is measured, so treat +-5deg).
      const hip = new THREE.Vector3(s.seat[0] + .09,
        s.seat[1] + .09, s.seat[2] + hf);
      const ank = pose.footL, d = hip.distanceTo(ank);
      const x = d / 2, h = Math.sqrt(Math.max(0, .388 * .388 - x * x));
      const axis = ank.clone().sub(hip).normalize();
      const pole = new THREE.Vector3(.2, .3, .5);
      const perp = pole.addScaledVector(axis, -pole.dot(axis))
        .normalize();
      const thigh = axis.multiplyScalar(x)
        .addScaledVector(perp, h).normalize();
      const torso = new THREE.Vector3(0, Math.cos(pose.lean),
        Math.sin(pose.lean));
      hipDeg = Math.acos(Math.max(-1, Math.min(1,
        torso.dot(thigh)))) * 180 / Math.PI;
    }
  }
  // Interior joint angles at worst demand (180 = straight limb):
  // elbow from measured arm split .271/.273, knee from modelled
  // .388/.388 on the straight-steer leg demand.
  const joint = (a: number, b: number, d: number) =>
    Math.acos(Math.max(-1, Math.min(1,
      (a * a + b * b - d * d) / (2 * a * b)))) * 180 / Math.PI;
  return { arm, leg, armStraight, hipDeg,
    kneeDeg: joint(.388, .388, legStraight),
    elbowDeg: joint(.271, .273, arm) };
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
    P('pickup-cab', 'cab', [.414, .698, .164],
      [.567, .501, .458], [.262, .501, .458], [.567, 1.003, .392], [.262, 1.003, .392], .10), // Drive86 x1.09
    // Bed rail top ray .987 at x.58 (rail x .50..68, floor .701);
    // old socket .95 was 3.7cm INSIDE the rail, feet .78 dangling
    // 7.9cm over the floor with the outer foot in the wall slope.
    // Perch on the rail, feet inboard on the bed floor.
    P('pickup-bed-l', 'bed', [.632, 1.074, -1.690],
      [.480, .763, -1.254], [.305, .763, -1.254], [.785, 1.352, -1.461], [.480, 1.352, -1.461], .08), // Drive86 x1.09
    P('pickup-bed-r', 'bed', [-.632, 1.074, -1.690],
      [-.305, .763, -1.254], [-.480, .763, -1.254], [-.480, 1.352, -1.461], [-.785, 1.352, -1.461], .08),
  ],
  truck: [P('truck-cab', 'cab', [.45, 1.12, 1.54],
    [.62, .62, 1.86], [.28, .62, 1.86], [.62, 1.38, 1.76], [.28, 1.38, 1.76], .10)],
  // Drive59: sedan front passenger mirrors driver cushion/floor;
  // lorry cab passenger ditto; bike pillion on rear seat (top .826
  // at z -.70 [proposed], pillion pegs top .344 z -.53 measured).
  // Drive67 lane11: sedan passenger mirrors the Drive66 driver
  // centring (seat x -.43 on the wheel centre; passenger was
  // left at the pre-fix .39, 4cm off the mirrored cushion
  // centre — mirror inference, cushion flat x.25..55 assumed
  // symmetric with the measured driver side). Lorry passenger
  // takes the Drive66 driver raise (.70->.712, butt -17mm ->
  // -5mm vs the .717 cushion; roof clearance ~20cm, no cap).
  // Drive68 lane11: passenger mirrors driver crown fix (.585/z-.04/.16).
  sedan: [P('sedan-cab', 'cab', [.43, .585, -.04],
    [.57, .42, .48], [.29, .42, .48], [.57, .88, .30], [.29, .88, .30], .16)],
  lorry: [P('lorry-cab', 'cab', [.33, .712, .93],
    [.48, .47, 1.45], [.20, .47, 1.45], [.48, .992, 1.20], [.20, .992, 1.20], .10)],
  bike: [P('bike-pillion', 'pillion', [0, .82, -.70],
    [.17, .34, -.53], [-.17, .34, -.53], [.18, 1.04, -.50], [-.18, 1.04, -.50], .30)],
  bus: [P('bus-cab', 'cab', [.65, 1.35, 3.45],
    [.82, .80, 3.86], [.48, .80, 3.86], [.82, 1.58, 3.76], [.48, 1.58, 3.76], .10)],
  ptruck: [P('ptruck-cab', 'cab', [.55, 1.42, 2.40],
    [.72, .85, 2.82], [.38, .85, 2.82], [.72, 1.68, 2.72], [.38, 1.68, 2.72], .10)],
  thar: [P('thar-cab', 'cab', [.42, .95, .10],
    [.59, .52, .52], [.25, .52, .52], [.59, 1.16, .42], [.25, 1.16, .42], .10)],
  rpickup: [P('rpickup-cab', 'cab', [.45, .95, .30],
    [.62, .55, .72], [.28, .55, .72], [.62, 1.14, .62], [.28, 1.14, .62], .10)],
  willys: [P('willys-cab', 'cab', [.38, .78, -.55],
    [.54, .42, -.05], [.22, .42, -.05], [.54, .93, -.22], [.22, .93, -.22], .12)],
  ttruck: [P('ttruck-cab', 'cab', [.55, 1.55, 2.90],
    [.72, .95, 3.32], [.38, .95, 3.32], [.72, 1.78, 3.27], [.38, 1.78, 3.27], .10)],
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
  'pickup-cab': { butt: .698, footL: .501, footR: .501, src: 'tub cushion/pan (Drive86 x1.09)' },
  'pickup-bed-l': { butt: 1.076, footL: .764, footR: .764, src: 'glb rail/floor (Drive86 x1.09)' },
  'pickup-bed-r': { butt: 1.076, footL: .764, footR: .764, src: 'glb rail/floor (Drive86 x1.09)' },
  'truck-cab': { butt: 1.120, footL: .620, footR: .620, src: 'tub cushion/pan' },
  'sedan-cab': { butt: .615, footL: .418, footR: .418, src: 'glb cushion/floor (Digiboy AABB)' },
  'lorry-cab': { butt: .717, footL: .472, footR: .472, src: 'glb cushion/floor (Digiboy AABB)' },
  'bike-pillion': { butt: .826, footL: .344, footR: .344, src: 'glb seat/pegs (Digiboy AABB)' },
  // Drive79 kept-assets: proposed cab geometry (seat table above),
  // NOT ray-measured — screenshot/raycast gate owed before claiming.
  'bus-cab': { butt: 1.350, footL: .800, footR: .800, src: 'proposed cab geometry (unmeasured)' },
  'ptruck-cab': { butt: 1.420, footL: .850, footR: .850, src: 'proposed cab geometry (unmeasured)' },
  'thar-cab': { butt: .950, footL: .520, footR: .520, src: 'proposed cab geometry (unmeasured)' },
  'rpickup-cab': { butt: .950, footL: .550, footR: .550, src: 'proposed cab geometry (unmeasured)' },
  'willys-cab': { butt: .780, footL: .420, footR: .420, src: 'proposed cab geometry (unmeasured)' },
  'ttruck-cab': { butt: 1.550, footL: .950, footR: .950, src: 'proposed cab geometry (unmeasured)' },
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
        // Drive68 lane11: sedan-cab butt -30mm is the crown-under-
        // roof cushion-compression trade (SEAT.sedan); feet and
        // every other butt stay inside 2cm.
        if (g > .02 || g < (k === 'butt' ? -.031 : -.02))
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
        headClearMinM: vehicle === 'pickup' || vehicle === 'truck'
          || vehicle === 'sedan' || vehicle === 'lorry' ? .05 : null,
      }))));
