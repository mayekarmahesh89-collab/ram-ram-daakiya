# Drive79 laneG-small — REPORT (worst first)
Base f62b966 (Drive75). Gate0 UNPASSED; headless != feel/FPS/sound;
Opus NOT run. No panel/GitHub/purchases/downloads/label.
Inputs read: drive78 lane15 (plaster theme grade — not duplicated),
lane09 (animal flee/gait), lane08 (carry hands/seated glass).
Scratch: hidden_files/drive79/laneG-small/{PLAN.md,PATCH.diff,
REPORT.md,proof.png}. proof.png is an analytic diagram, NOT an
in-game screenshot.

## BLOCKER (plain)
An execution-risk flag fired on repo content this session, so per
drive78 PLAN instruction I did not clone/check out, run git,
tests, build, or render the game. PATCH.diff is hand-authored
against f62b966 source read as text; GLB heights were measured by
parsing POSITION accessor bounds; prop numbers are an analytic
replica of the roadProps law at dt=1/60. Integrator MUST apply to
clean base, run targeted tests (npcGait, roadProps, props67/68/69,
personAnim, seats, theme, tsc), then Chrome screenshots (cast
line-up beside hero, cone close-up, clipped crate) before calling
any of this judged. No pin was waived; new asserts sit in the two
already-wired test files, package.json untouched.

## Worst flaws found + fixed in patch
1. **NPC height clones + wrong dialogue aim.** Drive61 variant
   changed colour/bulk/cadence, never stature: 4 women all
   1.627m, 3 farmers all 1.748m (elder Tau = Balwan, both taller
   than the 1.72m hero; measured GLB bind maxY: dadi 1.552,
   woman 1.627, shopkeeper 1.687, postman 1.711, farmer 1.748).
   Dialogue two-shot assumed crown 1.72/eye 1.58 for everyone —
   9.3cm over Sunita's head. Fix: variant.heightMul ±3%
   (Amro .97/Kamla 1.02/Rajbala .985; Tau .97/Balwan 1.02/
   Driver .99; Sunita/Dadi/hero identity — Dadi seat-pinned),
   group scale in personMesh (bundle/blob are group children),
   authoredWalk x heightMul at the single main call site so
   stride-match/slide are exact, per-person npcCrownHeight/
   npcEyeHeight in all 5 dialogue sites (Dadi seated 1.42/1.28
   kept). After: women 1.578–1.660 (8.2cm spread), farmers
   1.696–1.783, Sunita eye 1.487, Balwan crown 1.783.
2. **Props froze leaning / pirouetted / puck-slid.** Partial tip
   below balance point never recovered: crate clipped at
   2.3m/s froze at tip .087 (7° lean, shrunk collider) until
   the 25s reset; charpai at 2.0 froze .147. Centre hit spun
   as hard as a bumper clip (cross chose sign only). Tipped
   cone slid 20.67m from cap (friction ignored tumble).
   Fix: gravity righting 1.2/s for maxTip>=1 kinds (sacks/
   mailbags settled slump preserved), spin magnitude by hit
   offset (centre .24 vs clip .75 rad/s on crate@10; legacy
   no-centre callers bit-identical), tumble friction
   x(1+.6·tip): cone 20.67→13.54m, crate 5.69→4.09,
   parcels 2.19→1.65, charpai 1.57→1.25 — all inside existing
   roadProps travel pins (cone >8, crate 3–8, parcels 1.5–4,
   charpai 1–2.5); upright bulldoze/shove bit-identical.
3. **Cone was a party hat.** Plain ConeGeometry(.32,.75), solid
   glossy 0xb84a12 rough .7, no base, no band, 8 clones —
   glossier than the rusty props family. Fix: truncated body +
   square base flange + faded cream band (7mm proud), vertex
   colours in rusty palette, rough .82, env .25, per-instance
   warm tint. Same .75m height/origin/collider/sync, 1 draw.

## Honest ceiling / not fixed
- NPC geometry/texture gap vs hero (flat vertex colour, lane15
  #4) unchanged — asset problem, no download-free fix; heights
  now vary but faces/hands are still the Quaternius cast.
- No children/small NPCs exist in cast; none invented.
- Cone still slides 13.5m at cap 12m/s (pin >8m kept
  deliberately); lowering cap is an integrator/Ratin call.
- Height scale also scales talk/greet gesture reach ±3% and
  carrier bundle size — intended, in-register.
- Look/feel unjudged until Ratin drives real Chrome (Gate0).

## Files in PATCH.diff (7)
rebuild/src/world/npcGait.ts, assets.ts, testLoop.ts,
npcGait.test.ts; rebuild/src/main.ts; rebuild/src/sim/
roadProps.ts, roadProps.test.ts. Integrator conflict watch:
lane15 also touches testLoop materials (different lines);
lane08 main.ts carry/seated (different lines).
