# Drive86 lane COLLISION — report (worst first)

Base HEAD `1d63808` (Drive85+walkfix, walkfix untouched), clone `--shared`
to `drive86/lane-collision/repo`. Gate0 UNPASSED. No panel/GitHub/purchases.
RAM tight: targeted tests only, no full npm, no tsc (no node_modules in clone).

## Audit verdict up front

Most of Ratin's list already held at HEAD in classification law
(bridge abutment stubs Drive79, small-stone bump band Drive79/81,
cone knock Drive59/62, porch rear mount Drive72/79/82) — but only
model/classification tests proved it. This lane traced the real
`registryContacts` resolve law (footprint circles, push-out, step-over,
axle, knock) end to end and found three live holes. All three fixed.

## Worst flaws found + fixed

1. **Porch exit trap (pickup/truck/rpickup).** Platform axle cap was
   applied to every footprint circle overlapping the veranda: reverse
   ON works (rear cap .298 > veranda .286), driving forward OFF met a
   wall (front cap .248), push-out shoving by shallowest exit.
   Fix: descending law in `sim/obstacle.ts` — contact normal with
   travel (leaving / already on) = rollover; normal against travel
   (mounting) keeps the cap exactly, so nose-first pickup still stops
   and sedan/lorry/auto/scooter/cycle/bike still meet the .286 kerb.
   `STEP_ABS_CAP .36` still bounds descending (peepal ring .39 blocks
   even descending). Travel direction wired from player velocity
   (heading+throttle at standstill) and traffic/parked body velocity
   (`world/colliders.ts` `vehicleTravel`, `main.ts` both resolve paths).
2. **Milestone ghost (the white rock that wasn't solid).** The 6
   whitewashed milestone stones (.42×.78×.3, top +.69, roadHalf+1.1)
   in `main.ts` had **no collider at all** — hero and every gaadi
   ghosted through them. Now registered hard concrete at the visual
   site, measured box, bottom buried .09. Blocks every actor
   (handpump/dung-stack precedent: set-in-ground marker, not a cone).
   Integrator note: probe manifest will now include `milestone-0..5`;
   if one overlaps a hard sign/pole collider the penetration probe may
   flag a pre-existing visual overlap — check on integration.
3. **NPC cone pin.** Villagers resolved with no `onPushable`, so a 3kg
   cone was a solid wall for them (hero/gaadi/horse all knock it).
   NPCs now knock cones only; `onPushable` may return `false` to
   decline, and the contact falls through to the solid law, so
   crates/sacks/parcels stay solid for NPCs.

## Traced and proven (new `src/sim/drive86Collision.test.ts`, 186 PASS)

Real registry law, shipped specs pinned by source asserts
(testLoop/buildings/main), all 13 gaadi:

- **Bridge** (both, local frame): lat −2/0/+2, z −12→+12 end-to-end,
  zero blockers, every gaadi incl. bus (edge 3.25 < parapet inner 4.10).
  Hero walks centreline clear. Parapet still blocks truck sideways.
- **Culvert**: lat 0/.7 end-to-end every gaadi; parapet blocks bus sideways.
- **Cones**: knocked (not wall) by every gaadi; knocked cone flies/tips/
  slides metres; NPC knocks cone, NPC crate stays solid.
- **Small rocks** h .06/.14/.21: roll/bump with scrub, every gaadi.
  Large boulder h .33: tractor/truck/pickup/lorry/bus/ptruck/thar/
  rpickup climb; scooter/cycle/bike/sedan block (visible ~17 boulders,
  by design). Milestone solid for every gaadi + hero.
- **Porch**: pickup/truck/rpickup/tractor/thar/bus/ptruck reverse onto
  veranda until house wall stops them (veranda never blocks), then
  drive forward off clean (exit trap fixed). Nose-first pickup/truck/
  rpickup still stop at veranda. Light gaadi veranda kerb blocks.
  Veranda post + house wall solid at speed.
- Descending-law units: normal-with-travel rolls off, against blocks,
  no-travel = mounting (legacy callers unchanged), peepal .39 descending blocks.

## Collider size audit (registered vs visual)

| Object | Collider | Visual | Verdict |
|---|---|---|---|
| Bridge parapet | capsule r.25 @\|dx\|4.35, inner 4.10, y[.10,.88] | cap .5 wide inner 4.10 top .88; body .34 inner 4.18 | match cap, 8cm proud of body |
| Bridge deck | obb hw4.45 hd5.3 top .10 steppable | slab 8.9×10.6 top .10, asphalt .105 | match, step-over free |
| Abutment | side stubs hw.35 inner 4.10, top −.02 | full-width box top −.02 under deck | corridor open (Drive79) |
| Wing wall | capsule r.22, len 3.1+r caps, top .30 | box .35/cap .45, len 3.1, top .305 | ends .22 proud, clear of corridor |
| Culvert parapet | r.21 @\|dx\|2.2 inner 1.99 top .605 | cap .42 inner 1.99 | match |
| Cone | circle r.32 y[0,.75] pushable | base .40 sq, body r.235, h.75 | knockable, slightly fat vs body |
| Small stone | circle r=sc (.07–.24), span h=.87sc ≤.21 | octahedron displaced ×.78–1.23, top .87sc | bump band all gaadi |
| Large boulder | r .30–.38, h .26–.33 | same | heavy climb, light block |
| Ford kerb | obb .17×.26, h.19 stone | box .34×.52 exposed .19 | deliberate: scooter/cycle/bike/sedan block (square-riser kerb at causeway edge, inner 1.98); auto+ climb. Pinned by drive79Rocks/props70 — left as designed |
| Wash slab | obb .58×.43, h.165 stone | slab exposed .165 | deliberate: light block, sedan+ climb (johad shore, not road) |
| House veranda | obb hw5.535 hd.96 top .286 concrete | plinth/veranda .286 | rear-mount law + exit fixed |
| Veranda post | circle r.06 y[.286,2.407] hard | post r.06 | solid, correct |
| House wall | segments hd.14 top 2.838 hard, door gap | GLB wall/door x[−3.15,−1.91] | solid, enterable (houseEnter 447 PASS) |
| Milestone | **was none** → obb .21×.15 top +.69 hard | .42×.78×.3 whitewashed | fixed this lane |

## Tests run (targeted only)

- NEW `drive86Collision.test.ts`: **186 PASS** (added to package.json chain after drive82Collision).
- Regression, all exit 0: obstacle, drive72Porch, drive78PorchEnvelope,
  drive79Collision, drive79Rocks, drive79Bridge (160/160), drive81Collision,
  drive82Collision, colliders, drive35Colliders, roadProps, rockBump,
  stepUp, houseEnter (447 PASS, 8/8 enterable), props70.
- Not run: full npm (RAM), tsc (no node_modules), browser/panel (Gate0
  still needs Ratin driving in real Chrome).

## Files

`PATCH.diff` (5 files, +370/−15): `rebuild/src/sim/obstacle.ts`,
`rebuild/src/world/colliders.ts`, `rebuild/src/main.ts`,
`rebuild/src/sim/drive86Collision.test.ts` (new), `rebuild/package.json`.
