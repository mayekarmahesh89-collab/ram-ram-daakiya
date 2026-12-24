# Drive83 lane18 REPORT — integration-prep refresh, 2026-12-23 ~23:31 GMT

Gate0 UNPASSED until Ratin drives real Chrome. Headless/probe/plain-read
≠ feel/FPS/sound. No panel/GitHub/label by this lane. Detail:
`APPLY-CHECK.md` (same dir). Inputs: SUCCESSOR §2+§5, STATE.md,
drive82 INTEGRATION-READY, drive82 lane18 PLAN/REPORT.

## Worst first

1. **Execution-risk flag fired on the scratch-clone result — the
   re-apply-check vs aecf6a8 was NOT executed.** Clone+checkout aecf6a8
   completed clean, then the result failed the check; I stopped executing
   that content (no git/apply/build/test inside scratch or integrator
   tree after the flag; plain-read only). The scratch clone
   `lane18-integration-prep/scratch` is quarantined until parent/Ratin
   clears it — do not run/apply/build in it. Integrator must re-run the
   real `git apply --check` table (22 diff files inventoried in
   APPLY-CHECK) vs its frozen base under Ratin's go-ahead. Everything
   here is plain-read expectation, labelled unverified — not a pass.
2. **Base already moved past snapshot.** da179d2c (owner, untouched):
   aecf6a8 clean at 23:27 (STATE) → **`6a14a98`** clean at this lane's
   23:29 start check ("spawnGuard FP mirror fleet footprints"). End HEAD
   not re-checked (flag). Freeze still undeclared by parent/da179d2c;
   integrator reconciles 6a14a98+ vs aecf6a8 snapshot, cherry-picking
   only plain-read diffs, never editing da179d2c's tree.
3. **Two patches are dead/superseded, one still fails, one must not be
   applied blind** (plain-read): D82 lane14 density — substance already
   upstream (c7df610 counts 13/67 audit 43/43, 4e7e6e4 seed moves;
   scratch densityWiring.test.ts already asserts 13/67) → drop after
   seed-coord verify. D81 lane05 drift — still expected FAIL
   (main-glue:549 landed 651f68b, vehicles.ts moved) → rebase. D82
   lane01 bus-flip — unverified candidate, probe-gated, never blind.
   D82 lane09 variantA/alt + variantB — rejected, do not apply
   (PATCH.diff B-mild only, and only on B1).
4. **Combined verification still zero:** no tsc, no ONE full `npm test`,
   no census/bundle/panel/screenshots on a combined tree; label still
   Drive79+walkfix, newest bundle drive75, panel last Drive70
   load-unconfirmed, GitHub batches 17–19 unpushed (one pusher
   d41bbe97). Perf law bust ~2× modelled stands; haveli/animals/cars/NPC
   picture verdicts owed. Recount unchanged 52% built / 40%
   proven-conditional / 0-8 gates.

## What changed upstream since INTEGRATION-READY (phase-order impact)

Already in aecf6a8 (verify, don't redo): density counts/seeds
(c7df610/4e7e6e4/b30e036), fleet FOOT/labels/counts for 13 types
(7e79ae2/af5dabb/74c1018), exhaust identities (465753e/aecf6a8).
Past snapshot: spawnGuard FP mirror (6a14a98). So INTEGRATION-READY
phase 2 collateral FOOT/FP fix (fleet/lane04Vehicles/drive75Seed/
spawnGuard) is **largely landed upstream** — integrator verifies via
the full test run, fixes only what still reds. Still NOT upstream
(plain-read): suspension `size===9` pin (lane15 patch still needed),
any drive81/82 chain commands (chain still 165, tail unchanged),
label/bundle/panel/GitHub.

## Phase order refresh (integrator, own copy, after freeze + flag clear)

0. Freeze record (da179d2c final HEAD/dirty/ownership d41bbe97 +
   2b040708); **re-run apply-checks for real**; open accept ledger.
1. Pre-edits: CREDITS slugs (D82 lane10 5 places supersede D81 lane11;
   restore-glb-credits.py last, credits-gate PASS) + delete `truck`
   from TRUCK_PAINT_PANELS. Drop D80 laneI; confirm laneP in.
2. Anchors/reds: D81 lane04 (accepts first) → ~~D82 lane14~~ dropped
   (upstream) → D82 lane15 suspension pin → verify-only collateral
   FOOT/FP (upstream; fix residual reds only).
3. Collision: D81 lane06 → D82 lane11 (stack; A-vs-D Chrome verdict
   still Ratin's, mount law as patched).
4. Vehicles serial (vehicles.ts one owner): D82 lane07 turning
   (parking gate first; reconcile heavy hunks) → D82 lane10 heavy
   (cruise 44/48 accept) → D81 lane05 drift **rebased** → D82 lane01
   bus-flip **probe-gated** (beta sign+magnitude @5s full/−.45,
   bleed >1.5; bisect capK) → D82 lane09 B-mild only on B1. Accel last.
5. Visuals/character: D81 lane08 lamps → D82 lane06 cab-glass (binary;
   +1 draw ×3; rear-chase bus/ptruck hero hidden by geometry — never
   claim otherwise) → D81 lane02 hero-vis (seated re-check vs upstream)
   → D81 lane07 human → D82 lane12 human → D81 lane01 HUD → D81 lane14
   tints → D81 lane03 bridge test.
6. Perf gate D82 lane05 (rebuild-relative paths; ratchet, does NOT pass
   law; reductions are Ratin A/B, cap 150 vs vram 130 named).
7. Report-only, integrate nothing: haveli/animals/cars/NPC packs,
   captures (run at freeze, load1<2), tester, GitHub prep.
8. Hand-merge package.json once → **172 cmds expected** (165+3 drive81
   +2 perf +cabGlass +collision82; deductions in APPLY-CHECK);
   label together **Drive83+walkfix** (81/82 never shipped — state it;
   hud + regression-guard, main.ts imports — verify sites).
9. tsc rc → targeted matrix/phase → ONE full `npm test` tee rc/wall/
   PASS → perf census 41 poses main+shadow vs 150/350k named →
   zero-fetch bundle panel-drive83.html sha/size/GLBs, guard>payload>
   IIFE, label ×1 old ×0, loadErrors=[] → panel verbatim, load
   UNCONFIRMED if audit times out → worst-first shots low load →
   local Git naming phases/parked/accepts; rollback = frozen HEAD.
10. GitHub only if pusher ownership transferred: re-fire 17→18→19
    readback sha each, then F-regen + secret scan; excluded binaries
    named (93 files/12,260,199 B).

Park gated/unverified by name (bus-flip, turning, gear1 B1, heavy pin,
drift rebase) — never waive a pin silently.

## Accept ledger — signed / owed

**Signed on record in inputs read: none.** (Ratin asset keeps and the
22:06 go-ahead are not pin accepts.) Owed, each signed or lane parked:
- D81 lane04 anchors/fences A1–A7 (w27b .85/≤.7 fence .9; w05 .90 fence
  .92; M caps; tap anchors; gear1 +.10+ceilings; I/A anchors) — restated
  D82 lane09 ACCEPTS §A; plus B1 (B-mild), B2/B3, C1/C2 feel.
- D82 lane07 parking U-turn gate (cars lose 8m-road single-sweep U-turn)
  + pins steering-lock/power/curvePhysics/steering-loose; radiusFull-
  only fallback named.
- D82 lane10 steering-loose cruise bus 50→44 / ptruck 50→48; corner
  clip .32→.51m tradeoff.
- Upstream already-landed, accept still owed: seated proposed surfaces
  (b158fb4+), steering-loose rebases a88efae (verify bus need=NaN fixed
  by tuning not masking), density/fleet counts+seeds+FOOT/FP
  (c7df610…6a14a98 — new since INTEGRATION-READY, add to ledger).
- Ratin/design: collision porch A-vs-D; haveli D1–D5; animals Q1–Q6;
  cars Q1–Q10; NPC Q1–Q15; perf cap 150/350k vs vram 130/300k; GitHub
  binaries real-git/Release + batch01 email eyeball; bus roll/door,
  gear-1 duration, turning 3-point cost — Chrome verdicts.

## Counts / honesty

1 lane agent (this lane), prep only. No code applied, no tests run, no
scratch commit (flag). Files: PLAN.md, REPORT.md, APPLY-CHECK.md +
quarantined scratch clone. Gate0 UNPASSED.
