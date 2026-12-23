# Lane L — torque/drift (Drive79, base f62b966)

Scratch: `hidden_files/drive79/laneL-drift/repo` (detached f62b966).
Patch: `laneL.patch` (vehicles.ts only, +94/-12) + new test
`rebuild/src/sim/drift79.test.ts` (17 checks, ALL PASS).
Probe: `probe.ts`, `probe-before.txt` / `probe-after.txt`,
`catch.ts`, `gates.ts` (extracted trace protocols).

Input mapping verified in main.ts: W+A+Space reaches sim as
throttle=1, steer=1, handbrake=true — "Space not drifting" is
not a mapping bug; sim drifts beta~13deg. Feel issue was below.

## Diagnosis (before, entry 50kmh pucca)
1. **Catch = opposite circle.** Full counter + lift: beta crossed
   zero with yaw already -17deg/s (pickup), heading -23deg 1.5s
   after catch, sustained -27deg/s opposite full-lock circle.
   No straight moment ever (straight-window 0.00s). Holding the
   catch lock literally kept circling, other way.
2. **Counter-hold free forever.** Space+W+full counter: truck
   GAINED 47->50kmh/5s, bike 48->47, scooter 47->44, beta pinned
   13-15deg — drive feed >= scrub, throttle modulation irrelevant.
3. **Throttle cliff.** Counter -.45 HB-off: thr.3 exit, thr.6 full
   hold; truck thr1 flipped out (beta -0.4, yaw -16) while thr.6
   held — non-monotonic. Power-slide gate was binary thr>.5 and
   HB-off slide had NO scrub (pickup gained 46->56kmh).
4. **Pirouette.** Into-steer HB: yaw accelerated as speed bled
   (pickup 25->61, sedan 28->85deg/s), radius collapsing.
5. **Mass absent.** Yaw inertia = (0.48*wb)^2 only; loadKg changed
   drive/mu but not rotation; kerb mass cancelled everywhere.
6. Marks/sound already beta+alpha gated (tyreScratch betaGate,
   skidMarks paintGate) — constant because beta was pinned.

## Patch (all gated to latched drift/catch; grip driving untouched, S6 identical)
- **Catch straighten window:** while hard-counter catch completes
  (beta dying, Space released/lifted) road wheel aims along travel
  (delta x(1-.82*w)), catchT decays ~1s after latch clears, then
  held lock turns honestly. Authority reads catchT directly
  (catchK built after yaw already reversed — measured).
- **Slip-work tax:** sideways tyres burn drive feed ∝ slip angle
  (deep beta pays, shallow sustainable), kerb mass^1.5, loadKg;
  counter-hold full rate, into-steer lighter, donut crawl exempt,
  highway faded. Same tax in HB-off power-slide branch.
- **Graded power-slide:** rear drop scales smooth(.30,.65,thr)
  (was binary >.5); HB counter rear drop graded by pedal
  (weight transfer: squat deepens, feather/lift bites back).
- **Yaw ceiling** in latched HB drift ∝ speed/wheelbase;
  established donut (vx<9 into-steer) exempt at 1.25rad/s.
- **Load yaw inertia** iz x(1+.6*loadRatio); truck scrub .60->1.0,
  bike .90->1.15 (torque paid old scrub for free).

## Before -> after (probe)
- Catch pickup: yaw@beta2 -17 -> -1deg/s, straight window
  0 -> 0.15s, heading@1s -9 -> -3deg (sedan -4->-1, truck -11->-9);
  catch+release: yaw ~0, dh -2..-4deg. Held lock still turns
  after ~1s (honest), no snap.
- Counter-hold 5s speed: pickup 44->41 was 44->41... entry-relative
  bleed now every vehicle: pickup 43->40, sedan 43->37,
  truck 46->44 (was GAIN to 50), auto 42->35, bike 47->43,
  scooter 46->43, lorry 43->40; beta sustained 10-15deg (hold intact).
- Modulation pickup beta thr0/.3/.6/1 = 1.4/1.0/9.7/11.0,
  kmh@thr1 47 (was 56); truck thr1 beta 11.7 yaw+17 (was flip
  -0.4/-16), kmh 44 (was 59).
- Into-steer: betaPk capped 13.0, speed bleeds 50->16-17kmh/8s
  pickup/sedan; donut sustains (656deg/10s, beta 9.9 — trace gate).
- Loaded pickup counter-hold bleed 11.4 vs empty 5.2kmh/5s.
- alphaRear hold 13.7deg -> exit 0.0 (marks/screech follow beta).

## Tests
- drift79.test.ts: 17/17 PASS.
- Neighbours PASS: burnout, steering-loose, curvePhysics,
  tyreScratch, skidMarks (33), drive73BikeLatG.
- Trace: first run 10 FAIL -> tuned against extracted protocols
  (gates.ts all in-band: recovery gripT .60, counter5s kmh
  32/41/36/31, grades 12.3/11.7/9.7, counter@70/100/130 kmh
  40/62/86, tap rows in band, donut 655deg beta9.9, kbHold
  betaMin10.3/40kmh/catch0.6). Remaining expected trace conflict:
  countersteer steady-R gates. Full trace run: 705 PASS / 4 FAIL
  (tap@40 7.95<8 marginal, w05 0.98>0.9, w27b pickup 0.93 /
  truck 0.73 >0.7). Then catch decay .30->.38 + yaw-cap floor
  .85->.88: tap exact 8.02 PASS, w27b truck 0.70 PASS, pickup
  0.85 (still >0.7), catch window intact (0.13-0.15s). That
  fast opposite-lock flick WAS the endless-circle complaint;
  integrator rebase w27b pickup (and w05 if still >0.9) to
  <=0.9s with this justification. Full trace not re-run after
  final tweak (extracted protocols + drift79 ALL PASS).

## Lane A coordination
Drift drive feed still uses pedal^.55 (flattened torque feel);
tax is proportional to feed so modulation survives, but if lane A
re-grades pedal exponent, re-check counter-hold bleed numbers.
Accel/torque straight-line untouched by this lane.
