# Drive78 lane10 — houses enterable / porch (base f62b966)

Gate0 UNPASSED. Headless != feel. Opus NOT run. No panel/GitHub/purchases/label.
Scratch commit `81270c8` in lane clone; `PATCH.diff` vs f62b966 (2 files).

## Worst first

1. **WORST (fixed): houses were walls for every vehicle except the tractor.**
   Full `HOUSE_COLLIDERS` approach audit (house at origin, footprint circles,
   main resolve contract, veranda edge z=-4.52): pickup/truck/lorry/sedan
   wall-stopped at leading edge z=-4.52 **forward AND reverse**; only tractor
   mounted the .286 veranda. Tractor forward also blocked at chaupal chabutra
   .32 / haveli plinth .34 (front cap .300). Root cause: Drive72 square-riser
   caps .60R driven / .55R pushed put every non-tractor cap below .286
   (pickup rear .218, truck rear .216) — Ratin's "rear tyres onto porch"
   never worked for the gaadi he parks there.
2. **Enterable audit: nothing left sealed — 14/14 before, 14/14 after.**
   6 GLB houses + dakghar + haveli (registry all `enterable:true`, door gaps,
   hinged leaves ships-open, E step-through) + 6 far huts. No other dwelling
   structures exist in src. So no house to "make enterable"; porch was the gap.
3. **Ladders: 8/8 registry buildings** (6 houses front slope, dakghar east,
   haveli back). Far huts have no ladder (thatch cone, no roof walk) — noted,
   not fixed (not a house roof; would need visual + roof support design).
4. Remaining honest kerbs (by design, pinned): pickup/truck **forward** still
   kerb-block at veranda (pushed front caps .237/.234); sedan/lorry/auto/
   scooter/bike/cycle block both ways (small tyre / low car / climbM gate);
   peepal ring .39 blocks everyone (abs cap .36); house wall/porch-mass 1.56/
   veranda posts block every vehicle both ways. Front porch mass is a stair
   mass, not a drive-on porch — unchanged.

## Fix (rebuild/src/sim/obstacle.ts only, + tests)

Square-riser step cap retune: driven axle .60R -> **.85R**, pushed .55R ->
**.65R** (named `STEP_DRIVEN_K`/`STEP_PUSHED_K`), abs cap .36 unchanged.
Scrub law unchanged ((h/R)^2, speed-aware: pickup rear veranda raw 1.85 m/s²,
crawl+throttle wins, coast pays bounded dv). Per-tyre lift follows via
`maxStepCapM` (pickup rear tyre now lifts full .286 on the veranda, no sink).

Resulting caps / veranda .286 verdicts:
- tractor front .355 / rear .360 — mounts veranda, chabutra .32, plinth .34
  **either direction** (forward porch climb was the gap).
- pickup rear .309 / truck rear .306 — **rear-first mounts veranda** (loading
  position), front-first kerb-blocks.
- sedan .264/.202, lorry .174/.228, auto/scooter/bike/cycle — block (pinned).

Approach audit after: pickup rev centre -4.95 edge -2.60 (back wall), truck
rev -5.80/-2.60, tractor fwd+rev -4.40/-2.60; pickup fwd and sedan rev still
stop edge -4.52 on `house:veranda`. Before: pickup/truck both directions
stopped edge -4.52.

## Enterable count
Before 14/14 dwellings (8/8 registry + 6/6 far huts), ladders 8/8 registry.
After: same 14/14, 8/8 — this lane moved vehicle porch access, not doors:
porch-mounting vehicles 1/9 (tractor) -> 3/9 (tractor either way,
pickup/truck rear-first).

## Tests (all exit 0, pins updated where they encoded the old cap law — none waived/skipped)
- `src/sim/drive72Porch.test.ts` ALL PASS (pins retuned + new Drive78
  full-collider fwd/rev approach section + crawl-throttle pickup climb)
- `src/sim/obstacle.test.ts` ALL PASS
- `src/world/houseEnter.test.ts` 447 PASS / 0 FAIL (6/6 enter, 6/6 exit, 8/8)
- `src/world/stepUp.test.ts` all PASS
- `src/world/colliders.test.ts` ALL PASS
- `src/world/ladders.test.ts` ALL PASS
- `src/world/farHuts.test.ts` 265 PASS / 0 FAIL (14/14 dwellings)
- `src/world/entryPath.test.ts` ALL PASS
- `src/world/drive35Colliders.test.ts` ALL PASS
- `src/world/w08.test.ts` 254 PASS / 0 FAIL (tail section)
- `tsc --noEmit` exit 0

Not run: full npm test chain, browser/Chrome feel, screenshots. Feel verdict
is Ratin's in real Chrome — especially whether .85R crawl climb reads natural
or too easy, and pickup forward kerb vs wanting nose-first porch too.
