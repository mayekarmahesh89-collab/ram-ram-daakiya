# P0 Flat/Blocky Fix Brief — 15-Specialist Synthesis

Date: 2026-12-12. User verdict: still too flat/blocky, keep fixing P0, no P1.
Evidence: 23:10 GMT proof-yard frame, true-3D plan, approved assets-v1 sheets.
Scope: courier, tractor, tiled house, neem tree, road segment only. Read-only critique; this brief is for the builder.

## Verdict

FAIL / DO NOT APPROVE P0 yet. The frame proves five textured volumetric objects exist; it does not prove depth, backs, sides, clay form, contact or motion. It reads as a clean low-poly diorama: courier ~10-12% of frame height at left edge, tree cropped, house roof and road as dominant flat planes, HUD ~19.6% of screen, no warm ink system, tree shadow a solid navy slab while feet/tyres/plinth have no contact core. Labels/buttons substitute for evidence. A button existing is not a gate passing.

Root causes, in impact order:
1. Camera/HUD: high wide orbit survey view + 20 pills/title card shrink hero and hide contact zones.
2. Lighting/ink/cel absent: form shading missing, speckle noise instead of drawing, palette oversaturated/off-sheet.
3. Courier slab totem: barrel kurta, flat trapezoid wrap board, merged arms/legs, helmet head, box bag.
4. Tractor toy loaf on discs: slab bonnet/mudguards, disc wheels, no chassis void, driver sunk/hidden, point tyre contact.
5. House decorated box: roof slab, painted openings, stick veranda, toy corner blocks, blank rear unproven.
6. Tree broccoli lollipop: faceted sphere blobs, thin Y trunk, spider roots, swing over road, slab shadow.
7. Road painted rectangle: invisible crown, knife edges/guillotine ends, colour-strip shoulder, floating markings, grid through ground, no contact.

Performance is NOT the excuse: P0 ~75-110k rendered tris vs 250k mobile visible / 320k incl. shadow ceiling. Spend headroom on silhouette, bevels, near texture. Never cut hero/driven LOD0, bevels, contact shadow or door/wheel geometry for FPS. Software-WebGL FPS invalid.

## P0 fix order for builder

### 1. Reframe + HUD first (judgement must be possible)
- Open in Walk gameplay camera, not All-five orbit. Desktop FOV 40° vertical (38° turntable), portrait 52°. Courier idle/opening distance 5.0-5.2m, camera height 1.35-1.45m, pitch 4-6° down, courier 42-45% frame height, head y32-36%, feet y72-78%, horizon y36-40%, sky 35-42%. Walk 5.4m/1.55m/~41%; run 5.8m; sprint 6.2m. Portrait idle 4.4m/~38%, walk 4.8m/~35%.
- Layered opening: courier centre x~48% rear-left 25° azimuth; tractor rear-3/4 x~70% width22-26%; house x~24% width34-40% door readable; tree trunk x~88% canopy y16-45%; road diagonal bottom x38-72% to vanishing x~66%,y~38%. No grid, no yard boundary in beauty frame.
- Tractor drive camera: 7.0m from centre, height2.20-2.35m, pitch7-9°, driver/body42-46% height, rear width23-27%, patches y76-84%. Look-ahead lead 1.2+0.28*speed cap3.2m. Courier lead walk0.8/run1.4/sprint2.0m.
- Orbit judged elevation 8-14°, near-level 0-5° front/side/back, top70-80° diagnostic only. Turntable FOV38: courier3.7m, tractor5.8m, house10m, tree16m, road7.5m from end. Same distance/FOV clay/textured/silhouette, no per-angle rescale.
- HUD default ≤8% desktop, ≤12% mobile portrait, central 70%x62% clear. Default only status chip ≤320x56, 4 modes, 6 subjects, Hide, Info, transient hint. Hide title card/view row/checks/legacy/tests by default. Targets ≥44px desktop, 48px mobile primary. H hides all, ?hud=0 capture zero HUD + burned caption. View row only single subject. Proof checks drawer with auto-visited checklist + Approve/Approve-with-fixes/Reject. Legacy rollback only in Info footer with confirm.
- Loading/error: boot shell first paint ≤100ms, staged status, 8s still-loading+Retry, 15s error card, optional GLB failure degrades with toast never kills scene, required failure plain-language card + copy details, retry preserves mode/subject/view/clay/camera in hash.

### 2. Ink, cel, palette, lighting/shadow (half the flatness)
- Ink #33241a never black. 1080p silhouette: courier2.8-3.6px@5-7m, tractor3.0-3.8px@6-9m, house2.4-3.2px@10-14m, trunk2.2-3.0, canopy1.8-2.6 broken, road edge1.5-2.2 broken, far1.6-2.4@25-35m fading beyond45m. Internal45-60%. Wobble0.3-0.6px, breaks2-6% long contour, none at feet/hands/eyes/wheel contact/door/eave corners. Continuity ≥92% hero; canopy40-70%. Inverted hull courier/tractor/house/trunk only; no hull canopy/grass/road/dirt.
- Cel: lit0.98-1.03x, mid0.84-0.88x target0.86, shade0.70-0.75x target0.72-0.74, deep underside0.66, contact0.56-0.64. Wrapped diffuse, terminator softness0.035-0.07 NdotL, adjacent planes differ ≥0.10 ratio. Shade hue shifts teal/warm, never grey/black. No tone mapping greying, no PBR metalness, specular <3%.
- Palette rendered lit within ~ΔE6: sky#65c1bc to horizon#cfe8d8, grass#6f9a6b patches#7fa36f/#5f8a5f, dirt#a68260, road#707a78/#6f777c dashes#d9b95c/#e6c874, kurta#e1a85e wrap rendered indigo#33506b (plan #3c4b54 base), pajama#a85a44 skin#aa7c56 hair#2b1d16 bag#8a5a35/#b98a5a, tractor#5f7257 rims#e2c28a engine#35443a chassis#2e3833, leaf#466a4f lit#6f9a5f shade#2f4f3a trunk#5a4030. P0 tiled house sheet wins over generic sand: pale blue limewash#AFC9C7-#BCD2CC, shade#8FAEAC, corner/plinth sand#D8B98B, door/shutters#2F6F73, base band#315F66, roof#B96F45/#CD8757/#96543A ridge#9E5B3D.
- Paint: strokes elongated3:1-6:1 following form; cloth1-3cm, vehicle1-2.5cm, wall2.5-6cm, canopy4-9cm marks, grass6-14cm patches, road5-12cm. Mottling ±4-7% large, speckle3-7% marks6-18mm walls /1.5-4cm ground contrast ≤±10%. Ban 1px photographic noise; current roof/road speckle cut contrast, increase mark size3-5x, fade40-60% by mip2.
- Lighting: one warm key sun dir to sun(0.44,0.77,-0.46) elevation50°, colour#fff1d6; hemisphere sky#9fd8d2 ground#c9a876; shadowless bounce#e8cfa3 opposite-low. Ratio key:hemi:fill1.00:0.53:0.14. NoToneMapping exposure1.0.
- One shadow system: map2048 desk/1024 mob, P0 coverage35-36m desk/30m mob, PCFSoft radius2-3 texels. Cast tail final0.78-0.82x lit surface hue preserved; contact core0.58-0.65x; overlap floor0.55x never black. Tree shadow dappled55-65% coverage holes0.3-0.8m value~0.82x, halve current darkness.
- Contact cores mandatory: courier two feet each0.34x0.20m opacity0.42 planted, lifted larger/fainter; tractor rear0.50x0.38 opacity0.48 front0.34x0.30 opacity0.44 + underbody3.0x1.55 opacity0.20; house plinth band0.28m opacity0.32, eave line0.18m/0.28, pillar discsØ0.42/0.40; tree trunkØ0.85/0.45. Baked AO0.75-1.0 floor0.60 crevices: kurta hem/bag0.78, mudguard0.65, grille0.70, reveals0.72, canopy underside0.70-0.78.
- Fog linear60-150m colour#cfe0cd, zero fog on P0 proof assets. Grid opacity≤0.08 checks only, off beauty.

### 3. Courier sculpt + rig/gait (hero worst)
- Replace slabs with lofted elliptical rings. Height1.62 head0.27 width0.19 depth0.205, neckØ0.105-0.12 visible0.07, trapezius slope to shoulders±0.21. Face geometry: brow, eyeballsØ0.028 lids blink, irisØ0.012, brows ribbons, nose tip+0.028, lips, ears0.055x0.03x0.012. Hair solid cap8-12mm, fringe5-7 points, clump grooves12-16 depth3-5mm, no moustache.
- Kurta loft widthxdepth: shoulders0.42x0.23@1.345, chest0.39x0.24@1.28, ribs0.35x0.225@1.15, waist0.315x0.205@1.03, pelvis0.345x0.23@0.95, hem0.39x0.26@0.86. Solidify5mm hem return20mm side slits0.09 placket0.035 collar0.028 trim0.018. Folds6-8 amp6-10mm below waist. Hem split/weighted, never rigid panel bridging thighs.
- Wrap closed conical loft around hips/thighs, not front board: topY0.99 0.36x0.25, bottomY0.60 0.42x0.30, solidify6mm hem return22mm, waistband+knot+tassels, folds10-12 amp8-12mm hem, diagonal overlap seam geometry raised6mm replacing painted stripe, centre pleats. Kurta overlaps wrap with8-12mm air gap.
- Arms: shoulder±0.19,1.33 upper0.27 forearm0.24-0.25 hand0.17-0.18; tapered lofts deltoid r0.068 elbow0.042 wrist0.031; sleeve bell toY1.13 opening r0.075 clear12-20mm. Idle forearm/hand25-40mm clear of cloth, elbow8-12°. Hands palm0.085x0.075x0.028, 4 fingersx2+thumbx2 radii0.009-0.011, knuckles/nails.
- Legs: hips±0.095-0.10,0.86 knee0.45 ankle0.07; pajama thigh r0.095 calf0.062 cuff r0.046@0.10, folds7-9, inner thighs ≥30mm apart@0.70, knee proud10mm. Jutti0.26x0.095 sole8mm toe curl last0.05 rises25mm, ankle skin0.03, toe-out6-8°.
- Bag0.26x0.30x0.09 corner r0.025 gussets, flap0.24x0.16x0.012 buckle, right hip centre(+0.245,0.82,-0.03) clear15-25mm; strap0.045x0.008 full loop diagonal front/back offset10-14mm sag15mm.
- No edge sharper2mm, no flat face >0.06m without fold/seam/curvature. LOD0 12-18k tris, ink≤7k, 1024 atlas.
- Rig: pelvis0.90 hip0.86 thigh0.41 shin0.38 ankle0.07; IK pole forward+outward, max hip-ankle0.778m never stretch/clamp silently, pelvis clamp0.80-0.98 walk0.845-0.902. Gait: walk1.7 cadence2.18 step0.78 swing0.348 stance62%; run3.6 cadence2.86 step1.26 swing0.433 stance38%; sprint5.6 cadence3.29 step1.70 swing0.426 stance30%. Pelvis travel walk0.046 run0.080 sprint0.105, sway±0.024/0.017/0.012, yaw±7/9/11 chest opposite. Foot plant drift<0.01m, velocity<0.05m/s, penetration≤0.005 float≤0.01, bump0.08 extra knee+20-28° clearance≥0.035 pelvis rise0.02-0.035. Arms anti-phase ±18/32/42°, elbows28/72/88°, bag-side damped55-80%, bag lag90-140ms.
- Idle: breath4.4s sternum+0.006, weight shift0.025-0.04/6-10s, gaze dwell1.2-3.5s saccade60-90ms head lag80-120ms, blink2.8-5.5s closure90-140ms, one hand action7-11s. Start≤120ms first step0.42-0.50, stop settle0.012/220ms, turns replant no pivot-slide>15°.
- Seated: pelvis1.45-1.47 hip1.41-1.43 crown2.18-2.22, knees0.32-0.36 ahead hips y1.18-1.28, ankles boards0.80-0.86 toe pedals, hands grips error≤0.03 proof/0.06 fail, feet≤0.04, both legs visible side/rear-3/4 or fail.

### 4. Tractor sculpt + physics/tyre
- Rebuild as assemblies with gaps/thickness, envelope3.72x1.92x2.45 WB2.18 rear axle z-1.09 front+1.09.
- Bonnet z+0.18..+1.70 top1.42→1.34 width0.78→0.68 crown+0.045 shoulder r0.09, side bulge, lower edge0.84 exposing engine0.55-0.84 inset0.08-0.12, seams grooves0.012x0.008, vents6/side0.30x0.025 recess0.03, stripe0.035 broken by seams. Grille frontz+1.72 face+1.66 opening0.56x0.62 frame0.05 bars11x0.018 pitch0.048 cavity0.09, weights z+1.74..+1.86 width0.92. LampsØ0.17 lensØ0.135 dome+0.025 indicatorsØ0.07 rear lamps/plate.
- Tank z-0.30..+0.20 width0.72 top1.50 crown0.04 seam beadØ0.024 capØ0.09 gap0.03 from bonnet. Dash z-0.42..-0.18 width0.66 top1.60 slope25° gaugesØ0.11/0.07 recess0.04. Steering column to wheel centre(0,1.66,-0.50) wheelØ0.46 rim tubeØ0.032 tilt28° grips±0.20,1.70,-0.52.
- Seat pan top1.36 centre z-0.92 0.52x0.48 thick0.045 dish0.045, back0.50x0.42 top1.72 tilt12° gap0.06 springs/pedestal visible. Mudguards arc r0.78 clearance0.06 top1.50 width0.44 centres±0.74 thickness0.035 inner flange0.05 rolled beadØ0.028 skirt≤0.16, upper0.25 tyre visible, tips frontY1.05 rearY0.85, staysØ0.025. Footboards x0.34-0.72 z-0.64..0 top0.58 thick0.035 ribs7, stepY0.36. Pedals pads0.11x0.07 arms, gear/hand levers boots.
- Exhaust manifold→escutcheonØ0.16 riserØ0.065 mufflerØ0.13x0.52 outlet to2.42 rain capØ0.11@2.45 tilt18°, air cleanerØ0.16. Chassis engine0.58 wide z+0.25..+1.35 y0.48-0.95 sump0.38, gearbox, diffØ0.46, trumpets, drawbar/linkage, front axle kingpins±0.62 tie rodØ0.028, clearance belly0.38 front0.34 drawbar0.42. Underside detailed, flat belly fail.
- Wheels: rear R0.72 width0.40-0.42 centres±0.74 bead r0.36 bulge r0.56 shoulder r0.07 rim dish recess0.09 hubØ0.20 lugs8 PCD0.28; front R0.43 width0.24 centres±0.68 dish0.06 hubØ0.15 lugs6. Chevron lugs geometry wrapping shoulder, not saw teeth. LOD0 tractor26k target30k hard ink≤8k selective.
- Physics: mass2200kg CoG h0.85 65% rear, static rear7014N/wheel front3777N. Tyre deflection rear22mm front15mm, loaded radius0.698/0.415, rolling radius0.705/0.419 spin=v/Rrolling ±2%. Geometric chord rear0.35 front0.23; effective bearing patch rear0.38x0.17 front0.21x0.115. Bulge+12/+8mm. Squash below axle only, whole-wheel Y-scale fail. Contact ellipse under patch offset≤0.02.
- Suspension: rear rigid, front pivot±6°, tyre springs k319/252kN/m ζ0.10, seat60mm travel. Delete car bounce/roll: braking dive~0.28°, corner roll~0.6°+pivot, one front bump80mm chassis roll<0.5°, one rear bump roll3.0°.
- Steering Ackermann inner40.0 outer30.3 (supersedes38/29), kingpin sep1.14 scrub0.06 caster6 trail0.06, wheel540° lock-lock, lagτ70ms rate45°/s low→14°/s top, lock cap40≤2m/s 22@5 13@7.2. Swept U-turn Ø8.81m, wall-wall~9.4m — do not quote centreline6.6 as fit; gali fit must be judged honestly.
- Torque40kW220Nm@1400 gears62/44/32/22.6 top7.2, jerk2.5, peak accel1.35 paved, 0-6.5 in7.5-9.0s, tip-in250ms. Brakes rear only decel3.2 paved2.2 dirt stop7.2~10.1m incl ramp. Reverse-2.2 dwell400ms. Grip μ paved0.80 dirt0.58 loose0.45 grass0.45 mud0.32, combined ellipse120Hz. Weight transfer858N per m/s² longitudinal, lateral85-90% rear; corner3.2 outer rear~8770N δ28mm inner5260N δ17mm front near-equal. Dust from patch trailing edge, tracks width=contact width chevron0.25.

### 5. House sculpt
- Envelope6.4x5.2 eaves2.90 ridge4.35; enclosed6.4x3.95 + veranda1.25 deep left3.85 wide; plinth/threshold0.42 door bottom0.42 top2.22 courier head0.18 below leaf top.
- Walls0.23 thick closed, taper0.015 belly0.012 bays0.8-1.1 wobble0.004-0.008 wavelength0.7-1.4 taper near openings, interior faces, wall plate0.14x0.25, gable thickness+vent0.34x0.42 louvres.
- Corners radius0.025-0.035 strip0.28 projection0.012-0.018 grooves0.24, sand#D8B98B, no toy blocks.
- Plinth0.42 projection0.12 front/side0.09 rear batter0.03 footing flare0.05 cap0.06 projection0.035 bevel0.015. Steps width1.30 risers3x0.14 tread0.30 nosing0.025 cheeks0.14 landing≥0.55 threshold stone1.06x0.34x0.05 wear0.006.
- Veranda platform0.42 depth1.25 width3.85 slabs0.62 joints0.012; pillars centres0.38/3.47 from left, centreline1.02 from wall, base0.34²x0.18 shaftØ0.24→0.205 entasis collarØ0.29 capital flare0.32 abacus0.34² beam underside2.44; beam0.16x0.20 brackets reach0.34 drop0.30; lean-to pitch18-20 high2.82 low2.52 slab0.07 overhang0.28 rafters0.055x0.09 spacing0.45 projection0.24 soffit recess0.05.
- Main roof overhang front/rear0.48 verge0.38 plan~7.16x4.91 pitch28-30. Tile channels pitch0.22 radius0.055-0.065 crown+0.035-0.045 valley≥0.028 row exposure0.28 lip0.022 step0.018-0.025 joints alternate0.11, eave/verge end profiles0.025 scalloped. Ridge caps r0.11 segment0.38 overlap0.05 mortar0.30x0.045. Fascia0.14x0.035 soffit recess0.06 rafters0.06x0.10 spacing0.45 projection0.42 drip0.02 verge band0.16.
- Door opening1.02x1.92 clear0.90x1.80 reveal0.14 splay4 frame jambs0.07 architrave0.09 lintel0.16; leaf0.90x1.80x0.045 stiles/rails panels recess0.014 hinges straps0.28 ringØ0.11 centre1.02 above threshold latch geometry. Teal#2F6F73.
- Windows holes with reveals0.12-0.14 frames sills muntins shutters louvres; front arched0.72 wide sill0.82 above plinth arch r0.36 segments≥11 keystone, flower box0.86x0.20x0.20 brackets soil/plants solid; side0.68x0.95 niche; rear main0.64x0.88 vent0.42x0.42 half-open shutter. Interior dark volume floor0.42 rear wall2.6 behind leaf luminance18-28% exterior, glass setback0.16.
- Plate0.30x0.19x0.018 Devanagari correct, base band0.22, eave border0.14, door border0.045. Sides/rear feature density≥60% front, no blank >3.0x2.5: bricks individual, broom, pots lathed, meter0.28x0.38x0.12, pipeØ0.055 tap0.75, wood stack, rear door0.78x1.68 if used.
- Budget house LOD0 ≤9k tris ink≤2.5k selective.

### 6. Neem tree
- Hero neem height9.0 canopy7.2x6.6x4.6 centre offset0.3-0.5 lowest fringe3.4 clearance≥3.2 after sway, swing over grass never road. Budget total≤9k (canopy≤6.5k trunk/branches2.5k) — spend headroom.
- Trunk curved lean3-5° bend0.15-0.20 fork staggered2.4-3.4; diameters flare1.0-1.1 ground0.68@0.15 0.56@0.5 0.46@1.5 0.38@2.6 elliptical1.10-1.18, 14 seg rings0.3-0.4 noise±0.02-0.035 bark ridges5-7 amp0.015-0.025. Roots5-6 buttress length0.9-1.4 height0.22-0.32 width0.18-0.28 sunk0.06 soil mound r1.2-1.4 h0.05-0.07.
- Branches primary5-7 Ø0.22-0.32→0.07-0.10 length2.2-3.4 bends, secondary12-18, twigs24-36 penetrating puffs0.2-0.4, collars1.25x. Swing branch near-horizontal Ø0.24 anchor underside4.0-4.2 clear trunk≥1.2 arc.
- Canopy30-32 closed puffs tiers7 coreØ2.6-3.4 12 mid1.8-2.5 12 outer1.1-1.7, squash0.62-0.78 axis0.82-1.18 displacement±0.08-0.18 + fine±0.03, overlap35-55% rim gaps0.15-0.35 sky holes5-12%, fringe36-44 sprays0.28x0.12x0.18 down30-55°, underside concave rim3.4 centre4.3. No alpha, no sphere arc >25% circumference.
- Leaf texture1024 atlas motif0.35-0.50m neem pinnate stems8-14 leaflets0.04-0.08, palette#466a4f/#6f9a5f/#3d5f45/#2f4f3a underside#35573f, vertex AO interior0.55 underside0.62 rim1.0, ink painted broken only no canopy hull.
- Swing ropesØ0.025-0.030 anchor spacing0.85 seat spacing0.72 seat top0.55 wraps2 torus knotsØ0.05 seat0.95x0.28x0.045 bevel0.01 battens, sway±2-3°.

### 7. Road/ground
- Declare main-road segment: paved8.0 shoulder0.7 formation9.4 feather±5.6 length24m. Crown0.035 parabolic z=0.035(1-(x/4)^2), 17 cross points stations1.0/0.5 near bump sagitta≤0.02, shoulder fall5% swale0.07@±5.10 blend±5.60, micro-relief0.008-0.015 wavelength3-7 patches0.015-0.025 in same height function. Visual=physics, mesh error≤0.03 target≤0.01 paved. No visual-only relief>0.005.
- Paint crown: centre highlight0.7m +6-8%, wheel bands x±1.15/±2.65 width0.55 -8-12%, two-wheeler lines, edge outer0.5m -6% dust, base#707a78 patches#5d6663/#7d837c, strokes along travel0.4-1.2x0.04-0.09, speckle0.015-0.04, cracks0.01-0.02 tar seams0.03/6-9m, dust gradient0.9m alpha35%→0 noise-broken.
- Edge stones instanced0.22-0.38x0.14-0.22 proud0.06-0.11 spacing0.55-0.85 gaps8-15% yaw±15. Shoulder dirt rut x±4.25 width0.25 depth0.015 stones~6/m². Ends strata asphalt0.07 gravel0.12 subgrade bevel0.02 apron taper1.5 dirt track≥4m skirt≥0.12. Remove guardrail from straight P0 segment; separate rail test only posts0.12²x0.75/2m top0.75 mid0.45.
- Dashes1.8x0.12 gap2.7 worn55-80% draped segments0.3 offset+0.004 gap≤0.005, no white edge lines. Speed breaker profile h0.075 width0.45 span7.6 cosine bands0.45 worn, same physics, warning stripes.
- Transitions feather0.6-1.0m noise wander0.25, fringe0.35-0.8, grass tufts solid prisms0.12-0.28 density40→8/m² crossing boundary, bare patches, yard fall1.5% ruts0.02, terrain undulation±0.06-0.15 outside corridor, grid off beauty.
- Bump dirt0.08x0.9 cosine in height function. Contact patch flattening + ellipse patch+0.06 feather0.55-0.65 centred exact. Dust at patch slip/load/dryness, tracks width=patch alpha25% fade6-10m.

### 8. Dimensions / staging
- Lock bboxes, do not arbitrarily rescale. Validator dumps measured bbox/anchors, labels generated from measurements not hand-typed. No non-uniform scale ratio≤1.005.
- Courier bbox A-pose incl bag X0.50 Y1.62 Z0.38 torso depth≥0.20 body≥0.34 head0.27 eye1.50 shoulders0.42 pelvis0.90 hip0.86.
- House wall6.40x5.20 eaves2.90 ridge4.35 roof bbox separate overhang, plinth/threshold0.40-0.42 door bottom on threshold top2.20-2.22 frame≤2.38, window0.90x1.20 sill0.90 above floor, veranda depth1.25-1.5 pillarØ0.18-0.24.
- Tractor bbox3.72x1.92x2.45 WB2.18 tyre gap1.03±0.04 bonnet1.42-1.55 seat1.36 grips1.72 pedals0.55 driver crown2.18-2.22 hands≤0.06 feet≤0.04. Standing courier crown0.18 above rear tyre top.
- Tree bbox canopyØ~7 height9 clearance≥3.2 trunkØ0.55@1m flare≤0.85 fork2.6-3.2 puffs no single>2.2 core except tier spec measured.
- Road class declared; main8.0 clear10 shoulder0.7 crown0.035±0.005 dashes/breaker per road spec. Tolerances people±0.03 door±0.05 footprint/eaves±0.15 vehicle±0.08 WB±0.03 wheelR±0.02 anchors±0.04 contact≤0.01 (tractor patch≤0.005).

### 9. Performance budgets (spend headroom)
- P0 yard total ~94k main+ink, ~110k incl shadow, ≤60 draw desk/50 mob, texture≤32MB desk/24 mob. Village caps220/140 calls, 450k/250k tris stand later.
- Courier18k ink≤7k calls≤6; tractor26-30k ink≤8k calls≤13; house9k ink≤2.5k calls≤10; tree9k no canopy hull calls≤4; road6k calls≤5; ground≤8/5k calls≤4. Near LOD identical desktop/mobile; mobile differs LOD distance/shadow/mip/render scale only. LOD hysteresis15%, LOD0 forced >25% frame height.
- Shadow proxies: courier3k tractor8k house4k canopy8-blob1.2k. Dynamic res desk DPR≤1.5 floor70%, mob DPR≤2 floor0.65, proof native labelled. Degrade far scatter→shadow→res→far LOD/ink/mip; never hero silhouette/bevel/contact/near texture.

## Proof pack required, worst-first
Naming p0_<asset>_<view>_<mode>_<timestamp>.png/mp4 + same-stem JSON sidecar: UTC, build ID, asset hash=shipped, camera pos/target/FOV azimuth/elevation/distance, viewport/device/GPU, LOD, tri/draw, frame ms, clay flag. Burned timestamp+build on frames/video. Failed packs retained, re-export invalidates. HUD-off geometry + HUD-on pairs.

Order:
1. Courier behind gameplay clay+textured pair, side walk contact close-up merged-leg check. Courier36-44% gameplay, 55-70% gait proof.
2. Courier front/side/back clay turntable + silhouettes + IoU vs sheet front/side≥0.85 front-side≤0.55 front-back≤0.92.
3. Gait strips walk/run/sprint 16 frames/2 cycles side/back/front/rear-3/4 + foot close-ups + idle15s + start/stop/turn + bump/slope. Pelvis/plant/arm/bag overlays.
4. Tractor pure side clay, rear-3/4 turning bump, front clay, top, underside, close-ups grille/dash/seat/footboard/wheels/exhaust/linkage. Drive strips launch/brake/U-turn/bump/crown/surface/reverse/wheelspin + telemetry sidecar120Hz.
5. House back/side clay, corners, door courier-at-door front+oblique, door ajar interior, steps low, arched window, veranda, eave/tile/ridge close, orbit360 24 frames worst3 first.
6. Tree walk-around8 azimuths full uncropped, underside, clay, silhouette IoU, trunk/swing/leaf close, clearance ruler, shadow dapple, swing motion.
7. Road end cross-section, low grazing crown, ends strata, top grid checks-only, tyre contact, walk-across, drive breaker/shoulder, clay/wireframe height-diff.
8. Combined opening hero, all-five diagnostic uncropped courier≥18%, behind-courier, beside-tractor, mobile portrait/landscape HUD worst-case, HUD on/off pairs.
9. Ink/cel debug: clay/painted/ink mask/cel bands/texture-only same camera, 200% crops px ruler, colour samples vs palette, value ratios lit/mid/shade/tail/core ±0.03.
10. Automated validator JSON+summary every gate measured vs threshold per asset, no aggregate-only pass. Perf autorun60s orbit/walk/drive/worst static, worst3 by frame time, A/B detail on/off, real-device p50/p95/p99.
11. Only then textured hero + rubric volume25 identity20 hand-drawn15 construction15 scale10 motion10 material5 pass≥4/5 volume≥4 identity≥4 none<3 zero critical/major, named sign-off per asset.

Automated gates: bbox/depth courier depth≥0.34 torso≥0.20 head≥0.17; tractor W/L≥0.48; house depth/width≥0.75 wall0.23 reveal0.12-0.18; tree canopy depth/width≥0.70; road crown/skirt/shoulder. Plane dominance courier≤18% tractor≤22% house≤35% roof slope≤18% canopy≤12% road plane≤55%. Alpha0% hero, double-sided≤2-3%, thin primary<0.025 banned, billboard/sprite/facade critical. Cross-sections/raycast/normals/contact/anchors per QA spec. Human automatic majors: merged legs, disc wheels, box house, lollipop tree, painted road, board-read behind/side.

## Conflicts resolved
- House colour: approved tiled-home sheet pale blue wins over generic sand wall; sand remains corners/plinth.
- Steering/U-turn: physics Ackermann40/30.3 and sweptØ8.81 wins over plan38/29 and centreline6.6.
- Tyre patch: geometric chord0.35/0.23 distinct from effective bearing patch0.38x0.17/0.21x0.115.
- Gait run/sprint cadence/step revised to rig specialist table; speed via cadence not overstride.
- Shadow tail lighting spec0.78-0.82 wins; contact core0.58-0.65 provides grounding darkness.
- Tree/house/tractor tri budgets raised to performance headroom; quality not cut for unmeasured FPS.
- Road declared main8.0m proof segment, guardrail removed from hero segment.

Bottom line: fix camera/HUD + ink/cel/lighting first so judgement is possible, rebuild courier wrap/arms/legs and tractor wheels/mudguards/contact, sculpt house construction and neem branches/canopy, form road earthworks. Present worst-first clay/motion/behind/side proof. Only user approval of that pack unlocks P1.
