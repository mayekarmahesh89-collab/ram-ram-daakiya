# Drive71 lane04 — steering/drift/braking (Gate0 core)

Scratch only; shared repo/panel untouched. Base HEAD `3063467`
(`git archive`). Deliverables: `PATCH.diff` (apply-verified on a
fresh archive, byte-identical result), this report. Drive70
lane04 loose-surface fix is integrated; note its
`steering-loose.test.ts` was **not wired into `npm test`** —
this patch wires it (after steering-margin; keep both if
another lane edits the chain).

## Player-envelope sweep (before, HEAD 3063467)

Scripted: full-lock R pucca 50/65/top, kachcha65, patri40,
crop30, low-speed 10, reverse; slalom reversal cruise50;
drift space+lock 1.2 s kachcha50/pucca30/patri40 and
20–55 km/h sweeps ±throttle; trail-brake S+lock pucca/kachcha,
brake from top; keyboard tap-steer duty vs analog.

Clean: slalom beta ≤2.3°, one yaw sign flip, no oscillation;
tap duty ≈ analog .5 (within ~9%); low10 R 2.3–5.6 m;
trail-brake beta ≤7.9° no spin; top-speed brake .30–.82 g
ordered by class; lorry/bike full-lock R46.4/44.5 @65 pucca
is grip-capped (lat .716/.747 ≥ gripG .70/.80) — correct
brake-for-curve, not a defect. Highway W-plough pinned-speed
is the intentional ESC regime (bleeds speed unpinned).

**Worst defect: lift-off drift-initiation speed hole.**
Space+full lock, throttle 0, 1.2 s betaPk: truck 7.4°@25 →
**2.1°@30** → 5.0°@35; auto **2.8°@25** (7.4@20, 5.5@30);
pickup 9.3@30 → **3.0°@37.5** → 5.8@40; lorry dip 4.9@27.5.
Same input rotates or does almost nothing depending on entry
speed — village-speed corner entry is exactly where a player
lifts, taps space and steers. With W held it was fine
everywhere (beta 12–13°), which is why cruise drift bands
missed it. Cause: off-throttle `rearIntent ×.55`
("coast only half-loosens") starves rear break-loose at the
crossover between the low-speed (beta+) and latched (beta−)
regimes; neither engages.

## Fix (one site: `rearIntent`, `src/sim/vehicles.ts`)

Off-throttle factor `.55` → `.55 + .35·smooth01(.5,.9,|steer|)`:
strong into-steer is initiation intent whatever the throttle.
Straight space (steer~0), neutral/counter hold, on-throttle,
cycle/tractor identity and all grip steering/braking paths
unchanged (rear drop only acts under handbrake ramp/tail).

## After (space+lock 1.2 s, throttle 0, betaPk)

| vehicle | before worst | after 20–50 range |
|---|---|---|
| truck | 2.1°@30 | 5.3–7.5° |
| auto | 2.8°@25 | 5.1–7.1° |
| pickup | 3.0°@37.5 | 5.3–9.5° |
| lorry | 4.9@27.5 | 4.4@25 floor, else 5.9–7.9° |
| sedan | 5.5@35 | 5.6–9.2° |
| bike/scooter | 5.8/6.4@20 | ≤12.6/11.8° peak, no spin band |

On-throttle drift bit-identical spots (12–13°). New gated
sweep in `steering-loose.test.ts`: lift+space+lock 20–50
km/h step 2.5, betaPk floor ≥4.2° and ceiling ≤14° for the
seven drift classes.

## Tests

PASS: steering-loose (incl. new sweep), steering-margin,
steering-lock, steering-power, curvePhysics. Burnout/
brakeFadeGears/brakeTeach: see integrator run if not listed
in final lane message. Full `npm test` not run (scratch has
no node_modules; integrator should run it — trace in
particular, as off-throttle handbrake beta moved).

Headless numbers only — Gate0 UNPASSED until Ratin drives in
real Chrome. Opus 5.5 not run.
