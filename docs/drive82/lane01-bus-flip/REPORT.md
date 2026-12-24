# Drive82 lane01 — bus drift counter-hold flip

Gate0 UNPASSED until Ratin drives real Chrome; headless != feel.
No panel/GitHub/label. Integrator tree untouched.

## Worst first

1. **Execution-risk flag stopped this lane's execution — no after
   numbers exist.** At ~23:05 GMT the scratch-clone step failed an
   execution-risk check. Per task/SUCCESSOR §0 I stopped that
   content, did not bypass, and continued plain-read only. The
   clone in `lane01-bus-flip/repo/` is quarantined: do not run,
   apply, build, test, or git inside it; respawn/integrator should
   discard it and re-clone fresh after the flag is cleared by
   parent/Ratin. Consequently: `PATCH.diff` is a hand-written
   CANDIDATE from plain-read source — NOT applied, NOT probe-run,
   NOT test-run. `probe.ts` is written and ready but NOT run.
   Bus drift is NOT fixed or verified by this lane. Do not claim
   otherwise to Ratin; do not integrate the candidate blind.
2. **Bus counter-hold flip (before, lane05 measured; after NOT
   MEASURED).** Launch-to-50, W+A+Space 1.2s, then sustained
   counter + W + Space: beta +11.8 -> +3.4@2s -> **-10.2@5s**,
   yaw -43deg/s (opposite drift by ~3s); partial counter -.45
   flips too. Every other drift class sustains same-sign beta
   (ptruck 44->38kmh beta +9.5). Catch-release clean (dh2s -3deg),
   stop 1.90s, onset betaPk 11.9deg — only the sustained hold flips.
   Acceptance (probe.ts §1): bus beta same sign @5s at full AND
   -.45 counter, bleed >1.5kmh/5s, controls unchanged-or-better.
3. **Base drift: lane05 PATCH no longer applies to integrator
   HEAD.** Integrator committed HEAD at lane start was `a88efae`
   (tree also dirty in `rebuild/src/sim/vehicles.ts` — not taken,
   not touched). Apply-check of drive81 lane05 PATCH against
   a88efae failed: `main-glue.test.ts:549` and `vehicles.ts:283`
   hunks. So the flip's base (df7a861 + lane05 = lane05 scratch
   `5e26e8a`) and the integrator tree have diverged in exactly the
   files this lane touches. Integrator/lane18 must reconcile
   lane05 onto the frozen base first; lane01 PATCH.diff is stated
   vs df7a861+lane05 and must be re-checked after that reconcile.
4. **Into-steer crawl pirouette — parked, not patched.** Before
   (lane05): W+A+Space held 8s, sedan dh 432deg, late yaw 72deg/s
   at 14kmh (own W+S donut 47deg/s); pickup/rpickup/thar
   ~60-62deg/s; speed bleeds 50->14-16. Plain-read suspects:
   donut delta cap `dBase .25rad` at vx<4.5m/s (vehicles.ts
   ~5005) is wheelbase-blind (scooter got .17 in Drive32 w69 for
   the same reason), and the wDyn donut exemption (.9) keeps
   dynamic yaw at crawl. Tightening dBase touches every burnout
   donut gate (drive81Drift donut >300deg/12s) and w27b-family
   pins — needs the probe run this lane could not do. probe.ts
   §2 measures it; tune only with before/after in hand.
5. **Lorry/truck counter bleed weakest — candidate only.** Before
   (lane05): lorry 1.8, truck 2.7 km/h/5s (pickup 5.1, sedan 9.7,
   thar 0.6->2.0 after scrub 1.8->2.1; thar scrub 2.45 flipped
   the hold). Candidate: lorry scrub .55->.75, truck 1.0->1.15
   (thar-precedent-sized steps). Risk: overshoot flips the hold
   like thar 2.45 — probe.ts §1 lorry/truck rows are the gate.

## Plain-read diagnosis (bus)

Counter cap (vehicles.ts ~4925): `capTgt = (.934 + capSlope*(|steer|-.45))
* (capK*|beta| + capQ*beta^2 + .008) * looseHoldK * (1+catchEff)`.
Bus at beta 11.8deg (.206rad): cap = .934*(.30*.206+.60*.042+.008)
= **5.1deg** road wheel. Delta demand at full counter (~26deg
counterCeil x blend .9) far exceeds cap, so cap binds at full and
at -.45; counterFloor (.60) is not the binding term. Front slip
alpha_f ~ beta + a*r/vx + |delta| ~ 17deg+, past the 7-9deg
Pacejka peak; front moment (a=2.89m arm) vs rear moment (b=2.49m,
rearDrop .72) — front wins, yaw unwinds through zero, beta flips.
Lane05 evidence points the direction: truck-like capK/capQ
(.40/.85, BIGGER cap) was worse and reverted; rearDrop .72 kept
(delays flip); blend/neutralK no change. The table's own flip
precedent is capSlope<0 (scooter -.20, bike -.15: "full counter
aimed the wheels along velocity, alpha_f vanished and the slide
flipped... balance angle must not grow with input magnitude") —
bus capSlope is 0. Candidate therefore shrinks the cap:
capK .30->.22, capQ .60->.35, capSlope 0->-.18, counterFloor
.60->.45 => cap ~3.3deg full counter, ~3.7deg at -.45 (beta
11.8deg). Named risk: too-small cap under-counters and beta
grows into a spin instead — that is exactly what probe.ts §1
distinguishes (beta sign AND magnitude @5s). If candidate
overshoots, bisect capK .22<->.30 before touching scrub/wall.

## Before / after probe table

| probe | before (lane05) | after |
|---|---|---|
| bus full counter beta @2s/@5s | +3.4 / **-10.2**, yaw -43/s | NOT MEASURED (flag) |
| bus counter -.45 beta @5s | flips (sign -) | NOT MEASURED |
| bus onset betaPk / catch dh2s / stop | 11.9deg / -3deg / 1.90s | NOT MEASURED |
| ptruck counter-hold | 44->38kmh, beta +9.5 | NOT MEASURED |
| lorry / truck bleed km/h/5s | 1.8 / 2.7, beta +13.0/+13.1 | NOT MEASURED |
| sedan into-steer 8s dh / late yaw | 432deg / 72deg/s @14kmh | NOT MEASURED (parked) |

## Tests

None run in this lane (flag). Candidate patch un-excludes bus in
drive81Drift counter-hold loop so the fix has a failing-first
gate. Respawn run list: probe.ts before/after; drive81Drift,
drift79, gtaControls, burnout, tyreScratch, main-glue targeted;
full npm/tsc stays integrator chain. No trace pin rebased here;
if probe moves w27b/w05-family pins, list for explicit accept.

## Resume (exact, for respawn/integrator)

1. Clear/confirm execution-risk flag with parent/Ratin; discard
   quarantined `lane01-bus-flip/repo/`, fresh scratch only.
2. Reconcile lane05 PATCH onto frozen integrator base (worst #3),
   state that hash; re-check lane01 PATCH.diff against it.
3. Run probe.ts on base (before), apply candidate, run again
   (after); fill table above; bisect capK if beta spins/flips.
4. Targeted tests above; scratch commit; update this REPORT.
   No panel/GitHub/label in lane.
