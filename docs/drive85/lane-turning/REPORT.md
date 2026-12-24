# Drive85 lane TURNING — EXECUTED (B radiusFull + category-A re-pins)
Gate0 UNPASSED until Ratin drives real Chrome; headless != feel/FPS/sound.
No panel/GitHub/label/full-npm. Ratin go-ahead (parent relay) covered
execution-risk. Fresh copy drive84/integrator/repo HEAD 75b2835 (clean)
-> drive85/lane-turning/repo. Baseline trace PASS rc0 (GATE0 TRACE PASS).

## B applied, asserted
11 radiusFull values only (pickup31->22 tractor20->16 scooter25->18
auto29->24 truck28->21 sedan26->17 lorry27->20 bus32->30 ptruck30->28
thar36->26 rpickup31->20; cycle/bike kept). Bus/ptruck hand-merged
(driftGain .28/.30 at 75b2835 preserved). Programmatic assert: 11 diff
lines differ ONLY in radiusFull number; steerDeg byte-unchanged.

## Targeted matrix under B (logs-B/, rc/fails)
trace 1/51 | steering-lock 1/1 | steering-power 1/2 | steering-loose
1/3 | steering-margin 0/0 | curvePhysics 1/4 | drift79 1/1 |
drive81Drift 0/0 | drive78Steering 0/0 | drive78BikeTurnIn 0/0 |
burnout 0/0. Trace 51 = exactly the prep-classified 51, values
identical (re-measured on 75b2835, not copied).

## Category-A re-pins ONLY (no band widening, no blind relax)
Trace 16: w05 centres (pickup30/40/50 11.9/16.9/22.5, auto30 12.0,
truck30 12.5, tractor30 14.2; +-12% kept); w27b centres (pickup
40/45/50 16.9/19.6/22.5, auto40 20.4, truck40 18.5; +-8% kept,
scooter40 19.1 kept, measured 17.8 in tol); Drive25 full-lock R@40
18-34 -> 16-32 (width 16 kept; measured 16.9/17.8/20.4/18.5);
curve-follow steer re-derived for SAME R bands (47:.38->.255 R51.1,
57:.31->.20 R63.8, 38:.42->.285 R38.5, 63:.44->.335 R50.6; baseline
50.9/64.2/38.6/50.9, bands untouched; probe-curve.ts).
Steering spots 4 (lane07 intended): scooter R@40 18.9->17.8 (+-.3);
coast truck60/pickup60 39.9/32.8->39.4/31.4 (+-.6); pucca truck50
32.7->30.4 (+-.4, bike 27.5 kept); patri50 fleet band 48-54 ->
47.4-53.4 (width 6 kept; measured spread 47.5-53.1, margins thin
0.1/0.3 — named fragility, spread widened under B).

## Re-run (logs-B-repin/)
trace FAIL 35 (=51-16 exactly; fail-list diff = the 16 A lines, no
new reds) | steering-lock PASS | steering-power 1 (sedan push) |
steering-loose 1 (field60 yaw cliff 8.9>8.5) | steering-margin PASS
| curvePhysics 4 | drift79 1 | drive81Drift/drive78Steering/
drive78BikeTurnIn/burnout PASS.
(First re-run trace died on my comment-placement syntax error, fixed,
re-run clean — logs-B-repin/trace.log is the fixed run.)

## Remaining reds = decision list, NOT re-pinned here (35 trace + 7)
Trace B/C/D/E as classified below: lat caps (lat@40 .74>.70, lat@66
.91, lat70 .910), binary cruise off-road 4.63>4, drift bleed 33.1/33,
rpickup shelf step 54%, B28 half/full 1.43<1.6, scooter twitch, w69
beta 3.3<3.5, sensitivity spread 7.5 (borderline), tap/analog
calibration 11, Drive22 human 9, partial-lock grading 2, yaw cliff.
Non-trace: sedan@60 push x1.023<1.03; field60 yaw 8.9>8.5 (also in
trace); curvePhysics cliff x1.28>1.20, scooter held@16 beta7.2 vs
6.6+-.5, auto@30 water R20.8, pickup@55 water sweep; drift79 pickup
thr.6 beta 8.0 (gate >8, marginal).
These need Ratin/integrator named accepts, category-C re-centres, or
tune probes (pickup 24/26, rpickup 22/24, scooter 20) — PLAN step 7,
only if directed. A-whole trace still unrun (owed before A/B/C ask).

## Deliverable
PATCH-B-radiusFull-A-repins.diff (5 files, 29+/29-, vs 75b2835;
git apply --check OK against pristine integrator copy, untouched).
Lane repo/ holds the applied tree. Prep classification retained below.

---
# Drive85 lane TURNING — trace51 rebase prep REPORT
Gate0 UNPASSED; Ratin Chrome decides; headless != feel/FPS/sound.
No panel/GitHub/label. Base Drive84 HEAD 75b2835. B parked by Drive84
integrator after ONE full npm: trace FAIL 51, reverted, trace PASS.
Source: drive84/integrator/npm-test.log (B-applied run, ends
"GATE0 TRACE FAIL 51") + lane07/lane01 REPORTs. Plain-read prep only —
execution-risk flag fired on this lane's first listing, so fresh copy,
patch application and targeted tests were NOT run (see PLAN.md for the
exact sequence on plain-words go-ahead). No gates relaxed here.

## Worst first
1. **Only 16 of 51 trace FAILs are clean re-pins.** The other 35 are
   identity invariants, human-driver outcomes, or steering-gain
   calibration bands. A blind "rebase trace to B" would silently waive
   a latG-cap breach, binary-keyboard off-road excursion, drift-bleed
   loss and an rpickup radius shelf. B is a decision, not a re-pin job.
2. **B breaks the ~0.90g lat identity for pickup** (full-lock lat@40
   0.74 vs <=0.70 cap, lat@66 0.91, R44.5@70 lat 0.910, analog lat
   66/70 0.908/0.910). Tighter radiusFull at same steerDeg/gripG buys
   radius with lateral load. Accept, or pickup radiusFull between
   22 and 31 re-probed (lane07 cliff note; lane01 drift79: 26 passes).
3. **Human/binary-driver outcomes worsen on paper**: binary A/D village
   cruise trueMaxOff 4.63m > roadHalf 4; Drive22 delayed-human curve
   meanAbs 1.98-2.91m (6 cells), slalom rms 1.53/1.56, lane-change@60
   over 0.43m; human tapper@60 max 2.76/mean 1.99. If those harnesses
   use fixed human duty, this is a feel regression (gain up, same taps
   overshoot); if duty is derived from needed lock, it is calibration.
   Source check at execution decides — do not re-pin before that.
4. **rpickup shelf is real, not a pin artefact**: full-lock R60=24.5
   then R66=37.7 (step 54%/5kmh, monotonic FAIL) at radiusFull 20.
   Same family as pickup gali cliff (12->13kmh step x1.277, lane07).
5. Numbers below are from B applied mid-chain (heavy+drift+B) in the
   Drive84 integrator run, not from final 75b2835. Re-measure on
   75b2835 before pinning anything; treat values as prep estimates.

## The 51, classified (16+13+11+9+2=51)
### A. Spot/shelf re-pins — safe, same tolerance width (16)
- w05 shelf pins (6): pickup R30 11.9 (pin ~14.4), R40 16.9 (~21.9),
  R50 22.5 (~27.6); auto R30 12.0 (~14); truck R30 12.5 (~14.8);
  tractor R30 14.2 (~16.5).
- w27b tail shelf pins (5): pickup R40 16.9 / R45 19.6 / R50 22.5;
  auto R40 20.4 (~23.1); truck R40 18.5 (~22). (Pickup R40 is pinned
  three times across w05/w27b/B28 — one physical quantity, consolidate
  the comment, do not count as three evidences.)
- Drive25 full-lock R@40 floor 18-34 -> pickup 16.9 / scooter 17.8
  below floor (1): lowering the floor is the intended B change.
- Curve-follow (4): 47kmh steer.38 R38.4, 57/.31 R45.9, 38/.42 R29.1,
  63/.44 R40.3, all out of band because the steer inputs were chosen
  for the old radius. Re-derive steer for the SAME target R/band
  (needed lock drops: R44.5@66 needs 0.44 vs 0.48 pin, PASS) —
  input re-pin, band untouched.

### B. Identity/invariant breaks — accept-or-tune, never spot re-pin (13)
- Binary A/D village cruise off-road 4.63m > 4m roadHalf (1).
- Drift bleed x2: powered drift 50->33.1 (pin 36-50.5), drift bleed
  50->33 (pin 34-48). Marginal (1-3kmh) but same direction twice.
- Lat/yaw caps x4: full-lock lat@40 0.74>0.70 yaw 37.6>36; lat@66
  0.91>0.90; R44.5@70 lat 0.910; analog lat66/70 0.908/0.910.
- rpickup monotonic shelf step 54% (1). B28 half/full@50 1.43<1.6
  partial-lock grading (1; its R40 floor half is category A).
- Drive17 field yaw-cliff overshoot 8.9>8.5 @60 (1, marginal).
- Scooter twitch audit@40 steer.1=26%/.5=82% progression (1).
- w69 vy-bite pickup25 beta@.3 3.3<3.5deg (1, marginal).
- Sensitivity@66 lock spread 7.5m vs <=7.5 (1, borderline rounding —
  check unrounded value before calling it a break).

### C. Tap/analog calibration bands — re-derive centres, keep width (11)
Steering gain rises under B, so every duty/lock band centred on the
old gain shifts: 100ms tap@50 heading 4.16>3.5deg; short-tap peaks
0.24/0.43/0.58/0.85; human tapper R44.5@60 max2.76/mean1.99; tap
duty band@66 0.059; tap driver 300ms@66 max2.62/mean2.02; analog
partial@66 R49.5; tap duty bands 50/60/66/70 (0.027/0.040/0.056,
@70 needed 0.216); tap driver@70 400ms max6.68; analog@70 R46.7 +
tap80=analog; tap bands@50/60 (0.046/0.040, need 0.200/0.253);
yaw fractions@90 0.352/0.789/0.978 vs 0.34/0.76/0.96.
Re-centring these is legitimate ONLY with band width preserved and
the gain change named in the pin comment. Several double as feel
evidence (tap heading up = twitchier) — Ratin word covers it.

### D. Human-driver outcomes — regression until proven calibration (9)
Drive22 delayed binary human: R60 curve @40/50/60 meanAbs
1.98/2.30/2.61, R44 @40/50/60 2.37/2.56/2.91 (maxOut 0.00 all —
inside-biased, consistent with gain up); lane change@60 over 0.43m;
slalom@40/50 rms 1.53/1.56m. Do not re-pin these until the harness
duty model is read: fixed-duty = B makes the car harder to place
with a keyboard, which is exactly Ratin's turning complaint axis.

### E. Partial-lock grading — intended direction, explicit accept (2)
Drive25 25% lock@50 R53 vs pin 65-82; partial .25 graded
R36/50/66 = 41/53/74. Tighter partial lock is the B point (Ratin:
bike/sedan radius, turning radius not great), but it is also the
sensitivity increase behind categories C/D. Re-pin band around
measured keeping width ratio (65-82 is x1.26; 53 -> ~47-59) only
with the accept named.

## Plus the already-known non-trace B cost (do not lose in rebase)
Lane07 (base aecf6a8, 8 targeted files): 4 intended re-pins
(scooter R@40 17.8; coast truck60/pickup60 39.4/31.4; lorry patri50
R47.5 floor 47; pucca truck50 30.4) + 6 invariant breaks (pickup
cliff x1.277; scooter held@16 beta 7.2 vs 6.6+-.5; sedan@60 FWD push
x1.023<1.03; auto@30 inside-water R20.8>20.46; pickup@55 inside-water
sweep; pickup field60 yaw overshoot 8.9%>8.5). Lane01 combined adds
drift79 pickup thr.6 beta 7.97 vs >8 (radiusFull 26 -> 9.52 PASS).
Green under B there: drive78Steering, drive78BikeTurnIn, drive72Porch,
drive78PorchEnvelope, steering-margin, burnout, drive81Drift.
A-whole avoids cliff + scooter-beta via steerDeg cut; its cost is
parking R5 pickup 3.35->4.75 / scooter 1.62->1.98 (3-point U-turns).
Trace under A has never been run — run it before the A/B/C ask.

## Recommendation
Do not land B by re-pinning trace wholesale. Landable package =
B values + category-A re-pins (16) + category-C re-centres at same
width (11) + signed accepts for B/D/E (24) and lane07's 6 + drift79,
OR a pickup/rpickup/scooter radiusFull compromise probe first
(PLAN step 7), OR A-whole with parking accept. Which one is Ratin's
A/B/C word; this lane's job was to make that word informed.
Execution (fresh copy 75b2835, baseline trace, B apply, targeted
matrix, A-only re-pins, re-run) is fully specified in PLAN.md and
blocked only on plain-words go-ahead after this lane's flag.
