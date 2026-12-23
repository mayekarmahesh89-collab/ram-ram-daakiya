# Drive73 lane02 — BIKE LAT-G STEERING (plan, written before code)

Base: aac9c27 (Drive72 integrator scratch). Scratch only; no panel/GitHub.

## Problem (measured on base, steady held-speed, pucca, full lock)
Bike radiusFull reverted 21->30 in Drive72: shrinking it steepens the
log-delta blend (36deg rack -> deltaCruise over 4-40kmh) until the B28
radius shelf steps 89%/5kmh and analog goes non-monotonic @40. So the
authored ceiling, not the tyre, sets the radius in the village band:

  kmh    25    30    35    40    45    50    60    70    96
  R(m)   6.5  11.2  16.6  18.2  20.1  26.6  37.7  57.5 107.1  (coast)
  latG  .77   .63   .58   .69   .80   .74   .75   .67   .68
  R W-held @40 = 26.6m lat .47 (how Ratin drives: W+A/D)

Grip is .80g: R at .76g is 16.5m @40, 25.8 @50. The authored demand
(deltaMaxTurn from radiusFull=30, deltaCruise=2.9deg) binds BELOW the
existing lat-g cap deltaLim (latCap~.81g pucca => rLim 15.6m @40,
deltaLim 4.5deg), so the cap never bites and lat utilisation sags
.58-.69 exactly where village curves are taken. Power-on is worse:
driveBoost's speed gate (42-58kmh) is shut at 40, so W full lock runs
26.6m at .47g — delta-starved, not grip-capped. Lean also saturates:
leanMax .55rad = atan(.61g), pegged from 20kmh up.

## Law: lat-g demand ceiling for the bike (bike-only gate)
Replace the authored full-lock demand with a demand derived from the
grip cap itself, blended in log-space so radius stays geometric
(no shelf — that is the whole point vs radiusFull):

  deltaLatFull = C(v) * deltaLimEff
  C(v) graded ~0.98 @34 -> ~1.12 @52 -> taper ~0.95 by 85
       (soft-min settle delta ~0.92-0.98 x deltaLim: demand bites
        near, not past, the grip limit; highway ~unchanged)
  deltaDemandFull = exp(lerp(log authored, log deltaLatFull, u))
  u = smooth01(26, 36, kmh)   (parking/low-speed rack untouched)
  u = 0 in reverse / handbrake / latched drift (counter cap owns it)

deltaLimEff already carries: surface-scaled latCap (loose = wider,
honest), split-surface rear-balance/inside-loose cuts, trail-brake
shrink (lean stands up under pedal), driveBoost power allowance,
bike high-speed alpha floor. Inheriting it = one cap, no parallel law.
Authored branch keeps its +driveBoost*driveSat; lat branch must not
double-add (boost already inside deltaLim).

Power-on: bike-only driveSat speed gate 42-58 -> 30-46kmh so the
allowance exists at village curve speed (40 W is the complaint cell).
Other vehicles bit-identical (gate values unchanged for them).

Lean: bike leanMax .55 -> .64rad so visual lean can match ~.75g
(atan(.75)=.64). leanGain 1.0 already = atan(fy/g).

## Targets (pucca, full lock, steady)
- R@40 coast <=17.0 (was 18.2; task cell R@40 20.7 by their method),
  lat .72-.79, never > grip .80 + margin
- R@40 W <=19.5 (was 26.6), R@50 W <=28 (was ~30.9 spot)
- R@50 coast <=26.0, R@60 <=38, R@96 within ~10% of 107 (highway kept)
- B28 shelf: monotonic R every 5kmh 20-66, max step <=40% (gate 60%,
  NOT relaxed; aim well under), grip 1 and .82
- Analog monotonic: more lock never wider @30/40/50/60; half/full
  ratio sane; kb duty needed for R44.5 falls or holds
- Loose: kachcha/grass R tightens only as latCap allows, beta small,
  no slide-flip; steering-loose/margin/power/lock gates green
- Fleet: non-bike bit-identical (all gates bike-gated)

## Tests
New drive73BikeLatG.test.ts (above cells + shelf + analog + loose +
trail-brake + drift-exclusion). Run: trace.test.ts (B28 shelf gate
unrelaxed), steering-{lock,power,margin,loose}, curvePhysics,
drive72Physics, burnout. Spot checks encoding the OLD wide bike
radius (steering-loose bike50 W R~30.9, steering-margin bike64 coast
40.7) updated to measured-after values with comment — those assert
the bug, not a safety band; every safety/shelf band stays or tightens.
PATCH via git diff vs aac9c27 in lane dir.
