# Drive76 haveli courtyard Phase 2 — REPORT (scratch only)

Plan first: `PLAN.md`. Base Drive75 `f62b966`, scratch clone `repo/`,
commit `9da2b3e`, patch `PATCH.diff` (3 files: new
`rebuild/src/world/haveli2.ts` + `haveli2.test.ts`, package.json test
chain +1). No downloads, no panel, no GitHub. Opus 5.5 NOT run.
Gate0 UNPASSED until Ratin drives real Chrome.

## Worst first / residuals

1. **Courtyard is NOT built in the game.** Prototype is a parametric
   spec + clearance gates, deliberately unwired: wiring demolishes
   the existing back wall/roof slab across the future courtyard and
   moves testLoop colliders, HAVELI_ROOM camera clamp, insideHaveli
   animal predicate, registry footprint and back ladder together
   (PLAN §6 checklist). Half-wiring would break the shipped hall.
2. Veranda 1.2m is single-file (two heroes cannot pass); passing
   bays = courtyard/door alcoves. Named in plan + test.
3. West/east alleys created by expansion are already loaded
   (cows/lorry west, buffalo/goats/auto/sedan east) — D4 decision.
4. No pixels: nothing visual changed, so no screenshot claimed.
   Feel/FPS/sound/camera-in-courtyard unverified until wired+driven.

## What the prototype proves (26/26 PASS)

- Option B north compound 16x13 (world x[-10,6] z[28.5,41.5]),
  courtyard 7x6 open sky, deorhi/baithak/store, 4 side rooms,
  2 back rooms, dog-leg stairs (18 risers x .1728, tread .28,
  flight 1.30, headroom under flight2 at entry 2.76 >= 2.1),
  gallery slab+railing, upper mirror rooms. Spec emits 169 merged
  boxes / 2,028 tris in exact shipped rusty palette (+0 draws).
- Corrections to Drive74 plan: courtyard 7.0 not 8.0 (side rooms
  2.95 not 2.15 cells); stair door moved to west-veranda L leg
  (Drive74 door opened into side room); arch lintel 2.8 for rider.
- Character r.35 route darwaza->deorhi->arch->courtyard->veranda->
  stair door->flight1 sampled .05m penetration-free; every door
  hero-clear; car r.95 wedges at all 13 doors.
- Horse capsule (.78/.40): straight darwaza->courtyard, turn sweep
  2.36 fits courtyard, tether (2.8,-4.8) clear; rooms/stairs
  blocked by threshold law (doors 1.0 > capsule .80).
- Option A in-footprint quantified: open strip 1.97m < horse sweep
  2.36 — hall with rooms, no true courtyard.
- Congestion audit scripted at f62b966: no PROP_SPOTS/buildings in
  north strip; no animal home (incl spares) inside compound;
  neighbours measured (cow homes 2m/1m from west wall, lorry
  (-14,31), sedan (8,26) NE, auto (9,41), buffalo (8,38)).

## Verification

- haveli2.test.ts 26 PASS rc0; tsc --noEmit clean; dead-code gate
  PASS (222 files). Regression: houseEnter 447/0 rc0, animals
  293 PASS rc0. Full npm test NOT run (unwired spec + test-chain
  addition only; integrator runs full chain at wiring).

## Decisions for Ratin (PLAN §7)

D1 north expansion B vs in-footprint A (rec B) · D2 parametric-ours
vs Mint shell (rec ours) · D3 horse courtyard tether vs blocked at
darwaza (rec courtyard only; D3b bike threshold) · D4 re-home west
cows vs grazing alley (rec re-home) · D5 upper front attic vs
gallery cut (rec attic).
