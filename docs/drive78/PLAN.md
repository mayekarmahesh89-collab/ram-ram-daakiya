# Drive78 — PLAN (coordinator, 2026-12-23 20:20 GMT, plan-first)
Base: Drive75 f62b966 (hidden_files/drive75/repo, verified clean HEAD
f62b966c6e155048d3c8bf526ad34d066743f4fd). Panel Drive75+walkfix
5,944,404B sha256 cece543d... load UNCONFIRMED headless (audit timeout x2).
Gate0 UNPASSED until Ratin drives real Chrome. Headless/SwiftShader !=
feel/FPS/sound. Opus 5.5 NOT run (Free/locked); model actually used:
Muse Spark coordinator + lane agents. No purchases/GitHub/multiplayer.
Never drop Drive20 minute-detail/walkfix. Map expansion only after
master quality — NOT this drive.

## Governing verdict (Ratin Drive70, still open)
Driving/accel not best; jump/camera glitchy (bridge auto-change); bike
not proper; houses wall vehicles (rear tyres onto porch); sedan very
bad; bike/sedan turning radius poor; tyre-scratch poor; off-road slow;
80km/h doesn't feel 80. Whole team on core realistic driving physics,
continuous until 100% vs Master Plan v2 (~52% built/38% proven, 0/8
gates last stated — re-measure honestly, do not inflate).

## Unintegrated inputs (read as diffs, apply to clean base)
- Drive76 canal 8818a00 PATCH (vehicles.ts+test, full npm green alone).
- Drive77 HUD PATCH (compact HUD 330->248px, U expands, full npm rc0).
- Drive76 haveli2 prototype UNWIRED (spec+26 tests; wiring = demolish
  back wall/roof + colliders/camera/registry together — decision lane,
  do NOT half-wire).
- Drive76 tester: bike W+A turn-in radius 33.7m first 1s vs settled
  21.2/18.9; haveli E-exit camera crops hero; HUD ~40% frame.

## Lanes (parallel wave 1, each: PLAN.md first, scratch clone --shared
## from drive75/repo at f62b966, node_modules symlinked, PATCH.diff vs
## f62b966 + REPORT.md worst-first, targeted tests, scratch commit.
## NO panel/GitHub/label bump in lanes — integrator owns label/bundle.)
01 canal+hud-combined-verify  02 bike-turn-in-transient
03 camera-bridge+haveli-exit  04 accel-gears-speedfeel (80kmh/offroad)
05 steering-drift-braking      06 per-tyre-suspension (greybox ref
   drive73/lane01-greybox)     07 walk-run-jump-airpose
08 pickup-carry+seated-hero    09 animals-horse
10 houses-enterable-porch      11 sedan-bike-visuals-turning
12 tyre-sound                  13 haveli-courtyard-wiring-decision
14 tester-worst-first-baseline 15 npc-theme-cohesion
16 perf-draws-bundle-audit

## Integration (coordinator, after wave 1)
Apply lane patches in risk order onto clean drive78/repo (canal, HUD
first — already green alone), resolve package.json test-chain by hand
keeping every command once, label Drive78+walkfix (hud BUILD_LABEL +
regression guard), tsc, targeted matrix, ONE full npm test, build,
zero-fetch bundle panel-drive78.html (sha/size/GLBs), install panel
artifact haryana-delivery-game verbatim via artifact tools, tester
screenshots worst-first timestamped, local Git commit. Park any lane
that breaks pins — name it, never waive a pin to merge.
If execution-risk flag recurs: do not bypass; work from clean base,
apply only diffs read, state blocker plainly, continue safe lanes.

## Report / chain
Plain % built/proven vs Master Plan v2, real cumulative vs concurrent
team count, worst flaw first, integrated vs parked, panel load status,
idle time. Spawn successor coordinator before ending if depth allows;
else state explicitly for 20-min watchdog respawn.
