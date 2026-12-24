# Drive81 lane02 — hero/seated visibility

Base: `drive79/integrator/repo` HEAD
`df7a8610f5617ac303b2d928419406397f58cf16` (recorded 22:41 GMT,
scratch clone `--shared` in this lane; integrator tree untouched).
Deliverable: `PATCH.diff` (422 lines, 9 files) + this report.
Gate0 UNPASSED until Ratin drives real Chrome; headless != feel.
No panel/GitHub/label. No execution-risk flag fired in this lane.

## Worst first — diagnosis with evidence

1. **Walk frame (tester rank 7): framing, not hero.** Manifest:
   hero (-16.2, 53) `Walk_Loop`, `heroVisible=true`, but cam
   (-29.29, 1.5, 61.76) — **15.7 m from the hero**, parked at the
   red pickup's flank, not the claimed 3.2 m tracking flank.
   `__stage.camAt` is a fixed world point; the harness re-aims it
   per poll, and at ~0.3 SwiftShader fps the shot fired with the
   lens stranded. Checks gated gait only — no camDist/in-frame
   assertion, so it PASSed with the hero invisible. Crop:
   `crop-07.png`.
2. **Jump frame (rank 8): occlusion + timing.** Cam exactly as
   staged (-12.9, 1.5, 52.6), 3.3 m from hero (-16.2, 52), but a
   red/black bollard fills centre frame, hero behind HUD, and he
   had landed (`jumpAir=false`, lift 0; max polled 0.369 m).
   Again no hero-in-frame check. Crop: `crop-08.png`.
3. **Seated spawn (rank 10): glass veil + rear-chase geometry.**
   `heroVisible=true`, `seatedErr=0`, `contactErr=0` (hands-on-
   wheel pins already hold), yet cab reads empty. Cab glass is
   cleared to opacity .20 (`seated.ts ensureCabGlass`), but it is
   DoubleSide and the chase cam looks through rear glass +
   windshield: effective veil alpha 1-(1-.20)^4 = **.59**. The
   drive78 test named ".20->.11 restores the intended veil" as
   an integrator decision — this lane takes it. Bed/sign/roof
   hide the rest from the elevated rear chase; only a washed
   pagdi patch shows. Crop: `crop-10.png`.
4. **Not culling, not the visibility flag.** Skinned hero meshes
   are `frustumCulled=false` (`assets.ts:2190 preserveHeroTextures`);
   `heroHiddenInView` hides the hero only in hood/driver views
   while driving, never on foot. Colours/walk-run quality are
   lane07's; nothing here claims gait feel.
5. **Named residual:** bus/thar/rpickup/ptruck GLBs ship a single
   `Material_0` atlas (verified by parsing GLB material tables) —
   painted glass, `ensureCabGlass` is a no-op, seated hero in
   those cabs stays invisible until the atlas gets a glass pane
   prim or alpha-cut windows (truck B2 pattern). Pickup/sedan/
   lorry/bike/auto glass is a real `glass` material and clears.

## Fix (PATCH.diff)

- `src/world/seated.ts`: cab glass opacity **.20 -> .11**
  (veil .59 -> .37); driver silhouette/pagdi readable through
  rear+windshield, glass still reads tinted. Four pinning tests
  updated (seated, seatingDrive68/69, drive78CarrySeated incl.
  its veil bound .59 -> .37).
- `src/camera/heroProof.ts` (new, pure): `followCamPose`
  (tracking lens, parseProofCam/sideCam convention),
  `pointInFrame`/`heroInFrame`, `veilAlpha`.
- `src/main.ts`: `__stage.followCam(dist, yawOffDeg, camY, lookY)`
  (?proof=1 only, mutually exclusive with camAt, clearCam clears
  both) — lens re-posed from the interpolated hero/vehicle pose
  every frame, look target rides jump lift, so walk/jump staging
  cannot lose the hero at headless frame rates. Plus
  `__state.heroProof {head, torso, feet, inFrame, camDist,
  visible}` every frame (dlgProof pattern) so captures ASSERT
  hero-in-frame instead of eyeballing. Harness follow-up for
  tester lane: use followCam(3.2,-90,1.5,1.05) for walk,
  followCam(3.3,-90,1.5,1.05) for jump, assert
  `heroProof.inFrame && heroProof.camDist<=3.6`.
- `src/camera/drive81HeroVis.test.ts` (new, 18 checks) +
  package.json test-chain append (integrator hand-merge).

## Verification (scratch, base df7a861)

- `drive81HeroVis.test.ts`: **ALL PASS** (follow geometry incl.
  sideCam parity + tracking regression, in-frame rejects,
  veil .59/.37, dressVehicle .11 on pickup/sedan/truck/lorry/auto).
- Targeted existing: drive78CarrySeated ALL PASS,
  seatingDrive68 75/0, seatingDrive69 141/0, views PASS,
  chase PASS.
- `tsc --noEmit`: **clean** (node_modules symlinked from
  integrator, removed after).
- `PATCH.diff` apply-checked + applied on a pristine
  `git archive df7a861` extract; new test + drive78 test PASS
  there too.
- **Pre-existing base failure (not this patch):**
  `src/world/seated.test.ts` FAILs on pristine df7a861 —
  passenger-seat coverage now lists bus/ptruck/thar/rpickup cab
  seats with no measured surface, then TypeError. Integrator:
  that test is red before any Drive81 lane lands.
- Screenshots: no new capture (tester run was 26 min wall under
  load; a bundle+capture here would not be framing-honest).
  Evidence crops from tester frames kept in this dir
  (`crop-04/07/08/10.png`), framing-only. Seated-visibility and
  followCam frames still owed by the tester lane on the next
  bundle; real-Chrome judgement is Ratin's (Gate0).
