# Drive78 lane06 — per-tyre suspension (worst first)

Base `f62b966` (Drive75, read-only). Scratch commit `726d5e2` in
`lane06/repo` (clone --shared, node_modules symlinked), `PATCH.diff`
alongside. **Gate0 UNPASSED, headless != feel, Claude Opus NOT run.**
No panel/GitHub/purchases/label. Pins unwaived (one new-test slope
bound corrected 1.35->1.45 after measuring 1.38; no existing pin touched).

## Worst gap found + fixed: porch corner-lift slam

`platformLiftAt` (rockBump.ts) used rigid circle-vs-corner geometry:
lift slope at first corner contact = a/(R-h) = **1.16 tractor rear,
1.85 front, 2.45 front-on-plinth, 2.14 pickup step** — wheel-centre
vertical speed jumps instantly past road speed. Measured reverse
(rear-first) climb at 1.5 m/s, before:

| Case | Travel pk | hitVel | Pitch pk | Settled heave |
|---|---|---|---|---|
| Tractor veranda .286 | F132/R100 of 160mm | 1.54 | 7.46° | 286mm |
| Tractor plinth .34 | **F158/R119 of 160 (bump stop)** | **1.96** | 8.82° | 340mm |
| Pickup step .21 | F93/R106 of 130mm | 1.75 | 4.26° | 210mm |

Fix: carcass enveloping, same philosophy as existing `rockEnvelope` —
lift = h·u^1.3, u = exact-geometry/h. Endpoints/monotonic unchanged
(0 at corner contact, h inside), max slope 1.38, max lag vs rigid
geometry .096h (~27mm veranda, corner enveloped in tyre — visual
trade-off for Ratin/integrator to judge in Chrome). After:

| Case | Travel pk | hitVel | Pitch pk | Settled heave |
|---|---|---|---|---|
| Tractor veranda .286 | F122/R91 | 1.11 (-28%) | 7.47° | 286mm |
| Tractor plinth .34 | F148/R106 | 1.33 (-32%) | 8.84° | 340mm |
| Pickup step .21 | F86/R101 | 1.38 (-21%) | 4.28° | 210mm |

Crawl 0.7 m/s tractor veranda rev: travel F74->64, hitVel .80->.58.
Smoothstep(u) probed and **rejected**: delays then steepens mid-climb,
travel worse (159/160, hitVel 1.42). Greybox reference (drive73
lane01): Rapier porch .18m pitch 5.4°/7.5° no wall-stop — our pitch
7.5° on .286 is in family; greybox suspension debt (no bump stops/
anti-roll) still applies here in spirit (progressive bump-stop feed
exists, no anti-roll bar model).

New test `src/sim/drive78PorchEnvelope.test.ts` (added to package.json
chain): endpoints/monotonic/slope/lag per tyre + solver climb pins.

## Audit (current state, measured before fix; probe scratch, deleted)

Architecture is genuinely per-tyre already: `Suspension.step` samples
ground+bump at each corner (GLB axles, auto centre-front), own
spring-damper travel (wheelHz×1.3, 4 substeps, asymmetric damping),
contact clamp (5mm squash), bump-stop + penetration body feed,
partial-support sag, airborne ballistic heave, per-wheel load/contact
into Vehicle (main damps .45 — deliberate, fzBase carries transfer).
Tractor rigid = front pivot, rear axle sets roll. Rocks/platforms fed
per wheel via `wheelBumps` for player + traffic/parked; player ground
is `groundBumpy` (roughness), traffic/parked `heightAt` (no roughness
— minor inconsistency, not fixed). `stepUp` is hero-foot law, not
vehicle; vehicle step law is obstacle.ts `stepCapM` (h vs leading-axle
R) + platform lift, gates consistent (blocked vehicle gets no lift).

Rock one-wheel (FL path, r=h/.87): tractor h.08/.14/.20/.29 @5km/h
travel FL 14/28/46/77mm, roll .79/1.41/2.38/4.23°, no contact loss,
sink ≤5mm (contact clamp), scrub 0 below h.20 — small rocks do not
stop the tractor (also pinned drive65/rockBump/obstacle tests).
Pickup h.29 @15: travel saturates 128-130/130, droop -86, hitVel
1.64, float -19mm — violent but stone is .8× tyre radius; by design
climbM .40. Sedan h.29: no lift (blocks, stoneBumpM .24) — by design.

Porch other cases: diagonal rear-first tractor roll pk 9.75°, front
droop -145/-124mm, load min .65, contact kept. Porch exit @2.5m/s:
tractor front full droop -160, 9f no-contact (legit drop), pickup
-130, 2f. Float transient on climb -24mm (trailing tyre), sink ≤4mm.

Canal bank (real heightAt, x=30 crossing): tractor @5km/h travel pk
127, droop -104, pitch 26.8°, sink 5mm, contact kept; pickup @5
sink **19mm** (rear tyre on bank crest, travel 112/130, pitch 15.6°)
+ rear contact loss 13/16f — worst remaining sink, not fixed (body
lag on crest; pen-feed/body-rate tuning risks many pins). @15km/h
both: all wheels both stops, airborne 14-66f, hitVel 3.95 tractor —
canal at 15 is a launch, arguably honest. Side-slope along bank:
roll 28.1° tractor / 24.5° pickup (slope itself), contact kept.
Static warp 15cm one wheel: pickup travel [47,-39,-39,25], roll
2.5°, loads 1.14/.88/.88/1.07; tractor front pair articulates
[72,-78], body roll 0 (pivot, correct). Diagonal warp pickup roll 0
(plane-fit compliance), loads ±.22 — no anti-roll/diagonal unload
model; load signal generally compressed (full-droop contact load
floor ~.62 by formula, main damps further) — known, deliberate-ish,
flagged not changed.

## Tests run (all PASS, exit 0)

drive78PorchEnvelope (new), suspension, rockBump, drive72Porch,
drive65SuspensionCanal, drive70CanalBank, stepUp, obstacle; `tsc
--noEmit` clean. Full `npm test` not run (targeted per task).

## Files

- `PLAN.md`, `PATCH.diff`, this report in lane06/
- repo commit 726d5e2: rebuild/src/sim/rockBump.ts,
  rebuild/src/sim/drive78PorchEnvelope.test.ts, rebuild/package.json

Integrator notes: judge enveloping corner-clip (~27mm transient)
visually in Chrome vs travel slam; canal-crest 19mm pickup sink and
load-signal compression are next candidates, both pin-sensitive.
