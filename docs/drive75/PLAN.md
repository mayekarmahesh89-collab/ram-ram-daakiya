# Drive75 integrator plan (written before code, 2026-12-23)
Base aac9c27. Scratch only hidden_files/drive75/repo; NO panel/GitHub edits (parent installs/pushes).
Ratin: all approved local work, continuous. Gate0 UNPASSED until Ratin real Chrome; headless != feel.
Combine in order:
1. Start from drive74/integrator/repo verbatim (aac9c27 + Drive73 bike lat-g dirty: package.json,
   vehicles.ts, steering-loose.test.ts, +drive73BikeLatG.test.ts). Verify HEAD/status first.
2. Apply haveli PATCH.diff (5 files animals/stepUp+tests, no overlap expected).
3. Apply parked 00-combined-vs-aac9c27.patch; EXPECT package.json test-chain conflict only
   (parked report): hand-merge keeping drive73BikeLatG + props71 + drive71SpeedAudio, remove none.
   Any other conflict = stop, report, do not force.
4. Tacoma spawn/HUD (drive74 PLAN step3, not done): HUD vehicleId -> vehicleLabel(v.id) at hudHtml
   call site so driving reads "Tacoma pickup" not raw PICKUP/pickup; seed loop: hero-driven instance
   must not suppress seeded village instance unless it IS the seeded uid / parked seeded exists.
   Pure helper in fleet.ts (seedDecision) + unit tests; respect PARKED_MAX; audit all types same rule.
   Note duplicate-type risk: cap + findClearPose poseClear (includePlayerPose?) must avoid overlap.
5. Sedan reeds (drive74 PLAN step4): probe (10,31) authored vs relocated (14.2,32.7) with
   spawnGroundBlock/waterDepthAt/mudDepthAt/surfaceAt/johadE; move authored spot dry/west if needed
   AND seed-loop dry accept gate (no water/mud/johad/water surface at footprint samples) so relocation
   can never land wet; log relocated dist in seed loop.
6. Label Drive75+walkfix single BUILD_LABEL in hud.ts (check hud.test expectations).
7. New regression test drive75Seed.test.ts registered in package.json exactly once.
8. Verify: tsc, targeted (bike lat-g, fleet, hud, spawnGuard, animals, houseEnter, stepUp, props71,
   drive71SpeedAudio, npcGait, main-glue), full npm test, npm run build, bundle.mjs zero-fetch
   panel-drive75.html + sha256/size, git commit scratch only. Worst-first REPORT.md.
