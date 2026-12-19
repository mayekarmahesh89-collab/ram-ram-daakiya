# Ram Ram, Daakiya! — Brutal Audit & Gated Rebuild Plan (Plan Only)

> Source: pasted by Ratin in chat 2026-12-19 00:20 Europe/Dublin. Implementation authorised same time: two teams of 15 + 2 directors (34), 24h window to 2026-12-20 00:20 Europe/Dublin. Phase 0 first.

## Executive verdict: 3.2/10
Ambitious prototype, strong theme, partial physics, trapped in broken 9.76MB single-file monolith, stiff/flat/lifeless.
- Driving 3.0: steerLockAtSpeed 1/v2 grip cap + double understeer + 3 stacked lags; scooter/auto/truck share steerLatCap 4.6; cycle motorbike gears.
- Camera 3.5: auto-chase only >1.8m/s after 1.4-2.5s drag grace; foot fixed orbit, mouse fighting.
- Verbs/world 2.5: 8 BoxGeometry traffic, no drivers/hijack; NPC props, no shove/fight/dodge.
- Visuals 2.8: roads/ground receiveShadow=false, shadow autoUpdate=false, flat 256px canvas roads, mixed Standard/Toon/Basic + ink hulls, ~596k tris/217 draws spawn.
- Architecture 2.0: 19,980 lines/9.76MB, ~9,100 legacy lines, ~8.3MB base64 GLBs, assets/three.min.js packaging bug claim.
- Verification 1.5: 75 headless SwiftShader patches; real Chrome FPS/feel/sound/touch unverified.

## Decision: clean modular rebuild, selective salvage. Do not patch monolith.
SALVAGE: weight-transfer/suspension/pitch/roll/handbrake math (minus steerLockAtSpeed, double kUs); Sarsonpur layout, Dakghar concept; Hindi/Haryanvi quest/dialogue; RPM audio; selected GLBs decoded to public/assets.
SCRAP: single-file+base64, legacy scripts, grip-cap steering+3 lags, drag-primary camera, cycle gears, box traffic, toon+ink, flat canvas roads, receiveShadow=false.
REBUILD: Vite+TS+Three ESM; authored yaw steering; unified auto camera; tap-W pedal; spline hijackable traffic; shove/fight/Shor; satellite PBR roads/terrain; Blender art bible.

## Architecture
Blender->GLB Meshopt/WebP; Vite+TS+Three r170+; src/sim fixed 60Hz, src/camera, src/world, src/ui. Files <=300 lines. No base64. Initial <15MB lazy assets. Real Chrome test each phase: FPS/draws/tris + 30s hands-off drive.

## Specs
### Driving authored yaw (no grip lock cap), Ackermann visual only, single 60-85ms ramp, counter-steer assist, fixed 60Hz+interp
- Pickup Rmin5.0m yaw 35/36/24/15 deg/s @10/30/60/90kmh t90<=0.18 lat<=0.55g@30
- Tractor Rmin3.4 (loaded6.5) 28/22/14 @10/20/40 t90<=0.28
- Cycle Rmin1.6 68/44/28 @10/20/32 lean leads 80ms
- Scooter/auto/truck distinct curves.
### Tap-W cycle
Hold cruise 18kmh; tap 2-3Hz (ignore repeat) sprint 32; >4Hz diminishing+wobble; crank/leg/torso/audio sync cadence.
### Camera
Always auto behind movement/velocity+slip lead <=0.15rad, engage 0.5m/s, zero grace; drag temporary spring back 1.2s; reverse swing, speed FOV/pullback, landing thump, OBB pull-in.
### Verbs
Spline GLB traffic+drivers, lane/horn/brake; E hijack parked/<15kmh driver flees; F/click shove combo no gore, NPC stagger/flee/scold, Shor/Izzat decay, ped dodge.
### Roads/lighting/art
Satellite Haryana reference; Blender modular PBR roads camber/shoulders/1024-2048 maps/wear decals, terrain blend; delete toon/ink; receiveShadow all ground/roads, player-following shadow frustum, baked AO; warm sun+hemi+fog+ACES/Neutral. Hero <=15k, trees neem/peepal/kikar <=40k canopy, Indian pickup replace Tacoma, canal/fields. AI video only title/intro/stingers <4MB. Perf <=150 draws <=350k tris DPR<=1.5 >=60fps desktop Chrome.

## Gates
Phase0 1-2d foundation+pickup/cycle steering+camera+test loop. Gate0 traces +-10% + Ratin drives real Chrome hands-off approves. HARD STOP if off.
Phase1 2d tap-pedal, traffic, hijack, shove/Shor. Gate1 video proofs, zero errors.
Phase2 2-3d shadows/PBR roads/lighting. Gate2 5 cameras Ratin review, no flat slabs.
Phase3 3-4d Blender assets/perf. Gate3 >=60fps <=150 draws <=350k + visual signoff.
Phase4 2-3d village loop/audio/UI/AI video/touch. Gate4 full playtest desktop+touch, save/load.
