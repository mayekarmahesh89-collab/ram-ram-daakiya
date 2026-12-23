# Drive71 lane02-walkrun — report

Base: repo HEAD `3063467` (Drive70 integrated, incl. lane01
walkrun) via `git archive`; shared repo/panel never edited.
Scratch: `drive71/lane02-walkrun/` (probe.ts/probe2.ts/probe3.ts
+ rebuild). No downloads/purchases/push/multiplayer.
Opus 5.5 has NOT run. Gate0 UNPASSED; headless != feel.

Read first: Drive70 lane01 report (gait-switch teleports fixed
there; its caveats named the stopped-gather ground slide and
offset glide as the next defect — this lane takes exactly that,
no duplicate work).

## Worst remaining defect: stop settle = freeze, then ground glide

FK probe (real `personMesh` + shipped `hero.glb`, 120 Hz, walk
1.6 / run 3.6 / sprint 5.0 then stop, 7 phases):

- Feet took **1.71–2.07s to settle** after the body stopped.
- Trace (walk-stop): feet froze at L -.040 / R -.071 rel origin
  from ~3.2s to ~4.5s, then L glided 32mm on the ground.
  Root cause: Drive70 gather only starts past 40mm, so a
  <=40mm stop offset froze until the 1.4s plant age-out, whose
  re-latch then glided it at 1.4 m/s. Past 40mm the gather
  itself was a .45 m/s ground slide (Drive70 caveat).
- Idle age-out also glided the foot <=15mm every 1.4s forever.

## Fix (3 files)

1. `src/world/heroFootplant.ts` — lifted adjustment step:
   gather now raises the IK target on a sin arc (peak .16x step
   length, 10–42mm) with sin-eased step speed (peak 2.6x step
   length, cap .95 m/s; .45m gather ~.64s airborne vs 1.0s
   slide). Hysteresis: starts immediately >40mm, or after
   .30s stopped >15mm (idle ankle wander measured <=9mm pp,
   so it cannot chase sway), ends at 8mm deadband. Lift is
   rate-limited (.30 up / .55 down m/s) so it cannot pop;
   interrupted by walking it decays, never lifts while
   travelling. Residual-offset glide while stopped lifts
   <=20mm. Stopped age-out with plant within 15mm of ankle
   resets age silently — no periodic idle glide. New
   `PlantOut.lift`.
2. `src/world/assets.ts` — applies `plant.lift` along ground
   up to the IK target; both-feet arbitration (smaller step
   keeps XZ gather, stays grounded — no hop). Sole is measured
   from the pure clip pose, so lift cannot feed the latch
   bands. NPCs share `personMesh`, so their stops get the
   same step (intended, unjudged).
3. `src/world/heroFootplant.test.ts` — 12 new checks: lift arc
   0→25–45mm→0, continuity, late gather waits out crossfade
   then settles <1s with 5–20mm lift, deadband never gathers,
   idle age-out no glide over 3s, no lift travelling,
   interrupted step decays.

## Measured before -> after (same FK harness, 120 Hz)

| scenario | settle time | both-feet-low slide | max 1-frame jump |
|---|---|---|---|
| walk-stop x4 | 1.71–2.07 -> **0.34–0.83s** | 257–500 -> 275–401mm | 13 -> 13mm |
| run-stop x2 | 1.97/2.03 -> **0.71/0.55s** | 475/629 -> 424/480mm | 19/26 -> 19/26mm |
| sprint-stop | 1.95 -> **0.65s** | 484 -> 439mm | 20 -> 20mm |
| cruise walk1.6/run3.6 | slide p50/p90 identical | — | unchanged |

Trace after: gathering foot toeY .043–.046 (lift ~12mm over
the .034 planted base for that 32mm step), settled by 3.3s,
no 4.6s age-out glide. Final foot separation 0 -> 3–7mm
(8mm end deadband, invisible). Remaining slide is mostly the
swing foot landing through the Walk->Idle crossfade (clip
blend placement), not the gather — next defect in line, not
touched here. Note the toe<60mm slide metric still counts
lifted travel (peak toe .046), so slide deltas understate
the change; settle time + trace are the honest read.

## Tests

- `heroFootplant` **52 PASS** (was 40), `heroGait` 159,
  `personAnim`, `pickup`, `pickupHandIk`, `carryPose`,
  `carryWiring`, `heroActions`, `npcGait`, `stationIdle`
  ALL PASS exit 0.
- `tsc --noEmit`: 4 errors, none in touched files
  (drive70Speed/drive70TapPedal node types + anchor,
  horseRide missing export — pre-existing at HEAD, not
  introduced here; verify at integration).
- Full `npm test` not run (timebox); targeted set only.
- `PATCH.diff` verified: applies on pristine HEAD extract,
  result byte-identical to scratch for all 3 files.

## Caveats / honest ceiling

- Headless FK != feel. Gate0 unpassed; Ratin must drive real
  Chrome. A 42mm procedural lift with flat clip foot
  orientation and no synced weight-shift is an adjustment
  step approximation, not a mocap step-out.
- Both-feet gather: smaller step still slides XZ grounded
  (arbitration prevents a hop, not the slide).
- Clip ceiling unchanged (Drive70 caveats): no jog clip for
  2.0–2.35 m/s, run airborne ~52–66% vs human 30–45%,
  crossfade landing slide above. Pickup/carry unchanged
  (tests pass; Drive68 deep squat + IK already in).
