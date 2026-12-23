# Drive78 lane01 canal+hud-combined-verify — PLAN (plan first)
Base clean Drive75 f62b966 at hidden_files/drive75/repo (do NOT modify).
Work ONLY in hidden_files/drive78/lanes/lane01/. Gate0 UNPASSED,
headless != feel/FPS/sound, Opus 5.5 NOT run (Muse Spark lane agent).
NO panel/GitHub/purchases/multiplayer/label bump.

Inputs (read as diffs + REPORT.md):
- drive76/canal/PATCH.diff: vehicles.ts (double grade FF removal +
  S-brake creep trap) + new drive71CanalReverse.test.ts + package.json
  test-chain append. Alone: full npm rc0, 143 cmds.
- drive77/hud/PATCH.diff: index.html + hud.ts/hud.test.ts + main.ts
  (compact HUD 330->248px, U expands). Alone: full npm rc0.
  No package.json hunk expected — verify.

Steps:
1. git clone --shared base -> lane01/repo at f62b966; symlink
   rebuild/node_modules from base.
2. git apply --check both vs base; apply canal then HUD (risk order
   per drive78 PLAN); record clean/conflict per file.
3. package.json: verify test-chain keeps every command exactly once
   (142 base + drive71CanalReverse once = 143; no dup/drop vs base).
4. tsc --noEmit + targeted canal matrix (drive71CanalReverse,
   drive70CanalBank, drive68CanalReverse, canalTorque/Traverse,
   water/water-escape, stall, gate0-water-brake, recovery, trace)
   + HUD set (hud, speedFeel, settings, dom, promptPriority,
   minimap, credits-gate). Full npm only if time permits.
5. Scratch commit; PATCH.diff vs f62b966 + REPORT.md worst-first.
   Verify base repo still clean f62b966 after.
