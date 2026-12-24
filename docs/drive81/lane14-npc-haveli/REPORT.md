# Drive81 lane14 — small NPC / theme / haveli audit (worst first)

Base: integrator `drive79/integrator/repo` HEAD **48ee6ea** (moved past
STATE.md's b83eec8 during Drive80/81; laneG already integrated there at
7a6a294, truck-paint/punch/bus after it). Scratch = git-archive of
48ee6ea in `lane14-npc-haveli/repo/` (base commit 77d8eb9). Integrator
untouched. No panel/GitHub/label/downloads/purchases/multiplayer.
Gate0 UNPASSED; headless != feel/FPS/sound. Opus/Grok/Gemini NOT run.
Indian-man-in-dhoti: still no verdict (picture not visible to Ratin
21:37–21:39) — nothing downloaded or integrated for it here; re-show
owed by asset lane, not this audit.

## Worst first

1. **Haveli is still ONE 16×7 hall, not darwaza→courtyard→stairs→rooms.**
   Shipped: front darwaza + veranda + single hall (back wall z−3.325,
   dressing on it), enterable and route-proven, but no courtyard, no
   stairs/gallery/rooms. `haveli2.ts` spec (20 rooms, courtyard
   7×6, deorhi/baithak/store/side/back/upper/jharokha) is in tree and
   **zero-runtime** — verified: no importer outside haveli2.test/
   haveliWiring.test; haveliWiring guard PASS. Phase-B is one atomic
   integrator lane (~600–900 lines, 6 files, 78/13 table still
   accurate); **no half-wiring attempted here.** Decision list below.
2. **NPC quality gap vs hero is geometry/texture, unchanged.** Cast =
   5 GLBs for 10 people (woman×4, farmer×3, dadi, shopkeeper, postman);
   flat vertex colour + grain vs hero atlas. No children/small NPCs
   exist. Stature/behaviour numbers are now bounded (below) — the
   remaining "small characters poor" is an asset problem, picture-first,
   not a palette/scale number. Dhoti candidate has no Ratin verdict.
3. **Six houses = one geometry; tints were 3+3 exact clones** (Ratin:
   "houses same colours"). PATCH.diff fixes the tint half: 6 distinct
   rusty wall tints, pairwise distance ≥.041, wall luminance ≤.652
   (A-family cap), warm r>g>b kept, curtain ratio untouched, data-only
   in buildings.ts (flows to instanced/placeholder/silhouette).
   Geometry sameness + GLB-house env .35 (3.5× hero cloth .10, vs
   plaster .18) remain — env is the one knob if houses still read
   pale/washed in Chrome; not changed blind here.
4. **Pre-existing failure at base, NOT this lane:** densityWiring
   rc1 "9 parked seeds" at pristine 48ee6ea (stash-verified).
   Integrator: do not attribute to lane14; full npm test will hit it.

## Enterable-house audit — 14/14 dwellings enterable (evidence)

| Dwelling | Enterable | Evidence (run this lane, scratch) |
|---|---|---|
| house-a-ne, house-b-nw, house-b-ne, house-a-sw, house-a-se, house-b-s | YES 6/6 | houseEnter 447/0: walk-in/out door path clear r.35, E step in/out, shut leaf blocks, open leaf clears, interior camera clamped 8 headings, front-porch hint (real door is veranda-side −z) |
| dakghar (−18,44) | YES | houseEnter: forecourt→counter walk clear, E in/out, shut-leaf refusal, no E through side walls |
| haveli (−2,38) | YES (hall only) | houseEnter: chabutra→darwaza→(−2,37)→back aisle clear, E in/out, floor support .40. Courtyard/stairs/rooms: NO — see worst #1 |
| 6 far huts (field/horizon) | YES 6/6 | farHuts 265/0: real door gap + hinged leaf + interior, E in/out, wrong-side hint |
| kirana stall, chaupal, akhara, toka, khel, tubewell | open structures, no interior to enter | counter/awning, open platform etc. in testLoop place() — not sealed houses |
| density/horizon silhouettes | n/a | no enterable:false anywhere in src; no sealed dwelling found |

Caveat: proof is collider/prompt/camera maths headless. Whether entry
*feels* right (door swing, camera glide, interior light) is Ratin's
real-Chrome call, Gate0.

## NPC stature/theme verification vs laneG patch

laneG (drive80 regen) is **already integrated** (7a6a294) — verified
wired, not just present:
- `heightMul` ±3% per named villager; group scale in personMesh
  (assets.ts:2472, bundle/blob are group children); authoredWalk
  × heightMul at the single main call site (main.ts:7717).
- Per-person crown/eye at dialogue sites (main.ts:3368/3380/3392/3433);
  no flat 1.72/1.58 NPC aim remains (hero 1.72/1.58 correctly kept,
  Dadi seated 1.42/1.28 kept).
- Cast-name coverage exact: 6 mission + Kamla/Rajbala/Balwan carriers
  + Driver = 10, all keys in VARIANTS and CAST_CROWN_M — nobody falls
  through to the hash variant. Women 1.578–1.660m, farmers
  1.696–1.783m, Sunita eye 1.487, Balwan crown 1.783 > hero 1.72,
  Tau .97 no longer Balwan's twin.
- Theme: plaster grade+recipe wired ×4 choke points (theme.test pin),
  NPC dyes through themeGradeRGB, variant hue/val/sat/bulk bounded.
  Remaining cohesion debt ranked: house geometry/env (above),
  road/ground/water/sign env .55 family, NPC flat-colour vs hero atlas.
- Tests run: npcGait B6 PASS, personAnim ALL PASS, dialogue 162/0,
  theme THEME OK (incl. new tint assert), haveli2 all PASS,
  haveliWiring all PASS, w08 254/0, tsc --noEmit rc0.
  Full npm test NOT run (integrator owns; densityWiring pre-fails).

## Haveli Phase-B decision list D1–D5 (named, for Ratin — no half-wiring)

- **D1 Footprint:** B north expansion (compound z0 −9.5, courtyard
  7×6 open sky) vs A strip-in-place (1.97m < horse sweep 2.36, no sky).
  Recommend **B** (spec already B-shaped; registry hd 3.5→6.5 cz−3).
- **D2 Build route:** parametric-ours from haveli2 spec (169 boxes,
  +0 draws, rusty palette — note spec lime [.78,.68,.50] must enter
  through the props-soup grade choke point or it reintroduces the
  pale-haveli cell 78/15 fixed) vs Mint CC0 shell (closed,
  non-enterable, surgery > spec). Recommend **parametric**.
- **D3 Animals/vehicles inside:** horse courtyard tether only
  (2.8,−4.8), rooms/stairs threshold-blocked; D3b block bike/scooter
  at darwaza, cycle exempt. Recommend **yes/yes**.
- **D4 Neighbour re-home:** west cows (−12,32)/(−11,27) clear of the
  expanded north wall; lorry/sedan seeds stay. Recommend **re-home**.
- **D5 Upper front:** attic/jharokha room over deorhi, no gallery cut
  across the front range. Recommend **jharokha room**.
Phase-B order + 7 touchpoints + risks: drive78/lanes/lane13/REPORT.md
(unchanged, re-verified zero-runtime at 48ee6ea). Do not start until
D1–D5 answered; delete/invert haveliWiring guard in that same lane.

## PATCH.diff
2 files, +42/−4 (buildings.ts per-house tints, theme.test.ts assert).
`git apply --check` + apply + theme.test PASS on pristine git-archive
of 48ee6ea in /tmp. Integrator conflict watch: buildings.ts tint lines
only; no package.json change (theme.test already wired).
Look unjudged until Ratin sees houses in real Chrome — if a variant
reads wrong, it is one multiplier in buildings.ts, not a repaint.
