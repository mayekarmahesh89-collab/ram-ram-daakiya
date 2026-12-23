# Drive78 lane01 canal+hud-combined-verify — REPORT (worst first)
Base Drive75 f62b966 -> scratch commit 1a977f6 in
hidden_files/drive78/lanes/lane01/repo. Base verified clean f62b966
after. NO panel/GitHub/purchases/multiplayer/label bump.
Gate0 UNPASSED; headless != feel/FPS/sound. Opus 5.5 NOT run.

## Worst residuals (inherited, unchanged by combining)
1. Canal: lorry nose-in off2.2/2.6 intake stall-roll to centre
   remains; nose-out forward rollback 1.1-3.2m; scooter edge stall;
   tractor off2.6 escape slower (19.1s). Reverse-climb feel/spray/
   sound unverified — Ratin real-Chrome canal reverse-out judges.
2. HUD: worst transient still 248x190 at 800x600 while hint+msg+
   brake live (steady 248x111); 500px fine-pointer still 49.6%W;
   compact drops cam chip/rank/streak (U restores, diary J shows).
   Geometry was headless-harness measured in Drive77 lane; NOT
   re-shot here — integrator must re-shoot in real bundle.
3. Combined full npm NOT run in this lane (task: targeted unless
   time; each patch alone was full-npm rc0). Integrator's ONE full
   npm on the Drive78 integration remains the gate.

## Apply result: BOTH CLEAN, ZERO conflicts
- Canal PATCH applied clean (rc0): vehicles.ts,
  drive71CanalReverse.test.ts (new), package.json.
- HUD PATCH applied clean after canal (rc0, --check ok first):
  index.html, main.ts, hud.ts, hud.test.ts. No file overlap
  between the two patches at all; HUD has no package.json hunk.
- package.json test-chain: base 142 -> 143 cmds, added exactly
  drive71CanalReverse once, removed none, no duplicates, base
  order preserved (script-verified). Nothing to hand-merge.
- Combined PATCH.diff (7 files, +276/-58) `git apply --check`
  clean vs f62b966.

## Tests (targeted.log)
- tsc --noEmit rc0.
- Targeted 18/18 PASS, 0 fail: drive71CanalReverse,
  drive70CanalBank, drive68CanalReverse, canalTorque,
  canalTraverse, water-escape, water, stall, gate0-water-brake,
  recovery (79/0), trace, hud, speedFeel, settings, dom,
  promptPriority, minimap, credits-gate (17/17 GLBs).
  (Slow wall-clock ~11min, parallel-lane CPU contention; trace
  alone ~7min. No pin moved/waived.)

## Verdict
Canal+HUD combine safely as-is onto f62b966 in either order
(disjoint files). Safe for integrator to apply first per Drive78
PLAN; label bump/bundle/panel/full-npm are integrator steps.
