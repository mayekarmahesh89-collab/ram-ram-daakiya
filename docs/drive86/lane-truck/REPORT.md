# Drive86 lane TRUCK-TACOMA — REPORT (worst-first)

Base HEAD 1d63808, clone --shared `lane-truck/repo`. Gate0 UNPASSED.
No panel/GitHub/downloads. Visuals/scale/lights only; driving numbers
below are coordinates for sibling lanes, not physics edits.

## Worst first

1. **Realistic truck paint was hidden behind a cartoon card.**
   Drive80 procedural Indian truck art (peacock/sun/lotus/HORN OK
   PLEASE, weathered) is attached to truck+lorry beds, but the old
   Drive10 `addTruckArt` cream card in main.ts still pasted a flat
   1.45×0.73 sign 17mm proud of the truck's painted rear panel —
   covering most of it — and pasted the same truck lettering over
   the Tacoma tailgate. FIX: card is auto-only now; truck rear art
   and Tacoma tailgate are clean. Decals also had envMapIntensity
   1.0 (Drive68 cap missed them) washing enamel pale vs the rusty
   atlas → .35, roughness .62→.68, heavier road dust + sun fade
   for rusty-theme cohesion (lettering untouched).

2. **Tacoma genuinely ~9% undersize in every dimension.**
   Measured GLB: 4.66L × 1.94W (mirrors) × 1.65H, wb 2.90, track
   1.46, tyreR .364. Roof 3cm over the 1.62m hero, below the 1.80m
   house door, 30cm under the rusty pickup (1.95H) — the "small /
   only slightly realistic" read. Real Tacoma ≈5.28×2.16×1.80,
   wb 3.24+, track ~1.60, tyreR ~.40. FIX: `VEHICLE_VISUAL_SCALE
   pickup: 1.09` about ground origin in vehicleMesh → 5.08L ×
   2.11W × 1.80H, wb 3.16, track 1.59, tyreR .397, headlamp y1.04;
   wheel contact stays grounded (centre+radius scale together),
   door hinge/wheels/far-proxy inside model scale with it.
   Fallback pickup resized to match (was 4.2m toy, cab top 1.66 →
   5.08m, top 1.74). TRAFFIC_FIT pickup seats rescaled (beam now
   at projector centre x±.65 y1.04, nose 2.45, tail −2.66).

3. **Headlights: housing and projector were one cream slab.**
   Geometry is correct (two clusters x±.47–.76, centre gap):
   `front_lights` housing/DRL shell y.90–1.01 (112mm) around the
   `headlights` projector strip y.93–.97 (42mm), glass over both.
   But lampColour gave both identical cream diffuse+emissive, DRL
   floor lit both → flat cream bar, "wrong/different". FIX:
   front_lights (Tacoma-only material, fleet census) = dark smoked
   housing 0x1c1a17 with dim warm DRL emissive; headlights =
   bright projector 0xe8e2d0 / 0xffe9b8. Glass faint smoked tint
   (keeps Drive79 pale-cover gate). Overlay boxes already
   suppressed on modelled lamps (Drive79), beam exists.

## MUST land together (coordinate numbers, sibling lanes)

Visual scale without these leaves ≤6cm seated sink + nose/tail
21cm proud of collider:
- driving: SPECS.pickup wheelbase 3.16, track 1.59, wheelR .397,
  axleF 1.652, axleR −1.505 (gear/accel untouched by me).
- seated: SEAT.pickup every coord ×1.09 (seat [−.41,.70,.16],
  grips z .52→.57, pivot/wheelR .19→.21); code-built tub/torus.
- collision: FOOTPRINT.pickup half 1.53, r 1.04 (half+r 2.57 ≈
  visual half-length 2.54); traffic-vehicle halfLen 2.35→2.56.
- small-truck speed feel: NOT touched (driving lane). Current
  anchors still pass: truck 0–60 ≤9.5s cap 62+, lorry 11.13s/88,
  Tacoma 7.08s/168 (drive79Tacoma).

## Audit notes (no change)

- Truck cab 2.30H / 5.15L / bed art panels measured-hugging
  (Drive80) — scale plausible vs hero/door. ptruck decorated
  7.32×2.44×3.34, own texture, no lamp prims (overlay boxes at
  TRAFFIC_FIT seats). Lorry art between rear lamps, correct.
- Truck door prim sits in hinge space (bbox y −.69 raw) — seated
  lane's repositioning, not a visual-scale defect.

## Tests (targeted only, RAM tight — no screenshot taken)

- NEW drive86TruckTacoma: PASS 12/12 (lamp split, scale, fallback
  dims, wiring pins). Add to package.json test chain on integrate.
- drive79Tacoma PASS, drive80TruckPaint 48/48, lane04Vehicles
  170/170, seatingDrive68 75/75, fleet 958/958.
- Screenshot owed: Tacoma front 3/4 (dark housing/projector, hero
  beside door-height roof) + truck rear (art unhidden) once
  integrator builds; headless render skipped, ~1GB RAM free with
  sibling lanes running.

Files: rebuild/src/world/assets.ts, rebuild/src/main.ts,
rebuild/src/world/truckPaint.ts, +new drive86TruckTacoma.test.ts.
PATCH.diff alongside this report.
