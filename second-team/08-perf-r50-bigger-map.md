# Team B 8/15 — Performance audit r50 (draws/tris/shadows/instancing, bigger map + interiors)

Read-only audit of committed r50 `3399a1d` (`__RRD_BUILD="r50-2026-12-17-hero-idle"`,
game/index.html 17,912 lines / 8.80 MB). Working tree moved to r51 mid-audit;
all line refs are r50. No game files edited.

## 0. Measurement status — honest label

- **No r50 draw/tris/FPS measurement exists.** Last recorded: r31 opening
  draws 190→121 (commit msg). Gate in code still ≤220 with stale note
  "opening ~169, worst vista 216–222 (r18)" (L17176-79).
- I attempted headless SwiftShader measurement of committed r50 (extracted to
  /tmp): build did not reach `loaded` within 100 s at 320×180 — main thread
  blocked in >15 s stretches (1.5 shared CPU, parallel teams running).
  **Therefore: no fresh draws/tris numbers are claimed.** Numbers below are
  static accounting from code + GLB parsing, labelled as such.
- FPS: still **zero real-GPU numbers for any build ≥r31**. FEEL harness
  correctly nulls FPS under SwiftShader/headless/webdriver (L16897-16932);
  keep that contract. SwiftShader = draws/tris/programs only, when it loads.

## 1. Where the triangles actually are (static accounting, GLB-parsed)

Unique embedded GLBs: 26 assets, 7.64 MB base64, 206,674 tris total.

| Group | Tris | Note |
|---|---|---|
| Hero | 30,650 (1 prim) | + ink hull duplicates geometry ≈ +30k drawn |
| NPCs ×4 + loopbacks ×2 + cows ×2 | ~90k placed | 12.6–19.7k each; ink hulls on top |
| Vehicles ×6 + parked cycle | ~55k placed | tractor 16.6k, pickup 9.1k, cycle 8.8k |
| Buildings placed (shop 9.8k, yadroA 7.9k, yadroLow 2.4k, rural 4.3k×8, bridge 5.5k, fences/oaks) | ~65k | merged by material, always submitted |
| Tree canopy lobes | ~53k + ~53k clone | 11 lobes × 80-tri icosahedron × ~60 trees; shadowFlags clones canopy ×0.78 scale (L17514-21) = second full canopy set |
| Tufts | ~30k | 900 field + 1900 near (1050 coarse), DoubleSide, frustumCulled=false |
| Ink hulls (env merged + veh + cast) | tens of k | LOD off >30–34 m (L16797-806) — good |

Verdict: **cast + ink + canopy-clone ≈ half the submitted tris**, not
buildings. Hero at 30.6k + 30k hull is AAA-hero budget on a phone target;
a 12–15k hero + hull, NPC LOD/impostor >40 m, and deleting the canopy
variation clone (use per-instance colour instead) are the three cheapest
big wins. None require art direction change.

## 2. Draw calls / instancing — what holds, what breaks at bigger map

Holds (keep): `mergeStatic()` material-merge of GLB statics + planes
(L13072), merged ink = 1 draw/root (L11500), instanced trees (3 species ×
trunk+canopy), tufts, bridge, blobs, cones, tread lugs; `world.matrixAutoUpdate=false`.

Breaks / risks for a much bigger map:
1. **Merged statics span the whole village** → bounding sphere always in
   frustum → every merged tri submitted every frame regardless of view.
   At 320×240 m this is survivable; at 2–4× area with more buildings it is
   the #1 scaling failure. Fix before map growth: merge per spatial cell
   (e.g. 40 m grid, merge key = material × cell). Draws +~2–4/cell visible,
   tris submitted down sharply. This is also the streaming unit (§4).
2. **Instanced sets span the map** (tufts frustumCulled=false L12836,
   canopy/trunks, blobs): vertex cost paid for instances behind camera /
   300 m away in fog. FogExp2 0.0042 (L17472) hides >~250 m visually but
   nothing culls there. Camera far 450 (L11345), sky sphere r420.
3. **No LOD anywhere** except ink distance toggle and loopback hide >75 m
   (mixer still updates, L16781). No THREE.LOD, no distance swap for
   buildings/vehicles/NPCs/trees. Highway speed = worst case: long
   sightlines submit everything.
4. **Fill-rate**: antialias:true always (L11331), pixelRatio
   min(dpr, 1.35 coarse / 1.75 desktop) (L11333), **no adaptive resolution
   in live scene** (legacy had it, not ported). Transparent overdraw:
   blobs, water, glass 0.55, dust/skid. On a weak phone this binds before
   draws do. Adaptive PR is still the #1 missing relief valve.
5. Per-frame CPU: all NPC + loopback + cow mixers every frame; 120 Hz
   physics substeps (more substeps/frame exactly when FPS drops — cap
   accumulator, e.g. max 4 substeps, slow-mo beats spiral); camera
   collision vs boxes/cyls/spheres arrays (linear scans — needs spatial
   hash at bigger map); DOM prompt/speedo/marker each frame.

## 3. Shadows — current law and its cost

- One directional, 1024² map, ±26 m box following player snapped to 0.2 m,
  `autoUpdate=false`, re-rendered on move or every 150 ms (L17469-78,
  L17824-28). Caster/receiver law L17489-17524: almost everything solid
  casts+receives; ground/road/fields/tufts receive-only; ink/blobs/water/
  transparent excluded. Contact blobs remain as grounding between updates.
- **PCFSoftShadowMap no longer exists in bundled three** — console:
  "PCFSoftShadowMap has been removed. Using PCFShadowMap instead."
  Code/comments claiming PCFSoft (r37) are wrong today; edges are PCF.
  Either accept PCF or implement soft via radius/VSM deliberately.
- Cost shape: shadow pass re-draws every caster inside 52 m box ≥6.7×/s
  even idle, ~every frame while driving fast (0.2 m snap). Casters include
  merged village-spanning meshes (whole merged building set enters shadow
  frustum if any part is in box — cell-merge §2.1 fixes this too),
  canopy + canopy-clone, cast skinned meshes. `renderer.info` counts
  shadow-pass draws in the same frame → DBG draws are bimodal; p95 gate
  partially measures shadow cadence, not scene draws. Report should split
  shadow vs main draws (sample info before/after, or record needsUpdate).
- Bigger map/interiors: keep single 1024 cascade ±26 m (2048 only desktop
  tier). Interiors: shadow box follows player indoors = wasted/wrong;
  interiors need their own cheap law (no sun shadow inside, baked AO /
  blob + hemisphere dimming) — see §4. Do not add interior point-light
  shadows; one shadow light total is the budget.

## 4. Bigger map + enterable interiors — architecture budgets

Streaming/LOD plan (build before content, retrofit is 3× cost):
- **Cells**: 40 m grid. Static merge per cell×material; cell visible if
  within ~180 m (fog) — frustum culling then works. Props/trees/tufts
  instanced per cell (or per 80 m super-cell), same visibility rule.
- **Asset streaming**: today everything is base64 in one 8.8 MB HTML,
  parsed up-front (loadAsset Promise.all, L15224) — boot already >20 s
  under CPU contention; bigger map + interiors cannot ship this way.
  Move GLBs to separate files, load by cell ring (near full, mid shell/
  LOD1, far impostor/none), dispose on exit. Keep meshopt; add KTX2
  textures if texture memory grows (anisotropy 8/2 already set).
- **LOD tiers**: building LOD1 = merged shell ≤800 tris at >70 m;
  vehicle/NPC hide or impostor >90 m (ink already off >34 m); trees
  canopy-only >80 m, blob-only >160 m. Hysteresis on every toggle.
- **Interiors**: separate scene-graph group per building, `visible=false`
  until door proximity/enter; interior merged per room×material, budget
  ≤25 draws / ≤60k tris per interior, no sun shadow, 1–2 fake light
  gradients. Exterior shell must not render interior faces (FrontSide
  already enforced for buildings L11477). Door = portal: while inside,
  exterior cells beyond the building can be culled — interior is a perf
  *win* if exterior is hidden, a loss if both render.
- **Collision/nav**: boxes/colliders/cam arrays are linear scans; add
  uniform-grid spatial hash keyed by cell before map grows; interiors add
  wall boxes only while active.

## 5. Budgets to enforce (proposed gates)

| Metric | Desktop (Ratin Chrome) | Phone (coarse) |
|---|---|---|
| Draws p95 (main+shadow split) | ≤220 total, ≤160 main | ≤180 total |
| Tris submitted p95 | ≤650k | ≤400k |
| Shadow map | 1024 (2048 opt-in) | 1024, ±22 m |
| Pixel ratio | ≤1.75 adaptive floor 0.85 | ≤1.35 adaptive floor 0.7 |
| Frame | p50 ≥55 fps, true 5% low ≥30, 1% low ≥24, 0 frames >50 ms in cruise | 5% low ≥30 |
| Interior | ≤25 draws, ≤60k tris, 0 shadow lights | same |
| Boot to playable | ≤5 s broadband | ≤8 s; streamed after |

Gate enforcement: headless `?perf=<pose>` regression (teleport+camera,
dump __feelReport) per build for draws/tris (SwiftShader-valid); real-GPU
matrix on Ratin's Chrome + one Android for FPS. Re-baseline first — the
220 gate with r18 note must be replaced by measured r5x numbers, then
gate = baseline +10%.

## 6. Priority order for integrators

1. Adaptive pixel ratio + substep cap (mobile survival, zero art change).
2. Cell-merge statics + per-cell instancing (unlocks bigger map, fixes
   shadow-pass bloat and frustum culling in one move).
3. Delete canopy clone; hero/NPC tri diet + NPC mixer/LOD culling >60 m.
4. Split shadow/main draws in FEEL report; fix PCFSoft claim; re-baseline
   gates with a measured run.
5. External GLB streaming by cell ring before adding map/interior content.
6. Interior portal groups with the §4 budget from day one.
