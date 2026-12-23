# Drive75 integrator — REPORT (scratch only, plan first: PLAN.md)
Base aac9c27 -> scratch commit f62b966 (25 files, +788/-49) in
hidden_files/drive75/repo. NO panel install, NO GitHub edits.
Gate0 UNPASSED until Ratin drives real Chrome; headless != feel.
Opus 5.5 NOT run. Label Drive75+walkfix.

## Combined
1. Drive74 integrator scratch verbatim (Drive73 bike lat-g dirty tree).
2. Haveli PATCH.diff applied clean (animals/stepUp + tests).
3. Parked 00-combined applied; only conflict was package.json test
   chain as predicted — hand-merged keeping drive73BikeLatG +
   props71 + drive71SpeedAudio, removed none (141 cmds, then +1
   drive75Seed = 142).

## Fixes done here (were NOT done in Drive74 integrator)
- Tacoma spawn: fleet.shouldSeed() — hero-driven non-seeded instance
  no longer suppresses seeded village instance (boot-in-pickup used
  to skip seeded Tacoma at (-3,51)); suppress only seeded parked /
  hero driving seeded uid / PARKED_MAX cap. All 9 types same rule.
  Seed loop also poseClear-includes player pose (no overlap spawn).
- Tacoma HUD: main passes vehicleLabel(v.id) -> "Tacoma pickup",
  not raw id.
- Sedan reeds: probe proved authored (10,31) dry grass but relocated
  (14.2,32.7) surface=johad, mud .047 passed old gate (mud<=.05, no
  surface read). Fix: spawnGuard.seedDryBlock (no water/johad/mud
  surface, water=0, mud<=.01 at footprint samples) as seed-loop
  accept gate + sedan authored (8,26) south-west dry/density-clean
  (first try (6,31) broke density ratchet 44>43 haveli proximity;
  (8,26) audit 43/43, min seed spacing 15m). Relocation now logged.
- Label Drive75+walkfix (hud.ts BUILD_LABEL + regression-guard
  EXPECTED_LABEL). New drive75Seed.test.ts 32/32 registered once.

## Verification
- tsc --noEmit rc0. Targeted all rc0: bike lat-g, fleet 670/670,
  lane04 120/0, hud 189, spawnGuard, animals, houseEnter 447/0,
  stepUp, props71, drive71SpeedAudio, npcGait, main-glue 130,
  density, densityWiring 51 audit 43/43.
- Full npm test rc0, one uninterrupted run after final change
  (142 cmds, 9,932 PASS lines, drive75Seed last; npm-test.log).
  Two earlier rc1 runs were real gates caught+fixed (label guard,
  density ratchet), not waived.
- npm run build rc0; bundle zero-fetch panel-drive75.html
  5,944,404 B, 17 GLBs, budget OK,
  sha256 cece543d4a25bff0e252b341dc0d7ecc7e92bbf39df9a728671c752895ad9161
  (Drive75+walkfix x1, "Tacoma pickup" x1 in bundle).

## Worst first / residuals
1. Not panel-installed / not GitHub-pushed (per task); Ratin has not
   driven it. Feel/FPS/sound unverified; lane09 voices unheard.
2. Haveli courtyard/stairs/rooms still Phase 2-3 (haveli PLAN.md);
   interior proof teleport-staged, real W-walk darwaza entry owed.
3. By design a player's own non-seeded parked/driven type now
   coexists with the seeded one (two Tacomas possible, cap 13) —
   that is the Tacoma-gone fix; flag if Ratin wants uniqueness.
4. Sedan authored spot moved; in-world boot relocation behaviour
   (prop near old spot) not screenshot-verified this run.
