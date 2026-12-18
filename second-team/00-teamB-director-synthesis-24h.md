# Team B Director synthesis — 24h from 2026-12-17 20:28 Europe/Dublin
Base r50 Git 3399a1d, live v93. Ratin 4/100, target 100, GTA6 physics/graphics target (browser-achievable subset, honest).
Rule: big/strategic decisions use Claude Opus 5.5 in Ratin Chrome (parent running that check; never claim if not run).

## Verified gaps (15 experts, interiors expert stalled/closed, rest done)
- Map 320x240m, invisible bounds, no highway/offroad loop, ring/main only.
- No enterable houses/interiors. No traffic/baraat live. Quests flat 7 steps, no GTA missions/fail/rewards/save economy.
- No minimap/route in live scene (Team B UI expert implemented r51-ui minimap in working tree — verify before publish).
- Sound r43 per-vehicle exists but pitch tied speed+throttle not RPM/load/gears; tractor needs deeper diesel load chug.
- Driving: pickup/tractor speed/accel/steering not high-grade (Team A r51 arms/driving in working tree, unpublished).
- Arms biceps 38-41mm vs forearm 54mm (Team A r51 fix in tree).
- Perf: bigger map needs instancing/LOD/distance culling, interiors only loaded near/inside, shadow budget.

## Ownership (anti-clobber)
One writer to index.html at a time. Team A: character/driving/paint/perf slice. Team B: map/highway/interiors/missions/sound/assets + check A worst-first. Hourly: audit last ship, one slice, proof screenshots worst-first + telemetry, publish, sync, Git commit+tag. Proof carries md5/commit. Rollback = previous tag/commit, never reset.

## 24h sequence (hourly cron ram-ram-daakiya-highest-refine, ends 2026-12-18 20:28)
1. r51 publish: arms+driving+minimap verified together, screenshots.
2. Map expansion: bounds ~640x480, highway loop left/right exits, offroad tracks, boundary dressing, minimap update.
3. Highway dressing: signs, guardrail, dhaba/petrol, traffic simple lanes.
4. Enterable Dakghar + 2 houses: door prompt, interior furniture (local CC props first), camera/collider/light.
5. GTA missions v1: marker/route/objective/fail-retry/reward, highway delivery + interior pickup.
6. Sound v2: RPM/load/gears per vehicle, tractor diesel, tyre/drift/brake/wind matched accel.
7. Traffic/NPC/baraat life, animals.
8. Economy/save/garage/house customise.
9-24. Alternate A/B slices worst-first: character, driving, paint/colours, trees/env, interiors more houses, missions chain, perf, mobile, final consolidation + pack.

## Assets
Local deploy 26 GLB + batch2 first; new only free CC0/CC-BY, credit, picture preview unless batch approved, true 3D, theme Yadro/rusty cohesive, no flat cutouts.

## Proof gates
Worst screenshot first, opening/highway/interior/mission/driving brake-drift-jump, assets count, draws/tris, FEEL JSON. SwiftShader != real FPS; sound listening unverified until heard on device. Never claim GTA6/100 from internal checks; Ratin playtest is taste gate.
