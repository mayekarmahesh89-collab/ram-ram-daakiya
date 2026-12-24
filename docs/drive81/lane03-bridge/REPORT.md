# Drive81 lane03 — bridge drive + camera: REPORT (worst first)

Gate0 UNPASSED until Ratin drives in real Chrome; headless/sim != feel/FPS/sound.
Base: integrator tree `drive79/integrator/repo` plain-read only, untouched
(integrator da179d2c running; HEAD moved df7a8610 -> 48ee6eaa -> 651f68b6
during this lane 22:40–22:49 GMT). File sha256 at probe time: chase.ts
65b060cc…, testLoop.ts 563cae84…, main.ts f98f22a4…, obstacle.ts 9b63872d…,
height.ts 714c462d…, drive79Bridge.test.ts 1586231e…. Work only in
`drive81/lane03-bridge/`. No panel/GitHub/label. No execution-risk flag fired.

## Worst first

1. **Still no bridge-drive frame / no real-Chrome crossing.** Drive80 tester
   rank-2 MISSED (pickup never reached deck in 240 s wall, ~60x SwiftShader
   slow-mo) remains unproven in-game, not proof of stuck. Everything below is
   sim/geometry evidence that the corridor is open; the frame + Ratin's drive
   are still owed. Do not call bridge fixed for Ratin until he crosses both
   bridges both ways in Chrome.
2. **Regression guard covered only 9/13 vehicle classes.** `drive79Bridge.test.ts`
   FOOT table predates bus/ptruck/thar/rpickup — bus is the widest/longest
   gaadi (half 3.6, r 1.25) and was unguarded. PATCH.diff adds the 4 classes;
   apply-checked on a fresh copy of the integrator file, 116 -> 160/160 PASS.
3. **Camera test fixtures are stale** (not patched, integrator's call):
   drive72/drive78 camera tests still model the pre-79/F full-width abutment
   box (hw 4.8) and omit wing walls. Height-aware sightline makes the result
   identical (top -.02), but the fixture no longer matches what main passes.
   This lane's camera probe uses the actual current geometry (below).
4. **Heading wiggle beside a parked truck on the bridge** still arcs the lens
   (deflect up to 38.9deg, travel 4.58 rad/20 s, mode-boundary crossings 6 by
   |deflect|>.3 count) — but bounded: max one-frame jump 0.145 m, no side
   flips, min horiz 4.46 m (Drive78 numbers reproduced). This is the slide-
   around working beside a real tall obstacle while the player wiggles
   heading ±51deg, not a bridge-geometry auto-change.
5. **4 mm lip at ramp foot**: height.ts ramp ends .064 @|z|=6.55, road datum
   .060 — a 4 mm step, max |dy|/.05 m sample .0040. Tyre/boot-irrelevant;
   gradient-resistance sample (main.ts ±2.2 m) max |grade| .0102 (1%).
   Deck/ramp itself: .105 deck, 3.3% approach grade, no step at deck edge.

## Crossing probe (probe.py/probe.txt, lane-authored, imports nothing)

Constants transcribed from testLoop.ts:5042-5068 (deck steppable y1=.10,
parapet capsules x=bx±4.35 r.25 y[.1,.88], abutment side stubs
bx±4.45/±4.95 hw.35 hd.425 y[-.52,-.02], wing walls r.22 y[-.34,.3]),
main.ts FOOTPRINT (13 classes), obstacle.ts response law (hard blocks unless
h<=rollOverM and footprintR<=smallR; deck skipped by VEHICLE_STEP_OVER_M=.2),
collision.ts footprintOffsets. 79/F stubs confirmed present in integrator tree.

- Straight sweep z[-14,14] step .05, heading both ways, lat -2..2 step .5:
  ALL 13 classes clear. Min clearance (worst lat ±2): bus +0.850 m,
  ptruck +0.880, truck +1.000, rpickup +1.080, thar +1.140, pickup/tractor
  +1.150, sedan +1.180, lorry +1.220, auto +1.350, bike +1.740, scooter
  +1.750, cycle +1.780 — all vs parapet, none vs abutment/wingwall/deck.
- Curved road-centreline approach (ellipse 95x65, tangent heading, lat
  -2..2, both bridges, both directions, 8,340 samples/class): ALL clear,
  0 blocked samples every class. Tightest is the inside-of-curve lat -2
  line past the abutment stub corner: bus +0.495 m, ptruck +0.525,
  truck +0.645, rpickup +0.725, thar +0.785, pickup +0.795, tractor +0.796,
  sedan +0.825, lorry +0.865, auto +0.995, bike +1.385, scooter +1.395,
  cycle +1.425. Traffic lane is lat 1.7 (main.ts trafficPose), inside this
  envelope; two buses opposite lanes (±1.7) keep 0.9 m side gap.
- Walk r=.35 footY-gated, lat -3..3: clear, min +0.750 m vs parapet.
- Corridor: parapet inner face |dx|=4.10 = stub inner edge; max centre lat
  before parapet contact bus 2.85 m, ptruck 2.88, truck 3.00, others >=3.08.
  Walls retained (79/F test): parapet/wingwall still block sideways/corner.

Conclusion: no remaining bridge-corridor wall for any class in sim. The
79/F buried-abutment removal is the whole fix; nothing else in the corridor
(deck, parapets, stubs, wing walls, ramp, grade, surface=pucca onBridge)
blocks or scrubs a crossing at lat <=2.

## Camera-on-bridge probe (probe-camera.mjs/.txt)

Drives a byte-copy of integrator chase.ts (sha above) with geometry as main
passes it: legacy parapet/wingwall circle chains (n=32 cap), abutment stub
boxes, deck excluded (isLowStep), parked/traffic boxes with roof heights.
Analytic reason it is clean: clearOfSight threshold at ray entry is
ty+1.4-.18; parapet top .88, wingwall .30, stub -.02 all sit below it for
foot (ty≈.105) and vehicle targets, so bridge pieces contribute zero
pull-in/slide. Measured (60 Hz, after settle):

- Walk E/W centre, reverse, near parapet (x98.8), curved centreline:
  flips 0, signFlips 0, deflect 0.0deg, minHoriz 4.71 m, maxJump 0.027 m.
- Walk turn 0->180deg on deck: deflect max 3.3deg, maxJump 0.063 m.
- Walk jump on deck (lift .72, 2 jumps): flips 0, maxJump 0.033 m, maxY 3.26.
- Walk past parked sedan / parked bus / traffic-lane bus on bridge: flips 0,
  deflect 0, maxJump 0.027 m.
- Drive pickup/bus/truck/ptruck/sedan/bike E both directions 8 m/s, curved
  centreline, bus left-lane lat1.7, bus slow 2 m/s, pickup past parked/
  traffic-lane bus: flips 0, deflect <=0.6deg, minHoriz = full framing
  (pickup 6.51, bus 11.67, truck 8.19, ptruck 9.98, sedan 6.32, bike 5.17 m),
  maxJump 0.133–0.139 m (= 8 m/s target travel/frame, lens follows rigidly).
- Reverse across bridge -2 m/s pickup: deflect 33.4deg = intended reverse
  swing, maxJump 0.064 m, no flips.
- Wiggle beside parked truck: see worst-first #4 (bounded, no side flip).

Conclusion: bridge geometry no longer auto-changes the camera in sim, walk
or drive, either direction, including jump/turn. Remaining camera motion on
a bridge is only the by-design slide-around tall vehicles + reverse swing.

## Targeted tests (copies in own scratch, integrator untouched)

- drive79Bridge.test.ts (integrator copy): 116/116 PASS; with PATCH.diff
  applied to a fresh copy: 160/160 PASS (git apply --check clean).
- drive72CameraJump.test.ts (copy + chase/heroActions copies): PASS all,
  incl. bridge walk centre minD=4.71 jump=0.027 defl=0.0deg, near-parapet
  same, turn bounded, jump apex .717/air .650s, lens rise .394 dip .003.
- Full npm test / tsc / bundle / panel: integrator's chain, not run here.

## Deliverables in lane03-bridge/

REPORT.md (this), PATCH.diff (test-coverage only, apply-checked),
probe.py + probe.txt, probe-camera.mjs + probe-camera.txt, chase-copy.ts
(byte-copy probed), testcopy/ + applycheck/ (scratch copies).
Integrator: apply PATCH.diff (rebuild/src/world/drive79Bridge.test.ts),
optionally refresh drive72/78 camera fixtures to stub+wingwall geometry,
re-shoot bridge-drive frame, and put Ratin across both bridges both ways
in real Chrome — feel/FPS/sound unverified until then.
