# Drive70 lane04 — steering/drift/braking (Gate0 core)

Scratch only; shared repo/panel untouched. Base HEAD `efeb533`
(`git archive`). Deliverables: `PATCH.diff` (apply-verified on a
fresh archive, byte-identical result), this report, modified
tree in `rebuild/`, probes in `probe/`. Drive68 lane06 was
already integrated (pucca curve margin holds); Drive69 lane03
left loose-surface probes unfinished — this lane finished them.

## Player-envelope proof (before, HEAD efeb533)

Tightest curve R44.5 m, pinned speed, W held, analog need-lock:

- **Pucca OK** (Drive68): need ≤.61 lock cruise50, ≤.74 curve-top.
- **Loose broken**: kachcha cruise50 need-lock >1.0 (full lock
  runs wide) for scooter R44.8 / auto 45.1 / truck 45.2 /
  lorry 44.8 / bike 46.1; patri R53.6–59.7; crop R63–99.
  Smoking gun: holding W ran *wider than coast* (truck kachcha
  coast R38.6 → W 45.2, patri 44.7 → 53.6; bike 40.1 → 46.1,
  51.3 → 59.6) at lat only .43–.45g of .54–.66 muCap,
  alphaF −3.2…−5.6° (peak 7–9°) — delta-starved, not grip-capped.
  Cause: Drive64/68 power-on allowance gate
  `smooth01(.65,.9,effFront)` (eff=grip^1.3: kachcha .77,
  patri .68) plus ×effFront boost scaling collapsed the
  allowance exactly where the rear friction ellipse eats most.
- **Drift**: space+lock 1.2 s at cruise builds beta peak
  5.5–11.7° (cycle/tractor ~1.5–1.8°, correctly near-none);
  counter-steer+W recovers |beta|<5 in ≤0.37 s, no spin;
  power-drift holds beta ~12–13° sustained. No defect found
  worth a risky change; bands now gated.
- **Braking** (S, cruise→0, pucca): pickup 13.4 m/.73g,
  sedan 13.6/.72, scooter 15.0/.65, bike 14.9/.66, truck
  18.7/.53, lorry 19.4/.51, auto 23.4/.42, tractor 15.0/.30
  (@34), cycle 10.2/.39 (@32); Shift ~10% shorter; kachcha/
  patri longer for grip-limited classes (auto/tractor/cycle
  brake-force-limited, surface-flat — plausible, banded).
  Trail-brake S+lock: beta ≤7.3°, no spin.

## Fix (one site: `driveSat`/`driveBoost`, `src/sim/vehicles.ts`)

Gate `smooth01(.65,.9,effFront)` → `smooth01(.40,.70,effFront)`;
boost share ×`(1+1.2(1−effFront))` offsetting the ×effFront
shrink. Pucca (eff=1) bit-identical; sedan FWD identity,
cycle/tractor (speed gate), coast, drift/handbrake untouched.
Stronger share (2.2) measured marginal (cap binds, alphaF→6.6°)
and rejected.

## After (cruise50, W, full lock)

| surface | before | after |
|---|---|---|
| kachcha worst five | R44.8–46.1, need >1.0 | R41.9–43.4, need ≤.90, kb duty ≤.93 |
| patri worst five | R53.6–59.7 | R50.1–52.8 (still brake-for-curve at 50 on canal bank — banded, not hidden) |
| kharanja | need ≤.71 | need ≤.71, full R ≤37.7 |
| pucca | — | bit-identical spots (truck R32.7, bike R31.0) |

Beta ≤1.8°, alphaF ≤6.4°, zero widening steps steer .3–1 at
cruise/cruise+12 on pucca/kharanja/kachcha/patri/crop,
kachcha entry excursion ≤1.7 m (roadHalf 4.0).

## Tests

New `src/sim/steering-loose.test.ts` (wired into `package.json`
after steering-margin; trivial conflict possible if another
lane edits the test chain — keep both): kachcha need/fullR/
W-coast ratio/monotonicity per vehicle, patri bands, pucca
spots, drift build/recover/no-spin, braking bands + ordering.
**STEERING-LOOSE PASS.**
Regression PASS: steering-margin, steering-lock, steering-power,
curvePhysics, burnout, brakeTeach, brakeFadeGears, recovery
(79/79). Full `npm test` not run (no node_modules in scratch;
integrator should run it — trace in particular).

Headless numbers only — Gate0 UNPASSED until Ratin drives in
real Chrome. Opus 5.5 not run.
