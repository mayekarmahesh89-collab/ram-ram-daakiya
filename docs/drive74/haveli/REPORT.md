# Drive74 haveli entry fix — REPORT (scratch only)

Plan first: `PLAN.md` (measured current haveli + darwaza ->
courtyard -> stairs -> rooms target, Option B north-deepening
16x13 compound, phased; courtyard/stairs/rooms are Phase 2-3,
NOT built here). Base `aac9c27` (drive72/lane13-integrator/repo),
scratch clone `repo/`, patch `PATCH.diff` (5 files, +158/-11).
No downloads, no panel install, no GitHub. Opus 5.5 NOT run.
Gate0 UNPASSED until Ratin drives real Chrome; SwiftShader =
framing/contact/presence only.

## Worst first / residuals

1. Courtyard/stairs/upper rooms do not exist yet — current haveli
   is one 15.3x6.3 hall. PLAN.md §3 is the measured build plan;
   needs coordinator/Ratin go-ahead (north expansion vs
   in-footprint fallback, parametric vs Mint still his call).
2. Interior pixel proof is teleport-staged (labelled), not a
   walked darwaza entry frame. Walk-in/E-entry are trace-gated
   (houseEnter 447 PASS); a real W-walk + E frame is still owed
   by the next tester run.
3. Hero in interior frame is small and partly HUD-adjacent;
   HUD occlusion debt unchanged. Feel/FPS/sound unverified.

## Root causes (two, both fixed)

1. **Cows lived in the hall.** Cow homes [-8,39.5]/[-6,37] are
   inside inner faces x[-9.65,5.65] z[34.85,41.15] (w03 re-home
   never actually left the building); goat spare [2,36] likewise.
   Haveli had neither half of Dakghar's Drive32 animal keep-out.
   Repro (`probe-before.ts/.log`, seed 74001): spawn inside
   cow-0@-7.9,40.1 cow-1@-6.1,36.4; still inside after 30s.
2. **Floor slab ejected a centre-placed hero.** Floor top .40 >
   stepUp .35 from ground footY: support rejected, slab treated
   as wall, shallowest-exit push north through back wall to
   exactly z34.1. Proven by intermediate capture: cow fix alone
   cleared the room in pixels, hero still (-2,34.1). Walking in
   via step .17 -> plinth .34 -> floor .40 never triggered it.

## Patch

- `animals.ts`: cow homes -> [[-12,32],[-11,27],[13,44],
  [-25.5,46]] (west grazing strip, field edge x-15 / haveli wall
  x-10); goat spare [2,36]->[7,35]; haveli keep-out mirroring
  Dakghar (threshold stop + birth-inside exit south through
  darwaza column to veranda z42.55, target chabutra; ridden horse
  exempt — player rode in, walls still block; ejecting rider
  mid-gallop broke horseRide fence-clip route); `ANIMAL_HOMES`
  export for audit.
- `stepUp.ts`: centre deep inside a steppable/climbable footprint
  (contact pen > heroR+.10; support signedDist < -.10) is
  stood-in ground — push suppressed, top accepted as support.
  Riser approaches keep stepUp gate; hard walls still push.
- Tests: `animals.test.ts` Drive74 block (every home incl. spares
  outside haveli+dakghar; no spawn inside; 60s hero@(-2,37) none
  enters; no stock capsule reaches (-2,37)); `houseEnter.test.ts`
  route chabutra->darwaza->(-2,37)->back aisle clear;
  `stepUp.test.ts` exact haveli plinth/floor/back-wall fixture
  (support .40, floor contact pen 2.5 climb-suppressed, riser
  unchanged) + tall-step centre-inside/riser split.

## Verification

- Probe after: spawn inside none; 30s hero@(-2,37) inside none.
- Targeted: animals 293 PASS rc0; houseEnter 447/0; stepUp all
  PASS; w08, opening, spawnGuard, horseRide (106 PASS, after
  ridden exemption; base-vs-patch checked), colliders, main-glue
  128, density, animalLife, jump — all rc0. tsc --noEmit clean.
- Full `npm test`: rc0, one uninterrupted run after all changes
  (9,718 PASS lines, no FAIL; npm-test.log). tsc clean in same run.
- Bundle: `panel-drive74-haveli.html` 5,942,668 B sha256
  b8343a453b9ebfd09d076e934581b5b5e4765a7abedcb0c09b167be5f3ce426f,
  17 GLBs, zero-fetch, budget OK. HUD label still DRIVE72+WALKFIX
  (label bump is integrator's).
- Screenshots (drive73 harness, ranks 1,10, one boot, killed
  after haveli frame during bridge staging — manifest/log kept):
  - `shots/drive74-01-haveli-interior.png` 18:39:59Z PASS
    hero (-2,37) in haveli, cam (2.5,39.5), onFoot, footY 0.40
    (on floor), loadErrors []. Eyeball: hero visible standing on
    rug inside hall, NO cow, prompt "Haveli ke andar ho — darwaze
    pe E = bahar niklo". Teleport-labelled, not entry proof.
  - `shots/drive74-10-houses-exterior.png` 18:39:21Z PASS hero
    (-2,48), 14/14 doors frac=1. Eyeball: haveli facade/veranda/
    chabutra readable, hero centre, cow/goats outside east.

## Next

Integrator: apply PATCH.diff on aac9c27, label bump, panel +
audit, tester real W-walk darwaza entry + E exit frame.
Coordinator/Ratin: PLAN.md Phase 2 courtyard decision.
