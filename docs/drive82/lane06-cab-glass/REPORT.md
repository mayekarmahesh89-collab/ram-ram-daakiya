# Drive82 lane06 — single-atlas cab glass + RHD seat/door

Base integrator HEAD `a88efae` (scratch clone `--shared`, commit
`6027cbc`; integrator tree untouched, its dirty vehicles.ts not in
base). Deliverable `PATCH.diff` (67,084 B, 7 files, `--binary` so
the 3 regenerated GLBs ride in it) + `PLAN.md` + glass overlay
renders `glass-{bus,ptruck,rpickup,thar}.png`. Gate0 UNPASSED;
headless/analytic != feel. No panel/GitHub/label. No execution-risk
flag fired in this lane.

## Worst first

1. **Rear-chase hero still not visible in bus/ptruck — by geometry,
   not glass.** Sightline rays (head seat+.78 / torso seat+.45,
   body-triangle blockers before->after split): bus rearChase
   head 3->3 torso 5->5 (8 m of interior seat backs + rear panel
   between rear window and driver); ptruck rearChase 4->4 / 3->3
   (cargo bed + cab rear panel — no rear cab window exists).
   Chase-cam judgement for these two must use side/front 3/4 or
   driver views; do not claim "seated hero visible" from rear
   chase. rpickup rearChase torso 1->0 (rear window now glass),
   head 1->1 (ray grazes roof rear edge at chase height).
2. **Bus has no painted door on either side.** Both side atlases
   are continuous window band over blue stripe; entry `step`
   socket (hand -1.20,1.55,3.15 / step -1.05,.55,3.45) climbs
   through the window band visually. Driver entry is on the
   correct RHD side and passenger (+X, India left/front) entry
   also gates ok with slide-across, but neither matches a painted
   door outline — because there is none. Fix is atlas repaint or
   a code door panel; named, not faked here. thar/rpickup `door`
   kind likewise has no `door_hinge` node, so no door swing
   (setDoorAngle no-op) — entry path still crosses at doorZ.
3. **Bus head ray still clips a pillar from exact side/front.**
   driverSide/passSide/front34 head 1->1, torso 1->0 (front34
   torso 1->1 via windshield corner pillar tri at GLB
   x1.11,y1.68,z-4.13). Head target y2.13 sits at window-band top
   (~2.15); pagdi will graze the frame visually. Torso/pagdi
   readable through glass is the honest claim; screenshot gate
   owed. Bus windshield also keeps dark dirt islands (brown/black
   tris not classified) — reads as dirty glass, may read as holes
   in the pane; Ratin/tester frame decides.
4. **rpickup greenhouse is geometric, pillars included.** Its
   windows are rust-washed to body colour (window texel mean
   within ~5/255 of door), so colour classification is impossible;
   the split takes the whole cab band (game y1.33..1.77). A/B
   pillars become glass. Overlay `glass-rpickup.png` shows the
   result: full-width windshield + side + small rear window.
   Acceptable vs sealed cab, but it is the least faithful of the
   three — frame it in the tester shots.
5. **+1 draw call per split vehicle** (bus/ptruck/rpickup glass
   prim; mergeSameMaterial excludes glass/transparent by design).
   Perf lane05 owns the >150-draw budget; GLB size growth is only
   +584/+596/+600 B (uint16 indices + orphan compaction).

## What was done

`rebuild/tools/cab-glass-fix.py` (new, reproducible source):
classifies painted-window triangles per vehicle in GLB coords
(nose -Z, driver +X) and splits them from the body prim into a
`cab_glass` mesh, material `glass` BLEND double-sided (truck.glb
values), sharing the body POSITION accessor so the pane lies
exactly on the painted window surface. ensureCabGlass then clears
it at runtime (.20 base; lane02's .11 stacks cleanly — test
asserts <=.20). Idempotent (glass material present = skip),
dry-run probe by default, `--write` regenerates, `--render`
writes classification overlays.

- bus: blue-grey texels, window band y1.30..2.15, mirrors +
  destination board excluded. 1,875 glass tris, 11.10 m2
  (side windows both sides, split windshield, rear window;
  pillars stay opaque).
- ptruck: blue texels (b>r+12), cab only. 191 tris, 1.72 m2
  (windshield + both side windows; roof-ornament blue panels
  excluded by y<2.38).
- rpickup: geometric greenhouse (worst #4). 968 tris, 1.94 m2.
- thar: **no split — open jeep tub, roll cage, no windshield
  glass in the GLB.** Head/torso sightline blockers 0 from both
  sides already; adding a pane would be inventing glass the
  asset does not have. GLB untouched.

Sightline blockers before->after (head/torso):
bus driverSide 1->1/1->0, passSide 1->1/1->0, front34 1->1/1->1,
rearChase 3->3/5->5. ptruck driverSide 0/1->0, passSide 0/1->0,
front34 0/1->0, rearChase 4/3 unchanged. thar sides 0/0,
front/rear torso 2 (hood/tub/spare, head 0). rpickup driverSide
1->0/1->0, passSide 1->0/1->0, front34 1->0/1->0, rearChase
1->1/1->0.

`seated.ts`: `SINGLE_ATLAS_CABS` + `cabGlassState(mesh,id)`
('pane'|'painted'|'open'|'none') so captures assert the
hero-visible precondition per cab instead of eyeballing.

## RHD seat/door proof (analytic, pinned in test)

Game frame law: forward +Z, driver -X, Left +X. GLB nose -Z,
wheel_FR at GLB +X; assets.ts rotY(PI) wrap maps GLB driver +X
to game -X. All four: seat x<0 (bus -.65, ptruck -.55, thar -.42,
rpickup -.45), grip centre == seat x, code wheel (`wheel:true` +
wheelR .21) pivot x == seat x, entry hand/step x<0, driver
doorstep clear of body and gate-accepted on side -1, passenger
+X entry also accepted (slide-across; bus left/front boarding).
Seat z vs front axle: bus 3.45 > 2.89 and ptruck 2.40 > 2.09
(forward-control, correct), thar .10 < 1.22, rpickup .30 < 1.49.
Hands-on-wheel contact was already pinned by seated tests
(contactErr=0, lane02); what was unproven — side — is now proven
in code/GLB terms. Visual confirmation still owed (below).

## Verification (scratch, base a88efae)

- New `drive82CabGlass.test.ts`: **41/41 PASS** (GLB glass prim/
  material/scene, triangle conservation 16824/17528/15754,
  thar open, bufferViews in BIN, RHD signs, cabGlassState,
  dressVehicle clears pane). Appended to package.json chain
  (integrator hand-merge).
- Targeted existing: entryPath ALL PASS, seatingDrive68 75/0,
  seatingDrive69 141/0, drive78CarrySeated ALL PASS.
- material-census + census test PASS, credits-gate PASS,
  surface-gate PASS. `tsc --noEmit` clean.
- PATCH.diff apply-checked + applied on pristine `git archive
  a88efae` extract; new test ALL PASS there; script idempotent
  on patched GLBs. Full `npm test` NOT run (integrator chain).

## Seat proof shot plan (tester/integrator, worst-first)

Per cab, seated hero, assert `cabGlassState='pane'` (thar
'open') + lane02 `heroProof.inFrame` if integrated:
1. bus driver-side 3/4 + front 3/4 (pagdi vs window top, dirt
   islands), entry mid-climb at driver step (no painted door —
   worst #2 frame), passenger-side boarding.
2. ptruck front 3/4 + driver side (windshield veil), rear chase
   labelled hero-hidden-by-cargo, entry step-up.
3. rpickup rear chase (torso through rear window), side,
   front (greenhouse pillars).
4. thar rear chase + side (open tub, spare occlusion), entry.
Shadows ON, low load, timestamped. No capture claimed from this
lane; overlays here are classification projections, not game
frames.

## Integrator steps

1. Apply PATCH.diff (binary GLBs included; or apply text files
   and run `python3 tools/cab-glass-fix.py --write` in rebuild/
   — same result, idempotent).
2. Hand-merge package.json chain (one appended test).
3. Stacks with lane02 glass .11 (no conflict: different lines;
   test bound <=.20). Pre-existing `seated.test.ts` red on
   bus/ptruck/thar/rpickup cab seats is lane14-of-Drive82's, not
   this patch.
4. Perf census: +1 draw x3 vehicles named for lane05 budget.
