# Drive70 lane12-crops-theme — scrub tufts sway/part + rusty grade

Scratch only: `hidden_files/drive70/lane12-crops-theme/` (own git,
baseline = HEAD `efeb533`). Shared repo/panel never edited.
Gate0 UNPASSED; headless ≠ feel. Opus 5.5 NOT run. No downloads.

Drive68 lane09 (capsule actor, crop dust, crop palette) is already
integrated at this HEAD (3a450fc), so this lane took the next worst
vegetation defect, which is both halves of the brief at once.

## Defect (measured in code at efeb533)

Scrub grass tufts (`testLoop.ts`, cap 1,400 instances, 5 blades
each, on road shoulders / field bunds / open grass — exactly where
tyres, hooves and feet pass; crop interiors excluded by `tryTuft`):

1. **Statue-still, unparted.** Tuft material had no `onBeforeCompile`
   at all — no wind sway, no player-capsule parting/shake, no wake —
   beside sarson/wheat that do all three. Geometry had no `uv`
   attribute, so it could not even join `cropSwayGlsl` (uv.y
   root→tip). Wake stamps in main were also crop-gated, so even a
   shared shader would have snapped upright behind the actor.
2. **Outside the rusty theme (bright lime).** Instance tones to
   `[1.05,.92,.58]` (spread .47) × k ≤ 1.18 × blade tip
   `[.78,.82,.48]` = worst tip albedo **.97/.89/.33** (near-white
   lime in sun), envMapIntensity default 1.0 → main's generic .55
   cap = **6.9×** the fodder recipe (.08) the crops got in Drive68.

## Changes (4 files, +129/−19)

- `src/world/cropSway.ts` — `CROP_AMP_TUFT = .045` (blades .5–.64 m,
  stiffer than stubble .11/sarson .14); `TUFT_TONES` dusty
  olive/straw (every channel ≤ .78, spread ≤ .34), `TUFT_ROOT`
  `[.26,.30,.18]`, `TUFT_TIP` `[.62,.64,.40]`; `grassTuftTint(idx,k)`
  factor .84–1.02 (was .82–1.18), index wraps, k clamps. Worst
  effective tip albedo now **.51** (test-pinned ≤ .52, was .97).
- `src/world/testLoop.ts` — sway clock hoisted to exported
  `cropTimeU` (was local to crop block); tuft geometry gains
  `uv` (root 0, tip 1); tones/root/tip from cropSway palette;
  tuft material takes `THEME_RECIPE.fodder` roughness/env and the
  full shared shader (wind gust + player capsule + ambient actor2
  + wake ring, same uniforms, own program cache key
  `grass-tuft-crop-sway`); `onBeforeRender` ticks the shared clock.
- `src/main.ts` — wake stamps (and horse touchdown burst) now also
  fire on `surfKind === 'grass'`, so a vehicle/horse/foot trail
  through tufts parts and spring-recovers instead of snapping.
  Player lane only; ambient lane/gating unchanged.
- `src/world/cropSway.test.ts` — +6 checks (amp band, palette
  bounds, worst tip albedo, tint wrap/clamp, wiring strings,
  grass-stamp gate); 1 existing check updated for the clock rename
  (`uCropT` → `cropTimeU`).

No new draws/tris/textures (same 1 instanced tuft mesh; +uv
attribute 15 verts/clump shared geometry), no per-frame allocation,
wake ring/spacing unchanged.

## Verification

- `cropSway.test.ts`: **104 pass, 0 fail** (98 at baseline).
- `main-glue.test.ts`: 122 checks ok. `dead-code-gate`: PASS
  (195 files). `densityWiring`: ALL PASS (51). `theme.test.ts`:
  THEME OK (with node_modules linked from lane09 scratch).
- `tsc --noEmit`: no errors printed (node_modules symlinked from
  lane09 scratch for the run, removed after).
- **PATCH.diff apply-verified**: fresh `git archive efeb533`
  extract → `git apply --check` + apply OK → cropSway 104 pass in
  the patched extract.
- Not verified: in-browser look/feel (tuft bend .045, parting
  depth, dusty grade vs ground texture at env .08) — needs
  integrator/Ratin screenshot pass in real Chrome. If tufts read
  too dark/stiff, raise `TUFT_TIP` or `CROP_AMP_TUFT` before
  touching env.

## Residuals / integrator notes

- Ambient actor2 is still a centre circle and ambient bodies only
  part vegetation when in/near crop (Drive68 note stands); ambient
  horse on grass parts tufts only via the player/wake, not its own
  body. Extending needs heading plumbed through
  `animals.cropActors` + grass gating with dust-kind care.
- Grass wake stamps share the 24-stamp player lane: long off-road
  grass driving recycles stamps at the same ~4.8 s span law as
  crop (spacing-capped), no new budget.
- `package.json` already lists `cropSway.test.ts` — no wiring change.
