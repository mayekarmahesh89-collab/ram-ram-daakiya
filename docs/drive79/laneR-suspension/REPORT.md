# Drive79 laneR — per-vehicle suspension: REPORT

Base Drive75 f62b966. Scratch only:
hidden_files/drive79/laneR-suspension/{PATCH.diff,REPORT.md,probe.ts,
probe-before.txt,probe-after.txt,repo/}. No panel/GitHub/base edits.
Gate0 UNPASSED until Ratin drives real Chrome; headless != feel.
Read INTEGRATION-PLAN + laneK/N/F: K=obstacle porch/baad, N=stone
law/colour, F=testLoop bridge abutments — none touches
suspension.ts. This patch touches suspension.ts + props71.test +
package.json test chain only; no vehicles.ts/main.ts, so no
conflict with accel cluster (A/L/M/78-02/04) or visual lanes
(E/H/O). package.json: apply with --exclude and hand-merge chain
per plan §3/§5, adding drive79Suspension once.

## Audit (probe-before.txt)
Only suspHz/suspTravel/wheelHz differed per vehicle. Damper zeta
(.55/.45/.65), body/attitude zeta (.5/.65), dive gain
(.0084·soft), roll gain (.100·soft·trackK), slope compliance
(.85), bump-stop onset (.8), ground-velocity shove and load-
transfer trim (.025/.12) were one-size formulas. Measured:
scooter and bike dived identically 2.36deg @-6 m/s2, sedan
2.76 ~ pickup 2.89, lorry rolled 3.89deg @.5g (7.8deg/g), auto
corner load split only ~1.19/.81 rear, every vehicle settled
rear-on-porch at heave exactly 143mm, cycle breaker heave 68mm
vs pickup 11mm with the same damper law.

## Fix (PATCH.diff, 4 files)
1. `src/sim/suspension.ts`: `SUSP_PROFILES` — one identity per
   vehicle: wheel damper zeta comp/rebound/falling-edge, heave
   and pitch/roll damping, pitchK/rollK + caps (rad per m/s2 /
   per g), slope compliance, bump-stop onset, ground-velocity
   shove scale (mass), load-transfer trim gains (~cgH/wheelbase,
   cgH/track), body-rate factor, front/rear travel split
   (travF/travR, applied per corner in travel clamp/contact/
   bump/penetration/loads). Character: tractor rigid/heavy, dead
   damping, 112/184mm travel, almost no dive/roll; truck laden
   leaf, slow wallow, strong dive, tall roll; lorry rolls more
   than truck; pickup/Tacoma = Drive75 baseline exactly; sedan
   firmest car, best damped; auto tippy, rear pair carries load
   split; scooter twitchy fork-dive/underdamped vs bike longer
   travel/controlled at the same hz; cycle tyre-flex, big load
   transfer, little body pitch. Profile resolves from the
   existing main.ts construction signature (hz/travel/track/
   rigid/centreFront — all 9 unique) with optional explicit id
   param on constructor/reset; unknown signature falls back to
   pickup baseline. New test pins every SPECS signature to its
   own profile so a spec retune fails loudly.
2. New `src/sim/drive79Suspension.test.ts` (44 checks) + package
   chain entry: signature resolution, all profiles distinct,
   dive/squat/roll orderings, load transfer, breaker grading,
   per-tyre rock independence (laneN .09 stone band), porch
   rear contact/travel (laneK .286 veranda), bridge ramp
   following (laneF .045 deck).
3. `props71.test.ts`: travel-within-spec cap is now per-axle
   (lorry rear 140mm = 130×1.08).

## Numbers (probe-after.txt vs before)
Dive @-6: tractor 1.24, cycle 1.72, sedan 2.34, bike 2.75,
pickup 2.89 (unchanged), auto 2.92, lorry 3.09, scooter 3.27,
truck 3.27 deg (was scooter=bike 2.36, sedan 2.76).
Squat @+3: tractor -0.62 … scooter/truck -1.63.
Roll @.5g: tractor 1.26, sedan 2.06, pickup 2.95, truck 3.01
(Drive59 >=3 pin kept), lorry 3.15 (was 3.89), auto 3.87 deg;
auto rear load split 1.23/.77 (was ~1.19/.81).
Dive load F/R: sedan 1.29/.70 (least car), cycle 1.38/.62,
scooter 1.42/.61, lorry 1.43/.66, tractor 1.29/.75.
Breaker .085 @30 pkHeave: pickup/truck 11, lorry 12, tractor
13, sedan 16, auto 21, bike 28, scooter 50, cycle 70mm — graded
by mass/travel, nobody launches (an early tune launched cycle
198mm; gvK/damping retuned, patch float back inside the
suspension.test 30mm gate: cycle 26, tractor 28, scooter 29).
Rock FL .09 @5m/s: struck corner 67–107mm travel, opposite
1–6mm, tractor body roll 0.05deg (front pivot), sedan roll
0.80 < lorry 0.87. Porch rear .286 settled: all contact, pitch
4.79 pickup … 11.30 cycle, rear travel inside per-axle spec.
Bridge ramp @30: pkHeave 47–50mm (deck 45), pkPitch <=0.74deg.

## Tests (scratch, node --experimental-strip-types)
PASS: drive79Suspension (44), suspension, drive65SuspensionCanal,
drive72Porch, rockBump, obstacle, props70, props71, truckTorque.
NOT RUN: full npm test, tsc (no node_modules in scratch),
trace/curvePhysics (timed out >60s on this VM, no FAIL seen;
pickup profile is numerically the Drive75 baseline, so B32
pickup pins should be untouched — integrator confirms).
Integrator: apply on f62b966 (verified git apply --check),
hand-merge package chain, run full npm test + tsc, then Ratin
brakes/corners/breaker/rock/porch/bridge per vehicle in real
Chrome — feel/FPS/sound unverified until then.

## Residual / honest limits
- Signature-derived profile is exact for current SPECS but
  implicit; passing id from main.ts (6 call sites) is cleaner
  long-term — deferred to avoid main.ts conflicts this drive.
- Two-wheelers still get roll=0 from suspension (lean is the
  caller's); their distinction is dive/damper/travel/load.
- Porch heave still ~143mm for all: that is veranda geometry,
  not suspension; pitch/travel/contact now differ per vehicle.
- Load signal remains a feedback trim (Drive12), not a second
  full transfer; Vehicle.step fzBase unchanged.
