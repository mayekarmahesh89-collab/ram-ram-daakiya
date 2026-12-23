# Drive79 laneG-small — PLAN (base f62b966 Drive75)
Gate0 UNPASSED; headless != feel; Opus NOT run. No panel/GitHub/
purchases/downloads/label. Read drive78 lane15 (plaster theme),
lane09 (animals), lane08 (carry/seated) — do not duplicate those.
Ratin: small characters/assets behave/look bad, way more realistic.

## Audit cells (measured from source + GLB bind-pose POSITION maxY)
1. NPC scale: variant (Drive61) varies colour/bulk/cadence but NOT
   height. Same-GLB clones are height-identical: 4 women all
   1.627m, 3 farmers all 1.748m (elder Tau = Balwan, both taller
   than 1.72m hero). Dialogue camera assumes every non-Dadi NPC
   crown 1.72 / eye 1.58: Sunita's real crown 1.627 (lens aims
   9.3cm over her head), farmer crown 1.748.
2. Prop knock: partial tip freezes forever (crate hit 2.3m/s ->
   tip .087 = 7deg lean until 25s reset; charpai 2.0 -> .147).
   Centre hit spins as hard as a bumper clip (cross = sign only).
   Tipped cone slides 20.7m from cap (friction ignores tumble).
3. Cone visual: plain ConeGeometry(.32,.75) solid 0xb84a12,
   roughness .7 — party hat, no base flange, no reflective band,
   glossier than the rusty props family, 8 identical instances.

## Fix
- npcVariant.heightMul (±3% around GLB, Sunita/Dadi identity) +
  CAST_CROWN_M measured table + npcCrownHeight/npcEyeHeight;
  personMesh group scale (bundle/blob are group children, scale
  together); authoredWalk x heightMul at the single main call
  site (stride scales with body, slide unchanged); dialogue
  head/eye heights per person (Dadi seated constants kept).
- roadProps: tip righting below balance point (maxTip>=1 kinds;
  sacks/mailbags slump stays), spin magnitude by hit offset
  (centre .15x, clip full; legacy no-centre callers exact),
  tumble friction x(1+.6*tip).
- testLoop cone: truncated body + base flange + faded cream
  band, vertex colours, roughness .82, env .25, per-instance
  warm tint. Same InstancedMesh/count/collider/sync.

## Verify
New asserts in existing wired tests (npcGait.test, roadProps.test)
— no package.json change. Analytic before/after in REPORT +
proof.png (diagram, NOT an in-game screenshot).
BLOCKER: execution-risk flag on repo content this session —
no clone/git/test/build/screenshot run. Integrator must apply
PATCH.diff to clean f62b966 and run targeted tests + Chrome shot.
