# Drive73 Lane01 — Greybox Physics Spike: Custom Core v2 vs Rapier+Custom Tyre

Date: 2026-12-23. Base: scratch commit `aac9c27` (Drive72 integrator, read-only
reference; **no panel/GitHub/integrator edits made**). Plan: Drive72 lane01
`PLAN.md` Phase 2 / Gate72-B. Trigger: Ratin rejected Drive70 driving, wants
highly realistic physics. **Claude Opus 5.5 has NOT run** — the Rapier-vs-custom
call below is a recommendation with numbers, not a ratified decision.

## Verdict first

**Both candidates drive the same.** That is the spike's main finding: once the
tyre/drivetrain layer is real (per-wheel kappa + alpha, combined slip, load
transfer, engine→gear→wheel-omega), launch/brake/crawl/off-road numbers agree
between custom planar and Rapier rigid-body to within a few percent on
sedan/pickup/tractor. The choice is therefore NOT about driving feel — it is
about (a) contacts/pitch/roll/airborne/porch/wall, which only Rapier does, vs
(b) 4.34 MB bundle cost + ~4x step cost + WASM/CSP risk, which only custom
avoids.

**Recommendation: Rapier rigid bodies + our tyre layer, IF the 4.34 MB inline
cost fits the panel budget with headroom and CSP allows WASM instantiation in
the actual panel artifact.** Ratin's worst Drive70 items (tractor rear tyres
vs porch/walls, jumping, vehicle-vs-building penetration) are contact
problems a planar core cannot represent at all — measured below, not asserted.
If bundle/CSP fails, custom core v2 is a credible fallback for driving feel,
with porch/wall/airborne staying faked. Either way the tyre/drivetrain layer
built here is the shared asset; no work is wasted.

## What was built (this directory, scratch only)

- `src/tyre.mjs` — shared tyre: kappa=(ωR−vx)/max(|vx|,1.5), alpha, Pacejka-lite
  pure slip, friction-ellipse combined-slip cap, load-sensitive mu,
  relaxation-length transient, soil plateau (surface Cx/Cy), camber thrust.
- `src/drivetrain.mjs` — engine torque curve → gears → final drive → open/LSD
  diff split, clutch launch, shift torque-cut, rev/speed limiter, and
  **coupled reflected engine inertia** (mass-matrix form; per-wheel Ieff was
  measured to break open-diff symmetry — one spinning wheel dragged the whole
  engine inertia).
- `src/custom.mjs` — Candidate C: planar 3-DOF + per-wheel ω + analytic load
  transfer + Ackermann. No pitch/roll/heave/contacts (by design).
- `src/rapier-vehicle.mjs` — Candidate R: Rapier 0.21.0 rigid body, gravity,
  suspension-raycast Fz per wheel, same tyre forces applied at contact points,
  same drivetrain. Rapier's own `DynamicRayCastVehicleController` is bypassed:
  it exposes only a friction-slip scalar — no kappa, combined slip, or load
  sensitivity. **Rapier does not remove the need for our tyre model.**
- `src/harness.mjs` + `src/bench.mjs` — identical scripted manoeuvres both
  cores; `results/results.json` is the source of every number below.
- `greybox.html` (21.8 KB, zero-fetch) — drivable strip, custom core inlined,
  tarmac→crop→mud→kachcha, per-wheel kappa/alpha/Fz HUD. Keys W/S/A/D,
  Space handbrake, 1–4 vehicle, R reset. Syntax-checked; **not browser-driven
  by this lane** (no live browser in subagent) — Ratin/integrator must drive it.
- `src/proof-rapier.mjs` — zero-fetch proof + bundle accounting (below).

Tyre unit checks: peak Fx at kappa=0.147, Fx,peak=1.00·mu·Fz; friction-ellipse
utilisation ≤1.000 over 20k random (kappa,alpha,Fz); combined slip costs 27.6%
of Fx at alpha=8°; mu 1.07 at half load → 0.86 at double load.

## Measurable table (240 Hz, full-input launch/brake, PI-held circles)

Targets = PLAN §3. R = rear-axle radius vx/yawRate. R@30/R@50 are sweep-best
steady circles with actual held speed shown (speed droops under scrub; sweep
granularity makes these ±10%, lat-g is the comparable quantity).

| Vehicle | Metric (target) | Custom v2 | Rapier+tyre |
|---|---|---|---|
| Sedan | 0–40 ≤3.6 s / 0–60 ≤6.8 | **3.60 / 5.70** | 3.66 / 5.80 |
| | top 132 km/h | 132 | 132 |
| | brake 60→0 ≤16 m | **15.6** | 16.0 |
| | R crawl ≤3.6 m | **3.40** | **3.41** |
| | R@30 ≤8 / R@50 ≤15 | 11.0@31 (0.69g) / 16.9@44 (0.91g) | 9.4@31 (0.79g) / 22.4@47 (0.78g) |
| | crop top ≥55 / 0–30 ≤6 | **67 / 4.06** | **67 / 4.15** |
| | mud top (15 s) | 27 | 27 |
| Pickup | 0–40 ≤3.4 / 0–60 ≤6.2 | **3.29 / 5.28** | **3.33 / 5.36** |
| | top 160 (D2) | 160 | 160 |
| | brake 60→0 ≤17 m | 17.2 | 17.6 |
| | R crawl ≤3.8 m | **3.71** | **3.72** |
| | R@30 ≤9 / R@50 ≤16 | 12.4@31 (0.61g) / 21.4@48 (0.87g) | 8.0@27 (0.73g) / 24.4@49 (0.77g) |
| | crop top ≥70 / 0–30 ≤5 | **72 / 3.98** | **72 / 4.06** |
| | mud top (15 s) | 30 | 30 |
| Bike | 0–40 ≤3.2 / 0–60 ≤6.0 | **3.14 / 4.57** | 3.53 / 4.97 |
| | top 96 | 96 | 96 |
| | brake 60→0 ≤17 m | **16.5** | **16.9** |
| | R crawl ≤2.0 m | **1.52** | **1.44** |
| | R@30 ≤5 / R@50 ≤10 | 9.0@31 (0.82g) / 27.5@51 (0.78g) | 6.1@33 (1.25g*) / no clean circle |
| | crop top ≥45 / 0–30 ≤5.5 | 41 / **3.75** | 42 / **4.34** |
| | mud top (15 s) | 20 (no 25 km/h) | 20 (no 25 km/h) |
| Tractor | 0–25 ≤8 s / top 34 | **4.42 / 34** | **4.50 / 34** |
| | brake 34→0 ≤14 m | **10.9** | **11.3** |
| | R crawl ≤3.4 m | **2.01** | **2.01** |
| | R@30 ≤7 | 5.3@26 (0.80g, beta −19°) | 9.3@30 (0.70g) |
| | crop top ≥28 / 0–25 ≤9 | **34 / 4.80** | **34 / 4.90** |
| | mud top (15 s) | 33 | 33 |

\* Bike Rapier R@30 lat-g 1.25 with beta 19° is a lean-constraint artefact,
not grip — do not quote it as capability. Bike is the weakest Rapier case
(launch wheelspin 3.5 s vs custom 0.8 s, rear Fz under launch too low, no
clean R@50 circle, donut fails both cores: yaw 0.58 custom / bike just
accelerates in Rapier). Bike needs its own pass either way (rider lean/
countersteer model, not a chassis swap).

Hierarchy (PLAN §3 law): custom 0–40 bike 3.14 < pickup 3.29 < sedan 3.60 ✓;
Rapier pickup 3.33 < bike 3.53 < sedan 3.66 ✗ (bike spin). Braking order
sedan < bike < pickup ✓ both. Crop order pickup 72 > sedan 67 > bike 41
(PLAN wants bike > sedan) ✗ both — sedan crop top is sinkage-model-limited,
not traction; calibrate sinkage per surface with Ratin's field feel.

### PLAN §3 target flaw (must fix before Gate72-C)

R@30 and R@50 targets are mostly **below the friction limit**: R_min=v²/(mu·g)
is 7.1 m at 30 km/h and 19.6 m at 50 km/h at mu=1.0. Bike R@30 ≤5 needs
1.42g; sedan R@50 ≤15 needs 1.31g. No physics core can hit them on tarmac.
Measured lat-g at the limit is 0.78–0.91g (load-sensitive mu), so honest
targets: R@30 ≤9.5 m, R@50 ≤24 m, or specify R at a lat-g cap. Crawl radii
pass only because max steer was raised (sedan 38°, pickup 40°, bike 42°,
tractor 48°) — pickup R≤3.8 is geometrically impossible at 34° lock
(R_min=4.6 m); village-scaled lock is a design decision for Ratin.

### Drift / donut / countersteer — NOT proven, worst flaw

Donut (full lock + throttle; sedan handbrake): pickup yaw 1.17/1.18 rad/s
R≈3.8/4.7 m ✓ both; tractor 1.63/1.53 R≈2.3/2.7 (too easy — diff lock +
low gear, check feel); sedan handbrake 1.07/1.04 R≈3.5/3.7 ✓; bike fails.
Countersteer recovery (kachcha, handbrake-induced, PLAN target ≤0.7 s):
custom spins to beta 83–86°, recovers 1.7–2.4 s ✗; Rapier barely drifts
(beta peak 3–10°, "recovery" 0.1–0.8 s is not the same manoeuvre) ✗.
The induction is not comparable across cores and neither proves the Gate0
countersteer contract. This needs a proper drift-state test with a driver
model, on the winning core, before any feel claim.

## Capability tests (Rapier only; custom planar cannot represent)

- **Wall**: sedan 31.7 km/h into wall — max penetration **0.31 mm**, stopped.
- **Porch step 0.18 m**: sedan and tractor climb it, pitch 5.4°/7.5°, no
  wall-stop. (Suspension raycast vs analytic height fn here; in game this
  must be collider-registry raycast — integration work, not free.)
- **Drop 0.8 m** (pickup): lands, max Fz/wheel 23.7 kN (4.9× static —
  harsh, damper tuning), settles 0.51 s, body Y returns to CG height.
- Custom: wall/porch/drop/airborne/landing = not representable. Any custom
  route keeps faking exactly the items Ratin flagged (porch rear tyres,
  jumping, penetration).

## Rapier feasibility: zero-fetch + bundle (measured)

`@dimforge/rapier3d-compat@0.21.0`, Apache-2.0. Proof (`npm run proof`):
global `fetch` sabotaged to throw+count, then `init()` + world step —
**fetchCalls=0**. Generated single-file `results/rapier-inline-proof.html`
(whole rapier.mjs embedded, 0 external refs) executed in Node vm with fetch
sabotaged — init+step OK, fetchCalls=0. The compat build inlines WASM as
base64 (4.11 MB of the file); exported `init()` decodes bytes directly.

| Item | Raw | Gzip | Brotli(q5) |
|---|---|---|---|
| rapier.mjs (compat) | 4,340,292 B | 1,645,573 B | 1,414,919 B |
| inline proof HTML | 4,338,552 B | 1,645,257 B | 1,414,280 B |
| wasm binary alone | 3,082,103 B | — | — |

Inline cost = **37.6% of the 11 MiB panel budget** before the game itself.
Integrator must state current bundle size/headroom — if headroom < ~4.4 MB
raw, Rapier does not fit and custom wins by default. Tree-shaking cannot
shrink the WASM monolith. **Not proven**: panel/browser CSP
(`wasm-unsafe-eval` for instantiate-from-bytes), panel load time, Chrome
perf. Those need the actual panel artifact — outside this lane's permissions.

Perf (this VM, noisy, order-of-magnitude): custom ~25–45 µs/vehicle-step,
Rapier ~90–170 µs at 240 Hz, one vehicle, minimal colliders. At 120 Hz ×
9 vehicles ≈ 27–49 ms CPU/s custom vs 97–184 ms/s Rapier, before village
colliders/props. Rapier at 120 Hz with a real collider registry must be
profiled in Chrome; 240 Hz Rapier for the fleet is probably unaffordable.
Custom stability: pickup t60 (steer 0.2) 6.02 s @60 Hz (wrong), 7.79 @120,
7.74 @240, 7.73 @480 — **120 Hz minimum, 240 Hz for wheel states**; 60 Hz
physics is measurably inaccurate. Custom is deterministic (repeat hash equal);
Rapier locally deterministic per upstream docs, cross-platform only in the
`-deterministic` build (not tested).

## Known modelling debts (both cores, do not hide)

1. Top speeds are ECU limiters per PLAN §3, not power/drag equilibrium
   (except tractor gearing). Labelled in `vehicles.mjs`.
2. ABS is a kappa-threshold brake modulator; min kappa −1.0 sedan/bike means
   wheels still lock at low speed/end of stop. Tractor has no ABS (by design).
3. Pickup launch wheelspin kappa≈5.4–5.7 for 1.5 s at full throttle — real
   burnout behaviour, but Ratin may want traction control / clutch feather;
   driver model, not core, decides.
4. Rapier bike: body-frame lean constraint each step (Rapier
   `enabledRotations` locks world axes — measured capsize after 90° yaw);
   tyre force at half CG height for bike only (full contact-height scrub
   nose-dives it to rear-lift). Cars at contact height so load transfer
   obeys moment balance (front share under braking 0.79–0.84 Rapier vs
   0.75–0.77 custom).
5. Suspension is spring/damper raycast vs height fn; no bump stops, no
   anti-roll bars, no steering trail/self-aligning torque, no tyre
   temperature/wear, no aero lift. Greybox-grade, calibrated to targets,
   not to a real vehicle dataset.
6. Surfaces are 4 parameter sets (mu/crr/sink/Cx/Cy). Canal water stall/
   escape, rutting, and crop-row effects from the current game are NOT in
   this spike — regression matrix must be ported before migration (PLAN §5
   Phase 3 warning stands).

## Decision needed from Ratin / Opus (Opus 5.5 NOT run)

1. Rapier (contacts solved, +4.34 MB, CSP/perf proof in panel required) vs
   custom v2 (zero bundle cost, porch/wall/airborne stay faked)?
2. Corrected R@30/R@50 targets (friction-limit argument above) and
   village-scaled steering lock acceptance?
3. Bike: dedicated lean/countersteer pass on winning core — accept as
   separate lane?

Next step if Rapier: integrator checks bundle headroom, panel CSP WASM test
with `results/rapier-inline-proof.html` pattern, Chrome perf with village
collider count, then Gate72-C slice (pickup/sedan/bike/tractor behind flag,
old core A/B). If custom: same slice, plus explicit porch/wall/airborne
fake-it plan with penetration probe.
