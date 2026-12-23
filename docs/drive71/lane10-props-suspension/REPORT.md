# Drive71 lane10 — props / suspension (scratch only)

Base: `3063467` `rebuild/` via `git archive` to scratch.
Shared repo/panel never edited. Gate0 UNPASSED; headless ≠ feel;
Opus 5.5 NOT run. `PATCH.diff` verified: `git apply -p1` on
pristine 3063467 → identical to scratch (5 files).

## Audit (scripted drive-over, all 9 vehicles)

Drive70 stone bump band holds (scooter h.14 coast3 exit 2.93,
cycle/bike/sedan h.20, auto h.26 all through; big stones/bund
still block light gaadi). Suspension FL-over-rock @5 m/s:
sedan h.20 travel 94mm pitch 1.0° roll 0.8° loss0; cycle h.20
saturates ±50mm (full travel) pitch 4.2° loss26; lorry h.29
saturates ±130mm pitch 2.5° roll 3.3° loss5 — honest (stone
taller than lorry axle .268, cycle travel only 50mm), not fixed.
Centre-straddle rock = zero lift for 4-wheelers (correct, tyres
miss it); edge clip graded. Stone wall share by scatter
distribution: scooter 34%, cycle/bike 24%, sedan 12%, auto 7%
(stones above bump cap — deliberate Drive70 guardrail).

Worst remaining: **knockScrub cap-saturated / bulldoze-priced.**
Every knockable (crate 15kg, charpai 12kg, sacks 100kg, parcels
20kg, mailbags 40kg) scrubbed cycle/scooter/auto/bike at the
2.2 cap — charpai = grain sacks, auto decel 2.2 > its 1.55
full-throttle accel. Heavy overpaid too via pushScrub.
Coast 3 m/s exit, before (real testLoop footprints, leading-
circle travel): auto/charpai 0.99, auto/crate 1.61, sedan/
parcels 0.90, pickup/crate 2.08 (dv .92 for 15kg), truck/
parcels scrub 1.26 for 20kg cardboard.

## Fix (5 files)

- `src/sim/obstacle.ts`: `knockScrub` is now a graded shove for
  every gaadi: `min(2.2, (.10+.38·h·min(1,footprintR))·matK·
  sqrt(2100/m))`, matK burlap 1.15 / wood .8 / cardboard .55 /
  plastic .3 / other .9. A knockable prop moves away; the
  bulldoze `pushScrub` law stays untouched for non-knockable
  vehiclePushable solids via `obstacleResponse`. Speed-aware
  (`scrubAtSpeed`) as before, so crawl+throttle always wins.
- `src/sim/props71.test.ts` (new) + `package.json` chain append.
- Two pins updated with justification: `obstacle.test.ts`
  (truck crate graded below push scrub, was equality),
  `props69.test.ts` (truck sacks @8 scrub >.12, was >.5).

## Measured after

knockScrub raw: cycle crate .93 / charpai 1.13 / sacks 2.11 /
parcels 1.47; scooter .68/.82/1.53/1.07; auto .36/.43/.81/.56;
sedan .26/.31/.58/.40; pickup crate .20 sacks .45; truck crate
.13 sacks .29 parcels .20. Mass order strict, bulk/material
order strict (crate<charpai<sacks, parcels<sacks) per vehicle.

Coast 3 m/s exit after: crate pickup 2.87 cycle 2.64 tractor
2.89 scooter 2.73 auto 2.80 truck 2.91 sedan 2.84 lorry 2.88
bike 2.75; sacks 2.66/1.83/2.69/2.16/2.43/2.77/2.56/2.67/2.22.
Coast 5: crate exits 4.75–4.94, sacks 4.22–4.83. No ghost:
sacks still stop cycle coast1 and scooter crawl .5; auto
crawl+throttle through sacks.

## Tests

ALL PASS: props71 (new), props67, props68, props69, props70,
obstacle, rockBump, roadProps, suspension, crush,
drive65SuspensionCanal, collision-w05, colliders.
`tsc --noEmit`: 4 pre-existing base errors only
(drive70Speed node:fs/process, drive70TapPedal anchor,
horseRide horseBodyBob) — none in touched files.
Full `npm test` not run.

## Not done / honest limits

- Bulk/material coefficients are headless numbers; feel
  unjudged until Ratin drives in Chrome (Gate0).
- Scrub still charged over full leading-circle travel (long
  charpai footprint overstates contact time); grading
  compensates, geometry not modelled per-orientation.
- Cycle/lorry rock saturation and stone wall share above are
  measured, deliberately unchanged.
