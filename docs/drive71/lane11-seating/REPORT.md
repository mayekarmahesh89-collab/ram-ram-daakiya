# Drive71 lane11 — seating sweep (scratch only)

Base: `rebuild/` via `git archive 3063467` from
`hidden_files/drive35/integrator/repo` into scratch only; shared
repo/panel untouched. Gate0 UNPASSED; headless != feel; Opus 5.5
NOT run. Limbed traffic occupant (Drive69 lane07) already in base
— not duplicated. Deliverables: `PATCH.diff` (repo-root paths,
apply-verified on pristine 3063467 extract, new test re-run there
90 PASS), this report.

## Instance sweep (counts by name)

- Player: 1 instance, 9 types switchable (cycle, scooter,
  tractor, auto, pickup, truck, sedan, lorry, bike); driver
  sockets/palm law/reach gated (seated 1628 PASS). Hero visible
  seated chase/close/top, hidden only hood/driver while driving
  (views gate, re-checked all 5 views x onFoot/riding/dlg/entry).
- Parked seed: 9 instances, 1 each of the 9 types, empty correct.
- Traffic: 4 concurrent (initial sedan+bike+tractor+lorry),
  replacements rotate all 9; limbed occupant on SEAT grips/feet.
- Passenger proof: 12 seats (cycle1 scooter1 tractor1 auto2
  pickup3 truck1 sedan1 lorry1 bike1), reach/surface gates clean.
- Entry/exit/hijack: 9 vehicles x 3 phases x 2 sides = 54 paths
  probed (hand target vs root/shoulder, door angle, grips).

## Worst defect fixed: passenger-side door hand across the cab

On the 4 door vehicles (pickup, truck, sedan, lorry),
passenger-side enter/exit/hijack (slide-across, Drive59) kept
the frame-grab target on the DRIVER B-pillar: planted near hand
targeted 1.40-1.87m across the cab from the sill root (truck
worst, probe shoulder distance 2.05m vs arm .544m), so IK clamp
left the palm floating mid-cab through the whole swing. Settle
also put the left hand on the far gripR, crossing the wheel,
then swapping at attachSeated; exit reach targeted the far
passenger handle from the driver seat.

Fix (`entryPath.ts`): frame grab mirrors to the entry-side
B-pillar; settle/exit-start grip is the near rim grip (gripL
when sliding across, = gripR mirrored about seat/wheel centre,
asserted == SEAT gripL); cross-cab hand transfers frame->near
grip during the swing/settle and stays on grip through exit
reach until the sill frame. Driver-side paths bit-unchanged
(zero-slide frame plant preserved). Passenger swing hand-root
XZ now <=1.05m (was 1.47-1.94m at sill).

Also: sedan driver-eye x -.39 -> -.43 onto Drive66 seat/wheel
centre (only eye off its seat x; noted since Drive69), stale
SEAT copies in views.ts comment + views.test.ts refreshed
(auto/sedan/lorry/bike). All 9 eyes now x == seat x, gated.

New gate `seatingDrive71.test.ts` (90 PASS, wired into npm test
after seatingDrive70): near grip == SEAT grip per side, sill
frame hand on entry side, swing hand-root XZ bound, seated
hand on near grip, eye x == seat x for 9.

## Tests

- seatingDrive71 90 PASS; entryPath ALL PASS; views PASS;
  seated 1628 PASS; seatingDrive68 63; seatingDrive69 101;
  seatingDrive70 63; seats ALL PASS; fleet 670/670.
- `tsc --noEmit`: 4 pre-existing base errors (drive70Speed
  node types, drive70TapPedal, horseRide export) — none in
  touched files; not introduced by this patch.

## Residuals (worst next)

- Passenger-side door leaf still does not swing (only driver
  hinge split in GLBs): hero slides through the closed
  passenger door on pickup/truck/sedan/lorry. Needs passenger
  hinge split / door node per GLB — asset lane, not numbers.
- Driver-side exit: hand rides open handle arc 1.14-1.42m XZ
  from seated root (sedan worst); entry reach hand plants from
  doorstep up to ~0.8-0.9m shoulder distance on open vehicles
  (tractor/auto/bike/cycle) vs arm .544 — palm cannot truly
  plant until root closes; IK clamp masks it. Path geometry
  rework (doorstep closer / hand plant later) is the fix.
- Shift hand only tractor (knob); sedan/pickup/truck/lorry/
  bike/auto gear changes keep both hands on wheel/bar.
- Traffic steering visuals straight, traffic cycle feet static
  (Drive70 residual, hands-on-grips wins).
- No Chrome/screenshot verification: seated/entry matrix in
  Ratin's Chrome still owed, worst frame first.
