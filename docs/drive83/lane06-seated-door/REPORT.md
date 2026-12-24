# Drive83 lane06 — seated/door (cab-glass verify + bus door panel)

Base frozen `aecf6a88e10d397af61ec5a59dfda3580d972453`, scratch
clone --shared in this dir, commit `ae7a53c`; integrator tree
untouched. `PATCH.diff` 71,518 B vs aecf6a8 = drive82 lane06
cab-glass re-apply (67,084 B, 7 files) + new bus door panel
(seated.ts + test asserts). Apply-checked OK on pristine
`git archive aecf6a8`. Gate0 UNPASSED; analytic/headless != feel.
No panel/GitHub/label/downloads. No flag fired.

## Worst first

1. **No seated screenshots — load gate closed, staging gap.**
   Load1 0.31–0.67 at 23:28–23:29 GMT, then 12.45–13.89 from
   23:31 (parallel lanes): capture gate load1<2 closed, no frame
   claimed. Also no honest staging route at aecf6a8: drive81
   lane02 followCam/heroProof NOT in tree (no heroProof in src/),
   `__stage` has teleport/velocity/camAt only, no seat(id) hook.
   `CAPTURE-SPEC.md` prepared: 9 shots worst-first per cab
   (bus/ptruck/rpickup/thar side/front, rear labelled hidden
   bus/ptruck, entry mid-climb, passenger boarding), asserts +
   cam coords + real-entry staging fallback. Integrator/tester
   runs it at freeze, low load, headless labelled.
2. **bus/ptruck rear-chase hero still hidden by geometry**
   (unchanged, by design): seat backs/rear panel (bus), cargo +
   cab rear panel, no rear window (ptruck). Judge side/front/
   driver only; never claim rear-chase visibility. rpickup rear
   torso through rear window, head grazes roof edge; thar open
   tub head clear, torso occluded hood/spare front/rear.
3. **Door swing gaps (named, not faked).** GLB `door_hinge`
   exists only: pickup, truck, sedan, lorry (ENTRY door{} +
   maxAngle ~1.01–1.08, setDoorAngle swings). NO hinge/swing:
   bus + ptruck (kind 'step', climb at outlined/step sector),
   thar + rpickup (kind 'door' but no door{} — doorAngle always
   0, entry crosses at doorZ through closed side), auto (open),
   cycle/scooter/bike/tractor (straddle/step, n/a). Passenger
   side never swings anywhere (slide-across, Drive59).
   Fix route if wanted: Blender split door leaf + hinge node
   per cab (pickup pattern) — asset surgery lane, not code.
4. **Bus door panel is code seam, not painted/swinging door.**
   Implemented (below) but visually UNVERIFIED (worst #1): seam
   proud 15mm of side plane may read as trim strip, frame over
   glass pane upper half, rear stile z3.10 near front wheel
   arch (axle z2.89). Screenshot at freeze decides; constants
   in exported `BUS_DOOR` for one-line retune.
5. **Bus head/pagdi graze + dirt islands, rpickup glass
   pillars** — unchanged from drive82 lane06 worst #3/#4;
   torso-through-pane is the honest claim. +1 draw x3 glass,
   +1 draw bus door panel (perf lane budget).

## Done

- Drive82 cab-glass PATCH applied in scratch on aecf6a8:
  `git apply --check` clean all 7 files incl. package.json
  (chain append landed at end, no hand-merge needed this base;
  integrator still hand-merges chain once per SUCCESSOR §5.2).
- Targeted tests (scratch, node --experimental-strip-types):
  drive82CabGlass **46/46 ALL PASS** (41 drive82 + 5 new bus
  door), entryPath ALL PASS, seatingDrive68 75/0,
  seatingDrive69 141/0, drive78CarrySeated ALL PASS.
  Full npm test NOT run (integrator chain). tsc not run
  (load; integrator chain owns it).
- Seated proof analytic re-verified on aecf6a8 via test: glass
  prims bus 1,875 / ptruck 191 / rpickup 968 tris, thar open,
  triangle conservation, RHD seat/grip/wheel/entry x<0 all
  four, passenger +X gated, cabGlassState pane/open,
  dressVehicle clears pane opacity .20.
- **Bus no-painted-door: implemented in scratch.**
  Atlas repaint rejected with evidence: bus atlas 1024² JPEG,
  fragmented islands, entry-sector side tris (296 driver /
  301 passenger) UV u/v vs z/y correlation ~0.1–0.2 — a repaint
  rect cannot land on the door; per-texel paint bleeds onto
  shared islands (`probe-door.py`, `bus-atlas.png` in lane dir).
  Code panel instead (`ensureBusDoorPanel` in seated.ts,
  called from dressVehicle, idempotent): one merged mesh
  `bus_door_panel`, 1 draw, no shadow, seam frame + sill rail
  (y1.30) + handle both sides, z 3.10–3.95 (doorZ 3.45 inside),
  y .42–2.18, x ±1.258 (body |x|max 1.253, sector plane 1.247,
  bbox ±1.290 with handle). Test asserts once-only, both sides
  proud, sector span, no shadow, ptruck unaffected.

## Integrator steps
1. Apply PATCH.diff vs aecf6a8 (binary GLBs included) or
   drive82 patch + seated.ts/test hunks; hand-merge chain once.
2. Perf census: +1 draw x3 glass +1 bus panel named.
3. Run CAPTURE-SPEC.md at freeze load1<2, worst-first eyeball;
   retune BUS_DOOR if seam reads wrong; label rear bus/ptruck
   hero-hidden-by-geometry in report to Ratin.
4. Door swing for thar/rpickup/bus/ptruck = future asset-split
   lane if Ratin wants it; do not caption entry as door opening.
