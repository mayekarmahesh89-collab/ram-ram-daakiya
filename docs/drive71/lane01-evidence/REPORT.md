# Drive71 lane01-evidence — #64 + #5 proven .5→1 (boundary-crossing)

Scratch only (`drive71/lane01-evidence/rebuild/`, copy of base
`3063467` Drive70). Shared repo/panel NOT edited (HEAD moved to
`ac19bd4` during the lane by another integrator commit touching only
`tools/regression-guard.test.mjs` — no overlap with this patch).
No purchases/push/multiplayer. Opus 5.5 NOT run. Gate0 UNPASSED;
headless ≠ feel/FPS/sound/touch. Source spec: drive70/lane14 §A.
No gameplay code changed: tools + tests + package.json wiring only.

## #64 — one canonical surface model, now actually audited

Before: `tools/surface-gate.mjs` = 4 regexes, skipped tests, blind to
the second tables that already existed. After: full audit gate.

- Scans 87 non-test `src/**/*.ts` files (all but canonical
  `world/height.ts`), comments stripped.
- Canonical asserts: height.ts exports `SURFACES` (14/14 kinds),
  `FIELD_RECTS`, `TRACKS`, `CROP_STATES`, `surfaceAt`.
- Positive consumer asserts: `main.ts` imports `surfaceAt` from
  `world/height` and feeds it to the sim (`setWheelSurfaces`/
  `setSurface`); `testLoop.ts` imports `surfaceAt`; `minimap.ts` +
  `trees.ts` import `FIELD_RECTS` from height (no mirror).
- Bans outside height.ts, whatever the table is named: second
  `surfaceAt`/classifier; any `*SURF*` declaration; mirrored
  `FIELD_RECTS`/`CROP_STATES`/`TRACKS`; ANY table keyed by ≥3
  canonical surface kinds (physics fields grip/roll/drag/mu inside =
  outright fail, presentation must be allowlisted); numeric grip+roll
  rows; drag/mu tables; re-derived `{x,z,w,d}` rect lists (≥3, or any
  `*RECT*` list); ellipse-distance fallback (old regex kept).
- 9 pre-existing second tables SEEN and allowlisted with reasons
  (exact file+name; stale allowlist entry fails the gate):
  tyreScratch `SURFACE` (audio voice, tarmac/dirt/mud), seats
  `CHARPAI_SURFACE` (scalar seat height), seated `DRIVER_SURFACES` +
  `PASSENGER_SURFACES` (measured contact heights), stepAudio
  `FOOTSTEPS`, minimap `TRACK_STYLE`, skidMarks `MARK_STYLES`,
  testLoop `TINT` (all presentation keyed BY canonical kind),
  vehicles `OFFROAD` (per-vehicle drag/mu multiplier on canonical
  grip/roll). One numeric grip/roll row allowlisted: vehicles.ts
  default init {1,0,.12}=pucca, overwritten per-tyre from surfaceAt.
- Self-test `tools/surface-gate.test.mjs` (wired in `npm test`):
  8 planted mirrors caught (renamed grip/roll table, bare `SURFACE`
  table, second surfaceAt, mirrored FIELD_RECTS, renamed rect list,
  unallowlisted kind-keyed table, drag/mu table, ellipse fallback);
  allowlist exactness (same table at wrong file fails); end-to-end
  gate process exits 1 on a planted-mirror copy of the tree. The
  self-test caught a real hole on first run (bare `SURFACE` slipped
  the name regex) — fixed, now 12/12 ok.
- Archived audit: `surface-audit.json` (87 scanned, 14 kinds,
  9 allowlisted, 0 errors).

Coverage: 4 regexes / 0 second tables seen → 87 files, 9/9 second
tables seen+reasoned, 8/8 planted mirrors caught. **#64 proven
.5→1.**

## #5 — material census covers every shipped GLB + seated vehicle

Before: 6/17 GLBs (hero + 5 NPCs), seated rows 6/9 (Digiboy
sedan/lorry/bike missing), 37 rows. After:

- `VEHICLES` 9/9 (+sedan, lorry, bike); hero seated rows 9/9.
- `ASSETS` table = all 17 GLBs (6 people, 9 vehicles, dakghar,
  house-a); directory-vs-table completeness assert both ways — a new
  GLB in `public/assets` without a row, or a row without a file,
  fails the build. Same white-risk law for vehicles/buildings
  (`shipped` row each). 51 rows total, zero white-risk.
- Surfaced real finding, thresholds NOT weakened: pickup.glb has 355
  white verts (3.37%) — its three lamp lenses (`front_lights`,
  `headlights`, `reverse_lights`, base 0.80000001) previously
  uncensused. Handled as named per-material exemptions
  (`PALE_EXEMPTIONS`, file+material+reason: runtime emissive lamp
  treatment in assets.ts); exempt verts counted+printed, stale
  exemption fails. No other GLB has white verts; dakghar 5.6% pale
  verts stays a visible WARN (lime plaster/flat paint vertex colours).
- `--json` now carries coverage + per-asset sha256; archived
  `census.json` (17/17, seated 9/9, 51 rows, 0 errors, 1 warn).
- Self-test `tools/material-census.test.mjs` (wired in `npm test`):
  17/17, seated 9/9, 51 rows, sha256 present, exemption counted,
  planted uncensused GLB fails, missing sedan.glb fails. 8/8 ok.

Coverage: 6/17 GLBs → 17/17; seated 6/9 → 9/9; rows 37 → 51.
**#5 proven .5→1.**

## Verification

- `node tools/surface-gate.mjs` PASS; `surface-gate.test.mjs` PASS
  (12 ok); `material-census.mjs` PASS (51 rows); 
  `material-census.test.mjs` PASS (8 ok).
- Full `npm test`: FAILS BEFORE reaching this lane's gates, on a
  pre-existing break: `src/sim/trace.test.ts` (3rd in chain) exits 1
  with GATE0 TRACE FAIL 3 (Drive17 yaw-cliff field 7.9>8.5 bound
  line, Drive19 shake amplitude, Drive19 pull-out 18.61m/s).
  Verified identical 3 FAILs running trace.test.ts on the unpatched
  base repo — this patch touches no src/ file and cannot cause it.
  Logs: `npm-test.log`, `base-trace.log`. Integrator note: until
  trace is fixed, the whole chain (incl. these gates) does not run
  end-to-end via `npm test`; both gates+tests pass standalone above.
- `PATCH.diff` (549 lines, 5 files: package.json 1-line wiring,
  tools/surface-gate.mjs, tools/material-census.mjs, +2 new tests)
  verified: `git apply` clean on pristine base copy, result
  byte-identical to scratch.

## Recount effect (if integrated as-is)

#64 +.5 and #5 +.5 proven → proven 24.5→25.5/64 = 38%→40%, built
unchanged 33/64 = 52%, gates 0/8, Gate0 still unpassed. First
headline movement since Drive62, per lane14. Integrator: apply
PATCH.diff at repo root (`a/rebuild/...` paths); both new tests are
already wired into the `npm test` chain next to their gates.
