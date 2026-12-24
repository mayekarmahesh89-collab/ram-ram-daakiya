# Drive82 lane15 — suspension audit: REPORT (worst first)

2026-12-23 ~23:10 GMT. Own dir only: PLAN.md, PATCH.diff, REPORT.md.
No panel/GitHub/label, no suspension retune. Gate0 UNPASSED until
Ratin drives real Chrome; headless/plain-read != feel/FPS/sound.
Execution-risk flag fired on this lane's exec clone listing: after
that, plain-read only — no git/build/test/run in any clone, so
nothing below was executed by this lane and no test is claimed green.

## Worst first

1. **2b040708 landed state is still unknown, and it is idle.**
   SUCCESSOR/STATE: pre-existing suspension lane 2b040708 idle ~47m
   at 22:53, ~55m at 23:01; parent owns nudging/closing it. No
   report/patch dir for 2b040708 exists under drive79/80/81/82
   (plain-read listings); drive81 lane06 explicitly did not
   duplicate it ("lane 2b040708 / 79/R owns it"). So its last
   report/patch cannot be established from disk — only that
   whatever it was doing has not landed as a named artifact.
   Integrator/parent must get its landed state from the agent
   itself before anyone retunes suspension. This lane did not.
2. **Proven red pin in the integrator tree (PATCH.diff fixes it).**
   laneR + kept-assets DID land in `drive79/integrator/repo`:
   suspension.ts carries SUSP_PROFILES + signatures for all 13
   vehicles (bus/ptruck/thar/rpickup added, comment "Drive79
   kept-assets"), SPECS signatures match the signature table
   exactly for all 13 (plain-read vehicles.ts vs suspension.ts),
   and package.json chain includes drive79Suspension.test.ts.
   But that test still asserts `all 9 profiles distinct` /
   `size === 9` while IDS = 13 and all 13 profiles differ — it
   fails by arithmetic on the current tree, so the integrator's
   ONE full npm test will hit a suspension FAIL that is neither
   a physics regression nor any Drive81/82 lane's fault. It is
   not in drive81's pre-existing-reds list (seated/densityWiring/
   steering-loose) — add it. PATCH.diff (test-only, no tune):
   pin becomes `size === IDS.length`. Not apply-checked/run
   (flag, above); context lines copied verbatim, integrator
   apply-checks at freeze. If 2b040708 already carries this fix,
   drop this patch — do not apply twice.
3. **New-fleet per-tyre envelope is only half pinned.** In
   drive79Suspension.test.ts the porch-rear, bridge-ramp, breaker
   and signature checks loop all 13 IDS, but rock per-tyre
   independence is pinned only for pickup/truck/sedan/lorry/auto
   (+tractor pivot) and dive/roll orderings name only the old 9.
   bus/ptruck/thar/rpickup rock independence and dive/roll
   ordering are unpinned. Analytic settle from profile gains
   (pitchK/rollK, caps not hit): dive @-6 bus 3.44deg, ptruck
   3.37, thar 2.92, rpickup 2.58 (truck 3.27, pickup 2.89);
   roll @.5g bus 3.29, ptruck 3.15, thar 2.72, rpickup 2.35
   (lorry 3.15, pickup 2.95, sedan 2.06). Ordering reads sane
   (heavy leaf dive/roll most, rpickup firmer than Tacoma,
   thar soft) but bus rolling more than lorry is a feel call
   for Ratin, and none of it is probe-measured. Not patched:
   adding pins I cannot run (flag) risks a new red; owner =
   2b040708/integrator with a probe run, thresholds from
   measured values, not invented.
4. **Known envelope limits unchanged (78/06 + laneR residuals).**
   Canal-crest pickup rear sink 19mm + contact loss (body lag;
   pen-feed tuning pin-sensitive, not fixed); load signal is a
   compressed feedback trim (full-droop floor ~.62, main damps
   .45), diagonal warp roll 0 (no anti-roll model); traffic/
   parked sample heightAt without roughness (player groundBumpy);
   profile resolution is signature-implicit (main passes no id —
   pinned by test, cleaner id pass deferred); two-wheelers get
   roll=0 from suspension (lean is caller's); porch heave ~143mm
   for all is veranda geometry. Settle ~2.4-2.7s across fleet
   (laneR probe) — wallow length is 2b/Ratin territory, not
   re-tuned here.

## Envelope vs Ratin verdicts (what is actually in the tree)

- Per-tyre individual suspension over rocks: genuinely per-corner
  (own spring-damper, GLB-axle sampling, auto centre-front,
  contact clamp 5mm, bump-stop + penetration body feed, sag,
  airborne ballistic). laneR rock FL .09 @5m/s: struck corner
  67-107mm, opposite 1-6mm, tractor body roll 0.05deg (pivot),
  sedan 0.80 < lorry 0.87. 78/06 enveloping fix (lift h*u^1.3)
  cut porch-climb hitVel 21-32%, travel off the bump stop.
- Small rocks not walls: 78/06 tractor h.08-.20 scrub 0, travel
  graded 14/28/46mm; drive81 lane06 fixed inverted stone scrub
  (monotonic now) and probed rock field all 13 — nothing walls,
  tractor retains 93.9-99.6% coast. That patch is lane06's,
  not yet integrated per drive81 order; suspension side needs
  nothing for it.
- Porch rear mount: laneR settled rear-on-.286 all contact,
  pitch 4.79 pickup .. 11.30 cycle, rear travel in per-axle
  spec; lane06: rear MOUNT tractor/truck/pickup/rpickup/bus/
  ptruck/thar, nose-first blocks pickup/truck/rpickup (as Ratin
  described), light gaadi kerb-block (tyre-radius law, ramp is
  honest route), bus/ptruck/thar nose-first mount = open design
  call (lane11 of Drive82 / Ratin), not a suspension defect.
- Per-vehicle feel exactly right: laneR profiles landed (dive
  tractor 1.24 .. scooter/truck 3.27, roll tractor 1.26 ..
  auto 3.87 @.5g, breaker heave pickup/truck 11mm .. cycle
  70mm, nobody launches). Pickup = Drive75 baseline exactly,
  so B32 pickup pins untouched by construction. Whether it
  FEELS right per vehicle is Ratin's Chrome drive only.

## Tests

None run by this lane (execution-risk flag; plain-read only).
laneR's own targeted PASS list and 78/06 PASS list stand as
recorded in their REPORTs; full npm test/tsc still owed by
integrator chain, now with item 2 above added to expected reds
until PATCH.diff (or 2b040708's equivalent) lands.

## Integrator / parent actions

1. Parent: close out 2b040708 — get its landed state/report;
   idle ~55m+ with no artifact on disk is the failure mode
   SUCCESSOR §6 names. Resume-not-restart from laneR landed
   state above; do not re-tune from base.
2. Integrator at freeze: apply-check PATCH.diff (or drop if
   2b040708 already fixed the pin), add drive79Suspension to
   pre-existing-reds until then.
3. Whoever runs probes next (low load, flag cleared): pin
   bus/ptruck/thar/rpickup rock independence + dive/roll
   ordering from measured values (item 3); Ratin Chrome check
   bus roll/dive, thar/rpickup breaker+rock, porch rear mount
   per vehicle, canal crest.
