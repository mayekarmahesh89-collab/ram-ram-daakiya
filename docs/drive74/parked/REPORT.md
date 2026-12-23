# Drive74 parked safe lanes prep — lane16 + lane10 + lane09 vs aac9c27

Order per drive73/lane04-parked/REPORT.md: lane16 alone, then
lane10+lane09 with ONE package.json hand-merge. Scratch only
(`drive74/parked/repo`, clean clone of aac9c27; node_modules
symlinked from integrator repo). No panel/GitHub/integrator-repo
edits. Gate0 UNPASSED; headless != feel/sound; Ratin Chrome/ear
check still owed (lane09 voices unheard, lane10 coefficients
unjudged).

## Patches ready for integrator (apply at repo root, in order)

1. `01-lane16-quests-npc.patch` — vs aac9c27.
2. `02-lane10-09-props-speedaudio.patch` — vs (aac9c27 + 01).
3. `00-combined-vs-aac9c27.patch` — both steps as one diff.
Scratch commits: f366078 (lane16), e50544d (lane10+09) on aac9c27.
Verified: both patches `git apply --check` + apply sequentially
on a pristine aac9c27 worktree (P01_OK/P02_OK).

Integrator warning: drive74/integrator/repo already has Drive73
lane02 bike applied dirty (package.json/vehicles.ts/
steering-loose.test.ts/drive73BikeLatG.test.ts). No file overlap
with these patches EXCEPT rebuild/package.json test chain —
applying 02 after lane02 will conflict on that one line;
hand-merge keeping drive73BikeLatG + props71 + drive71SpeedAudio
(all insertions, remove none). Everything else applies clean.

## Test-apply results (the lane04 blocker, now done)

- Baseline aac9c27 targeted suites all rc=0 before patches
  (npcGait, main-glue 128, missions, save, dialogue, entities,
  obstacle, props69/70, tyreScratch, audio, hud 189,
  exhaustProfiles; dead-code PASS 216 files; surface PASS).
  Full `npm test` baseline NOT run (138-cmd chain; integrator's
  full run still owed for attribution).
- Lane16: main.ts/npcGait.ts/npcGait.test.ts applied clean
  (offsets +16/+42 in main.ts). main-glue.test.ts hunk FAILED
  as-is: its lane15 anchor is no longer at EOF (Drive71 lane03
  residual block appended after it in aac9c27). Re-anchored:
  same 2 checks appended before final console.log. Result:
  main-glue 128 -> 130 checks ok; npcGait/missions/save/
  dialogue/entities all rc=0.
- Lane10 + lane09: both applied clean excluding package.json
  (`git apply --check` rc=0 each, no offsets/conflicts reported
  beyond clean apply). Package merged ONCE on aac9c27's chain:
  props71 inserted after props70 (lane10 intent),
  drive71SpeedAudio appended at chain end (lane09 intent);
  138 -> 140 commands, each name exactly once, JSON valid,
  single-line diff.
- One fix beyond verbatim: drive71SpeedAudio.test.ts broke
  `tsc --noEmit` (node:fs/process, 2 errors — only errors in
  tree; build runs tsc). Added the existing drive72TyreScratch
  pattern (`// @ts-ignore node builtin in test` +
  `declare const process`). tsc now rc=0, test still PASS.

## Suites after all three lanes (all rc=0)

props71, props67/68/69/70, obstacle, rockBump, roadProps,
suspension, drive72Porch, colliders, drive71SpeedAudio,
tyreScratch, drive72TyreScratch, audio, hud (189),
exhaustProfiles, main-glue (130), npcGait, missions, save,
dialogue, entities. Gates: dead-code PASS (218 files, +2 new
tests, no anchor edit needed), surface-gate PASS (tyreScratch
allowlist holds), material-census OK. tsc --noEmit rc=0.

Not run: full npm test, build/bundle, browser/Chrome, ear check.
