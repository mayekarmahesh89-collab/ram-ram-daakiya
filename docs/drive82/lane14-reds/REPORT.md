# Drive82 lane14 — pre-existing reds (worst first)

Base: integrator `drive79/integrator/repo` HEAD **1e04a4b** (moved past
Drive81 baselines df7a861/48ee6ea during the evening; scratch `--shared`
clone in `repo/`, scratch commit **aa4a0df**, integrator untouched).
No panel/GitHub/label. Gate0 UNPASSED; headless != feel.
Execution-risk flag fired on an exec listing of Drive81 lane clones:
stopped executing that content, plain-read the three REPORT.md only,
worked from integrator base. Logs: `baseline.log`, `seated-baseline.log`,
`after.log` in this dir.

## Worst first

1. **densityWiring was a real bug, now fixed — bus/thar seeds in the road
   corridor.** Baseline at 1e04a4b reproduced Drive81 lane14's red
   (`Error: 9 parked seeds`, rc1). Root cause two-part: (a) stale counts —
   PARKED_SEED grew 9→13 with Drive79 kept assets (bus/ptruck/thar/
   rpickup), test still pinned 9 parked / 63 authored; (b) real placement
   bug the count hid — bus (-58,-58) and thar (22,58) fail the parked
   hard gate `inside road clear corridor`; audit 46 vs AUDIT_BASELINE 43
   (bus↔curve-sign 2 lines, thar→house-a-ne 1 line). Fix in PATCH.diff
   (2 files): counts 9→13, 63→67 (named, not a waiver — hard gates and
   AUDIT_BASELINE 43 unchanged), bus→(-36,-34), thar→(28,32), both
   inside-loop (norm .42/.33), grid-verified 0 audit lines, dry
   (`seedDryBlock` null), ground-clear (`spawnGroundBlock` null) at
   SPECS-derived footprint, roadDist 24.9/29.3, ≥10 m from other seeds.
   After: **densityWiring ALL PASS (55) audit=43/43**, density PASS (8),
   drive79Bus PASS. Visual siting (field/track read, bus near truck/
   tractor cluster SW, thar east open ground) is Ratin's Chrome call.
2. **Collateral reds found, NOT fixed here, same root cause — integrator
   must not discover these in the full run.** At 1e04a4b, all rc1:
   `fleet.test.ts` (FOOT table missing 4 new ids → TypeError `.half`;
   also pins PARKED_SEED.length===9 / "all nine types"),
   `lane04Vehicles.test.ts`, `drive75Seed.test.ts`, `spawnGuard.test.ts`
   (same missing-footprint tables for bus/ptruck/thar/rpickup).
   These are Drive79 kept-assets integration debt, not Drive81/82 lane
   regressions. Fix is mechanical (extend FOOT/FP from SPECS + 9→13
   counts) but touches 4 test files other lanes may own — fenced named
   here for integrator/lane18, deliberately not drive-by patched.
   Note my seed moves were verified against the *constraints* those
   tests encode (dry/ground/roadDist/spacing), so they should pass
   once footprints exist; that is a prediction, not a run.
3. **seated.test: already fixed upstream, not by this lane — explicit
   accept still owed.** Drive81 lane02 baseline FAIL at df7a861
   (bus/ptruck/thar/rpickup no measured surface). At 1e04a4b:
   **2328 PASS / 0 FAIL** (seated-baseline.log). Fixed by integrator
   commits b158fb4 ("passenger surfaces (proposed)") + f32836d/fffba3c.
   The surfaces are labelled *proposed* in-test (tub bench/pan hollow
   shell) — whether proposed-but-unmeasured cab surfaces are accepted
   is an explicit integrator/Ratin accept, not silently waived here.
   Single-atlas cab invisibility (lane02 residual) is lane06's, unchanged.
4. **steering-loose: already green upstream via pin rebases — accept
   owed, not waived.** Drive81 lane05 baseline FAIL 4 at df7a861
   (truck/lorry/bus/ptruck kachcha R44.5, bus need=NaN). At 1e04a4b:
   **STEERING-LOOSE PASS** (baseline.log + after.log). Route was
   integrator a88efae "steering-loose pin rebases truck need/lorry beta
   floor" + 80534a1/6c38b5b/1e04a4b radiusFull/grip tuning; commit
   bodies carry no accept record. Integrator: record explicit accept
   for the truck-need/lorry-beta-floor rebases (and check bus need=NaN
   was fixed by tuning, not by the rebase masking it) before claiming
   the chain green. This lane changed no steering pin.

## Attribution summary (never attribute to the wrong lane)

| Red | Drive81 baseline | At 1e04a4b | Owner of fix |
|---|---|---|---|
| seated.test | FAIL df7a861 (lane02) | 2328/0 PASS | integrator b158fb4+; proposed-surface accept owed |
| densityWiring 9 seeds | rc1 48ee6ea (lane14) | PASS 55, audit 43/43 | **this lane, PATCH.diff aa4a0df** |
| steering-loose 4 | FAIL df7a861 (lane05) | PASS | integrator a88efae+; pin-rebase accept owed |
| fleet/lane04/drive75Seed/spawnGuard | not in Drive81 list | rc1 (missing FOOT/FP) | fenced: integrator/lane18 |

## Verification actually run
Baseline targeted (seated/densityWiring/steering-loose + collateral 5),
grid probe for seed spots, after: densityWiring/density/drive79Bus/
steering-loose PASS. NOT run: full npm test, tsc (patch is data+counts;
integrator chain owns), any capture/panel. PATCH.diff applies vs 1e04a4b
by construction (git diff of scratch); re-apply-check at freeze if
integrator HEAD moves again — fleet.ts seed lines are the conflict watch
(lane06/10 may touch fleet/seats).
