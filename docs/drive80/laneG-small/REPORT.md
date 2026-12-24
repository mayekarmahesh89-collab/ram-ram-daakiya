# Drive80 laneG-small — REPORT (worst first)
Regenerated from drive79/laneG-small REPORT/PLAN (its PATCH.diff was
corrupt: `git apply` -> "corrupt patch at line 102", reproduced).
Base: drive79/integrator HEAD b37d0df (A/H/I/R already integrated;
laneG was not), git-archived to drive80/laneG-small/repo scratch.
Integrator untouched. Gate0 UNPASSED; headless != feel/FPS/sound;
Opus NOT run. No panel/GitHub/purchases/downloads.
Note: an execution-risk flag fired on the final verify command;
per Ratin's go-ahead the work was already complete — no further
code was run after the flag.

## What was regenerated (7 files, +194/-23)
1. **NPC stature + dialogue aim** (npcGait.ts, assets.ts, main.ts).
   Same-GLB villagers were height clones (4 women 1.627m, 3 farmers
   1.748m, elder Tau = Balwan, both over 1.72m hero; GLB bind maxY
   re-measured this session: dadi 1.552, woman 1.627, shopkeeper
   1.687, postman 1.711, farmer 1.748, hero 1.72 — matches Drive79).
   variant.heightMul ±3% (Amro .97/Kamla 1.02/Rajbala .985;
   Tau .97/Balwan 1.02/Driver .99; Seth .99; Sunita/Dadi/hero
   identity), group scale in personMesh (bundle/blob are group
   children — verified in main carrier code), authoredWalk x
   heightMul at the single main call site, per-person
   npcCrownHeight/npcEyeHeight at all 5 dialogue sites (was flat
   crown 1.72/eye 1.58, 9.3cm over Sunita; Dadi seated 1.42/1.28
   kept). After: women 1.578-1.660, farmers 1.696-1.783,
   Sunita eye 1.487, Balwan crown 1.783.
2. **Prop knock behaviour** (roadProps.ts). Partial tip froze
   leaning until 25s reset (crate@2.3 tip .087, charpai@2.0 .147 —
   reproduced); centre hit spun as hard as a clip (1.600 both —
   reproduced); tipped cone puck-slid 20.67m. Fix: gravity
   righting 1.2/s below balance point for maxTip>=1 kinds
   (sacks/mailbags slump preserved), spin magnitude by hit offset
   (centre .240 vs clip .745 rad/s; legacy no-centre callers
   bit-identical), tumble friction x(1+.6*tip) speed-gated under
   ~5m/s. **Deviation from Drive79 patch, found by testing:**
   ungated tumble friction broke props67 pin (1m/s cone nudge
   moved .1m vs pin >.15m, baseline .2m); speed gate restores it.
   Measured travel @15 knock, before -> after: cone 20.67->13.99m,
   crate 5.69->4.40, parcels 7.18->5.37, charpai 5.48->4.35,
   sacks 1.29->1.28 (slump tip .05 kept). Clipped crate/charpai
   now right to tip 0.
3. **Cone visual** (testLoop.ts). Was plain ConeGeometry(.32,.75)
   solid glossy 0xb84a12 rough .7, no base/band, 8 clones. Now
   truncated body + square base flange + faded cream band (~7mm
   proud), vertex colours rusty palette, rough .82, env .25,
   per-instance warm tint, 1 draw. Same .75m span/centred origin/
   collider/sync (body .73 tall vs Drive79 draft .70, so top
   stays at +.375 exactly).

## Verification (actually run, in scratch)
- New asserts in wired tests: npcGait 3 laneG PASS, roadProps
  5 laneG PASS. No package.json change.
- PASS: npcGait, roadProps, props67 (after speed-gate fix),
  props69, personAnim, seats, seated (1628/0), theme, dialogue
  (162/0), height, carryWiring, carryPose, dead-code-gate,
  material-census.
- Pre-existing at base HEAD, NOT from this lane (verified by
  stash/baseline): props68/70/71 crash + tsc 207 errors, all in
  untouched src/sim/vehicles.ts + drive72Speed.test.ts;
  main-glue FAIL "W+S -> burnout input" also at baseline.
  tsc: zero errors in the 7 lane files.
- PATCH.diff `git apply --check` + apply + npcGait/roadProps/
  props67 re-run PASS on a pristine git-archive of integrator
  HEAD b37d0df (in /tmp, integrator never modified).

## Honest ceiling / not fixed
- NPC geometry/texture gap vs hero unchanged (asset problem).
- No children/small NPCs in cast; none invented.
- Cone still slides ~14m from cap (roadProps >8m pin kept;
  lowering cap is integrator/Ratin call).
- Height scale also scales gesture reach/bundle ±3% — intended.
- Look/feel unjudged until Ratin drives real Chrome (Gate0):
  integrator still owes cast line-up + cone close-up screenshots.

## Files
drive80/laneG-small/{PATCH.diff,REPORT.md,repo/} — repo/ is the
scratch tree with the patch applied (base commit = b37d0df
archive). Integrator conflict watch: main.ts dialogue/walkRate
lines, testLoop cone block — recheck if other lanes land first.
