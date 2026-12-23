# Drive74 integrator plan (written before code)
Base aac9c27 (Drive72 integrator scratch). Scratch only; no GitHub/panel (parent installs). Ratin approved local work/push-all; plan first then continuous.
1. Copy base -> drive74/integrator/repo, verify HEAD aac9c27 clean.
2. Apply Drive73 lane02 PATCH.diff (bike lat-g, 4 files) verbatim; check package.json test chain registers drive73BikeLatG (patch stat showed -2 lines: inspect).
3. Tacoma spawn bug (tester drive73-05): hero boots seated in pickup (opening=off/proof), seed loop have.add(v.id) skips seeded Tacoma at (-3,51); HUD reads raw PICKUP.
   Fix: (a) HUD vehicleId -> vehicleLabel(v.id) so Tacoma named everywhere driving; (b) seed loop must still seed the village Tacoma when hero-driven instance is NOT the seeded one / not at seed spot — i.e. do not let a boot-mounted instance suppress the seeded fleet instance. Guard duplicates: only suppress when parked seeded instance exists or hero instance is seeded uid. Cap PARKED_MAX check.
   Also audit same class for other types (cycle staged etc.) — seeded uid tracking.
4. Sedan reeds: seed (10,31) relocated (14.2,32.7) wet reeds by johad (20,40). Fix: move authored spot dry/west + seed-loop accept gate requiring dry footprint (no water/mud/johad/water surface at samples) so relocation can never land wet; log relocated dist.
5. Label Drive74+walkfix (single BUILD_LABEL in hud.ts).
6. New regression test drive74Seed.test.ts (seed selection pure logic + HUD label + sedan dry) registered in package.json; extract pure seed-decision helper into fleet.ts if needed for testability.
7. Verify: tsc, targeted tests (bike lat-g, steering-*, lane04, fleet, hud, spawnGuard, main-glue), trace.test.ts, full npm test if time, npm run build, bundle.mjs zero-fetch panel-drive74.html + sha256/size, git commit scratch.
Worst-first report; Gate0 unpassed until Ratin Chrome; headless != feel.
