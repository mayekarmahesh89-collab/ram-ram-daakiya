# Drive71 lane16 — quests/NPC (whole-gameplay loop)

Base: `3063467` (patch also `git apply --check` clean on integrator HEAD
`ac19bd4`, which only touched regression-guard). Gate0 UNPASSED.
Opus 5.5 NOT run. Local only, scratch PATCH+REPORT only.

## Audit (quest/dialogue/save/economy/NPC routine)

Read missions.ts (par/pay/quote/settle), reputation.ts, save.ts,
dialogue.ts, diary, and main.ts mission/dialogue/NPC-loop/save wiring.
Economy chain (quote == settle, late taper, Shor band, streak/Izzat)
and save storage (future-save latch, multi-tab takeover, legacy
migration) are already heavily audited and tested — no new blocker
found there. Two live bugs in the NPC/dialogue/save seam:

## Worst blocker: Amro stranded displaced — delivery soft-lock risk

Home-return in main.ts was `homeDist > 4 || (/Ramphal|Banwari/ &&
homeDist > .8)`. Tau/Seth (station NPCs) return past 0.8m;
Ramesh/Sunita stroll. **Amro** (Drive29 w10, the far Peepal mission
target, station NPC, no stroll) was missing from the regex, so she
only returned past 4m.

Measured (faithful idle-loop sim: seekVelocity + approachVelocity at
NPC_HOME_SPEED/NPC_ACCEL_HOME, integrate, idle damp .25^dt, 30s):

| displaced | old law | new law |
|---|---|---|
| 1.2m | never (stays 1.2m) | home ≤0.8m in 0.93s |
| 2.0m | never | 1.92s |
| 3.9m | never | 4.03s |
| 4.1m | strands at 3.69m | 4.27s |

A dodge (0.8s sustained), knock/stagger, or helper-push easily
displaces her 1–4m. Behind the Peepal house wall that is a quest
soft-lock: talk is LOS-gated (`losBlocked` in nearNpc) and she idles
there forever until the player shoves/knocks her again.

Fix: pure `homeReturnThreshold(name)` in `world/npcGait.ts` — station
cast (incl. Amro, unknown/transient) 0.8m; strollers Ramesh/Sunita
keep 4m so home-return never fights a stroll target inside their
radius (3.4/2.4m). Main wires `homeDist > homeReturnThreshold(n.name)`.
Tau/Seth/Ramesh/Sunita behaviour unchanged; Dadi still pinned/seated.

## Second bug: grass-carrier dialogue not saved

`saveNow` wrote `talked: npcs.slice(0, 6)` (mission cast only), while
restore loops all npcs. Kamla/Rajbala/Balwan (carriers, indices 6–8,
stable — hijack drivers append after and are culled) replayed their
intro lines every reload, against the Drive25 W27 intent. Fix:
`npcs.slice(0, 6 + carriers.length)`. Old saves (length 6) restore
unchanged; carrier entries simply start persisting.

## Files

- `rebuild/src/world/npcGait.ts` — `homeReturnThreshold` + rationale.
- `rebuild/src/main.ts` — import/wire threshold; talked slice.
- `rebuild/src/world/npcGait.test.ts` — thresholds, stroll-radius
  guard, displaced-Amro sim (new returns, old never).
- `rebuild/src/main-glue.test.ts` — wiring guards for both fixes.

## Tests (all run in worktree at 3063467 + patch)

- `npcGait.test.ts` — B6 TRACE PASS incl. 4 new Drive71 checks
  (2m home 1.92s, 3.9m home 4.03s, old law Infinity).
- `main-glue.test.ts` — 127 checks ok (was 125).
- `missions.test.ts` ALL PASS · `reputation.test.ts` ALL PASS ·
  `save.test.ts` 16 PASS · `dialogue.test.ts` 162 PASS ·
  `diary.test.ts` 6 PASS · `entities.test.ts` ALL PASS.
- `dead-code-gate.mjs` PASS (208 files).
- `tsc --noEmit` (base node_modules): only pre-existing errors in
  `drive70Speed.test.ts`, `drive70TapPedal.test.ts`,
  `horseRide.test.ts` — none in lane16 files.
- Not run: full `npm test`, browser/Chrome feel (Gate0 is Ratin's drive).

## Remaining queue (not fixed, by severity)

1. Rupees have one sink (Seth chai ₹20, free at Izzat 25); balance
   otherwise only accumulates — economy needs a real spend decision
   (design call, not a bug fix).
2. Chai dialogue offers ₹20 chai even when rupees < 20 and izzat < 25;
   refusal only lands after hero accepts (minor dialogue honesty).
3. NPC routine is thin outside carriers: only Ramesh/Sunita stroll,
   Tau/Seth/Amro are station idles (stationIdle beats aside).
