# Gate 0 — Clay Courier + Dialogue Two-Shot Spec
Date: 2026-12-13. 15/15 specialists, read-only, no build. User approved Gate 0 only; no paint/P1 until Ratin approves clay + two-shot in motion.

## 0. Resolved conflicts (canonical)
- Courier height **1.62 m** (door 0.90x1.80 relationship kept). Specialist assumptions of 1.38-1.60 m rejected; ratios rescaled.
- Head: skull chin-crown **0.30 m (18.5%)**, visible chin-to-hair-top **0.34 m (21.0%)**, ~4.76 heads incl hair. Not Messenger 4.2-head copy, not P0 8.6% doll.
- Hip joint **0.80 m**, pelvis origin 0.845, thigh 0.38, shin 0.35, ankle 0.07. Old hip 0.86 and rig 0.78 superseded; gait/IK/seated anchors recalculated from 0.80 leg.
- Identity palette wins over generic palette proposals: mustard kurta, indigo wrap, rust pajama, tan bag/strap, brown jutti, green farm tractor later. No white dhoti/indigo bag/red tractor substitution.
- Dialogue: authored camera transition 0.9-1.1 s into side two-shot (not hard-cut tableau, not free camera), panel enters after camera mostly settles, return transition on exit.
- Desktop dialogue courier **88-92% frame height** (reference-measured), mobile portrait separately authored 62-72%.

## 1. Art direction
Pillars: volume before line/clay before colour; silhouette is character; cloth is structure; controlled irregularity; bright flat cel warm Haryana; original identity, Messenger treatment only.
Borrow: larger head/hands/shoes/ears, cloth layering, broken ink, flat cel, near-still idle, wide camera, dialogue two-shot, minimal HUD, large painted shapes, soft contact shadow.
Never copy: Messenger face/bob/mask/black top/red skirt/grey sling, NPC designs, Japanese signage/vending/cones, mint dominance, HUD icons, traced silhouettes.
Clay-A grey zero texture/ink/AO; Clay-B ink only; Painted same mesh/pose/camera. Silhouette change clay->paint = fail.

## 2. Courier proportions (metres, Y-up, ground 0, facing +Z)
Crown hair 1.620; skull crown 1.580; fringe 1.505; eye 1.445; nose tip 1.395; mouth 1.335; chin 1.280; neck base 1.225; garment shoulder top 1.235; shoulder joint 1.195 x±0.180; chest max 1.080; waist 0.960; kurta hem front 0.875/back 0.855/slit 0.940; pelvis 0.845; hip 0.800 x±0.095; wrap hem 0.585, pleat tip 0.545, back hem 0.625; knee 0.420; ankle 0.070; sole 0.
Widths/depths: hair 0.265x0.275; cheeks 0.205; ear span 0.270; neck 0.115x0.105; shoulder/deltoid/sleeve outer 0.445x0.250; chest kurta 0.385x0.245; waist 0.335x0.215; kurta hem 0.395x0.255; wrap max 0.405x0.270 (0.040 narrower than shoulders); each thigh wrap 0.195x0.230; pajama thigh 0.175x0.185, knee 0.125x0.130, calf 0.135x0.140, ankle gather 0.095x0.100.
Garment column shoulder->wrap hem 0.650, ->pleat 0.690 = 40.1-42.6% height. Profile depth max 0.275 = 0.170H. Below y0.680 wrap splits two thigh volumes, crotch notch >=0.035 wide.
Loft rings: head/torso/wrap/limbs superellipse (head exp2.2, kurta2.6, wrap2.4, limbs2.0-2.2), ring tables from proportions/cloth/head specialists; subdiv must not shrink bbox >±0.005.

## 3. Head/face/hair
Skull width 0.190, cheek 0.186, jaw 0.136, chin 0.068, skull depth 0.200, hair 0.238-0.265 wide x0.258-0.275 deep, nose-to-hair profile 0.272, neck 0.094-0.115 wide. Visible neck 0.040-0.055, shoulder 0.045-0.050 below chin, collar never over jaw/mouth.
Eyes almond 0.034x0.015, centres x±0.042, eyeball r0.016, iris Ø0.0135, pupil Ø0.006, upper lid covers 30-38% iris, sclera corner wedges <=0.003, socket 0.005-0.007 deep, lid shells geometry. No googly white discs.
Brows length0.044, thickness0.007->0.0035, projection0.004-0.006, ribbon geometry. Nose length0.082, bridge0.016, alar0.038, tip projection0.033 beyond cheek/0.040 beyond eye plane, nostril recesses. Mouth width0.052, chin-mouth0.055, lip rolls geometry, no moustache/teeth at rest.
Ears 0.066 high x0.036, projection0.016-0.020, closed volume, concha recess, break skull silhouette front/back.
Hair solid swept mass, top +0.040 over skull, side offset0.024-0.030, back0.028-0.034, shell solidify0.008 hem return, 5 asymmetric fringe points above brows, sideburn tabs, back hem 6-8 unequal points, exposed neck gap >=0.032, ears visible. No bob/helmet/alpha/strands.
Asymmetry: brow/cheek/mouth/hair offsets 0.0015-0.002, rest roll/yaw small, neutral proof also shown.

## 4. Cloth kurta/wrap/pajama
Kurta loft rings (Z,width,depth): collar1.305 0.16x0.14; shoulder1.27 0.40x0.19 (outer sleeve0.445); chest1.18 0.37x0.21; waist1.08 0.34x0.19; hip0.98 0.38x0.22; hem0.88 0.40x0.23. Waist suppression + A-line below waist only. Hem front/back0.875/0.855, side slits apex0.94 depth0.10 rolled edges, undulation±0.008.
Collar mandarin h0.032 wall0.006 notch; placket0.045 wide 0.004 proud, 3 domed buttons Ø0.018 geometry; left chest patch pocket0.09x0.10 proud0.005 hem return.
Sleeves tube length~0.19, cap Ø0.135 -> opening0.150x0.138, flare<=1.12, diagonal hem, cuff trim band0.028 proud0.004, arm air gap0.022-0.030. No bells/fused sleeve.
Wrap 3 panels waistband+main+pleat, max0.405 wide, hem shaped: pleat tip0.545-0.62 (canonical pleat tip0.545, front sides0.70 in cloth local—integrator must reconcile to proportions table: main hem0.585), back0.625, crotch notch, diagonal overlap edge0.008 proud rolled tube Ø0.010, pleat0.14 wide 3 folds amp0.010, 7 vertical folds amp0.004 waist->0.010-0.012 hem asymmetric, tassels cord Ø0.008 l0.09 + cone Ø0.028x0.06 spring.
Pajama two leg tubes, fork y>=0.76 bridge only, notch0.745-0.765, thigh/knee/calf/cuff per §2/legs, folds9-11 amp6-10mm converging14-16 pleats, cuff band45mm proud5-7mm, bottom y0.105, ankle skin gap22-30mm.
Solidify kurta/wrap0.006 pajama0.005 collar/cuff/placket0.005, hem returns0.015-0.025, rim bevel0.003, cloth tris<=3500, clearances body>=0.015, hem-wrap>=0.012, wrap-thigh>=0.02, no interpenetration proof poses. Folds cage displacement only, painted folds banned clay.

## 5. Arms/hands
Shoulder joint y1.195 x±0.180; upper arm0.265, forearm0.235, hand0.200-0.210, total0.700-0.710, fingertip hanging y0.495-0.59 depending elbow bend (canonical relaxed ~0.515). Elliptical sections depth/width0.82-0.92, deltoid0.115x0.105, elbow0.072x0.070+olecranon0.012, forearm max0.082x0.076, wrist0.052x0.042 narrowest, palm0.095 wide x0.038-0.044 thick, knuckle width0.095.
Fingers webbed base separated distal40%, grooves0.004-0.006; index0.082 middle0.092 ring0.086 pinky0.068, widths0.018-0.022; thumb reach0.138 width0.026, thenar mound, profile thumb bump mandatory. No mitten, no thin realistic fingers, no nails clay.
Poses: A-pose35-40° below horizontal; idle elbow9-18° asymmetric; walk swing±18 elbow18-32, run±32 elbow80-100; grip wrap Ø0.034 MCP55/PIP70/DIP45 thumb opposed; Ram Ram elbows95 palms sternum fingertips chin level clear strap; talk gesture hand0.18 in front torso silhouette.
Clearances arm-torso>=0.018, hand-hem/thigh>=0.020, bag>=0.025, strap-neck>=0.030, sleeve gap0.022-0.030. Loops shoulder3 elbow5 wrist3 knuckle3/joint; elbow90 volume>=85%.

## 6. Legs/feet/jutti
Hip0.800 x±0.095, knee0.420 x±0.100, ankle0.070 x±0.115, thigh0.380 shin0.350. Skin diameters thigh0.132x0.138 -> ankle0.054x0.064, patella6-9mm, calf max y0.33-0.36, malleoli offset.
Pajama separation inner gap y0.70>=0.030, knee>=0.055, cuffs idle>=0.105, background visible fork->jutti behind.
Jutti length0.285 width0.112-0.118 heel width0.082-0.088 sole heel0.018 forefoot0.014 (proportions sole0.012—use0.014-0.018 chunky), heel counter0.072-0.078, vamp0.048-0.056, opening0.118-0.128x0.062-0.070 rim6-9mm, toe curl start0.225 from heel tip0.285 height0.055-0.068 width0.016-0.022 radius0.032-0.042, tip clears ground>=45mm flat, closed volume sole+upper sweep.
Stance ankle sep idle0.200-0.230, walk0.170-0.205 run0.135-0.170 sprint0.120-0.155, toe-out6-7°. Sole y0±0.003 export, float/sink<=5mm target >10 fail, stance drift<10mm, contact patch0.230-0.255, swing clearance35-60 walk70-110 run.
Deformation knee loops3 ankle3 cuff2 ball2, max4 influences, correctives knee/ankle/seated, no volume collapse>12% knee90, cuff-jutti gap>=12mm dorsiflexion.

## 7. Bag/strap
Tan soft satchel right rear hip, strap left shoulder. Bag0.285-0.290 wide x0.30 high x0.105-0.110 deep, top y~0.94 bottom0.62 centre x+0.205 rear offset, yaw32° out-back, pitch6° top to body, roll4° droop, corner radii>=0.020, belly+0.018, base sag12mm, inner saddle concave clear hip15mm rest/5mm walk extremes.
Flap covers top folds to55% height, width0.270 thickness0.012 rolled edge, crown+10mm, bend radius0.030, shadow gap6-10mm. Pocket0.160x0.105 proud0.018. Tab0.040x0.008, buckle frame0.056x0.044 bar0.008 centre bar. Parcel0.190x0.135x0.035 peeking35mm toggleable + envelope.
Strap closed loop ribbon width0.045 (shoulder pad0.055x0.14), thickness0.008 rolled edges, twist<15°, diagonal front35-42° back32-40°, anchors gusset tabs+D-rings bag top corners, air gap chest/back12-18mm contact shoulder only, neck clearance>=55mm lateral, loop length measured.
Secondary bag spring1.5-1.7Hz ζ0.28 lag90-140ms walk, bounce±18 walk±30 run, rotations clamp±10°, flap2.1-2.4Hz, idle sway<=3mm, shoulder crest slide<=5mm.

## 8. Rig/pose/animation
Courier 60 deform bones: core7 eyes2 arms8 twist6 fingers20 legs8 cloth/secondary9. Dadi 48 (50 if forearm twist needed). Control/IK never exported, DEF_ only, sockets named.
Rest joints canonical §2/5/6. A-pose arms35° below horizontal elbows8 palms thigh-forward, legs6° apart.
Idle asymmetric weight62/38 pelvis shift25-35mm roll2-3°, breath4.4s sternum4-6mm shoulders lag120ms head200ms pelvis<=1mm, gaze saccade1.2-3.5s eyes40-70ms head80-120ms, blink2.8-5.5s close70 hold40 open110 half-lidded, weight shift6-10s25-40mm1.4-2.0s feet drift<5mm, hand action7-11s one purposeful0.9-1.6s.
Locomotion distance-driven phase, stance foot world-locked IK. Walk1.7m/s step0.78 cadence2.18 duty62%; run3.6 step1.26 cadence2.86 duty42%; sprint5.6 step1.70 cadence3.29 duty34% (revalidate step vs0.80 leg; IK reach<=96%, clamp0% flat). Hip swing walk+28/-16 run+48/-24 sprint+62/-28; knee swing58/92/112; clearance35-50/90-130/150-200mm; pelvis bob±15/28/35mm never collapse (origin floor0.75 walk, target0.80-0.88); lean walk3-5 run7-9 sprint11-14; arms anti-phase180±10, elbows walk mean25 run86 sprint94, bag-side65%.
Start<=120ms steps60/85/100%; stop walk2 steps0.9-1.2m run3 steps2.2-2.6 sprint3-4 steps3.4-4.2; turns arc+lean radii walk>=1.2 run>=2.2 sprint>=3.4 for90°; stairs rise0.16 tread0.32 ascent cadence1.55 one foot/tread clearance>=25mm; bump one leg lifts other plants.
Cloth/bag springs hem2.2Hz ζ0.35 pleat2.8Hz bag1.6Hz, lag hem90-130ms bag130-180ms, independent hem sides>=15mm differential run, no thigh clip>=8mm.
IK legs always, poles forward+out0.05 soft-knee98%; arms FK default IK grip/RamRam/vehicle/hands-knees blend0.15s; spine/head FK additive look clamp; correctives14 courier/8 Dadi; weights<=4, no cross-midline limbs, dhoti each thigh>=0.7 own leg.

## 9. Old-woman NPC (Dadi, original)
Standing-equivalent1.49m, habitual hunch1.39-1.42, head0.240 (6.2 heads), shoulders0.40, hips0.39, arms0.265/0.235 hand0.170, thigh0.385 shin0.355 foot0.235. Seated pelvis(0,0,0.50), crown1.255, hair top1.275, eye1.105, knees x±0.105 forward, ankles±0.115, toes forward, seated width0.46 depth0.725.
Low rear bun ellipsoid0.115x0.105x0.120 centre rear occiput (not topknot), hair shell offset0.012-0.022 centre parting groove, oval-rect glasses overall0.145 lens0.052x0.040 bridge0.018 tube0.006 (not oversized round), face cheek0.145 jaw0.105 nose0.045 projection0.028 mouth0.042, eyelid/nasolabial/chin relief only.
Spine curve pelvis12° lumbar8 thoracic18/28 neck18 head counter+10, shoulders dropped0.035 asymmetric0.012, head forward0.145. Arms elbows out/back, hands palm-down knees palm0.075 wide fingers curl25-35° over knees, bangles Ø0.068 tube0.007, palm flatten4-6mm contact.
Salwar-kameez+dupatta diagonal left shoulder/lap width0.34 thickness0.010 rolled edge0.018, kameez offset0.018-0.030 slits/hem, salwar thigh0.190 ankle gather0.088, shoes0.245x0.092 sole0.018 toe rise0.012 ankle gap0.025.
Charpai1.82x0.92 top0.42 legs0.075² rails, woven field1.68x0.78 niwar0.045 spacing0.018, depression0.025 ellipse0.52x0.42 under buttocks, feet planted, contact shadow pelvis/shoes/legs.

## 10. Dialogue camera two-shot
Stage local NPC seat(0,0,0), courier mark(1.35,0,0.12), camera+Z. NPC seat0.42-0.46 pelvis0.45 torso yaw18-24° camera head+8-12° courier pitch up6-10 hands knees visible crown1.22-1.30. Courier1.30-1.42m from NPC pelvis, staggered feet, body yaw78-86° profile head5-10° camera pitch down7-11, near elbow8-15, bag far hip.
Desktop camera(0.62,1.28,2.65) look(0.58,0.88,0) dist2.68 height1.28 FOV38 pitch-8.5 roll0 near0.08. Framing courier head4-7%y shoes94-97 height88-93 centre80-84%x eye78-82%x13-17%y; Dadi bun22-27 feet93-97 height68-74 centre47-52 eyes50-54%x39-43%y; face separation24-30%w; wall left60% junction58-64, open background behind courier, horizon waist/hips.
Mobile portrait separate axis rotate34-40 camera(1.72,1.42,2.55) look(0.55,0.90,0) FOV52; Dadi head10-16 centre34-42 eyes38-45%x25-31%y; courier head22-29 centre68-76 eye66-72%x31-37%y height62-72.
Trigger within1.7m frontal120° LOS speed<2.2 or Talk. Entry1.05-1.25s input lock HUD fade0.18 staging<=2 steps correction<=0.55 no teleport, camera spline0.90s easeInOutCubic look easeOut FOV->38 clearance>=0.45, panel0.62-1.10s. During locked master shot, idle breath/blink/gaze, camera drift<=0.015/0.010, no reverse cut. Exit UI0.16 camera return0.40 HUD0.18 input after return+0.10.
Occlusion rays eyes/hands/torso/shoes, no opaque eye/hand, foreground<=8% silhouette, panel only laps/shins/bench/ground. Mirror whole stage if blocked, never just opposite camera.

## 11. Transcript UI
Original warm paper #FFF8E8 ink#22301F hand border2.5px wobble rotation-0.4° shadow; nameplate enamel mustard#E9B44C / brick/indigo/leaf per character; advance paper tab brick chevron. Not Messenger green/pixel clone.
Desktop panel min(880px,52vw) min560 h168 left24vw bottom7vh; nameplate h52 min180 max340 overlap14; advance64² overhang20/22; text inset44/30 right+28. Mobile landscape panel min(640,76vw)h104 left12vw nameplate36 advance52; portrait panel100vw-32 h156 nameplate44 advance56 choices full-width52. Fixed height per breakpoint, paginate never resize.
Fonts Kalam body + Baloo2 nameplate self-host Devanagari+Latin; desktop27/1.45 mobile19/1.4 portrait21/1.5; nameplate24/17/19; max2 lines, clusters/line46/34/30, floors body>=17 nameplate>=15. Languages Hindi Devanagari default, Hinglish Roman, English same keys; sample medicine-to-chaupal line in spec.
Typewriter grapheme clusters Intl.Segmenter 32/s pauses, advance dim typing then bob±3px900ms, blip optional per2-3 clusters pitch elder180-220 courier300-340 -18dB mute. Input panel/advance/Space/Enter/E/gamepadA, first press complete second next, lockout250ms, hold600 fast-forward seen, Esc skip confirm if mission pending. Choices max3 chips>=48px keyboard/gamepad, guard300ms.
Accessibility contrast body>=7:1 nameplate>=4.5, text scale100/125/150, reduced motion, SR dialog/live full page, focus ring, colour-blind speaker name+tick+dim, targets>=48, safe areas.

## 12. Ink/cel clay-to-paint
Clay albedo#C7C7C0 ground#A8A9A1 backdrop#DCE8E1, roughness1 metal0 specular0, NoToneMapping exposure1 sRGB AA, hemisphere sky#CDEFE6/ground#D8C7A3 0.62, key#FFF1D6 0.34 az-35 el50, bounce#9FC4C8 0.10 ambient0.06, clay shade/lit0.68-0.85 medianY0.23-0.28. Blender Eevee Standard same rig, no AgX.
Paint palette identity: ink#33241a (ink specialist teal-black#26302E acceptable silhouette if warm identity kept—choose one and sample), skin#aa7c56 hair#2b211c kurta#e3ac4e/d9a441 trim indigo#2e4a7a wrap indigo#2f4a6b pajama rust#a85a44 bag tan#b07a45 strap#8a5a33 jutti#8a5a33 plaster#edcd9b sky accent#7fc7bd. Environment pale saturation<=35 hero55-75.
Ink screen-space inverted hull smoothed normals + authored crease ribbons + SDF micro; no world hull, no edge-detect primary. Widths dialogue2-3m silhouette3.2-3.6 interior1.6-2.0 face1.2-1.5; gameplay5-7m2.8-3.2/1.3-1.7; mid10-15m2.2-2.6/1.0-1.3; far25-40m1.6-2.0; fade>40-55. Interior45-60% silhouette, broken gaps4-10% lit runs never feet/face, wobble±25% wavelength40-90px, continuity>=92%.
Cel wrap w=(NdotL+0.35)/1.35 bands lit1.00 mid0.84 teal4% shade0.70 teal8% deep0.58, max3/material gradient<5%, sky:road1.6-1.9. Shadow authored wobbled blob core0.38-0.45 feather12-18 per foot/tyre, tail0.45-0.52 length1.6-2.2x, hue teal-grey not black, no hard shadow maps characters.
Paint large shapes0.5-6m ΔL3-7 coverage20-40, stroke clusters5-30cm ΔL4-8, micro<2cm speckle banned, no repeat noise. UV courier1024 face>=256 texel~512px/m mask R ink SDF G cel bias B AO, padding>=16, seams ink/underside, no normal maps hero, KTX2 later.

## 13. Blender GLB pipeline/embedding
Verified blender not on PATH this VM; only blender-test haveli GLB survives. Embed don't fetch: GLB base64 in HTML, decode ArrayBuffer, GLTFLoader.parse(buffer,'',...), never loader.load/fetch relative URL. External banned until multi-file transport proven on device.
Stages0a embedded haveli proof+fallback (no Blender), 0b Blender verify/reinstall, 0c clay courier, 0d Dadi, 0e skinned bend. Preflight every session which/version/smoke subdiv cube export/reimport/render Cycles denoising False. Prefer portable tarball ~/workspace/tools/blender-4.0.2 persists, apt fallback disposable.
bpy per asset spec JSON deterministic seed: clear metric, loft superellipse rings Catmull-Rom, tube, panel solidify/hem, assembly, apply subdiv/mirror/solidify/bevel, validate bbox/minZ/names/tris JSON, export. Separate named parts, clay grey vertex zones only, max2 Blender workers.
Export metres Y-up origin ground centre, facing verified nose/bag/pleat +Z GLB, transforms applied scale(1,1,1) nonuniform<=1.005, export_yup/apply/skins/morphs/vertex colour, no cameras/lights.
Budgets clay courier<=250KB target400 hard, Dadi<=180/300, pair base64<=600/950, painted hero<=900KB/1.2MB NPC<=500/700, HTML<=12MB embedded set<=9MB. No Draco/Meshopt Gate0 uncompressed core loader; quantization later revalidate contact.
Loader scene first frame placeholder labelled, async chunked atob magic/version/length parse, swap success, any failure placeholder playable diagnostic pill, no await boot/no throw/no error screen, corrupt-byte negative test.
Manifest inline version/sha256/bytes/tris/height/bbox/origin/forward/blender/source/seed; runtime hash async secure-context fallback FNV stated; offline validator bbox/minY/height/scale/NaN/tris/names/influences/cameras/size; round-trip Blender bbox±0.005.

## 14. QA proof pack worst-first
Same shipped GLB hash=proof=manifest. Fixed cameras no rescale, turntable courier55-65% frame, grey bg flat light no fog/bloom/DOF contact shadow, grid/ruler scale set, burned build/hash/time/angle/pass/device, >=1600px stills video>=1080p, uncaptured=FAIL/MISSING.
Turntable azimuth0/45/90/135/180/225/270/315 el25 clay/clay+ink/silhouette; cardinal0/90/180/270 el0-5 clay/wireframe; top80-90; close head/hand/foot/bag/hem; scale door ghost; continuous orbit>=12s + close>=8s frames15°. Textured repeats identical cameras.
IoU front>=0.88 side>=0.85, front-side<=0.55, front-3/4<=0.78, front-back>0.95 mirrored investigation, side width<18% front fail, proportion probes head/neck/shoulder/wrap/hand/leg notch.
Validator bbox height1.62±0.03 minY0±0.005 depth>=0.34 torso>=0.20 head>=0.17 armØ>=0.07 thigh>=0.11 calf>=0.08 shoulder0.42±0.03 wrap<=0.44 target0.40, thickness, plane dominance>25 fail, double-sided<=5 alpha<=2 target0, slices25/50/75, raycast32², normals, connectivity, bones58-64 influences<=4 tris12-15k cap18k materials<=4 UV checker margin>=8, anchors.
Motion clay video+strip+telemetry idle15s front/back/side, walk/run/sprint>=12 frames2 cycles side/front/back/rear3/4, terrain slope/bridge/bump, pose seated/RamRam/grip/carry/dialogue, turn180, extremes. Dialogue desktop+portrait uncut>=10s transition/hold/return, UI strings Hindi/English, orbit360 anti-billboard, NPC stand-in labelled if any.
Device load cold cache Ratin device no error, FPS labels REAL-DEVICE only pass / DESKTOP-GPU informative / SOFTWARE-WEBGL INVALID, p50/p95 ms draw/tris/texture/GLB/load ms dynamic res stated.
Rubric volume25 identity20 hand-drawn15 construction15 scale10 motion10 material5; pass weighted>=4 volume>=4 identity>=4 none<3 zero hard failures. Ratin approval separate overrides.
Pack order index/worst/validator/turntable clay/clay-ink/silhouette/IoU/motion/dialogue/device/model/passing last. Failed packs retained immutable.

## 15. Hard fail / kill criteria
Any cutout/sprite/billboard/facade/alpha/painted feature; clay incomplete/cropped/camera changes; IoU/depth/plane/double-sided fail; head/neck/shoulder/wrap/merged legs fail; motion stills/slide>=10mm/pelvis collapse/frozen idle; dialogue faces occluded/portrait crop/text clip/no orbit/unlabelled stand-in; hash mismatch/device load fail/software FPS claim; validator missing/wrong LOD; worst-first violated.
Two clay iterations failing silhouette/proportion/motion -> stop agent-only hero modelling, escalate commissioned/human artist or licensed base mesh. No pass-3 procedural tweak, no paint/P1/world/vehicle until Ratin approves Gate0 clay+two-shot in motion.
