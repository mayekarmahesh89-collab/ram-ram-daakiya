# Drive79 Lane H — cars + horse (REPORT, worst-first)
Base f62b966 + Drive78 lane09+lane11 (prereq commit b99ac6d in lane
clone). Scratch commit 9e9dc79. PATCH.diff (311 lines) = Lane H only,
applies AFTER lane09+11. Gate0 UNPASSED; headless != feel/FPS/sound;
Opus 5.5 NOT run. No downloads/purchases/panel/GitHub/label; no new
assets (picture-first rule: nothing downloaded). Screenshots: no
Chrome binary on this VM and laneC owns capture — shots/
material-swatches.png is a labelled swatch chart, NOT a screenshot.
Visual QA in Ratin's Chrome still owed.

## Worst (FIXED): Tacoma double headlights — floating overlay boxes
Ratin 20:47: "Tacoma headlights wrong/different". Measured: modelled
front_lights face at game z~2.13 (GLB z-2.13..-1.97, y.90-1.01,
x+-.76; headlights y.93-.97), but main.ts ensureLampMeshes added
overlay lamp boxes to EVERY vehicle: pair centred (±.72,.92,2.28),
12-15cm ahead of the grille, glowing in front of the modelled
lenses. Same duplication on sedan/bike/lorry (Digiboy modelled
lamps). Fix (driveLamps): overlay merged mesh hidden when
userData.lamps non-empty (GLB modelled lenses are the lamps, driven
as before); overlay kept for atlas vehicles (empty record) and
pre-load/load-error fallback (undefined). Trade-off: modelled turn
material is shared both sides, so side-specific blink is lost on
modelled-lamp vehicles (either-side/hazard blink remains).
Pinned in tools/lamp-harness.mjs.

## Second (FIXED): seat near-black cell + dead-map WHITE seat
UV-sampled shipped GLBs: sedan/bike seat texel median sRGB(32,27,22),
base .88/.84/.78, COLOR_0~.97 => eff linear ~.011, blacker than trim
— cabin/saddle merged into trim/tyre black. Worse: seat dead-map
fallback was gated !vertexColors and Digiboy prims HAVE COLOR_0, so
a dead palette map shipped base .88 x COLOR .97 = white seat (the
lane11 white family, seat edition). Fix: darkCellFix 'seat'
(sedan/bike/lorry) drops map, sets 0x4a3828 worn brown-black,
leather finish kept, every load state.

## Third (FIXED): sedan glasshouse blacker than trim
Glass base (.094,.158,.179) x pale texel x 0x8fa5ad multiply = eff
~(.012,.026,.033): roof/pillars/glass/interior one slab (boxy read).
Fix: darkCellFix 'glass' (sedan/lorry) sets 0x66787e dusty
blue-grey, map dropped; opacity .42-.55, roughness .07, env .8 glint
unchanged. Pickup glass untouched.

## Horse (FIXED): COM bob flat-bottomed at trot, glued at gallop
Footfall audit first: walk LH,LF,RH,RF lateral; trot diagonal pairs;
canter RL,RR+FL,FR 3-beat; gallop RL,RR,FL,FR transverse — all
correct, pinned. But horseBodyBob lift was gallop-only (spd>4.5,
one half-wave): at trot barrel only dropped (<=0) and never rose
through the two diagonal suspensions (airborne cyc .15-.25/.65-.75,
duty .40) under a posting rider; at gallop gathered suspension
(all hooves off cyc .48-.75 in rendered table) sat at lift 0 for a
quarter stride. Fix: trot |sin| lift peaks cyc .165/.665 (25mm),
canter/gallop extended-suspension half-wave kept (30->90mm) +
gathered bump peak cyc .61 (35% of sprint lift). Walk drop-only
unchanged. Rider follows saddleBob, sync preserved. One pin changed
with justification (horseRide.test trot drop-only -> lift band).
Honest ceiling: horse is still procedural clay; Ratin's
"very very realistic" needs the Quaternius/rigged asset decision
(picture awaiting him, NOT downloaded). Nothing here changes a
vertex of body shape.

## Tacoma present / sedan+bike handling+faster (measured, pinned)
Tacoma seeded (-3,51) Dakghar track, label 'Tacoma pickup',
suppression law drive75; pinned in laneH test. Numbers (laneA probe,
pucca): sedan 0-60 7.20s top 132, bike 6.87s top 96, Tacoma 7.23s
top ~157 (cap 160). Kinematic Rmin sedan 2.92m / bike 1.70m (lane11
pins, grip-bound at speed). Lane H did NOT touch vehicles.ts
gearAccel/maxKmh/steer: laneA owns accel in parallel, drive78
lane02/05 own steering — integrator conflict avoided. Real-world
gap for laneA/integrator: sedan top 132 vs real ~170, bike 96 vs
150cc ~110 (accel already brisk vs real). Visual steer is true
wheel angle (wheelDeg, fork/bar about raked axis) — verified, no
change.

## Tests (targeted, all pass; full npm NOT run in lane)
drive79LaneH 32/0 (new, in package.json chain), drive78Lane11 49/0,
horseRide all ok, animals ALL PASS, tyreWhite 104/0, fleet 670/670,
lane04Vehicles 120/0, theme OK, drive75Seed 32/32, main-glue 130,
lamp-harness PASS, tsc --noEmit rc0.
Files: assets.ts, animals.ts, main.ts, drive79LaneH.test.ts (new),
horseRide.test.ts (1 pin), lamp-harness.mjs, package.json chain.
