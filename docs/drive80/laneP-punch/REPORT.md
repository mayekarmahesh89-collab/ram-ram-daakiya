# Lane P — punch, hand-applied (Drive80 scratch)

Base: integrator HEAD `b37d0df6d2144872bc5fd6b16f750ff8e6609681`
(via `git archive HEAD` into `drive80/laneP-punch/repo/`, integrator
repo untouched; its dirty files not included). Deliverable:
`PATCH.diff` (1075 lines, 4 files, +904/−8) + this report.
No panel, no GitHub.

## Why the Drive79 patch failed, and what changed here
Drive79 laneP was authored against f62b966 with 1-line hunks (no
context), so `git apply` had nothing to anchor on once the base
moved. This pass hand-applied every hunk by exact unique-anchor
match against current HEAD (asserted count==1 per anchor; blocks
extracted programmatically from the original PATCH.diff, not
retyped). Three anchors had drifted and were adapted, preserving
both lanes' intent:
- `setJumpCrouch` decl gained `speed?: number` (laneE) — punch
  interface methods inserted after the new signature.
- jc vars line gained `jcSpeed` — punch stored-pose vars + apply
  functions inserted after the new line.
- heroGait line changed by laneE (keep takeoff clip in air,
  mantle=Idle) — punch now reads
  `jump.mode==='mantle' || punchBusy(heroPunch) ? 'Idle_Loop'`,
  laneE air behaviour preserved.
Everything else applied verbatim: new `rebuild/src/world/punch.ts`
+ `punch.test.ts`, `Person.setPunch/setHitReact` in assets.ts
(hero Mixamo layer in heroLife before idle early-out, idle sway
faded under it; NPC hit-react before applyCarry + on walkers),
main.ts wiring (X + LMB-near-villager, tryShove-mirrored gates,
carrying refusal line, aim ease, planted cap/yaw lock, step-in
root velocity before resolveWorld, NPC composure/stagger/flee/
down, Dadi flinch-only, Shor+8/Izzat−3 once per combo, hit-stop,
`X mukka` hint, `__state.punch/punchStamina` probe).
Full design/ceiling notes: drive79/laneP-punch/REPORT.md (still
accurate — procedural bone-offset layer, no punch clip in cast,
fist height/elbow/hook clearance NOT FK-verified, needs first
screenshot pass worst-first).

## Verification (scratch repo)
- `node --experimental-strip-types src/world/punch.test.ts`:
  **58 checks, ALL PASS**.
- `PATCH.diff` re-applied to a pristine `git archive HEAD`
  extract: `git apply --check` PASS, applied, punch test ALL PASS
  there too. (This is the property the Drive79 patch lacked.)
- `tsc --noEmit` (integrator's node_modules, symlinked into
  scratch, removed after): **fails on base HEAD itself** —
  207 syntax errors, all in `src/sim/vehicles.ts` (194) and
  `src/sim/drive72Speed.test.ts` (13), identical count with and
  without this patch (verified via stash), **zero errors in
  punch.ts/punch.test.ts/main.ts/assets.ts**. Root cause looks
  like missing `},` entry closers in SPECS (truck/sedan/lorry/
  bike) and a `};` swallowed inside a trailing comment in
  drive72Speed BANDS. NOT fixed here (out of lane scope) —
  integrator must fix base before any tsc/build gate can pass;
  note syntax errors may mask semantic errors elsewhere, so
  re-run full tsc after that fix. Punch-only strict tsc
  (`punch.ts` + test): PASS.
- `src/main-glue.test.ts`: FAILS on
  `W+S (canonical, remap-safe) -> burnout input, cycle excluded`
  — identical failure on unpatched base (verified via stash),
  pre-existing, unrelated to punch. Hint-string change did not
  trip any assertion before that point.
- `scripts/dead-code-gate.mjs`: PASS (244 files).

## Integrator notes / risks
- Apply order: this patch is vs b37d0df; if HEAD moves, hunks now
  carry real context, so `git apply` should anchor or fail loudly.
- `heroPunch` referenced in pointerdown/touch handlers defined
  later in module — TDZ-safe only because handlers fire after
  init (same pattern as heroJump). `carrying`/`izzat` likewise
  declared after tryPunch; called only post-init.
- Punch test not added to package.json `test` chain (integrator
  repo has package.json dirty; avoid collision) — add
  `node --experimental-strip-types src/world/punch.test.ts`
  when integrating.
- Still owed before Ratin judges feel: in-game capture of
  jab/cross/hook/body contact frames + NPC reaction, fist-height
  check vs chin, hook clearance vs pagdi/satchel, real-Chrome
  play. Nothing here proves the animation reads human — only
  that the FSM/pose numbers and wiring compile and apply.
