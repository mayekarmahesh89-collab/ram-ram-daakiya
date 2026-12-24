# Drive80 kept-assets prep — REPORT (2026-12-23 22:07 GMT lane)

Scope honoured: worked ONLY in `hidden_files/drive80/kept-assets/`. Integrator
repo untouched, nothing bundled/panel-installed. Blender is absent on this VM
(AGENTS.md warned apt install may not survive), so no new Blender renders:
ready tiles are the prior lanes' Blender renders of the exact GLBs copied here;
blocked tiles are Sketchfab preview thumbnails, NOT renders of downloaded files.
Node trees/tris/bboxes below were re-measured here by parsing the GLBs
(`glb_inspect.py`, output `evidence/inspect.txt`).

![contact sheet](contact-sheet.jpg)

## Result: 4 ready, 7 auth-blocked (of 11)

### Ready — rusty GLBs in `rusty/` (body + wheel_FL/FR/RL/RR, no skin/anim, 1 mat, 3 tex each)

| Asset | File | Tris (body+wheels) | Dims W×H×L m | Ground | Licence / credit |
|---|---|---|---|---|---|
| Thar-style 4x4 | `rusty/thar-style-4x4-rusty.glb` 966,076 B sha `6886978d…` | 19,482 (13,628 + ~1,460×4) | 1.91×2.01×3.87, wheel Ø0.88 | Y=0 ✓ | **CC0 1.0** Mint "Off-Road 4x4 Vehicle", mint.gg/free-3d-models/off-road-4x4-vehicle; credit embedded in node extras |
| Pakistani decorated truck | `rusty/pakistani-decorated-truck-rusty.glb` 1,099,120 B sha `8ead6e60…` | 19,143 (17,528 + ~405×4) | 2.44×3.34×7.32, wheel Ø0.99 | Y=0 ✓ body bottom 0.34 | **CC0 1.0** Mint, mint.gg/free-3d-models/pakistani-decorated-truck; credit embedded |
| Rusty pickup* | `rusty/rusty-pickup-rusty.glb` 662,776 B sha `61d7d687…` | 19,022 (15,754 + ~820×4) | 2.04×1.64×4.68, wheel Ø~0.72 | ⚠ origin at axle height, wheels to **Y=-0.35** — integrator lift +0.35 | *Provenance UNVERIFIED in-file (see below) |
| Haryana Roadways bus* | `rusty/haryana-roadways-bus-rusty.glb` 1,221,656 B sha `474e8054…` | 19,140 (16,824 + ~580×4) | 2.50×3.10×9.11, wheel Ø~1.0 | Y=0 ✓ | *Provenance UNVERIFIED in-file (see below) |

- Mint CC0 re-downloaded fresh in this lane, no auth: HTTP 200, hashes match
  prior lane exactly (`originals/*-mint-cc0.glb`: truck `1b72ade1…` 3,880,316 B,
  4x4 `f10c5758…` 2,132,212 B). Mint page states CC0, no sign-up
  (`evidence/mint-truck-page.html`). Weathering/wheel-cut/scale were done by the
  prior kept-assets lane (`hidden_files/kept-assets/process_kept.py`): desaturate
  + fractal rust/dust, roughness 0.93, front -Z, axle-centre wheel pivots.
  No decimation needed (~19k tris is game budget).
- *Pickup + bus: rusty GLBs + sources copied from prior lanes
  (`hidden_files/mint-truck-rusty/pickup-rusty.glb`,
  `hidden_files/haryana-bus/haryana-roadways-bus-rusty.glb`; sources in
  `originals/pickup-source.glb` `3ec7f7cd…`, `originals/bus-source.glb`
  `bbc9a83e…`). Both sources are single-mesh, ~19k tris, 3 textures,
  pygltflib-repacked — consistent with Mint CC0 downloads (Mint pickup/bus
  libraries are CC0), and lane naming says Mint, BUT no slug/credit is recorded
  in the files or lane scripts. **Integrator/parent must confirm the exact Mint
  slug (or other source) before shipping these two**; do not claim CC0 for them
  until then. Weathering + wheel cut already applied (same contract as above).
- Thar note: open-top olive Wrangler-like jeep, not a literal Mahindra Thar;
  patina is light faded-olive. Truck note: cab-roof ornament elongated by
  length stretch; open/hollow cargo bed.

### Blocked — Sketchfab CC BY 4.0, download requires login (7)

Re-tested in this lane: unauthenticated
`GET https://api.sketchfab.com/v3/models/<uid>/download` → **HTTP 401
`{"detail":"Authentication credentials were not provided."}`** for all 7
(evidence `evidence/sketchfab-download-<uid>.json`; public metadata
`evidence/sketchfab-meta-<uid>.json`, all `isDownloadable:true`, CC Attribution).
No account created, no token, no purchase, no bypass. **Do not ship until the
actual files are downloaded under a Sketchfab login** (parent: logged-in Chrome,
same route as earlier browser downloads). Credits ready in `CREDITS.md`.

| Asset | Model / author | UID | Tris | Anim | Prep needed once downloaded |
|---|---|---|---|---|---|
| Tuk-tuk | "Autorikshaw - Indian Tuk Tuk" / bhagathartworks | `5775d012693741008acff9dad410e92d` | 8,128 | 0 | cut 3 wheels (front single), rusty mute green/yellow |
| Horse | "Animated Rigged Horse With Saddle" / Ayan | `b08743c2c4734fb98a4e0a2f5767c318` | 32,124 | 1 | rig check: verify walk/run in the 1 clip; dust pass |
| Cow (replace old cow) | "Cow" / kenchoo (orig. Zainnaufal) | `4fe2c9d43532498081a30f1794758954` | 29,345 | 1 (idle) | no walk clip — ambient vs procedural legs decision; desi recolour from Holstein |
| Street dog (conversion) | "Gray Wolf (Northwestern Wolf) Rigged, Animated" / Animal Animator | `747ff8f2e4ca4a4c8df2ae315db97c7b` | 271,240 ⚠⚠ | 10 | heavy decimate + fur cards, sandy/cream coat, scale down, drop howl/snarl/bite |
| Camel | "Camel (Download the original glb)" / kenchoo (after yankobe) | `05a0854fb54d4e34a100016545cc69e5` | 79,165 ⚠ | 1 | download ORIGINAL file per author; decimate; check clip is walk |
| Willys jeep | "Willys jeep RIGGED" / flossycat | `8630ce940c884057a82c9cd39998fd53` | 67,620 ⚠ | 0 (rigged) | decimate; check wheel/steering bones before manual wheel cut |
| Tata 2515 (use+integrate too) | "TATA 2515" / danieljorge435 | `be4e08a68a0441f8a41619c3abd73a3a` | 29,518 | 0 | prior lane left ready pipeline `hidden_files/tata2515/process.py` (dry-run validated on Mint truck, NOT the Tata): save download as `tata2515-source.glb`, run it, eyeball front direction (`FRONT_FLIP=1` if cab at rear), integrate as ADDITIONAL vehicle, don't overwrite decorated truck |

## Files
- `contact-sheet.jpg` — 11 tiles, READY vs BLOCKED labelled (eyeballed).
- `rusty/` — 4 prepared GLBs. `originals/` — 2 fresh Mint CC0 + pickup/bus sources.
- `renders/` — ready front-3/4 renders + 7 Sketchfab thumbnails.
- `evidence/` — Sketchfab meta + 401s, Mint page, `inspect.txt`.
- `glb_inspect.py` — GLB node/tris/bbox inspector. `CREDITS.md` — paste-ready credits.

## Blockers / next actions for parent
1. Sketchfab login download of the 7 CC BY models (browser), then rusty/decimate/rig prep per table.
2. Confirm pickup + bus source slug/licence before shipping either.
3. Pickup +0.35 m ground lift at integration; verify front direction in scene for all 4.
