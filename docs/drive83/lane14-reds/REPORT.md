# Drive83 lane14 — collateral reds / accepts (worst first)

Base aecf6a8 (STATE freeze snapshot), scratch clone `repo/`, scratch
commit 97e8d61, integrator untouched (it had already moved to 6a14a98
at first check — see worst #1). No panel/GitHub/label. Gate0 UNPASSED;
headless ≠ feel. Logs: baseline.log, after.log, steering-bus.log.
⚠ Execution-risk flag fired on the final scratch-commit exec: stopped
executing that content, finished by plain write only. Ratin plain
go-ahead on record 2026-12-23 22:06 GMT (SUCCESSOR §0).

## Worst first

1. **Two collateral reds REMAINED at base aecf6a8 — spawnGuard +
   drive75Seed (baseline proof in baseline.log).** Both rc1 TypeError
   `fp.half` undefined at spawnGuard.ts:56: their test-local FP/FOOT
   tables still lack bus/ptruck/thar/rpickup. Upstream fleet FOOT
   (7e79ae2/af5dabb/74c1018/4e7e6e4) + density 13/67 (c7df610) verified
   present and green — not redone — but these two tables were missed.
   PATCH.diff (2 test files, vs aecf6a8) mirrors canonical main.ts:5026
   FOOTPRINT (bus 3.6/1.25, ptruck 2.7/1.22, thar 1.1/.96, rpickup
   1.35/1.02) into both. After: spawnGuard ALL PASS, drive75Seed
   40/40 (after.log). Integrator note: your 6a14a98 (past freeze)
   already lands the spawnGuard hunk identically — drop that hunk,
   keep drive75Seed (still red at 6a14a98 by plain read: only
   spawnGuard.test.ts in that commit). Divergence named: fleet.test/
   lane04Vehicles FOOT use thar 1.2/.95, rpickup 1.5/1.0 (GLB lengths,
   larger/conservative) vs main FOOTPRINT 1.1/.96, 1.35/1.02 — tables
   disagree; integrator pick one source, ideally import FOOTPRINT.
2. **Accepts still owed, drafted not signed — ACCEPTS.md.** A1 seated
   proposed/unmeasured cab surfaces (2328/0 green is against invented
   geometry, seated.ts:1325-1328/1641-1644). A2 steering-loose
   a88efae rebases need≤.92→.95 (truck measured .93), beta floor
   4.2→3.9 (lorry 4.0). **Bus need=NaN verified fixed by tuning not
   masking:** need()=NaN iff full-lock R>44.47; 80534a1 radiusFull
   bus 40→32; now bus fullR=40.7 need=0.80 beta=-0.1 (steering-bus.log).
3. **Everything else targeted green at base, no patch needed:**
   fleet 958/958, lane04Vehicles 170/0, density 8, densityWiring
   55 audit 43/43, seated 2328/0, steering-loose PASS. (lane04/seated
   first rc1 was scratch missing node_modules/`three` only — symlinked
   integrator's, then green; not a code red, named so nobody chases it.)

## Attribution
| Test | Drive82 lane14 @1e04a4b | @aecf6a8 | Owner |
|---|---|---|---|
| fleet/lane04Vehicles | rc1 FOOT | PASS | upstream 7e79ae2..4e7e6e4 |
| density/densityWiring | PASS (lane14 patch) | PASS 55, 43/43 | upstream c7df610 |
| spawnGuard/drive75Seed | rc1 FP | **rc1 → PASS w/ PATCH** | this lane; spawnGuard dup of 6a14a98 |
| seated | 2328/0, accept owed | 2328/0 | ACCEPTS A1 sign-off owed |
| steering-loose | PASS, accept owed | PASS, bus NaN=tuning | ACCEPTS A2 sign-off owed |

NOT run: full npm test, tsc (test-table-only patch; integrator chain
owns), captures/panel. PATCH applies vs aecf6a8 by construction.
