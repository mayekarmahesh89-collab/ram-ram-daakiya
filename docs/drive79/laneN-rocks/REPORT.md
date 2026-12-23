# Lane N — rocks (Drive79, base f62b966)

Ratin: "small white rocks still walls". Confirmed true for light gaadi.

## Census (f62b966)
- Scattered stones: ~240, `testLoop.ts` stone-*, scale sc .09–.33
  (`.09+.24·hash²`), collider circle r=sc, h=.87·sc = **.08–.29 m**,
  cls steppable / material stone. Visual: displaced octahedron,
  top ≈.75–1.0·sc (collider .87·sc, close enough).
- Colour: tones [.52,.48,.42]/[.60,.54,.44]/[.44,.42,.40]/[.66,.58,.46]
  **linear** = .70–.84 sRGB → white rocks in sun. Same read on ford
  kerb [.62,.58,.50] and johad wash slabs [.52,.50,.45].
  (Milestone whitewash + ford marker posts are painted furniture — kept.)
- Wall law (`obstacle.ts` stoneBumpM): scooter blocked h>.17
  (~34% of all stones), cycle/bike >.20 (~24%), sedan >.24, auto >.26.
  Heavy (tractor/truck/pickup/lorry) already climbed all.
- Scrub was 0 for h<.20 (free ghost-flat speed; only tyre lift showed).
- No honestly-large rock existed: max h .29.

## Patch (`laneN-rocks.patch`, 6 files)
1. **Size split** (`testLoop.ts`): ~13/14 stones SMALL
   sc .07–.24 (h .06–.21, r .07–.24); ~1/14 (~17) LARGE boulders
   sc .30–.38 (h .26–.33, r .30–.38). Same count/placement/draw.
2. **Small never walls** (`obstacle.ts` stoneBumpM): scooter .17→.21,
   cycle/bike .20→.22, sedan .24→.25, auto .26→.27 — covers the whole
   small band for every vehicle; per-tyre lift (rockBump, unchanged
   law) + graded scrub now apply. Shape gate kept: ford kerb (.19 obb)
   and wash slab still block scooter; wide/unknown shapes still block.
3. **Large realistic**: h .26–.33 blocks auto/sedan/scooter/cycle/bike
   (auto may bump the .26 low end; .33 blocks all light, zero
   levitation), tractor/truck/pickup/lorry climb with lift 103–259mm
   + scrub .18–.50.
4. **Graded stone scrub**: `+.5·h·√(2100/m)` in climb band (earth bund
   law untouched). Speed-aware upstream: crawl scrub ≤.35 (throttle
   wins, no pin), road speed pays real dv.
5. **Colour**: stone tones → rusty grey-brown linear
   [.15,.12,.09]/[.19,.14,.10]/[.11,.10,.09]/[.23,.16,.11]
   (sRGB ~.38–.52, warm r≥b); ford kerb [.20,.17,.13],
   wash slab [.18,.16,.13].
6. Tests: new `drive79Rocks.test.ts` (all 9 vehicles × small
   h .06/.14/.21 rollover+scrub+lift, crawl/road scrub, large
   block/climb, per-tyre FL suspension drive-over for
   scooter/cycle/bike/sedan/auto, colour/size source census);
   old-law expectations updated in obstacle/rockBump/props70
   (scooter h.18 now bumps; heavy scrub formula).

## Tests (all PASS)
drive79Rocks (new, ~75 checks), obstacle, rockBump, props67,
props68, props70, props71, drive72Porch, drive65SuspensionCanal.
Sample: scooter h.21 scrub 1.63 raw / crawl .33, lift 142mm,
FL travel 70mm pitch 4.5° @5m/s; sedan FL h.21 travel
[97,32,101,31]mm (per-tyre, opposite calm); auto [100,100,9,9]mm.

## Not done / integrator notes
- Stones are merged static soup: tyre rolls/bumps over them, the
  stone itself does not roll/kick aside visually (would need the
  knockable-prop InstancedMesh route; not in this lane).
- No tsc available in scratch (no node_modules); changes are
  numeric/string-literal + one new test file — run full npm test
  on integrate. Add drive79Rocks.test.ts to package.json test chain.
- Visual colour/size not screenshot-verified (headless lane);
  judge in Chrome: small rocks rusty grey, ~17 big boulders.
