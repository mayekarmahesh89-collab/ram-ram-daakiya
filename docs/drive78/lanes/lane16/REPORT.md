# Drive78 lane16 — perf/bundle audit (base f62b966)
Gate0 UNPASSED. SwiftShader FPS invalid (none claimed). Opus NOT run.
No panel/GitHub/purchases/label. Runtime change: NONE (report + census
record only — no safe trim found, see rejected experiment).

## Worst first
1. **Draws bind, code cap already bust at spawn (estimate).** Fresh Node
   census (tools/perf-census.mjs, buildWorld main+shadow, 41 poses):
   world spawn198 **82 draws / 231,034 tris** (main 64/169,518 +
   shadow 18/61,516). + labelled Drive59 non-world residual
   (54/67,876, still an estimate — booted-bundle renderer.info frame
   remains owed) = **136 / 298,910**: inside Master Plan law
   ≤150/≤350k (headroom 14 draws / 51,090 tris) but **6 draws over**
   the stricter vram.ts code cap 130, only 1,090 tris under 300k.
   Worst-draws pose spawn-h180: world 85/235,275 → est. 139/303,151.
   Worst-tris bridge-e-h270: 81/238,660 → est. 135/306,536.
   Both bust code caps, both inside law. Mean world 68.3/194,982.
   Resident world: 111 meshes / 462,102 tris (culling/compaction
   submits ~half at spawn).
2. **Stale budget record was false-green.** perfCull
   MEASURED_SPAWN_SOUTH 111/259,887 (Drive59 delta estimate) no
   longer describes the frame; tests guarded it. Patch adds
   WORLD_CENSUS_D78L16 + 6 assertions naming the code-cap bust
   (not waived/re-baselined). Old record kept as delivery evidence.
3. **Shadow pass = 27% of spawn tris** (61,516/231,034, 18 draws).
   Top spawn offenders main+shadow: props-core-mid 39,756
   (19,878×2), props-core-s 26,840 (13,420×2), trees-leafCards
   20,024 (10,012×2, castShadow), crops-plants-sarson 12,066 main,
   crops-bunds-furrows-5 11,552, trees-clusters 9,760,
   ground-centre 7,424. Props soups cast whole-chunk shadows.
4. **Bundle bytes: GLBs dominate.** Panel bundle rebuilt locally
   **5,944,404 B** (matches Drive75 panel size exactly; gzip
   3,786,194 B), budget 11 MiB, headroom 5,459 KiB. JS chunk
   1,550,286 B (gzip ~494k), shell 27,276 B. **17 GLBs, raw
   6,669,460 B** (in-bundle compressed+b64 4,262.8 KiB), 273 prims,
   131,826 tris resident across files.
   Worst bytes: hero.glb 1,037,656 B (400,139 B images, 7 prims,
   8,452 tris); NPC family 5 files = 2,124,808 B (32% of GLB raw)
   for ~4.15k tris each — JSON chunks alone 130–179k each
   (postman 459,952 B/49 prims, dadi 452,064/37, woman 450,036/34,
   shopkeeper 417,356/2, farmer 344,756/2; mergeSkinned collapses
   each NPC to ~1 draw at runtime, so prims ≠ draws).
   Worst GLB tris: lorry 20,956/19 prims, bike 18,382/13,
   sedan 14,540/19, pickup 12,924/30, tractor 10,994/12
   (far/detail/whole cull tiers already mitigate parked draws).
   dakghar 427,948 B/4,674 tris, house-a 293,956 B/3,309 tris
   (texture-heavy). GLB re-encode (meshopt/KTX2/JSON strip) is the
   byte lever but NOT safe blind: credits/material-census sha pins
   + visual QA needed — integrator decision, not done here.

## Rejected fix (measured)
Split props-core chunks W/E (exact partition, same tris/material):
spawn 87 draws/229,254 tris — saves 1,780 tris, costs **+5 draws**;
mean 71.4/188,451 vs base 68.3/194,982; worst draws 90 vs 85.
Draws bind → rejected, reverted. Merging ground-outer/dirt-track
chunks trades the same wrong way (fewer draws, +~11k submitted
tris vs 1,090 tri code-cap margin). leafCards castShadow off
(-10,012 shadow tris) would kill canopy shadows — visual change,
not safe unjudged. Frustum-compaction of noCull instanced pools
(crops/leafCards/clusters submit behind-camera instances) is the
real tri lever; pop-in risk needs visual QA — recommend as its
own lane with screenshots, not this audit.

## Tests (targeted, all rc0)
- perfCull.test.ts: **61 PASS / 0 FAIL** (was 55; +6 D78 census)
- vram.test.ts 36 PASS; vram-plan.test.ts 19 PASS
- material-census.mjs: CENSUS OK 51 rows, 17/17 GLBs, zero
  white-risk (WARN dakghar 5.6% pale verts, pre-existing)
- material-census.test.mjs PASS; bundle-defer.test.mjs 45 PASS
- tsc --noEmit rc0; npm run build rc0 (credits+dead-code+tsc+vite);
  bundle.mjs rc0 zero-fetch, 17 GLBs.
Full npm test NOT run (lane scope).

## Patch
PATCH.diff: perfCull.ts + perfCull.test.ts only (census record +
assertions, zero runtime behaviour). Safe to integrate or park;
parking loses only the honest record.
