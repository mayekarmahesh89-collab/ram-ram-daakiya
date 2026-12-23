# Lane J — Indian truck paint (Drive79, base f62b966)

## What was delivered
Original, procedurally generated Indian truck-art paint for the
truck + lorry cargo boards and rear doors, in two identical forms:

- `gen_truck_paint.py` → `textures/truck-side.png` (2048×1024),
  `textures/truck-rear.png` (1536×1024), `textures/cab-roundel.png`
  (1024×1024, transparent, optional door decal — not wired, see
  below), and `preview-render.png`.
- `truckPaint.ts` — runtime canvas twin (zero-fetch, no shipped
  image assets) + `attachTruckPaint(model, id)` decal placement.
- `integration.patch` — the 2-line hook into `vehicleMesh()`.

Design (generic truck-art vocabulary, researched 2026-12-23):
deep-green cargo board with board seams, diamond band, floral vine
border, rising-sun face, peacock with eye-spot tail fan, lotus,
"RAM RAM · SARSONPUR / JAI HO / KEEP DISTANCE"; red rear doors with
twin peacocks, sun, generic evil-eye roundel, "HORN / OK PLEASE /
USE DIPPER AT NIGHT". Weathering baked in: sun-fade wash, road dust
rising from the bottom edge, grime speckle, scratches, streaks —
saturated enamel, but faded/dusty to sit in the rusty theme, not
showroom neon. Sources consulted for motifs/slogans only (no art
copied): wiondrive.com truck-art feature, thenorthnews.in Punjab
truck painting, the-moment.io "Moving Pictures".

## Licence note
**Original generated artwork.** Every motif is drawn from code in
this lane; no photograph, texture, clipart or third-party image was
downloaded, traced or adapted. Free to ship in-game; keep the note
in `gen_truck_paint.py` / `truckPaint.ts` with the artwork. Slogans
("Horn OK Please", "Use Dipper at Night") are generic road phrases
in universal use on Indian trucks. No religious iconography, no
brand marks, no real person's likeness.

## Why decals, not an atlas repaint
Truck = one shared `truck_rusty` atlas material for body + wheels
(measured from truck.glb: body x ±1.14, y .21–2.30, z −2.58..2.58,
cab glass z −2.18..−.97); repainting the atlas would paint the
tyres and there is no spare UV island for legible lettering. Lorry
= Digiboy palette texture, same problem. Thin decal planes 6–15 mm
proud of the cargo boards + rear (polygonOffset, no shadow cast)
give crisp lettering, 3 extra draws per truck/lorry instance, no
collider/physics change, and remove cleanly. Far-side panel uses a
mirrored-repeat texture clone so lettering reads correctly on both
sides. Cab roundel is NOT wired: the driver door swings
(door_hinge) and a model-parented decal would float when open;
parent it to the hinge later if wanted.

## Verification — honest state
- Preview render eyeballed (worst first): artwork is clean
  vector-flat compared with hand-painted enamel — in-game sun,
  fog and the baked weathering will soften it, but it will still
  read "fresh paint" next to the rusty atlas; the lotus is the
  weakest motif (abstract petals); peacock body is plain.
  Lettering, borders, peacock tail and rear composition read
  clearly at chase distance in the preview.
- **Not done: in-game screenshot, tsc, tests, bundle.** The
  scratch repo content in this lane's environment failed an
  execution-risk check mid-task, so I did not copy, build, run or
  apply anything to it. `integration.patch` is authored, not
  applied; `truckPaint.ts` is uncompiled. The integrator must:
  1. copy `truckPaint.ts` → `rebuild/src/world/`, apply the patch;
  2. run tsc + the vehicle/census tests (suggested census test in
     the patch notes);
  3. screenshot truck + lorry both sides + rear at chase distance:
     lettering not mirrored, panels hugging boards (lorry bed
     offset is from FALLBACK dims w1.70/len3.87, may need a nudge),
     rear panel clear of lamps/plate, no z-fight shimmer driving.
- Truck panel placement is measured from the GLB bounds above;
  lorry placement is estimated and explicitly flagged for the
  screenshot nudge.

## Files
- `preview-render.png` — side + rear preview (original 2.5D render,
  NOT an in-game screenshot)
- `textures/` — side / rear / cab-roundel PNGs
- `gen_truck_paint.py` — offline generator (seed 79, reproducible)
- `truckPaint.ts` — runtime module for integration
- `integration.patch` — hook + integrator notes
