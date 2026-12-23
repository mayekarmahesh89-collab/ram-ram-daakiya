# Drive70 lane11 — seating sweep (scratch only)

Base: `rebuild/` via `git archive efeb533` from
`hidden_files/drive35/integrator/repo` into scratch only; shared
repo/panel untouched. Gate0 UNPASSED; headless != feel; Opus 5.5
NOT run. Deliverables: `PATCH.diff` (repo-root paths, apply-verified
on pristine efeb533 extract, new test re-run there 63 PASS), this
report.

## Instance sweep (counts by name)

- Player: 1 instance, all 9 types switchable (cycle, scooter,
  tractor, auto, pickup, truck, sedan, lorry, bike) — driver
  sockets/palm law/reach already gated (seated 1628 PASS); entry
  seat/lean/grip mirrors re-checked aligned incl. sedan (efeb533).
  Exit (animated doorstep + fast bail), enter parked, hijack,
  1-9 switch all re-attach via `attachSeated`/`startEntry`;
  hero visible seated in chase/close/top, hidden only hood/driver
  by design (views.ts gate). No new defect found on player paths.
- Parked seed: 9 instances, 1 each of cycle/scooter/auto/tractor/
  pickup/truck/sedan/lorry/bike, all dressed via the 8
  `spawnVehicleMesh` sites (Drive68). Empty = correct.
- Traffic: 4 concurrent, initial sedan+bike+tractor+lorry,
  replacements rotate all 9 (truck, cycle, auto, scooter, pickup,
  sedan, bike, lorry, tractor).
- Passenger proof: 12 seats across 9 vehicles, reach/surface gates
  clean, unchanged.

## Worst defect fixed: traffic drivers had no arms or legs

`occupantGeometry()` was one shared torso+head capsule for every
traffic instance: hands never on the wheel/handlebars, no legs to
pedals/pegs/floorboard. Worst on open bike/tractor (both in the
initial traffic loop, silhouette fully exposed); in cabs the
missing arms read through the Drive68-cleared glass.

Fix (`seated.ts`, `main.ts`): `occupantGeometry(id)` bakes
per-vehicle limbs into the same single merged mesh (cached, 9
geometries, still 1 draw/instance): two-segment arms shoulder ->
hand sphere centred exactly on the SEAT gripL/gripR sockets,
two-segment legs hip -> ankle sphere at footL/footR + 9cm, both
counter-rotated by the fit lean so the placed occupant lands on
the sockets. Crown height unchanged (local max y .845).

New gate `seatingDrive70.test.ts` (63 PASS, wired into npm test
after seatingDrive68): for all 9 types, placed-geometry surface
within hand/foot sphere radius of both grips and both ankles,
crown cap, cache identity. Two seated.test.ts assertions updated
(wiring guard `occupantGeometry(id)`; bbox min now legs below butt
origin, pickup -0.102).

## Tests

- seatingDrive70 63 PASS; seated 1628 PASS; seatingDrive68 63
  PASS; entryPath ALL PASS; fleet 670/670; views PASS; seats ALL
  PASS; `tsc --noEmit` clean.

## Integrator note / residuals

- Drive69 lane07's patch is NOT in efeb533 (only its sedan entry
  mirror was cherry-picked; the rest conflicts only there). Its
  occupant-limb fix overlaps this lane's — take ONE implementation;
  its other items (material-array/`windshield` glass clearing,
  merge/proxy env inheritance for white tyres, hand-vs-visual
  equivalence test) are still absent from base and NOT in this
  patch.
- Traffic steering visuals stay straight (ellipse curvature is
  only ~1-4 deg road-wheel; rotating the wheel/bar would detach
  the baked hands — hands-on-grips wins). Traffic cycle feet are
  static on the pedals (no traffic crank animation).
- Sedan driver-eye anchor x -.39 vs seat -.43 (4cm, views.ts) —
  camera lane's call, noted in Drive69 too.
- No Chrome/screenshot verification: limb proportions/silhouette
  still need the seated screenshot matrix in Ratin's Chrome,
  worst frame first. Numbers are geometry probes, not feel.
