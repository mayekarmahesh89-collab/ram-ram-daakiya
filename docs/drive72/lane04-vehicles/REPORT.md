# Lane04 VEHICLES Drive72 — audit + patch report
Base: drive35/integrator/repo/rebuild HEAD 4c17247. Scratch only; PATCH.diff applies clean
(git apply --check). No downloads, no panel/GitHub/integrator edits.

## Why the Tacoma was "gone"
- Tacoma = internal id `pickup` (pickup.glb, LagzDesign Toyota Tacoma TRD). GLB present and
  preloaded; no spawn-table/GLB/label deletion. But: opening staging removes the player
  pickup mesh and switches hero to cycle; the seeded parked Tacoma stood at (30,18) —
  58.6 m from hero spawn (-16.2,54), 38 m off any route, in a sarson field. Traffic
  initial roster has no pickup (rotation reaches it 5th). Every prompt/HUD line said
  only "pickup", never "Tacoma". Effectively invisible + unnameable.
- Worse: sedan seed (34,52) and bike seed (-20,50) are INSIDE building OBBs
  (spawnGroundBlock='building'), lorry (-52,18) in mud. Boot findClearPose silently
  relocated all three (seed loop ignored relocated/dist; null = silent skip).
- Fix: seeds moved to ground-clear-as-authored spots (Tacoma (-3,54) 13 m from spawn on
  Dakghar track, sedan (7,57), bike (-28,41), lorry (-36,34)); VEHICLE_LABEL
  ("Tacoma pickup", "sedan taxi", "mini lorry") in prompts/refusals/key say-lines;
  seed failure now console.warn + HUD notice instead of silent vanish.

## Why sedan entry failed / looked shit, bike looked bad
- Entry picker/gate/occupant logic is sound (fleet.test 670/670; sedan/bike both-side
  parked+hijack proven in lane04 test). Two real blockers: (1) seed inside building OBB
  (above); (2) main buildEnterCandidates ran LOS hero->vehicle CENTRE, crossing the
  vehicle's own footprint — any prop collider r>.3 / building box touching the far half
  refused entry from the clear door side. Fix: losToVehicle() hero->footprint edge.
  Also opening enterBlocked message named only the cycle at any gaadi.
- Look (UV-sampled palette texels x baseColorFactor x COLOR_0, Blender renders in shots/):
  sedan shell 84% (176,174,166) pale greige, ochre only stripe/sign = grey slab;
  bike body_paint texel (29,24,19) near-black = tank/seat/frame/tyres one black blob;
  Digiboy lamp materials grey-cream (.702,.684,.63), hue only in COLOR_0 which the
  lamp-merge bake drops = grey lenses glowing grey.
- Fix in treatVehicle via exported paintFix()/lampColour(): sedan body+door prims
  multiplied by linear ochre/greige ratio (1.20,.64,.135) -> uniform taxi ochre, stripe
  deepens; bike paint prims drop palette map, set rusty-maroon 0x8a3b2a (variants still
  multiply); lamp colour/emissive by name (rear red, turn amber, reverse/head pale).
  Lorry texels already match — untouched. After-renders: shots/*-after-threeq.png
  (Blender approximation of the same colour ops; in-game keeps texture/vertex shading).

## Turning radius (measured full-lock steady R, speed held)
Before: sedan R13.1/20.6/26.0 m @30/40/50 (radiusFull 30 = Tacoma-class, .57g of .86g
grip @40); bike R11.1/20.7/27.3 (radiusFull 30 shared with sedan, wheel 4.0deg @40,
worse than scooter R18.6 on a shorter wheelbase).
Fix: sedan radiusFull 30->25, steerDeg 38->40; bike radiusFull 30->21, steerDeg 36->38.
After: sedan R@40 17.7 m, bike R@40 17.2 m (< scooter 18.6), monotonic no-shelf sweep
10-60 every 5 km/h gated in lane04 test. One steering-power band updated (absolute R
band only; FWD push ratio x1.033 preserved).

## Tests (work copy)
- NEW src/world/lane04Vehicles.test.ts: 121 PASS / 0 FAIL (seed validity/spacing/labels,
  both-side entry, paint/lamp through treatVehicle, turning sweep).
- Existing: fleet 670/670, entryPath, spawnGuard, tyreWhite 104, theme, steering-lock,
  steering-power (after band update), steering-margin, curvePhysics, burnout, seated
  1628, drive69Speed — all PASS. tsc --noEmit clean.
- NOT run: full npm test / trace.test (long); integrator should run before panel.
  Real-Chrome feel/look still Ratin's gate — headless only here.

## Remaining / not fixed
- Sedan/bike geometry is still low-poly Digiboy (boxy sedan, small wheels/arch gap);
  colour rescue only — better models need picture-first approval, no downloads taken.
- Seed spots are ground-clear but main poseClear (props/NPCs/traffic at boot) can still
  relocate within 16 m; now at least a total failure is announced, relocation is not.
- 1-9 on foot >10 m from a seeded instance still spawns a duplicate beside hero
  (QA affordance kept); seeded instance remains where parked.
