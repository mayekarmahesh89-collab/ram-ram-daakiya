# Drive72 lane08 — TESTER worst-first, Drive70/71 whole-gameplay

Date: 2026-12-23 ~17:15 GMT. Read-only except this folder. No panel/GitHub/
integrator edits. Opus 5.5 NOT run. **Gate0 UNPASSED until Ratin drives real
Chrome. SwiftShader = framing/contact/presence only, never feel/FPS/sound/touch.**

## BLOCKED — no new captures this lane (exact reason)

The first directory listing of `hidden_files/` returned an execution-risk
security notice for that tool result: do not run/build/test/import/load its
content, do not run git/package commands inside it. That notice overrides the
task's standing-approval note for this lane, so I did **not** execute
`capture-drive70.mjs` / `capture-drive71.mjs`, the Drive70 bundle, or any
probe. I read reports/logs/manifests and eyeballed existing PNGs only
(plain viewing). Everything below is asserted state from those existing
artifacts, labelled by bundle actually shot — **nothing below is a fresh
Drive70/71 gameplay capture, and unshot items are UNPROVEN, not passed.**
A lane without that flag (or Ratin's explicit go-ahead naming the harness)
must rerun the capture; budget from history: boot 291.9–304.1s, first
screenshot CDP timeout 150s (late response 198–202s), ~50–120s/shot,
14 shots ≈ 25min wall under lane load.

## What actually exists to judge

| Label | Bundle actually shot | Frames | When (UTC) |
|---|---|---|---|
| drive70/lane13-tester | Drive67+WALKFIX (`ram-ram-gate0-drive67.html`, sha `aa88df8b…`) | 14/14, 4 FAIL checks | 2026-12-23 13:25–13:40 |
| drive71/lane13-tester | Drive69+WALKFIX (`ram-ram-gate0-drive69.html`, sha `4e360285…`) | 8/14, cron timeout stop 14:11 | 2026-12-23 14:03–14:11 |
| Drive70 bundle | `integrate-all/ram-ram-gate0-drive70.html` 5,930,022 B, built 13:58 | **never shot** | — |
| Drive71 bundle | does not exist; 16 scratch patch lanes, unintegrated | **never shot** | — |

So "Drive70/71 tested" would be false: newest pixels are Drive69, and the
6 hardest frames (run, seated truck, truck exterior, houses, haveli, canal)
were not even re-shot on Drive69.

## Ranked blockers, worst first

1. **Haveli interior / house entry — FAIL in pixels, unproven since.**
   Drive67 frame 13 (13:39:06Z): teleport (-2,38) pushed out to (-2,41.5),
   outside haveli bounds z≤40.88, hero not in frame, prompt
   `E/B — Haveli ke andar jao` over courtyard/pool. Frame 12 houses: hero
   drifted (-2,48)→(-2,53.2), absent. Drive71 lane06 trace claims 6/6 GLB
   houses enterable + dakghar/haveli gated in tests, but that patch is
   scratch/unintegrated and no interior frame exists on any bundle ≥69.
   Ratin's "can't enter houses / enter every house" is not closed by evidence.
2. **Seated hero invisible — numeric PASS, eyeball FAIL.**
   Drive67 frame 10 (13:36:20Z): seatedErr=0/contactErr=0/heroVisible=true,
   yet frame is cargo-bed wall + HUD; hero, palms, hover unjudgeable.
   Seating traces (drive70/71 lane11, 9 vehicles + 12 passenger seats) do
   not substitute for a visible seated frame. Not re-shot on Drive69.
3. **Horse/animals clay ceiling + HUD eats the subject.**
   Drive69 frame 02 (14:04:22Z, eyeballed this lane): pinned graze PASS
   camDist 4.4m, but horse is a small pinkish barrel, thin straight legs,
   red block saddle, head down, no mane/face; HUD panel+minimap+credits
   occlude ~half the 512×288 frame. Buffalo/cow/goat/dog same verdict on
   Drive67 (cropped heads, stilt/stick legs, rear views); Drive69 frames
   03–06 staging PASS, pixels not eyeballed by that lane. Fix is ready-made
   rigged assets (Quaternius decision pending Ratin); drive71 lane03 saddle
   sync was missing its `horseBodyBob` export at HEAD (test crashed) —
   scratch fix unintegrated. Riding the horse at speed: no frame at all.
4. **HUD occlusion is itself a gameplay blocker at small windows.**
   Spawn frame Drive69 01 (14:03:12Z, eyeballed): pickup chase fine,
   vehicle=pickup/onFoot=false/kmh=0 asserted, hero not visible, HUD
   top-left + minimap + credits bar ≈ half the frame. Same occlusion ruins
   every closeup. Drive71 lane15 credits fix is scratch only.
5. **Run form unjudgeable; trace debt open.**
   Drive67 frame 09: HUD reads 18 km/h, post-shot probe Walk_Loop 5.9 km/h
   (SwiftShader queue lag) — pixels and trace contradict. Drive69 run debt
   slidePct 28% / plantW [0.09,0] stands; drive70/71 walkrun patches
   (foot-teleport 205–240mm→24–35mm at stop; run-stop settle 1.97s→0.71s,
   both-feet slide still 424–480mm) are trace-only, unintegrated for 71.
   Walk itself: Walk_Loop 5.8 km/h, slidePct 8.4, plantW [1,0], cadence 112,
   identical Drive67/69 — stable trace, gait pixels weak (hero small/left,
   occluded, lens lagging).
6. **Canal stuck unproven either way.**
   Drive67 frame 14: scooter at ford spur drove out (0.61m in 1.5 sim-s,
   4.6→6.4 km/h, bogged=false, sinkage 0.026) — expected at a ford, proves
   nothing about deep-canal bogging/reverse-out. Drive70/71 canal traces
   (tractor reverse-out 15.0s→13.8s etc.) are sim probes, no frame.
7. **Whole requested route mostly has NO frame on any recent bundle:**
   spawn first minute (only static spawn-mounted, simT=5), walk bridge
   camera, jump, enter sedan / Tacoma(pickup) / bike / tractor, drive
   accel/turn/offroad/80 km/h, porch climb — none shot. Nearest evidence is
   lane traces: sedan 0–80 11.73s / top ~132, pickup 0–80 11.23s (drive70
   lane05), steering full-lock radii lorry R44.8/bike R46.1 (lane04),
   camera 37-scenario sweep tree-snap 4.37m→0.235m (drive71 lane08) —
   all headless numbers, several scratch. **80 km/h feel, bridge walk,
   jump arc, porch climb, per-vehicle entry: UNPROVEN.**
8. **Capture pipeline cost/fragility blocks verification itself.**
   Boot ~5min, CDP screenshot timeouts, attempt-1 killed by VM restart,
   attempt-2 cron-killed at 8/14. Drive71 lane13 hardened the shadow512/aa
   anchors (PATCH.diff, dry-run verified Drive61/67/69) but integrator has
   not applied it upstream per that report.

## Coverage matrix (requested → evidence)

| Requested | Evidence | Verdict |
|---|---|---|
| Spawn first minute | Drive69 01 static, simT=5, kmh=0 | presence only |
| Walk + bridge camera | walk trace PASS; bridge never shot | UNPROVEN (bridge) |
| Jump | no frame; horse jumpRefused trace only | UNPROVEN |
| Enter sedan/Tacoma/bike/tractor | seating traces 9 veh.; only truck seated frame, hero invisible | UNPROVEN in pixels |
| Drive accel/turn/offroad/80 | lane04/05 traces; no driving frame ≥69 | UNPROVEN feel |
| Porch climb | none | UNPROVEN |
| Houses/haveli | Drive67 FAIL frames; lane06 trace scratch | FAIL/unproven |
| Horse | Drive69 graze frame, clay+HUD | FAIL form; ride UNPROVEN |

## Next tester run (when execution allowed)

Shoot the Drive70 bundle (exists, unshot) then Drive71 once bundled, in one
boot, worst-first order: haveli interior (real E-entry, not teleport),
seated sedan/pickup/bike/tractor closeups with hero visible, horse ride at
speed, run tracking, houses entry each, canal deep-water bog + reverse-out,
bridge walk, jump, porch climb, 80 km/h chase. Assert state per frame from
manifest (kmh/clip/seatedErr/camDist) and eyeball before calling PASS.
Until then: 52% built / 38–40% proven headless, gates 0/8, Gate0 unpassed.
