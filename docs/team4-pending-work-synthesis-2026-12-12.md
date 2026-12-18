# 4 parallel teams — pending work synthesis — 2026-12-12

Teams: real multiplayer relay, proof-frame QA, real-device FPS, playtest/fix-loop. Read-only, no edits/build/signups/spending/Grok. Builder still integrating approved assets; live game still 2/100 version until it lands.

## Critical path
1. Builder lands asset integration + merged instrumentation list below, declares build hash.
2. Muse pre-check (no Ratin time): grep hooks, headline-five proof frames worst-first, gate numbers. Headline fail >20% outside band -> stop/report before full P-set (pending Ratin confirm) and before playtest.
3. Muse full proof P01-P27 + asset scoring; FPS harness smoke labelled softwareGL (no FPS claim).
4. Ratin desktop session: 8-min playtest script + ~15-min FPS auto-runner (separate runs; recording never gates FPS).
5. Muse triage same session: blocker/major/minor/polish, dedup vs team12, no feature creep until assets>=85 and feel>=75.
6. Builder fixes blockers+majors; Muse regression checklist; Ratin retests failed steps only (2-3 min).
7. Mobile FPS+HUD+5-min soak after desktop call-count triage if desktop fails badly.
Parallel from now: multiplayer CSP wss spike + Ratin account/budget/access/privacy/region decisions; relay/client build only after asset build stabilises. Loopback labelled offline preview until live transport passes gates.

## Merged builder instrumentation (QA+FPS, one list)
Env stamp in __feelReport (seed, buildHash, rendererString, softwareGL, dynamicResolution, UA, viewport/DPR/PR, refresh, hardwareConcurrency); frame ring Float32Array(8192) no shift; auto-runner ?autorun=desktop|mobile S1-S7 5s warmup+20s measure x3, looped paths, U-turn hook, tractor-bump drive, real dialogue state; deterministic __qa.runTimeline; proof cameras frame-% readout; trace recorder per-foot sole/plant/IK/blink/gaze/steer/per-wheel/ground profile/camera%/frame ms; plant-copy slide metric replacing slideMax; quest/dialogue jump real state; __qa.hudRects; groundProfile; per-wheel contact; freeze/stepSim; Math.random=0 sim paths (6 sites audit); markers __feelMark + window stats; draw/tri per-frame max/mean/p95; ?pr=lock + dynamic log + EMA deadband15-19 x.85/x1.1 floor.6 >=2s ink sync; CPU/submit split; Copy report export JSON; long-frame log. Overlay hidden in proof frames except frame-rate frame.

## Proof QA gates
Headline five worst-first: worst overall by gate margin, idle front strip 15s, walk-run-sprint side strip, tractor ford chase+side+frame-rate note, mobile HUD+dialogue worst case. Then P01-P27. Strips 4fps min, 10fps blink/start/stop/bump, sidecar JSON every frame (buildHash, UTC ms, seed, viewport, camera, feelReport, qaState, env, trace, gateResults). Assets >=85% features/panel zero critical, IoU>=.82 hero, palette ±14/255, greyscale houses>=10/12 chars>=8/11, outline px bands, zero white edges/double shadow/PBR. Feet sole±5mm>=99%, slide<.02 zero>.10, pelvis bands never<.80, IK<1/3%, idle blink/gaze/weight. Canal/vehicle/camera/HUD gates per team12. False traps: stills for motion, fake slide, teleport artefacts discard.5s, synthetic HUD, straight-line steering, softwareGL FPS, dynamic as native, code-inspection asset match, proof-cam as gameplay, frozen as idle, loopback as multiplayer, cherry-picking, warmup hiding jank.

## FPS gates
Scenarios idle-core, walk-gali, tractor-bump>=4 marks, tractor-ford cross-return-cross, scooter-ring full loop, U-turn, mobile HUD/dialogue real state. Locked PR primary, dynamic separate heaviest 3. Desktop p50<=16.7 p95<=20 p99<=33 zero>50 bump p95<=22 calls<=220 tris<=450k. Mobile p95<=25 p99<=40 <=2>50 zero bump calls<=140 tris<=250k. Soak 5min drift>15% fail. Current harness blockers: 900-frame buffer, short bursts, teleport-only bump/vehicles, instantaneous calls/tris, dynamic unlogged/unlockable, no env/softwareGL, no markers/export, synthetic hud. Triage order calls/chunking, ink LOD, instancing, fill/overdraw, texture upload, CPU update, HUD DOM, dynamic last. Detail into texture/silhouette/near LOD, never cut approved assets.

## Playtest
Muse pre-check first; Ratin 7m40 core +1 phone: idle30 turn20 walk/run/sprint40 bump30 bridge40 footbridge30 tractor60 ford60 scooter/cycle60 quest/dialogue90 phone60. Win+Alt+R record, speak step numbers, lost>20s = finding. Rubric anchors 0-19 box/robotic, 85-94 pass; asset sheets weighted, feel pass75 target85; overall lowest(asset avg, feel avg) blocker caps (wrong identity chars<=30, impossible step overall<=49). Worst moment first, one-line verdict/step, one thing felt right. Severity blocker/major/minor/polish; dedup gate families; no new systems until assets>=85 feel>=75; regression controls/mounts/quest/minigame/cycle unlock/HUD/loopback/FPS/felt-right. Iterate code if still right motion wrong; redraw if still <60; accept assets>=85 feel>=75 none<60 zero blockers; stop/escalate two rounds <10pts, gate conflict twice, overall>=85 polish worst, multiplayer-as-empty-fix = transport decision.

## Multiplayer
Existing state v2 sync-ready, loopback exercises animator, offline chip honest, WORLD bounds reusable, emotes wave/dance/spin. Gaps timestamps, emote event, outfit palette table, interpolation, lifecycle. FIRST CSP wss spike (S) gates all.
Recommend Cloudflare Workers+Durable Object/room (validation, ~$0 free, hibernating WS, fill-first shards cap10 soft8, private ?room=CODE), fallback Ably (no validation), later Colyseus/Fly if authoritative economy. Avoid Pusher metering, Supabase pause, Firebase clunky, WebRTC IP/validation/TURN, PartyKit hosted shut Oct2026.
Wire v3 JSON ~130-220B, 12Hz foot 15 vehicle 2 idle, outfit/hello once, emote event, render now-120ms interpolate, extrapolate<=250ms, snap>3m, resume token sessionStorage ghost30s backoff, interest 60m.
Safety: rewards local never remote-derived; server schema/bounds/speed caps verify vehicle params/rate/emote/outfit/IP/origin; no chat/names/voice/UGC/accounts/persistent ID, zero retention, hide courier + leave shard, pass-through remotes.
Migration flag: CSP spike -> RemoteCourier driver + replay test -> relay repo -> client net 3 honest UI states loopback only offline never mixed/backfill -> hardening -> tune. Gates join p50<2 p95<4s, RTT p50<150 p95<300, jitter p95<30, pos RMS<.35 foot <.8 scooter max<1.5, emote<400ms once, disconnect resume<3s, 11 clients shard, abuse rejected, offline honesty<6s, soak/quota.

## Decisions needed from Ratin
Now/parallel: 1 Cloudflare account in his name? 2 $0 cap vs $5/mo preapprove? 3 public shards+private codes vs private only? 4 privacy notice/IP ephemeral no storage approve? 5 APAC region?
Before sessions: 6 phone model/browser available? desktop GPU/refresh if known; 15+20min one sitting or split; wait auto-runner recommended. 7 strip capture in-page hook vs screenshots; asset greyscale scorer Ratin vs non-builder agent; headline stop rule; offline preview wording.
After playtest: 8 courier identity still yes/redraw; worst-moment fix-first veto; phone HUD now vs desktop first.

## Owners
Builder: asset integration + instrumentation + fixes. Muse: proof capture/scoring, FPS analysis, triage brief, regression, multiplayer spike/design after decision. Ratin: account/budget/access decisions, desktop playtest/FPS, phone session, identity/worst-moment verdicts. Specialist teams: plans complete, re-engage for scoring/triage if needed.
