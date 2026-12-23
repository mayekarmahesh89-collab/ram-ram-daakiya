# Drive78 lane08 pickup/carry + seated hero — REPORT (worst first)
Base f62b966, scratch commit 6cf5945, PATCH.diff vs f62b966.
Gate0 UNPASSED; headless != feel/FPS/sound; Opus NOT run.
No panel/GitHub/purchases/label/downloads. Pins unwaived (none changed).

## Worst flaw found + FIXED: heavy parcel hands buried in the box
Steady-carry hand targets were fixed x=±.15/.17/.17 while the parcel
mesh scales by kind (main.ts kindScale == carryPose loadScale
.92/1/1.18, box .34 wide). Palm centre (wrist+.04·fingerDir) signed
gap to the scaled box wall, measured by probe on base:
- parcel-heavy: **-32mm** (wall at ±.201, hands at ±.17 — hands
  visibly clipped inside the parcel sides)
- parcel-fragile: -10mm, parcel-normal: -7mm
Root hole: carryPose.test only asserted |handL.x| <= halfW+.01,
so "inside the box" passed.
Fix (carryPose.ts SPEC only): wrist x = halfW+.008 per kind
(.164/.178/.209), palm lands on the side wall. After: gap
+1.7/+2.1/+2.5mm invariant across speed/phase/carryT sweep
(sway/bob move hands+load together); reach .471/.515/.513m,
inside the .525 contract (IK clamp untouched).

## Seated hero audit (per vehicle, measured, no change)
- Open (cycle/scooter/tractor/bike): no glass, hero scale 1
  (attachSeated), crown~1.60-2.17, arm demand .46-.51 vs .533 clamp.
- Cab (auto/pickup/truck/sedan/lorry): GLB glass material is
  literally named `glass` in all five (parsed GLB JSON), so
  ensureCabGlass matches; dressVehicle runs at spawn + onLoaded
  for every instance; cleared to opacity .20, transparent,
  depthWrite false, alphaTest 0; headlights_glass untouched.
  Crown: pickup 1.555 < 1.619 glass line; sedan 1.495 < ~1.505
  roof skin (grazes liner, by Drive68 design).
- **Residual (next cell, integrator decision):** glass is
  DoubleSide (GLB doubleSided + assets.ts sets DoubleSide), so
  each pane blends front+back: per-pane alpha .36, rear+
  windshield **.59 effective veil** vs .36 intended at opacity
  .20 — this is the "faint hero in cab" read. FrontSide is
  unsafe: pane normals are mixed (auto outward-frac .48, one
  truck pane inward — parsed GLB normals), panes would vanish
  from some angles. Correct fix is opacity .20->.11 (restores
  intended .36 two-pane veil), but three existing tests pin
  .20 exactly (seated.test, seatingDrive68/69) — not waived
  here; integrator to change value+pins together deliberately.
  New test pins the .59 bound so it can't drift silently.
- heroHiddenInView hides hero only in hood/driver views while
  driving (not on foot/riding/dialogue/entry) — correct.

## Carry audit (rest)
P01 grips (boxGrips/carryGripsLocal) already scale with
parcelHalf() — pickup/lift contact was correct; only the steady
carryPose SPEC hands didn't. Grass head/shoulder grip hands sit
on the bundle (free hand correctly unloaded); no change.

## Tests
New `src/world/drive78CarrySeated.test.ts` (wired once into
package.json test chain): palm-on-wall + reach sweep all parcel
kinds; cab-glass clearing + lens untouched + crown clearance
all cab vehicles; veil bound.
Targeted, all rc=0: carryPose, carryWiring, carryContact,
pickup, pickupHandIk, seated (1628 PASS), seats,
seatingDrive68/69/70/71, drive78CarrySeated. `tsc --noEmit` rc=0.
Full npm test NOT run (integrator owns the one full run).
