# Lane04 VEHICLES Drive72 — plan (before patch)
Complaints: Tacoma gone; can't get into sedan, looks very shit; bike look bad; turning radius bike/sedan bad.
Repo: drive35/integrator/repo/rebuild HEAD 4c17247. Scratch only, PATCH.diff+tests, no downloads/panel/GitHub.

## Audit axes (every instance: parked seed, traffic, player 1-9 switch, save restore)
1. Spawn table: fleet.PARKED_SEED/TRAFFIC_INITIAL/ROTATION, main seeding loop (silent skip?),
   opening staging (pickup mesh removed?), save restore cap, capParked despawn, whole-cull.
2. Entry: fleet.pickEnterCandidate + entryPath.entryGate + main buildEnterCandidates
   (footprintSurfaceDist, losBlocked to CENTRE), prompt vs E priority (parcel/horse/house/seat/ladder),
   occupant claims (parked null / traffic npc / player), door hinge side/sign (GLB vs ENTRY table).
3. Seated/look: seated.ts SEAT/dressVehicle per id; assets PAINT/treatVehicle classification;
   GLB material baseColorFactor x palette texel (UV-sampled) x COLOR_0 x tint — measured, not guessed.
4. Turning: SPECS steerDeg/wheelbase/radiusFull/yawCap + delta blend code; simulate full-lock
   radius vs speed for sedan/bike vs scooter/pickup/cycle; visual wheel/fork steer nodes.

## Patch rules
- Minimal, in existing modules; pure-logic where possible so node tests prove it.
- No new assets (picture-first rule); recolour via existing tint/treatment path only.
- Tests: new lane04 test file(s) in scratch + run existing fleet/entryPath/seated/theme/tyreWhite.
- Render proof: offline GLB colour census + (if feasible) headless three render worst-first.
