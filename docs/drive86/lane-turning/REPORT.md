# Drive86 lane TURNING — B (radiusFull) re-verified vs 1d63808, ready-to-integrate
Gate0 UNPASSED until Ratin drives real Chrome; headless != feel/FPS/sound.
NOT applied to panel. No panel/GitHub/label/full-npm. Clone --shared of
drive85/integrator/repo HEAD 1d63808 -> drive86/lane-turning/repo.
B was NOT in Drive85 (parked pending Ratin A/B/C); this lane re-verifies
the parked package against the new HEAD so the decision is on current code.

## Worst first
1. **B does not fix the bike.** Ratin: "bike/sedan turning radius not
   great". Sedan improves a lot (below); bike radiusFull 30 and cycle 25
   are untouched by B, bike R@40 stays 16.5m. If bike radius is the
   complaint, B alone will disappoint — needs its own probe/accept.
2. **B is not pin-clean and never was**: trace FAIL 35 + 7 non-trace
   fails remain after the category-A re-pins in the patch. Landing B
   means Ratin/integrator explicitly accepting (or re-centring) those
   42, not just applying PATCH.diff. List below, none hidden.
3. **Gain-up side effects are real in the harnesses**: binary A/D cruise
   leaves road (4.63m > 4m half), Drive22 delayed-human curve error up
   (meanAbs 1.98–2.91m, inside-biased), tap heading up (4.16deg). Same
   taps now turn more — that is the requested tighter radius, but it is
   also twitchier keyboard placement. Only Ratin in Chrome can judge
   which side of that trade he feels.
4. Pickup lat identity breaks: full-lock lat@40 0.74g (cap .70),
   lat@66/70 0.91g. Tighter radius bought with lateral load; sedan
   R@40 lat 0.86g. No grip was added.

## Rebase verification (75b2835 -> 1d63808)
5 commits since patch base. Of the 5 patched files only vehicles.ts
changed upstream, and only at line ~1367 (canal revArmed light-class
exemption) — far from SPECS. Test files unchanged. Drive85
PATCH-B-radiusFull-A-repins.diff `git apply --check` clean on 1d63808,
applied with zero hand-merge. Asserted: vehicles.ts diff = 11 lines,
each differing ONLY in radiusFull number; steerDeg byte-unchanged.
PATCH.diff (this dir, 5 files, 29+/29-, vs 1d63808) re-checked
`git apply --check` clean against pristine integrator repo, untouched.

## Radius before -> after (probe-radius.ts, steady full-lock tarmac,
## speed pinned 360 steps; logs/probe-before.log, probe-after.log)
vehicle radiusFull | R@30 | R@40 | R@40 half-lock
pickup  31->22 | 14.4->11.9 (-17%) | 21.9->16.9 (-23%) | 35.8->27.0 (-25%)
sedan   26->17 | 12.4->10.0 (-19%) | 18.6->14.6 (-22%) | 30.2->21.3 (-29%)
rpickup 31->20 | 14.3->11.2 (-22%) | 21.3->15.5 (-27%) | 35.1->24.4 (-30%)
thar    36->26 | 15.3->12.3 (-20%) | 23.7->18.1 (-24%) | 39.3->29.9 (-24%)
truck   28->21 | 14.9->12.5 (-16%) | 22.1->18.5 (-16%) | 35.9->28.3 (-21%)
lorry   27->20 | 13.2->11.3 (-14%) | 20.9->17.8 (-15%) | 33.5->26.2 (-22%)
tractor 20->16 | 16.5->14.2 (-14%) | (max 34)          | -
auto    29->24 | 13.1->12.0 (-8%)  | 22.3->20.4 (-9%)  | 35.1->30.1 (-14%)
scooter 25->18 | 10.8->9.9 (-8%)   | 18.9->17.8 (-6%)  | 28.1->21.8 (-22%)
bus     32->30 | 20.5->19.7 (-4%)  | 28.0->26.8 (-4%)  | 45.3->43.1 (-5%)
ptruck  30->28 | 17.4->16.6 (-5%)  | 25.0->23.8 (-5%)  | 40.4->38.2 (-5%)
bike    30 kept| 10.6->10.6 (0%)   | 16.5->16.5 (0%)   | 27.5->27.5 (0%)
cycle   25 kept| 13.5->13.5 (0%)   | -                 | -
Parking/U-turn R@10 ~kept (pickup 4.5->4.2, sedan 4.0->3.8,
scooter 2.3->2.2, bus 10.3->10.2) — steerDeg untouched, that is B's point.
Half-lock tightening (-14..-30%) is larger than full-lock: partial-lock
grading is where B will be felt most on normal curves (full-lock running
wide was Ratin's complaint; needed lock for a given curve drops).

## Targeted traces (logs/base-*.log vs logs/B-*.log, sequential)
Baseline 1d63808: trace PASS rc0; steering-lock/power/loose/margin,
curvePhysics, drift79, drive81Drift, drive78Steering,
drive78BikeTurnIn, burnout ALL PASS.
Under B (+A re-pins in patch): steering-lock PASS, steering-margin
PASS, drive81Drift PASS, drive78Steering PASS, drive78BikeTurnIn PASS,
burnout PASS; steering-power FAIL 1, steering-loose FAIL 1,
curvePhysics FAIL 4, drift79 FAIL 1, trace FAIL 35.
Trace fail-list is byte-identical to Drive85 logs-B-repin (diff empty):
the 5 Drive85 commits introduced no new turning reds and fixed none.

## Remaining reds — decision list, NOT re-pinned here (42)
Trace 35 (logs/B-trace-fails.txt): binary cruise off-road 4.63>4 (1);
drift bleed 33.1/33 vs 36/34 floors (2); partial-lock grading
R53@50 / 41-53-74 (2, intended direction); lat caps .74/.91/.910 x4
lines; tap/analog calibration bands (11: tap heading 4.16, short-tap
peaks, tapper max2.76/mean1.99, duty bands, analog R49.5/R46.7, yaw
fractions .352/.789/.978, sensitivity spread 7.5 borderline);
Drive22 human curve/slalom/lane-change (9); field60 yaw cliff 8.9>8.5;
scooter twitch progression; rpickup shelf step 54%/5kmh (R60=24.5 ->
R66=37.7, real shelf not pin artefact); B28 half/full 1.43<1.6;
w69 beta@.3 3.3<3.5.
Non-trace 7: sedan@60 FWD push x1.023<1.03; field60 yaw 8.9>8.5 (dup);
curvePhysics pickup gali cliff x1.28>1.20, scooter held@16 beta7.2 vs
6.6+-.5, auto@30 inside-water R20.8>20.46, pickup@55 water sweep;
drift79 pickup thr.6 beta 8.0 vs >8 marginal.

## A / B / C evidence for Ratin/integrator
A (whole, steerDeg cut + radiusFull): avoids B's gali cliff and scooter
beta (drive84 lane07, base aecf6a8 — NOT re-verified vs 1d63808, no A
patch in this lane, trace under A has never been run). Cost: parking
R5 pickup 3.35->4.75m, scooter 1.62->1.98m = 3-point U-turns in galis.
B (this patch, radiusFull only): table above; U-turns kept; cost = the
42 reds above, of which 11 tap/analog are pure re-centres at same width,
2 partial-lock are the intended change, rest are accepts-or-tune.
C (neither): current panel radii stand — sedan R@40 18.6m, pickup
21.9m, full-lock runs wide as Ratin complained; trace green.
Recommendation: B is the only option verified ready on current HEAD,
and it directly answers sedan/pickup/thar/rpickup radius (-22..-27%
@40) with parking kept. Land B only with the 42 named (11 re-centre +
2 intended re-pin + 29 accepts, or pickup/rpickup/scooter compromise
probe 24/26, 22/24, 20 first). If gali cliff / scooter beta accepts are
refused, that is the A case — but A needs its own rebase + first trace
run before it can be chosen on evidence. Either way bike radius needs a
separate decision; neither A nor B as specified touches it.
Integrator: apply PATCH.diff only on Ratin's word; then ONE full npm
is arbiter (not run here, RAM/targeted only).
