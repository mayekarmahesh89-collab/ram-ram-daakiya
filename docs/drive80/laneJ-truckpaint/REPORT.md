# Lane J — truck paint hand-applied (Drive80, base b37d0df)

Scratch: `git archive` of drive79/integrator HEAD `b37d0df` at lane
start (integrator HEAD moved on during the lane — 78ff1ef/7a6a294/
72bb9f0 — so hand-merge `package.json` chain entry, don't apply it
blind). Work only in this lane dir. No panel/GitHub/label.

## Worst first — what was wrong with Drive79/J as authored
1. **Panels would have floated in air.** Sized off the truck's
   overall shell (x ±1.14, y to 2.30 = cab), but decoded GLB
   vertices show the bed wall is low: top y 1.28→1.42, side
   |x| 1.01→1.05, rear face z 2.576 / y .65–1.42. Drive79 side
   panel (y .78–2.23, x 1.148) = billboard ~0.8 m above the bed.
   Lorry likewise: bed top y ~1.05, |x| .798 (not fallback .85),
   rear lamps x ±.35–.69 would have been covered.
2. **Left side lettering would have read backwards.** The
   `repeat.x=-1` mirror clone is wrong: at −x with rotY(−π/2) the
   plane's +u already runs to the viewer's right. Removed; pinned
   by test + render (both sides read correctly in shots).
3. Art still reads fresh/flat vector enamel against the rusty
   truck (weathering helps, doesn't erase it); peacock/lotus are
   simple. On the cleaner beige lorry it sits better. This is
   interim paint, not hand-painted realism — Ratin's call in Chrome.

## What shipped in PATCH.diff (4 files)
- `rebuild/src/world/truckPaint.ts` — Drive79/J original procedural
  canvas art (zero-fetch, no third-party art; licence note in file),
  with re-measured panels: truck side 2.30×0.74 @x1.060/y.94/z1.30,
  rear 1.85×0.74 @z2.588; lorry side 1.60×0.40 @x.806/y.85/z.95,
  rear 0.66×0.40 @z1.931 (between lamps). Long/low beds ⇒ texture
  V-crop per panel (`cropY`) so lettering isn't stretched.
  PNG textures from Drive79 lane NOT shipped (canvas twin only).
- `rebuild/src/world/assets.ts` — import + `attachTruckPaint(model,
  id)` in `vehicleMesh()` right after `treatVehicle`, before
  `mergeSameMaterial` (`.ts` import extension, house style).
- `rebuild/src/world/drive80TruckPaint.test.ts` — 48 assertions.
- `rebuild/package.json` — test chain entry appended (hand-merge).

## mergeSameMaterial / far proxy — verified, decals survive
`mergeSameMaterial` skips any material with a `map` (assets.ts
~1325), decals are mapped ⇒ never grouped/merged. `buildFarProxy`
groups mapped prims by material uuid ⇒ each decal gets its own
decimated proxy mesh; core hides past detail tier, colour block
survives at range. Both pinned in the test with real
merge/proxy calls (untextured prims still collapse to 1 merged).

## Proof
- `shots/contact-sheet.png` + 6 frames (truck/lorry × right/left/
  rear): real shipped GLBs + `attachTruckPaint`, headless Chromium
  SwiftShader, harness in `render/` (esbuild bundle, not in patch).
  Eyeballed: lettering correct both sides, panels hug bed walls
  under the rails, truck rear HORN OK PLEASE / USE DIPPER AT NIGHT
  clear, lorry rear panel between visible lamps. Lorry side crop
  fixed after first sheet clipped RAM RAM · SARSONPUR.
  SwiftShader = framing/presence only, never feel/FPS. In-game
  chase-distance + z-fight-while-driving still owed by integrator.
- Tests: `drive80TruckPaint` **48 pass / 0 fail**; `tyreWhite`
  104/0 (assets chain); dead-code gate PASS (244 files); scoped
  tsc (truckPaint + test, strict) clean.
- **Pre-existing base breakage, not this lane:** b37d0df
  `src/sim/vehicles.ts:273` missing comma (lorry spec) ⇒ full tsc
  and fleet/laneH/Tacoma tests fail on pristine base too
  (verified byte-identical file; integrator's 78ff1ef claims tsc
  fixes). Full `npm test` therefore not run — integrator runs it
  on the merged tree.
- PATCH.diff `git apply --check` + apply on pristine b37d0df
  archive, tree matches scratch exactly.

## Mint decorated truck — honest judgement: it supersedes (truck)
`drive80/kept-assets/rusty/pakistani-decorated-truck-rusty.glb`
(read-only check): body x ±1.22, y to 3.34, z ±3.67 — a real tall
decorated cargo truck, already rusty-prepped, CC0. If it integrates
(seat/door/wheel/collider/perf are the integrator's gate), it beats
decals on the current low-bed truck outright, and these truck
panels would be **buried inside it** (sideX 1.06 < body 1.22).
Code comment in `truckPaint.ts` says: on Mint swap, delete the
truck entry. Decal route still earns its keep for: (a) the lorry
mini-truck (no Mint equivalent), (b) interim truck paint until/if
Mint lands, (c) fallback if Mint fails integration. Don't ship
both on the truck.

## Integrator checklist
1. Apply patch (hand-merge package.json entry into current chain).
2. Full npm test + tsc + bundle on merged tree (base syntax error
   above must already be fixed there).
3. In-game shots truck+lorry both sides/rear at chase distance;
   check no z-fight shimmer driving, panel bottom vs rear tyre.
4. If Mint truck swaps in: delete `truck` from TRUCK_PAINT_PANELS
   (keep lorry), update test counts.
