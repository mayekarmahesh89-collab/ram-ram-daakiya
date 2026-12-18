# Specialist 14/15 — Props & vegetation: Kenney subset cohesive with Yadro anchor
2026-12-14. Source files on disk: `goals/ram-ram-daakiya-feel-pass/files/free-assets/vehicles-world/{nature-kit,city-kit-suburban,car-kit}/` (Kenney CC0, see Credits).

## Verdict first
Kenney nature-kit as-is CLASHES with the Yadro abandoned-shop anchor: flat untextured mint-green leaves (`leafsGreen` ≈ RGB 0.16,0.79,0.67), saturated orange bark, blob canopies vs Yadro's weathered grey-brown PBR. It becomes cohesive ONLY as background/mid-ground filler after the palette remap below + roughness 1.0 + fog + contact shadows. Never hero close-up; chaupal/shop-front hero vegetation should be Yadro palms / Sketchfab picks from the yadro-match hunt. Kenney's value: 26 files, 3,192 tris total, zero textures in nature-kit, shared material names so ONE loader override map recolours everything.

## Palette remap (loader material-name override, applies to all files)
| Kenney material | Stock | Yadro-cohesive replacement |
|---|---|---|
| leafsGreen / leafsDark | mint | dusty neem olive `#5A6B3F`; per-instance variants `#4C5E38`, dry `#6B7A45` |
| grass | bright green | dry verge `#7A7D46`; straw variant `#B49A5A` (hay/fodder) |
| woodBark / wood / woodDark | orange-brown | grey-brown weathered `#6B5138` |
| woodInner | pale cream | `#A98F6E` |
| dirt / dirtDark (rocks, path) | orange | grey-brown `#8A7A66` |
| colorYellow (flower) | saturated yellow | muted mustard `#C9A227` |
| colormap tint (fence/box/plate/planter) | white picket / clean | multiply `#9A8B78`; tin plate rust `#8A5A3C`; tyre flat `#2E2C2A` dusty |
| handpump proxy pipe | — | faded teal-green rust `#4F6B5E` |

## Pick list — 26 files, 362.1 KB raw (370,816 B), 160.6 KB gzip, ≤700 KB ✓
Sizes/tris measured from the GLBs on disk. Scale = to real-world metres (Kenney tree-oak is 1.23 units tall).

### Trees (neem/peepal/mango proxies)
| File | Bytes | Tris | Role / scale |
|---|---:|---:|---|
| nature-kit/tree-oak.glb | 14,644 | 196 | Neem proxy, scale 5–6.5 (6–8 m), XZ ×1.3 wider canopy |
| nature-kit/tree-default.glb | 9,428 | 114 | Tall roadside peepal, scale 4.5–5.5 (7.7–9.4 m), XZ ×1.2 |
| nature-kit/tree-fat.glb | 5,576 | 50 | Courtyard mango/guava, scale 3–4 (3.5–4.6 m) |
| nature-kit/tree-detailed.glb | 31,412 | 402 | Chaupal hero tree ONLY, 1–3 instances, scale ~5. First cut if budget tightens (−31 KB) |

### Vegetation / hay proxies
| File | Bytes | Tris | Role / scale |
|---|---:|---:|---|
| nature-kit/plant-bushlarge.glb | 6,436 | 60 | Thorny hedge/scrub scale 3–4 (0.7–1 m); STRAW recolour + scale (6,4,6) ≈2.2 m wide = hay kuppa, stack 2 offset |
| nature-kit/plant-bush.glb | 4,396 | 32 | House-wall scrub, scale 2.5–3.5 |
| nature-kit/plant-bushsmall.glb | 3,212 | 16 | Wall-base weeds, scale 2–3 |
| nature-kit/grass-leafs.glb | 4,608 | 36 | BULK dry tuft, scale 1.5–2.5, instanced 400–800 |
| nature-kit/grass.glb | 11,496 | 132 | Sparse lush tuft near canal/pump only, ≤100 |
| nature-kit/grass-large.glb | 18,504 | 224 | Straw recolour, squashed Y×0.6 = loose fodder heap by cattle/chaupal |
| nature-kit/flower-yellowa.glb | 7,120 | 76 | Muted mustard accent, field edges only, sparse clusters, scale ~2 |

### Props
| File | Bytes | Tris | Role / scale |
|---|---:|---:|---|
| nature-kit/log-stack.glb | 10,896 | 184 | Firewood pile by house/shop, scale ~2 |
| nature-kit/log.glb | 14,288 | 200 | Fallen trunk / chaupal bench, scale ~3 (2.1 m) |
| nature-kit/stump-old.glb | 9,564 | 120 | Seat/chopping block, scale 1.5 |
| nature-kit/stump-round.glb | 5,644 | 56 | Stool / handpump base, scale 1.2 |
| nature-kit/campfire-logs.glb | 9,284 | 112 | Chulha/chaupal fire ring (no flame mesh), scale 2.5 |
| nature-kit/rock-largea.glb | 7,552 | 80 | Canal/field boulder, grey recolour, scale 1–2 |
| nature-kit/rock-smallflatc.glb | 4,508 | 40 | Stepping slabs / pump apron stones |
| nature-kit/ground-pathrocks.glb | 8,036 | 102 | Dirt path patch / handpump apron, scale ~2.2 |
| city-kit-suburban/fence.glb | 21,476 | 88 | Boundary fence segment 0.48×0.27 → scale ~3 = 1.44 m × 0.81 m, weathered tint |
| city-kit-suburban/fence-low.glb | 30,356 | 180 | Courtyard enclosure corner runs, weathered tint |
| city-kit-suburban/planter.glb | 32,180 | 204 | Cattle trough / fodder manger / pump trough ONLY (tinted), scale ~3 = 1.2 m |
| city-kit-suburban/path-stones-messy.glb | 17,300 | 36 | Courtyard stone path, scale ~3 |
| car-kit/box.glb | 26,512 | 124 | Shop crate, weathered tint, scale 0.8–1, stack 2–3 rotated |
| car-kit/debris-tire.glb | 38,948 | 288 | Old tyre stack by shop/tractor — very Haryana roadside, scale 1.2, stack 2–3 |
| car-kit/debris-plate-a.glb | 17,440 | 40 | Leaning rusty tin sheet (matches Yadro corrugated), scale 1.5, tilt against wall |

### Handpump proxy (TEMPORARY — replace)
Kenney has no pump. Silhouette-only placeholder, never a quest close-up; real asset = Sketchfab Indian handpump 306 tris, 9.5/10 in yadro-match hunt:
ground-pathrocks apron (×2.2) + planter trough front (×2.5) + stump-round base (×1.2) + log rotated vertical, non-uniform scale ≈(0.35, 2.2, 0.35) as pipe in faded teal `#4F6B5E` + second log horizontal at ~0.9 m as spout + thin diagonal log as handle. Verify log axis in Blender before use; if it reads wrong in render, ship apron+trough only and wait for the real pump.

### Rejected (clash / duplicate)
Fall/orange tree variants (not Haryana), tree-oak-dark/fall — verified byte-identical geometry to tree-oak (same binary chunk hash), palette variants are free at runtime, do not ship; mushrooms; purple/red flowers; cliffs/platform-grass; cone (bright traffic orange); suburban buildings/driveways; log-stacklarge (scale log-stack instead); wheel-tractor-back (debris-tire covers it).

## Optimisation (362 KB raw already ≤700 KB; squeeze anyway)
1. Dedupe variants: dark/fall geometry identical to base — ship one geometry, runtime palette variants (done in list above).
2. Strip duplicate embedded colormap PNGs: 7 textured files carry 84,249 B of near-identical atlas. Keep ONE shared atlas (save ~72 KB) or go flat-tint for fence/box/plate/tyre (save ~84 KB; loses per-face colour variation, acceptable weathered). Nature-kit has zero textures — no texture budget.
3. Meshopt/Draco + position quantisation on nature geometry; merge static prop clusters (crate+tyre+plate) into one draw.
4. Measured gzip transfer of the raw list: 160.6 KB. Estimated optimised: ~250–290 KB on disk, ~130–150 KB transfer. Headroom under 700 KB is deliberate — reserve for Yadro/Sketchfab hero props.
5. Instancing: one InstancedMesh per geometry × palette variant; per-instance colour jitter ±8% value, hue shift toward dry yellow on field side.

## Placement rules
- Zones: chaupal (detailed tree + log benches + stump seats + campfire ring), Yadro shop frontage (crates, tyre stack, tin sheet, log-stack — clustered against walls, never blocking door/delivery path), house courtyards (tree-fat, fence-low, planter trough, path-stones), field edges (hay kuppa, fodder heap, mustard accents, bushlarge hedge line), road/canal verge (tree-default/oak avenue spacing 12–18 m, rocks, dry tufts), handpump/well (apron, trough, lush grass ring = water cue).
- Counts per village tile: trees 25–40, bushes 60–120, grass-leafs 400–800 instanced, grass ≤100, fence segments 40–80, prop clusters 15–25. Estimated scene cost ≈45k tris props+vegetation — fine.
- Jitter (seeded): rotation Y full 360° trees/bushes, scale ±15%, tilt ≤2° trees, fence tilt ±2° with ~10% segments missing/broken (abandoned feel), sink all props 2–5 cm into ground, no floating.
- No-go: carriageway, door swings, quest/NPC paths, within 1.5 m of building doors; trees ≥3 m from walls (canopy vs roof), fence lines follow plot edges with gate gaps at paths.
- Collision: capsule on tree trunks, box on fence runs/tyre stack/log bench; grass/bushes/flowers/hay no collision (hay = soft blocker only if gameplay needs).
- Grounding: blob contact shadow under every tree/prop cluster (Yadro PBR + flat Kenney needs this most), AO-darkened material at trunk base via vertex colour if merged.
- Motion: subtle sway shader on grass/bush/canopy only (amplitude ≤2 cm, slower for trees); props static.
- LOD/cull: grass tufts cull >60 m, bushes >120 m, trees/props >250 m or fog limit; detailed tree never LOD-swapped (hero).

## Credits
Kenney (kenney.nl) — Nature Kit, City Kit Suburban, Car Kit — CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/), credit optional: "Kenney, kenney.nl". Files fetched via GitHub mirror Hidencod/tge-assets (official zip bot-blocked) per `vehicles-world/LICENSE-CREDITS.md`. No attribution legally required; include the optional credit line in game credits. Yadro anchor is separate Sketchfab CC-BY (YadroGames) — credit belongs to buildings specialist, not this subset.
