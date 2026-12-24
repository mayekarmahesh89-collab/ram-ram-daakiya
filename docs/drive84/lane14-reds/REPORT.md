# Drive84 lane14 — reds drive75Seed hunk + accepts (worst first)
Base e85e8da, own dir drive84/lane14-reds/, scratch repo/ detached
e85e8da (cloned from drive83 lane14 objects; da179 integrator tree
untouched). No panel/GitHub/label/full npm. Gate0 UNPASSED.

## Worst first
1. **Accepts A1/A2 still UNSIGNED** (ACCEPTS.md refreshed at e85e8da,
   signature-ready). Lane cannot self-sign: integrator signs A1+A2,
   Ratin signs A1 after Chrome seated verdict. A1 seated 2328/0 is
   against proposed/unmeasured cab surfaces; A2 steering-loose PASS
   with need<=.95 (truck .93), beta floor>=3.9 (lorry 4.0), bus
   need=0.80 (NaN closed by 80534a1 tuning, not masking).
2. **Integrator dirty tree may already carry this hunk**: da179 dirty
   files at 23:36 included drive75Seed.test (dirty5 at 23:38). At
   freeze integrator must check: identical hunk landed -> drop
   PATCH.diff; otherwise apply PATCH (apply-check OK vs clean e85e8da).
3. **Footprint tables still diverge** (named, not fixed in-lane):
   fleet/lane04Vehicles thar 1.2/.95, rpickup 1.5/1.0 (GLB lengths)
   vs main.ts:5027 FOOTPRINT thar 1.1/.96, rpickup 1.35/1.02.
   Integrator pick one source, ideally import FOOTPRINT.

## Done
- PATCH.diff: ONLY drive75Seed hunk (1 file, +3/-1, blob 053350e->
  c605d53, same as drive83 lane14 hunk). SpawnGuard hunk DROPPED:
  upstream 6a14a98 already lands identical values (bus 3.6/1.25,
  ptruck 2.7/1.22, thar 1.1/.96, rpickup 1.35/1.02).
- Baseline e85e8da (baseline.log): drive75Seed rc1 TypeError fp.half
  at spawnGuard.ts:56; spawnGuard ALL PASS rc0 (upstream fix proven);
  steering-loose PASS rc0.
- After (after.log): drive75Seed 40/40 PASS, spawnGuard ALL PASS,
  seated 2328/0, steering-loose PASS (bus need=0.80) — all rc0.
  seated used node_modules symlink via drive83 lane14 (three only).
- NOT run: full npm test, tsc, captures/panel (integrator chain owns).
