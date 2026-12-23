# Drive70 lane16-perf-hud — knockable-pool cull + stale-label guard

Scratch only; shared repo/panel never edited. Base efeb533 (HEAD
moved during lane to 16ff92a Drive69; patch is vs efeb533,
apply-verified on fresh efeb533 archive). Gate0 UNPASSED;
SwiftShader FPS invalid — no FPS claimed. Opus 5.5 NOT run.

## Census (tools/perf-census.mjs, 41 poses, world main+shadow)

Tool fix first: census ignored `InstancedMesh.boundingSphere`
(three r170 renderer tests it), undercounting +1 draw/+48 tris
in 27/41 poses. Baseline below is renderer-faithful
(census-before2.json); spawn/worst unchanged by the tool fix.

| pose | before draws/tris | after draws/tris |
|---|---|---|
| spawn198 | 83 / 229,918 | **82 / 229,726** |
| worst (bridge-e-h270) | 86 / 253,314 | **82 / 250,820** |
| mean (41) | 72.3 / 196,220 | **68.4 / 194,355** |

Every pose improves (min −1 draw; far poses −10 draws/−7,616
tris). Full-frame estimate (world + D59 residual 54/67,876):
spawn 137→**136 draws / 297,602 tris**; worst 140→**136 /
318,696**. Law ≤150/≤350k: PASS, margin 14 draws / 52k tris
at spawn. Resident unchanged 111 meshes / 461,142 tris.

## Fix 1 — knockable/cone pools frustum-cull (testLoop.ts)

Worst remaining waste (D68 next-lever): 5 knockable pools +
cones were `frustumCulled=false`, submitted main+shadow every
frame even wholly off-screen (spawn-h0: all 5 outside main
frustum, still drawn). Now they cull on the InstancedMesh
bounding sphere covering live instances; `updateRoadProps`
recomputes it only when a prop actually moved (≤8 instances/
pool). Sphere is conservative → no pixel can change; shadow
pass uses the same sphere. Verified: all 6 pools cull=true
with finite radii (crate r=69.5 m — instances span village,
still culls at far districts); crate knocked at 14 m/s, after
3 s sphere still contains it. Cone mesh named
`knockable-cones` for census legibility.

## Fix 2 — HUD label single-point guard (hud.ts/main.ts)

Before: label was a literal buried at main.ts:8454
('Drive68+walkfix'), no guard — the w21 stale-label failure
mode, relocated. (HEAD indeed moved to Drive69 during this
lane; a literal-bump commit 16ff92a touched main/hud-fixture.)
Now `export const BUILD_LABEL` at top of hud.ts is the single
source; main.ts passes the const. hud.test.ts enforces: main
passes BUILD_LABEL, no DriveNN literal in main.ts, exactly one
label literal in hud.ts, label shape. **Integrator: set
BUILD_LABEL='Drive70+walkfix' (one line) and drop literal
bumps in main/hud.test fixture.** Value left at Drive68+walkfix
in patch so the bump is explicit at integration.

HUD occlusion/mobile: index.html already carries D51 wrap/
shrink guards (.hud-top flex-wrap, lane width divided by
--hud-scale, portrait caps); no new defect found by inspection
— not screenshot-verified (SwiftShader invalid).

## Tests

- hud.test: 173 PASS (incl. 4 new label-guard checks)
- perfCull.test: 51 PASS; dead-code-gate: PASS (195 files)
- census re-run: census-after.json (table above)
- PATCH.diff `git apply --check` + apply vs efeb533: OK
- Files: testLoop.ts, hud.ts, hud.test.ts, main.ts,
  tools/perf-census.mjs (5)

## Next levers (not taken)

- ground-outer 12 chunks merge (−4.1 draws mean, +10.8k tris)
- leafCards shadow 10,012 tris; quadrant pools trade wrong
  while draws bind less after this lane — re-evaluate.
- Crate/sacks pool radii 69.5/63 m limit cull wins near core;
  splitting pools by district would cost +draws when visible.
