# Drive81 lane11 — truck paint / Mint / bus licence

Gate0 UNPASSED. Headless/page evidence != feel/FPS/sound; Ratin drives in
real Chrome. No downloads, purchases, auth, panel, or GitHub in this lane.
Read: drive81/STATE.md, drive80/laneJ-truckpaint/REPORT.md,
drive80/kept-assets/{REPORT,CREDITS}.md + evidence/inspect.txt + renders,
integrator tree (read-only) vehicles.ts / CREDITS.md / entry-seated-assets
grep. Public Mint pages fetched 2026-12-23 22:41–22:42 UTC.

## Worst first

1. **Licence blocker is now CLEARED for bus + pickup — but the shipped
   CREDITS.md still lies by vagueness.** Integrator `rebuild/CREDITS.md`
   lines 81–84, 93–95 credit "Mint bus repaint" / "Mint pickup repaint"
   with bare `https://mint.gg` and assert CC0 without a slug. That was
   exactly the unverified claim drive80 flagged. Exact slugs are now
   confirmed (below); integrator must paste the corrected lines before
   any bundle/panel/GitHub ship. Until that edit lands, do not ship —
   not because the licence is unknown, but because the credit record
   does not yet show it.
2. **Don't ship both truck paints.** LaneJ verdict stands and is
   reinforced: Mint decorated truck (`ptruck`, already integrated
   locally) supersedes the procedural decals on the old low-bed
   `truck`; decal side panel x1.06 sits *inside* ptruck body x±1.22
   (buried). On ptruck integration being kept, delete `truck` from
   `TRUCK_PAINT_PANELS`, keep `lorry` decals (no Mint equivalent),
   update laneJ test counts. Shipping both = invisible decals + wasted
   texture/draws + a second "truck" identity confusing Ratin's verdict.
3. **Seat/door side is unproven and India is right-hand drive.**
   Bus seat [-.65,1.35,3.45], ptruck [-.55,1.45,2.40], rpickup
   [-.45,.95,.30] are all labelled "Drive79 proposed" (hollow shell,
   no cab interior mesh). Nobody has screenshot-proven the hero sits
   on the *driver's* (right) side as seen from chase cam, hands on a
   wheel that exists, or that bus entry trigger matches the actual
   door side (Indian bus entry is left/front). Seated-hero-invisible
   is already a tester worst flaw — these three must be in that shot
   set, worst first, before claiming entry works.
4. **Bus grip .76g is too high for its own CG.** Rollover threshold
   track/(2·cgH) = 2.06/2.50 = .82g; a laden Haryana Roadways bus on
   .76g lateral grip will corner like a big sedan and nearly lift
   wheels before sliding. Real working lat-g ~.35–.50. See physics
   plan: gripG .76 -> .62, keep radiusFull 40 so village curves are
   taken by braking, not grip.
5. **Capsule colliders overhang length, cut corners.** main.ts
   bus {half 3.6, r 1.25} = 9.70 m capsule vs 9.11 m body (+.30 m
   each end, invisible nose/tail walls — Ratin's exact complaint
   class); ptruck {2.7, 1.22} = 7.84 vs 7.32 m. Widths are exact
   (2.50/2.44). Corner scrape under-collides (capsule round ends).
   Test: porch step-up, bridge width, gali U-turn, house corner kiss
   at crawl — screenshot each, worst first.

## Licence confirmation — exact Mint slugs (fingerprint match)

Method: no re-download (task forbids). Identity proven by exact
byte-size + triangle count + delivered bbox + 1 material/3 textures
matching Mint's published "measured from the published GLB" facts,
plus visual/description match to the local renders. Byte-exact size
on both is effectively a fingerprint; residual risk is negligible.
(If a later lane is allowed a download, hash-compare vs
`originals/bus-source.glb` bbc9a83e… / `pickup-source.glb` 3ec7f7cd…
to close the last inch — not required to ship.)

| Local source | Mint model (slug) | Licence | Fingerprint: local = Mint page |
|---|---|---|---|
| `originals/bus-source.glb` 2,603,896 B, 19,140 tris, bbox 1.01×1.33×1.88, 1 mat/3 tex | **Indian State Transport Bus** — https://mint.gg/free-3d-models/indian-state-transport-bus | **CC0 1.0 Universal**, no account/attribution, commercial OK, grant covers textures | 2,603,896 B ✓, 19,140 ✓, 1.01×1.33×1.88 ✓; page description "red with yellow band… white roof rack carrying stacked bundles of luggage" = local render's roof-rack luggage, repainted blue/white Haryana Roadways |
| `originals/pickup-source.glb` 1,948,544 B, 19,028 tris, bbox 0.83×0.80×1.91, 1 mat/3 tex | **Rusty Old Pickup Truck** — https://mint.gg/free-3d-models/rusty-old-pickup-truck | **CC0 1.0 Universal**, same terms | 1,948,544 B ✓, 19,028 ✓, 0.833×0.797×1.91 ✓; page alt "weathered vintage pickup, rounded fenders, vertical-bar chrome grille" = local render exactly |
| `originals/pakistani-decorated-truck-mint-cc0.glb` 3,880,316 B, 19,152 tris (already verified drive80) | **Pakistani Decorated Truck** — https://mint.gg/free-3d-models/pakistani-decorated-truck | CC0 1.0 (drive80 fresh re-download, hash matched) | unchanged |

Picture evidence (Mint's own renders of the downloadable GLBs):
- Bus: https://mint.gg/free-3d-models/indian-state-transport-bus.webp
  (+ `-front.webp`, `sheets/indian-state-transport-bus-reference-sheet.jpg`)
- Pickup: https://mint.gg/free-3d-models/rusty-old-pickup-truck.webp
  (+ `-front.webp`, `sheets/rusty-old-pickup-truck-reference-sheet.jpg`)
- Collection pages also list both under CC0:
  https://mint.gg/free-3d-bus-models (Indian State Transport Bus
  19,140 tris · 2.6 MB), https://mint.gg/free-3d-truck-models
  (Rusty Old Pickup Truck 19,028 · 1.9 MB).

Caveat that CC0 does **not** cover: "Haryana Roadways" name/livery and
plate "HB 38" painted on by our lane are state-transport branding —
nominative use in a village game, low risk, but it is our addition,
not Mint's grant. Keep it as livery homage; don't use it as a logo.

### Paste-ready CREDITS.md corrections (integrator)
Replace the bus + rpickup entries in `rebuild/CREDITS.md`:
```
- Bus (`bus.glb`): "Indian State Transport Bus" by Mint
  (https://mint.gg/free-3d-models/indian-state-transport-bus), CC0 1.0
  (https://creativecommons.org/publicdomain/zero/1.0/). Modified:
  Haryana Roadways repaint/weathering, wheels split/repivoted,
  rescaled to 2.5x3.1x9.11m. Source GLB 2,603,896 B / 19,140 tris
  fingerprint-matched to Mint page 2026-12-23 (drive81 lane11).
- Rusty pickup (`rpickup.glb`): "Rusty Old Pickup Truck" by Mint
  (https://mint.gg/free-3d-models/rusty-old-pickup-truck), CC0 1.0
  (https://creativecommons.org/publicdomain/zero/1.0/). Modified:
  rusty repaint, wheels split/repivoted, rescaled, lifted +0.35m.
  Source GLB 1,948,544 B / 19,028 tris fingerprint-matched 2026-12-23.
```
Also fix the stale comment in vehicles.ts:51 "(Mint CC0)" — now true
for all four, but name the slugs there or point at CREDITS.md.

## Truck paint decision — Mint vs decal vs Indian alternative

- **Keep ptruck (Pakistani Decorated Truck, in hand, rusty-prepped,
  integrated):** 2.44×3.34×7.32 m, 19,143 tris, tall decorated cargo
  bed, cab-roof ornament, bells — reads as traditional desi truck art
  at chase distance, which procedural canvas decals on a low bed
  never will (laneJ: "fresh/flat vector enamel"). Ratin asked
  fetch/render traditional Indian truck paint realistically; this is
  the closest ready asset. Its non-uniform stretch (source
  0.75×1.38×1.90) elongated the roof ornament — check in shots.
- **Indian Decorated Truck exists on Mint, CC0, NOT downloaded:**
  https://mint.gg/free-3d-models/indian-decorated-truck — 19,076
  tris, 2,734,176 B, bbox 1.15×1.66×1.91, "hand-painted, red/blue
  cab, carved ornament, tall orange plank bed, weathered".
  Picture: https://mint.gg/free-3d-models/indian-decorated-truck.webp
  Warning: proportions are squat (W/L .60 vs ptruck source .39);
  scaled to 7.3 m long it would be ~4.4 m wide / 6.4 m tall —
  needs heavy non-uniform squash, likely worse than ptruck.
  Recommendation: show Ratin both pictures side by side (his
  picture-first rule) only if he rejects ptruck's look; do not
  download/prep speculatively. No download done in this lane.
- **Decals:** keep lorry only (see worst #2). Old `truck` either
  retires when ptruck is judged, or stays as the un-decorated
  village truck *without* decals — integrator/Ratin call, but not
  both paints on one vehicle.

## Integration checklist — Mint truck (ptruck) + bus + rpickup

Geometry already verified against GLB bboxes (inspect.txt):
- [x] Wheel centres/track: bus ±1.03 (spec track 2.06), ptruck ±.86
  (1.72), rpickup ±.775 (1.55) — all match wheel bbox centres.
- [x] Axle magnitudes: bus 2.89/2.49, ptruck 2.09/1.92, rpickup
  1.49/1.25 — match GLB wheel centres; spec sign is +front vs GLB
  nose −Z, so model must be rotated 180° in assets — **verify nose,
  headlights (main.ts frontZ +3.66 ptruck) and seat z+ all agree in
  one screenshot per vehicle; a sign slip = driving backwards.**
- [x] Ground: bus/ptruck Y=0; rpickup lifted +.35 (wheels were
  Y=−.35) — verify tyre contact patch, no hover/sink, all four.
- [ ] Seat/door (worst #3): driver side = right (India RHD), hero
  visible seated, hands to wheel rim, feet to pedals/footwell;
  bus entry at real door, step height ~.8 m foot pan; ptruck cab
  step-up entryDur 1.30; exit lands clear of wheels/body, both sides.
- [ ] Wheels: FL/FR steer with Ackermann (visual), all spin at
  v/r (r .50/.495/.36), no white-tyre regression (treatVehicle),
  rear duals on bus/ptruck are single cut wheels — check arch fill
  from rear 3/4, mudflap gap.
- [ ] Collider (worst #5): shrink capsule half to body: bus half
  3.6→3.31 (9.11/2−1.25), ptruck 2.7→2.44; then corner-kiss test.
  Height: bus 3.10 (roof luggage) / ptruck 3.34 ornament vs haveli
  darwaza, tree canopy, bridge parapet — 2D capsule ignores height,
  name it.
- [ ] Perf: ~19k tris + 1 mat/3 tex each; rusty GLBs bus 1.22 MB +
  ptruck 1.10 MB + rpickup 0.66 MB = 2.98 MB raw (~+3.97 MB if
  base64-inlined in zero-fetch bundle — lane12 owns bundle audit).
  5 nodes each = ~5 draw calls + shadow pass; mapped material won't
  mergeSameMaterial (fine, already 1 mat); far proxy per vehicle.
  Texture dimensions not measured here — integrator confirm ≤1024
  or downscale, VRAM note in bundle report.
- [ ] Paint/theme: bus blue band + ptruck patina vs rusty fleet in
  one lineup shot (Ratin theme rule); ptruck ornament stretch,
  bus roof-luggage blue paint blob (render shows stray blue patch
  on luggage) — repaint or accept, screenshot worst first.
- [ ] Sound identity exists in tables (exhaust/audio/tyreScratch
  ptruck/bus entries) — unverified by ear; Ratin Chrome only.

## Bus heavy-physics numbers plan (audit of integrated spec)

Current (vehicles.ts bus): kerb 9,500 kg (collision laden 11,000),
wb 5.38, track 2.06, wheelR .50, maxKmh 88, brake 3.2, gripG .76,
steerDeg 32, ramp/return .34/.34, yawTau .22, gears tops
[18,32,48,68,95] accel [1.55,1.25,1.0,.78,.55], shiftS .45,
suspHz 1.1 travel .18 wheelHz 9, yawCap 24, radiusFull 40,
driftGain .15, cgH 1.25, wf .42, brakeBias .55, hb 1.8,
offroad drag 1.05/mu .92, clearance .30, brakeMaxFade .20.

Sanity: kinematic R = 5.38/tan32° = 8.61 m (turning circle ~20–21 m
with overhangs — right for a 9.1 m bus); crude 0–60 ≈ 15.1 s +
3 shifts/pedal/drag ≈ **17–18 s** (empty-ish ordinary bus, plausible;
laden would be 22 s+); brake 3.2 m/s² ⇒ 60–0 = 43.4 m ideal, ~46 m
with ramp — too weak for air brakes, reads as "won't stop".

Proposed changes (integrator applies + trace-gates; one variable
family at a time, Ratin feel verdict in Chrome):
1. `gripG .76 -> .62` (worst #4; rollover .82g, slide before lift).
   Watch HOLD-W/curve gates: bus must brake for R44.5 m curves
   above ~55 km/h — that *is* the heavy feel.
2. `brake 3.2 -> 3.7` (60–0 ≈ 37.5 m ideal) with existing air-lag
   ramp + fade .20 kept; hb 1.8 keep (handbrake ≠ drift tool).
3. `maxKmh 88 -> 84`, gearTops last 95 keep (governor feel in 5th,
   cruise 60 in 4th/5th without screaming: redline 2600 keep).
4. Keep: accel table (torque shove 1st 1.55 with launchBite .10),
   steerRamp .34, yawTau .22, shiftS .45, susp 1.1 Hz/.18 m leaf,
   offroad bog (drag 1.05 — bus must *not* farm-cross; canal
   clearance .30/intake .85, suckK 2.4: honestly stuck, torque
   escape only shallow — test, don't tune away).
5. Mass naming: kerb 9,500 vs collision 11,000 — label laden in
   collision.ts comment (done) and keep parcel load negligible
   (45 kg / 9,500 = .5% — correct, bus ignores parcels).
6. Acceptance traces to add/run: 0–40/0–60, 60–0 S + Shift,
   full-lock circle diameter, R44.5 curve max no-brake speed,
   U-turn in gali width, offroad 0–30 + bog, canal shallow escape
   vs deep stuck, repeated-stop fade distance growth ≤20%.

ptruck spot-check (same method): Rkin 5.95 m, rollover .75g vs
grip .78 — same flaw, smaller: propose gripG .78 -> .66. 0–60
crude 12.5 s ≈ 14 s real — brisk empty decorated truck, acceptable
thrill vs bus; brake 3.4 -> 3.8 likewise.

## Blockers / next
1. Integrator: CREDITS.md slug paste (above) before any ship.
2. Integrator: delete truck decals if ptruck kept; lorry decals stay.
3. Screenshots owed (worst first): seated hero bus/ptruck/rpickup,
   door/entry side, nose/headlight/seat sign agreement, capsule
   corner-kiss, fleet theme lineup. Headless = framing only.
4. Physics deltas above are a plan, not applied (lane scope);
   trace-gate then Ratin Chrome verdict. Gate0 remains UNPASSED.
