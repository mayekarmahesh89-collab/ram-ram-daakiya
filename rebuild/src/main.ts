import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Vehicle, SPECS, PARCEL_KG, type VehicleId, type Readout } from './sim/vehicles';
import { Suspension, squashDelta, cornerSpeed, camberDelta, bulgeScale, cornerTravelLoad, wheelNodeY, trafficSteerRad } from './sim/suspension';
import { wheelBumps } from './sim/rockBump'; // Drive60 w07 rock lift + Drive72 lane05 platform lift
import { scrubGroupKey, bodyScrubApplies, scrubFx } from './sim/obstacle'; // Drive67+69 lane10 scrub dedup/leading-circle
import { exhaustSmoke, TRACTOR_STACK } from './sim/exhaust'; // v04b
import { MASS, vehicleImpact, scrapeFriction, sustainedPush, wallDeflectRate, wallRestitution, parkedLateralDecel, footprintOffsets, circleBoxPush, circleCirclePush, buildingSpeedKeep, wallTangentialKeep, grindPinKeep, ContactGate, footprintFollowGap, personFollowGap, trafficLookahead, trafficBrakeTarget, trafficBrakeDecel, ellipseArcAhead, TRAFFIC_BRAKE_SERVICE, separationShare, freshImpact, crashStrength, trafficSwerveVel, circleFootprintPush, driverExitCandidates, npcCullIndices } from './sim/collision'; // crashStrength: Drive93 lane-sound
import { crushImpact, startCrush, stepCrush, crushPose, lowSpeedAvoid, downBodyShove,
  type CrushImpact, type CrushBody } from './sim/crush'; // Drive61 wB
import { LOOP, heightAt, surfaceAt, waterDepthAt, mudDepthAt, canalOff, clampWorld, buildingObbDist, type SurfaceKind } from './world/height'; // B35 canonical surface + B39 depth truth; Drive239 W1 obb
import { MARK_STYLES, markBaseAlpha, markFadeAlpha, nextMarking,
  paintGate, scrubHalfW, segmentCount, MARK_GAP_BREAK_M,
  burnoutStampDue, dustRoost } from './world/skidMarks'; // Drive72 lane09 dust roost law // Drive37 X07 skid/drift marks
import { ChaseCamera, parseProofCam, CHASE_PITCH, CLOSE_YAW_BIAS, CLOSE_PITCH } from './camera/chase'; // w33 + Drive51 w17 pitch + Drive91 close bias
import { followCamPose, heroInFrame } from './camera/heroProof'; // Drive81 lane02 hero-in-frame proof + tracking lens
import { createHumanStage, applyPunchFreeze, applyGuardFreeze,
  applyJumpFreeze, applyCrouchFreeze, stagedNpcPose, reactKey,
  REACT_HOLD_T, type PunchKind,
  type HumanStageSnapshot } from './camera/humanStage'; // Drive86 human freeze/stage hooks (?proof=1)
import { CAM_VIEWS, nextCamView, viewAnchor, heroHiddenInView, speedCue, rigidShake, rigidLookAhead, shiftKick, camViewLabel, FOOT_CAM_DISTS, FOOT_CAM_LABELS, nextFootCam, rigidEyeY, rigidViewActive } from './camera/views'; // Drive70 lane08 entry gate (from Drive69 lane08) // Drive65 laneF anchors/cue; Drive68 lane08 rigid shake/look + shift kick
import { chooseDialoguePose, scoreDialoguePose, panelFraming,
  nameplateModel, escapeHtml, talkableState, dlgStagePlan, dlgAuthoredDist,
  DLG_TALK_RANGE, DLG_STAGE_MARK, DLG_STAGE_SPEED, DLG_STAGE_ARRIVE,
  DLG_STAGE_STALL, type DlgPose } from './camera/dialogue'; // w19 + Drive44 w12 carrier talk + Drive51 w12 staging
import { buildWorld, colliders, boxColliders, registry, updateHouseLod, updateHouseInstances, updateWorldInstances, cropActor, cropActor2, cropActorDir, disturbCrops, disturbCropsAmbient, tickCropWake, knockRoadProp, updateRoadProps, propStates, buildingLoadState } from './world/testLoop'; // w06 registry + w08 LOD + w12 instancing + cones
import { cropActorRadius, cropActorStrength, cropAmbientRadius,
  cropAmbientStrength, wakeSpacing, WAKE_AMBIENT_MAX, cropAirScale,
  cropActorHalfLen, cropDustRate, cropDustStrength,
  type CropAmbientKind } from './world/cropSway'; // Drive63+67+68
import { GOLDEN } from './world/goldenLight'; // Drive57 w05 golden grade
import { themeMaterial } from './world/theme'; // Drive60 w06 rusty unify
import { registryContacts, refreshLegacy, VEHICLE_STEP_OVER_M, visualBounds } from './world/colliders'; // Drive29 w06; Drive44 w16 slab step-over; Drive60 w08 door legacy refresh
import { isFiniteNum, sanitizePose, snapshotPose, validTeleport,
  validVelocityKmh, FrameGuard, type PoseSnapshot } from './sim/finiteGuard'; // Drive64 lane19 P0 NaN freeze guard
import { JUMP, createJump, pressJump, releaseJump, stepJump, jumpPose, airLift,
  createCrouch, stepCrouch, crouchHeightM, crouchSpeedCap, crouchPose,
  stepCamCrouchDrop, createCamCrouchDrop, crouchJumpV0Scale, stepAirPosePhase,
  canStand, DOOR, createDoor, toggleDoor, stepDoor, doorAngleRad,
  vehicleDoorAutoClose, leafGeom, circleLeafPush, heroBlocksDoor, leafSweepBlocks,
  pickDoor, doorPrompt, type DoorState, type DoorCandidate } from './world/heroActions'; // Drive60 w08 jump/crouch/doors
import { PUNCHES, createPunch, pressPunch, stepPunch,
  registerContact, punchPose, punchBusy, pickPunchTarget,
  hitReaction, hitReactPose } from './world/punch'; // Drive79 laneP
import { clampInteriorCamera, stepInteriorLens, interiorExitTarget, DAKGHAR_ROOM, DAKGHAR_DOOR, HAVELI_DOOR, landmarkDoorState, landmarkStepThrough, haveliRoomAt, type InteriorRoom } from './world/dakghar'; // Drive31 w02 + Drive126 haveli per-room clamp
import { HAVELI_LEAVES } from './world/haveli2'; // Drive126 compound room doors
import { HOUSES, houseDoorState, houseStepThrough, houseDoorLeaf,
  houseFrontDoorLeaf, houseFrontHint, clampHouseCamera, stepHouseLens,
  houseExitTarget } from './world/houseInterior'; // Drive59 w01 + Drive126 front door
import { FAR_HUTS, hutDoorState, hutStepThrough, hutDoorLeaf, hutWrongSideHint, clampHutCamera, stepHutLens, hutExitTarget, type FarHut } from './world/farHuts'; // Drive67 lane01 enterable far huts
import { spawnGroundBlock, seedDryBlock, searchSpawnPose, spawnRelocatedMsg,
  spawnRejectMsg, type SpawnBlock } from './world/spawnGuard'; // Drive63 lane03 P1-7 spawn placement guard
import type { BuildingPlacement } from './world/buildings';
import { createFootState, footYOf, isClimbContact, supportAt,
  stepFootState, snapFootState } from './world/stepUp'; // Drive30 w05
import { estimateVram, planRender, assessPerfBudget, VRAM_CAP_MB, type VramReport } from './world/vram';
import { parseRenderFlags, qualityLadder, fpsGovStep, applyQuality, applyAnisotropy, capFoliage, snapShadowTexel, type FpsGov } from './world/renderGov'; // Drive30 w05 + Drive32 w03 plan + Drive36 w05 budget + Drive177 governor
import { VEHICLE_WHOLE_CULL_M, VEHICLE_WHOLE_SHOW_M } from './world/perfCull'; // Drive59 w10 parked/traffic whole-cull
import { vehicleMesh, personMesh, preloadVehicles, loadErrors, emptySeatedPose, type Person } from './world/assets';
import { seatedPose, seatLocalPos, updateSteerVisual, setDoorAngle, dressVehicle,
  PASSENGER_SEATS, passengerLocalPos, passengerPose,
  resolvePassengerStaging, occupantGeometry, trafficOccupantFit }
  from './world/seated'; // Drive67 lane11 occupant wiring // Drive24 W13 + Drive30 w04 door + Drive32 v06/w33 passenger
import { ENTRY, entryGate, buildEntry, driverEject, doorstep,
  type EntryPath, type EntryPhase } from './world/entryPath'; // Drive29 W04
import { PARKED_MAX, PARKED_SEED, TRAFFIC_INITIAL, TRAFFIC_CRUISE,
  trafficReplacement, pickEnterCandidate, enterPrompt, refusalPrompt,
  claimDriver, nextVehicleUid, npcOccupant, vehicleLabel, shouldSeed, // Drive72 lane04 labels; Drive75 seed gate
  PLAYER_OCCUPANT, ENTER_REACH, type EnterCandidate } from './world/fleet'; // Drive59 w03 drive every car
import { gaitFor, gaitRate, liftFor, stanceGroundY, stanceBlend, footstepStride, airRateDamp,
  skatePct, cadenceSpm, rateClampHit, turnCap, yawAccelCap, shuffleSpeed, bankFor, footAccelCap,
  type HeroGait } from './world/heroGait'; // Drive32 w07 + Drive37 W01/W02 + Drive60 w01 jump/crouch
import { displacementSpeed, smoothSpeed } from './world/heroFootplant'; // Drive37 W01
import { authoredWalk, npcWalking, npcWalkRate, capVelocity, seekVelocity,
  approachVelocity, gaitSpeed, NPC_ACCEL_STROLL, NPC_ACCEL_HOME,
  NPC_ACCEL_CARRY, NPC_ACCEL_CARRY_EMPTY, NPC_ACCEL_FLEE, NPC_ACCEL_SIDESTEP,
  NPC_DODGE_SPEED, NPC_LEANHOP_SPEED, NPC_STAGGER_CAP, NPC_HOME_SPEED,
  strollWait, strollProfile, homeReturnThreshold, vehicleThreat, shouldDodge, dodgeVelocity,
  hornReaction, waveDelay, useCarryClip, npcVariant, npcCrownHeight, npcEyeHeight,
  approachCorridor } from './world/npcGait';
import { npcGroundFactor, npcDodgeCap, npcSlopePose, npcTargetOk,
  npcStuckInit, npcStuckStep, npcSidestepOk } from './world/npcGround'; // Drive239 W1 NPC ground law // Drive28 B6 + Drive42 w10 + Drive44 w12 threat law + Drive61 wA variation + Drive63 lane16 horse step-aside
import { stationBeat, stationBeatYaw, attentiveLatch } from './world/stationIdle'; // Drive44 w14 station beats + Drive56 w09 turn blend
import { dadiPose, SeatRegistry, PlayerSit, SeatedNpc, PassengerRegistry,
  playerSitPose, syncSeatSupport, PLAYER_ID,
  type VehicleThreat } from './world/seats'; // Drive63 lane07 seat support // Drive28 B45 + Drive32 v06 wired
import { initBirds } from './world/birds'; // Drive28 B46 visible birds
import { initAnimals, GRASS_CARRIERS, GrassCarrierRoute,
  grassBundleGeometry } from './world/animals'; // Drive29 w09 + Drive30 w03 carriers
import { initCamels } from './world/camelAmbient'; // Drive95 kenchoo CC BY animated camels
import { initAnimalSkins } from './world/animalSkins'; // Drive95 Sketchfab horse/cow/dog skins
import { mountColliderDebug } from './world/colliderDebug'; // B20 ?colliders=1
import { HORSE_RIDE, riderBob, rideCamera, dismountSpot, canDismount, rideEffects } from './world/horseRide'; // Drive58 w02 + Drive67 dismount + Drive68 hoof-dust law (was dead)
import { createJumpState, resetJump, findMantle, startMantle, mantlePose, stepJump as stepMantleJump, MANTLE_MIN_RISE } from './world/jump'; // Drive61 wF mantle
import { LadderClimb, nearestLadder, roofSupportAt, clampToRoof,
  climbPose, stepFall, attachStance,
  localToWorld as ladderLocalToWorld } from './world/ladders'; // Drive61 wE
import { carryPose, carryWeightStep, LoadLag, blendCarryPose,
  gripCarryPose, cloneCarryPose,
  type CarryKind, type CarryPose } from './world/carryPose'; // Drive38 P02 setCarry wiring; Drive43 w02 handoff blend
import { GameAudio, launchChirp, handbrakeTerm, brakeLockTerm, LOCK_SLIP, crashSpatial } from './ui/audio'; // Drive91 lane-sound crashSpatial // Drive34 launch; Drive43 lock terms; Drive64 lane17 scratch lock norm
import { aggregateTyreScratch, scratchSurfaceOf } from './ui/tyreScratch'; // Drive61 wC drift scratch
import { footstepKind } from './ui/stepAudio'; // Drive52 w08 ford/johad voice routing
import { ShorTracker, type RepEvent } from './sim/reputation'; // Drive28 B56
import { parSeconds, settle, quotePay, bestKey, routeDist, GOLD_FRAC, parcelPressLegal } from './sim/missions'; // Drive32 w20 par/pay; Drive42 w19 prompt legality
import { OpeningDirector, openingStartBeat, OPENING_STAGE, SECOND_DOOR, AMRO, AMRO_TEACH } from './ui/opening'; // B55 + w10 Amro + Drive30 w01 stage
import { armTitle, onTitleClear } from './ui/titleGate';
import { installFocusResume, showFocusResume } from './ui/focusResume';
import { mountTouch } from './ui/touch';
import { promptOrder, type PromptAction } from './ui/promptPriority'; // Drive63 lane02 one prompt/tap/E priority
import { appendToBody } from './ui/dom.ts'; // Drive45 w12 null-body append fix
import { PedalTeach } from './ui/pedalTeach'; // Drive32 w86 tap-W teaching (w58 f4)
import { BrakeTeach } from './ui/brakeTeach'; // Drive35 brake-for-curve teaching (66 limit + Shift tier)
import { DriftTeach } from './ui/driftTeach'; // Drive126 counter-steer donut teaching
const driftTeach = new DriftTeach(); // Drive126, persists across frames
import { CanalTeach, pushDirectionLine, pushYawStep, pushSwingHero,
  pushExitReady, inCanalPushBand, pushDirSign, pushEndSeek,
  lightCanalStuckLine } from './ui/canalTeach'; // Drive37 X01 canal 3-point-turn teaching; Drive43 w07 push direction; Drive45 w06 swing to taught exit; Drive46 w07 shoulder push band; Drive49 w07 beside-hero dead zone; Drive54 w04 seated light-class line wired (was tested, never called)
import { Minimap } from './ui/minimap'; // Drive25 W25
import { driveInputFromKeys, gameKeyClaim } from './ui/gtaControls'; // Drive79 laneO GTA controls
import { hudHtml, BUILD_LABEL } from './ui/hud'; // Drive28 B59 (L9 B5)
import { topViewFrame } from './camera/views'; // Drive67 lane08 top-view speed framing
import { Diary } from './ui/diary'; // Drive28 B59 dak diary
import { loadSave, writeSave, clearSave, sanitizeBestTimes, sanitizeSettings, saveTakeoverEvent, isFutureSaveBlocked } from './save'; // Drive27 W07 split; B59 schema; w82 B5; Drive36 w08 future-save
import { normalizeSettings, canonicalCode, createSettingsPanel,
  subtitleStyle, effectiveHudScale, motionProfile, bindingLabel,
  staleCanonicalCodes, releaseHeldCode,
  type Settings } from './ui/settings'; // Drive29 w10 unified schema; w82 A5
import { WaterModel } from './sim/water'; // Drive28 B24 per-tyre water/mud
import { StallMachine } from './sim/stall'; // Drive28 B25 stall/stuck contract
import { RutStore, RUT_GRIP_CAP } from './sim/ruts'; // Drive29 W07 ruts help
import { wadeFactor, stepWet, footingFactor, pushCreep, towStep,
  towAttach, abandonVerdict, ROPE_LEN } from './sim/recovery'; // Drive28 B26 L4 W4.5; Drive56 w01 nearest-end tow attach
import { PickupFSM, parcelClass, boxGrips, topEdgeGrips, carryGripsLocal,
  carryCentreLocal, liftCentre, lowerCentre, lowerYaw, transitGrips, wristForGrip, wrapAngle, lerpAngle,
  spareParcelOnPickup, waitingParcelVisible, parcelDespawnOk, type SpareParcel, // Drive53 w02 spare swap; Drive56 w06 in-view despawn gate
  HANDOFF_S, handoffEase, pickupDt, spinePitchDeg,
  StepIn, AlignTurn, stanceGateOpen, StanceStallWatch,
  STEP_IN_GATE_M, ALIGN_GATE_RAD,
  reachEase, lerp3, norm as vnorm, stancePoint, carrySpeed, CLASSES,
  HAND_PHASE_LAG_S, type GripFrame, type PickupClass, type PickupFrame,
  type Vec3 } from './world/pickup'; // Drive38 P01 pickup FSM; Drive43 w02 handoff/yaw
import { PickupHandIk } from './world/pickupHandIk'; // Drive38 P01 hand IK
const audio = new GameAudio();

const params = new URLSearchParams(location.search);
const AUTO = params.has('auto'); // hands-off proof drive: ?auto=1
const TALK = params.has('talk'); // dialogue two-shot proof: ?talk=1 (see bottom)
const DEBUG = params.has('debug'); // ?debug=1: yaw/g/fps/draws line in HUD (hidden in normal play)
// Drive32 w33 proof cam
const proofCam = parseProofCam(params.get('camera') ?? params.get('cam'));
const PROOF_CAM = params.has('cam') || params.has('camera');
// Drive43 w09 capture staging: ?proof=1 installs window.__stage +
// window.__probe43 (below, after resetInterp). Normal play (no param)
// installs nothing and pays nothing. Staging is initial-condition
// injection only (teleport / entry speed / proof lens / pinned graze);
// physics, gait and behaviour after injection are the real sim, and
// the capture manifest labels every injected frame as such.
// Drive47 w14 (w08 P1): PROOF is excluded from the loadSave, opening
// and saveNow guards below — a staged pose must never overwrite (or
// even load/purge) a real save via the 2s autosave or pagehide.
const PROOF = params.has('proof');
// Title gate mounts after audio exists so the dismiss click/key is
// the gesture that calls audio.resume() (autoplay). Headless proof
// boots (?auto/?talk/?at/?sit/?passenger/?cam/?proof) have no click
// and must not wait. openingLive is the clock: the director object
// is constructed later for wake staging, but opening.update does not
// run until this flips — the opening starts only after the gesture.
const headlessBoot = AUTO || TALK || params.has('at')
  || params.has('sit') || params.has('passenger') || PROOF_CAM || PROOF;
let openingLive = headlessBoot;
if (!headlessBoot) {
  armTitle();
  installFocusResume();
  onTitleClear(() => { void audio.resume(); openingLive = true; });
} else {
  installFocusResume();
}
let stageCam: { p: [number, number, number];
  t: [number, number, number] } | null = null;
let stageFollow: { dist: number; yawOffDeg: number; camY: number;
  lookY: number } | null = null; // Drive81 lane02 tracking proof lens
let COARSE = matchMedia('(pointer:coarse)').matches; // touch labels in the controls hint
// Drive32 w23: primary pointer can change mid-session (tablet +
// trackpad plugged in); labels/hints must follow, CSS already does.
matchMedia('(pointer:coarse)').addEventListener?.('change',
  e => { COARSE = e.matches; });

const flags = parseRenderFlags(params);
const ladder = qualityLadder(flags);
const qAt = (level: number) => ladder[Math.min(level, ladder.length - 1)];
// P0: hard PCF, 28 m box, MSAA off. ?shadow=soft restores PCFSoft+44 m
// + legacy bias. ?shadow=2048 keeps the bigger map. ?shadow=0 disables
// the pass. ?aa=1 is the discrete-GPU MSAA opt-in (context flag; the
// governor cannot hot-swap it). Default max pixel ratio is 1 so 1080p
// stays at pr<=1; ?pr= still overrides. planRender counts MSAA only
// when ?aa=1, so the old 0.82 cap is the opt-in path, not the default.
const shadowMapSize = flags.map;
const aaOn = flags.aa;
const prRaw = params.get('pr');
const maxPr = prRaw
  ? Math.min(2, Math.max(.5, parseFloat(prRaw) || 1))
  : 1;
const renderer = new THREE.WebGLRenderer({ antialias: aaOn });
let renderPlan = planRender({ cssW: innerWidth, cssH: innerHeight,
  devicePixelRatio, maxPixelRatio: maxPr, shadowMapSize, antialias: aaOn });
// planRender floors at .75 so HUD text stays readable. An explicit
// ?pr= is a measurement override and wins, including ?pr=0.5.
if (prRaw) {
  const forced = Math.min(2, Math.max(.25, parseFloat(prRaw) || 1));
  renderPlan = { ...renderPlan, pixelRatio: forced };
}
renderer.setPixelRatio(renderPlan.pixelRatio);
renderer.setSize(innerWidth, innerHeight);
// Governor: 16.7 ms EMA for 2 s steps the ladder cheapest-first
// (aniso 4->2->1, soft->hard, shadow box/map, parked proxy, foliage
// cap). Recovery waits 8 s under 12 ms. 3 s boot grace. ?gov=0 freezes.
const GOV_ON = flags.govOn;
let gov: FpsGov = { level: 0, emaMs: 16.7, dwellS: 0, coolS: 3 };
let anisoSweep = 0;
renderer.shadowMap.enabled = flags.shadows;
renderer.shadowMap.type = flags.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; // h14: Neutral left paint/glass dead; ACES+env below
renderer.toneMappingExposure = GOLDEN.exposure; // Drive57 w05 (= FOG_DAY.expo)
appendToBody(renderer.domElement);

const scene = new THREE.Scene();
const { sun, trees, skyMat } = buildWorld(scene, { shadowMapSize });
applyQuality(sun, renderer, scene, qAt(0), flags.shadows);
const birds = initBirds(scene, { heightAt, // B46: 40 birds, 3 draws
  onScatter: (sp, n, x, z) => audio.scatterFlutter(sp, n, x, z) }); // Drive43 flutter wired
// Drive29 w09: 17 animals, +6 draws. Drive30 w03: capsule colliders
// in the singleton registry (hero/NPC blocked; vehicle resolve skips
// role 'animal', hitTest owns the consequence) + animal audio wired.
const animals = initAnimals(scene, { heightAt, registry,
  // Drive67 lane03: ridden horse reads the same ground truth as
  // tyres (surface grip/roll + canal/johad water + mud depth) —
  // was surface-blind, 60 km/h through water/crop/mud.
  groundAt: (x, z) => { const sf = surfaceAt(x, z);
    return { grip: sf.grip, roll: sf.roll,
      water: waterDepthAt(x, z), mud: mudDepthAt(x, z) }; },
  // Drive68 lane03: horse knocks cones/crates at capsule contact.
  onKnockProp: (id, vx, vz, x, z) => knockRoadProp(id, vx, vz, x, z, false, 500), // Drive68 lane10 horse mass
  onSound: (id, x, z, seed) => audio.animal(id, x, z, seed), // Drive43 individual pitch
  // Drive93 integrator: hoof strike/liftoff dust into the shared
  // dust pool, scaled by the canonical surface dust factor (pucca
  // dust=0 => no dust on tarmac; kachcha full). spawnDust is a
  // hoisted declaration; this fires only from the update loop,
  // after the pool arrays exist. Liftoff kicks harder (law in
  // gaitEvents.hoofDustStrength), count follows strength.
  onHoofDust: (_sp, x, z, strength, _kind, _leg) => {
    const sf = surfaceAt(x, z);
    const s = strength * sf.dust;
    if (s <= .02) return;
    const n = 1 + Math.round(s * 2);
    for (let i = 0; i < n; i++)
      spawnDust(x, heightAt(x, z), z, 0, 0, .25 + .75 * s, false, sf.kind);
  } });
const camels = initCamels(scene, { heightAt, registry }); // Drive94
const animalSkins = initAnimalSkins(scene, animals); // Drive95 GLB skins over clay
const colliderDebug = mountColliderDebug(scene, () => registry.all()); // w06: real classes/shapes
// Drive28 B11 depth: far 700->450 (sky dome r380 follows camera, day fog
// ends 320; far barely moves depth precision, near does). Near stays .1:
// chase pull-in only guarantees pullPad-pullSlack=.13m transient wall
// clearance and shakeMargin=.12, so near .25 would clip walls on swing/
// shake. Raising near needs camera squad: pullPad>=.47, shakeMargin>=.27.
const cam = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, .1, 450);
const chase = new ChaseCamera(cam);

// ---- Drive10 integration: surface model, skid marks, dust, lighting ----
// Worker A sim fields (slipAngle/lateralSlip/wheelSlip/yawRate/velAngle/
// setSurface) are read defensively via (v as any): everything below works
// on the pre-A sim (v.slip + latG + handbrake) and sharpens when A lands.
// B35 (L6 B1): mirror SURF/FIELD_RECTS/surfaceAt DELETED. Canonical
// surfaceAt + SURFACES live in world/height.ts; per-tyre sampler,
// dust, audio, skid, parked decel below all consume that one result.
let onFoot = false; // integrator: groundBumpy reads this during susp init (TDZ)
// Drive29 w05: centre surface mirror DELETED (surfNow/surfGrip/
// surfRoll/surfBump). It was the last second classifier in main.ts:
// dust rate/colour read the car-centre kind while tyres straddled
// edges, and the setSurface fallback fed centre grip to the sim.
// Every consumer now reads the per-tyre canonical sample below
// (sim grip/roll/bump, skid/smoke gates, dust, audio muffle/rumble);
// HUD debug asks surfaceAt directly. No surface state exists in
// main.ts beyond these per-tyre caches of height.ts truth.
// Drive14 per-tyre surface: smoothed [grip, roll, bump, dust] at
// FL FR RL RR, sampled at each contact patch (spec axle/track
// offsets, same geometry Suspension.step uses), plus the raw
// kind/grip for gates that must not lag an edge (paint/smoke).
const wheelSurfS: [number, number, number, number][] =
  [[1, 0, .12, 0], [1, 0, .12, 0], [1, 0, .12, 0], [1, 0, .12, 0]];
const rutStore = new RutStore(); // Drive29 w07: stamped mud ruts, +grip re-crossing
// Drive32 w10 per-tyre mud state from stepWaterStall (1 substep lag
// into updateSurface, which runs before the substep loop; grip
// smoothing absorbs it). gripScale = sunk-tyre mu collapse; pose =
// body heave/list/pitch from per-tyre sinkage.
let waterGripScale = [1, 1, 1, 1];
let waterPose = { sink: 0, list: 0, pitch: 0 };
const wheelSurfKind: SurfaceKind[] = ['pucca', 'pucca', 'pucca', 'pucca'];
const wheelGripRaw = [1, 1, 1, 1];
function updateSurface(dt: number) {
  if (onFoot) return; // footstep audio samples surfaceAt at the boot
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
  const lx = fz, lz = -fx; // left vector (suspension convention)
  const ht = Math.max(0, v.spec.track) / 2;
  const offs: [number, number][] = [[ht, v.spec.axleF], [-ht, v.spec.axleF],
    [ht, v.spec.axleR], [-ht, v.spec.axleR]]; // FL FR RL RR
  const d = Math.max(0, dt);
  for (let i = 0; i < 4; i++) {
    const px = v.x + lx * offs[i][0] + fx * offs[i][1];
    const pz = v.z + lz * offs[i][0] + fz * offs[i][1];
    const s = surfaceAt(px, pz);
    wheelSurfKind[i] = s.kind; wheelGripRaw[i] = s.grip;
    // Asymmetric blend: grip FALLS fast (rate 16, tau ~60ms) so a
    // ford/mud entry actually reaches the tyre — symmetric rate 5
    // attenuated the .55 ford dip to ~.65 at 60 km/h — and recovers
    // at rate 5 so leaving a patch does not snap. Roll rises fast
    // (drag onset), bump/dust keep the ~0.2s edge blend.
    // Drive29 w07 ruts help: own-rut bonus in wet kinds, capped at ford ceiling.
    const gripT = ((s.kind === 'ford' || s.kind === 'mud'
        || s.kind === 'water' || s.kind === 'johad')
      ? Math.min(RUT_GRIP_CAP, s.grip + rutStore.bonusAt(px, pz, simT))
      : s.grip) * (waterGripScale[i] ?? 1); // w10 sunk tyre shears mud
    const kGrip = 1 - Math.exp(-d * (gripT < wheelSurfS[i][0] ? 16 : 5));
    const kRoll = 1 - Math.exp(-d * (s.roll > wheelSurfS[i][1] ? 16 : 5));
    const k = 1 - Math.exp(-d * 5);
    wheelSurfS[i][0] += (gripT - wheelSurfS[i][0]) * kGrip;
    wheelSurfS[i][1] += (s.roll - wheelSurfS[i][1]) * kRoll;
    wheelSurfS[i][2] += (s.bump - wheelSurfS[i][2]) * k;
    wheelSurfS[i][3] += (s.dust - wheelSurfS[i][3]) * k;
  }
  const setW = (v as any).setWheelSurfaces;
  const setS = (v as any).setSurface;
  try {
    if (typeof setW === 'function') setW.call(v, wheelSurfS);
    else if (typeof setS === 'function') // mean of per-tyre truth
      setS.call(v,
        (wheelSurfS[0][0] + wheelSurfS[1][0] + wheelSurfS[2][0] + wheelSurfS[3][0]) / 4,
        (wheelSurfS[0][1] + wheelSurfS[1][1] + wheelSurfS[2][1] + wheelSurfS[3][1]) / 4,
        (wheelSurfS[0][2] + wheelSurfS[1][2] + wheelSurfS[2][2] + wheelSurfS[3][2]) / 4);
  } catch { /* sim mid-flight */ }
}
function groundBumpy(x: number, z: number): number {
  const h = heightAt(x, z);
  if (onFoot) return h;
  // Drive14: roughness amplitude from the surface AT the sampled
  // point — Suspension.step only samples at the four tyres, so a
  // tyre on grass gets grass roughness while its tarmac partner
  // stays smooth (was: centre surface set one amplitude for all).
  // Zero on tarmac (speed breakers already excite it), scaled by
  // surface + speed off-road. The amp step at an edge is <=~1.5cm
  // of ground noise — the verge lip the suspension should feel.
  const s = surfaceAt(x, z);
  if (s.kind === 'pucca') return h;
  const bumpAmp = s.bump * .028 * Math.min(1, Math.abs(v.speed) / 7);
  // Two wavelengths (~2.7m ruts + ~1.1m clods); same field for all tyres,
  // so front/rear hit the same bump a wheelbase apart like real ground.
  // Drive29 w05 tyre-float fix: this noise has NO visual counterpart
  // (drawn ground is heightAt), so its positive half lifted the
  // physics ground up to +39mm (ploughed, coeff sum 1.2 x amp .032)
  // above the drawn plane and the patch floated over invisible
  // crests. One-sided now: ruts/clod dips only, range
  // [-1.2*bumpAmp, 0] (same max dip as the old negative half) —
  // crests touch the drawn surface exactly, dips read as
  // soft-ground sinkage. Physics ground <= visual, always.
  const n = (Math.sin(x * 2.3 + z * 1.7) * .55
    + Math.sin(x * 5.3 - z * 3.9) * .3 + Math.sin((x - z) * 1.15) * .35) / 1.2;
  return h - bumpAmp * 1.2 * (.5 - .5 * n);
}
// Slip magnitude 0..~1 from whatever the sim exposes.
function slipMag(): number {
  // Drive12: v.slip is already beta in radians. Old lateralSlip term
  // treated vy (m/s) as radians (~14x inflation: screech .23 in a
  // gentle corner, saturated at full lock, discontinuous at 1.5).
  return Math.abs(v.slip);
}
// Drive16: longitudinal tyre saturation the .85 combined-slip gate
// missed — primary S brake sits at util .84 sustained (silent, no
// marks; only Shift .95 howled) and a full-throttle 1st-gear launch
// at .69-.75. brakePedal>.68 separates a real stop (pedal 1.0; even
// duty-.5 S-taps peak .83 and are genuinely hard braking) from
// gentle S-tap feathering (duty .33 peaks .56); launch is
// 1st gear + throttle + low speed so normal cornering (util .44-.69,
// gear 5) never qualifies.
function longSlipNow(throttle: number): boolean {
  return ((readout.brakePedal ?? 0) > .68 && v.speed > 2)
    || launchSlipNow(throttle);
}
// Drive37 X07: launch split out — wheelspin marks must start near
// standstill (util .69-.75 never cleared the old ws>.78 paint gate),
// while brake marks keep the crawl gate. paintGate owns thresholds.
function launchSlipNow(throttle: number): boolean {
  return throttle > 0 && readout.gear === 1 && readout.kmh < 28;
}
// DRIVE17 true-slip gates. wheelSlip is friction-ellipse utilisation:
// normal full-lock cornering saturates it (pickup ws .96@50kmh, .99@80,
// truck .94@50, auto .88@40, cycle .87@20, tractor .88@15) at only
// 3-6deg slip angle and ~0-3deg beta, so the old ws>.85 paint /
// (ws-.85) screech / beta screech howled and painted through ordinary
// corners (pickup 50kmh: screech .76, paint 339/360 frames; 15kmh
// beta 13deg of pure tight-turn geometry gave screech .91). Sliding
// that screeches/marks is alpha past the tyre peak (~7-9deg) WITH
// body slip (drift: alphaR ~16deg, beta ~12deg), or longitudinal
// saturation (S-brake long .84, Shift .95, hb-lock .77). Alpha alone
// spikes briefly on a low-speed steer yank while beta is still ~0,
// beta alone is geometry at crawl — the pair separates them.
const ramp01 = (x: number, a: number, b: number) =>
  Math.max(0, Math.min(1, (x - a) / (b - a)));
function latSlipPaint(i: number, ws: number): boolean {
  const a = (v as any).wheelAlphaDeg;
  if (!Array.isArray(a)) return ws > .85; // pre-drive17 sim fallback
  return Math.abs(a[i]) > 7 && slipMag() * 57.2958 > 4 && ws > .6;
}
function latScreech(i: number, ws: number): number {
  const a = (v as any).wheelAlphaDeg;
  if (!Array.isArray(a)) return ramp01(ws, .85, 1);
  const alpha = Math.abs(a[i]), betaDeg = slipMag() * 57.2958;
  return Math.max(
    // Drive25 2c: graded, not saturated — .45 at onset (beta8/alpha12),
    // 1.0 only deep (beta16/alpha18), so hold/counter/bite are audible.
    ramp01(alpha, 7, 12) * ramp01(betaDeg, 4, 8)
      * (.45 + .55 * ramp01(betaDeg, 8, 16) * ramp01(alpha, 12, 18)),
    // front-plough scrub at the limit (powerslide alphaF ~7-10deg,
    // beta ~2): faint squeal, capped, no paint. Steady full-lock
    // alpha <=4.8 pickup / 6.2 truck60 keeps this <=~.07.
    .65 * ramp01(ws, .85, 1) * ramp01(alpha, 5.5, 9));
}
function wheelSlipAt(i: number, handbrake: boolean): number {
  const a = v as any, ws = a.wheelSlip;
  if (Array.isArray(ws) && isFinite(ws[i])) {
    const w = Math.abs(ws[i]);
    return w > 1.5 ? Math.min(1, w / 7) : Math.min(1, w); // ratio or m/s
  }
  // Pre-A fallback: body slip on all tyres, rear lock under handbrake,
  // launch wheelspin (full throttle, low speed, 1st gear).
  let m = Math.min(1, slipMag() * 1.6 + Math.max(0, Math.abs(readout.latG) - .5));
  if (handbrake && i >= 2 && Math.abs(v.speed) > 3.5) m = Math.max(m, .95); // drive12: above .85 paint gate
  if (i >= 2 && Math.abs(v.speed) < 5 && readout.gear === 1
      && Math.abs(readout.accel) > 2.2) m = Math.max(m, .55);
  return m;
}
// Skid marks: pooled ribbon quads, one ring buffer for all tyres.
// Drive37 X07: surface-honest colour/alpha/life (world/skidMarks —
// black only on pucca, dirt furrow, grass pale streak, wet nothing),
// soft tread-streaked shader edges (was solid hard-edged rectangles),
// hold-then-fade (was linear from birth over 25s), joint-true ribbon,
// subdivided hitch steps, dirty-range uploads (was full-buffer
// position+colour+alpha every frame). 1 draw call, capped segments.
const SKID_MAX = 6000; // Million W04 pool no longer pops at 5.8s in 4-tyre drift
const skidPos = new Float32Array(SKID_MAX * 4 * 3);
const skidAlpha = new Float32Array(SKID_MAX * 4);
const skidBirth = new Float32Array(SKID_MAX).fill(-1e9);
const skidBase = new Float32Array(SKID_MAX);
const skidCol = new Float32Array(SKID_MAX * 4 * 3).fill(.015); // Drive29 rut/wet colour
const skidLife = new Float32Array(SKID_MAX).fill(60);
const skidHold = new Float32Array(SKID_MAX); // X07 full-strength seconds
const skidTread = new Float32Array(SKID_MAX * 4); // X07 tread bands on/off
const skidU = new Float32Array(SKID_MAX * 4); // X07 across-tyre coord
for (let i = 0; i < SKID_MAX; i++) skidU.set([0, 1, 0, 1], i * 4);
const RUT_HEAD0 = 4000; // skid 0-3999, ruts/wet 4000-5999 (B27 partition)
let rutHead = RUT_HEAD0;
// Drive29 water FX feed from stepWaterStall (spray was computed, never consumed)
let waterFx = { spray: [0,0,0,0], sub: [0,0,0,0], mud: [0,0,0,0], sink: 0, sinkTyre: [0,0,0,0], bow: 0 }; // w10 sinkTyre per corner
let tyreWet = 0; // 1 in water, sheds over ~25 m of travel (wet tracks)
const sprayAcc = [0,0,0,0];
let skidHead = 0, skidCount = 0;
// Drive63 lane14: empty FX pools submitted their full ring every
// frame (skid 12,000 + wake 1,800 tris at spawn, alpha 0). Track
// the used prefix per partition and drawRange to it; mesh hidden
// at zero. Once a rut lands the range covers both partitions
// (contiguous index), exactly as before.
let skidUsed = 0, rutUsed = false, wakeUsed = 0;
let skidMeshRef: THREE.Mesh | null = null, wakeMeshRef: THREE.Mesh | null = null;
{
  const idx = new Uint32Array(SKID_MAX * 6);
  for (let i = 0; i < SKID_MAX; i++) {
    const b = i * 4;
    idx.set([b, b + 1, b + 2, b + 1, b + 3, b + 2], i * 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(skidPos, 3));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(skidAlpha, 1));
  geo.setAttribute('aCol', new THREE.BufferAttribute(skidCol, 3));
  geo.setAttribute('aU', new THREE.BufferAttribute(skidU, 1));
  geo.setAttribute('aTread', new THREE.BufferAttribute(skidTread, 1));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 500);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -10, // B11 ladder L10 skid
    vertexShader: `attribute float aAlpha; attribute vec3 aCol;
      attribute float aU; attribute float aTread;
      varying float vA; varying vec3 vC; varying float vU; varying float vT;
      void main(){ vA = aAlpha; vC = aCol; vU = aU; vT = aTread;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    // X07 soft edge mirrors skidMarks.edgeAlpha (MARK_EDGE .30);
    // tread bands are longitudinal streaks across the patch width.
    fragmentShader: `varying float vA; varying vec3 vC;
      varying float vU; varying float vT;
      void main(){ float edge = smoothstep(0.0, .30, vU)
          * smoothstep(1.0, .70, vU);
        float band = 1.0 - vT * (.07 - .07 * cos((vU - .5) * 25.1327));
        float a = vA * edge; if (a <= .003) discard;
        gl_FragColor = vec4(vC * band, a); }`,
  });
  const skidMesh = new THREE.Mesh(geo, mat);
  skidMesh.name = 'fx-skid-marks';
  skidMesh.renderOrder = 10; skidMesh.frustumCulled = false; // B11 ladder L10
  geo.setDrawRange(0, 0); skidMesh.visible = false; skidMeshRef = skidMesh; // lane14
  scene.add(skidMesh);
  (window as any).__skidGeo = geo;
}
type SkidLast = { x: number; z: number; dx: number; dz: number } | null;
const skidLast: SkidLast[] = [null, null, null, null];
const rutLast: SkidLast[] = [null, null, null, null];
const skidMarking = [false, false, false, false]; // X07 hysteresis state
const skidStripDist = [0, 0, 0, 0]; // X07 feather-in distance per strip
const skidKind: (SurfaceKind | null)[] = [null, null, null, null];
const skidStampT = [-1e9, -1e9, -1e9, -1e9]; // Drive64 lane12 stamp rate gate
interface EmitOpts { col: [number, number, number]; base: number;
  life: number; hold: number; tread: number; rut?: boolean;
  stamp?: boolean } // Drive58 w04 stationary burnout patch
function emitSkid(i: number, x: number, z: number, dirX: number, dirZ: number,
                  halfW: number, opts: EmitOpts) {
  const lastArr = opts.rut ? rutLast : skidLast;
  const last = lastArr[i];
  if (!last) { lastArr[i] = { x, z, dx: dirX, dz: dirZ }; return; }
  let moved = Math.hypot(x - last.x, z - last.z);
  // Drive58 w04: a straight burnout's rear tyre barely translates
  // but lays a growing black patch — stamp a short segment under
  // the contact patch instead of waiting for .30m of travel.
  // Drive64 lane12: gated (burnoutStampDue) — ungated it stamped
  // every frame (120 seg/s, ring gone in ~33s, donut arcs at
  // frame spacing instead of .30m). Not due = keep accumulating
  // toward a normal segment; `last` is left untouched.
  if (moved < .30 && opts.stamp
      && burnoutStampDue(moved, simT - skidStampT[i])) {
    skidStampT[i] = simT;
    last.x = x - dirX * .30; last.z = z - dirZ * .30;
    last.dx = dirX; last.dz = dirZ; moved = .30;
  }
  if (moved < .30) return;
  // Teleport/respawn/long hitch: break the strip, never streak a quad
  // across the map (old code stretched one quad over any gap).
  if (moved > MARK_GAP_BREAK_M) {
    lastArr[i] = { x, z, dx: dirX, dz: dirZ }; return;
  }
  const geo = (window as any).__skidGeo as THREE.BufferGeometry;
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const colAttr = geo.getAttribute('aCol') as THREE.BufferAttribute;
  const treadAttr = geo.getAttribute('aTread') as THREE.BufferAttribute;
  // Subdivide hitch steps; each quad's start edge uses the previous
  // direction, end edge the current one, so consecutive segments share
  // an edge exactly (old code used current dir for both ends: wedge
  // gaps/overlaps all along a rotating drift arc).
  const n = segmentCount(moved);
  for (let s = 1; s <= n; s++) {
    const t0 = (s - 1) / n, t1 = s / n;
    const ax = last.x + (x - last.x) * t0, az = last.z + (z - last.z) * t0;
    const bx = last.x + (x - last.x) * t1, bz = last.z + (z - last.z) * t1;
    let adx = last.dx + (dirX - last.dx) * t0;
    let adz = last.dz + (dirZ - last.dz) * t0;
    let bdx = last.dx + (dirX - last.dx) * t1;
    let bdz = last.dz + (dirZ - last.dz) * t1;
    const al = Math.hypot(adx, adz) || 1, bl = Math.hypot(bdx, bdz) || 1;
    adx /= al; adz /= al; bdx /= bl; bdz /= bl;
    const apx = -adz * halfW, apz = adx * halfW;
    const bpx = -bdz * halfW, bpz = bdx * halfW;
    const head = opts.rut ? rutHead : skidHead;
    const o = head * 12;
    const corners: [number, number][] = [
      [ax - apx, az - apz], [ax + apx, az + apz],
      [bx - bpx, bz - bpz], [bx + bpx, bz + bpz]];
    for (let c = 0; c < 4; c++) {
      skidPos[o + c * 3] = corners[c][0];
      skidPos[o + c * 3 + 1] = heightAt(corners[c][0], corners[c][1]) + .018;
      skidPos[o + c * 3 + 2] = corners[c][1];
    }
    skidBirth[head] = simT;
    skidBase[head] = opts.base;
    skidLife[head] = opts.life;
    skidHold[head] = opts.hold;
    skidTread.fill(opts.tread, head * 4, head * 4 + 4);
    for (let c = 0; c < 4; c++) skidCol.set(opts.col, head * 12 + c * 3);
    posAttr.addUpdateRange(o, 12);
    colAttr.addUpdateRange(o, 12);
    treadAttr.addUpdateRange(head * 4, 4);
    if (opts.rut) rutHead = RUT_HEAD0 + (rutHead - RUT_HEAD0 + 1) % (SKID_MAX - RUT_HEAD0);
    else skidHead = (skidHead + 1) % RUT_HEAD0;
  }
  skidCount = SKID_MAX; // partitioned ring: fade loop scans all, alpha 0 = dead
  if (opts.rut) rutUsed = true;
  else skidUsed = Math.max(skidUsed, skidHead === 0 ? RUT_HEAD0 : skidHead);
  { const geo2 = (window as any).__skidGeo as THREE.BufferGeometry;
    geo2.setDrawRange(0, (rutUsed ? SKID_MAX : skidUsed) * 6); }
  last.x = x; last.z = z; last.dx = dirX; last.dz = dirZ;
  posAttr.needsUpdate = true;
  colAttr.needsUpdate = true;
  treadAttr.needsUpdate = true;
}
// Drive29 wake: 1 new draw, ring ribbon at water surface +.012,
// alpha fades 4 s, emitted only where depth>0.03 at both corners
// (never on decks/dry bank). Stern V read via widening half-width.
const WAKE_MAX = 900;
const wakePos = new Float32Array(WAKE_MAX * 4 * 3);
const wakeAlpha = new Float32Array(WAKE_MAX * 4);
const wakeBirth = new Float32Array(WAKE_MAX).fill(-1e9);
const wakeBase = new Float32Array(WAKE_MAX);
let wakeHead = 0, wakeLast: { x: number; z: number } | null = null;
{
  const idx = new Uint32Array(WAKE_MAX * 6);
  for (let i = 0; i < WAKE_MAX; i++) { const b = i * 4;
    idx.set([b, b + 1, b + 2, b + 1, b + 3, b + 2], i * 6); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(wakePos, 3));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(wakeAlpha, 1));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 500);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
    vertexShader: `attribute float aAlpha; varying float vA;
      void main(){ vA = aAlpha;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying float vA;
      void main(){ if (vA <= .003) discard;
        gl_FragColor = vec4(vec3(.82, .88, .84), vA); }` });
  const wake = new THREE.Mesh(geo, mat);
  wake.name = 'fx-wake';
  wake.renderOrder = 9; wake.frustumCulled = false; scene.add(wake);
  geo.setDrawRange(0, 0); wake.visible = false; wakeMeshRef = wake; // lane14
  (window as any).__wakeGeo = geo;
}
function emitWake(x: number, z: number, dirX: number, dirZ: number,
                  halfW: number, strength: number) {
  if (!wakeLast) { wakeLast = { x, z }; return; }
  if (Math.hypot(x - wakeLast.x, z - wakeLast.z) < .35) return;
  const px = -dirZ, pz = dirX, o = wakeHead * 12;
  const corners: [number, number][] = [
    [wakeLast.x - px * halfW * .6, wakeLast.z - pz * halfW * .6],
    [wakeLast.x + px * halfW * .6, wakeLast.z + pz * halfW * .6],
    [x - px * halfW, z - pz * halfW], [x + px * halfW, z + pz * halfW]];
  for (const [cx, cz] of corners)
    if (waterDepthAt(cx, cz) <= .03) { wakeLast = { x, z }; return; } // clip dry/deck
  for (let c = 0; c < 4; c++) {
    wakePos[o + c * 3] = corners[c][0];
    wakePos[o + c * 3 + 1] = heightAt(corners[c][0], corners[c][1])
      + waterDepthAt(corners[c][0], corners[c][1]) + .012;
    wakePos[o + c * 3 + 2] = corners[c][1];
  }
  wakeBirth[wakeHead] = simT; wakeBase[wakeHead] = .5 * strength;
  wakeHead = (wakeHead + 1) % WAKE_MAX; wakeLast = { x, z };
  wakeUsed = Math.max(wakeUsed, wakeHead === 0 ? WAKE_MAX : wakeHead);
  { const wg = (window as any).__wakeGeo as THREE.BufferGeometry;
    wg.setDrawRange(0, wakeUsed * 6);
    if (wakeMeshRef) wakeMeshRef.visible = true; }
  const geo = (window as any).__wakeGeo as THREE.BufferGeometry;
  (geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
}
// Dust: pooled soft points kicked up off-road / on wheelspin. 1 draw.
const DUST_MAX = 700;
const dustPos = new Float32Array(DUST_MAX * 3);
const dustCol = new Float32Array(DUST_MAX * 3);
const dustAlpha = new Float32Array(DUST_MAX);
const dustSize = new Float32Array(DUST_MAX);
const dustVel = new Float32Array(DUST_MAX * 3);
const dustLife = new Float32Array(DUST_MAX); // remaining s; <=0 dead
const dustSpan = new Float32Array(DUST_MAX).fill(1);
const dustKind = new Uint8Array(DUST_MAX); // Drive29: 0 dust/smoke, 1 water, 2 mud roost; Drive32 v04: 3 exhaust soot
let dustHead = 0, dustAcc = 0;
{
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  geo.setAttribute('aCol', new THREE.BufferAttribute(dustCol, 3));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(dustAlpha, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(dustSize, 1));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 500);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aCol; attribute float aAlpha; attribute float aSize;
      varying vec3 vC; varying float vA;
      void main(){ vC = aCol; vA = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * 320.0 / max(1.0, -mv.z);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vC; varying float vA;
      void main(){ vec2 q = gl_PointCoord - .5;
        float fall = smoothstep(.5, .08, length(q));
        if (vA * fall <= .004) discard;
        gl_FragColor = vec4(vC, vA * fall); }`,
  });
  const dust = new THREE.Points(geo, mat);
  dust.renderOrder = 11; dust.frustumCulled = false; // B11 ladder top: points, depthTest on, no offset
  scene.add(dust);
  (window as any).__dustGeo = geo;
}
function spawnDust(x: number, y: number, z: number, vx: number, vz: number,
                   strength: number, smoke = false,
                   kind: SurfaceKind | number = 0) { // w05 per-tyre kind; w07 1=water 2=mud
  const wet = kind === 1 || kind === 2 ? kind : 0;
  const i = dustHead; dustHead = (dustHead + 1) % DUST_MAX;
  dustKind[i] = wet;
  dustPos.set([x + (Math.random() - .5) * .3, y + .12, z + (Math.random() - .5) * .3], i * 3);
  dustVel.set([vx * .25 + (Math.random() - .5) * 1.2,
    .7 + Math.random() * 1.3 * strength,
    vz * .25 + (Math.random() - .5) * 1.2], i * 3);
  // Dry Haryana dust: pale tan on dirt, greyer-green flecks on grass.
  const g = kind === 'grass' ? .12 : 0; // w05: emitting tyre's kind
  if (wet === 1) dustCol.set([.75, .82, .85], i * 3); // w07 water spray
  else if (wet === 2) dustCol.set([.23, .16, .10], i * 3); // w07 mud roost
  else if (smoke) dustCol.set([.82, .82, .84], i * 3); // Drive25 2b grey tyre smoke
  else if (kind === 'crop') dustCol.set([.78, .63, .33], i * 3); // Drive68 sarson pollen / straw ochre
  else dustCol.set([.72 - g, .62, .44 + g * .5], i * 3);
  dustSpan[i] = dustLife[i] = wet ? .35 + Math.random() * .55
    : .9 + Math.random() * 1.5;
  if (wet) dustVel[i * 3 + 1] = 1.2 + Math.random() * 2 * strength; // droplets arc, then fall
  dustSize[i] = (wet ? .28 : .5) + strength * (wet ? .5 : .9);
}
// Drive32 v04 tractor stack smoke: same pool, 0 new draws.
// rate/dark from sim/exhaust (load/lug truth, not throttle alone).
let exhaustAcc = 0, exhaustDarkNow = 0, inputThrottleNow = 0;
let prevExhaustDark = 0; // Drive239 sound Slice B tip-in burst edge
let thrSm = 0, steerSm = 0; // Drive239 movement P0-2 analog ramp state
const slewTo = (cur: number, tgt: number, rate: number, dt: number) =>
  cur + Math.max(-rate * dt, Math.min(rate * dt, tgt - cur));
function spawnExhaust(x: number, y: number, z: number,
                      vx: number, vz: number, dark: number,
                      vy = 1.7 + Math.random() * 1.1 + dark * .8) {
  const i = dustHead; dustHead = (dustHead + 1) % DUST_MAX;
  dustKind[i] = 3;
  dustPos.set([x + (Math.random() - .5) * .08, y, z + (Math.random() - .5) * .08], i * 3);
  // Drive239 sound Slice B: caller passes final vx/vz (tractor stack
  // passes vel*.18 = same numbers as before; tailpipe passes rearward
  // jet + low vy). Stack jet mostly vertical via default vy.
  dustVel.set([vx + (Math.random() - .5) * .35, vy,
    vz + (Math.random() - .5) * .35], i * 3);
  const g = .46 - .34 * dark; // pale haze -> near-black soot
  dustCol.set([g, g * .98, g * .94], i * 3);
  dustSpan[i] = dustLife[i] = .8 + Math.random() * .7;
  dustSize[i] = .32 + dark * .45;
}
function updateSkidDust(dt: number, ix: number, iz: number, ih: number,
                        handbrake: boolean, longSlip: boolean,
                        launch: boolean) {
  // Fade skid alphas: hold-then-fade (X07), upload only the changed
  // span — during hold, alpha is constant and nothing uploads at all.
  let lo = -1, hi = -1;
  if (skidMeshRef) skidMeshRef.visible = skidUsed > 0 || rutUsed;
  for (let i = 0; i < skidCount; i++) {
    const a = markFadeAlpha(skidBase[i], simT - skidBirth[i],
      skidHold[i], skidLife[i]);
    if (skidAlpha[i * 4] !== a) {
      skidAlpha.fill(a, i * 4, i * 4 + 4);
      if (lo < 0) lo = i;
      hi = i;
    }
  }
  if (lo >= 0) {
    const geo = (window as any).__skidGeo as THREE.BufferGeometry;
    const alphaAttr = geo.getAttribute('aAlpha') as THREE.BufferAttribute;
    alphaAttr.addUpdateRange(lo * 4, (hi - lo + 1) * 4);
    alphaAttr.needsUpdate = true;
  }
  const spec = SPECS[v.id];
  const fx = Math.sin(ih), fz = Math.cos(ih), lx = fz, lz = -fx; // left = +x local
  const vel = v.velocity();
  const spd = Math.hypot(vel.vx, vel.vz);
  const dirX = spd > .5 ? vel.vx / spd : fx, dirZ = spd > .5 ? vel.vz / spd : fz;
  // Drive16: no marks/dust mid-flight (screech was gated drive15,
  // paint was not — a handbrake jump streaked the ground below).
  const airborne = !!(suspPose as any).airborne;
  // Drive32 v04 tractor exhaust, Drive239 sound Slice B ungated:
  // every vehicle emits from its tailpipe (tractor stack unchanged);
  // sim/exhaust law already complete, cycle rate 0 spawns nothing.
  if (!onFoot) {
    const ex = exhaustSmoke(v.id, { throttle: inputThrottleNow,
      rpmFrac: readout.rpmFrac, grade: v.grade, gear: readout.gear,
      shifting: readout.shifting, loadKg: v.loadKg });
    exhaustDarkNow = ex.dark;
    // Rate cap is the pool guard: ≤45/s × ≤1.5s life ≈ 68 live
    // kind-3 < 15% of DUST_MAX 700; drift smoke never starves.
    // Accumulator cap also stops tab-switch dt burst-spawn (v04b).
    exhaustAcc = Math.min(4, exhaustAcc
      + (ex.rate > 0 ? 5 + 40 * ex.rate : 0) * dt);
    const stack = v.id === 'tractor';
    const [sx, sy, sz] = stack ? TRACTOR_STACK
      : [spec.track * .32, .32, spec.axleR - .6]; // tailpipe: rear, low, offside
    const wx = ix + fx * sz + lx * sx, wz = iz + fz * sz + lz * sx;
    const jet = 1.5 + 3 * ex.rate; // rearward exhaust velocity m/s
    while (exhaustAcc >= 1) { exhaustAcc -= 1;
      if (stack) spawnExhaust(wx, suspPose.heave + sy, wz,
        vel.vx * .18, vel.vz * .18, ex.dark);
      else spawnExhaust(wx, heightAt(wx, wz) + sy, wz,
        vel.vx * .18 - fx * jet, vel.vz * .18 - fz * jet, ex.dark,
        .6 + Math.random() * .5);
    }
    // Diesel tip-in soot burst: dark crossing .55 upward (load
    // event, sim/exhaust law) puffs once, the classic read.
    if (prevExhaustDark < .55 && ex.dark >= .55)
      for (let i = 0; i < 8; i++)
        spawnExhaust(wx, (stack ? suspPose.heave : heightAt(wx, wz)) + sy,
          wz, vel.vx * .18 - (stack ? 0 : fx * jet),
          vel.vz * .18 - (stack ? 0 : fz * jet), 1,
          stack ? undefined : .8 + Math.random() * .6);
    prevExhaustDark = ex.dark;
  } else { exhaustDarkNow = 0; exhaustAcc = 0; prevExhaustDark = 0; }
  const waterActive = waterFx.sub.some(d => d > .02) || waterFx.mud.some(m => m > .03);
  const burnNow = (readout.burnout ?? 0) > .05; // Drive58 w04
  if (!onFoot && !airborne && (spd > .8 || waterActive || burnNow)) { // X07: launch marks + slow ruts enter below old 2.2 gate; paintGate keeps crawl negatives
    const corners: [number, number][] = v.id === 'auto' // Drive26 W12 single front tyre
      ? [[spec.axleF, 0], [spec.axleF, 0], [spec.axleR, spec.track / 2], [spec.axleR, -spec.track / 2]]
      : spec.track > .2
      ? [[spec.axleF, spec.track / 2], [spec.axleF, -spec.track / 2],
         [spec.axleR, spec.track / 2], [spec.axleR, -spec.track / 2]]
      : [[spec.axleF, 0], [spec.axleF, 0], [spec.axleR, 0], [spec.axleR, 0]];
    for (let i = 0; i < 4; i++) {
      if ((spec.track <= .2 && i % 2 === 1) || (v.id === 'auto' && i === 1)) continue;
      const wx = ix + fx * corners[i][0] + lx * corners[i][1];
      const wz = iz + fz * corners[i][0] + lz * corners[i][1];
      const ws = wheelSlipAt(i, handbrake);
      // Per-tyre surface kind (raw canonical, Drive29 w05: not the
      // smoothed value, so the mark changes the frame the patch
      // leaves the tar). Drive37 X07: paintGate + MARK_STYLES replace
      // grip>=.8 — that painted kachcha/kharanja pure black and left
      // grass/patri/bund/crop traceless. Drive16/17/21/27 slip
      // thresholds inside paintGate are unchanged; launch added.
      const longAt = (v as any).wheelLongSlip?.[i] ?? 0;
      const alphaDeg = Math.abs((v as any).wheelAlphaDeg?.[i] ?? 0);
      // Drive25 2d: intensity = true slip, not saturated ws;
      // catch bite thins the mark as the rear regrips. Drive27 W11
      // graded long term: HB .62, S/Shift unchanged at .8.
      const inten = Math.max(
        ramp01(alphaDeg, 7, 17) * ramp01(slipMag() * 57.2958, 3, 12),
        longAt > .78 ? .8 : ramp01(longAt, .38, .75) * .8) // Drive42 w02: inten ramp matches per-vehicle HB long slip (see skidMarks paintGate)
        * (1 - .5 * ((v as any).driftState?.catchK ?? 0));
      const kind = wheelSurfKind[i];
      const style = MARK_STYLES[kind];
      // Drive50 w16 per-tyre contact: global airborne gated all
      // four, but one lifted corner (crest/ledge/step shove) kept
      // painting + smoking on lagged slip. contacts[i] is this
      // tyre's truth (centre tyres: both front corners sample the
      // centreline, skipped odd index never reads it).
      const tyreContact = suspPose.contacts[i] ?? true;
      // Drive63 lane12: driven-axle truth (sedan FWD front) for
      // burnout/launch paint + smoke + stamp — rear-only left
      // the sedan spinning its fronts with no mark or smoke.
      const drivenTyre = (spec.driveF ?? 0) > .5 ? i < 2 : i >= 2;
      const latP = latSlipPaint(i, ws);
      const gate = paintGate({ kind, spd, latPaint: latP,
        longAt, longSlip, launch, ws, handbrake, rear: i >= 2,
        driven: drivenTyre,
        cycleFront: v.id === 'cycle' && i < 2, contact: tyreContact,
        burnout: burnNow }); // Drive58 w04
      const wasMarking = skidMarking[i];
      // Hysteresis: start on gate+inten>.25, feather tail to .12.
      // Lift-off cuts the strip at once (no streak under an airborne
      // tyre, feather restarts on touchdown), it does not feather.
      skidMarking[i] = tyreContact && nextMarking(wasMarking, inten, gate,
        latP && handbrake ? .08 : .25,
        latP && handbrake ? .05 : .12) && !!style;
      if (skidMarking[i] && style) {
        if (!wasMarking || skidKind[i] !== kind) {
          // New strip / surface change: break, never colour a quad
          // for the wrong ground; feather-in restarts.
          skidLast[i] = null; skidStripDist[i] = 0; skidKind[i] = kind;
        }
        const halfW = v.id==='cycle'?.025:v.id==='scooter'||v.id==='bike'?.05:v.id==='auto'?.06:v.id==='tractor'?(i>=2?.19:.07):v.id==='truck'?.14:v.id==='lorry'?.12:.11; // Drive23 per-tyre skid width
        emitSkid(i, wx, wz, dirX, dirZ, scrubHalfW(halfW, alphaDeg),
          { col: style.col,
            base: markBaseAlpha(style, inten, skidStripDist[i]),
            life: style.lifeS, hold: style.holdS, tread: style.tread,
            stamp: burnNow && drivenTyre }); // Drive58 w04 patch under spinning tyre
        // Burnout feather-in runs on wheelspin, not ground travel.
        skidStripDist[i] += (burnNow && drivenTyre
          ? (readout.wheelSpin ?? 0) : spd) * dt;
      } else { skidLast[i] = null; skidKind[i] = null; }
      // Drive25 2b: tarmac tyre smoke — contact-patch read for drift,
      // reuses dust pool (0 new draws). Raw per-tyre kind pucca =
      // tarmac (w05: kind, not smoothed grip >=.95 lagging an edge).
      // Drive27 W11: longitudinal lock smoked never — HB-straight and
      // S/Shift stops painted + screeched with zero smoke (probe:
      // paint 150/85/74f, smoke 0f). Rear HB lock and any-tyre brake
      // lock (long>.82; launch .74 stays smokeless like its paint)
      // now smoke graded; lateral drift smoke stays rear-only.
      const latSmoke = i >= 2 && latSlipPaint(i, ws)
        ? ramp01(Math.abs((v as any).wheelAlphaDeg[i]), 7, 16)
          * ramp01(slipMag() * 57.2958, 4, 14) : 0;
      const longSmoke = v.id !== 'cycle'
        && ((handbrake && i >= 2 && longAt > .58) || longAt > .82)
        ? ramp01(longAt, .58, .85) * .85 : 0;
      const smokeI = Math.max(latSmoke, longSmoke,
        burnNow && drivenTyre ? (readout.burnout ?? 0) : 0); // Drive58 w04 tyre smoke, Drive63 driven axle
      if (tyreContact && wheelSurfKind[i] === 'pucca' && smokeI > 0) { // w16: no smoke off a lifted tyre
        const inten = smokeI;
        dustAcc += 55 * inten * dt; // ~55/s/tyre at full slip, pool 700
        while (dustAcc >= 1) { dustAcc -= 1;
          spawnDust(wx, heightAt(wx, wz), wz, -vel.vx, -vel.vz,
            .35 + .65 * inten, true, wheelSurfKind[i]); }
      }
      // Dust: off-road roost + wheelspin smoke-dust on dirt.
      // Drive29 w05: THIS tyre's canonical dust/bump (wheelSurfS
      // [3]/[2]) — centre surfNow/surfBump roosted from a grass
      // tyre when the centre sat on dirt and vice versa.
      // Drive72 lane09: dustRoost law (was spd/9 + spd/12 inline,
      // saturated 32/43kmh — 40 and 80 offroad threw identical dust).
      const roost = dustRoost(spd, wheelSurfS[i][3], wheelSurfS[i][2], ws);
      if (i >= 2 && roost.rate > 0) {
        dustAcc += roost.rate * dt * .5;
        while (dustAcc >= 1) {
          dustAcc -= 1;
          spawnDust(wx, heightAt(wx, wz), wz, -vel.vx, -vel.vz,
            roost.strength, false, wheelSurfKind[i]);
        }
      }
      // Drive29 per-tyre spray/roost from WaterModel truth (B27 §2):
      // rate from submersion spray + wheelspin in mud; bogged roost
      // at standstill is the stuck read. 0 new draws (dust pool).
      const spinK = Math.max(0, Math.min(.55, longAt - .45)) / .55;
      const sprayRate = Math.min(160, 90 * waterFx.spray[i]
        + (waterFx.mud[i] > .03 ? 140 * spinK : 0));
      if (sprayRate > 0) {
        sprayAcc[i] += sprayRate * dt;
        while (sprayAcc[i] >= 1) { sprayAcc[i] -= 1;
          const muddy = waterFx.mud[i] > .08 && spinK > .2;
          spawnDust(wx, heightAt(wx, wz) + waterFx.sub[i], wz,
            -vel.vx, -vel.vz, Math.min(1, .3 + waterFx.spray[i] + spinK * .5),
            false, muddy ? 2 : 1); }
      }
      // Drive29 ruts + wet tracks (B27 §4): stamp in mud (grip help
      // via rutStore), damp sheen on exit while tyres still wet.
      const halfWr = (v.id==='cycle'?.025:v.id==='scooter'||v.id==='bike'?.05:v.id==='auto'?.06
        :v.id==='tractor'?(i>=2?.19:.07):v.id==='truck'?.14:v.id==='lorry'?.12:.11) * 1.15;
      if (waterFx.mud[i] > .03 && spd > .3) {
        const inten = Math.max(.25, Math.min(.9, // w10: THIS tyre's rut depth
          .3 + (waterFx.sinkTyre[i] ?? waterFx.sink) * 2 + waterFx.mud[i]));
        emitSkid(i, wx, wz, dirX, dirZ, halfWr,
          { col: [.16, .11, .07], base: Math.min(.9, inten),
            life: 180, hold: 120, tread: 0, rut: true });
        rutStore.stamp(wx, wz, dirX, dirZ, halfWr, simT, inten);
      } else if (tyreWet > .15 && spd > .5) {
        emitSkid(i, wx, wz, dirX, dirZ, halfWr,
          { col: [.30, .27, .22], base: Math.min(.9, .3 * tyreWet),
            life: 60, hold: 30, tread: 0, rut: true });
      } else rutLast[i] = null;
    }
  } else for (let i = 0; i < 4; i++) { skidLast[i] = null; rutLast[i] = null; skidMarking[i] = false; skidKind[i] = null; }
  // Drive29 wake + wetness: bow/stern ribbon while moving in water;
  // stationary bogged = wake decays, spray continues (stuck read).
  if (!onFoot && !airborne && Math.abs(v.speed) > .8
      && waterFx.sub.some(d => d > .05)) {
    tyreWet = 1;
    const back = v.speed > 0 ? spec.axleR : spec.axleF; // reverse flips side
    emitWake(ix + fx * back, iz + fz * back, dirX, dirZ,
      Math.max(.45, spec.track / 2 + .35),
      Math.min(1, Math.abs(v.speed) / 6 + waterFx.bow * 2));
  } else { wakeLast = null;
    tyreWet = Math.max(0, tyreWet - spd * dt / 25); }
  { let anyWake = false;
    for (let i = 0; i < WAKE_MAX; i++) {
      const age = simT - wakeBirth[i];
      const a = age >= 4 ? 0 : wakeBase[i] * (1 - age / 4);
      if (wakeAlpha[i * 4] !== a) { wakeAlpha.fill(a, i * 4, i * 4 + 4); anyWake = true; }
    }
    if (anyWake) { const geo = (window as any).__wakeGeo as THREE.BufferGeometry;
      (geo.getAttribute('aAlpha') as THREE.BufferAttribute).needsUpdate = true; } }
  // Age dust particles.
  let anyDust = false;
  for (let i = 0; i < DUST_MAX; i++) {
    if (dustLife[i] <= 0) { if (dustAlpha[i] !== 0) { dustAlpha[i] = 0; anyDust = true; } continue; }
    dustLife[i] -= dt; anyDust = true;
    const o = i * 3, kind = dustKind[i];
    const drag = Math.exp(-dt * (kind === 3 ? 1.1 : kind ? .4 : 1.6));
    dustVel[o] *= drag; dustVel[o + 2] *= drag;
    // Drive29: water/mud fall under gravity; dust billows up as before.
    dustVel[o + 1] = kind === 3 ? dustVel[o + 1] * drag + dt * .9 // soot rises
      : kind ? dustVel[o + 1] - dt * 9.8 * (kind === 1 ? .85 : 1)
      : dustVel[o + 1] * drag + dt * .35;
    dustPos[o] += dustVel[o] * dt;
    dustPos[o + 1] += dustVel[o + 1] * dt;
    dustPos[o + 2] += dustVel[o + 2] * dt;
    dustSize[i] += dt * (kind === 3 ? 1.15 : kind ? .4 : 1.5); // droplets barely grow; dust expands
    const lf = Math.max(0, dustLife[i] / dustSpan[i]);
    dustAlpha[i] = (kind === 3 ? .5 : kind === 1 ? .55 : kind === 2 ? .8 : .34) * Math.sin(Math.PI * Math.min(1, lf * 1.15));
  }
  if (anyDust) {
    const geo = (window as any).__dustGeo as THREE.BufferGeometry;
    for (const n of ['position', 'aCol', 'aAlpha', 'aSize'])
      (geo.getAttribute(n) as THREE.BufferAttribute).needsUpdate = true;
  }
}
// Lighting stack tune (world already ships sky dome/fog/hemi/sun/env
// gradient from testLoop): PMREM the sky gradient so glossy paint/glass
// get roughness-correct reflections (RoomEnvironment skipped on purpose:
// indoor reflections on a Haryana village read wrong), exposure/hemisphere
// balance, shadow softness, ground/road roughness floor via traversal.
{
  try {
    const envTex = scene.environment as THREE.Texture | null;
    if (envTex) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromEquirectangular(envTex).texture;
      pmrem.dispose();
    }
  } catch { /* raw gradient env stays; never brick the scene */ }
  scene.traverse(o => {
    // Drive25 merge: no hemi/sun/shadow overrides here — testLoop's
    // authored lighting (hemi .65, sun normalBias .02) was being stomped.
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        const std = mat as THREE.MeshStandardMaterial;
        if (std.isMeshStandardMaterial) {
          // Matte earth/tar: kill accidental mirror sheen on ground/road
          // (paint arrives later via GLB and keeps its own clearcoat).
          if (std.roughness < .6 && std.metalness < .1) std.roughness = .72;
          std.envMapIntensity = Math.min(std.envMapIntensity ?? 1, .55);
        }
      }
    }
  });
}
// Real character shadows: assets.ts disables castShadow + adds a blob.
// Re-enable on the merged skinned meshes and HIDE the blob (verifier F:
// real shadow + blob = double shadow), re-checked periodically so
// hijack NPCs get it too. Also hides any stray 'Icosphere' mesh
// (verifier flag: 1.9x2x2m at origin in character source files). This
// traversal runs in main AFTER assets.ts mergeSkinned, so it cannot
// break the merge: merged cast is one unnamed SkinnedMesh; a stray
// non-skinned Icosphere would survive mergeSkinned untouched and is
// hidden here. (Shipped GLBs checked 2026-12-19: no Icosphere node/
// mesh/material and no ~2m primitive in hero/npc GLBs — belt & braces
// for re-exported assets.)
let shadowT = 0;
function enableCastShadows(dt: number) {
  shadowT -= dt;
  if (shadowT > 0) return;
  shadowT = .6;
  const roots: THREE.Object3D[] = [hero.group, ...npcs.map(n => n.person.group)];
  for (const r of roots) {
    let castOn = false;
    r.traverse(o => {
      if (/icosphere/i.test(o.name)) { o.visible = false; return; }
      const m = o as THREE.Mesh;
      if (m.isMesh && !(m.material as THREE.Material)?.transparent
          && (m.material as THREE.MeshStandardMaterial)?.isMeshStandardMaterial) {
        // Drive30 w02: hero kit prims (satchel/straps/brass/paper, 6
        // draws) don't cast — the body shadow covers them.
        m.castShadow = !/kit/i.test(o.parent?.name ?? '');
        castOn = true;
      }
    });
    if (castOn) r.traverse(o => { // blob = transparent MeshBasicMaterial disc
      const m = o as THREE.Mesh;
      if (m.isMesh && (m.material as THREE.MeshBasicMaterial)?.isMeshBasicMaterial
          && (m.material as THREE.Material).transparent) m.visible = false;
    });
  }
}

// Player state. Spawn on south straight heading east (+X), clear of traffic.
const v = new Vehicle('pickup');
{ // spawn in left lane, aligned to tangent (Gate0: was on centreline, 10° off)
  const t = -0.35, cx = Math.sin(t) * LOOP.a, cz = Math.cos(t) * LOOP.b;
  let nx = cx / (LOOP.a * LOOP.a), nz = cz / (LOOP.b * LOOP.b);
  const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
  v.x = cx - nx * 1.8; v.z = cz - nz * 1.8;
  v.heading = Math.atan2(LOOP.a * Math.cos(t), -LOOP.b * Math.sin(t));
}
chase.yaw = v.heading;
// Save/load (Phase 4 pulled forward): restore pos/vehicle/shor unless ?auto/?fresh
let savedShor = 0; let savedMission: any = null;
let savedFootOffset = 0; // Drive62 lane12: roof save must not reload inside the building
let pendingFleetGone: string[] = []; // Drive36 w08: restore/opening cap despawns, noticed once HUD shows
let pendingSeedGone: string[] = []; // Drive72 lane04: seeded gaadi that found no clear ground, noticed once HUD shows
if (!AUTO && !TALK && !PROOF && !params.has('fresh')) { // Drive47 w14: ?proof=1 boot touches no save (no load/purge)
  // Drive27 W07: storage in save.ts (legacy purge, first VALID save
  // wins: drive25 else drive23); applying it stays here.
  const sv = loadSave();
  if (sv) { try {
    v.switch(sv.id); [v.x, v.z] = clampWorld(sv.x, sv.z); // v08 ring450 bounds
    v.heading = isFinite(sv.heading) ? sv.heading : v.heading;
    savedMission = sv; savedShor = isFinite(sv.shor) ? Math.max(0, Math.min(100, sv.shor)) : 0; chase.yaw = v.heading;
    savedFootOffset = sv.onFoot && typeof sv.footOffset === 'number' && isFinite(sv.footOffset)
      ? Math.max(0, Math.min(9, sv.footOffset)) : 0; // Drive62 lane12; legacy save = 0 (ground/interior, unchanged)
  } catch { /* corrupt storage: never brick; defaults stand */ } }
}
if (params.has('at')) { const [ax, az, ah] = (params.get('at') || '').split(',').map(Number);
  if (isFinite(ax) && isFinite(az)) { v.x = ax; v.z = az; if (isFinite(ah)) v.heading = ah; chase.yaw = v.heading; } } // proof-shot placement
// Drive28 B55: opening director. Fresh/no-save (or ?fresh) starts
// 'wake'; a save carrying openingBeat resumes it; any other save is
// a returning player = 'off', zero opening. Proof sessions off.
const opening = new OpeningDirector(AUTO || TALK || params.has('at')
  || params.has('sit') || params.has('passenger') || PROOF_CAM || PROOF ? 'off' // Drive32 v06/w33 proof staging; Drive47 w14 ?proof=1 too
  : openingStartBeat(savedMission, params.has('fresh')));
const openingSpawn = OPENING_STAGE.spawn;
// w86: tap-W lesson director; learned flag persists across sessions
// so a player who found the rhythm is never re-taught. Proof
// sessions start retired (AUTO taps v.tap directly, never noteTap).
const pedalTeach = new PedalTeach(AUTO || TALK || !!savedMission?.pedalLearned); // Drive30 w01 south of forecourt, framed
const brakeTeach = new BrakeTeach(); // Drive35: curve warning + village-entry sign, physics untouched
const canalTeach = new CanalTeach(); // Drive37 X01: staged canal extraction lesson, physics untouched
void preloadVehicles(); // drive3: all 6 GLBs up front, 1-6 never shows a fallback
let paintVariantSeq = 0; // B33: rotate paint variants across spawns/switches
// Drive68 lane11: EVERY vehicle instance gets seated dressing
// (contact props/code steering wheel/clear glass) at spawn and
// again after the async GLB swap — traffic/parked cabs were
// hollow shells with the occupant sitting on air, and a
// never-driven sedan/lorry kept its fallback tub inside the GLB
// cabin. All vehicleMesh creation goes through here.
function spawnVehicleMesh(id: VehicleId, variant = 0,
    parkedTier = false): THREE.Group {
  const m = vehicleMesh(id, variant, { parkedTier });
  dressVehicle(m, id);
  m.userData.onLoaded = () => dressVehicle(m, id);
  return m;
}
let mesh = spawnVehicleMesh(v.id); scene.add(mesh);
const susp = new Suspension(SPECS[v.id].suspHz, SPECS[v.id].suspTravel,
  SPECS[v.id].wheelbase, SPECS[v.id].track, SPECS[v.id].axleF, SPECS[v.id].axleR,
  SPECS[v.id].wheelHz, v.id === 'tractor', v.id === 'auto'); // v04 rigid / X06 centre front
let suspPose = susp.step(1 / 60, v.x, v.z, v.heading, groundBumpy, 0, 0, 0);
// Drive22: traffic/parked get real per-tyre suspension (was centre
// height, pitch/roll 0, patches sink/float +-85mm over breakers) +
// rendered squash + per-corner spin. Identity on flat road at rest.
const _wheelTravel = [0, 0, 0, 0]; // Drive55 w02 PERF scratch, refilled per call
function poseWheels(m: THREE.Group, wheels: { travel: number }[], loads: number[],
    id: VehicleId, fwd: number, yawRate: number, dt: number) {
  // Was wheels.map(w => w.travel) at both callers: one array + closure
  // per traffic/parked vehicle per substep, for 4 numbers read once here.
  for (let i = 0; i < 4; i++) _wheelTravel[i] = wheels[i].travel;
  const travel = _wheelTravel;
  const spec = SPECS[id];
  for (const wi of m.userData.wheelInfo as any[]) {
    // Drive42 w04: cornerTravelLoad, not (travel[a]+travel[b])/(centre?2:1)
    // with a=b=corner — that doubled travel+load on non-centre wheels.
    const { travel: tr, load } = cornerTravelLoad(travel, loads, wi.corner, wi.centre);
    // X06: per-vehicle/corner squash (was pickup 12mm for all: cycle
    // tyre squashed 3x its 4mm spec, tractor rear 12 vs 16mm), plus
    // sidewall bulge and travel camber on the wrap.
    const dq = squashDelta(load, id, wi.corner);
    const r = wi.corner < 2 ? (spec.wheelRF ?? spec.wheelR) : spec.wheelR;
    wi.node.position.y = wheelNodeY(wi.basePosY, tr, dq, wi.yScale ?? 1); // patch-compensated, scale-aware (Drive96)
    // Drive177: deform inside steer frame (was wrap: bulge/
    // camber body-aligned at lock = spiral). Wrap = travel only.
    wi.deformNode.scale.y = 1 - dq / r;
    const bg = bulgeScale(dq, r); wi.deformNode.scale.x = bg.x; wi.deformNode.scale.z = bg.z;
    wi.deformNode.rotation.z = camberDelta(tr, id, wi.corner, wi.centre) * (wi.camberSign ?? 1);
    const sn = wi.spinNode ?? wi.node;
    sn.rotation.y = 0; sn.rotation.z = 0; // spin only; steer on steerNode
    // Drive96: traffic front tyres steer with the turn (was spin
    // only, straight through the loop). Ackermann split as player;
    // steerByParent bars (cycle/scooter/bike) stay straight here —
    // their steer node is player-only (updateSteerVisual).
    if (wi.steer && !wi.steerByParent) {
      const delta = trafficSteerRad(spec.wheelbase, spec.steerDeg, fwd, yawRate);
      let ang = delta;
      if (!wi.centre && Math.abs(delta) > .002 && spec.track > .2) {
        const R = spec.wheelbase / Math.tan(delta);
        const side = wi.corner % 2 === 0 ? 1 : -1; // left = +x
        ang = Math.atan(spec.wheelbase / (R - side * spec.track / 2));
      }
      wi.steerNode.rotation.y = wi.baseY + ang;
    } else wi.steerNode.rotation.y = wi.baseY; // rear/steerByParent parked straight
    sn.rotation.x -=
      cornerSpeed(fwd, yawRate, spec.track, wi.corner, wi.centre) * dt / r * (wi.spinSign ?? 1);
  }
}
// Drive68 lane10: OBB stone too (ford kerb / wash slab) — circle-
// only filter gave those slabs zero per-tyre lift (ghost slab).
const rocksNear = (x: number, z: number) => registry.query(x, z, 1.1, { includeAll: true })
  .filter(c => c.material === 'stone'
    && (c.shape.kind === 'circle' || c.shape.kind === 'obb'))
  .map(c => c.shape.kind === 'circle'
    ? { x: c.x, z: c.z, r: c.shape.r, y0: c.y0, y1: c.y1, material: c.material, cls: c.cls }
    : { x: c.x, z: c.z, r: Math.hypot((c.shape as { hw: number }).hw, (c.shape as { hd: number }).hd),
        hw: (c.shape as { hw: number }).hw, hd: (c.shape as { hd: number }).hd,
        rot: (c.shape as { rot: number }).rot,
        y0: c.y0, y1: c.y1, material: c.material, cls: c.cls });
// Drive72 lane05: built-platform candidates for per-tyre lift
// (veranda/chabutra/plinth). Query r=1.0 covers corner-contact
// travel a<=.63 (tractor rear) plus the inside case (sd<0).
const platformsNear = (x: number, z: number) =>
  registry.query(x, z, 1.0, { classes: ['steppable'] })
    .filter(c => (c.material === 'concrete' || c.material === 'mud'
        || c.material === 'brick')
      && (c.shape.kind === 'obb' || c.shape.kind === 'circle'))
    .map(c => c.shape.kind === 'circle'
      ? { x: c.x, z: c.z, r: c.shape.r, y0: c.y0, y1: c.y1,
          material: c.material, cls: c.cls, role: c.role }
      : { x: c.x, z: c.z, hw: (c.shape as { hw: number }).hw,
          hd: (c.shape as { hd: number }).hd,
          rot: (c.shape as { rot: number }).rot,
          y0: c.y0, y1: c.y1, material: c.material, cls: c.cls,
          role: c.role }); // Drive126 porch-ramp tier lift
// Drive91 lane COLLISION: low hard concrete/brick kerb candidates
// (bridge wing walls) for per-tyre lift — Drive90 mounts them in
// obstacle.ts but no tyre sampled them (ghost kerb). Query r=.9
// (signed-distance exact) covers ramp reach a<=.64 (tractor);
// kerbLiftAt gates by the contact law itself. Capsule offsets are
// centre-relative (colliders.ts capsuleFromWorld), made world here;
// thinM/footprintR mirror circleContact exactly.
const kerbsNear = (x: number, z: number) =>
  registry.query(x, z, .9, { classes: ['hard'] })
    .filter(c => (c.material === 'concrete' || c.material === 'brick')
      && c.y1 > .05 && c.y1 <= .45 && c.shape.kind !== 'heightfield')
    .map(c => {
      const sh = c.shape as any;
      const base = { x: c.x, z: c.z, y0: c.y0, y1: c.y1,
        material: c.material, cls: c.cls };
      if (sh.kind === 'capsule2d') return { ...base,
        ax: c.x + sh.ax, az: c.z + sh.az, bx: c.x + sh.bx, bz: c.z + sh.bz,
        r: sh.r, thinM: sh.r,
        footprintR: Math.hypot(sh.bx - sh.ax, sh.bz - sh.az) / 2 + sh.r };
      if (sh.kind === 'obb') return { ...base, hw: sh.hw, hd: sh.hd,
        rot: sh.rot, thinM: Math.min(sh.hw, sh.hd),
        footprintR: Math.hypot(sh.hw, sh.hd) };
      return { ...base, r: sh.r, thinM: sh.r, footprintR: sh.r };
    });
const entSusp = new WeakMap<object, { s: Suspension; x: number; z: number; h: number; spd: number }>();
function entityPose(ent: object, id: VehicleId, x: number, z: number,
    h: number, fwd: number, yawRate: number | undefined, dt: number) {
  const sp = SPECS[id];
  let st = entSusp.get(ent);
  if (!st || Math.hypot(x - st.x, z - st.z) > 3) {
    st = { s: new Suspension(sp.suspHz, sp.suspTravel, sp.wheelbase,
      sp.track, sp.axleF, sp.axleR, sp.wheelHz, id === 'tractor', id === 'auto'), // v04/X06
      x, z, h, spd: fwd };
    entSusp.set(ent, st);
  }
  const accel = Math.max(-8, Math.min(8, (fwd - st.spd) / Math.max(dt, 1e-4)));
  const yaw = Math.max(-1.5, Math.min(1.5, yawRate ??
    ((h - st.h + Math.PI * 3) % (Math.PI * 2) - Math.PI) / Math.max(dt, 1e-4)));
  st.x = x; st.z = z; st.h = h; st.spd = fwd;
  st.s.setBumpInput(wheelBumps(id, sp, x, z, h, rocksNear, platformsNear, kerbsNear)); // Drive60 w07 + Drive72 lane05
  return { pose: st.s.step(dt, x, z, h, heightAt, accel,
    Math.max(-1, Math.min(1, fwd * yaw / 9.81))), yaw };
}
let axleLoadFs = 1, axleLoadRs = 1; // drive9 smoothed per-axle loads
let wheelLoadsS = [1, 1, 1, 1]; // drive12 smoothed per-tyre loads (FL FR RL RR)
const hero: Person = personMesh('assets/hero.glb');
scene.add(hero.group);
// ---- Drive24 W13: seated hero + enter/exit transition ----
// Master plan Gate 3: enter/exit/hijack 0.85-1.35s, IK <5mm.
// Sim state flips immediately on entry (save/velocity logic in
// enterParked/hijack unchanged); the EVENT is animated: hero root
// arcs door->seat in world space, IK weight ramps in over the last
// 40%, vehicle input is locked until seated. Exit is the reverse
// and flips to on-foot only at the end (finishExit), so stepFoot
// cannot fight the animation. Bail >2m/s stays instant (GTA throw).
// While seated the hero is parented to the vehicle mesh, inheriting
// suspension heave/pitch/roll/lean for free.
const seatPose = emptySeatedPose();
// Drive32 v06 seats registry, wired: charpai/chaupal player sit (E),
// Dadi stand/scold/reseat scatter, passenger occupancy over the one
// seated.ts geometry table. Proof staging: ?sit=<seatId> seats the hero
// at boot; ?passenger=1 rides the first passenger seat of the current
// vehicle (B32 screenshot gate; save writes disabled for both, below).
const seatReg = new SeatRegistry();
const sit = new PlayerSit(seatReg);
const passReg = new PassengerRegistry(Object.fromEntries(
  Object.entries(PASSENGER_SEATS).map(([id, seats]) =>
    [id, seats.map(x => x.id)])));
const dadiSeatNpc = new SeatedNpc(seatReg.byId('dadi-charpai')!);
let passengerProof: string | null = null; // seatId while ?passenger= proof staging (w33: any seat)
// Drive32 w33 (w32 defect 1, second half): a vehicle change during a
// passenger proof session (1-6 / E-enter parked / hijack) used to
// leave passengerProof pointing at the old vehicle's seat, so the
// frame pose silently fell back to the DRIVER pose while __state
// still claimed the passenger seat — a capture could misread driver
// as passenger proof. Re-claim the new vehicle's first seat instead
// (claim releases the old one); proof sessions only, normal play has
// passengerProof=null and this is a no-op.
function restagePassengerProof() {
  if (!passengerProof) return;
  if (PASSENGER_SEATS[v.id].some(x => x.id === passengerProof)) return;
  passengerProof = passReg.claimFirstFree(v.id, PLAYER_ID);
}
let dadiPrevSeatState = dadiSeatNpc.state;
/** Fastest closing vehicle near a seat (traffic + rolling parked),
 *  for shouldStand scatter. Player's own gaadi handled by caller. */
function seatThreat(x: number, z: number): VehicleThreat | null {
  let best: VehicleThreat | null = null, bestSp = 3.5;
  for (const t of traffic) {
    const q = trafficPoseKnocked(t), tv = trafficVel(t, q);
    const sp = Math.hypot(tv.vx, tv.vz);
    if (sp > bestSp && Math.hypot(q.x - x, q.z - z) < 9) {
      bestSp = sp;
      best = { x: q.x, z: q.z, speed: sp, heading: Math.atan2(tv.vx, tv.vz) };
    }
  }
  for (const q of parked) {
    const sp = Math.hypot(q.vx, q.vz);
    if (sp > bestSp && Math.hypot(q.x - x, q.z - z) < 9) {
      bestSp = sp;
      best = { x: q.x, z: q.z, speed: sp, heading: Math.atan2(q.vx, q.vz) };
    }
  }
  return best;
}
// Drive62 lane12 (lane03 P0-1): one height gate for every E verb +
// prompt, mirroring switchVehicle/toggleFoot/talk. XZ-only checks let
// a roof/falling hero teleport into gaadi/horse/house/seat/parcel
// below. climb/falling/foot are declared below; only called post-init.
// Exempt by construction at call sites: ladder E (tryLadder itself),
// horse dismount while riding, stand while seated.
const heightBlocked = () => climb.active || falling || foot.offset > 1.2;
/** E verb: stand if seated, else claim nearest free charpai/chaupal
 *  seat. False = E falls through to vehicle enter. Gates mirror the
 *  prompt exactly: on foot, no dialogue/entry, opening finished (one-
 *  prompt rule), not carrying (carry IK owns the arms; parcel on lap
 *  is a later pose), and a gaadi at the door sector keeps E priority
 *  when it is closer than the seat. */
function trySeat(): boolean {
  if (houseWalk) return true; // Drive239 I1
  // Drive52 w05: tap-prompt dispatch calls trySeat directly,
  // bypassing tryParcel's E-consumed mid-grasp gate — sitting
  // (or standing) mid-grasp fought the step-in for the root.
  // Consumed (true) so the tap cannot fall through to tryEnter.
  if (pickupBusy()) return true;
  if (sit.state === 'seated' || sit.state === 'sitting-down') {
    sit.stand(); return true;
  }
  if (heightBlocked()) return false; // Drive62 lane12: no roof seat teleport
  if (!onFoot || dlg || entry || carrying || opening.active || riding) return false;
  if (Math.abs(v.speed) > .6) return false;
  const seat = seatReg.nearestFree(v.x, v.z, v.heading);
  if (!seat) return false;
  const seatD = Math.hypot(seat.x - v.x, seat.z - v.z);
  // Drive59 w03: a legal gaadi (parked OR hijackable traffic) closer
  // than the seat keeps E — was parked-only, so E sat you on a
  // charpai instead of hijacking the auto beside it.
  const pick = pickEnter();
  if (pick.best && pick.best.surfaceDist < seatD - .4) return false;
  if (!sit.trySit(v.x, v.z, v.heading)) return false;
  v.speed = 0; v.slideX = 0; v.slideZ = 0;
  say(seat.type === 'charpai'
    ? 'Charpai pe baith gaye — saans lo, Shor ghatega. ' + enterLbl() + ' = utho'
    : 'Chaupal pe baith gaye — hookah/gupshup, Shor tez ghatega. ' + enterLbl() + ' = utho');
  return true;
}

// Drive239 I1: E at a house door = open (if shut) + WALK through
// the gap on the pickup step-in machinery, one press. Replaces
// the root teleport + heading snap + speed=0. Own StepIn/
// AlignTurn instances; seeded from foot velocity so a walking
// press bleeds momentum instead of freezing.
let houseWalk: { x: number; z: number; heading: number;
  doorId: string; sayLine: string; startDist: number;
  waitS: number; cancelArmed: boolean } | null = null;
const houseStepIn = new StepIn();
const houseTurn = new AlignTurn();
function updateHouseWalk(dt: number) {
  if (!houseWalk) return;
  const hw = houseWalk;
  if (!onFoot || dlg || entry || riding || sit.seat) {
    houseWalk = null; return; // verb stolen (hijack/dlg) — release
  }
  const door = houseDoors.find(d => d.id === hw.doorId);
  const leafReady = !door || (door.state.target === 1
    && door.state.frac > .7);
  if (!leafReady) {
    // Leaf still swinging (or sweep-blocked by the hero in its
    // arc). Wait, but never softlock: stall = control back.
    hw.waitS += dt;
    if (hw.waitS > 1.6) { // PROBE
      houseWalk = null;
      say('Darwaza atka hai — thoda peeche hato, phir '
        + enterLbl() + ' dabao');
    }
    return;
  }
  const dist = Math.hypot(hw.x - v.x, hw.z - v.z);
  // S cancels before the leaf plane (committed past ~55% of the
  // walk, PROBE); armed only after S released since the press.
  if (!(keys.has('KeyS') || keys.has('ArrowDown')))
    hw.cancelArmed = true;
  else if (hw.cancelArmed && dist > hw.startDist * .45) {
    houseWalk = null; v.speed = 0; v.slideX = 0; v.slideZ = 0;
    say('Ruk gaye — darwaza khula hai, ' + enterLbl() + ' = andar');
    return;
  }
  const p = houseStepIn.step(v.x, v.z, hw.x, hw.z, dt);
  v.x = p.x; v.z = p.z;
  v.heading += houseTurn.step(wrapAngle(hw.heading - v.heading), dt);
  if (dist < .03 && houseStepIn.speed < .1
      && Math.abs(wrapAngle(hw.heading - v.heading)) < .12) {
    houseWalk = null;
    v.speed = 0; v.slideX = 0; v.slideZ = 0;
    snapHeroFoot(); resetInterp(); // now on arrival, not press
    chase.reframeBehind(v.heading, chase.baseDist);
    say(hw.sayLine);
  }
}
/** Drive66 lane04: GLB buildings are enterable only once loaded
 *  (placeholder clay box before, sealed box on load-fail). Haveli
 *  is procedural — no load state, always ready. */
const buildingReady = (id: string) =>
  !buildingLoadState.some(b => b.id === id && b.state !== 'loaded');
/** Drive59 w01 E verb: step through a village-house door (either
 *  side). Walking through the 1.24m gap also works — E is the
 *  discoverable verb the prompt promises. Gates mirror houseLine. */
function tryHouse(): boolean {
  if (heightBlocked()) return false; // Drive62 lane12: roof above door != at door
  if (pickupBusy() || houseWalk) return true; // Drive239 I1 walk owns root
  if (!onFoot || dlg || entry || riding || sit.seat || opening.active)
    return false;
  const st = houseDoorState(v.x, v.z);
  // Drive66 lane04: dakghar/haveli get the same E verb as the six
  // houses (landmarkDoorState); house door wins if both somehow hit.
  const lm = st?.atDoor ? null : landmarkDoorState(v.x, v.z);
  // Drive67 lane01: far huts, same E verb (hutDoorState).
  const hut = st?.atDoor || lm?.atDoor ? null : hutDoorState(v.x, v.z);
  if (!st?.atDoor && !lm?.atDoor && !hut?.atDoor) return false;
  // Drive126: front door leaf id is `${house.id}-front` (leaf lookup
  // below); buildingReady still judges the base house id.
  const doorId = st?.atDoor
    ? st.house.id + (st.door === 'front' ? '-front' : '')
    : lm?.atDoor ? lm.id : hut!.hut.id;
  const entering = st?.atDoor
    ? (st.door === 'front' ? st.lz > 3.37 : st.lz < -2.32)
    : lm?.atDoor ? !lm.inside : !hut!.inside;
  // Drive66 lane04: no E into the clay placeholder — pre-load the
  // door-gap colliders are live but the visual is a solid box, and
  // on load-fail a house seals (union OBB) yet E still teleported
  // in. Exit is never gated (never trap the hero inside).
  if (entering && !buildingReady(st?.atDoor ? st.house.id : doorId)) {
    say('Ghar abhi ban raha hai — ek pal ruko'); return true; }
  if (Math.abs(v.speed) > 2.2) {
    say('Dheere! Darwaze pe ruko, phir ' + enterLbl() + ' dabao');
    return true; }
  const door = houseDoors.find(d => d.id === doorId);
  // Drive239 I1: target computed with doorOpen forced true (all
  // three step-through fns refuse a shut leaf); leaf toggled
  // open below, walk waits for frac>.7. One press, walk it.
  const t = st?.atDoor ? houseStepThrough(v.x, v.z, true)
    : lm?.atDoor ? landmarkStepThrough(v.x, v.z, true)
    : hutStepThrough(v.x, v.z, true);
  if (!t) return false;
  if (door && door.state.target === 0) toggleDoor(door.state);
  const sayLine = t.entering
    ? (doorId === 'dakghar' ? 'Dakghar ke andar aa gaye'
      : doorId === 'haveli' ? 'Haveli ke andar aa gaye'
      : hut?.atDoor ? 'Jhopdi ke andar aa gaye'
      : 'Ghar ke andar aa gaye')
      + ' — darwaze pe ' + enterLbl() + ' = bahar niklo'
    : st?.atDoor ? (st.door === 'front'
        ? 'Porch pe bahar aa gaye' : 'Veranda pe bahar aa gaye')
      : 'Bahar aa gaye';
  houseWalk = { x: t.x, z: t.z, heading: t.heading, doorId,
    sayLine, startDist: Math.hypot(t.x - v.x, t.z - v.z),
    waitS: 0, cancelArmed: !(keys.has('KeyS')
      || keys.has('ArrowDown')) };
  // Seed like seedStepIn: momentum kept, no freeze.
  houseStepIn.reset(Math.sin(v.heading) * v.speed + v.slideX,
    Math.cos(v.heading) * v.speed + v.slideZ);
  houseTurn.reset(b5YawRate); b5YawRate = 0;
  v.speed = 0; v.slideX = 0; v.slideZ = 0;
  return true;
}
// Drive58 w02: rideable horse. riding = animal id while mounted;
// onFoot stays true (no vehicle sim, no engine audio) but stepFoot,
// hero pose, camera and E/F verbs branch on riding. v mirrors the
// horse pose every substep so camera/minimap/save/HUD agree.
let riding: string | null = null;
let ridePose = { speed: 0, phase: 0, y: 0, vy: 0, airFrac: -1, pitch: 0, landFrac: -1, bodyBob: 0 };
let jumpQueued = false; // Drive60 w03 Space edge, consumed in substep
let rideMsgAt = -9, rideDustAcc = 0, rideLandBurst = false; // Drive68 lane03
function dismountHorse() {
  if (!riding) return;
  // Drive67 lane03: no stepping off at canter/gallop or mid-jump
  // (was an instant flank teleport at v=0 from 60 km/h / airborne).
  if (!canDismount(ridePose.speed, ridePose.airFrac >= 0 ? 1 : 0)) {
    say('Pehle ghoda roko — sarpat mein nahi utarte!'); return; }
  const down = animals.dismountHorse(riding);
  riding = null; ridePose = { speed: 0, phase: 0, y: 0, vy: 0, airFrac: -1, pitch: 0, landFrac: -1, bodyBob: 0 }; jumpQueued = false;
  hero.setSeated(null); heroGait = 'Idle_Loop';
  if (down) {
    let best = dismountSpot(down.x, down.z, down.yaw, 1);
    const other = dismountSpot(down.x, down.z, down.yaw, -1);
    if (heroPenalty(other.x, other.z) < heroPenalty(best.x, best.z))
      best = other;
    v.x = best.x; v.z = best.z; v.heading = down.yaw;
    v.speed = 0; v.slideX = 0; v.slideZ = 0;
  }
  snapHeroFoot(); resetInterp();
  say('Ghode se utar gaye — ' + enterLbl() + ' phir chadho');
}
/** E verb: mount nearest horse in range, or dismount if riding.
 *  False = E falls through to vehicle enter. Carrying blocks
 *  mounting (both hands hold the parcel, reins need hands). */
function tryHorse(): boolean {
  if (pickupBusy() || houseWalk) return true; // Drive239 I1
  if (riding) { dismountHorse(); return true; } // dismount exempt from height gate
  if (heightBlocked()) return false; // Drive62 lane12: no roof mount teleport
  if (!onFoot || dlg || entry || sit.seat) return false;
  const near = animals.nearestHorse(v.x, v.z);
  if (!near) return false;
  // Drive59 w03: closer legal gaadi keeps E (horse beside a parked
  // truck stole the enter press).
  const pick = pickEnter();
  if (pick.best && pick.best.surfaceDist < near.dist - .4) return false;
  if (opening.enterBlocked(carrying)) {
    say('Pehle Dakghar se parcel uthao — phir ghode pe chadho', true);
    return true; }
  if (carrying) {
    say('Parcel haath mein hai — pehle chhodo, phir ghode pe chadho');
    return true; }
  if (Math.abs(v.speed) > 2.2) { say('Dheere! Ruk ke ghode pe chadho'); return true; }
  const m = animals.mountHorse(v.x, v.z);
  if (!m) return false;
  riding = m.id; ridePose = { speed: 0, phase: 0, y: 0, vy: 0, airFrac: -1, pitch: 0, landFrac: -1, bodyBob: 0 }; jumpQueued = false;
  v.x = m.x; v.z = m.z; v.heading = m.yaw;
  v.speed = 0; v.slideX = 0; v.slideZ = 0;
  hero.group.visible = true; scene.add(hero.group);
  chase.alignTo(v.heading); resetInterp();
  // Drive64 lane15: teach the CURRENT bindings / touch glyphs —
  // W/Shift/Space/A/D/S are remappable actions, dead after a remap
  // and meaningless on coarse (buttons are ▲/STOP/◉/◀▶/▼).
  say(COARSE ? 'Ghode pe chadh gaye! ▲ dulki, STOP+▲ sarpat 60 km/h tak, '
      + 'STOP chhodo ▲ rakho = canter, ◉ baad (fence) koodo, '
      + '◀▶ lagaam, ▼ roko/peeche, E utro'
    : 'Ghode pe chadh gaye! ' + bindingLabel(settings, 'forward') + ' = dulki, '
      + bindingLabel(settings, 'strongBrake') + '+' + bindingLabel(settings, 'forward')
      + ' = sarpat 60 km/h tak, ' + bindingLabel(settings, 'strongBrake') + ' chhodo '
      + bindingLabel(settings, 'forward') + ' rakho = canter, '
      + bindingLabel(settings, 'handbrake') + ' = baad (fence) koodo, '
      + bindingLabel(settings, 'left') + '/' + bindingLabel(settings, 'right')
      + ' = lagaam, ' + bindingLabel(settings, 'back') + ' = roko/peeche, '
      + exitLbl() + '/' + enterLbl() + ' = utro');
  return true;
}
// Drive29 W04: entry is a vehicle-local path (approach gait -> hand
// plant -> swing through door sector -> settle), not a world lerp.
interface EntryState { phase: EntryPhase; t: number; path: EntryPath;
  eject: { person: Person; home: [number, number] } | null }
let entry: EntryState | null = null;
// Vehicle-local <-> world for entry paths (heading frame; suspension
// pitch/roll/heave ride on mesh.matrixWorld in the loop instead).
const toLocal = (qx: number, qz: number, qh: number,
    wx: number, wz: number) => {
  const dx = wx - qx, dz = wz - qz;
  return { x: dx * Math.cos(qh) - dz * Math.sin(qh),
           z: dx * Math.sin(qh) + dz * Math.cos(qh) };
};
const toWorld = (qx: number, qz: number, qh: number,
    lx: number, lz: number) => ({
  x: qx + lx * Math.cos(qh) + lz * Math.sin(qh),
  z: qz - lx * Math.sin(qh) + lz * Math.cos(qh) });
let crankPhase = 0, shiftT = 0; // cycle pedals / tractor gear-lever reach
function attachSeated() {
  setDoorAngle(mesh, 0); // Drive30 W04: seated = door shut
  // W04: F-cancel mid-hijack must not orphan the ejected driver.
  if (entry?.eject) scene.remove(entry.eject.person.group);
  entry = null;
  hero.group.scale.set(1, 1, 1); // Drive60 w08 crouch/jump squash off seated
  hero.setRate(1);
  mesh.add(hero.group);
  seatLocalPos(v.id, hero.group.position);
  hero.group.rotation.set(0, 0, 0);
  hero.group.visible = true;
  hero.setAnim('Idle_Loop');
}
function startEntry(phase: EntryPhase, exitSide?: -1 | 1,
    heroAt?: { x: number; z: number; heading: number }) {
  scene.attach(hero.group); // world transform preserved either way
  hero.group.visible = true;
  // Drive86 lane-seated: hero start from the AUTHORITATIVE foot
  // pose captured by the caller BEFORE v.x/v.z flip to the
  // vehicle. Was hero.group.position (rendered/interpolated):
  // after a proof teleport at SwiftShader frame rates no frame
  // may render before E, so the path started at the pre-teleport
  // spot tens of metres away and the hero glided/absent through
  // the entry (drive85 thar boarding: empty seats, PASS asserts).
  // Seated exit starts at the seat socket (start ignored).
  const start = phase === 'out' ? { x: 0, z: 0 }
    : toLocal(v.x, v.z, v.heading,
        heroAt?.x ?? hero.group.position.x,
        heroAt?.z ?? hero.group.position.z);
  const path = buildEntry(v.id, phase, start.x, start.z,
    (heroAt?.heading ?? hero.group.rotation.y) - v.heading, exitSide);
  entry = { phase, t: 0, path, eject: null };
}
attachSeated(); // spawn seated (saved on-foot state detaches below)
// Drive59 w03: every parked instance carries a uid + occupant claim
// (null = empty/enterable, 'player' while hero drives it — then it is
// out of this list; seeded = village fleet, cap never despawns it).
const parked: { mesh: THREE.Group; id: VehicleId; x: number; z: number; heading: number; vx: number; vz: number; yawVel: number;
  uid: string; occupant: string | null; seeded?: boolean }[] = []; // Drive7: bailed vehicles keep rolling + collide
let playerUid: string | null = nextVehicleUid(v.id); // instance hero is driving (null on foot)
const seededUids = new Set<string>(); // Drive59 w03 seeded instances stay cap-protected across enter/exit
// h14: restore parked fleet + on-foot state from save (see save writer below)
if (savedMission && Array.isArray(savedMission.parked)) {
  const IDS2 = ['pickup','cycle','tractor','scooter','auto','truck','sedan','lorry','bike','bus','thar','ptruck','rpickup','willys','ttruck'];
  for (const [pi, p] of savedMission.parked.slice(0, PARKED_MAX).entries()) {
    if (!p || !IDS2.includes(p.id) || !isFinite(p.x) || !isFinite(p.z)) continue;
    const [px, pz] = clampWorld(p.x, p.z); // v08 ring450 bounds
    const m = spawnVehicleMesh(p.id, pi % 3, true); m.position.set(px, .06, pz); // B33 variant, Drive86 parked tier
    m.rotation.y = isFinite(p.heading) ? p.heading : 0; // Drive47 w08: was inside the // comment above
    scene.add(m); parked.push({ mesh: m, id: p.id, x: px, z: pz, heading: m.rotation.y, vx: 0, vz: 0, yawVel: 0,
      uid: nextVehicleUid(p.id), occupant: null, seeded: !!p.seeded });
    if (p.seeded) seededUids.add(parked[parked.length - 1].uid);
  }
  if (savedMission.onFoot) { onFoot = true; hero.group.visible = true; scene.add(hero.group); hero.setSeated(null); scene.remove(mesh); // Drive24: detach seated hero
    // h14 verifier: toggleFoot already parked this vehicle before saving —
    // spawning another copy duplicated it every reload. Reuse the parked
    // entry; only spawn beside the hero if the save has none (legacy).
    const mine = parked.filter(p => p.id === v.id)
      .sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))[0];
    if (mine) { mesh = mine.mesh; playerUid = null; }
    else { const m = spawnVehicleMesh(v.id);
      const px = v.x - Math.cos(v.heading) * 1.6, pz = v.z + Math.sin(v.heading) * 1.6;
      m.position.set(px, .06, pz); m.rotation.y = v.heading; scene.add(m);
      while (parked.length >= PARKED_MAX) { const gone = parked.shift()!; // Drive36 w08: restore cap
        scene.remove(gone.mesh); pendingFleetGone.push(gone.id); }
      parked.push({ mesh: m, id: v.id, x: px, z: pz, heading: v.heading, vx: 0, vz: 0, yawVel: 0,
        uid: nextVehicleUid(v.id), occupant: null }); mesh = m; playerUid = null; } }
}

// Drive28 B55: fresh spawn ON FOOT outside Dakghar facing the sign
// (was: seated in pickup on south straight, full HUD frame 1), postal
// cycle staged parked beside him. Resume beats wake/ramesh/pickup
// re-stage the same way (nothing carried yet, position is scripted);
// 'ride' resume keeps the saved position/parcel untouched.
if (opening.active && opening.beat !== 'ride' && opening.beat !== 'delivered'
    && opening.beat !== 'rescued' && !savedMission?.carrying) { // w31 rescued resume keeps saved pose
  // Drive30 w01: staged frame 1 — hero south of forecourt facing the
  // sign/door, buffalo grazing left of the door path, cycle right
  // (was inside the shop footprint), camera snapped settled behind
  // the hero at on-foot dist so no ease-in frame sits in geometry.
  v.switch('cycle'); v.x = openingSpawn.x; v.z = openingSpawn.z;
  v.heading = OPENING_STAGE.heading;
  v.speed = 0; v.slideX = 0; v.slideZ = 0;
  chase.snapTo(v.heading, 5.5); chase.pullMinDist = 1.6;
  cam.position.set(v.x - Math.sin(v.heading) * chase.dist * Math.cos(chase.pitch),
    heightAt(v.x, v.z) + Math.sin(chase.pitch) * chase.dist + 1.6,
    v.z - Math.cos(v.heading) * chase.dist * Math.cos(chase.pitch));
  cam.lookAt(v.x, heightAt(v.x, v.z) + 1.4, v.z);
  scene.remove(mesh);
  mesh = spawnVehicleMesh('cycle', 0, true); // staged parked, Drive86 tier
  mesh.position.set(OPENING_STAGE.cycle.x, .06, OPENING_STAGE.cycle.z);
  mesh.rotation.y = OPENING_STAGE.cycle.heading; // facing east, ready
  scene.add(mesh);
  while (parked.length >= PARKED_MAX) { const gone = parked.shift()!; // Drive36 w08: staged cycle must not exceed cap
    scene.remove(gone.mesh); pendingFleetGone.push(gone.id); }
  parked.push({ mesh, id: 'cycle', x: OPENING_STAGE.cycle.x, z: OPENING_STAGE.cycle.z,
    heading: OPENING_STAGE.cycle.heading, vx: 0, vz: 0, yawVel: 0,
    uid: nextVehicleUid('cycle'), occupant: null, seeded: true });
  seededUids.add(parked[parked.length - 1].uid);
  playerUid = null; // hero on foot at spawn
  animals.stage('buffalo-0', OPENING_STAGE.buffalo.x,
    OPENING_STAGE.buffalo.z, OPENING_STAGE.buffalo.yaw);
  // Drive32 w02: horse staged too — home jitter (±1.5m) put it centre
  // 43.7deg off-axis, cropped at the left edge of frame 1 (Drive31b-01).
  animals.stage('horse-1', OPENING_STAGE.horse.x,
    OPENING_STAGE.horse.z, OPENING_STAGE.horse.yaw);
  onFoot = true; hero.group.visible = true; scene.add(hero.group); hero.setSeated(null);
}
const keys = new Set<string>();
let jcAirW = 0; // Drive60: w01 air-pose weight, driven by w08 jump state
let jcAirPhase = 0; // Drive90 smootherstep phase behind jcAirW
let camView = 0; let footCam = 0; let cropDustAcc = 0, ambDustAcc = 0; // Drive68 ambient crop dust // Drive60 w09 V/C cycle; CAM_VIEWS in camera/views.ts
// Drive67 lane09 ambient crop disturbance scratch (preallocated)
const cropAmbSlots = Array.from({ length: 32 }, () =>
  ({ x: 0, z: 0, spd: 0, kind: 'stock' as 'horse' | 'stock' | 'small',
    ridden: false }));
const cropAmbLastX = new Float32Array(96).fill(1e9);
const cropAmbLastZ = new Float32Array(96).fill(1e9);
let rigidPhase = 0; // Drive68 lane08 hood/driver vibe phase (accumulated at speed-riding Hz)
let prevGear = 0, shiftAge = 9, shiftDir = 1; // Drive68 lane08 shift-kick state (age 9 = expired)
// Drive32 w82 (w63 A5): physical -> canonical as added at keydown,
// so keyup deletes what keydown added even after a mid-hold remap
// (keyup canonicalising under the new map latched the throttle).
const heldCanon = new Map<string, string>();
// DRIVE16 touch brake depth (undefined = keyboard/binary path,
// unchanged). Gated at input build below: only while rolling
// forward (at a stop the same held button must become reverse,
// which brakeDepth would block) and never over the STOP/Shift tier.
let touchBrakeDepth: number | undefined;
const touch = mountTouch(keys, {
  onSteer: code => { lastSteerKey = code; }, // w80 touch last-key-wins
  // Drive67 lane12: touch Space lift = short-hop cut, keyboard parity
  // (was press-only: every touch jump was a full-height jump).
  onRelease: code => { if (code === 'Space') releaseJump(heroJump); },
  onBrakeDepth: d => { touchBrakeDepth = d; },
  onTap: () => { void audio.resume(); if (!onFoot && v.id === 'cycle') { v.tap(performance.now() / 1000); pedalTeach.noteTap(); } }, // w86
  onAction: code => { void audio.resume();
    // Drive43 w10: dialogue parity with keyboard (dlg branch returns
    // early there) — touch E advances instead of standing mid-talk,
    // touch H must not horn/scatter mid-dialogue.
    if (dlg) { if (code === 'Escape') closeDlg();
      else if (code === 'Space' || code === 'KeyE' || code === 'KeyT') advanceDlg(); return; } // Drive63 lane02 touch T advances like keyboard T
    if (code === 'KeyF') toggleFoot();
    else if (code === 'KeyE') { if (!tryParcel() && !tryHorse() && !tryHouse() && !trySeat() && !tryLadder()) tryEnter(); } // Drive32 v06 seat verb
    // Drive51 w19: Q/V restored — the seat-verb trailing comment had
    // eaten both branches, so touch shove/gaadi buttons were dead.
    else if (code === 'KeyQ') tryShove(); else if (code === 'KeyV') cycleVehicle();
    else if (code === 'KeyX') tryPunch(); // Drive79 laneP (touch: Q shove unchanged)
    else if (code === 'KeyB') tryDoorToggle(); // Drive60 w08 darwaza
    else if (code === 'KeyT') tryTalk(); // Drive63 lane02 T verb (talk/stand/handpump) touch parity
    else if (code === 'KeyC') pressC(); // Drive63 lane02 jhuko / camera-prev
    else if (code === 'TouchCam') cycleCam(1); // Drive63 lane02 camera-next (touch V is gaadi)
    else if (code === 'Space' && riding) jumpQueued = true; // Drive64 lane15: touch ◉ = horse kood (was gated !riding, prompt taught dead Space)
    else if (code === 'Space' && onFoot && !riding && !entry && !houseWalk) { if (!tryMantle()) pressJump(heroJump); } // Drive60 + Drive239 I1
    else if (code === 'KeyH') honk(); else if (code === 'KeyR') tryTow(); }, // drive18: touch ◉ 'baat' on foot (driving: held handbrake via keys, dlg is foot-only)
});
let shor = savedShor, saveT = 0, msg = '', msgT = 0, msgPrioT = 0;
// Drive32 w23: saveSuppressed latches on diary reset (pagehide
// autosave used to resurrect the just-cleared save during reload —
// reset literally never reset) and when another tab takes over the
// save (two tabs autosaving stale state clobbered each other 2sly).
let saveSuppressed = false, saveWarned = false;
// w23: HUD messages were visual-only. Mirror say() to a polite live
// region (HUD innerHTML rewrites 10Hz, cannot itself be live).
const srMsg = document.createElement('div');
srMsg.setAttribute('aria-live', 'polite');
srMsg.style.cssText = 'position:absolute;width:1px;height:1px;' +
  'overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap';
appendToBody(srMsg);
// Drive25 W26: priority lines (pickup/delivery/rank/chai) hold 2s against
// non-priority overwrite — a wall scrape used to erase the reward.
const say = (s: string, prio = false) => {
  if (opening.suppressHud && !prio) return; // w21: HUD invisible in opening; don't queue unseen lines
  if (msgPrioT > 0 && !prio) return;
  msg = s; msgT = 4; msgPrioT = prio ? 2 : 0;
  srMsg.textContent = srMsg.textContent === s ? s + ' ' : s; // w23
};
// Drive36 w08: future-save warning at boot, before progress is
// earned on a session that cannot save (HUD forced visible below
// while latched; diary reset via J/minimap exceptions). saveNow
// repeats it once, distinctly, instead of the generic message.
if (isFutureSaveBlocked()) say('Naya version ka save mila hai — is purane build mein save band hai, progress save nahi hoga. Naya build kholo, ya J diary se reset karke naya khel shuru karo (reset naya save mita dega).', true);
// Drive28 B56 (L9 B2): event-sourced Shor/Izzat — tracker decides when a
// noisy/kind act counts + its cause; shor/izzat vars + save stay here.
// izzat is declared below; applyRep is only called from honk/loop.
const rep = new ShorTracker();
function applyRep(ev: RepEvent | null) {
  if (!ev) return;
  const parts: string[] = []; // Drive36 w11: clamp both ends (animal
  if (ev.shor) { shor = Math.max(0, Math.min(100, shor + ev.shor));
    parts.push('Shor ' + (ev.shor > 0 ? '+' : '') + ev.shor); }
  if (ev.izzat) { izzat = Math.max(0, Math.min(100, izzat + ev.izzat));
    parts.push('Izzat ' + (ev.izzat > 0 ? '+' : '') + ev.izzat); } // hits carry -1/-2: was "Izzat +-1", below 0, toast overwritten
  if (parts.length) say(parts.join(' · ') + ' — ' + ev.cause);
}
const minimap = new Minimap(document.getElementById('minimap') as HTMLCanvasElement); // Drive25 W25
// Drive28 B59: diary state restored with defaults (old save = no wipe).
let bestTimes = sanitizeBestTimes(savedMission?.bestTimes);
delete bestTimes.npc; delete bestTimes.door; // Drive32 w20: distance-blind legacy bests
const OS_REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
let settings: Settings = sanitizeSettings(savedMission?.settings, OS_REDUCED); // w10: any legacy shape
// Drive44 w13 (w09 tester P1): prompt/say strings teach the CURRENT
// binding, never a hardcoded E/F that a remap made dead. Coarse
// keeps E/F: the touch buttons are labelled E/F and emit canonical
// codes regardless of the keyboard remap (touch.ts/settings.ts).
const enterLbl = () => COARSE ? 'E' : bindingLabel(settings, 'enter');
const dropLbl = () => COARSE ? 'Y' : bindingLabel(settings, 'drop'); // Drive239 I2
const exitLbl = () => COARSE ? 'F' : bindingLabel(settings, 'exit');
let diary: Diary; // constructed after cast/rank exist; key handler guards
// Drive12: one save writer — 2s timer below plus immediate saves on
// vehicle switch / enter / hijack / exit, so a tab close right after
// changing gaadi no longer resurrects the pre-switch state. rupees/
// carrying/missionIdx are declared below; only called after init.
// Drive29 w10: audio block inside the unified settings (mute/volume
// survive reload; legacy B58/B59/B60 shapes migrated above).
audio.setSettings(settings.audio);
function saveNow() {
  if (saveSuppressed || AUTO || TALK || params.has('fresh') || params.has('at') || params.has('diary')
    || params.has('sit') || params.has('passenger') || PROOF_CAM || PROOF) return; // proof sessions never clobber save (w23+v06+w33; Drive47 w14 ?proof=1 __stage)
  saveT = 0;
  // Drive25: izzat/deliveries/streak/mission fields + talked (W27) ride
  // along; all declared below, TDZ on early pagehide stays caught in
  // writeSave (thunk evaluated inside its try — Drive27 W07).
  const landed = writeSave(() => ({ version: 2, bestTimes,
    x: v.x, z: v.z, heading: v.heading, id: v.id, shor, rupees, missionIdx, carrying, onFoot,
    footOffset: onFoot && !riding ? Math.max(0, Math.min(9, foot.offset)) : 0, // Drive62 lane12 roof/climb height rides with XZ
    izzat, deliveries, streak, missionT, parcelDist, missionKind, doorIdx, missionSeq, parcelKind,
    parcelDropped, pickupRest: parcelDropped ? pickupRest : null,
    pickupVisualYaw,
    // Drive71 lane16: cast + grass carriers (indices stable, drivers
    // append after and are culled) — slice(0,6) dropped carrier
    // talked, so Kamla/Rajbala/Balwan replayed intros every reload
    // despite restore already looping all npcs.
    talked: npcs.slice(0, 6 + carriers.length).map(n => n.talked), openingBeat: opening.beat, // B55 resume; w10 Amro=6th
    pedalLearned: pedalTeach.learned, // w86 tap-W lesson retire flag
    settings: normalizeSettings({ ...settings, audio: audio.getSettings() }), // w10 ONE schema, siblings kept
    parked: parked.slice(-PARKED_MAX).map(p => ({ id: p.id, x: p.x, z: p.z, heading: p.heading, seeded: !!p.seeded })), // Drive59 w03 cap+seeded
    abandoned: abandonedRef ? { id: abandonedRef.id, x: abandonedRef.x, z: abandonedRef.z } : null })); // B26
  // w23: storage blocked/quota used to fail silently forever.
  if (!landed && !saveWarned) { saveWarned = true;
    say(isFutureSaveBlocked()
      ? 'Save band hai — naya version ka save surakshit rakha hai, is build ki progress save nahi hogi. J diary se reset ya naya build kholo.'
      : 'Save nahi ho raha — browser storage band hai, progress is session tak hi', true); }
}

addEventListener('pointerdown', () => void audio.resume());
addEventListener('keydown', e => { void audio.resume();
  // Drive67 lane12: NO Ctrl crouch. Ctrl held + W (forward) is the
  // browser close-tab chord; crouch is C toggle only, and every
  // Ctrl chord returns here without latching movement keys.
  if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return; // Drive26 W05 modifier chords latch
  // Drive29 w10: physical -> canonical (remap); touch emits canonical
  // codes directly into `keys`, never through here, so touch is immune.
  const code = canonicalCode(settings, e.code);
  if (!code) return; // moved-away default key is dead, not secretly live
  // Drive79 laneO (Ratin: W+A+Space not drifting, simple A turn):
  // w23 gave Space/arrows to any focused native control, but W/A
  // were never guarded — after a mouse click left focus on a
  // button/credits summary/dialogue close, W+A drove while Space
  // never entered `keys`. GTA rule: Space is always the handbrake
  // while playing; only Tab focus (:focus-visible) or a text field
  // keeps Space/arrows, Enter stays with the control. Blur the
  // mouse-focused control so Space keyup cannot click it either.
  const ctrl = (e.target as HTMLElement)?.closest?.(
    'input,button,summary,select,textarea') as HTMLElement | null;
  if (ctrl && gameKeyClaim(code, true,
      /^(INPUT|SELECT|TEXTAREA)$/.test(ctrl.tagName),
      ctrl.matches?.(':focus-visible') ?? false) === 'control')
    return;
  if (ctrl && (code === 'Space' || code.startsWith('Arrow'))) ctrl.blur();
  if (diary?.open) { // panel owns keys (sliders/remap); J/Esc close only
    // w23: no keys.clear() — held touch/keyboard desynced on close
    // (drive17 dlg lesson); input is zeroed while open instead.
    if (code === 'KeyJ' || code === 'Escape') diary.toggle(false);
    return; }
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) e.preventDefault();
  keys.add(code); heldCanon.set(e.code, code); // w82 A5
  if (e.repeat) return; // repeat re-adds after cross-source release
  // Drive28 B8: this assignment was inside the trailing comment above —
  // last-key-wins steering never updated. After the repeat guard so a
  // held key's auto-repeat cannot steal last-key from a fresh press.
  if (['KeyA','ArrowLeft','KeyD','ArrowRight'].includes(code)) lastSteerKey = code;
  if ((code === 'KeyW' || code === 'ArrowUp') && !onFoot && v.id === 'cycle') { v.tap(performance.now() / 1000); pedalTeach.noteTap(); } // w86 (e.repeat already returned: hold = one tap)
  const map: Record<string, VehicleId> = {
    Digit1: 'pickup', Digit2: 'cycle', Digit3: 'tractor',
    Digit4: 'scooter', Digit5: 'auto', Digit6: 'truck',
    Digit7: 'sedan', Digit8: 'lorry', Digit9: 'bike', // Drive59
  };
  if (dlg) { // talking: only advance/close, never enter/shove/switch
    if (code === 'Escape') closeDlg();
    else if (code === 'KeyT' || code === 'KeyE' || code === 'Space' || code === 'Enter') advanceDlg();
    return;
  }
  if (code === 'KeyJ' && diary && (!opening.suppressHud || isFutureSaveBlocked())) { keys.clear(); diary.update(diaryData()); diary.toggle(); return; } // B59; w21 no diary mid-opening + w23 refresh; Drive36 w08 reset reachable
  if (diary?.open) { if (code === 'Escape') diary.toggle(false); return; }
  if (code === 'KeyT') { tryTalk(); return; } // Drive63 lane02 shared with touch T (stand > talk > handpump)
  if (map[code] && sit.seat) sit.stand(); // Drive32 v06
  else if (map[code]) switchVehicle(map[code]); // Drive6: 1-6 also on foot (Ratin: change cars in same test)
  if (code === 'KeyF' && sit.seat) sit.stand(); // Drive32 v06
  else if (code === 'KeyF') toggleFoot();
  if (code === 'KeyE' && !tryParcel() && !tryHorse() && !tryHouse() && !trySeat() && !tryLadder()) tryEnter(); // B55 parcel > Drive32 v06 seat > enter
  if (code === 'Space' && riding) jumpQueued = true; // Drive60 w03
  // Drive60 w08: Space on foot = jump (driving Space stays handbrake,
  // dialogue Space advances above). Buffer/coyote in heroActions;
  // stepHeroActions gates takeoff (dlg/entry/sit/ride/heavy parcel).
  if (code === 'Space' && onFoot && !riding && !entry && !houseWalk && !tryMantle()) pressJump(heroJump); // Drive239 I1
  if (code === 'KeyC') pressC(); // Drive63 lane02 shared with touch C (jhuko foot / camera-prev driving)
  if (code === 'KeyB') tryDoorToggle(); // Drive60 w08 darwaza kholo/band
  if (code === 'KeyV') cycleCam(1); // Drive63 lane02 + Drive68 lane12 foot distance (riding gated inside)
  if (code === 'KeyQ') tryShove();
  if (code === 'KeyX') tryPunch(); // Drive79 laneP punch combo
  if (code === 'KeyY') tryDrop(); // Drive239 I2 parcel rakho
  if (code === 'KeyR') tryTow(); // B26 tow-rope attach/detach
  if (code === 'KeyH') honk();
  if (code === 'KeyU') { hudExpanded = !hudExpanded; // Drive77 HUD collapse toggle
    say(hudExpanded ? 'HUD bada — U dabake chhota karo' : 'HUD chhota — U dabake bada karo'); }
  if (code === 'KeyM') { // B58 persisted mute; w10 settings.audio is home
    audio.setMuted(!audio.getSettings().muted);
    settings = { ...settings, audio: audio.getSettings() };
    say(audio.getSettings().muted ? 'Awaaz band — ' + bindingLabel(settings, 'mute') + ' se chalu' : 'Awaaz chalu');
    saveNow(); }
  if (code === 'KeyG') { fogOn = !fogOn; say(fogOn ? 'Subah ki dhundh (morning fog) — G band karo' : 'Dhundh hati — saaf din'); }
  if (code === 'KeyL') { lampsOn = !lampsOn; say(lampsOn ? 'Headlight ON — L band karo' : 'Headlight OFF'); } // B33
});
var lastSteerKey = ''; // w80 touch callback closes over it
// w82 A5: delete the canonical code keydown added (heldCanon), not
// whatever the current map says — a mid-hold remap/swap/reset made
// the old keyup delete null/the partner and latched the throttle.
// No entry = this key never added a code (diary/modifier press, or
// touch holds it): delete nothing.
addEventListener('keyup', e => {
  const c = releaseHeldCode(heldCanon, e.code);
  if (c) keys.delete(c);
  if (c === 'Space') releaseJump(heroJump); // Drive60 w08 short hop
});
addEventListener('blur', () => {
  showFocusResume(); // keyups while heldCanon still maps them
  keys.clear(); heldCanon.clear();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) {
  showFocusResume();
  keys.clear(); heldCanon.clear(); saveNow(); // w23: mobile OS may kill a hidden tab
  // without pagehide; hidden is the last reliable save point.
} });
// w23 multi-tab: another tab writing our save takes ownership;
// this tab stops autosaving its stale state over theirs.
// w82 B5: a DELETE (newValue null = other tab's reset) or clear()
// is a takeover too — requiring newValue let this tab's autosave
// resurrect the reset save.
addEventListener('storage', e => {
  if (!saveSuppressed && saveTakeoverEvent(e.key)) {
    saveSuppressed = true;
    say(e.newValue
      ? 'Dusri tab mein khel chal raha hai — is tab mein save band, reload karke wahi se khelo'
      : 'Dusri tab mein naya khel shuru hua — is tab mein save band, reload karke wahi se khelo', true);
  }
});
addEventListener('pagehide', () => { keys.clear(); heldCanon.clear(); });
addEventListener('pageshow', () => { keys.clear(); heldCanon.clear(); });
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('pagehide', () => saveNow()); // Million W31 tab-close keeps rupees/parcel

let drag = false, dragId = -1; // drive17: first pointer owns camera drag
addEventListener('pointerdown', e => { if (e.button !== 0 && e.pointerType === 'mouse') return;
  // Drive79 laneP: LMB on foot near a villager (or mid-combo)
  // punches GTA-style; elsewhere LMB stays camera drag. X
  // punches anywhere (whiff practice / no target).
  if (e.pointerType === 'mouse' && onFoot && !dlg && !riding
      && (punchBusy(heroPunch) || npcs.some(n =>
        Math.hypot(n.x - v.x, n.z - v.z) < 3.2))) { tryPunch(); return; }
  if (dragId < 0) { drag = true; dragId = e.pointerId; } });
const endDrag = (e: PointerEvent) => {
  if (e.pointerId !== dragId) return; // other finger lifting must not kill the drag
  drag = false; dragId = -1; chase.releaseDrag();
};
addEventListener('pointerup', endDrag);
addEventListener('pointercancel', endDrag); // drive17: was stuck drag -> hover rotated camera
addEventListener('blur', () => { drag = false; dragId = -1; chase.releaseDrag(); });
let dragX = 0, dragY = 0;
addEventListener('pointerdown', e => { dragX = e.clientX; dragY = e.clientY; });
// Drive70 lane08 (from Drive69): drag only while chase owns the
// lens. In hood/driver/top the rigid eye ignores dragYaw, so
// orbiting there silently wound up an offset that sprang back on
// return to chase; entry/dialogue likewise own the lens.
addEventListener('pointermove', e => { if (drag && e.pointerId === dragId && !dlg
    && !entry && (onFoot || camView < 2)) {
  const dx = e.movementX || e.clientX - dragX, dy = e.movementY || e.clientY - dragY;
  dragX = e.clientX; dragY = e.clientY;
  if (isFinite(dx) && isFinite(dy)) chase.drag(dx, dy, performance.now() / 1000); } });

const VEHICLE_ORDER: VehicleId[] = ['pickup', 'cycle', 'tractor', 'scooter', 'auto', 'truck', 'sedan', 'lorry', 'bike', 'bus', 'thar', 'ptruck', 'rpickup', 'willys', 'ttruck']; // Drive95
function cycleVehicle() { // touch gaadi button = 1-6 for coarse pointers
  switchVehicle(VEHICLE_ORDER[(VEHICLE_ORDER.indexOf(v.id) + 1) % VEHICLE_ORDER.length]);
}
// ---- Drive8 integration helpers ----
// Parked fleet cap: 1-6 swapping used to grow the fleet without limit.
// Drive36 w08: return despawned ids; caller appends to ITS message.
// capParked used to say() itself and both callers say() again in the
// same call, overwriting it — oldest vanished silently (tester B5).
function capParked(): string[] { // cap = fleet.PARKED_MAX (Drive59)
  const goneIds: string[] = [];
  while (parked.length > PARKED_MAX) { // despawn oldest, but say so (drive9: silent vanish)
    // Drive59 w03: seeded village fleet is never despawned — every
    // seeded instance stays enterable; only player leftovers go.
    let i = parked.findIndex(q => !q.seeded);
    if (i < 0) i = 0;
    const gone = parked.splice(i, 1)[0];
    scene.remove(gone.mesh);
    goneIds.push(gone.id);
  }
  return goneIds;
}
function addParked(p: typeof parked[number]): string[] { parked.push(p); return capParked(); }
const fleetGoneSuffix = (gone: string[]) => gone.length
  ? ' · Fleet full — purani ' + gone.join(', ') + ' hat gayi' : '';

// Deepest footprint-circle contact between vehicle A and B, or null.
// Normal points from B toward A. margin inflates both radii (clearance
// tests); pen is overlap depth including margin.
function footprintContact(ax: number, az: number, ah: number, aid: VehicleId,
                          bx: number, bz: number, bh: number, bid: VehicleId, margin = 0) {
  const af = FOOTPRINT[aid], bf = FOOTPRINT[bid];
  const afx = Math.sin(ah), afz = Math.cos(ah), bfx = Math.sin(bh), bfz = Math.cos(bh);
  let best: { cx: number; cz: number; nx: number; nz: number; pen: number } | null = null;
  for (const ao of footprintOffsets(af.half, af.r)) for (const bo of footprintOffsets(bf.half, bf.r)) { // drive15 scallop .31->.07m
    const acx = ax + afx * ao, acz = az + afz * ao;
    const bcx = bx + bfx * bo, bcz = bz + bfz * bo;
    const dx = acx - bcx, dz = acz - bcz, d = Math.hypot(dx, dz), min = af.r + bf.r + margin;
    if (d < min && (!best || min - d > best.pen))
      best = { cx: (acx + bcx) / 2, cz: (acz + bcz) / 2,
               nx: d > .01 ? dx / d : afx, nz: d > .01 ? dz / d : afz, pen: min - d };
  }
  return best;
}
// Is a vehicle pose free of world colliders, parked fleet and traffic
// (knocked pose)? includePlayerPose also tests the current player pose
// (the gaadi being left behind on a 1-6 swap).
function poseClear(x: number, z: number, heading: number, id: VehicleId, includePlayerPose = false,
                   skipGround = false) {
  const fp = FOOTPRINT[id], fx = Math.sin(heading), fz = Math.cos(heading);
  // Drive63 lane03 P1-7: geography half of the spawn guard — never
  // inside a building footprint (incl. under eaves), in standing
  // water, deep mud or on a bank slope. Colliders alone allowed all
  // four (water/mud have no collider; wall segments leave gaps a
  // cycle fits through). findClearPose classifies ground first and
  // passes skipGround so the search does not pay for it twice.
  if (!skipGround && spawnGroundBlock(x, z, heading, fp)) return false;
  // DRIVE16: spawn/switch clearance uses the SAME dense footprint
  // as contact (footprintOffsets, Drive15). The old 3 circles left
  // a scallop the contact model fills: pickup side surface .64m at
  // the scallop vs .95 dense (.31m gap), truck .72m — a wall/tree
  // in the scallop passed poseClear, then resolveWorld shoved the
  // fresh spawn out on frame one (or it spawned overlapping).
  const offs = footprintOffsets(fp.half, fp.r);
  for (const off of offs) {
    const cx = x + fx * off, cz = z + fz * off;
    for (const c of colliders) if (circleCirclePush(cx, cz, fp.r + .12, c)) return false;
    for (const b of boxColliders) if (circleBoxPush(cx, cz, fp.r + .12, b)) return false;
  }
  // Drive9: never spawn on a villager or on the hero himself.
  // Drive63 lane03: nor on an animal — role:'animal' colliders never
  // enter the legacy arrays above, so a buffalo/horse was invisible
  // to this check and a gaadi could spawn inside it.
  const animalList = animals.colliders();
  for (const off of offs) {
    const cx = x + fx * off, cz = z + fz * off;
    for (const n of npcs) if (Math.hypot(cx - n.x, cz - n.z) < fp.r + .55) return false;
    for (const a of animalList) if (a.id !== riding
      && Math.hypot(cx - a.x, cz - a.z) < fp.r + a.capR + a.capHalf) return false;
    if (onFoot && Math.hypot(cx - v.x, cz - v.z) < fp.r + .55) return false;
  }
  for (const p of parked) if (footprintContact(x, z, heading, id, p.x, p.z, p.heading, p.id, .25)) return false;
  for (const t of traffic) { const q = trafficPoseKnocked(t);
    if (footprintContact(x, z, heading, id, q.x, q.z, q.heading, t.id, .25)) return false; }
  if (includePlayerPose && footprintContact(x, z, heading, id, v.x, v.z, v.heading, v.id, .25)) return false;
  return true;
}
// Drive63 lane03 P1-7: nearest-valid-open-ground search around a
// candidate spawn (was 13 sparse offsets + generic refusal). The
// candidate is returned untouched when valid; otherwise expanding
// rings relocate to the nearest pose that is clear of buildings,
// water, mud, slope, props, fleet, people and animals (spawnGuard),
// honouring the caller's accept gate (on-foot LOS — indoors every
// outdoor candidate fails LOS, so the spawn refuses instead of
// teleporting the hero through a wall). Null = nowhere valid in
// range; info.fromBlock carries the real reason for the HUD.
function findClearPose(x: number, z: number, heading: number, id: VehicleId, includePlayerPose = false,
                       accept?: (x: number, z: number) => boolean,
                       info?: { fromBlock: SpawnBlock | null }) {
  const fp = FOOTPRINT[id];
  const classify = (cx: number, cz: number): SpawnBlock | null =>
    spawnGroundBlock(cx, cz, heading, fp)
    ?? (!poseClear(cx, cz, heading, id, includePlayerPose, true) ? 'prop'
        : accept && !accept(cx, cz) ? 'blocked' : null);
  const found = searchSpawnPose(x, z, heading, classify);
  if (info) info.fromBlock = found.fromBlock;
  return found.pose
    ? { x: found.pose.x, z: found.pose.z, dist: found.dist,
        relocated: found.relocated, fromBlock: found.fromBlock }
    : null;
}
// Overlap penalty for a hero-sized circle at (x,z): 0 = fully clear of
// walls/trees and every vehicle footprint. vehPose = vehicle being
// exited (not yet in `parked` when scored).
function heroPenalty(x: number, z: number, vehPose?: { x: number; z: number; heading: number; id: VehicleId }) {
  let pen = 0;
  for (const c of colliders) { const p = circleCirclePush(x, z, .35, c); if (p) pen += p.pen; }
  for (const b of boxColliders) { const p = circleBoxPush(x, z, .35, b); if (p) pen += p.pen; }
  const vs: { x: number; z: number; heading: number; id: VehicleId }[] =
    [...parked, ...traffic.map(t => ({ ...trafficPoseKnocked(t), id: t.id }))];
  if (vehPose) vs.push(vehPose);
  // Lane proximity: prefer exiting away from approaching traffic's path,
  // not just out of its current footprint.
  for (const t of traffic) {
    const q = trafficPoseKnocked(t), fx = Math.sin(q.heading), fz = Math.cos(q.heading);
    const ahead = (x - q.x) * fx + (z - q.z) * fz;
    const lat = Math.abs((x - q.x) * fz - (z - q.z) * fx);
    if (ahead > 0 && ahead < 16 && lat < 2.2) pen += (16 - ahead) * .02;
  }
  for (const q of vs) {
    const fp = FOOTPRINT[q.id], fx = Math.sin(q.heading), fz = Math.cos(q.heading);
    // DRIVE16 dense footprint (exit-spawn scoring, as poseClear).
    for (const off of footprintOffsets(fp.half, fp.r)) {
      const d = Math.hypot(x - (q.x + fx * off), z - (q.z + fz * off));
      if (d < fp.r + .35) pen += fp.r + .35 - d;
    }
  }
  return pen;
}
// Enter a parked vehicle (E key and same-id 1-6 on foot share this).
// Drive8: camera eases behind the vehicle (alignTo), no 180° snap.
function enterParked(p: typeof parked[number]) {
  // Drive59 w03 occupant claim: one instance, one driver.
  if (!claimDriver(p, PLAYER_OCCUPANT)) {
    say(p.id + ' mein koi baitha hai'); return; }
  playerUid = p.uid;
  if (p === abandonedRef) { abandonedRef = null; // B26 recovered by re-entry
    say('Wapas aa gaye — ' + p.id + ' yahi khadi thi, koi reset nahi'); }
  if (p === towRef) detachTow('Rassi khol di');
  const i = parked.indexOf(p); if (i >= 0) parked.splice(i, 1);
  mesh = p.mesh; mesh.visible = true; // Drive59 w10 whole-cull guard
  if (!mesh.parent) scene.add(mesh); // never enter an invisible vehicle
  mesh.rotation.x = 0; mesh.rotation.z = 0;
  // Drive9: carry the full rolling velocity — forward part is road
  // speed, lateral remainder stays as slide (was: magnitude folded
  // into speed, sideways roll became forward surge / vanished).
  // Drive16 order: heading+speed BEFORE switch() — switch picks gear
  // and overspeed bleed from v.speed, which was still the hero's
  // sprint (4.6m/s), so a stopped truck/tractor was entered in 2nd.
  const pfx = Math.sin(p.heading), pfz = Math.cos(p.heading);
  const heroAt = { x: v.x, z: v.z, heading: v.heading }; // Drive86: pre-flip foot pose
  v.x = p.x; v.z = p.z; v.heading = p.heading;
  v.speed = p.vx * pfx + p.vz * pfz;
  v.switch(p.id);
  v.slideX = p.vx - v.speed * pfx; v.slideZ = p.vz - v.speed * pfz;
  v.steer = 0; v.slip = 0;
  susp.reset(SPECS[v.id].suspHz, SPECS[v.id].suspTravel, SPECS[v.id].wheelbase, SPECS[v.id].track, SPECS[v.id].axleF, SPECS[v.id].axleR, SPECS[v.id].wheelHz, v.id === 'tractor', v.id === 'auto'); // X06
  wheelLoadsS = [1, 1, 1, 1]; (v as any).setWheelLoads?.(null); // drive12
  onFoot = false; restagePassengerProof(); // Drive32 w33 proof re-claim
  startEntry('in', undefined, heroAt); // Drive29 W04 path (dur from entryPath)
  chase.alignTo(v.heading); resetInterp(); saveNow(); // drive12: enter (E + same-id 1-6) saves now
}

function switchVehicle(id: VehicleId) {
  if (riding) { say('Pehle ghode se utro (' + (COARSE ? 'E' : exitLbl()) + '), phir gaadi badlo'); return; } // Drive64 lane15: touch F hidden while riding, E dismounts
  if (dlg || entry || pickupBusy()) return; // drive9 dialogue guard; Drive24: not mid-entry; Drive51 w10: not mid-grasp (1-6 teleported out of the pickup FSM)
  if (climb.active || falling || foot.offset > 1.2) { say('Pehle seedhi se neeche utro, phir gaadi badlo'); return; } // Drive61 wE no teleport off a roof
  if (id === v.id && !onFoot) return;
  // Drive51 w21 (w18 residual): 1-6 / touch gaadi at spawn skipped
  // the parcel exactly like E did — same-id entered the staged
  // cycle, any other id spawned a gaadi beside the hero. Gate like
  // tryEnter, before both the parked-enter and spawn-beside paths
  // below. Prio: say() is suppressed mid-opening else. Rescue is
  // untouched: wander/timeout still free a player who won't follow
  // the script, and rescued/ride are never enterBlocked.
  if (opening.enterBlocked(carrying)) {
    say('Pehle Dakghar se parcel uthao — phir gaadi badlo', true); return; }
  // Drive9 speed gate: 1-6 at 90km/h teleported into a stopped gaadi
  // beside a 90km/h one. Slow below ~25km/h first (F bail still works
  // at any speed — that is the GTA way out).
  if (!onFoot) {
    const vel = v.velocity(), kmh = Math.hypot(vel.vx, vel.vz) * 3.6;
    if (kmh > 25) { say('Pehle gaadi roko — 25 km/h se neeche phir badlo (abhi ' + Math.round(kmh) + ')'); return; }
  }
  // Drive8: on foot, pressing the id of a parked vehicle nearby enters
  // THAT vehicle instead of spawning a duplicate Tacoma beside it.
  if (onFoot) {
    const mine = parked.filter(p => p.id === id)
      .sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))[0];
    if (mine && Math.hypot(mine.x - v.x, mine.z - v.z) < 10) {
      if (Math.hypot(mine.vx, mine.vz) > 3.5) { say(id + ' abhi ludhak rahi hai — rukne do'); return; }
      // Drive12: no teleport through a house (was 15m, no LOS — audit
      // item 8); same losBlocked gate as E-enter. Farther than 10m
      // falls through to the spawn-beside path below, as >15m did.
      if (losBlocked(v.x, v.z, mine.x, mine.z)) { say('Deewar beech mein hai — ' + id + ' tak paidal jao, phir ' + enterLbl() + ' dabao'); return; }
      { const loc = toLocal(mine.x, mine.z, mine.heading, v.x, v.z);
        if (!entryGate(id, loc.x, loc.z).ok) {
          say('Driver wale darwaze ki taraf aao, phir ' + enterLbl() + ' dabao'); return; } }
      enterParked(mine); say('Back in the ' + vehicleLabel(id)); return;
    }
  }
  // Drive7: the old vehicle STAYS in the world where it is (rolling if
  // moving); the new gaadi spawns stopped beside it. Drive8: the spawn
  // pose is overlap-checked (walls/fleet/traffic) BEFORE mutating any
  // state — nowhere clear = refuse with a prompt, nothing changes.
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
  const cand = onFoot ? { x: v.x + fx * 2.5, z: v.z + fz * 2.5 }
                      : { x: v.x + fz * 3.2, z: v.z - fx * 3.2 }; // beside the old gaadi
  // drive17: on foot the spawn-and-enter must not cross a house wall
  // (E-enter has had the LOS gate since drive12; 1-6/gaadi bypassed it
  // and teleported the hero into a gaadi on the far side).
  const spawnInfo: { fromBlock: SpawnBlock | null } = { fromBlock: null };
  const spot = findClearPose(cand.x, cand.z, v.heading, id, !onFoot,
    onFoot ? (sx, sz) => !losBlocked(v.x, v.z, sx, sz) : undefined,
    spawnInfo);
  if (!spot) {
    // Drive63 lane03: name the real blocker (ghar/paani/keechad/…)
    // instead of the old generic refusal; nothing has mutated.
    say(spawnRejectMsg(spawnInfo.fromBlock, COARSE), true);
    return;
  }
  let fleetGone: string[] = []; // Drive36 w08
  if (onFoot) { onFoot = false; } // Drive24: attachSeated below
  else {
    const vel = v.velocity();
    fleetGone = addParked({ mesh, id: v.id, x: v.x, z: v.z, heading: v.heading,
      vx: vel.vx, vz: vel.vz, yawVel: 0,
      uid: playerUid ?? nextVehicleUid(v.id), occupant: null,
      seeded: seededUids.has(playerUid ?? '') });
  }
  v.x = spot.x; v.z = spot.z;
  v.speed = 0; v.slideX = 0; v.slideZ = 0;
  v.switch(id); v.steer = 0; v.slip = 0;
  susp.reset(SPECS[id].suspHz, SPECS[id].suspTravel, SPECS[id].wheelbase, SPECS[id].track, SPECS[id].axleF, SPECS[id].axleR, SPECS[id].wheelHz, id === 'tractor', id === 'auto'); // X06
  wheelLoadsS = [1, 1, 1, 1]; (v as any).setWheelLoads?.(null); // drive12
  mesh = spawnVehicleMesh(id, paintVariantSeq++ % 3); scene.add(mesh); // B33 variant
  playerUid = nextVehicleUid(id); // Drive59 w03 fresh instance, hero claims it
  restagePassengerProof(); // Drive32 w33: 1-6 in proof session rides new gaadi's first seat
  attachSeated(); // Drive24: 1-6 stays instant (QA affordance), rider visible
  // Drive63 lane03: a relocated spawn says where/why it moved —
  // never silently materialise metres away from where asked.
  say(spot.relocated
    ? spawnRelocatedMsg(id, spot.dist, spot.fromBlock)
      + ' · ' + exitLbl() + ' bahar niklo' + fleetGoneSuffix(fleetGone)
    : 'Gaadi: ' + vehicleLabel(id) + ' · ' + exitLbl() + ' bahar niklo' + fleetGoneSuffix(fleetGone),
    spot.relocated || fleetGone.length > 0);
  chase.alignTo(v.heading); // Drive25 merge: ease behind new gaadi (was enter/hijack only)
  resetInterp(); saveNow(); // drive12: switch saves now, not on the 2s timer
}
function toggleFoot() { if (dlg) return;
  if (climb.active || falling || foot.offset > 1.2) { say('Chhat pe ho — seedhi se utro pehle'); return; } // Drive61 wE
  if (riding) { dismountHorse(); return; } // Drive58 w02 F = utro
  if (onFoot) { say(COARSE ? 'Gaadi ke paas jaake E dabao' : 'Walk to a vehicle and press ' + enterLbl() + ' to enter'); return; }
  // Drive24 W13: slow exit animates (0.85-1.25s step-down), fast
  // bail and mid-entry F (after 60%, snap seated) stay responsive.
  if (entry) { if (entry.phase !== 'out'
      && entry.t / entry.path.dur > .6) attachSeated(); return; }
  if (Math.abs(v.speed) > 2) { finishExit(); return; }
  { // Drive29 W04: exit through the door sector to the doorstep
    // landing; either-side vehicles pick the clearer landing,
    // door vehicles always the driver side.
    const vehPose = { x: v.x, z: v.z, heading: v.heading, id: v.id };
    const sides: (-1 | 1)[] = [-1, 1]; // Drive59 w03 exit either side, door vehicles slide across
    let bestSide: -1 | 1 = -1, bestPen = Infinity;
    for (const side of sides) {
      const d = doorstep(v.id, side);
      const w = toWorld(v.x, v.z, v.heading, d.x + side * .3, d.z);
      const pen = heroPenalty(w.x, w.z, vehPose);
      if (pen < bestPen - 1e-6) { bestPen = pen; bestSide = side; }
    }
    startEntry('out', bestSide);
  }
}
function finishExit(land?: { x: number; z: number; yaw: number }) {
  // Drive29 W04: animated exit lands exactly where the path ended
  // (doorstep, facing out); bail (no land) keeps Drive8 scoring.
  // Drive6: F always works. Slow = step out; fast = GTA bail, hero
  // carries momentum and stumbles to a stop (was: blocked >7km/h, so
  // Ratin could not get out and see the character).
  // Drive8: exit side is checked — both sides scored against walls and
  // vehicle footprints, clearest wins (was: blind left, could land
  // inside a house or in the traffic lane).
  mesh.rotation.x = 0; mesh.rotation.z = 0;
  // Drive16: no v.slip=0 here — velocity() ingestLegacy read the
  // slip write and zeroed vy, so a drifting bail lost all lateral
  // momentum for both the parked gaadi and the hero (drive9 intent).
  entry = null; // Drive24 W13
  scene.add(hero.group); hero.setSeated(null);
  updateSteerVisual(mesh, v.id, 0); // parked gaadi: bar/wheel straight
  heroGait = 'Idle_Loop'; // w11: gait state was stale across enter/exit
  const lx = Math.cos(v.heading), lz = -Math.sin(v.heading);
  const vehPose = { x: v.x, z: v.z, heading: v.heading, id: v.id };
  // Drive24: driver side is -X local, so negative offsets first
  // (comment said driver-first but +1.9 was tried first).
  let bestOff = -1.9, bestPen = Infinity;
  if (!land) for (const off of [-1.9, 1.9, -2.6, 2.6, -1.4, 1.4]) {
    const pen = heroPenalty(v.x + lx * off, v.z + lz * off, vehPose);
    if (pen < bestPen - 1e-6) { bestPen = pen; bestOff = off; }
    if (bestPen <= 0) break;
  }
  onFoot = true;
  let fleetGone: string[] = []; // Drive36 w08
  { const vel = v.velocity(); // Drive7: bailed gaadi rolls on, collides, can be re-entered
    const pk = { mesh, id: v.id, x: v.x, z: v.z, heading: v.heading, vx: vel.vx, vz: vel.vz, yawVel: 0,
      uid: playerUid ?? nextVehicleUid(v.id), occupant: null as string | null,
      seeded: seededUids.has(playerUid ?? '') };
    playerUid = null; // Drive59 w03 claim released: parked + re-enterable
    fleetGone = addParked(pk); noteAbandon(pk); } // B26: left in water = abandon state
  const bailSpeed = v.speed;
  const bailVel = v.velocity(); // drive9: full velocity incl. slide, not just road speed
  { // Hero carries the gaadi's momentum (clamped 9m/s): forward part
    // caps at sprint, the rest is slide that stepFoot bleeds off as a
    // stumble. Was: scalar speed only, lateral momentum vanished.
    const bfx = Math.sin(v.heading), bfz = Math.cos(v.heading);
    let hvx = bailVel.vx, hvz = bailVel.vz;
    const hsp = Math.hypot(hvx, hvz);
    if (hsp > 9) { hvx *= 9 / hsp; hvz *= 9 / hsp; }
    v.speed = Math.max(-4.6, Math.min(4.6, hvx * bfx + hvz * bfz));
    v.slideX = hvx - v.speed * bfx; v.slideZ = hvz - v.speed * bfz;
  }
  if (land) { const w = toWorld(v.x, v.z, v.heading, land.x, land.z);
    v.x = w.x; v.z = w.z; v.heading += land.yaw; }
  else { v.x += lx * bestOff; v.z += lz * bestOff; } // bail: clearest side
  hero.group.visible = true;
  snapHeroFoot(); // w05: land on step/chabutra support, no ease from seat height
  say((Math.abs(bailSpeed) > 2
    ? (COARSE ? 'Bail! Sambhal ke — E enter, 🚗 gaadi badlo' : 'Bail! Sambhal ke — ' + enterLbl() + ' to enter, 1-9 gaadi badlo')
    : (COARSE ? 'On foot — E enter, 🚗 gaadi badlo, Q shove' : 'On foot — ' + enterLbl() + ' to enter a vehicle, 1-9 gaadi badlo, Q shove'))
    + fleetGoneSuffix(fleetGone), fleetGone.length > 0);
  resetInterp(); saveNow(); // drive12: exit/bail saves now (onFoot + parked gaadi)
}

// Traffic: ellipse loop, left-hand lane offset, true tangent heading,
// per-vehicle cruise speed, brakes when player is ahead-close.
// Hijacking removes a vehicle from traffic, so a capped replacement is
// queued and respawned far from the player after a delay (never pop-in
// nearby, never more than TRAFFIC_MAX on the loop).
const TRAFFIC_MAX = 4, TRAFFIC_RESPAWN_DELAY = 8; // seconds
interface Traffic {
  mesh: THREE.Group; a: number; cruise: number; id: VehicleId; driver: boolean; speed: number;
  uid: string; occupant: string | null; // Drive59 w03 occupant claim (npc:<uid> until hijacked)
  brake: THREE.Mesh; brakeMat: THREE.MeshStandardMaterial; occupantMesh: THREE.Mesh;
  // Drive6 knock state: collision shoves the car off its lane line with
  // real velocity + spin; driver recovers back to lane over ~3s.
  kx: number; kz: number; kvx: number; kvz: number; yawOff: number; yawVel: number; knockT: number; hitCd: number;
  contactStep: number; // drive18 freshImpact: last substep in contact with player
}
const traffic: Traffic[] = [];
const trafficRespawns: { id: VehicleId; cruise: number; t: number }[] = [];

// vehicleMesh convention (assets.ts): forward = +Z local, so rear = -Z and
// local -X is the (Indian, right-hand-drive) driver's side. Per-vehicle
// rear-light offset/height and driver seat estimate, in metres.
const TRAFFIC_FIT: Record<VehicleId, { rearZ: number; lightX: number; lightY: number; lightW?: number;
  frontZ: number; headX: number; headY: number }> = { // Drive67 lane11: seat deleted, occupant from seated.ts SEAT
  // B33: frontZ/headX/headY = modelled-position headlamp seats (forward
  // +Z; headX 0 = single centre lamp, scooter/cycle). Estimated from
  // fallback footprints — visual matrix still owed (L5 Task 6 evidence).
  pickup:  { rearZ: -2.66, lightX: .83, lightY: 1.0, lightW: .09, frontZ: 2.45, headX: .65, headY: 1.04 }, // Drive86 x1.09 Tacoma: nose 2.45, tail -2.64, projector centre x+-.65 y1.04 (beam seat)
  tractor: { rearZ: -1.75, lightX: .62, lightY: .95, frontZ: 1.58, headX: .52, headY: 1.02 },
  auto:    { rearZ: -1.32, lightX: .52, lightY: .78, frontZ: 1.28, headX: .40, headY: .82 },
  scooter: { rearZ: -.92,  lightX: .16, lightY: .72, lightW: .09, frontZ: .92, headX: 0, headY: .96 },
  truck:   { rearZ: -2.58,  lightX: .85, lightY: .95, frontZ: 2.62, headX: .76, headY: .98 },
  cycle:   { rearZ: -.85,  lightX: .12, lightY: .65, lightW: .07, frontZ: .86, headX: 0, headY: .84 },
  // Drive59 from measured GLB bounds (rear/front faces, lamp rows).
  sedan:   { rearZ: -2.05, lightX: .68, lightY: .78, lightW: .09, frontZ: 2.06, headX: .62, headY: .72 },
  lorry:   { rearZ: -1.95, lightX: .72, lightY: .72, frontZ: 1.96, headX: .60, headY: .88 },
  bike:    { rearZ: -1.02, lightX: .10, lightY: .82, lightW: .07, frontZ: .94, headX: 0, headY: .95 },
  bus:     { rearZ: -4.56, lightX: 1.05, lightY: 1.05, frontZ: 4.56, headX: .95, headY: 1.05 },
  ptruck:  { rearZ: -3.66, lightX: 1.0, lightY: 1.0, frontZ: 3.66, headX: .90, headY: 1.10 },
  thar:    { rearZ: -1.94, lightX: .78, lightY: .95, lightW: .09, frontZ: 1.94, headX: .68, headY: .95 },
  rpickup: { rearZ: -2.34, lightX: .85, lightY: .95, lightW: .09, frontZ: 2.34, headX: .78, headY: .95 },
  willys: { rearZ: -1.75, lightX: .70, lightY: .80, frontZ: 1.57, headX: .62, headY: .85 }, // Drive95 GLB extents (game +Z nose)
  ttruck: { rearZ: -4.77, lightX: 1.05, lightY: 1.0, frontZ: 4.16, headX: .95, headY: 1.15 },
};
// Brake-light pair merged into ONE geometry = 1 draw per vehicle; driver
// silhouette (torso capsule + head sphere) likewise merged = 1 draw.
// Total traffic dressing: +2 draws/vehicle, no shadow-pass draws.
const brakeGeoCache = new Map<VehicleId, THREE.BufferGeometry>();
function brakeGeo(id: VehicleId) {
  let g = brakeGeoCache.get(id);
  if (!g) {
    const f = TRAFFIC_FIT[id];
    const box = () => new THREE.BoxGeometry(f.lightW ?? .3, .13, .06);
    g = mergeGeometries([
      box().translate(-f.lightX, f.lightY, f.rearZ),
      box().translate(f.lightX, f.lightY, f.rearZ),
    ])!;
    brakeGeoCache.set(id, g);
  }
  return g;
}
// Drive67 lane11: occupant silhouette from seated.ts (butt-origin
// geometry + fit on the SEAT driver socket). The old local capsule
// centred on TRAFFIC_FIT.seat buried the butt 11-60cm under the
// cushion (tractor worst) and put pickup/sedan crowns through the
// roof; Drive65 laneI built the fix in seated.ts but it was never
// wired here, so traffic still shipped the buried driver.
// Drive69 lane07: per-vehicle limbed occupant (hands on grips,
// feet on foot sockets); geometry cached in seated.ts per id.
const occupantGeo = (id: VehicleId) => occupantGeometry(id);
const occupantMat = new THREE.MeshStandardMaterial({ color: 0x2e2620, roughness: .95, envMapIntensity: .3 }); // Drive68 env sheen cap


// ---- Drive10 detail integration (Worker O): player brake/reverse
// lights, truck art, contact-shadow discs, milestones, morning fog,
// horn reactions, impact feedback, footsteps. All pooled/shared:
// +~14 draws total, zero per-frame allocation in the hot path. ----
// Painted rear panel, canvas texture shared by every gaadi that has a
// flat tail (pickup tailgate / truck / auto). "HORN PLEASE" is law.
const truckArtMat = (() => {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f3e2b3'; g.fillRect(0, 0, 512, 256);
  g.strokeStyle = '#0e7c86'; g.lineWidth = 14; g.strokeRect(10, 10, 492, 236);
  g.strokeStyle = '#d1495b'; g.lineWidth = 5; g.strokeRect(30, 30, 452, 196);
  // peacock-feather arcs in the corners
  for (const [cx, cy] of [[58, 58], [454, 58], [58, 198], [454, 198]] as const)
    for (let i = 0; i < 3; i++) {
      g.beginPath(); g.arc(cx, cy, 12 + i * 9, 0, Math.PI * 2);
      g.strokeStyle = ['#0e7c86', '#e9a13b', '#30638e'][i]; g.lineWidth = 4; g.stroke();
    }
  g.textAlign = 'center';
  g.fillStyle = '#b81f26'; g.font = '900 60px system-ui, sans-serif';
  g.fillText('HORN OK PLEASE', 256, 118); // Drive32 w70: the full law
  g.fillStyle = '#14532d'; g.font = '800 40px system-ui, sans-serif';
  g.fillText('JAI HO ★ KEEP DISTANCE', 256, 178);
  g.fillStyle = '#7c4a12'; g.font = '700 27px system-ui, sans-serif';
  g.fillText('SARSONPUR · HR', 256, 218);
  // Drive87 rusty cohesion: the auto card was the last bright
  // cream sign (env 1.0 default, no weathering) vs the rusty
  // fleet. Deterministic dust/rust speckle + bottom grime,
  // env capped like the Drive86 truck decals (.35).
  let seed = 87;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 700; i++) {
    g.fillStyle = rnd() < .5 ? 'rgba(94,64,36,.20)' : 'rgba(60,44,30,.16)';
    g.beginPath(); g.arc(rnd() * 512, rnd() * 256, .6 + rnd() * 2.2, 0, 7); g.fill();
  }
  const grime = g.createLinearGradient(0, 196, 0, 256);
  grime.addColorStop(0, 'rgba(122,92,58,0)');
  grime.addColorStop(1, 'rgba(122,92,58,.55)');
  g.fillStyle = grime; g.fillRect(0, 196, 512, 60);
  g.fillStyle = 'rgba(250,238,205,.10)'; g.fillRect(0, 0, 512, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: .72,
    metalness: .02, envMapIntensity: .35 });
})();
function addTruckArt(group: THREE.Group, id: VehicleId) {
  // Drive86 lane-truck: this flat cream card DUPLICATED the Drive80
  // procedural truck paint -- on truck it sat 17mm proud of the
  // painted rear panel (1.45x.73 at y1.11 vs decal 1.85x.74 y.94),
  // hiding the realistic art behind a cartoon sign; on the Tacoma
  // it pasted truck lettering over the tailgate. Auto keeps it
  // (rickshaw rear art, no other paint system covers it).
  if (group.userData.truckArt || id !== 'auto') return;
  const f = TRAFFIC_FIT[id];
  const w = Math.min(1.15, f.lightX * 2 * .72); // auto-only card (Drive86)
  const art = new THREE.Mesh(new THREE.PlaneGeometry(w, w * .5), truckArtMat);
  art.position.set(0, f.lightY + .16, f.rearZ - .025);
  art.rotation.y = Math.PI; // face rearward (-Z local)
  group.add(art); group.userData.truckArt = art;
}
// Drive28 B33 (L5 Task 6): lamps WIRED. One state->emissive driver for
// player + traffic + parked. Modelled lenses (pickup userData.lamps
// from assets.ts — previously ZERO readers, the silent-failure class
// v2 bans) and modelled-position lamp meshes (atlas vehicles with no
// named lamps: head pair/centre, brake pair, reverse pair, turn L/R
// front+rear merged per side; Drive29 W12: all 5 channels in ONE
// merged draw per vehicle, culled >80m) are driven
// from the same state. Indicator = steering intent (player) / hazard
// when knocked (traffic), blink 1.6Hz. Head = L toggle or dawn fog.
// No spotlight/beam pool (P1, draw budget) — emissive only.
const LAMP_EMISSIVE = { parked: .12, tail: .35, brake: 3.4, reverse: 2.6, head: 2.2, turn: 2.8 };
const LAMP_BLINK_HZ = 1.6;
interface LampState { head: boolean; brake: boolean; reverse: boolean;
  turn: -1 | 0 | 1; hazard?: boolean; parked?: boolean; absPulse?: number }
// Drive29 W12 (draws <=130 avg): the 5 lamp channels (head/brake/reverse/
// turnL/turnR) are ONE merged mesh per vehicle, not 5 meshes. Worst fleet
// (player + 4 traffic + 6 parked, all <80m) was 55 lamp draws, now 11;
// typical proof-triangle fleet ~4 near vehicles: 20 -> 4. Channel state
// rides a uniform array; per-vertex aLampEmissive/aLampChannel select the
// channel, vertex colour is the old diffuse. Same geometry, seats,
// intensities, blink, filament ramp and >80m cull as Drive28 B33 — only
// the draw count changes. Modelled pickup lenses (userData.lamps) are
// still driven below exactly as before.
interface LampMeshes { group: THREE.Group; brakeI: number;
  uniforms: { value: Float32Array } }
const lampGeoCache = new Map<string, THREE.BufferGeometry>();
function lampMergedGeo(id: VehicleId): THREE.BufferGeometry {
  let g = lampGeoCache.get(id);
  if (g) return g;
  const f = TRAFFIC_FIT[id];
  const pair = (w: number, h: number, x: number, y: number, z: number) =>
    x === 0 ? new THREE.BoxGeometry(w, h, .06).translate(0, y, z)
      : mergeGeometries([new THREE.BoxGeometry(w, h, .06).translate(-x, y, z),
                         new THREE.BoxGeometry(w, h, .06).translate(x, y, z)])!;
  const turnGeo = (side: number) => mergeGeometries([
    new THREE.BoxGeometry(.09, .09, .05).translate(side * (f.lightX + .03), f.lightY + .03, f.rearZ),
    new THREE.BoxGeometry(.09, .09, .05).translate(
      side * Math.max(.14, f.headX + .05), f.headY, f.frontZ)])!;
  // channel: 0 head, 1 brake, 2 reverse, 3 turnL, 4 turnR
  const parts: [THREE.BufferGeometry, number, number, number][] = [
    [pair(f.headX === 0 ? .15 : .19, .12, f.headX, f.headY, f.frontZ),
      0x443c28, 0xffe9b8, 0],
    [brakeGeo(id), 0x550000, 0xff1a08, 1],
    [pair(Math.max(.07, (f.lightW ?? .3) * .55), .1, f.lightX * .55, f.lightY, f.rearZ),
      0x333333, 0xfff6dd, 2],
    [turnGeo(-1), 0x442a00, 0xff9500, 3],
    [turnGeo(1), 0x442a00, 0xff9500, 4],
  ];
  const tagged = parts.map(([geo, diffuse, emissive, channel]) => {
    const part = geo.index ? geo.toNonIndexed() : geo.clone();
    const n = part.getAttribute('position').count;
    const dc = new THREE.Color(diffuse), ec = new THREE.Color(emissive);
    const col = new Float32Array(n * 3), emi = new Float32Array(n * 3);
    const chan = new Float32Array(n).fill(channel);
    for (let i = 0; i < n; i++) { col.set([dc.r, dc.g, dc.b], i * 3);
      emi.set([ec.r, ec.g, ec.b], i * 3); }
    part.setAttribute('color', new THREE.BufferAttribute(col, 3));
    part.setAttribute('aLampEmissive', new THREE.BufferAttribute(emi, 3));
    part.setAttribute('aLampChannel', new THREE.BufferAttribute(chan, 1));
    return part;
  });
  g = mergeGeometries(tagged)!;
  lampGeoCache.set(id, g);
  return g;
}
function ensureLampMeshes(group: THREE.Group, id: VehicleId): LampMeshes {
  let lm = group.userData.lampMeshes as LampMeshes | undefined;
  if (!lm) {
    const uniforms = { value: new Float32Array(5) };
    uniforms.value[1] = LAMP_EMISSIVE.tail;
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: .2, metalness: .05,
      envMapIntensity: .45 }); // Drive91: overlay lenses were env 1.0
    mat.onBeforeCompile = shader => {
      shader.uniforms.uLampI = uniforms;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec3 aLampEmissive; attribute float aLampChannel;
          varying vec3 vLampEmissive; varying float vLampChannel;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vLampEmissive = aLampEmissive; vLampChannel = aLampChannel;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uLampI[5];
          varying vec3 vLampEmissive; varying float vLampChannel;`)
        .replace('#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float lampI = vLampChannel < .5 ? uLampI[0]
            : vLampChannel < 1.5 ? uLampI[1]
            : vLampChannel < 2.5 ? uLampI[2]
            : vLampChannel < 3.5 ? uLampI[3] : uLampI[4];
          totalEmissiveRadiance += vLampEmissive * lampI;`);
    };
    mat.customProgramCacheKey = () => 'drive29-w12-lamps';
    const mesh = new THREE.Mesh(lampMergedGeo(id), mat);
    mesh.name = 'lamps-merged';
    lm = { group: new THREE.Group(), brakeI: LAMP_EMISSIVE.tail, uniforms };
    lm.group.add(mesh);
    group.add(lm.group);
    group.userData.lampMeshes = lm;
  }
  addTruckArt(group, id);
  return lm;
}
// THE reader of userData.lamps (zero-reader harness: tools/lamp-harness.mjs).
function driveLamps(group: THREE.Group, id: VehicleId, st: LampState,
                    dt = 0, dist = 0) {
  const lm = ensureLampMeshes(group, id);
  // Drive79 laneI: overlay lamp BOXES only for atlas gaadis with no
  // modelled lenses. Pickup/sedan/lorry/bike GLBs carry real lamp
  // prims, and the estimated overlay seats floated proud of them
  // (Tacoma head boxes at x+-.72 z2.28 vs modelled lenses
  // |x|<=.683 z<=2.13, y .92 vs .93-.97) — Ratin's "headlights
  // wrong/different": two cream boxes hovering off the nose over
  // the real lamps. Modelled lenses below carry every channel,
  // indicators split L/R in assets.ts. Fallback mesh (pre-GLB,
  // lamps undefined) keeps the boxes until the real model lands.
  const modelledLamps = group.userData.lamps as
    Record<string, THREE.MeshStandardMaterial> | undefined;
  const hasModelled = !!modelledLamps && Object.keys(modelledLamps).length > 0;
  lm.group.visible = dist < 65 && !hasModelled; // lane14: was 80
  const blink = (simT * LAMP_BLINK_HZ) % 1 < .55 ? 1 : 0;
  const turnL = (st.hazard || st.turn < 0) && !st.parked ? blink : 0;
  const turnR = (st.hazard || st.turn > 0) && !st.parked ? blink : 0;
  const brake = st.parked ? LAMP_EMISSIVE.parked
    : st.brake ? LAMP_EMISSIVE.brake : LAMP_EMISSIVE.tail; // brake = 9.7x tail (>=3x)
  const rev = !st.parked && st.reverse ? LAMP_EMISSIVE.reverse : 0;
  // Drive79 laneI: DRL floor — a modern Tacoma/sedan reads with its
  // daytime running lamps lit; head=0 left the lenses dead cream
  // in daylight. Parked stays dark (<=.12 law is tail; head 0).
  const head = st.parked ? 0 : st.head ? LAMP_EMISSIVE.head : .3;
  const k = dt > 0 ? Math.min(1, dt * 16) : 1; // filament ramp, player/traffic
  lm.brakeI += (brake - lm.brakeI) * k;
  if (st.absPulse) lm.brakeI *= 1 - .18 * st.absPulse;
  const u = lm.uniforms.value;
  u[0] = head; u[1] = lm.brakeI; u[2] = rev;
  u[3] = turnL * LAMP_EMISSIVE.turn; u[4] = turnR * LAMP_EMISSIVE.turn;
  // Modelled lenses (pickup): same state. turn material is shared by
  // both sides in the GLB, so it blinks for either side/hazard; the
  // lamp meshes above carry the side.
  const lamps = modelledLamps;
  if (lamps) {
    if (lamps.brake) lamps.brake.emissiveIntensity = lm.brakeI;
    // Drive81 lane08: sedan/bike GLBs have no brake_lights prim
    // (only rear_lights), so braking never brightened their tail
    // lamps at all. Tail carries the brake intensity when there
    // is no dedicated brake channel (Tacoma keeps both).
    if (lamps.tail) lamps.tail.emissiveIntensity = lamps.brake
      ? (st.parked ? LAMP_EMISSIVE.parked : LAMP_EMISSIVE.tail)
      : lm.brakeI;
    if (lamps.reverse) lamps.reverse.emissiveIntensity = rev;
    if (lamps.head) lamps.head.emissiveIntensity = head;
    // Drive87: head2 = Tacoma housing/DRL shell (Drive86 dark
    // smoked colour) but drove at head*.8 -- the whole housing
    // glowed warm at 80% of the projector, negating the split
    // (flat cream slab again when lit). Drive97: .18x still
    // washed the whole shell warm when lit; .08x DRL strip only.
    if (lamps.head2) lamps.head2.emissiveIntensity = head * .08;
    // Drive79 laneI: indicators split by side in the lamp merge
    // (assets.ts turnL/turnR channels); shared-material fallback
    // (unmerged prims) still blinks both, door repeater follows max.
    if (lamps.turnL) lamps.turnL.emissiveIntensity =
      turnL * LAMP_EMISSIVE.turn;
    if (lamps.turnR) lamps.turnR.emissiveIntensity =
      turnR * LAMP_EMISSIVE.turn;
    if (!lamps.turnL && lamps.turn) lamps.turn.emissiveIntensity =
      Math.max(turnL, turnR) * LAMP_EMISSIVE.turn;
    if (lamps.turnDoor) lamps.turnDoor.emissiveIntensity =
      Math.max(turnL, turnR) * LAMP_EMISSIVE.turn;
  }
}
// Drive79 laneI: real headlight beam for the PLAYER gaadi only
// (emissive lenses alone threw no light on the road — L/fog lit
// the lamp faces but the tarmac stayed dark). One SpotLight,
// no shadow, aimed from the modelled headlamp seat (TRAFFIC_FIT
// frontZ/headY) down the heading; off on foot / lamps off.
const headBeam = new THREE.SpotLight(0xffe2b0, 0, 48, .44, .65, 1.55);
headBeam.name = 'player-head-beam';
scene.add(headBeam); scene.add(headBeam.target);
function driveHeadBeam(on: boolean) {
  const f = TRAFFIC_FIT[v.id];
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
  headBeam.position.set(v.x + fx * f.frontZ,
    heightAt(v.x, v.z) + f.headY, v.z + fz * f.frontZ);
  headBeam.target.position.set(v.x + fx * (f.frontZ + 26),
    heightAt(v.x + fx * 20, v.z + fz * 20) - .4,
    v.z + fz * (f.frontZ + 26));
  headBeam.intensity = on ? 240 : 0;
}
// Contact-shadow discs: one InstancedMesh (player + traffic + parked +
// hero + player tyre patches), soft radial falloff, grounds vehicles
// where the shadow map is too coarse to darken the tyre contact.
const CONTACT_MAX = 20;
const contactMesh = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 6, 64, 64, 64);
  grad.addColorStop(0, 'rgba(12,10,6,.62)');
  grad.addColorStop(.55, 'rgba(12,10,6,.34)');
  grad.addColorStop(1, 'rgba(12,10,6,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -9 }), // B11 ladder L9 contact (y=height+.012 is coplanar with road patches .072)
    CONTACT_MAX);
  m.renderOrder = 9; m.frustumCulled = false; m.count = 0; // B11 ladder
  scene.add(m);
  return m;
})();
const _contactM = new THREE.Matrix4(), _contactQ = new THREE.Quaternion(),
  _contactE = new THREE.Euler(), _contactP = new THREE.Vector3(), _contactS = new THREE.Vector3();
function setContact(i: number, x: number, z: number, heading: number, w: number, len: number, yOff = 0) { // w07 yOff: step support
  _contactE.set(-Math.PI / 2, 0, heading); // plane XY -> XZ; local +Y lands on -forward (ellipse axis, sign-free)
  _contactQ.setFromEuler(_contactE);
  _contactP.set(x, heightAt(x, z) + yOff + .012, z);
  _contactS.set(w, len, 1);
  _contactM.compose(_contactP, _contactQ, _contactS);
  contactMesh.setMatrixAt(i, _contactM);
}
// Haryana milestone stones around the loop: whitewashed top, yellow
// band, painted km + SARSONPUR. 6 stones.
// Drive63 lane14: was 6 meshes/6 textures (2 draws at spawn); one
// 6-label atlas canvas + merged geometry = 1 draw scene-wide, same
// painted faces/seats. Side/top/bottom UVs collapse onto solid
// texels of the painted face (whitewash / yellow band / dirt).
{
  const names: [number, string][] = [[0, 'SARSONPUR 0'], [2, 'SARSONPUR 2'],
    [4, 'ROHTAK 18'], [6, 'SARSONPUR 6'], [8, 'JIND 42'], [10, 'SARSONPUR 10']];
  const c = document.createElement('canvas'); c.width = 128 * 6; c.height = 192;
  const g = c.getContext('2d')!;
  names.forEach(([km, label], i) => {
    const ox = i * 128;
    g.fillStyle = '#e8e2d2'; g.fillRect(ox, 0, 128, 192);       // whitewash
    g.fillStyle = '#e9a13b'; g.fillRect(ox, 0, 128, 52);        // yellow top band
    g.fillStyle = '#8a7a5c'; g.fillRect(ox, 168, 128, 24);      // dirt splash
    g.textAlign = 'center'; g.fillStyle = '#1c1c1c';
    g.font = '900 44px system-ui, sans-serif'; g.fillText(String(km), ox + 64, 112);
    g.font = '800 17px system-ui, sans-serif';
    const [place, dist] = label.split(' ');
    g.fillText(place, ox + 64, 140); g.fillText(dist + ' KM', ox + 64, 162);
  });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const parts: THREE.BufferGeometry[] = [];
  names.forEach((_, i) => {
    const a = i * Math.PI / 3 + .35;
    const cx = Math.sin(a) * LOOP.a, cz = Math.cos(a) * LOOP.b;
    let nx = cx / (LOOP.a * LOOP.a), nz = cz / (LOOP.b * LOOP.b);
    const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
    const x = cx + nx * (LOOP.roadHalf + 1.1), z = cz + nz * (LOOP.roadHalf + 1.1);
    const geo = new THREE.BoxGeometry(.42, .78, .3);
    const uv = geo.getAttribute('uv');
    const texel: [number, number][] = [[.04, .45], [.04, .45],
      [.04, .88], [.04, .06]]; // +x -x +y -y faces; +-z keep face UVs
    for (let f = 0; f < 4; f++) for (let v = 0; v < 4; v++)
      uv.setXY(f * 4 + v, texel[f][0], texel[f][1]);
    for (let v = 0; v < uv.count; v++)
      uv.setX(v, (uv.getX(v) + i) / 6); // atlas column
    geo.rotateY(Math.atan2(-nx, -nz)); // painted face toward the road
    geo.translate(x, heightAt(x, z) + .3, z);
    parts.push(geo.index ? geo.toNonIndexed() : geo);
    // Drive86 lane COLLISION: milestones had NO collider — hero and
    // every gaadi ghosted through a .69m whitewashed concrete stone
    // (the white rock that was not solid at all). Register the
    // measured box (.42x.78x.3, bottom buried .09): hard concrete,
    // blocks light actors like the handpump/dung-stack precedent;
    // it is a set-in-ground marker, not a knockable cone.
    // Drive87: role 'milestone' — heavy gaadi (>=1750kg) crack/
    // topple it with scrub instead of an 11t bus dead-stopping on
    // a .42m white stone (obstacle.ts momentum law).
    const mShape = { kind: 'obb' as const, hw: .21, hd: .15,
      rot: Math.atan2(-nx, -nz) };
    registry.register({ id: `milestone-${i}`, x, z, shape: mShape,
      y0: heightAt(x, z) - .09, y1: heightAt(x, z) + .69,
      cls: 'hard', material: 'concrete', role: 'milestone',
      visual: { bounds: visualBounds(mShape, x, z),
        src: 'milestone stone .42x.78x.3' } });
  });
  const stones = new THREE.Mesh(mergeGeometries(parts)!,
    new THREE.MeshStandardMaterial({ map: tex, roughness: .95 }));
  stones.name = 'milestones';
  stones.castShadow = true; stones.receiveShadow = true;
  scene.add(stones);
}
// Morning fog preset (G): subtle Haryana dawn haze — fog pulls in,
// colour pales, exposure dips. Lerped in updateDetail, never a snap.
let fogOn = false, fogK = 0;
let lampsOn = false; // B33 headlight toggle (L); dawn fog also lights lamps
// Drive57 w05: single-sourced from goldenLight.ts (was a hand-mirror
// of testLoop's fog that could drift from the sky horizon band).
const FOG_DAY = { near: GOLDEN.fogNear, far: GOLDEN.fogFar,
  color: new THREE.Color(GOLDEN.fogColor), expo: GOLDEN.exposure };
const FOG_DAWN = { near: GOLDEN.dawnFogNear, far: GOLDEN.dawnFogFar,
  color: new THREE.Color(GOLDEN.dawnFogColor), expo: GOLDEN.dawnExposure };
// Horn reactions: villagers look, wave (RamRam greeting clip) or
// startle; traffic honks back sometimes. Cooldowns stop spam-farming.
let honkCd = 0;
// Drive32 w16: animal hit/shove witness — nearest idle villager
// within 18m turns and scolds (existing NPC scold state/clip), so
// hitting a gaay/ghoda is seen, not just a Shor number.
function animalWitness(kind: 'scold' | 'look' | 'none', x: number, z: number) {
  if (kind === 'none') return;
  let best: any = null, bd = 18;
  for (const n of npcs) { const d = Math.hypot(n.x - x, n.z - z);
    if (d < bd && n.state === 'idle' && dlg?.npc !== n) { bd = d; best = n; } }
  if (!best) return;
  best.lookUntil = simT + 2.5;
  if (kind === 'scold') { best.state = 'scold'; best.t = 2.5; }
}
function honk() {
  // w16: H on foot = scold/shoo ("Hat! Hat!"), H in gaadi = horn.
  if (onFoot && !dlg) {
    const out = animals.scold(v.x, v.z, v.heading);
    if (out) { say(out.line);
      if (out.shor || out.izzat) applyRep({ source: 'violence',
        shor: out.shor, izzat: out.izzat, cause: out.sp + ' ko hataya',
        at: simT, key: out.id }); }
    else say('Hat! — paas koi janwar nahi');
    return;
  }
  audio.hornStart(); // Drive32 w18 hold-to-honk; release polled in frame
  birds.scatter(v.x, v.z, 16); // B46 horn scatter
  animals.honk(v.x, v.z, v.speed, onFoot, v.heading); // w09 + Drive68 lateral flee/yield
  if (honkCd > 0 || dlg) return;
  honkCd = 1.2;
  for (const n of npcs) {
    const d = Math.hypot(n.x - v.x, n.z - v.z);
    if (d > 20 || n.state === 'flee' || n.state === 'down') continue;
    (n as any).lookUntil = simT + 2.2; // turn to the noise
    // Drive44 w12: startle only in the path corridor, stepping
    // LATERALLY out of the lane (radial push ran them down the lane
    // ahead of the gaadi); wave only standing villagers, delayed
    // per person (was: whole village waved same frame, walkers'
    // greet clip overridden by Walk_Loop yet cooldown burned).
    const threat = vehicleThreat(n.x, n.z, v.x, v.z, v.heading, v.speed);
    const react = n.state === 'idle' && !onFoot
      ? hornReaction(d, Math.hypot(n.vx, n.vz), threat.inPath, v.speed) : 'look';
    if (react === 'dodge') {
      const dv = dodgeVelocity(n.x, n.z, v.x, v.z, v.heading, v.speed, 1.6,
        Math.sin(n.phase) >= 0 ? 1 : -1);
      n.vx += dv.vx; n.vz += dv.vz; n.state = 'dodge'; n.t = .7;
      (n as any).dodgeVx = n.vx; (n as any).dodgeVz = n.vz; // w12 sustained step
    } else if (react === 'wave' && simT > ((n as any).waveCd ?? 0)) {
      const delay = waveDelay(d, n.phase);
      (n as any).greetFrom = simT + delay;
      (n as any).greetUntil = simT + delay + 1.8; // RamRam wave back
      (n as any).waveCd = simT + delay + 9;
    }
    // Drive28 B56: honk at elder/idle close = Shor; polite wave-back = Izzat.
    if (!onFoot) applyRep(rep.honk(simT, { npc: n.name, dist: d,
      elder: /Tau|Dadi/.test(n.name), idle: n.state === 'idle',
      kmh: Math.abs(v.speed) * 3.6, shor, vehicleId: v.id }));
  }
  for (const t of traffic) {
    if (!t.driver) continue;
    const p = trafficPoseKnocked(t);
    const d = Math.hypot(p.x - v.x, p.z - v.z);
    if (d < 30 && Math.random() < .4) {
      // Pan by side relative to player heading; answer after a beat.
      const side = ((p.x - v.x) * Math.cos(v.heading) - (p.z - v.z) * Math.sin(v.heading)) / (d || 1);
      audio.hornBack(t.id, d, side * .8, .3 + d * .012 + Math.random() * .55); // lane13 far answers later
    }
  }
}
// Impact feedback stack: camera trauma + debris puff (dust pool) —
// audio duck rides inside audio.crash(). strength 0..1.
function onImpact(strength: number, x: number, z: number) {
  const s = Math.max(0, Math.min(1, strength));
  if (s < .06) return;
  chase.addTrauma(.25 + s * .75);
  const n = Math.round(4 + s * 12);
  for (let i = 0; i < n; i++)
    spawnDust(x, heightAt(x, z) + .25, z,
      (Math.random() - .5) * 3, (Math.random() - .5) * 3, .5 + s * .7,
      false, surfaceAt(x, z).kind); // w05 canonical kind at impact
}
let stepAcc = 0; // footstep stride accumulator (m)
let prevHandbrake = false; // Drive43 ratchet edge
let birdCallT = 4; // Drive43 real-bird call scheduler
function updateDetail(dt: number, ix: number, iz: number, ih: number,
                      input: { throttle: number; brake: boolean; handbrake: boolean; steer?: number }) {
  if (honkCd > 0) honkCd -= dt;
  // B33 lamps, every frame, all three fleets (driveLamps above).
  // Player: brake = Shift / S-while-rolling / handbrake; reverse =
  // rolling back or S at standstill (drive16 dead-gear fix kept);
  // indicator = steering intent (steer +1 = A/left = -X lamp);
  // head = L toggle or dawn fog.
  if (!onFoot) {
    driveLamps(mesh, v.id, {
      head: lampsOn || fogOn,
      brake: input.brake || input.handbrake || (input.throttle < 0 && v.speed > .4),
      reverse: v.speed < -.25 || (input.throttle < 0 && v.speed <= .4),
      turn: (input.steer ?? 0) > .15 ? -1 : (input.steer ?? 0) < -.15 ? 1 : 0,
      absPulse: v.absPulse,
    }, dt, 0);
    driveHeadBeam(lampsOn || fogOn);
  } else driveHeadBeam(false);
  for (const p of parked) // parked gaadis sit dark (<=.12, L5)
    driveLamps(p.mesh, p.id, { head: false, brake: false, reverse: false,
      turn: 0, parked: true }, 0, Math.hypot(p.x - ix, p.z - iz));
  for (const t of traffic) { // brake state set in stepTraffic (t.brakeMat)
    const p = trafficPoseKnocked(t);
    driveLamps(t.mesh, t.id, {
      head: fogOn, brake: t.brakeMat.emissiveIntensity > 1,
      reverse: t.speed < -.25, turn: 0, hazard: t.knockT > 0,
    }, dt, Math.hypot(p.x - ix, p.z - iz));
  }
  // Contact discs: player/hero, traffic, parked, player tyre patches.
  let ci = 0;
  const put = (x: number, z: number, h: number, id: VehicleId) => {
    if (ci >= CONTACT_MAX) return;
    const fp = FOOTPRINT[id];
    setContact(ci++, x, z, h, (fp.r + .55) * 2, (fp.half + fp.r + .35) * 2);
  };
  // w07: disc rides the step support (was heightAt only: buried
  // under chabutra/plinth/Dakghar floor, hero grounded by nothing)
  // and is a stance ellipse, not a .85m square pool.
  if (onFoot) { if (ci < CONTACT_MAX)
    setContact(ci++, ix, iz, ih, .62, .95, foot.offset); } // w50: footOff undefined in updateDetail scope (integrator P0, threw every on-foot frame, __state never set)
  else {
    put(ix, iz, ih, v.id);
    const spec = SPECS[v.id], fx = Math.sin(ih), fz = Math.cos(ih), lx = fz, lz = -fx;
    const corners: [number, number][] = spec.track > .2
      ? [[spec.axleF, spec.track / 2], [spec.axleF, -spec.track / 2],
         [spec.axleR, spec.track / 2], [spec.axleR, -spec.track / 2]]
      : [[spec.axleF, 0], [spec.axleR, 0]];
    for (const [cf, cl] of corners) {
      if (ci >= CONTACT_MAX) break;
      setContact(ci++, ix + fx * cf + lx * cl, iz + fz * cf + lz * cl, ih, .62, .85);
    }
  }
  for (const t of traffic) { const p = trafficPoseKnocked(t); put(p.x, p.z, p.heading, t.id); }
  for (const p of parked) put(p.x, p.z, p.heading, p.id);
  contactMesh.count = ci;
  contactMesh.instanceMatrix.needsUpdate = true;
  // Footsteps: stride 0.95m walk / 1.48m sprint (walkfix), surface from model.
  // Drive43 displacement truth (b5Vmag): intent speed marched pinned
  // against a wall while gait idled. Wall-pin now silent.
  if (onFoot && !riding && !heroJump.air && b5Vmag > .5) { // Drive60 w08 no steps in air; Drive67 lane14 riding keeps onFoot=true + stale b5Vmag, hoofbeats own it
    stepAcc += b5Vmag * dt;
    const stride = footstepStride(heroGait, b5Vmag); // Drive43 speed-dependent stride
    if (stepAcc >= stride) {
      stepAcc -= stride;
      audio.footstep(footstepKind(surfaceAt(v.x, v.z).kind, depthAt(v.x, v.z)), b5Vmag > 3, b5Vmag); // X09 kind voice + speed law; w08 ford/johad not shadowed by water
    }
  } else stepAcc = Math.min(stepAcc, .4);
  // Morning fog lerp.
  fogK += ((fogOn ? 1 : 0) - fogK) * Math.min(1, dt * motionProfile(settings.reducedMotion).fogRate); // w10 photosensitivity cap
  skyMat.uniforms.uDawn.value = fogK; // Drive57 w05: sky pales with the fog (uniform was dead)
  if (scene.fog instanceof THREE.Fog && (fogK > .001 || fogOn)) {
    const f = scene.fog as THREE.Fog;
    f.near = FOG_DAY.near + (FOG_DAWN.near - FOG_DAY.near) * fogK;
    f.far = FOG_DAY.far + (FOG_DAWN.far - FOG_DAY.far) * fogK;
    f.color.copy(FOG_DAY.color).lerp(FOG_DAWN.color, fogK);
    renderer.toneMappingExposure = FOG_DAY.expo + (FOG_DAWN.expo - FOG_DAY.expo) * fogK;
  }
}

function spawnTraffic(id: VehicleId, cruise: number, a: number) {
  if (traffic.length >= TRAFFIC_MAX) return;
  const mesh = spawnVehicleMesh(id, paintVariantSeq++ % 3); // B33 paint variant
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x550000, emissive: 0xff1a08, emissiveIntensity: .35, roughness: .4,
  });
  // B33: brake mesh NOT added — driveLamps' lamp meshes are the visible
  // lamps now; brakeMat stays as stepTraffic's braking-state carrier.
  const brake = new THREE.Mesh(brakeGeo(id), brakeMat);
  const occupant = new THREE.Mesh(occupantGeo(id), occupantMat);
  const occFit = trafficOccupantFit(id);
  occupant.position.set(...occFit.pos);
  occupant.rotation.x = occFit.rotX; // lean about the butt point
  mesh.add(occupant); // survive the async GLB swap inside vehicleMesh
  addTruckArt(mesh, id); // drive10 HORN PLEASE rear panel
  scene.add(mesh);
  const uid = nextVehicleUid(id);
  const t: Traffic = { mesh, a, cruise, id, driver: true, speed: cruise, brake, brakeMat, occupantMesh: occupant,
    uid, occupant: npcOccupant(uid),
    kx: 0, kz: 0, kvx: 0, kvz: 0, yawOff: 0, yawVel: 0, knockT: 0, hitCd: 0, contactStep: -999 };
  const p = trafficPose(t);
  mesh.position.set(p.x, 0, p.z); mesh.rotation.y = p.heading;
  traffic.push(t);
}
let trafficSeq = 0; // Drive59 w03 replacement rotation (all six types)
for (let i = 0; i < TRAFFIC_MAX; i++) {
  const id = TRAFFIC_INITIAL[i];
  spawnTraffic(id, TRAFFIC_CRUISE[id], 1.7 + i * 1.55);
}
// Tick queued replacements; spawn on the far side of the loop from the
// player (opposite ellipse angle, jittered), clear of other traffic.
// If no candidate is far/clear enough yet, retry shortly instead of
// popping in near the player.
function updateTrafficRespawns(dt: number) {
  for (let i = trafficRespawns.length - 1; i >= 0; i--) {
    const r = trafficRespawns[i];
    r.t -= dt;
    if (r.t > 0) continue;
    if (traffic.length >= TRAFFIC_MAX) { trafficRespawns.splice(i, 1); continue; }
    const opposite = Math.atan2(v.x / LOOP.a, v.z / LOOP.b) + Math.PI;
    let bestA: number | null = null, bestScore = -1;
    for (const off of [0, .6, -.6, 1.2, -1.2, 1.8, -1.8]) {
      const a = opposite + off, p = trafficPose({ a });
      const dPlayer = Math.hypot(p.x - v.x, p.z - v.z);
      const dTraffic = Math.min(...traffic.map(t => {
        const q = trafficPoseKnocked(t); return Math.hypot(p.x - q.x, p.z - q.z);
      }), 999);
      if (dPlayer > 45 && dTraffic > 14 && dPlayer > bestScore) { bestScore = dPlayer; bestA = a; }
    }
    if (bestA === null) { r.t = 2; continue; }
    trafficRespawns.splice(i, 1);
    spawnTraffic(r.id, r.cruise, bestA);
  }
}
function trafficPose(t: { a: number }) {
  const cx = Math.sin(t.a) * LOOP.a, cz = Math.cos(t.a) * LOOP.b;
  const dx = LOOP.a * Math.cos(t.a), dz = -LOOP.b * Math.sin(t.a);
  const heading = Math.atan2(dx, dz);
  // left of travel direction (India drives on the left)
  const lx = Math.cos(heading), lz = -Math.sin(heading);
  return { x: cx + lx * 1.7, z: cz + lz * 1.7, heading, arc: Math.hypot(dx, dz) };
}
// Drive8: the pose the player SEES — lane pose + knock offset/spin (up
// to ~2.7m off lane). E/hijack/prompt/braking/spawn-clearance all use
// this; lane pose alone made interactions happen metres from the car.
function trafficPoseKnocked(t: Traffic) {
  const p = trafficPose(t);
  return { x: p.x + t.kx, z: p.z + t.kz, heading: p.heading + t.yawOff, arc: p.arc };
}
// Drive9 total traffic velocity: road speed + knock velocity + the
// lane-spring return velocity (kx decays at .55/s, so the car the
// player sees moves at kv - .55k). Impact/hijack math must use this,
// not road speed alone, or a sliding car hits like a parked one.
function trafficVel(t: Traffic, p: { heading: number }) {
  return {
    vx: Math.sin(p.heading) * t.speed + t.kvx - .55 * t.kx,
    vz: Math.cos(p.heading) * t.speed + t.kvz - .55 * t.kz,
  };
}
// Apply an impulse delta to a traffic car: forward part changes road
// speed, remainder is knock slide, yaw kick spins it (drive9 shared
// by player/traffic/parked impacts).
function applyTrafficImpulse(t: Traffic, heading: number, dvx: number, dvz: number, yawKick: number) {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  const fwd = dvx * fx + dvz * fz;
  // Drive16 knock overspeed: clamping to maxKmh discarded the
  // impulse momentum (auto capped 54km/h) while the player kept
  // his computed dv, so a 170 rear-end became a 3.4s grind convoy
  // at ~32km/h, pen .54m, second impact (probe 2026-12-20) — the
  // direct-stop feel in another form. A launched gaadi may exceed
  // its engine top speed; stepTraffic's target decel (6.5m/s^2)
  // bleeds it back to cruise. Bounds are sanity only: +42m/s
  // (151km/h, auto centre-hit at 170 launches ~129), -8 reverse
  // (head-on truck shoved back ~-23km/h). Cruise driving never
  // reaches these: target <= cruise <= maxKmh.
  t.speed = Math.max(-8, Math.min(42, t.speed + fwd));
  t.kvx += dvx - fwd * fx; t.kvz += dvz - fwd * fz;
  t.yawVel += Math.max(-.85, Math.min(.85, yawKick));
}

// NPC cast: real animated GLBs, idle / dodge / stagger / flee / scold.
type Line = [who: 'npc' | 'hero', text: string];
interface Npc { person: Person; x: number; z: number; vx: number; vz: number; state: string; t: number; home: [number, number];
  name: string; role: string; lines: Line[]; again: Line[]; talked: number; yaw: number; phase: number; strollT: number; tx: number; tz: number }
const npcs: Npc[] = [];
// Drive239 W1: one sampler bundle for npcGround pure laws.
const npcGroundSamplers = {
  obbDist: buildingObbDist, waterDepth: waterDepthAt,
  kind: (x: number, z: number) => surfaceAt(x, z).kind,
};
const npcFactorAt = (n: Npc) => npcGroundFactor(
  surfaceAt(n.x, n.z).kind, waterDepthAt(n.x, n.z),
  mudDepthAt(n.x, n.z), !!(n as any).carryLoaded);
{
  const cast: [string, number, number, string, string, Line[], Line[]][] = [
    ['assets/npc-farmer.glb', -8, 56, 'Tau Ramphal', 'Kisan', [
      ['npc', 'Ram Ram, daakiya! Sarson dekhi? Is saal phool ghane khile hain.'],
      ['hero', 'Ram Ram Tau. Parcel bhi time par, fasal bhi time par.'],
      ['npc', 'Bas ek baat — tractor chalao toh khet ki med na todo, samjhe?'],
      ['hero', 'Pakka Tau, med bacha ke chalunga.']],
     [['npc', 'Aur suna? Paani ki baari kal subah hai.'], ['hero', 'Theek hai Tau, Ram Ram!']]],
    ['assets/npc-dadi.glb', -11, 54, 'Dadi Phoolwati', 'Gaon ki Dadi', [
      ['npc', 'Arre beta, kitna dubla ho gaya! Ghar ki lassi piyega?'],
      ['hero', 'Dadi, parcel pahuncha ke pakka aaunga.'],
      ['npc', 'Jaldi chal, par sambhal ke. Gaadi wale andhe hote hain aajkal.'],
      ['hero', 'Aap fikar na karo Dadi, main kinare kinare chalunga.']],
     [['npc', 'Beta, topi pehen le, dhoop tez hai.'], ['hero', 'Ji Dadi!']]],
    ['assets/npc-woman.glb', 6, 55, 'Sunita', 'School Teacher', [
      ['npc', 'Namaste! Mere school ke bacchon ki copyan aayi kya Dakghar mein?'],
      ['hero', 'Namaste ji. Aaj ki daak mein dekh ke batata hoon.'],
      ['npc', 'Bacche intezaar kar rahe hain. Aur haan — cycle ghanti baja ke chalana.'],
      ['hero', 'Ghanti bhi, parcel bhi — dono time par!']],
     [['npc', 'Padhai ka parcel sabse zaroori hota hai, hai na?'], ['hero', 'Bilkul ji.']]],
    ['assets/npc-postman.glb', 8.6, 53.4, 'Ramesh', 'Senior Daakiya', [
      ['npc', 'Oye naye daakiya! Rasta yaad hua ya abhi bhi bhatakta hai?'],
      ['hero', 'Ramesh bhai, Sarsonpur ab jeb mein hai.'],
      ['npc', 'Shabaash. Ek nuskha — parcel pehle, shor baad mein. Samjha?'],
      ['hero', 'Samajh gaya bhai. Shor kam, kaam zyada.']],
     [['npc', 'Daak kabhi rukti nahi, beta.'], ['hero', 'Aur daakiya bhi nahi!']]],
    ['assets/npc-shopkeeper.glb', -12, 49.5, 'Seth Banwari', 'Dukaan Wala', [
      ['npc', 'Aao aao daakiya ji! Chai piyoge ya seedha udhaar likhun?'],
      ['hero', 'Seth ji, pehle parcel, chai uske baad.'],
      ['npc', 'Dukaan pe parcel chhodna ho toh counter pe rakh dena, main de dunga.'],
      ['hero', 'Dhanyavaad Seth ji, ye toh kaam asaan ho gaya.']],
     [['npc', 'Batao, aaj kya chahiye?'], ['hero', 'Bas aapki dua, Seth ji.']]],
    // Drive29 w10: Amro, opening named recipient at Peepal wala ghar
    // (107.6m). Approved npc-woman GLB reused — distinct person by
    // place/nameplate/role; a picture-first own asset is still owed.
    ['assets/npc-woman.glb', AMRO.x, AMRO.z, AMRO.name, AMRO.role, [
      ['npc', 'Ram Ram beta! Peepal wali Amro main hi hoon. Parcel time par, yehi Izzat hai.'],
      ['hero', 'Ram Ram Amro ji. Shor kam, kaam time par — yaad rahega.'],
      ['npc', 'Izzat badhegi toh gaon ke darwaze khulenge. Shor machaya toh log mana kar denge.'],
      ['hero', 'Samajh gaya ji.']],
     [['npc', 'Aur suna? Sarson mein phool aa gaye.'], ['hero', 'Haan ji, peeli chaadar bichh gayi!']]],
  ];
  cast.forEach(([url, x, z, name, role, lines, again], i) => {
    const person = personMesh(url, name); // Drive61 wA variant by name
    person.group.position.set(x, 0, z);
    scene.add(person.group);
    npcs.push({ person, x, z, vx: 0, vz: 0, state: 'idle', t: 0, home: [x, z],
      name, role, lines, again, talked: 0, yaw: Math.PI, phase: i * 1.7, strollT: 3 + i * 2.3, tx: x, tz: z });
  });
}
// Drive32 w31: Ramesh staged at the forecourt for his line (was home
// (8.6,53.4), 24.8m east behind the opening camera — a shout from
// off-screen). Home stays east: once ride/rescue releases the hold
// below, home-return walks him back; returning players never move.
if (opening.beat === 'wake' || opening.beat === 'ramesh'
    || opening.beat === 'pickup') {
  const r = npcs.find(n => n.name === 'Ramesh');
  if (r) { r.x = OPENING_STAGE.ramesh.x; r.z = OPENING_STAGE.ramesh.z;
    r.tx = r.x; r.tz = r.z; r.vx = 0; r.vz = 0;
    r.yaw = Math.atan2(OPENING_STAGE.spawn.x - r.x,
      OPENING_STAGE.spawn.z - r.z);
    r.person.group.position.set(r.x, 0, r.z); }
}

// Drive30 w03 grass carriers: dedicated villagers on field->home
// waypoint routes (GRASS_CARRIERS), appended AFTER the 6 mission
// cast so cast=slice(0,6), talked save and missionIdx are untouched.
// State 'carry' keeps them out of stroll/home-return/helper/nearNpc;
// knock -> stagger -> scold -> idle, controller below reclaims them.
// Bundle mesh rides the person group (head/shoulder), visible loaded.
// Drive126 lane-npc: per-person dialogue hooks. Repeat talk used
// one gossip/rank opener for all 10 names and carriers shared
// identical lines; persons must sound like themselves. Hook slot
// is talked-branch only (startDlg precedence untouched).
const NPC_HOOKS: Record<string, { shor: string; izzat: string }> = {
  'Tau Ramphal': { shor: 'Shor machaya toh bhains bhi chaunk jaati hai, beta.',
    izzat: 'Gaon mein tera naam izzat se liya jaata hai ab.' },
  'Dadi Phoolwati': { shor: 'Itna shor? Mere kaan ab bhi tez hain, beta.',
    izzat: 'Sab kehte hain daakiya bada shareef hai. Lassi piyega?' },
  'Sunita': { shor: 'Bacche shor se padh nahi paate, daakiya ji.',
    izzat: 'Bacche aapki cycle ki ghanti pehchaan lete hain ab.' },
  'Ramesh': { shor: 'Shor kam, kaam zyada — bhool gaya nuskha?',
    izzat: 'Shabaash. Senior daakiya ko tujh par garv hai.' },
  'Seth Banwari': { shor: 'Shor se graahak bhaag jaate hain, daakiya ji!',
    izzat: 'Izzat wala graahak hai tu — chai meri taraf se.' },
  'Amro': { shor: 'Peepal ke neeche bhi shor sunai deta hai, beta.',
    izzat: 'Izzat badhi hai teri — darwaze khul rahe hain.' },
  'Kamla': { shor: 'Gaadi dheere chalao, ghaas gir jaati hai!',
    izzat: 'Tum raasta chhod dete ho, ye baat yaad rehti hai.' },
  'Rajbala': { shor: 'Horn kam bajao, bhains raaste mein hoti hai.',
    izzat: 'Gaon wale tumhari taareef karte hain, daakiya.' },
  'Balwan': { shor: 'Khet ki med par shor nahi, mehnat hoti hai.',
    izzat: 'Balwan bhi maanta hai — daakiya time ka pakka hai.' },
  'Driver': { shor: 'Phir shor? Meri gaadi wapas kar pehle!',
    izzat: 'Gaadi toh gayi, par tu bura aadmi nahi lagta.' },
};
const CARRIER_LINES: Record<string, { lines: Line[]; again: Line[] }> = {
  'Kamla': { lines: [['npc', 'Ram Ram! Sir par ghaas hai, bhains bhookhi hai.'],
      ['hero', 'Ram Ram Kamla ji, raasta aapka pehle.']],
    again: [['npc', 'Subah khet, shaam ghar — ghaas kabhi khatm nahi hoti.'],
      ['hero', 'Mehnat ko salaam ji.']] },
  'Rajbala': { lines: [['npc', 'Ram Ram daakiya! Ghaas le ja rahi hoon, zara side do.'],
      ['hero', 'Ram Ram Rajbala ji, aaram se jao.']],
    again: [['npc', 'Bhains doodh degi toh chai pakki tumhari.'],
      ['hero', 'Intezaar rahega ji!']] },
  'Balwan': { lines: [['npc', 'Ram Ram! Kandhe par ghaas hai, pashu intezaar kar rahe hain.'],
      ['hero', 'Ram Ram Balwan, bojh bhaari lagta hai.']],
    again: [['npc', 'Bojh se dosti ho gayi hai, daakiya.'],
      ['hero', 'Taaqat ko salaam!']] },
};
const carriers: { route: GrassCarrierRoute; npc: Npc; bundle: THREE.Mesh;
  carryW: number; carryT: number; lag: LoadLag }[] = []; // Drive38 P02
{
  const bundleGeo = grassBundleGeometry();
  const bundleMat = themeMaterial('fodder', { name: 'theme-fodder-bundle' }); // Drive60 w06
  GRASS_CARRIERS.forEach((def, i) => {
    const route = new GrassCarrierRoute(def);
    const [sx, sz] = route.startPose();
    // Integrator: literal GLB paths (bundler zero-fetch verification
    // rejects dynamic template paths — w03 carrier defs).
    const person = personMesh(def.npc === 'npc-farmer'
      ? 'assets/npc-farmer.glb' : 'assets/npc-woman.glb', def.name); // Drive61 wA variant
    person.group.position.set(sx, 0, sz);
    scene.add(person.group);
    const bundle = new THREE.Mesh(bundleGeo, bundleMat);
    bundle.castShadow = false; bundle.receiveShadow = false;
    if (def.carry === 'head') { bundle.position.set(0, 1.58, 0); bundle.rotation.z = .08; }
    else { bundle.position.set(.30, 1.40, -.05); bundle.rotation.z = .55; }
    bundle.visible = route.loaded;
    person.group.add(bundle);
    const npc: Npc = { person, x: sx, z: sz, vx: 0, vz: 0, state: 'carry', t: 0,
      home: def.to, name: def.name, role: def.role,
      lines: CARRIER_LINES[def.name]?.lines ?? [['npc', 'Ram Ram!'],
        ['hero', 'Ram Ram ji!']],
      again: CARRIER_LINES[def.name]?.again ?? [['npc', 'Ram Ram!'],
        ['hero', 'Ram Ram ji!']],
      talked: 0, yaw: Math.PI, phase: 4.1 + i * 2.3, strollT: 99, tx: sx, tz: sz };
    (npc as any).carrier = def.id;
    npcs.push(npc);
    carriers.push({ route, npc, bundle, carryW: 0, carryT: 0, lag: new LoadLag() });
  });
}

// Drive25 W27: talked persists (reload replayed intros, kept rupees).
if (Array.isArray(savedMission?.talked))
  npcs.forEach((n, i) => { if (isFinite(savedMission.talked[i])) n.talked = Math.min(9999, Math.max(0, Math.floor(savedMission.talked[i]))); });

// Dialogue (Team C): T talk on foot (E stays enter/hijack), T/E/Space or
// tap advances, Esc closes. Panel is plain DOM from main.ts — no index.html
// change, pointer-events only on the prompt/panel so camera drag survives.
const dlgEl = document.createElement('div');
dlgEl.id = 'dlg'; dlgEl.setAttribute('role', 'dialog');
dlgEl.setAttribute('aria-label', 'Baat-cheet');
dlgEl.style.cssText = 'position:fixed;z-index:7;left:50%;transform:translateX(-50%);' +
  ('bottom:calc(' + (matchMedia('(pointer:coarse)').matches ? '148px' : '12px') + ' + env(safe-area-inset-bottom));width:min(92vw,520px);display:none;') +
  'background:rgba(24,18,10,.88);color:#fff7e8;border:1px solid rgba(255,201,51,.55);' +
  'border-radius:12px;padding:10px 14px 8px;font-family:system-ui,sans-serif;cursor:pointer;' +
  'box-shadow:0 6px 24px rgba(0,0,0,.45)';
const promptEl = document.createElement('div');
promptEl.id = 'prompt'; promptEl.setAttribute('role', 'status');
promptEl.style.cssText = 'position:fixed;z-index:7;left:50%;transform:translateX(-50%);' +
  'bottom:calc(' + (matchMedia('(pointer:coarse)').matches ? '148px' : '16px') + ' + env(safe-area-inset-bottom));display:none;' +
  'background:rgba(24,18,10,.78);color:#ffe9b0;border:1px solid rgba(255,201,51,.5);' +
  'border-radius:16px;padding:6px 14px;font:600 13px system-ui,sans-serif;' +
  'white-space:pre-line;max-width:min(88vw,480px);text-align:center;line-height:1.35'; // Drive25 W25 wraps/stacks; Drive91 lane-hud 560->480: long teach prompt was 471x67=21% of 512x288 and covered the credits pill at 800px; 480 clears credits >=~700px fine (520-700 residual named in lane report)
// Drive65 laneF speed vignette: peripheral darkening cue (views.ts
// speedCue), z5 BELOW prompt/dialogue (z7) + pointer-events none,
// so it can never occlude or steal taps from the prompt.
const speedVigEl = document.createElement('div');
speedVigEl.id = 'speed-vignette'; speedVigEl.setAttribute('aria-hidden', 'true');
speedVigEl.style.cssText = 'position:fixed;inset:0;z-index:5;pointer-events:none;opacity:0;' +
  'background:radial-gradient(ellipse at center, transparent 52%, rgba(12,7,2,.85) 100%)';
appendToBody(speedVigEl);
let speedVigShown = 0;
// Drive70 lane09 peripheral speed streaks (views.ts speedCue.streak):
// radial smear masked to the outer ring, same z5/pointer-events law
// as the vignette, below prompt/dialogue. Static gradient — the
// roadside/dashes supply the motion, this supplies edge flow read.
const speedStreakEl = document.createElement('div');
speedStreakEl.id = 'speed-streaks'; speedStreakEl.setAttribute('aria-hidden', 'true');
speedStreakEl.style.cssText = 'position:fixed;inset:0;z-index:5;pointer-events:none;opacity:0;' +
  'background:repeating-conic-gradient(from -90deg at 50% 50%,transparent 0deg 5deg,rgba(255,240,214,.55) 5.4deg 6deg,transparent 6.4deg 11deg);' +
  '-webkit-mask-image:radial-gradient(ellipse at center,transparent 54%,black 88%);' +
  'mask-image:radial-gradient(ellipse at center,transparent 54%,black 88%)';
appendToBody(speedStreakEl);
let speedStreakShown = 0;
appendToBody(dlgEl, promptEl);
dlgEl.setAttribute('aria-live', 'polite'); // Drive25 W27
promptEl.setAttribute('aria-live', 'polite'); // w21: opening objective is prompt-only
let promptAction: PromptAction | null = null; // Drive63 lane02: promptOrder() top = tap target
let hudExpanded = false; // Drive77: compact HUD default; U expands (legacy full)
let parcelTooFast = false; // Drive25 W25/W33: sprint-through explains itself

// ---- Drive60 w08: jump / crouch / openable doors -------------------
// Pure numbers in world/heroActions.ts; this block owns state, leaf
// meshes, registry colliders and the B/tap door verb. House doors
// ship OPEN (frac 1, today's behaviour: parcel flow untouched) and
// can be shut/opened; the leaf collider follows the swing, so a shut
// door blocks hero/NPC/gaadi and an open leaf blocks its swing arc
// against the wall. Drive63 lane10: the 6 GLB houses DO have a real
// veranda-door aperture + interior (Drive59 w01) but only a static
// open leaf — now every building (6 houses + Dakghar + haveli = 8/8)
// gets a hinged B/tap door; static duplicate leaves removed.
// Drive67 lane01: + 6 far huts = 14/14 dwellings with real doors.
const heroJump = createJump(0);
// Drive79 laneP punch state (punch.ts owns combo/stamina/pose).
const heroPunch = createPunch();
let punchHitStopT = 0, punchRepDone = false;
let punchTarget: Npc | null = null;
// Drive86 HUMAN-HOOKS: freeze/stage staging (?proof=1 hooks below).
// Inert in normal play: hooks install only under PROOF, so hold()
// is always null and every tick-hold branch is skipped.
const humanStage = createHumanStage();
interface StagedNpcSave { x: number; z: number; vx: number; vz: number;
  yaw: number; state: string; t: number; tx: number; tz: number;
  strollT: number; hitT: unknown; hitMag: unknown; hitSide: unknown;
  composure: unknown; baseYaw: unknown }
let stagedNpc: { npc: Npc; distM: number; save: StagedNpcSave } | null = null;
let lastReactKey = '';
let stagedContactHit: boolean | null = null;
const heroCrouch = createCrouch();
let heroLift = 0; // feet height above support while airborne (resolve/pose)
let camCrouchDrop = 0; // Drive67 chase-target crouch drop
const camCrouchState = createCamCrouchDrop(); // Drive91 phase (trapezoid velocity)
interface DoorLeaf {
  hingeX: number; hingeZ: number; length: number;
  dirX: number; dirZ: number; sign: 1 | -1; baseRotY: number;
  group: THREE.Group; colliderId: string;
}
interface HouseDoor {
  id: string; label: string; state: DoorState;
  centreX: number; centreZ: number; baseY: number; height: number;
  leaves: DoorLeaf[];
}
const doorLeafMesh = (length: number, height: number, dirX: number) => {
  // Leaf in hinge-local space: extends +X * sign(dirX) so the group
  // rotation.y = sign * doorAngleRad swings the tip inward.
  // Drive63 lane14: panel+3 ledges+knob were 5 meshes/leaf (45
  // draws scene-wide, 25 in the spawn frustum). One vertex-coloured
  // merged mesh/leaf, same boxes/sphere/seats/colours; knob brass
  // keeps its colour, loses metalness .8 (5.5cm, roughness .5 mix).
  const g = new THREE.Group();
  const parts: THREE.BufferGeometry[] = [];
  const addPart = (geo: THREE.BufferGeometry, hex: number,
      x: number, y: number, z: number) => {
    const part = geo.index ? geo.toNonIndexed() : geo;
    part.translate(x, y, z);
    const c = new THREE.Color(hex);
    const n = part.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    part.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // mergeGeometries needs one attribute set: drop uv (untextured).
    part.deleteAttribute('uv');
    parts.push(part);
  };
  addPart(new THREE.BoxGeometry(length, height, .07), 0x6b4423,
    dirX * length / 2, height / 2, 0);
  for (const fy of [.18, .52, .86]) // ledges, proud of both faces
    addPart(new THREE.BoxGeometry(length * .96, .14, .11), 0x4a2c14,
      dirX * length / 2, height * fy, 0);
  addPart(new THREE.SphereGeometry(.055, 10, 8), 0xb08d3e,
    dirX * (length - .14), height * .48, .09);
  const leaf = new THREE.Mesh(mergeGeometries(parts)!,
    new THREE.MeshStandardMaterial({ vertexColors: true,
      roughness: .85, metalness: .15 }));
  leaf.name = 'door-leaf';
  leaf.castShadow = true; leaf.receiveShadow = true;
  g.add(leaf);
  return g;
};
const houseDoors: HouseDoor[] = [];
function addHouseDoor(id: string, label: string, centreX: number,
  centreZ: number, baseY: number, height: number,
  leaves: { hingeX: number; hingeZ: number; length: number;
    dirX: number; dirZ: number; sign: 1 | -1; baseRotY?: number }[]) {
  const door: HouseDoor = { id, label, state: createDoor(true),
    centreX, centreZ, baseY, height, leaves: [] };
  leaves.forEach((lf, i) => {
    const group = doorLeafMesh(lf.length, height,
      lf.baseRotY !== undefined ? 1 : lf.dirX); // rotated: panel +x
    group.position.set(lf.hingeX, baseY, lf.hingeZ);
    scene.add(group);
    const colliderId = `door:${id}:leaf-${i}`;
    const geom = leafGeom(lf.hingeX, lf.hingeZ, lf.length,
      lf.dirX, lf.dirZ, 1, DOOR.houseOpenRad, lf.sign);
    registry.register({ id: colliderId,
      shape: { kind: 'obb', hw: lf.length / 2, hd: .05, rot: geom.rot },
      x: geom.cx, z: geom.cz, y0: baseY, y1: baseY + height,
      cls: 'hard', material: 'wood', entity: 'door:' + id,
      role: 'doorleaf', // Drive94: >=900kg snaps the leaf (obstacle.ts)
      visual: { bounds: [geom.cx - lf.length / 2, geom.cz - lf.length / 2,
        geom.cx + lf.length / 2, geom.cz + lf.length / 2],
        src: 'heroActions door leaf (Drive60 w08)' } });
    door.leaves.push({ ...lf, baseRotY: lf.baseRotY ?? 0, group, colliderId });
  });
  houseDoors.push(door);
  syncHouseDoor(door);
}
// Dakghar + haveli specs live in dakghar.ts (Drive64 lane08: pure,
// houseEnter.test.ts gates the exact leaves hung here).
addHouseDoor('dakghar', DAKGHAR_DOOR.label, DAKGHAR_DOOR.centreX,
  DAKGHAR_DOOR.centreZ, DAKGHAR_DOOR.baseY, DAKGHAR_DOOR.height,
  [...DAKGHAR_DOOR.leaves]);
addHouseDoor('haveli', HAVELI_DOOR.label, HAVELI_DOOR.centreX,
  HAVELI_DOOR.centreZ, HAVELI_DOOR.baseY, HAVELI_DOOR.height,
  [...HAVELI_DOOR.leaves]);
// Drive126: haveli ground room doors (baithak/store/side/back/stair).
for (const lf of HAVELI_LEAVES)
  addHouseDoor(lf.id, lf.label, lf.centreX, lf.centreZ,
    lf.baseY, lf.height, [lf.leaf]);
// Drive63 lane10: every NPC house door (rotated placements; hinge/
// closedDir/baseRotY from houseInterior.houseDoorLeaf, ships open).
// Drive126: + front porch leaf per house (ships open).
for (const b of HOUSES) {
  const lf = houseDoorLeaf(b);
  addHouseDoor(b.id, lf.label, lf.centreX, lf.centreZ,
    lf.baseY, lf.height, [lf]);
  const ff = houseFrontDoorLeaf(b);
  addHouseDoor(b.id + '-front', ff.label, ff.centreX, ff.centreZ,
    ff.baseY, ff.height, [ff]);
}
// Drive67 lane01: far field huts get the same hinged leaf (was a
// painted panel on a solid box) — every dwelling now 14/14 doors.
for (const hut of FAR_HUTS) {
  const lf = hutDoorLeaf(hut);
  addHouseDoor(hut.id, lf.label, lf.centreX, lf.centreZ,
    lf.baseY, lf.height, [lf]);
}
function syncHouseDoor(door: HouseDoor) {
  for (const lf of door.leaves) {
    lf.group.rotation.y = lf.baseRotY + lf.sign
      * doorAngleRad(door.state.frac, DOOR.houseOpenRad);
    const geom = leafGeom(lf.hingeX, lf.hingeZ, lf.length,
      lf.dirX, lf.dirZ, door.state.frac, DOOR.houseOpenRad, lf.sign);
    registry.update(lf.colliderId, { x: geom.cx, z: geom.cz,
      shape: { kind: 'obb', hw: lf.length / 2, hd: .05, rot: geom.rot },
      visual: { bounds: [geom.cx - lf.length / 2, geom.cz - lf.length / 2,
        geom.cx + lf.length / 2, geom.cz + lf.length / 2],
        src: 'heroActions door leaf (Drive60 w08)' } });
  }
}
/** Hero standing where a house leaf must sweep/latch? Checked at the
 *  target pose, so a door never closes through him in the doorway. */
function houseDoorBlocked(door: HouseDoor, dt: number): boolean {
  if (!onFoot) return false;
  // Drive66 lane04: sweep the NEXT substep's arc, not just the
  // target pose — a hero mid-arc (clear of both shut and open
  // leaf) was swung through. Leaf stops short of him, resumes
  // when he steps clear.
  const next = door.state.frac + Math.max(-DOOR.swingPerS * dt,
    Math.min(DOOR.swingPerS * dt, door.state.target - door.state.frac));
  return door.leaves.some(lf => leafSweepBlocks(v.x, v.z, .35,
    lf.hingeX, lf.hingeZ, lf.length, lf.dirX, lf.dirZ,
    door.state.frac, next, DOOR.houseOpenRad, lf.sign));
}
// Vehicle driver doors (pickup/truck GLB door_hinge): standalone
// open/shut beside a parked gaadi, state per mesh so it survives
// park/enter cycles. Entry/exit animation owns the angle while it
// runs (setDoorAngle in the loop); seated = shut (attachSeated).
const vehDoorState = new WeakMap<object, DoorState>();
const vehDoorOf = (meshKey: object): DoorState => {
  let s = vehDoorState.get(meshKey);
  if (!s) { s = createDoor(false); vehDoorState.set(meshKey, s); }
  return s;
};
/** World leaf segment of a parked pickup/truck driver door, or null
 *  for open vehicles (cycle/scooter/auto/tractor have no door). */
function vehDoorLeaf(p: typeof parked[number]) {
  const spec = ENTRY[p.id].door;
  if (!spec) return null;
  const state = vehDoorOf(p.mesh);
  const angle = doorAngleRad(state.frac, spec.maxAngle);
  const hinge = toWorld(p.x, p.z, p.heading, spec.hinge[0], spec.hinge[2]);
  // Closed leaf runs hinge -> rear (-Z local); hinge.rotation.y=angle
  // maps that to (-sin, -cos) local (seated.ts setDoorAngle).
  const len = Math.abs(spec.hinge[2] - ENTRY[p.id].doorZ) + .35;
  const tipLocal = { x: spec.hinge[0] - Math.sin(angle) * len,
    z: spec.hinge[2] - Math.cos(angle) * len };
  const tip = toWorld(p.x, p.z, p.heading, tipLocal.x, tipLocal.z);
  const handle = toWorld(p.x, p.z, p.heading,
    ENTRY[p.id].hand[0], ENTRY[p.id].hand[2]);
  return { state, spec, hinge, tip, handle, angle };
}
/** Every door the hero could toggle right now (prompt + B share
 *  this, so the prompt never promises a refused toggle). */
function doorCandidates(): { cand: DoorCandidate;
  toggle: () => void }[] {
  const out: { cand: DoorCandidate; toggle: () => void }[] = [];
  if (!onFoot || dlg || entry || riding || sit.seat
      || climb.active || falling) return out;
  // Drive126: height gate is per-door (baseY vs feet), not blanket
  // foot.offset>1.2 — haveli upper/gallery heroes may toggle room
  // doors on their floor, a roof hero still cannot flip a door
  // 7m below (baseY mismatch), ground hero cannot flip upper doors.
  const footYNow = heightAt(v.x, v.z) + foot.offset;
  const facing = (x: number, z: number) => {
    const dx = x - v.x, dz = z - v.z, d = Math.hypot(dx, dz) || 1;
    return (dx * Math.sin(v.heading) + dz * Math.cos(v.heading)) / d;
  };
  for (const door of houseDoors) {
    if (Math.abs(door.baseY - footYNow) > 1.2) continue;
    const dist = Math.hypot(door.centreX - v.x, door.centreZ - v.z);
    if (dist > DOOR.reachM + .6) continue;
    out.push({ cand: { id: 'house:' + door.id, label: door.label,
      x: door.centreX, z: door.centreZ, dist,
      facingDot: facing(door.centreX, door.centreZ),
      // LOS to the leaf centre: the leaf itself is in boxColliders
      // via legacy refresh, so sample to a point .5m before it.
      losClear: !losBlocked(v.x, v.z,
        v.x + (door.centreX - v.x) * .8, v.z + (door.centreZ - v.z) * .8),
      open: door.state.target === 1 },
      toggle: () => { toggleDoor(door.state); } });
  }
  if (heightBlocked()) return out; // vehicle doors: ground only
  for (const p of parked) {
    const leaf = vehDoorLeaf(p);
    if (!leaf) continue;
    if (Math.hypot(p.vx, p.vz) > 1) continue; // rolling gaadi: no door play
    const dist = Math.hypot(leaf.handle.x - v.x, leaf.handle.z - v.z);
    if (dist > DOOR.reachM + .6) continue;
    const gate = entryGate(p.id,
      ...(() => { const l = toLocal(p.x, p.z, p.heading, v.x, v.z);
        return [l.x, l.z] as const; })());
    out.push({ cand: { id: 'veh:' + p.id, label: p.id + ' darwaza',
      x: leaf.handle.x, z: leaf.handle.z, dist,
      facingDot: facing(leaf.handle.x, leaf.handle.z),
      losClear: gate.ok || gate.reason === 'too-far',
      open: leaf.state.target === 1 },
      toggle: () => { toggleDoor(leaf.state); } });
  }
  return out;
}
function tryDoorToggle(): boolean {
  const cands = doorCandidates();
  const pick = pickDoor(cands.map(c => c.cand));
  if (!pick) {
    // Drive64 lane15: B/🚪 is gated seated/riding (doorCandidates),
    // so the refusal must name that gate, not teach a dead press;
    // coarse has no B key, the button is 🚪.
    if (riding) say('Ghode pe baithe darwaza nahi — pehle utro');
    else if (sit.seat) say('Baithe ho — pehle utho, phir darwaza');
    else if (onFoot && !dlg) say(COARSE
      ? 'Darwaza paas nahi — darwaze ke saamne khade hoke 🚪 dabao'
      : 'Darwaza paas nahi — darwaze ke saamne khade hoke B dabao');
    return false;
  }
  const hit = cands.find(c => c.cand.id === pick.id)!;
  hit.toggle();
  say(pick.label + (pick.open ? ' band ho raha hai' : ' khul raha hai'));
  return true;
}
/** Per-substep: swing house + parked vehicle doors, sync visuals and
 *  colliders. A leaf holds rather than sweeping through the hero. */
function stepDoors(dt: number) {
  let legacyDirty = false;
  for (const door of houseDoors) {
    if (door.state.frac === door.state.target) continue;
    const r = stepDoor(door.state, dt, houseDoorBlocked(door, dt));
    if (r.moved) { syncHouseDoor(door); legacyDirty = true; }
  }
  if (legacyDirty) refreshLegacy(); // LOS/penalty see the leaf too
  for (const p of parked) {
    const leaf = vehDoorLeaf(p);
    if (!leaf) continue;
    if (vehicleDoorAutoClose(Math.hypot(p.vx, p.vz)))
      leaf.state.target = 0; // rolling gaadi: door slams shut
    if (leaf.state.frac === leaf.state.target) continue;
    const blocked = onFoot && heroBlocksDoor(v.x, v.z, .35,
      { cx: 0, cz: 0, rot: 0, tipX: leaf.tip.x, tipZ: leaf.tip.z,
        dirX: 0, dirZ: 0 }, leaf.hinge.x, leaf.hinge.z);
    if (stepDoor(leaf.state, dt, blocked).moved)
      // Drive97: standalone toggle is the driver leaf (vehDoorLeaf
      // canonical hinge); bus passenger leaf opens on entry only.
      setDoorAngle(p.mesh,
        doorAngleRad(leaf.state.frac, leaf.spec.maxAngle), -1);
  }
  // Player gaadi door: entry anim / attachSeated own it; driving
  // with a door left open (standalone toggle, then 1-6 switch) shuts.
  if (!onFoot && !entry && ENTRY[v.id].door
      && vehicleDoorAutoClose(v.speed)) setDoorAngle(mesh, 0);
}
/** Per-substep jump + crouch. Ground = terrain + step support (the
 *  same support heroSupport eases foot.offset toward), so jumping
 *  onto a crate/chabutra lands on its top and jumping off falls. */
function tryMantle(): boolean {
  if (!onFoot || dlg || entry || riding || sit.seat || carrying || pickupBusy() || jump.mode === 'mantle') return false;
  const feetY = footYOf(foot, heightAt(v.x, v.z)) + heroLift;
  const t = findMantle(registry.query(v.x, v.z, 1.6), v.x, v.z, v.heading, feetY, heroJump.air ? 0.12 : MANTLE_MIN_RISE);
  if (!t) return false;
  startMantle(jump, t, v.x, v.z, feetY);
  // Drive79 laneE: clear the ballistic state, not just .air —
  // stale vy/y from a mid-air mantle made the first grounded
  // stepJump after top-out read a ledge drop and fall again.
  heroJump.air = false; heroJump.vy = 0; heroJump.buffer = 0;
  heroJump.y = feetY; heroLift = 0; v.speed = 0; v.slideX = 0; v.slideZ = 0;
  say('Chadh gaye — sambhal ke'); return true;
}
function stepHeroActions(dt: number) {
  const hold = humanStage.hold(); // Drive86: null in normal play
  // Drive67 lane12: C toggle only — never Ctrl (Ctrl+W closes tab).
  const wantCrouch = onFoot && !riding && !entry && !dlg && !sit.seat
    && heroCrouch.toggled;
  let headroomOk = true;
  if (onFoot && heroCrouch.amount > .05 && !wantCrouch) {
    const footY = footYOf(foot, heightAt(v.x, v.z));
    headroomOk = canStand(
      registry.query(v.x, v.z, .35, { includeAll: true }), footY);
  }
  if (hold?.mode === 'crouch') // Drive86 crouch hold: no toggle decay
    applyCrouchFreeze(heroCrouch, hold.w ?? 1);
  else stepCrouch(heroCrouch, dt, wantCrouch && !heroJump.air, headroomOk);
  if (!onFoot || riding || entry || sit.seat) {
    heroJump.air = false; heroJump.buffer = 0; heroLift = 0;
    heroJump.y = heightAt(v.x, v.z);
    return;
  }
  if (jump.mode === 'mantle') {
    const ev2 = stepMantleJump(jump, dt, foot.supportY, false);
    const mp = mantlePose(jump);
    if (mp) { v.x = mp.x; v.z = mp.z; }
    // Drive79: stepFoot already ran this substep and held-W kept
    // building v.speed under the pose overwrite — top-out then
    // launched at full walk/sprint speed. Pose owns XZ; kill it.
    v.speed = 0; v.slideX = 0; v.slideZ = 0;
    foot.offset = Math.max(0, jump.y - heightAt(v.x, v.z));
    if (ev2.mantleDone) { foot.supportY = jump.y; heroJump.y = jump.y;
      heroJump.vy = 0; snapHeroFoot(); }
    heroLift = 0; return;
  }
  const { terrainY, support } = heroSupport(true);
  const groundY = Math.max(terrainY, support.y);
  const canJump = !dlg && !pickupBusy()
    && !(carrying && parcelKind === 'heavy');
  if (hold?.mode === 'jump' && hold.vy !== undefined) {
    // Drive86 jump hold: vy + apex-consistent lift pinned, no
    // gravity/landing; pose channels set to targets (humanStage).
    heroCrouch.amount = 0; heroCrouch.toggled = false;
    heroLift = applyJumpFreeze(heroJump, hold.vy,
      terrainY + foot.offset);
    return;
  }
  const ev = stepJump(heroJump, dt, groundY, canJump,
    (carrying ? JUMP.carryV0Scale : 1)
      * crouchJumpV0Scale(heroCrouch.amount)); // Drive67 crouch-jump .8x
  // Drive79 laneE: lift above the rendered base (terrain +
  // eased foot.offset), not above the support — crossing a
  // crate edge mid-air jumped groundY and dipped/popped the
  // body by the support delta in one substep (see airLift).
  heroLift = heroJump.air ? airLift(heroJump.y, terrainY + foot.offset) : 0;
  if (ev.tookOff) heroCrouch.toggled = false; // jump stands you up
  if (ev.landed) {
    snapHeroFoot(); // feet exactly on the support landed on
    if (ev.fallSpeed > 2.2)
      audio.footstep(footstepKind(surfaceAt(v.x, v.z).kind, depthAt(v.x, v.z)), ev.fallSpeed > 4.5,
        Math.min(5, ev.fallSpeed));
  }
}
let dlg: { npc: Npc; lines: Line[]; i: number; refused: boolean; chai: boolean; // Drive32 w20 frozen offer
  stage: { x: number; z: number } | null; stageT: number; lineT: number;
  stageTimeout: number; stageBest: number; stageStall: number } | null = null; // Drive51 w12 staging bound
// Drive33 dialogue: cached panel parts so __state.dlgUi can ASSERT the
// nameplate/transcript a capture claims to proof (text, rect, clipping),
// instead of a screenshot being eyeballed. Refilled by renderDlg.
let dlgUiEls: { plate: HTMLElement; prev: HTMLElement; cur: HTMLElement } | null = null;
let dlgUiWho: 'hero' | 'npc' | null = null;
let nearNpc: Npc | null = null;
function renderDlg() {
  // Drive54 w10: dialogue is modal (panel tap advances, panel ✕
  // closes — footer teaches both), but the coarse touch clusters
  // stayed lit under the panel: portrait bottom:148/92vw covered
  // the top two action rows (H/Esc, Space/V) and the brake/STOP
  // tops, leaving half-buttons peeking out and eating taps meant
  // for them. body.dlg-open fades #touch out (index.html) instead
  // of lifting the panel, which would push panelFraming occupancy
  // from ~39% to ~56% of frame height and shrink the two-shot.
  document.body.classList.toggle('dlg-open', !!dlg);
  if (!dlg) { dlgEl.style.display = 'none'; dlgUiEls = null; dlgUiWho = null; return; }
  const sub = subtitleStyle(settings.subtitleScale); // w10 live subtitle size
  // w76: bottom offset was frozen at module load (matchMedia once in
  // cssText); re-evaluate per line so rotate/hybrid coarse-pointer
  // changes (and portrait proof emulation) get the 148px touch lift.
  dlgEl.style.bottom = 'calc(' + (matchMedia('(pointer:coarse)').matches ? '148px' : '12px') +
    ' + env(safe-area-inset-bottom))';
  dlgEl.style.width = sub.widthCss; dlgEl.style.maxHeight = sub.maxHeightCss;
  dlgEl.style.overflow = 'auto';
  const [who, text] = dlg.lines[dlg.i];
  // Drive32 w19 nameplate: per-character enamel plate, speaker tick
  // (identity not colour alone), escaped, and FIXED geometry — nowrap
  // + ellipsis + reserved prev-line slot, so the panel height (and
  // therefore how much of the pair it occludes) no longer jumps
  // between the hero's short plate, a long NPC plate, and line 2+
  // when the transcript line appears.
  const plate = nameplateModel(who, dlg.npc.name, dlg.npc.role);
  const prevH = Math.round(sub.prevPx * 1.35);
  const prev = '<div data-dlg="prev" style="opacity:.45;font-size:' + sub.prevPx + 'px;line-height:1.35;' +
    'height:' + prevH + 'px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;margin-bottom:6px' +
    (dlg.i > 0 ? '">' + escapeHtml(dlg.lines[dlg.i - 1][1]) : ';visibility:hidden">&nbsp;') + '</div>';
  dlgEl.innerHTML = prev +
    // Drive33: plate geometry fixed across speakers (spec min-width
    // 180, never a 12px chip); long names ellipsis, measured in dlgUi.
    '<div data-dlg="plate" style="display:inline-block;box-sizing:border-box;min-width:180px;' +
    'min-height:' + (Math.round(sub.namePx * 1.35) + 8) + 'px;max-width:calc(100% - 34px);overflow:hidden;' +
    'white-space:nowrap;text-overflow:ellipsis;vertical-align:top;background:' + plate.bg +
    ';color:' + plate.ink + ';font-weight:700;font-size:' + sub.namePx +
    'px;line-height:1.35;border-radius:6px;padding:4px 10px;margin-bottom:6px">' +
    plate.tick + ' ' + plate.label + '</div>' +
    '<button type="button" data-close="1" aria-label="Baat band karo" style="float:right;opacity:.85;padding:6px 10px;min-width:44px;min-height:44px;background:none;border:none;color:inherit;font-size:16px;cursor:pointer">✕</button>' +
    // Drive33: reserve the 2-line slot on every line (spec: fixed
    // panel height, paginate never resize) — a 1-line reply no longer
    // shrinks the panel and reframes the pair mid-talk. >2 lines
    // still grows/scrolls (maxHeight 42vh); dlgUi.curClipped flags it.
    '<div data-dlg="cur" style="font-size:' + sub.textPx + 'px;line-height:1.35;min-height:' +
    Math.round(sub.textPx * 1.35 * 2) + 'px">' + escapeHtml(text) + '</div>' +
    '<div style="opacity:.65;font-size:11px;margin-top:6px;text-align:right">' +
    (dlg.i + 1) + '/' + dlg.lines.length + (COARSE ? ' · tap aage · ✕ band</div>' : ' · ' + bindingLabel(settings, 'talk') + '/' + bindingLabel(settings, 'enter') + '/tap aage · Esc band</div>');
  dlgEl.style.display = 'block';
  dlgUiWho = who;
  dlgUiEls = { plate: dlgEl.querySelector('[data-dlg="plate"]') as HTMLElement,
    prev: dlgEl.querySelector('[data-dlg="prev"]') as HTMLElement,
    cur: dlgEl.querySelector('[data-dlg="cur"]') as HTMLElement };
  // w19: measured panel occupancy drives panelFraming() in
  // updateDlgCam (feet clear of the panel top at any subtitle size).
  dlgPanelPx = Math.max(0, innerHeight - dlgEl.getBoundingClientRect().top);
  audio.voiceBlip(who === 'hero' ? 'Daakiya' : dlg.npc.name, text.length); // Drive28 B58
}
// Dialogue two-shot camera: blend 0 = pure chase cam, 1 = authored side
// view. The side is latched at talk start (whichever side the chase cam is
// already on, so the move never crosses through the pair), the pose is
// frozen when dialogue closes, and the blend eases back to the live chase
// pose — no snap in either direction.
// Hour10 tightening (hour9-talk: pair small, ~40% of frame height): 3.15m
// at chest height (1.36m, was 4.5m/1.7m) so both fill ~half the frame;
// look target drops to hip height (0.82m) purely for composition — it
// lifts the pair in frame so feet stay above the dialogue panel/nameplate
// instead of sliding behind it as the camera closes in.
let dlgCamBlend = 0, dlgCamSide = 1;
// Drive32 w19: occlusion-searched pose (side/azimuth/dist) + measured
// panel occupancy. Re-searched mid-talk if something walks/drives
// into the shot; the existing lerp makes any re-pose a glide, no snap.
let dlgPose: DlgPose | null = null, dlgPanelPx = 0, dlgCheckT = 0, dlgReposeT = 0;
const VEHICLE_H: Record<VehicleId, number> = // occluder top heights (m)
  { cycle: 1.15, scooter: 1.25, auto: 1.85, pickup: 1.95, tractor: 2.5, truck: 2.9,
    sedan: 1.65, lorry: 1.85, bike: 1.25, bus: 3.1, thar: 2.01, ptruck: 3.34, rpickup: 1.95, willys: 1.52, ttruck: 3.41 };
function dlgOccluders() {
  // Static world (legacy view, y1 = top height) + parked/traffic
  // vehicles + other villagers. Animals are dynamic registry capsules
  // with no legacy view (Drive30 w03) — a buffalo can still wander
  // into frame; noted, not hidden.
  const boxes = boxColliders.map(b => ({ ...b }));
  for (const q of [...parked, ...traffic.map(t => ({ ...trafficPoseKnocked(t), id: t.id }))]) {
    const fp = FOOTPRINT[q.id];
    boxes.push({ x: q.x, z: q.z, hw: fp.r, hd: fp.half + fp.r, rot: q.heading,
      id: 'veh', cls: 'hard', y1: VEHICLE_H[q.id] } as any);
  }
  const circles = colliders.map(c => ({ ...c }));
  for (const n of npcs) if (!dlg || n !== dlg.npc)
    circles.push({ x: n.x, z: n.z, r: .32, id: 'npc', cls: 'hard', y1: 1.7 } as any);
  return { circles, boxes };
}
// Drive33: authored dialogue FOV. At chase FOV 58 / 3.15m the pair was
// ~48% of frame height (analytic, panelFraming) — a wide shot, not the
// master-plan two-shot. Desktop blends 58->42 at 2.9m (~75% height,
// head NDC ~.86, feet above the panel; Gate0 spec 88-92% puts shoes
// BEHIND the panel, which panelFraming deliberately refuses).
// Portrait stays 74: horizontal fit at sep 1.6m caps height ~36%
// however the FOV moves — spec portrait needs its rotated axis
// (34-40deg), a staging change, not a lens tweak. Not faked here.
const chaseFov = () => cam.aspect < 1 ? 74 : 58;
const dlgFov = () => cam.aspect < 1 ? 74 : 42;
function dlgDist(sep: number) { // authored distance (dialogue.ts, w12)
  return dlgAuthoredDist(sep, dlgFov(), cam.aspect);
}
const dlgCamPos = new THREE.Vector3(), dlgCamLook = new THREE.Vector3(0, .82, 0);
const _chasePos = new THREE.Vector3(), _chaseLook = new THREE.Vector3(), _look = new THREE.Vector3();
// Drive36: distance the current pose search targeted (authored x
// panel distScale at search time). Placement scales pose.dist by
// effDist/dlgPoseEffDist, so panel widening is applied exactly once
// even when a gali re-pose already searched at the widened distance
// (Drive35 multiplied blindly: a clear gali pose at 2.9m was placed
// at 2.9*1.4=4.06m, back inside the wall, for pushDlgLens to shove).
let dlgPoseEffDist = 2.9;
let dlgFrame: ReturnType<typeof panelFraming> | null = null;
// Push a lens point out of tall solids (house/tree/cart). Low solids
// (y1<.9: chabutra, apron, crate) are hovered over, not collided
// with — the old circle loop skipped no low steps and could shove
// the authored pose sideways off a .32m platform edge.
function pushDlgLens(p: THREE.Vector3, ax: number, az: number, side: number) {
  for (let pass = 0; pass < 3; pass++) {
    for (const c of colliders) {
      if (c.y1 < .9) continue;
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), min = c.r + .35;
      if (d < min) { const sc = d > .01 ? min / d : 0;
        p.x = d > .01 ? c.x + dx * sc : c.x - az * side * min;
        p.z = d > .01 ? c.z + dz * sc : c.z + ax * side * min; }
    }
    for (const b of boxColliders) {
      if (isLowStep(b) || b.y1 < .9) continue;
      const push = circleBoxPush(p.x, p.z, .35, b);
      if (push) { p.x += push.nx * push.pen; p.z += push.nz * push.pen; }
    }
  }
}
let dlgFovFrom = 58; // Drive34: live chase FOV captured at blend start
function updateDlgCam(dt: number) {
  const mp9 = motionProfile(settings.reducedMotion); // w10 blend rates
  if (dlgCamBlend <= 0) dlgFovFrom = cam.fov; // speed/portrait FOV, not fixed 58
  dlgCamBlend = Math.max(0, Math.min(1, dlgCamBlend + dt * (dlg ? mp9.dlgBlendIn : -mp9.dlgBlendOut)));
  // Drive34: blend 0 = chase owns the lens, FOV included. Was:
  // resetting cam.fov to chaseFov() here every frame, which
  // silently killed chase speed-FOV widening (rendered 58.0 at
  // every speed) since the Drive33 dialogue lens landed.
  if (dlgCamBlend <= 0) return;
  if (dlg) { // refresh authored pose; after close it stays frozen for ease-out
    const n = dlg.npc, mx = (v.x + n.x) / 2, mz = (v.z + n.z) / 2;
    let ax = n.x - v.x, az = n.z - v.z;
    const sep = Math.hypot(ax, az);
    if (sep > .2) { ax /= sep; az /= sep; } else { ax = Math.sin(v.heading); az = Math.cos(v.heading); }
    const gy = heightAt(mx, mz); // Drive25 W27: terrain, not absolute y
    const dadi = /Phoolwati/.test(n.name);
    // w19 panel occlusion: look height / distance from the MEASURED
    // panel occupancy, so feet stay above the panel top in portrait
    // and at subtitle 1.75x, not just at the authored .82m guess.
    // w76: dlgPanelPx was only measured in renderDlg (line change), so
    // resize/rotate/subtitle-scale mid-talk framed against a STALE
    // panel height (w38 portrait-resize proof included). Re-measure
    // per frame; one rect read, panel is the only layout dirtied.
    if (dlgEl.style.display === 'block')
      dlgPanelPx = Math.max(0, innerHeight - dlgEl.getBoundingClientRect().top);
    const frame = panelFraming({ viewportH: innerHeight, occupiedPx: dlgPanelPx,
      fovDeg: dlgFov(), dist: dlgDist(sep), baseLookY: .82, // Drive35: never lower for seated NPC (cropped hero)
      // Drive80 laneG: per-person crown (was flat 1.72: 9.3cm over
      // Sunita's head, under Balwan's). Dadi seated crown kept.
      heroHeadH: 1.72, npcHeadH: dadi ? 1.42 : npcCrownHeight(n.name) }); // seated crown = eye 1.28 + .14
    dlgFrame = frame;
    const effDist = dlgDist(sep) * frame.distScale; // panel-widened authored distance
    // w19 re-pose: staging walk, a villager, or traffic can move an
    // occluder into the latched shot. Re-score 4x/s; re-search only
    // when a head/torso ray is actually blocked (1s cooldown, the
    // dt*4 lerp below glides to the new pose — never a cut).
    dlgCheckT += dt; dlgReposeT += dt;
    if (dlgPose && dlgCheckT > .25 && dlgCamBlend > .5) {
      dlgCheckT = 0;
      const occ = dlgOccluders();
      const cur = scoreDialoguePose(dlgPose.camX, dlgPose.camZ, dlgPose.camY - gy,
        v, n, occ, 1.58, dadi ? 1.28 : npcEyeHeight(n.name));
      // Drive36: also re-search a degraded gali pose (axial/pull-in)
      // when the panel-widened distance has moved >25% from what it
      // was searched at (resize/subtitle change) — it may fit a
      // proper side view again, or no longer fit at all.
      const degraded = Math.abs(dlgPose.azDeg) > 58 || dlgPose.dist < dlgDist(sep) * .8;
      if ((cur.score > 0 || (degraded && Math.abs(dlgPoseEffDist - effDist) > effDist * .25))
          && dlgReposeT > 1) {
        dlgReposeT = 0;
        dlgPose = chooseDialoguePose({ hero: v, npc: n,
          prefSide: dlgPose.side as 1 | -1, dist: effDist,
          groundY: gy, groundAt: heightAt, occluders: occ,
          npcHeadH: dadi ? 1.28 : npcEyeHeight(n.name) });
        dlgCamSide = dlgPose.side; dlgPoseEffDist = effDist;
      }
    }
    const side = dlgPose?.side ?? dlgCamSide;
    const azDeg = dlgPose?.azDeg ?? 0;
    const dist = dlgPose ? dlgPose.dist * effDist / dlgPoseEffDist : effDist;
    const th = azDeg * Math.PI / 180, cos = Math.cos(th), sin = Math.sin(th);
    const bx = -az * side, bz = ax * side;
    const camX = mx + (bx * cos - bz * sin) * dist;
    const camZ = mz + (bx * sin + bz * cos) * dist;
    // Terrain-raised lens: never buried in a rising bund/bank.
    const camY = Math.min(gy + 2.2, Math.max(gy + 1.36, heightAt(camX, camZ) + .5));
    if (dlgPose) { dlgPose.camX = camX; dlgPose.camZ = camZ; dlgPose.camY = camY; }
    // Lerp toward authored pose (not assign): reopening mid ease-out must not snap.
    _look.set(camX, camY, camZ);
    dlgCamPos.lerp(_look, Math.min(1, dt * 4));
    pushDlgLens(dlgCamPos, ax, az, side);
    dlgCamLook.set(mx, gy + frame.lookY, mz);
  }
  const s = dlgCamBlend * dlgCamBlend * (3 - 2 * dlgCamBlend); // smoothstep ease
  const fov = dlgFovFrom + (dlgFov() - dlgFovFrom) * s; // Drive33 lens blend, no FOV pop; Drive34 from live chase FOV
  if (Math.abs(cam.fov - fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  _chasePos.copy(cam.position);
  cam.getWorldDirection(_chaseLook);
  _chaseLook.multiplyScalar(Math.max(2, Math.min(8, _chasePos.distanceTo(dlgCamLook)))).add(_chasePos);
  cam.position.lerpVectors(_chasePos, dlgCamPos, s);
  if (s < 1) pushDlgLens(cam.position, 0, 1, dlgCamSide); // w19: blend path must not clip walls either
  cam.lookAt(_look.lerpVectors(_chaseLook, dlgCamLook, s));
}
const _dlgPv = new THREE.Vector3();
function dlgProofPx() {
  if (!dlg) return null;
  const n = dlg.npc, dadi = /Phoolwati/.test(n.name);
  const px = (x: number, y: number, z: number) => {
    _dlgPv.set(x, y, z).project(cam);
    return { x: Math.round((_dlgPv.x * .5 + .5) * innerWidth),
      y: Math.round((-.5 * _dlgPv.y + .5) * innerHeight),
      behind: _dlgPv.z > 1 };
  };
  const hg = heightAt(v.x, v.z), ng = heightAt(n.x, n.z);
  const nh = dadi ? 1.28 : npcEyeHeight(n.name); // Drive80 laneG
  const panelTop = Math.round(innerHeight - dlgPanelPx);
  const heroHead = px(v.x, hg + 1.58, v.z), heroTorso = px(v.x, hg + 1.02, v.z),
    heroFeet = px(v.x, hg, v.z), npcHead = px(n.x, ng + nh, n.z),
    npcTorso = px(n.x, ng + Math.min(1.02, nh - .35), n.z), npcFeet = px(n.x, ng, n.z);
  // Drive33: a capture ASSERTS these, not eyeballs pixels. Head/torso
  // in-frame and above the panel is the pass; feetAbovePanel and
  // heroHeightPct are reported (desktop target ~75%, portrait ~24%
  // until the spec rotated-axis staging lands).
  const clear = (q: { x: number; y: number; behind: boolean }) =>
    !q.behind && q.x >= 0 && q.x <= innerWidth && q.y >= 0 && q.y <= panelTop;
  return { vw: innerWidth, vh: innerHeight, panelTop, fov: +cam.fov.toFixed(1),
    heroHead, heroTorso, heroFeet, npcHead, npcTorso, npcFeet,
    headsTorsosClear: clear(heroHead) && clear(heroTorso) && clear(npcHead) && clear(npcTorso),
    feetAbovePanel: heroFeet.y <= panelTop && npcFeet.y <= panelTop,
    heroHeightPct: +((heroFeet.y - heroHead.y) / Math.max(1, innerHeight) * 100).toFixed(1),
    // Drive36: occlusion truth next to screen-space truth. A walled
    // (gali) talk capture must assert pose.clear, not just pixels —
    // Drive35 score=10/clear:false coexisted with a wall framing.
    pose: dlgPose ? { clear: dlgPose.clear, score: dlgPose.score,
      blocked: dlgPose.blocked, side: dlgPose.side, azDeg: dlgPose.azDeg,
      dist: +dlgPose.dist.toFixed(2) } : null,
    lens: { x: +cam.position.x.toFixed(2), z: +cam.position.z.toFixed(2) },
    headsInFrame: dlgFrame?.headsInFrame ?? null };
}
function dlgUiPx() { // Drive33 nameplate/transcript proof (see dlgUiEls)
  if (!dlg || !dlgUiEls) return null;
  const rect = (el: HTMLElement) => { const r = el.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y),
      w: Math.round(r.width), h: Math.round(r.height) }; };
  const { plate, prev, cur } = dlgUiEls;
  return { who: dlgUiWho, line: dlg.i + 1, lines: dlg.lines.length,
    plateText: plate.textContent, plate: rect(plate), panel: rect(dlgEl),
    prevText: dlg.i > 0 ? prev.textContent : null, curText: cur.textContent,
    plateClipped: plate.scrollWidth > plate.clientWidth + 1,
    prevClipped: dlg.i > 0 && prev.scrollWidth > prev.clientWidth + 1,
    curClipped: cur.scrollHeight > cur.clientHeight + 1 };
}
function startDlg(n: Npc) {
  if (pickupBusy()) return; // Drive51 w10: dialogue staging + pickup step-in both own the hero root — T mid-grasp dragged him 1.3m off stance (probe) and lift landed mid-talk
  drag = false; dragId = -1; chase.releaseDrag(); // two-shot owns the camera while talking
  if (dlgCamBlend <= 0) { // Drive25 W27: latch side only from rest
    dlgCamPos.copy(cam.position); // lerp seed, never from origin
    const mx = (v.x + n.x) / 2, mz = (v.z + n.z) / 2;
    let ax = n.x - v.x, az = n.z - v.z; const sep = Math.hypot(ax, az);
    if (sep > .2) { ax /= sep; az /= sep; } else { ax = Math.sin(v.heading); az = Math.cos(v.heading); }
    dlgCamSide = ((cam.position.x - mx) * -az + (cam.position.z - mz) * ax) >= 0 ? 1 : -1;
    // Drive32 w19: exact head+torso rays to BOTH speakers (was one
    // sampled midpoint ray, circles r>.3 only, no vehicles/villagers).
    // Search prefers this side, then azimuth swing / pull-in / widen,
    // then the mirrored side — both-sides-blocked no longer keeps a
    // lens staring through a wall.
    const dadi = /Phoolwati/.test(n.name);
    dlgPose = chooseDialoguePose({ hero: v, npc: n,
      prefSide: dlgCamSide as 1 | -1, dist: dlgDist(sep),
      groundY: heightAt(mx, mz), groundAt: heightAt,
      occluders: dlgOccluders(), npcHeadH: dadi ? 1.28 : npcEyeHeight(n.name) });
    dlgCamSide = dlgPose.side; dlgCheckT = 0;
    dlgPoseEffDist = dlgDist(sep); // panel scale applied at placement
    dlgReposeT = dlgPose.clear ? 0 : 2; // blocked start: re-search at effDist ASAP
  }
  const target = carrying && missionTarget() === n;
  // Drive25 W26+W27 merged: refusal frozen at talk start; scold only for
  // target or Shor>70; Seth chai = Shor valve + first rupee sink (free at
  // Izzat 25); repeat delivery 2 clicks; intro never burnable (base).
  const refused = target && shor > 45;
  const chai = n.name === 'Seth Banwari' && !target && shor > 15 && n.talked > 0; // intro first
  const base = n.talked ? n.again : n.lines;
  const lines: Line[] = refused
    ? [['npc', 'Arre! Itna shor kyun macha rakha hai gaon mein?'],
       ['npc', 'Suna hai — ' + rep.refusalCause(simT) + '. Shor ' + Math.ceil((shor - 45) / 1.5) + 's mein shaant hoga, phir parcel dunga.'], // B56 NPC memory
       ['hero', 'Maaf karo, ab shaanti se chalunga.']]
    : chai
      ? [['npc', izzat >= 25 ? 'Aao daakiya ji, chai muft hai aaj — Izzat wala graahak!'
                             : 'Chai piyoge? ₹20 mein shor shaant — gaon bhi, mann bhi.'],
         ['hero', 'Ek kulhad, Seth ji.']]
      : shor > 70
        ? [['npc', 'Arre! Itna shor kyun macha rakha hai gaon mein?'],
           ['hero', 'Maaf karo, ab shaanti se chalunga.'], ...base]
        : target && deliveries === 0 && opening.active && n.name === AMRO.name
          ? AMRO_TEACH as Line[] // w10: reacts + teaches Izzat, pay on close
        : target
          ? [['hero', 'Ram Ram! Aapka parcel aaya hai.'],
             ['npc', 'Waah, time par pahuncha diya! Dhanyavaad beta.'],
             ...(n.talked ? [] : n.lines)]
          : n.talked
            ? ((shor > 25 && NPC_HOOKS[n.name])
                ? [['npc', NPC_HOOKS[n.name].shor], ...n.again.slice(1)] as Line[]
                : (izzat >= 50 && NPC_HOOKS[n.name])
                ? [['npc', NPC_HOOKS[n.name].izzat], ...n.again.slice(1)] as Line[]
                : rep.gossip(izzat) // B56: Izzat 25/50 gossip in again pool
                ? [['npc', rep.gossip(izzat)!], ...n.again.slice(1)]
                : izzat >= 10
                ? [['npc', 'Ram Ram, ' + (rankTitle() || 'Daakiya') + ' ji!'], ...n.again.slice(1)]
                : n.again)
            : n.lines;
  // Staging mark 1.4m (was: talk at 3.2m or interpenetrating <0.5m).
  // Drive51 w12: plan (band/walk/timeout) is pure in dialogue.ts —
  // the timeout scales with walk distance; fixed 1.2s stranded a
  // max-range start ~0.47m short of the mark.
  const sdx = v.x - n.x, sdz = v.z - n.z, ssep = Math.hypot(sdx, sdz);
  const stagePlan = dlgStagePlan(ssep);
  const stage = stagePlan
    ? { x: n.x + (ssep > .01 ? sdx / ssep : Math.sin(v.heading)) * DLG_STAGE_MARK,
        z: n.z + (ssep > .01 ? sdz / ssep : Math.cos(v.heading)) * DLG_STAGE_MARK }
    : null;
  // drive17: no keys.clear() — it desynced physically-held keys/touch
  // fingers (held map still down, code gone, dead pedal until re-press;
  // keyboard repeat is ignored so holding W never re-added). Input is
  // already zeroed while dlg is open; held controls resume on close.
  dlg = { npc: n, lines, i: 0, refused, chai: chai && !refused, stage, stageT: 0, lineT: 0,
    stageTimeout: stagePlan?.timeout ?? 0, stageBest: Infinity, stageStall: 0 };
  v.speed = 0; v.slideX = 0; v.slideZ = 0; // W33: slide must not auto-close dlg
  renderDlg();
  // Greet only when NPC speaks first, exactly the 1.8s clip (was 2.4s over
  // hero's delivery line 1).
  (n as any).greetFrom = simT; // Drive44 w12 window; carriers keep hands on the bundle
  (n as any).greetUntil = lines[0][0] === 'npc' && !(n as any).carrier ? simT + 1.8 : 0;
}
function advanceDlg() {
  if (!dlg || dlg.lineT < .45) return; // Drive25 W27: line must be read, no mash-to-pay
  dlg.lineT = 0;
  if (++dlg.i >= dlg.lines.length) closeDlg(true); else renderDlg();
}
function closeDlg(finished = false) {
  // h14: talked counts only finished talks; delivery credited here.
  // Drive25: frozen refusal (intro not burned by it), Seth chai
  // settlement, Esc keeps the parcel and now says so (W33 P0-2).
  if (dlg && finished) { if (!dlg.refused) dlg.npc.talked++;
    if (carrying && missionTarget() === dlg.npc) {
      if (dlg.refused) say('Pehle shor kam karo! Parcel nahi liya.', true);
      else completeDelivery();
    } else if (dlg.chai) { // Drive32 w20: settle only the offered chai
      if (izzat >= 25) { shor = Math.max(0, shor - 35);
        say('Seth ji ki chai ☕ Shor -35 (Izzat se muft)', true); }
      else if (rupees >= 20) { rupees -= 20; shor = Math.max(0, shor - 35);
        say('Seth ji ki chai ☕ ₹20 · Shor -35', true); }
      else say('Chai ke ₹20 nahi hain — pehle parcel pahunchao', true);
      saveNow();
    } else saveNow(); } // talked persisted promptly
  else if (dlg && carrying && missionTarget() === dlg.npc)
    say('Parcel abhi bhi tumhare paas hai — baat puri karo');
  dlg = null; renderDlg(); } // drive17: held keys stay held (see startDlg)
dlgEl.addEventListener('pointerdown', e => { e.stopPropagation();
  if ((e.target as HTMLElement).dataset?.close) closeDlg(); else advanceDlg(); });
// Drive63 lane02: T verb, ONE implementation for keyboard T and the
// touch baat button (was keyboard-only; prompt tap was the only
// touch route to talk and stand/handpump had none). Order is the
// old keyboard order: stand if seated, else talk, else handpump.
// Dialogue advance is handled by both callers before this.
function tryTalk() {
  if (sit.seat) { sit.stand(); return; } // Drive32 v06: uth ke baat karo
  // Drive64 lane15: nearNpc/npcLine used to survive mounting, so T
  // started dialogue staging (root walk) from the saddle.
  if (riding) { say('Ghode pe baithe baat nahi — pehle utro'); return; }
  if (onFoot && nearNpc) { startDlg(nearNpc); return; }
  // Drive28 B58: T at a handpump (no NPC in range) = pump interact.
  if (onFoot && audio.handpumpNear(v.x, v.z, v.heading))
    say('Handpump — thanda paani!');
}
// Drive63 lane02: camera cycle, ONE implementation for keyboard
// V/C and the touch camera pair. Driving only (foot V/C never
// cycled: C is crouch there, V is dead — Drive63 lane01 teaching).
function cycleCam(dir: 1 | -1) {
  if (entry) return; // Drive70 lane08: view change only on player ask, never mid door-swing (cut the lens); seated/on-foot only
  // Drive68 lane12: V on foot cycles chase distance (was dead:
  // C is crouch there, so 5.5m was the only foot framing).
  // Riding keeps its rideCam; dialogue never reaches here.
  if (onFoot) {
    if (riding) return;
    footCam = nextFootCam(footCam, dir);
    say('Camera: ' + FOOT_CAM_LABELS[footCam] + ' — V phir dabao');
    return;
  }
  camView = nextCamView(camView, dir); // Drive65 laneF
  say('Camera: ' + camViewLabel(CAM_VIEWS[camView]) + ' — V/C badlo');
}
// Drive63 lane02: C verb, ONE implementation for keyboard C and
// the touch C button: crouch toggle on foot, camera-prev driving.
function pressC() {
  // Drive64 lane15: seated/climbing C latched the crouch toggle
  // (wantCrouch gates both) and said 'jhuk gaye' while sitting.
  if (onFoot && !riding && !sit.seat && !climb.active) { // C toggles crouch (only crouch key)
    heroCrouch.toggled = !heroCrouch.toggled;
    if (heroCrouch.toggled) say('Jhuk gaye — C phir dabao khade hone ko');
  } else if (!onFoot) cycleCam(-1); // riding/seated/climb: C is dead, hint no longer teaches it there
}
promptEl.addEventListener('pointerdown', e => { e.stopPropagation();
  if (dlg) return;
  // Drive63 lane02: tap = top prompt line (promptOrder). If that
  // verb now refuses with false (state moved since the frame that
  // drew the prompt), fall through the rest of the E chain in
  // order — exactly what pressing E/touch-E would do (Drive44 w09
  // sit fallthrough, generalised). Refusals that say() return
  // true and consume, same as E.
  if (promptAction === 'parcel') {
    if (!tryParcel() && !tryHorse() && !tryHouse() && !trySeat() && !tryLadder()) tryEnter(); }
  else if (promptAction === 'talk' && nearNpc) startDlg(nearNpc);
  else if (promptAction === 'enter') tryEnter();
  else if (promptAction === 'horse') {
    if (!tryHorse() && !tryHouse() && !trySeat() && !tryLadder()) tryEnter(); }
  else if (promptAction === 'ladder') { if (!tryLadder()) tryEnter(); }
  else if (promptAction === 'house') { // Drive59 w01
    if (!tryHouse() && !trySeat() && !tryLadder()) tryEnter(); }
  else if (promptAction === 'sit') { if (!trySeat() && !tryLadder()) tryEnter(); }
  else if (promptAction === 'exit') toggleFoot();
  else if (promptAction === 'door') tryDoorToggle(); // Drive60 w08
  else if (promptAction === 'drop') tryDrop(); // Drive239 I2 tap-drop
});

// Talk life (hour10): the Person rig/breathing layer lives in assets.ts and
// exposes no bones to main.ts, so this is group-level only, layered AFTER
// the per-frame position/yaw writes (which reset it next frame — nothing
// accumulates, no gameplay state touched). Speaker leans in with a nod
// pulse that is strongest as their line starts and settles; the listener
// gets a smaller attentive nod. Hero also weight-shifts (lateral sway +
// counter-roll) so he stops reading stiff/thin-armed at two-shot range.
// Weights ease between speakers and to zero on close: no snap, and the
// chase-cam return is untouched.
let talkT = 0, talkKey = '', heroTalkW = 0, npcTalkW = 0;
let lastTalkNpc: Npc | null = null;
function applyTalkLife(dt: number) {
  const who = dlg ? dlg.lines[dlg.i][0] : null;
  const key = dlg ? dlg.npc.name + ':' + dlg.i : '';
  if (key !== talkKey) { talkKey = key; talkT = 0; } else talkT += dt;
  if (dlg) { lastTalkNpc = dlg.npc; dlg.lineT += dt; }
  if (dlg?.stage) { // Drive25 W27 C4 walk to mark; Drive51 w12 bound:
    // distance-scaled timeout + no-progress stall (pinned on a collider
    // gives up in DLG_STAGE_STALL, a max-range walk gets its full 1.64s+)
    dlg.stageT += dt;
    const sx = dlg.stage.x - v.x, sz = dlg.stage.z - v.z, sd = Math.hypot(sx, sz);
    if (sd < DLG_STAGE_ARRIVE || dlg.stageT > dlg.stageTimeout ||
        dlg.stageStall > DLG_STAGE_STALL) { dlg.stage = null; heroGait = 'Idle_Loop'; }
    else { const step = Math.min(sd, dt * DLG_STAGE_SPEED);
      v.x += sx / sd * step; v.z += sz / sd * step; heroGait = 'Walk_Loop';
      v.heading = Math.atan2(sx, sz); // face travel, not NPC: no moonwalk
      for (const c of colliders) { if (isLowStep(c)) continue; // w05 walk-to over steps
        const p = circleCirclePush(v.x, v.z, .35, c);
        if (p) { v.x += p.nx * p.pen; v.z += p.nz * p.pen; } }
      for (const b of boxColliders) { if (isLowStep(b)) continue;
        const p = circleBoxPush(v.x, v.z, .35, b);
        if (p) { v.x += p.nx * p.pen; v.z += p.nz * p.pen; } }
      const sd2 = Math.hypot(dlg.stage.x - v.x, dlg.stage.z - v.z);
      if (sd2 < dlg.stageBest - .02) { dlg.stageBest = sd2; dlg.stageStall = 0; }
      else dlg.stageStall += dt; }
  }
  // Bone-level talk gesture (assets.ts eases internally; pass raw targets).
  hero.setTalk(who === 'hero' ? 1 : who ? .35 : 0);
  if (dlg) dlg.npc.person.setTalk(who === 'npc' ? 1 : .35);
  else if (lastTalkNpc) lastTalkNpc.person.setTalk(0);
  const k = Math.min(1, dt * 4);
  heroTalkW += ((who === 'hero' ? 1 : who ? .35 : 0) - heroTalkW) * k;
  npcTalkW += ((who === 'npc' ? 1 : who ? .35 : 0) - npcTalkW) * k;
  const settle = .35 + .65 * Math.exp(-talkT * .4); // nod fades as the line runs
  const pulse = (ph: number) => Math.pow(Math.max(0, Math.sin(simT * 2.3 + ph)), 3);
  const nod = (w: number, ph: number) => w * (.03 + .03 * settle * pulse(ph)); // ≤3.4° speaker lean (W27)
  const talkW = Math.max(heroTalkW, npcTalkW);
  // Hero: YXZ so pitch/roll are local (forward = facing), not world axes.
  hero.group.rotation.order = 'YXZ';
  hero.group.rotation.x = nod(heroTalkW, 0) + b5Pitch + (pushing ? .30 + Math.sin(simT * 7) * .03 : 0); // B26 push strain lean + B5 slope/lean
  if (onFoot) hero.group.rotation.y += .07 * Math.sin(simT * 1.15) * heroTalkW; // shoulder-turn; yaw reset to ih above
  const shift = (Math.sin(simT * .45) + Math.sin(simT * .19 + 1.3)) / 2; // -1..1, slow
  hero.group.rotation.z = .016 * shift * talkW + b5Roll; // Drive28 B5 slope/bank
  // w07: NO group position sway — it translated both planted feet
  // +-45mm (foot skate) on top of heroLife's pelvis weight-shift
  // (+-22mm, feet planted). Roll/nod above carry the talk life.
  if (onFoot && talkW > .01)
    hero.group.position.y += .004 * pulse(0) * heroTalkW;
  for (const n of npcs) {
    const g = n.person.group;
    if (dlg && n === dlg.npc) {
      g.rotation.order = 'YXZ';
      g.rotation.x = nod(npcTalkW, 2.1); // phase-offset: never nods in lockstep
      g.rotation.y += .05 * Math.sin(simT * 1.15 + 2.1) * npcTalkW;
      g.rotation.z += .01 * Math.sin(simT * .5 + n.phase) * npcTalkW; // loop reset it above
      g.position.y += .006 * pulse(2.1) * npcTalkW;
    } else if (n === lastTalkNpc && g.rotation.x !== 0) {
      g.rotation.x *= Math.exp(-dt * 6); // ease out after close, no snap
      if (Math.abs(g.rotation.x) < .001) g.rotation.x = 0;
    } else g.rotation.x = 0;
  }
}

// Drive9: distance from a point to a vehicle footprint SURFACE
// (nearest footprint circle minus radius) — centre distance let you
// enter a truck from 4.4m at the tail yet blocked a cycle at 3.9m.
function footprintSurfaceDist(px: number, pz: number, qx: number, qz: number,
                              qh: number, qid: VehicleId) {
  const fp = FOOTPRINT[qid], fx = Math.sin(qh), fz = Math.cos(qh);
  let best = Infinity;
  // DRIVE16 dense footprint: enter/exit clearance matches contact
  // (3-circle read up to .31m/.72m too far at the scallop).
  for (const off of footprintOffsets(fp.half, fp.r))
    best = Math.min(best, Math.hypot(px - (qx + fx * off), pz - (qz + fz * off)) - fp.r);
  return best;
}
// Drive9 cheap LOS: sample the segment hero->vehicle against building
// boxes so E cannot enter through a house wall.
function losBlocked(x0: number, z0: number, x1: number, z1: number) {
  const d = Math.hypot(x1 - x0, z1 - z0), steps = Math.max(1, Math.ceil(d / .4));
  for (let i = 1; i < steps; i++) {
    const x = x0 + (x1 - x0) * i / steps, z = z0 + (z1 - z0) * i / steps;
    for (const b of boxColliders) if (!isLowStep(b) && circleBoxPush(x, z, .05, b)) return true; // w05 steps don't block LOS
    for (const c of colliders) if (c.r > .3 && Math.hypot(x - c.x, z - c.z) < c.r) return true; // Drive26 W03/W09 props occlude dialogue
  }
  return false;
}
// Drive47 w15: hero facing error to a point, degrees 0..180 — the
// <=70 gate tryParcel applies to pickup AND doorstep, and the prompt
// mirrors via parcelPressLegal. wrapAngle = atan2(sin,cos), same
// math the pickup branch inlined before.
function facingDegTo(x: number, z: number) {
  return Math.abs(wrapAngle(Math.atan2(x - v.x, z - v.z) - v.heading))
    * 180 / Math.PI;
}
// Drive59 w03 DRIVE EVERY CAR: one candidate list (every parked +
// traffic instance) + the shared fleet picker for tryEnter, the
// contextual prompt, trySeat and tryHorse — prompt=E always matches
// what E actually does.
// Drive72 lane04: enter LOS runs hero -> footprint EDGE, not hero
// -> vehicle centre. The centre segment crosses the vehicle's own
// footprint, so any prop collider (r>.3) or building box touching
// the far half of the gaadi refused entry from the clear side —
// a sedan parked by a house/tree was unenterable standing at its
// door ("can't get into sedan"). Edge point = nearest centreline
// point pulled toward the hero to just inside the footprint skin.
function losToVehicle(qx: number, qz: number, qh: number,
                      qid: VehicleId): boolean {
  const fp = FOOTPRINT[qid], fx = Math.sin(qh), fz = Math.cos(qh);
  const dx = v.x - qx, dz = v.z - qz;
  const along = Math.max(-fp.half, Math.min(fp.half, dx * fx + dz * fz));
  const cx = qx + fx * along, cz = qz + fz * along;
  const ex = v.x - cx, ez = v.z - cz, ed = Math.hypot(ex, ez);
  if (ed <= fp.r) return false; // hero already at/inside the skin
  const tx = cx + ex / ed * fp.r * .9, tz = cz + ez / ed * fp.r * .9;
  return losBlocked(v.x, v.z, tx, tz);
}
function buildEnterCandidates():
    EnterCandidate<typeof parked[number] | Traffic>[] {
  const out: EnterCandidate<typeof parked[number] | Traffic>[] = [];
  for (const q of parked) {
    const d = footprintSurfaceDist(v.x, v.z, q.x, q.z, q.heading, q.id);
    out.push({ ref: q, kind: 'parked', id: q.id, x: q.x, z: q.z,
      heading: q.heading, surfaceDist: d,
      speed: Math.hypot(q.vx, q.vz),
      losBlocked: d <= ENTER_REACH && losToVehicle(q.x, q.z, q.heading, q.id),
      occupant: q.occupant });
  }
  for (const t of traffic) {
    if (!t.driver) continue;
    const q = trafficPoseKnocked(t);
    const d = footprintSurfaceDist(v.x, v.z, q.x, q.z, q.heading, t.id);
    const tv = trafficVel(t, q);
    out.push({ ref: t, kind: 'traffic', id: t.id, x: q.x, z: q.z,
      heading: q.heading, surfaceDist: d,
      speed: Math.hypot(tv.vx, tv.vz) * 3.6,
      losBlocked: d <= ENTER_REACH && losToVehicle(q.x, q.z, q.heading, t.id),
      occupant: t.occupant });
  }
  return out;
}
const pickEnter = () =>
  pickEnterCandidate(buildEnterCandidates(), v.x, v.z);
const climb = new LadderClimb();
let falling = false, fallVy = 0;
function tryLadder(): boolean {
  if (pickupBusy() || houseWalk) return true; // Drive239 I1
  if (climb.active) {
    const p = climb.pose(); climb.detach();
    if (p && p.y > .55) { falling = true; fallVy = 0; say('Seedhi chhod di — sambhal ke!'); }
    else { snapHeroFoot(); say('Seedhi se utar gaye'); }
    return true;
  }
  if (!onFoot || dlg || entry || carrying || opening.active || riding || sit.seat || falling) return false;
  if (Math.abs(v.speed) > 1.2) return false;
  const near = nearestLadder(v.x, v.z, v.heading, footYOf(foot, heightAt(v.x, v.z)));
  if (!near) return false;
  climb.attach(near.ladder, near.mode === 'down');
  const p = climb.pose()!;
  v.x = p.x; v.z = p.z; v.heading = p.heading; v.speed = 0; v.slideX = 0; v.slideZ = 0;
  foot.offset = Math.max(0, p.y - heightAt(v.x, v.z));
  foot.supportY = p.y; foot.supportId = near.ladder.id;
  resetInterp();
  // Drive64 lane15: forward/back are remappable; coarse is ▲/▼.
  say(COARSE
    ? (near.mode === 'up' ? 'Seedhi pakad li — ▲ chadho, ▼ utro, E chhodo'
      : 'Seedhi pakad li — ▼ neeche utro, ▲ wapas chhat')
    : (near.mode === 'up'
      ? 'Seedhi pakad li — ' + bindingLabel(settings, 'forward') + ' chadho, '
        + bindingLabel(settings, 'back') + ' utro, ' + enterLbl() + ' chhodo'
      : 'Seedhi pakad li — ' + bindingLabel(settings, 'back') + ' neeche utro, '
        + bindingLabel(settings, 'forward') + ' wapas chhat'));
  return true;
}
function tryEnter() {
  // Drive52 w05: tap-prompt 'enter' dispatch bypassed tryParcel's
  // E-consumed gate and mounted the staged cycle mid-grasp
  // (vehPrompt shows at the Dakghar stance); updatePickup then
  // resetPickup()d out of the FSM. Keyboard E was already safe.
  if (dlg || entry || pickupBusy() || houseWalk) return; // Drive24 + Drive239 I1
  if (!onFoot) { say(COARSE ? 'Pehle F dabake bahar niklo' : 'Press ' + exitLbl() + ' to get out first'); return; }
  if (riding) { say('Pehle ghode se utro (' + (COARSE ? 'E' : exitLbl()) + '), phir gaadi mein baitho'); return; } // Drive59 w03 + Drive64 lane15 touch E
  if (heightBlocked()) { say('Chhat pe ho — seedhi se utro pehle'); return; } // Drive62 lane12: no roof enter teleport (tryLadder already had E)
  // Drive51 w18: parcel before vehicle — staged cycle is in E range
  // at spawn, parcel is not; E there mounted and skipped pickup.
  // tryParcel already ran first, so this only fires when the press
  // is not yet legal. Prio: say() is suppressed mid-opening else.
  if (opening.enterBlocked(carrying)) {
    say('Pehle Dakghar se parcel uthao — phir gaadi mein baitho', true); return; } // Drive72 lane04: was cycle-only wording at any gaadi
  // Drive59 w03: shared picker — nearest LEGAL instance of any type,
  // parked or traffic, either side; refusal teaches the nearest one.
  const pick = pickEnter();
  const best = pick.best;
  if (!best) { say(pick.refusal
    ? (pick.refusal.reason === 'too-fast'
        ? 'Too fast to hijack (' + Math.round(pick.refusal.kmh)
          + ' km/h) — stand in its path, it will brake'
        : pick.refusal.reason === 'rolling'
        ? 'Gaadi abhi ludhak rahi hai — rukne do, phir ' + enterLbl() + ' dabao'
        : pick.refusal.reason === 'wall'
        ? 'Deewar beech mein hai — dusri taraf se aao'
        : pick.refusal.reason === 'occupied'
        ? pick.refusal.id + ' mein koi baitha hai'
        : 'Gaadi ke darwaze ki taraf aao, phir ' + enterLbl() + ' dabao')
    : COARSE ? 'Gaadi paas nahi — paas jaake E dabao'
    : 'No vehicle within reach — walk closer, press ' + enterLbl());
    return; }
  if (best.kind === 'parked') {
    const p = best.ref as typeof parked[number];
    enterParked(p); say('Back in the ' + vehicleLabel(p.id)); // drive8: shared path, eased camera
    return;
  } else {
    const t = best.ref as Traffic;
    const p = trafficPoseKnocked(t);
    const hv0 = trafficVel(t, p); // Million W10: capture BEFORE zeroing (hijack dead-stop bug)
    // Drive59 w03 occupant claim transfers npc -> player (eject below).
    if (!claimDriver(t, PLAYER_OCCUPANT, { hijack: true })) return;
    playerUid = t.uid; seededUids.delete(t.uid);
    t.driver = false; t.speed = 0;
    // It is the player's vehicle now: no phantom driver / traffic brake
    // lights, and it leaves the traffic set. Queue a capped replacement
    // so repeated hijacks cannot drain the loop to empty.
    t.mesh.remove(t.brake, t.occupantMesh);
    t.brakeMat.dispose();
    traffic.splice(traffic.indexOf(t), 1);
    if (traffic.length + trafficRespawns.length < TRAFFIC_MAX) {
      // Drive59 w03: replacement rotates through ALL six types —
      // truck/cycle traffic exists and is hijackable too.
      const rid = trafficReplacement(trafficSeq++);
      trafficRespawns.push({ id: rid, cruise: TRAFFIC_CRUISE[rid],
        t: TRAFFIC_RESPAWN_DELAY }); }
    scene.remove(t.mesh);
    mesh = t.mesh; mesh.visible = true; scene.add(mesh); // Drive59 w10 whole-cull guard
    const hv = hv0; // carry its motion, no dead stop on enter
    const heroAt = { x: v.x, z: v.z, heading: v.heading }; // Drive86: pre-flip foot pose
    // Drive16: speed before switch() (gear from the gaadi's speed,
    // not the hero's sprint — see enterParked).
    v.x = p.x; v.z = p.z; v.heading = p.heading;
    { const hfx = Math.sin(p.heading), hfz = Math.cos(p.heading);
      v.speed = hv.vx * hfx + hv.vz * hfz;
      v.switch(t.id); v.steer = 0; v.slip = 0;
      v.slideX = hv.vx - v.speed * hfx; v.slideZ = hv.vz - v.speed * hfz; }
    susp.reset(SPECS[v.id].suspHz, SPECS[v.id].suspTravel, SPECS[v.id].wheelbase, SPECS[v.id].track, SPECS[v.id].axleF, SPECS[v.id].axleR, SPECS[v.id].wheelHz, v.id === 'tractor', v.id === 'auto'); // X06
  wheelLoadsS = [1, 1, 1, 1]; (v as any).setWheelLoads?.(null); // drive12
    onFoot = false; restagePassengerProof(); startEntry('hijack', undefined, heroAt); // Drive29 W04 yank path + w33 proof
    shor = Math.min(100, shor + 25); izzat = Math.max(0, izzat - 4); // Drive25 W26
    rep.note(t.id + ' chheen li, driver bhaag gaya', simT, 25); // B56
    say('Hijacked the ' + vehicleLabel(t.id) + ' — driver fled! Shor +' + 25);
    // Drive29 W04: driver is ejected along the reverse door path
    // (seat -> doorstep -> flee point) by the entry loop, then
    // handed to the flee NPC state — was: teleported to the exit
    // candidate while the hero glided through him. Home/velocity
    // still come from the Drive13 candidate scoring.
    const person = personMesh('assets/npc-farmer.glb', 'Driver'); // Drive61 wA variant
    scene.add(person.group);
    const cands = driverExitCandidates(p.x, p.z, p.heading, FOOTPRINT[t.id]);
    const exitClear = (c: typeof cands[number]) =>
      footprintSurfaceDist(c.x, c.z, p.x, p.z, p.heading, t.id) >= .45 &&
      parked.every(pk => footprintSurfaceDist(c.x, c.z, pk.x, pk.z, pk.heading, pk.id) >= .4) &&
      traffic.every(o => { const q = trafficPoseKnocked(o);
        return footprintSurfaceDist(c.x, c.z, q.x, q.z, q.heading, o.id) >= .4; }) &&
      !colliders.some(col => circleCirclePush(c.x, c.z, .35, col)) &&
      !boxColliders.some(b => circleBoxPush(c.x, c.z, .35, b));
    const exit = cands.find(exitClear) ?? cands[0];
    // startEntry assigned entry; TS narrowing still sees the guard.
    const en = entry as EntryState | null;
    if (en) en.eject = { person, home: [exit.homeX, exit.homeZ] };
    saveNow(); // drive12: hijack saves now (new gaadi + Shor), not on the 2s timer
  }
  chase.alignTo(v.heading); resetInterp(); // drive8: ease, no 180° snap
}

let shoveCd = 0;
/** Drive79 laneP: punch press (X / LMB near villager). Gates
 *  mirror tryShove; carrying = hands full, no punch. Aim assist
 *  is a heading ease during windup (stepPunchMain), never a snap. */
function tryPunch() {
  const legal = onFoot && !dlg && !riding && !entry && !sit.seat
    && !climb.active && !pickupBusy() && !houseWalk && !heroJump.air; // Drive239 I1
  if (!legal) return;
  if (carrying) { say('Parcel haath mein hai — pehle rakho, phir mukka'); return; }
  const r = pressPunch(heroPunch, true);
  if (r === 'exhausted') say('Thak gaye — saans lo, phir mukka');
  else if (r === 'started') {
    punchRepDone = false;
    let bd = 3.2; punchTarget = null;
    for (const n of npcs) {
      const dx = n.x - v.x, dz = n.z - v.z, d = Math.hypot(dx, dz);
      const facing = d < .01 || (dx * Math.sin(v.heading)
        + dz * Math.cos(v.heading)) / d > .15;
      if (d < bd && facing && !losBlocked(v.x, v.z, n.x, n.z))
        { bd = d; punchTarget = n; }
    }
  }
}
// Drive86 one-shot staged hit-react: same pick/reaction math as the
// live contact path below, but proof-only — no impulse, state,
// composure, Shor/Izzat or audio, and the NPC stays pinned. Runs
// once per reactKey (kind@t@dist); whiff clears any prior react.
function resolveStagedReact(hold: HumanStageSnapshot) {
  stagedContactHit = null;
  const n = stagedNpc?.npc;
  if (n) { (n as any).hitT = undefined; n.person.setHitReact(null); }
  if (!hold.kind || hold.t === undefined
      || hold.t < PUNCHES[hold.kind].contactS) return;
  stagedContactHit = false;
  if (!n) return;
  const spec = PUNCHES[hold.kind];
  const dx = n.x - v.x, dz = n.z - v.z, d = Math.hypot(dx, dz) || 1;
  const pick = pickPunchTarget(spec, [{ id: n.name, distM: d,
    facingDot: (dx * Math.sin(v.heading)
      + dz * Math.cos(v.heading)) / d,
    losClear: !losBlocked(v.x, v.z, n.x, n.z) }]);
  if (!pick) return; // whiff: fist short / arc / wall — no react
  stagedContactHit = true;
  (n as any).hitT = REACT_HOLD_T;
  (n as any).hitMag = Math.min(1.2, .45 + spec.power);
  (n as any).hitSide = spec.side === 'L' ? 1 : -1;
  const hp = hitReactPose(REACT_HOLD_T, (n as any).hitMag,
    (n as any).hitSide);
  n.person.setHitReact(hp.weight > 0 ? hp : null);
}
/** Per-substep punch: FSM, contact hit-test, NPC reaction,
 *  footwork root velocity, pose to assets. Called after
 *  stepFoot/stepHeroActions, before resolveWorld so walls and
 *  bodies still have the final word on the step-in. Drive86 frozen
 *  branches return before any of that (pose only, no root motion). */
function stepPunchMain(dt: number) {
  if (!onFoot || riding || entry) { hero.setPunch(null); return; }
  const hold = humanStage.hold(); // Drive86: null in normal play
  if (hold?.mode === 'punch' && hold.kind && hold.t !== undefined) {
    // Punch FSM forced to (kind, t), clock never advances; pose at
    // fixed timeS=0 so guard bounce cannot drift the contact frame.
    // Root step/aim skipped: hero stays exactly as staged.
    pinStagedNpc();
    const key = reactKey(hold);
    if (key !== lastReactKey) { lastReactKey = key;
      resolveStagedReact(hold); }
    applyPunchFreeze(heroPunch, hold.kind, hold.t, stagedContactHit);
    punchTarget = stagedNpc?.npc ?? null;
    hero.setPunch(punchPose(heroPunch, 0));
    return;
  }
  if (hold?.mode === 'guard') { // guardW pinned 1, no strike
    pinStagedNpc();
    applyGuardFreeze(heroPunch);
    hero.setPunch(punchPose(heroPunch, 0));
    return;
  }
  // Hit-stop: brief punch-clock freeze on connect for weight.
  let pdt = dt;
  if (punchHitStopT > 0) { punchHitStopT -= dt; pdt = dt * .18; }
  const ev = stepPunch(heroPunch, pdt);
  if (ev.contact) {
    const spec = PUNCHES[ev.contact];
    const cands = npcs.map(n => {
      const dx = n.x - v.x, dz = n.z - v.z;
      const d = Math.hypot(dx, dz) || 1;
      return { id: n.name, distM: d,
        facingDot: (dx * Math.sin(v.heading)
          + dz * Math.cos(v.heading)) / d,
        losClear: !losBlocked(v.x, v.z, n.x, n.z), npc: n };
    });
    const pick = pickPunchTarget(spec, cands);
    const hitNpc = pick ? cands.find(c => c.id === pick.id)?.npc
      : undefined;
    registerContact(heroPunch, !!hitNpc);
    if (hitNpc) {
      const n = hitNpc;
      const isDadi = /Phoolwati/.test(n.name);
      const comp = (n as any).composure ?? 100;
      const dx = n.x - v.x, dz = n.z - v.z, d = Math.hypot(dx, dz) || 1;
      const npcFacing = (dx / d) * Math.sin(n.yaw)
        + (dz / d) * Math.cos(n.yaw); // 1 = punched from front
      const react = hitReaction(spec, heroPunch.powerScale, comp,
        npcFacing, isDadi ? .3 : 1);
      (n as any).composure = react.down ? 45 : react.composureAfter;
      (n as any).hitT = 0;
      (n as any).hitMag = Math.min(1.2, .45 + spec.power);
      (n as any).hitSide = spec.side === 'L' ? 1 : -1;
      if (!isDadi) { // seated Dadi: flinch only, never launched
        n.vx += dx / d * react.impulseMps;
        n.vz += dz / d * react.impulseMps;
        n.state = react.flee ? 'flee' : 'stagger';
        n.t = Math.max(n.t, react.staggerS);
      }
      punchHitStopT = react.hitStopS;
      audio.shove();
      if (!punchRepDone) { // once per combo, no Shor farming
        punchRepDone = true;
        shor = Math.min(100, shor + 8);
        izzat = Math.max(0, izzat - 3);
        rep.note(n.name + ' ko mukka maara', simT, 8);
      }
      if (react.down) say(n.name + ' gir gaya — bas, bahut hua!');
      else if (react.flee) say(n.name + ' bhaag raha hai — Shor +8');
    }
  }
  if (ev.ended && !punchBusy(heroPunch)) punchTarget = null;
  // Aim ease + footwork from the pose channels.
  const pose = punchPose(heroPunch, simT);
  if (punchBusy(heroPunch) && punchTarget) {
    const want = Math.atan2(punchTarget.x - v.x,
      punchTarget.z - v.z);
    let dy = Math.atan2(Math.sin(want - v.heading),
      Math.cos(want - v.heading));
    v.heading += Math.max(-5.5 * dt, Math.min(5.5 * dt, dy));
  }
  if (pose.stepVelMps || pose.latVelMps) {
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    v.x += (fx * pose.stepVelMps + fz * pose.latVelMps) * dt;
    v.z += (fz * pose.stepVelMps - fx * pose.latVelMps) * dt;
  }
  hero.setPunch(pose.weight > 0 ? pose : null);
}
function tryShove() { if (dlg || pickupBusy()) return;
  if (riding) { say('Ghode pe baithe dhakka nahi — pehle utro'); return; } // Drive51 w10: Q mid-grasp (horse kick moves the root the step-in owns)
  if (!onFoot) { say('Get out first (' + exitLbl() + ') to shove'); return; }
  if (pushCandidate()) { // B26: Q held at a gaadi = push, not shove
    say('Q dabaye rakho — dhakka lag raha hai!'); return; }
  if (shoveCd > 0) return; shoveCd = .45;
  let best: Npc | null = null, bd = 2.6;
  for (const n of npcs) {
    const dx = n.x - v.x, dz = n.z - v.z, d = Math.hypot(dx, dz);
    const facing = d < .01 || (dx * Math.sin(v.heading) + dz * Math.cos(v.heading)) / d > .2;
    if (d < bd && facing) { bd = d; best = n; }
  }
  if (!best) { // w16: no villager in reach — Q hits an animal instead
    const out = animals.shove(v.x, v.z, v.heading);
    if (!out) { say('No one in reach to shove'); return; }
    audio.shove(); say(out.line);
    if (out.playerDvx || out.playerDvz) { // horse rear kick: hero
      // is foot-simmed (v.applyImpact would be eaten), nudge + trauma;
      // heroFinalResolve still has the final word vs walls.
      v.x += out.playerDvx * .35; v.z += out.playerDvz * .35;
      onImpact(.55, v.x, v.z); }
    animalWitness(out.witness, v.x, v.z);
    if (out.shor || out.izzat) applyRep({ source: 'violence',
      shor: out.shor, izzat: out.izzat, cause: out.sp + ' ko dhakka',
      at: simT, key: out.id });
    return; }
  if (best.state !== 'idle') { say(best.name + ' pehle se pareshan hai!'); return; } // h14: no +12 Shor farming
  best.vx = Math.sin(v.heading) * 3.4; best.vz = Math.cos(v.heading) * 3.4;
  best.state = 'stagger'; best.t = 1.1;
  shor = Math.min(100, shor + 12); izzat = Math.max(0, izzat - 2); // Drive25 W26
  rep.note(best.name + ' ko dhakka diya', simT, 12); // B56
  audio.shove(); say('Shove! "Arre!" — Shor +12');
}

// Village loop (Phase 4): Dakghar parcel -> deliver to a villager -> rupees.
const DAKGHAR = { x: -18, z: 50 };
// Drive25 merge: objective beam/ring killed — stamp minimap + HUD bearing arrow own it (-2 draws).
// Drive25 W26: Izzat (sticky reputation, positive pole to Shor), doorstep
// missions across the whole map, legible par/streak. All restore-clamped;
// a drive23 save simply defaults the new fields.
const clampN = (x: any, lo: number, hi: number) =>
  isFinite(x) ? Math.max(lo, Math.min(hi, x)) : lo;
let rupees = clampN(savedMission?.rupees, 0, 999999),
  carrying = !!savedMission?.carrying,
  missionIdx = Math.floor(clampN(savedMission?.missionIdx, 0, 5)); // w10 Amro idx5
let izzat = clampN(savedMission?.izzat, 0, 100),
  deliveries = Math.floor(clampN(savedMission?.deliveries, 0, 9999)),
  streak = Math.floor(clampN(savedMission?.streak, 0, 5)),
  missionT = clampN(savedMission?.missionT, 0, 3600), // dialogue-excluded
  parcelDist = clampN(savedMission?.parcelDist, 0, 400); // fixed at pickup
let missionKind: 'npc' | 'door' = savedMission?.missionKind === 'door' ? 'door' : 'npc';
let doorIdx = Math.floor(clampN(savedMission?.doorIdx, 0, 5)),
  missionSeq = Math.floor(clampN(savedMission?.missionSeq, 0, 99999));
let parcelKind: '' | 'fragile' | 'heavy' =
  savedMission?.parcelKind === 'fragile' || savedMission?.parcelKind === 'heavy'
    ? savedMission.parcelKind : '';
const cast = npcs.slice(0, 6); // hijack-fleeing drivers never targets; w10 +Amro
// Drive28 B55 first parcel scripted; Drive29 w10 recipient is AMRO
// (named person at Peepal wala ghar, 107.6m), not her doorstep.
// Also migrates a Drive28 mid-opening save (door mission) to Amro.
if (opening.active && deliveries === 0) {
  missionKind = 'npc'; missionIdx = AMRO.castIdx; parcelKind = ''; missionSeq = 0;
}
// Doorstep points: BUILDINGS houses (world/buildings.ts, shop excluded)
// pushed 9m toward origin — outside footprint half-diagonal, on foot.
const DOORS = [
  { x: 12.4, z: 41.4, name: 'Chaudhary ghar' },      // house (15,50)   31.6m
  { x: -28.7, z: 39.7, name: 'Mistri ghar' },         // house (-34,47)  14.9m
  { x: 32.2, z: 38.1, name: 'School-master ghar' },   // house (38,45)   51.6m
  { x: -50.2, z: -29.4, name: 'Khet wala ghar' },     // house (-58,-34) 85.7m
  { x: 52.3, z: -31.4, name: 'Peepal wala ghar' },    // house (60,-36) 107.6m
  { x: 0, z: -44, name: 'Nahar kinare ghar' },        // house (0,-53)   95.7m
];
const DELIVER_LINES = ['"Dhanyavaad beta!"', '"Ram Ram! Parcel aa gaya."',
  '"Bahut badhiya, daakiya ji!"', '"Shukriya! Chai piyoge?"', '"Waah, time par!"'];
function missionTarget() { // dialogue target only; doors complete on foot
  return carrying && missionKind === 'npc' ? cast[missionIdx % cast.length] : null;
}
function missionPoint() {
  if (missionKind === 'door') { const d = DOORS[doorIdx % DOORS.length];
    return { x: d.x, z: d.z, name: d.name }; }
  const n = cast[missionIdx % cast.length];
  return { x: n.x, z: n.z, name: n.name };
}
function missionHomeDist() { // w58: canal-aware route, not straight-line
  const p = missionKind === 'door' ? DOORS[doorIdx % DOORS.length]
    : { x: cast[missionIdx % cast.length].home[0], z: cast[missionIdx % cast.length].home[1] };
  return routeDist(DAKGHAR.x, DAKGHAR.z, p.x, p.z);
}
const urgent = () => missionSeq % 4 === 3; // every 4th mission
// Drive32 w20: par/pay live in sim/missions.ts (quote == settle).
const missionPar = () => parSeconds(parcelDist, urgent(), parcelKind); // w58 kind allowance
const missionSpec = () => ({ kind: missionKind, dist: parcelDist,
  urgent: urgent(), parcelKind, streak, izzat });
const rankTitle = () => deliveries >= 25 ? 'Daakiya Sardar'
  : deliveries >= 15 ? 'Sarsonpur Star' : deliveries >= 10 ? 'Pakka Daakiya'
  : deliveries >= 6 ? 'Gaon ka Daakiya' : deliveries >= 3 ? 'Naya Daakiya' : '';
// Drive28 B59: diary snapshot + callbacks (J key / tap minimap).
const diaryData = () => ({ deliveries, rupees, izzat, shor, rank: rankTitle(),
  streak, bestTimes, northUp: settings.northUp,
  people: cast.map(n => ({ name: n.name, role: n.role, talked: n.talked })) });
diary = new Diary(document.getElementById('diary')!, {
  onToggleNorthUp: northUp => { settings = { ...settings, northUp };
    settingsPanel.refresh(settings); diary.update(diaryData()); saveNow(); },
  onReset: () => { saveSuppressed = true; clearSave(); location.reload(); }, // w23: pagehide must not resurrect
  // w82 A8: a remap-listen left armed at close used to swallow the
  // first Esc/J after reopen. settingsPanel is declared below;
  // onClose only fires from UI after init (cf. onToggleNorthUp).
  onClose: () => settingsPanel.cancelListen(),
});
// Drive29 w10: unified settings panel hosted in the diary; every
// control applies live + persists immediately (no reload anywhere).
const settingsPanel = createSettingsPanel(settings, next => {
  // w82 A5: drop canonical codes whose physical source just moved
  // (held across remap/swap/reset) so a dead key cannot keep
  // driving; keyup half is heldCanon/releaseHeldCode above.
  for (const c of staleCanonicalCodes(settings, next)) keys.delete(c);
  settings = next; applySettings(); diary.update(diaryData()); saveNow();
}, OS_REDUCED);
diary.setSettingsPanel(settingsPanel.el);
function applySettings() {
  chase.dragSensitivity = settings.cameraSensitivity;
  chase.reducedMotion = settings.reducedMotion;
  document.body?.classList.toggle('reduced-motion', settings.reducedMotion); // w23 CSS transitions
  audio.setSettings(settings.audio);
  const hudEl = document.getElementById('hud')!;
  const k = effectiveHudScale(settings.hudScale, innerWidth);
  hudEl.style.setProperty('--hud-scale', String(k)); // index.html lane / k
  hudEl.style.transform = k === 1 ? '' : `scale(${k})`;
  hudEl.style.transformOrigin = 'top left';
  if (dlg) renderDlg(); // subtitle size mid-conversation
}
const minimapEl = document.getElementById('minimap')!;
minimapEl.addEventListener('click',
  () => { if (opening.suppressHud && !isFutureSaveBlocked()) return; // w21: invisible stamp must not open diary; Drive36 w08 reset reachable
    keys.clear(); diary.update(diaryData()); diary.toggle(); });
// w23: minimap is role=button/tabindex=0 in index.html — Enter/Space
// must work for Tab users, and must not also handbrake. Drive79
// laneO: mouse-click focus on the minimap must not trap Space as
// diary-toggle while driving — only :focus-visible claims it.
minimapEl.addEventListener('keydown', e => {
  if (e.code !== 'Enter' && e.code !== 'Space') return;
  if (e.code === 'Space' && !minimapEl.matches(':focus-visible')) return;
  if (opening.suppressHud && !isFutureSaveBlocked()) return; // w21 guard applies to keyboard too; Drive36 w08
  e.preventDefault(); e.stopPropagation();
  diary.update(diaryData()); diary.toggle();
});
function nextMission() {
  missionSeq++;
  if ((izzat >= 25 || deliveries >= 4) && missionKind === 'npc') {
    missionKind = 'door';
    const pool = deliveries >= 10 ? DOORS.length : 3;
    doorIdx = (doorIdx + 1 + Math.floor(Math.random() * (pool - 1))) % pool;
  } else {
    missionKind = 'npc';
    missionIdx = (missionIdx + 1 + Math.floor(Math.random() * (cast.length - 1))) % cast.length;
  }
  parcelKind = izzat >= 50 && missionSeq % 5 === 4
    ? (missionSeq % 10 === 4 ? 'fragile' : 'heavy') : '';
  parcelDist = 0; missionT = 0;
}
function completeDelivery() { // shared: NPC dialogue + doorstep arrival
  if (!carrying) return;
  const rank0 = rankTitle(); // Drive28 B58 sting on rank change
  carrying = false; deliveries++;
  // Drive38 P01: dialogue hand-over lowers the parcel in front of the
  // hero (doorstep path already runs the FSM, scored flag set there).
  if (pickupFsm.state === 'carry' && !pickupMode) beginPutDown(true);
  // B59 + Drive32 w20: best per kind+distance bucket (a 6m hop no
  // longer sets the best a 107m run must beat).
  if (missionT > 0) { const bk = bestKey(missionKind, parcelDist);
    bestTimes[bk] = Math.min(bestTimes[bk] ?? Infinity, missionT); }
  const st = settle(missionSpec(), missionT, shor); // w20 par/pay/Izzat
  const gold = st.gold, fast = st.fast, pay = st.pay;
  streak = st.streak;
  rupees = Math.min(999999, rupees + pay);
  const iz0 = izzat;
  izzat = Math.min(100, izzat + st.izzatGain);
  audio.reward(streak);
  const unlock = iz0 < 25 && izzat >= 25 && deliveries < 4 ? ' · Darwaza-parcel khul gaya!' // w20: deliveries>=4 already opened it
    : iz0 < 50 && izzat >= 50 ? ' · Nazuk/Bhari parcel khul gaya!' : '';
  if (deliveries === 1 && opening.active) { // w10: Amro taught Izzat in dialogue; pay + canal parcel
    say('Amro ji ne paise diye! +₹' + pay + ' · Izzat +' + (izzat - iz0)
      + ' — agla parcel Dakghar se: nahar paar ka hai.', true);
    nextMission(); missionKind = 'door'; doorIdx = SECOND_DOOR; parcelKind = '';
    saveNow(); return;
  }
  if (unlock) audio.sting('unlock'); // Drive28 B58
  else if (rankTitle() && rankTitle() !== rank0) audio.sting('rank');
  say((st.band && !st.late ? 'Shor zyada tha — gold/streak nahi mila, par parcel pahuncha! ' // w11: was misreported as late
      : gold ? '🥇 Gold! ' : fast
      ? DELIVER_LINES[Math.floor(Math.random() * DELIVER_LINES.length)] + ' '
      : 'Der ho gayi — kam paise mile, par parcel pahuncha! ') // w20 late taper
    + '+₹' + pay + (streak ? ' · streak x' + streak + ' 🔥' : '')
    + ' · Izzat +' + (izzat - iz0) + unlock + ' — next parcel Dakghar', true);
  nextMission(); saveNow();
}
// Drive28 B55: press-to-pickup / press-to-deliver, everywhere (was
// walk-past auto-pickup + auto doorstep). Walk-through does nothing.
// E/tap only, on foot, slow — same range/speed gates as before.
function tryParcel(): boolean {
  if (heightBlocked()) return false; // Drive62 lane12: E detaches/drops; roof parcel no
  if (pickupBusy() || houseWalk) return true; // Drive38 P01 + Drive239 I1
  // Drive64 lane15: parcel FSM owns the root — mounted/seated E
  // must dismount/stand first (tryHorse/trySeat), not start a grasp.
  if (dlg || entry || !onFoot || riding || sit.seat || Math.abs(v.speed) >= 2.2) return false;
  if (!carrying) {
    // Drive38 P01: parcel is a world object on the Dakghar step; press
    // range 2.6m (Drive40: 2.3m strict made E dead 7cm past the
    // natural stance south of the step — Drive39 capture staged
    // 2.37m and E fell through to tryEnter; align step-in closes to
    // stance anyway), was instant flip at 3.2m with no object/reach.
    // Drive239 I2: dropped live parcel is picked up where it lies.
    const rest = parcelDropped
      ? { x: pickupRest[0], z: pickupRest[2] } : DAKGHAR_PARCEL;
    const d = Math.hypot(rest.x - v.x, rest.z - v.z);
    if (d >= 2.6) return false;
    if (facingDegTo(rest.x, rest.z) > 70) {
      say('Parcel ki taraf dekho, phir uthao'); return true; }
    if (losBlocked(v.x, v.z, rest.x, rest.z)) {
      say('Deewar beech mein hai — parcel tak paidal jao'); return true; }
    beginPickup(); return true;
  }
  if (missionKind === 'door') {
    const mp = missionPoint();
    if (Math.hypot(mp.x - v.x, mp.z - v.z) >= 3.2) return false;
    // Drive47 w15 (w08 P2): mirror the pickup facing/LOS gates —
    // doorstep was dist-only, so E delivered through a house wall
    // from the far side and beginPutDown stance could sit in the
    // wall. Refusals return true (consumed, like pickup) so E does
    // not fall through to seat/enter on the wrong side of the wall.
    if (facingDegTo(mp.x, mp.z) > 70) {
      say('Darwaze ki taraf dekho, phir parcel chhodo'); return true; }
    if (losBlocked(v.x, v.z, mp.x, mp.z)) {
      say('Deewar beech mein hai — darwaze tak paidal jao'); return true; }
    beginPutDown(false, mp); return true; // P01 lower/release/withdraw
  }
  return false;
}
// Drive239 I2: put the live parcel down where you stand. Reuses
// the doorstep put-down FSM with no target spot: beginPutDown
// plants it .55m ahead of the feet. Unscored; dropPending stops
// 'released' paying. Mission stays live, clock keeps running.
function tryDrop(): boolean {
  if (!carrying || pickupBusy() || houseWalk || !onFoot || dlg || entry
      || riding || sit.seat || heroJump.air || heightBlocked()
      || opening.active) return false;
  if (Math.abs(v.speed) >= 2.2) {
    say('Ruko pehle — phir ' + dropLbl() + ' se parcel rakho');
    return true;
  }
  const spot = { x: v.x + Math.sin(v.heading) * .55,
    z: v.z + Math.cos(v.heading) * .55 };
  if (depthAt(spot.x, spot.z) > .25) { // PROBE depth
    say('Paani mein parcel nahi rakhenge — sookhi jagah dekho');
    return true;
  }
  dropPending = true;
  beginPutDown(false); // no `at`: plants at spot, stance = here
  return true;
}
if (carrying) parcelDist = missionHomeDist(); // w58: route dist; also migrates pre-w58 straight-line saves
// Drive28 B5: parcel carried in BOTH hands in front of the belly (was
// floating behind the back, hands swinging free). 2 draws, on foot only.
// Arm pose = analytic two-bone IK (same minimal-rotation aim + snapshot/
// restore discipline as assets.ts applySeated: constant Idle tracks are
// not rewritten by the mixer, so an unrestored offset integrates — the
// clock-spin bug). B4 owns heroLife arm sway; this composes AFTER
// hero.update() and restores BEFORE the next one, so they cannot stack.
const parcelMesh = new THREE.Group();
{ const box = new THREE.Mesh(new THREE.BoxGeometry(.34, .24, .12),
    new THREE.MeshStandardMaterial({ color: 0xb98a4e, roughness: .9 }));
  const tape = new THREE.Mesh(new THREE.BoxGeometry(.35, .05, .13),
    new THREE.MeshStandardMaterial({ color: 0x8a2f23, roughness: .8 }));
  parcelMesh.add(box, tape); parcelMesh.visible = false; scene.add(parcelMesh); }
// Drive53 w02: spare parcel (waiting on the Dakghar step while the
// delivered one rests elsewhere, then left behind at that spot —
// see spareParcelOnPickup in pickup.ts). Clone shares geo/material.
const spareParcelMesh = parcelMesh.clone();
spareParcelMesh.visible = false; scene.add(spareParcelMesh);

// ---- Drive38 P01 pickup FSM wiring (world/pickup.ts + pickupHandIk.ts)
// Parcel exists in the world on the Dakghar upper step (top .14, east
// of the door path x -19..-17, step x -19.35..-16.65 z 48.48..49.59).
// E starts align/reach/grasp/lift; carrying flips ONLY on the FSM
// 'lifted' event, after grasp-close. Doorstep E runs lower/release/
// withdraw and completeDelivery fires on 'released'. Carry hands use
// full palm-frame grips (carryGripsLocal), replacing b5CarryPose wrist
// aiming with clip-inherited palm roll. Snapshot/restore discipline:
// pickupIk.restore() before hero.update, apply after (clock-spin).
const DAKGHAR_PARCEL = { x: -16.9, z: 49.05, topY: .14 };
const pickupFsm = new PickupFSM();
const pickupIk = new PickupHandIk(hero.group);
let pickupMode: 'pickup' | 'putdown' | null = null;
let pickupCancelArmed = false; // Drive126 M3: S-cancel arms once S released
let pickupScored = false; // putdown already paid (dialogue) vs doorstep
let pickupCls: PickupClass = parcelClass(parcelKind);
let pickupScale = 1;
let pickupFrame: PickupFrame | null = null;
let pickupRest: Vec3 = [DAKGHAR_PARCEL.x, DAKGHAR_PARCEL.topY + .12,
  DAKGHAR_PARCEL.z];
let pickupRestYaw = Math.PI; // TARGET rest yaw (stance yaw)
// Drive43 w02: yaw the resting parcel actually renders at. Frozen
// on E press (box must not rotate before grasp-close — it used to
// snap up to ~90deg to stance yaw instantly); lift lerps it to the
// hero heading along the shortest arc, put-down freezes it at the
// carried heading and lower lerps it to pickupRestYaw.
let pickupVisualYaw = Math.PI;
let pickupHandoffT = 1; // lift->carry hoist progress 0..1 (1=steady)
let pickupGripHeightM = .9; // grip height above hero ground (spine)
let regripFrom: CarryPose | null = null; // snapshot at put-down E
let pickupStance = { x: v.x, z: v.z, yaw: v.heading };
// Drive44 w17: accel-limited align step-in + ramped heading turn
// (was constant 1.7 m/s root snap 0<->1.7 and instant 3 rad/s
// heading clamp; far press lifted before reaching stance).
// Seeded from current foot velocity/yaw rate on E so pressing
// mid-walk/mid-turn does not snap either. d0/dy0 = approach
// totals at press, for the FSM pose-progress cap.
const pickupStepIn = new StepIn();
const pickupTurn = new AlignTurn();
const pickupStall = new StanceStallWatch(); // Drive52 w09 gate bound
let pickupStepD0 = 0, pickupStepDy0 = 0;
function seedStepIn(stepping: boolean) {
  if (stepping) {
    pickupStepIn.reset(Math.sin(v.heading) * v.speed + v.slideX,
      Math.cos(v.heading) * v.speed + v.slideZ);
    pickupTurn.reset(b5YawRate); b5YawRate = 0; // turn owned here now
  } else { pickupStepIn.reset(); pickupTurn.reset(); }
  pickupStepD0 = Math.hypot(pickupStance.x - v.x, pickupStance.z - v.z);
  pickupStepDy0 = Math.abs(wrapAngle(pickupStance.yaw - v.heading));
  pickupStall.reset(); // Drive52 w09: fresh grasp, fresh stall clock
}
let pickupRestHome = true; // parcel resting on Dakghar step vs put-down spot
let spareParcel: SpareParcel | null = null; // Drive53 w02 left-behind delivered parcel
const kindScale = () => parcelKind === 'heavy' ? 1.18
  : parcelKind === 'fragile' ? .92 : 1;
const parcelHalf = (): Vec3 => [.17 * pickupScale, .12 * pickupScale,
  .06 * pickupScale];
function pickupBusy() { return pickupMode !== null; }
// Drive239 I2: live mission parcel put down by the player (Y).
// Never re-homes/despawns, clock keeps running, E re-picks it up
// where it lies. dropPending marks the put-down FSM run as a
// drop so its 'released' does not pay (see updatePickup).
let parcelDropped = false;
let dropPending = false;
let repickup = false; // current pickup run is a re-pickup, not fresh
// Save restore: dropped parcel survives reload at its spot.
if (!carrying && savedMission?.parcelDropped
    && Array.isArray(savedMission.pickupRest)
    && savedMission.pickupRest.every((n: unknown) =>
      typeof n === 'number' && isFinite(n))) {
  parcelDropped = true; pickupRestHome = false;
  pickupRest = savedMission.pickupRest as Vec3;
  if (isFinite(savedMission.pickupVisualYaw)) {
    pickupVisualYaw = savedMission.pickupVisualYaw;
    pickupRestYaw = pickupVisualYaw;
  }
  pickupCls = parcelClass(parcelKind); pickupScale = kindScale();
}
function resetPickup() {
  // Drive42 w19: carrying survives the interrupt (doorstep put-down
  // cut by 1-6/gaadi switch) — recover() re-arms to 'carry', else the
  // retry putDown() no-ops from idle and soft-locks the hero.
  pickupFsm.recover(carrying);
  pickupMode = null; pickupScored = false; pickupFrame = null;
  dropPending = false; repickup = false; // Drive239 I2 stall/cancel safety
  pickupStepIn.reset(); pickupTurn.reset(); pickupStall.reset(); // w17 + Drive52 w09
  // Recovered carry is steady carry: never replay the hoist.
  pickupHandoffT = 1; regripFrom = null;
  if (carrying) pickupVisualYaw = v.heading;
}
if (carrying) { // save restore mid-carry: fast-forward FSM to carry
  pickupScale = kindScale();
  pickupFsm.start(pickupCls, .9);
  for (let i = 0; i < 200 && pickupFsm.state !== 'carry'; i++)
    pickupFsm.update(.05);
}
function beginPickup() {
  // Drive53 w02: capture the delivered parcel as the left-behind
  // spare BEFORE rest/scale are overwritten, and render the grasped
  // parcel at the step rest yaw (was stale put-down yaw + 4.33m
  // one-frame teleport after a near-Dakghar delivery).
  repickup = parcelDropped; // Drive239 I2
  if (!repickup) {
    spareParcel = spareParcelOnPickup(pickupRestHome, pickupRest,
      pickupVisualYaw, pickupScale, spareParcel); // Drive55 w05: keep left-behind spare on re-press
    pickupVisualYaw = Math.PI;
  } // re-pickup: parcel already renders at pickupRest/pickupVisualYaw
  pickupCls = parcelClass(parcelKind); pickupScale = kindScale();
  const half = parcelHalf();
  if (!repickup) pickupRest = [DAKGHAR_PARCEL.x,
    DAKGHAR_PARCEL.topY + half[1], DAKGHAR_PARCEL.z];
  else pickupRest[1] = heightAt(pickupRest[0], pickupRest[2])
    + half[1]; // re-seat on support, keep x/z where it was dropped
  const st = stancePoint([v.x, 0, v.z], pickupRest, pickupCls);
  pickupStance = { x: st.pos[0], z: st.pos[2], yaw: st.yaw };
  // Drive43 w02: pickupRestYaw is only the lift TARGET; the box
  // keeps rendering at pickupVisualYaw until grasp-close.
  pickupRestYaw = st.yaw; pickupMode = 'pickup'; pickupScored = false;
  if (!repickup) pickupRestHome = true;
  regripFrom = null;
  seedStepIn(true); // w17: before zeroing foot vel (momentum kept)
  // Drive126 M3 note: momentum already bleeds via seedStepIn (root
  // step-in seeded with foot velocity) — adding slide bleed here
  // would double-count it (stepFoot integrates slide while busy).
  v.speed = 0; v.slideX = 0; v.slideZ = 0;
  pickupCancelArmed = !(keys.has('KeyS') || keys.has('ArrowDown'));
  pickupGripHeightM = Math.max(.05, pickupRest[1] - heightAt(v.x, v.z));
  // Drive126 M3 aligned skip: stance err <.15m + yaw err <12deg.
  const aligned = Math.hypot(pickupStance.x - v.x,
      pickupStance.z - v.z) < .15
    && Math.abs(wrapAngle(pickupStance.yaw - v.heading)) < .21;
  pickupFsm.start(pickupCls, pickupGripHeightM, aligned);
}
function beginPutDown(scored: boolean, at?: { x: number; z: number }) {
  const half = parcelHalf();
  const spot = at ?? { x: v.x + Math.sin(v.heading) * .55,
    z: v.z + Math.cos(v.heading) * .55 };
  pickupRest = [spot.x, heightAt(spot.x, spot.z) + half[1], spot.z];
  if (at) {
    const st = stancePoint([v.x, 0, v.z], pickupRest, pickupCls);
    pickupStance = { x: st.pos[0], z: st.pos[2], yaw: st.yaw };
    pickupRestYaw = st.yaw;
  } else {
    pickupStance = { x: v.x, z: v.z, yaw: v.heading };
    pickupRestYaw = v.heading;
  }
  pickupMode = 'putdown'; pickupScored = scored;
  // w17: doorstep (unscored) steps in to stance like pickup;
  // scored/dialogue put-down plants where the hero stands.
  seedStepIn(!scored);
  v.speed = 0; v.slideX = 0; v.slideZ = 0;
  // Drive43 w02: freeze visual yaw at the carried heading (no snap
  // to stance yaw on E); regrip snapshot is captured on the first
  // regrip frame from the pose actually applied (covers E pressed
  // mid-hoist). Spine hinge re-aims at the landing spot.
  pickupVisualYaw = v.heading; regripFrom = null;
  pickupGripHeightM = Math.max(.05, pickupRest[1] - heightAt(v.x, v.z));
  pickupFsm.putDown(pickupGripHeightM);
}
function onParcelLifted() { // FSM 'lifted': the old instant-flip payload
  carrying = true;
  if (repickup) { // Drive239 I2: same mission, clock/dist untouched
    repickup = false; parcelDropped = false; pickupRestHome = true;
    say('Parcel phir utha liya — chalo, ' + missionPoint().name
      + ' intezaar kar raha hai', true);
    saveNow(); return;
  }
  parcelDist = missionHomeDist(); missionT = 0;
  const mp = missionPoint(), q = quotePay(missionSpec(), shor);
  audio.reward(0);
  say(opening.active && deliveries === 0
    ? 'Parcel uthaya — ' + mp.name + '. Cycle taiyaar hai, ghanti baja ke chalana!'
    : 'Parcel uthaya! ' + (urgent() ? '⚡ Urgent — ' : '')
      + (parcelKind === 'fragile' ? '🥚 Nazuk — ' : parcelKind === 'heavy' ? '🧱 Bhari — ' : '')
      + mp.name + ' · ' + Math.round(q.parS)
      + 's par ₹' + q.par
      + ' · gold ' + Math.round(q.goldS)
      + 's ₹' + q.gold
      + ' · der ₹' + q.late
      + (missionKind === 'door' ? ' (darwaze par chhodo)' : '')
      + (shor > 45 ? (missionKind === 'door' ? ' · Shor band: gold/streak nahi' : ' · Shor band: pehle shaant karo') : ''), true);
  saveNow();
}
function updatePickup(rawDt: number) {
  // Drive44 w04: bound the pickup clock per rendered frame (see
  // pickupDt) — FSM, align step-in and heading all advance on the
  // clamped dt so they stay registered with each other.
  const dt = pickupDt(rawDt);
  if (!pickupMode) { // steady carry: FSM clock for strain/readjust
    if (pickupFsm.state === 'carry') pickupFrame = pickupFsm.update(dt);
    else if (!carrying && !pickupRestHome && !parcelDropped // Drive239 I2 never re-homes
        // Drive56 w06: not while it is still in front of the hero
        // (was distance-only: vanished at 7m under his gaze).
        && parcelDespawnOk(pickupRest[0] - v.x,
          pickupRest[2] - v.z, v.heading)) {
      // Delivered parcel leaves the doorstep; next one waits at Dakghar.
      pickupRestHome = true;
      pickupRest = [DAKGHAR_PARCEL.x,
        DAKGHAR_PARCEL.topY + .12 * kindScale(), DAKGHAR_PARCEL.z];
      pickupRestYaw = Math.PI; pickupVisualYaw = Math.PI;
    }
    return;
  }
  if (!onFoot || entry) { // mounted/bail mid-grasp: parcel stays put
    if (pickupMode === 'pickup') { resetPickup(); return; }
    if (pickupFsm.state !== 'carry') { resetPickup(); return; }
  }
  const prevSt = pickupFsm.state;
  // Drive44 w17 stance gate, evaluated BEFORE the FSM update on
  // last frame's root state: reach (pickup) / lower (doorstep)
  // cannot start until the root is at stance, planting, and
  // facing the parcel — a 2.6 m press used to lift up to ~0.5 m
  // short and fly the parcel to the hands. Progress = approach
  // fraction (distance and heading, whichever lags) so the
  // align pose ramps with the walk-in, not ahead of it.
  // Drive126 M3: S cancels during align/reach only (hands not yet
  // on the parcel); grasp/lift stay committed. Armed only after S
  // has been released since the E press, so holding S into the
  // press does not instantly cancel. abort() -> withdraw ->
  // 'aborted' event clears the mode below.
  if (!(keys.has('KeyS') || keys.has('ArrowDown')))
    pickupCancelArmed = true;
  else if (pickupCancelArmed && pickupMode === 'pickup'
      && (prevSt === 'align' || prevSt === 'reach')) {
    pickupCancelArmed = false;
    pickupFsm.abort();
    say('Parcel chhoda — phir ' + enterLbl() + ' dabao uthane ko');
  }
  const stepping = prevSt === 'align' || prevSt === 'reach'
    || prevSt === 'grasp'
    || ((prevSt === 'regrip' || prevSt === 'lower') && !pickupScored);
  const gateDist = Math.hypot(pickupStance.x - v.x,
    pickupStance.z - v.z);
  const gateDy = wrapAngle(pickupStance.yaw - v.heading);
  const gateOpen = stanceGateOpen(gateDist, pickupStepIn.speed,
    gateDy, pickupTurn.rate);
  // Drive52 w09: unsatisfiable stance (wall / parked gaadi over the
  // stance point) held align/regrip forever with input locked —
  // softlock. Stall-watch aborts: pickup withdraws gracefully,
  // doorstep put-down re-arms steady carry (parcel stays in hands,
  // no pay — abort()'s put-back lower would fire 'released' and
  // completeDelivery through the obstruction). Prio: say() is
  // suppressed mid-opening else.
  if ((prevSt === 'align' || (prevSt === 'regrip' && !pickupScored))
      && pickupStall.update(dt, gateDist, gateDy, gateOpen)) {
    pickupStall.reset();
    if (pickupMode === 'putdown') {
      resetPickup();
      say('Jagah band hai — parcel haath mein hi hai. Gaadi hatao ya dusri taraf se darwaze par chhodo', true);
      return;
    }
    pickupFsm.abort(); // align -> withdraw; 'aborted' clears the mode
    say('Jagah band hai — gaadi/deewar hata ke, dusri taraf se parcel uthao', true);
  }
  const progress = Math.min(
    1 - gateDist / Math.max(pickupStepD0, STEP_IN_GATE_M),
    1 - Math.abs(gateDy) / Math.max(pickupStepDy0, ALIGN_GATE_RAD));
  pickupFrame = pickupFsm.update(dt,
    stepping ? { hold: !gateOpen, progress } : undefined);
  const st = pickupFrame.state;
  // Lower finished: box now rests at the target yaw (residual at
  // the transition is <0.5% of the yaw delta, sub-degree).
  // Drive51 w03: mirror-abort lower lands back at the frozen
  // visual yaw (lowerYaw retrace) — snapping it to the rest-spot
  // yaw here would reintroduce the abort yaw snap at release.
  if (prevSt === 'lower' && st === 'release'
      && !pickupFrame.lowerMirror)
    pickupVisualYaw = pickupRestYaw;
  // Align step-in (pickup align/reach/grasp, doorstep regrip/lower):
  // accel-limited root walk to stance (ramp up, braking curve
  // into the plant — was constant 1.7 m/s snapping on/off),
  // heading turn ramped the same way. Continues through
  // reach/grasp settling the last <=2.5 cm. stepFoot input is
  // locked while busy; displacement gait (W01) animates the
  // step from actual root movement.
  if (st === 'align' || st === 'reach' || st === 'grasp'
      || ((st === 'regrip' || st === 'lower') && !pickupScored)) {
    const p = pickupStepIn.step(v.x, v.z,
      pickupStance.x, pickupStance.z, dt);
    v.x = p.x; v.z = p.z;
    v.heading += pickupTurn.step(
      wrapAngle(pickupStance.yaw - v.heading), dt);
  }
  // Drive44 w11 cardboard contact: grasp scuff + set-down thud on
  // the FSM contact events (grasp-closed was unhandled; released
  // covers doorstep + scored dialogue put-down alike).
  if (pickupFrame.event === 'grasp-closed')
    audio.parcelThud(parcelKind, 'grasp');
  else if (pickupFrame.event === 'released' && pickupMode === 'putdown')
    audio.parcelThud(parcelKind, 'release');
  if (pickupFrame.event === 'lifted' && pickupMode === 'pickup') {
    pickupMode = null; pickupHandoffT = 0; // hoist blend starts
    pickupStepIn.reset(); pickupTurn.reset(); // planted by now (w17)
    onParcelLifted();
  } else if (pickupFrame.event === 'released'
      && pickupMode === 'putdown' && dropPending) {
    // Drive239 I2: drop, not delivery — no pay, no nextMission.
    dropPending = false; carrying = false; parcelDropped = true;
    say('Parcel yahi rakha hai — ' + enterLbl()
      + ' se phir uthao, ghadi chal rahi hai', true);
    saveNow();
  } else if (pickupFrame.event === 'released'
      && pickupMode === 'putdown' && !pickupScored) {
    pickupScored = true; completeDelivery(); // pays on release, not press
  } else if (pickupFrame.event === 'aborted') {
    repickup = false; // Drive239 I2: parcel stays dropped, E retries
    // Withdraw done. Put-down parcel stays where it was left until
    // the hero walks off (updatePickup idle branch re-homes it).
    if (pickupMode === 'putdown') pickupRestHome = false;
    pickupMode = null; pickupScored = false;
  }
}
// Hero-local (x left, y up, z fwd) -> world. Drive42 w08: on foot
// ride the RENDERED hero group (interp ix/iz/ih + pitch/roll), not
// raw sim v/heading. Raw-v parcel led the interp hands by up to
// (1-alpha)*speed/60 (27mm walk, 77mm sprint) and ignored group
// pitch, which pitches the IK hands about the ground origin
// (pitch .035 idle = handParcel 113mm, slope pitch .12 = 171mm,
// hands exact: carryErrMm 0). Grips/dirs get the same frame.
const _heroLocalV = new THREE.Vector3();
function heroLocal(p: Vec3): Vec3 {
  if (onFoot) {
    hero.group.updateMatrixWorld();
    const w = hero.group.localToWorld(_heroLocalV.set(p[0], p[1], p[2]));
    return [w.x, w.y, w.z];
  }
  const gy = heightAt(v.x, v.z);
  const c = Math.cos(v.heading),
    sn = Math.sin(v.heading);
  return [v.x + p[0] * c + p[2] * sn, gy + p[1],
    v.z - p[0] * sn + p[2] * c];
}
function heroDir(d: Vec3): Vec3 {
  if (onFoot) {
    hero.group.updateMatrixWorld();
    const w = _heroLocalV.set(d[0], d[1], d[2])
      .transformDirection(hero.group.matrixWorld);
    return [w.x, w.y, w.z];
  }
  const c = Math.cos(v.heading), sn = Math.sin(v.heading);
  return vnorm([d[0] * c + d[2] * sn, d[1], -d[0] * sn + d[2] * c]);
}
// Drive43 w02: rest grips sit on the box AS IT LIES
// (pickupVisualYaw), never at the stance/target yaw.
function restGrips(): GripFrame[] {
  return pickupCls === 'C'
    ? topEdgeGrips(pickupRest, parcelHalf(), pickupVisualYaw)
    : boxGrips(pickupCls, pickupRest, parcelHalf(), pickupVisualYaw);
}
function carryGrips(): GripFrame[] {
  return carryGripsLocal(pickupCls, parcelHalf()).map(g => ({
    side: g.side, pos: heroLocal(g.pos),
    palmDir: heroDir(g.palmDir), fingerDir: heroDir(g.fingerDir) }));
}
function handRestGrip(side: 'L' | 'R'): GripFrame {
  const s = side === 'L' ? 1 : -1;
  return { side, pos: heroLocal([s * .25, .8, .02]),
    palmDir: heroDir([-s, 0, 0]), fingerDir: heroDir([0, -1, .2]) };
}
const lerpGrip = (a: GripFrame, b: GripFrame, t: number): GripFrame => ({
  side: b.side, pos: lerp3(a.pos, b.pos, t),
  palmDir: vnorm(lerp3(a.palmDir, b.palmDir, t)),
  fingerDir: vnorm(lerp3(a.fingerDir, b.fingerDir, t)) });
// Grip targets for this frame, per FSM state. Right hand lags 45ms
// on reach (P01 asymmetry); object moves only when frame.attached.
// Lift/lower grips are transitGrips on the box at its current
// centre+yaw (palms stay on the rotating faces), eased with the
// same handoffEase as centre/yaw so hands and box stay registered.
function pickupGrips(): GripFrame[] {
  const f = pickupFrame, st = pickupFsm.state;
  if (f && (st === 'lift' || st === 'lower')) {
    const c = parcelCentreNow();
    return transitGrips(pickupCls, c.pos, parcelHalf(), c.yaw,
      st === 'lift' ? handoffEase(f.t) : 1 - handoffEase(f.t));
  }
  const rest = restGrips(), carry = carryGrips();
  const bySide = (gs: GripFrame[], side: 'L' | 'R') =>
    gs.find(g => g.side === side);
  const sides: ('L' | 'R')[] = pickupCls === 'A' ? ['R'] : ['L', 'R'];
  return sides.map(side => {
    const r = bySide(rest, side)!, c = bySide(carry, side)!;
    const home = handRestGrip(side);
    if (!f || st === 'carry') return c;
    if (st === 'align') return home;
    if (st === 'reach') {
      const lag = side === 'R'
        ? HAND_PHASE_LAG_S / CLASSES[pickupCls].reachS : 0;
      return lerpGrip(home, r,
        reachEase(Math.max(0, f.t - lag) / Math.max(.01, 1 - lag)));
    }
    if (st === 'grasp' || st === 'release') return r;
    // Drive47 w03b: gripE is the home->rest blend captured at
    // abort (0 in align, per-hand reach blend) decaying to 0;
    // normal release withdraw gripE = 1-reachEase(t), identical
    // to the old lerpGrip(r, home, reachEase(f.t)).
    if (st === 'withdraw')
      return lerpGrip(home, r, f.gripE[side === 'L' ? 0 : 1]);
    return c;
  });
}
let lowerFrom: Vec3 | null = null; // Drive48 regrip-abort snapshot
let lastCentreState = '';
function parcelCentreNow(): { pos: Vec3; yaw: number } {
  const f = pickupFrame, st = pickupFsm.state;
  const carryC = heroLocal(carryCentreLocal(pickupCls));
  if (st === 'lift' && f) {
    const e = handoffEase(f.t);
    // Drive46 w05: liftCentre floors at the rest height — the
    // lag spring alone sank B/C/D 2-9mm into the step at lift
    // start (see pickup.ts liftCentre).
    const p = liftCentre(pickupRest, carryC, e, f.lagM);
    // Shortest arc from the frozen visual yaw (Drive43 w02).
    return { pos: p, yaw: lerpAngle(pickupVisualYaw, v.heading, e) };
  }
  if (st === 'lower' && f) {
    const e = handoffEase(f.t);
    // Drive48: snapshot rendered centre on first lower frame after
    // regrip (abort mid-regrip rendered the blended steady centre,
    // not P01 carryC — up to ~354mm teleport). Normal regrip ends
    // at P01, so snapshot == carryC and curve unchanged. Grasp/lift
    // mirror-phase aborts keep carryC (lastCentreState != regrip).
    if (!lowerFrom)
      lowerFrom = lastCentreState === 'regrip' && b5LoadLocal
        ? heroLocal(b5LoadLocal as Vec3) : carryC;
    lastCentreState = st;
    return { pos: lowerCentre(carryC, pickupRest, lowerFrom, e,
        f.lowerLagM), // Drive52 w05 mirror-abort lag (0 normal)
      // Drive51 w03: grasp/lift abort retraces lift yaw to the
      // frozen visual yaw; normal lower heading->restYaw.
      yaw: lowerYaw(v.heading, pickupRestYaw, pickupVisualYaw, e,
        f.lowerMirror) };
  }
  if (st !== 'lower') lowerFrom = null;
  lastCentreState = st;
  if (st === 'carry' || st === 'regrip') return {
    // Applied pose load centre: steady = LoadLag output, hoist /
    // re-grip = blended centre (applyPickupPose owns b5LoadLocal).
    pos: b5LoadLocal ? heroLocal(b5LoadLocal as Vec3) : carryC,
    yaw: v.heading };
  return { pos: pickupRest, yaw: pickupVisualYaw };
}
// Drive38 P01 parcel transform (extracted Drive42 w08, see call
// site): world object (Dakghar step when idle, FSM centre through
// lift/carry/lower); hidden only seated/entry while carrying.
// Position is the grip-frame centre, not glued to hand midpoint.
function updateParcelMesh() {
  // Drive53 w02 spare: waiting parcel on the step while the
  // delivered one rests elsewhere; after the beginPickup swap it
  // is the left-behind delivered parcel, despawning >7m away
  // (same bound as re-homing). Updated before the seated early
  // return so it never freezes on screen while driving away.
  if (spareParcel && parcelDespawnOk(spareParcel.pos[0] - v.x,
      spareParcel.pos[2] - v.z, v.heading)) spareParcel = null;
  const waiting = !parcelDropped && waitingParcelVisible(carrying,
    pickupMode, pickupRestHome); // Drive239 I2 no Dakghar duplicate
  spareParcelMesh.visible = waiting || !!spareParcel;
  if (waiting) {
    spareParcelMesh.scale.setScalar(kindScale());
    spareParcelMesh.position.set(DAKGHAR_PARCEL.x,
      DAKGHAR_PARCEL.topY + .12 * kindScale(), DAKGHAR_PARCEL.z);
    spareParcelMesh.rotation.set(0, Math.PI, 0);
  } else if (spareParcel) {
    spareParcelMesh.scale.setScalar(spareParcel.scale);
    spareParcelMesh.position.set(...spareParcel.pos);
    spareParcelMesh.rotation.set(0, spareParcel.yaw, 0);
  }
  parcelMesh.visible = !(carrying && (!onFoot || entry));
  if (!parcelMesh.visible) return;
  const ps = pickupFsm.state === 'idle' && !carrying && pickupRestHome
    ? kindScale() : pickupScale;
  parcelMesh.scale.setScalar(ps);
  const c = parcelCentreNow();
  parcelMesh.position.set(c.pos[0], c.pos[1], c.pos[2]);
  const st = pickupFsm.state;
  const carried = st === 'carry' || st === 'regrip';
  // Group-pitch tilt share ramps with the hoist / out with the
  // re-grip (pose loadEuler is already blended in applyPickupPose).
  const tiltW = st === 'carry' ? handoffEase(pickupHandoffT)
    : st === 'regrip' ? 1 - handoffEase(pickupFrame?.t ?? 1) : 0;
  parcelMesh.rotation.set(
    carried ? b5Pitch * .6 * tiltW + (b5Pose?.loadEuler[0] ?? 0) : 0,
    c.yaw,
    carried ? b5Roll * .6 * tiltW + (b5Pose?.loadEuler[2] ?? 0) : 0,
    'YXZ'); // P02 load tilt
}
// Drive38 P02: steady hero carry via Person.setCarry (assets.ts
// bone solving + wrist frame + lean/hip; carryPose.ts targets:
// gait bob/sway, grip re-adjust, strain). P01 pickupIk keeps
// align/reach/grasp/lift/lower/release/withdraw.
// Drive43 w02: the P01 lift-end pose and the steady carry pose
// are DIFFERENT poses (fragile: one-hand side carry vs two-hand
// chest, centres 354mm apart) — switching in one frame teleported
// the parcel and snapped the second hand on, both ways. Now the
// pose TARGETS blend over HANDOFF_S (0.45s smoothstep): hoist
// after 'lifted' (control NOT locked; hero-local blend, so
// walking/turning carries the parcel with the body), re-grip
// before 'lower' on put-down. setCarry weight stays 1 throughout
// (ramping weight blends from the clip pose and detaches hands),
// and applyCarryNow() solves the blended pose the same frame it
// is computed, so hands and parcel centre stay registered.
// Parcel centre in steady carry = pose loadPos through LoadLag
// (inertia <=3 cm), tilt = loadEuler. Speed caps UNCHANGED
// (heavy 1.4 / fragile 3.6 / normal sprint 4.6): carryPose
// speedCap normal 2.8 is a gameplay-feel call flagged for Ratin,
// not smuggled into a wiring pass.
let b5CarryPhase = 0, b5CarryT = 0;
let b5Pose: CarryPose | null = null; // pose actually applied
let b5LoadLocal: [number, number, number] | null = null;
const b5Lag = new LoadLag();
const parcelCarryKind = (): CarryKind =>
  parcelKind === 'heavy' ? 'parcel-heavy'
  : parcelKind === 'fragile' ? 'parcel-fragile' : 'parcel-normal';
// P01 lift-end pose as a CarryPose (blend start / re-grip target):
// wrist targets of the carry grips, free hand (fragile left) at
// its rest grip, load at the P01 centre, lean = lift-end spine
// pitch (25% of hinge), hipDrop = lift-end squat drop — so torso
// and pelvis are continuous with the pickupIk lift frame too.
function p01CarryPose(base: CarryPose): CarryPose {
  const grips = carryGripsLocal(pickupCls, parcelHalf());
  const gripOf = (side: 'L' | 'R'): GripFrame => {
    const g = grips.find(x => x.side === side);
    if (g) return g;
    const sgn = side === 'L' ? 1 : -1; // handRestGrip, hero-local
    return { side, pos: [sgn * .25, .8, .02],
      palmDir: vnorm([-sgn, 0, 0]), fingerDir: vnorm([0, -1, .2]) };
  };
  const gl = gripOf('L'), gr = gripOf('R');
  const midY = grips.reduce((a, g) => a + g.pos[1], 0) / grips.length;
  const squat01 = Math.max(0, Math.min(1, (.92 - midY) / .68));
  return gripCarryPose(base, {
    handL: wristForGrip(gl), handR: wristForGrip(gr),
    palmL: gl.palmDir, palmR: gr.palmDir,
    fingerL: gl.fingerDir, fingerR: gr.fingerDir,
    loadPos: carryCentreLocal(pickupCls),
    leanPitch: spinePitchDeg(pickupGripHeightM) * .25 * Math.PI / 180,
    hipDrop: .5 * squat01 * squat01 * (3 - 2 * squat01),
  });
}
function applyPickupPose(dt: number) {
  const want = carrying && onFoot && !entry ? 1 : 0;
  // P02: group carry-lean weight ramps at the kind's lift duration
  // (was flat 3.5/s for fragile and heavy alike).
  // Drive44 w04: carryW + hoist advance on the clamped pickup
  // clock, not raw frame dt (0.5s under ?auto jumped both to 1
  // with no mid phase). Gait phase/carryT below keep real dt.
  const pdt = pickupDt(dt);
  b5CarryW = carryWeightStep(b5CarryW, want as 0 | 1, parcelCarryKind(), pdt);
  const st = pickupFsm.state;
  if (!onFoot || entry || (st === 'idle' && !carrying)) {
    hero.setCarry(null, 0); hero.applyCarryNow();
    b5Pose = null; return; }
  if ((st === 'carry' && carrying) || st === 'regrip') {
    const kind = parcelCarryKind();
    if (st === 'carry') {
      b5CarryT += dt;
      const stride = Math.max(.3, footstepStride(heroGait, b5Vmag));
      b5CarryPhase += dt * b5Vmag / stride * Math.PI; // one step = PI
      pickupHandoffT = Math.min(1, pickupHandoffT + pdt / HANDOFF_S);
    }
    const steady = carryPose({ kind, speed: b5Vmag,
      phase: b5CarryPhase, carryT: b5CarryT, accel: b5Accel,
      turnRate: b5YawRate, seed: .37 });
    let applied: CarryPose;
    if (st === 'carry') {
      const lagged = b5Lag.step(steady.loadPos, kind, dt);
      // Drive42 w08: hands ride the same lag delta as the load
      // (carryPose LoadLag option 1) so inertia never opens a grip
      // gap; delta is capped .03m/axis inside LoadLag, reach clamp
      // + carryErrMm expose any clamp engagement.
      const lagD: Vec3 = [lagged[0] - steady.loadPos[0],
        lagged[1] - steady.loadPos[1], lagged[2] - steady.loadPos[2]];
      const steadyApplied: CarryPose = { ...steady,
        loadPos: lagged,
        handL: [steady.handL[0] + lagD[0], steady.handL[1] + lagD[1],
          steady.handL[2] + lagD[2]],
        handR: [steady.handR[0] + lagD[0], steady.handR[1] + lagD[1],
          steady.handR[2] + lagD[2]] };
      applied = pickupHandoffT >= 1 ? steadyApplied
        : blendCarryPose(p01CarryPose(steadyApplied), steadyApplied,
            handoffEase(pickupHandoffT));
    } else {
      // Re-grip: snapshot the pose actually applied when E was
      // pressed (mid-hoist included), blend to the P01 pose.
      if (!regripFrom) {
        // Fallback (E before the first carry pose applied):
        // reconstruct the hoist-blended pose, never steady alone.
        regripFrom = b5Pose ? cloneCarryPose(b5Pose)
          : blendCarryPose(p01CarryPose(steady), steady,
              handoffEase(pickupHandoffT));
        if (b5Pose && b5LoadLocal)
          regripFrom.loadPos = [...b5LoadLocal];
      }
      applied = blendCarryPose(regripFrom, p01CarryPose(steady),
        handoffEase(pickupFrame?.t ?? 1));
    }
    b5Pose = applied;
    b5LoadLocal = applied.loadPos;
    hero.setCarry(applied, 1);
    hero.applyCarryNow(); // same-frame solve (see assets.ts)
    return;
  }
  // Transition states are P01's. Clearing carry same-frame undoes
  // this frame's carry solve before pickupIk writes (no stacking).
  hero.setCarry(null, 0); hero.applyCarryNow();
  b5Pose = null; b5CarryT = 0; b5Lag.reset();
  const f = pickupFrame;
  const grips = pickupGrips();
  const mid: Vec3 = grips.length > 1
    ? lerp3(grips[0].pos, grips[1].pos, .5) : grips[0].pos;
  const gy = heightAt(v.x, v.z);
  // Ground/step grips need the procedural squat (arm .544m, shoulder
  // 1.329m): squat from grip height, eases out as lift raises it.
  const squat01 = Math.max(0, Math.min(1, (.92 - (mid[1] - gy)) / .68))
    // Drive47 w03b: squatW = align t, else 1, abort-withdraw
    // ramps from the captured align t (was a snap t->1 on abort).
    * (f?.squatW ?? 1);
  pickupIk.apply({
    left: grips.find(g => g.side === 'L'),
    right: grips.find(g => g.side === 'R'),
    ikW: st === 'carry' ? 1 : (f?.ikW ?? 1),
    preshape: f?.preshape ?? 1,
    spinePitchDeg: f?.spinePitchDeg ?? 0,
    hipDipM: f?.hipDipM ?? 0,
    squat01, lookAt: mid, heroYaw: v.heading,
  });
}
// B5 gait/foot state. b5Pitch/b5Roll are composed into hero rotation by
// updateDlgCam (it overwrites rotation.x/z every frame); they decay to 0
// seated/in entry so the vehicle pose is untouched.
let b5Pitch = 0, b5Roll = 0, b5YawRate = 0, b5Accel = 0, b5PrevVf = 0;
let b5CarryW = 0, b5Lift = 0, b5RateSpeed = 0, b5EffSpeed = 0;
let b5Vf = 0, b5Vl = 0, b5Vmag = 0;
// Drive37 W01: gait speed from ACTUAL frame displacement (snapshot
// pre-substeps, like NPC px0), smoothed; commanded v.speed marched
// the legs at full cadence against walls/colliders.
let b5DispVf = 0, b5DispVl = 0;
// Drive30 w05 hero step-up: footY = heightAt + eased step offset
// (chabutra .32 / plinth .34 / apron .12 / Dakghar floor .14 /
// charpai .53 climb; walls and >stepUp tops still push). Support is
// sampled per substep from the registry; resolveWorld height-gates
// and climb-suppresses with the resulting footY.
const foot = createFootState();
let footSnapped = false;
// Drive62 lane12 (lane03 P0-3): restore saved height BEFORE first
// support snap. snapHeroFoot re-derives support at the restored XZ:
// roof XZ + roof offset -> roof support (roofSupportAt footY gate);
// climb/fall XZ (wall base, outside roof bounds) -> ground support;
// interior/low saves (offset <=1.2) keep the normal first-frame snap.
if (savedFootOffset > 1.2) { foot.offset = savedFootOffset; snapHeroFoot(); }
// Drive61 wF: jump/crouch/mantle vertical state (world/jump.ts).
// foot.offset stays the single render/contact height channel:
// air/mantle write offset = jump.y - terrainY, so footYOf, camera
// footOff and __state footY all read the true feet height.
const jump = createJumpState();
// Drive67 lane12: dead crouchHeld (jump.ts crouchW) removed — the
// live crouch state is heroCrouch (heroActions), C toggles it.
function heroSupport(useMove = false) {
  const terrainY = heightAt(v.x, v.z);
  // Drive61 wF: hard/pushable included so a mantled ledge top
  // (sacks/hauz) supports standing; supportAt only accepts those
  // tops once feet are already at/above them, never from below.
  const cands = registry.query(v.x, v.z, .5,
    { classes: ['steppable', 'climbable', 'hard', 'pushable'] });
  // Drive56 w10: movement toe (backpedal/slide onto a step the hero
  // is not facing). Only while actually moving on foot; snap calls
  // (vehicle exit/seat) keep facing-only so a retained gaadi speed
  // cannot snap the feet onto a neighbouring step.
  const mvx = Math.sin(v.heading) * v.speed + v.slideX;
  const mvz = Math.cos(v.heading) * v.speed + v.slideZ;
  const moveHeading = useMove && Math.hypot(mvx, mvz) > .05
    ? Math.atan2(mvx, mvz) : undefined;
  const baseSupport = supportAt(cands, v.x, v.z, v.heading, terrainY,
    footYOf(foot, terrainY), moveHeading);
  // Drive61 wE: roof support only when feet are already near roof
  // height (ladders.roofSupportAt gate) — ground/interior heroes
  // inside the footprint XZ keep step/terrain support, and the
  // roof collider stays nonSolid for vehicle/NPC 2D resolve.
  const roof = roofSupportAt(v.x, v.z, footYOf(foot, terrainY));
  return { terrainY, baseSupport, roof,
    support: roof && roof.y > baseSupport.y
      ? { y: roof.y, id: roof.id } : baseSupport };
}
function updateHeroFoot(dt: number) {
  const { terrainY, support, baseSupport, roof } = heroSupport(true);
  if (!footSnapped) { footSnapped = true; snapFootState(foot, support, terrainY); return; }
  if (falling) { // Drive61 wE controlled drop (eave edge / let go)
    const curY = terrainY + foot.offset;
    const groundY = roof && roof.y <= curY + .02 ? roof.y : baseSupport.y;
    const r = stepFall(curY, fallVy, dt, groundY);
    fallVy = r.vy;
    foot.offset = Math.max(0, r.y - terrainY);
    foot.supportY = groundY;
    foot.supportId = groundY === roof?.y ? roof.id : baseSupport.id;
    if (r.landed) {
      falling = false; fallVy = 0;
      snapFootState(foot, { y: groundY, id: foot.supportId }, terrainY);
      audio.shove();
      say(groundY > terrainY + 1 ? 'Chhat pe wapas gir gaye — sambhal ke!'
        : 'Dhadam! Sambhal ke — chot nahi lagi');
    }
    return;
  }
  if (roof) { // Drive61 wE: feet glued to roof plane/slope;
    // parapet clamp (flat) keeps hero off the wall-top fight,
    // pitched roofs clamp nothing — the eave edge is a fall.
    const cl = clampToRoof(roof.ladder, v.x, v.z);
    v.x = cl.x; v.z = cl.z; prev.x = cl.x; prev.z = cl.z;
    snapFootState(foot, { y: roof.y, id: roof.id }, terrainY);
    return;
  }
  if (foot.offset > 1.0 && support.y < terrainY + foot.offset - 1.0) {
    falling = true; fallVy = 0; return; // walked off the eave
  }
  const spd = Math.hypot(Math.sin(v.heading) * v.speed + v.slideX,
    Math.cos(v.heading) * v.speed + v.slideZ);
  stepFootState(foot, support, terrainY, dt, spd);
}
// Low steppables are ground furniture, not walls: camera pull-in,
// dialogue staging/camera and LOS must not treat a .12m apron or
// .32m chabutra as a house (Drive30 w05). Spawn/penalty checks keep
// the conservative legacy view.
const isLowStep = (c: { cls: string; y1: number }) =>
  (c.cls === 'steppable' || c.cls === 'climbable') && c.y1 <= .35;
function snapHeroFoot() {
  const { terrainY, support } = heroSupport();
  footSnapped = true;
  snapFootState(foot, support, terrainY);
}
// Drive61 wE: one climb substep. Pose owns v.x/z/heading and
// foot.offset; resolveWorld still runs after (height-gated, so
// the wall below the parapet/eave cannot shove the climber).
function stepClimb(dt: number, input: { throttle: number; steer: number }) {
  const lad = climb.ladder;
  const ev = climb.step(dt, input.throttle);
  const p = climb.pose();
  if (p) {
    v.x = p.x; v.z = p.z; v.heading = p.heading;
    foot.offset = Math.max(0, p.y - heightAt(v.x, v.z));
    foot.supportY = p.y; foot.supportId = lad?.id ?? null;
  } else if (lad && ev === 'roof') {
    const w = ladderLocalToWorld(lad, lad.topOutL[0], lad.topOutL[1]);
    v.x = w.x; v.z = w.z;
  } else if (lad && ev === 'ground') {
    const a = attachStance(lad);
    v.x = a.x; v.z = a.z; v.heading = a.heading;
  }
  v.speed = 0; v.slideX = 0; v.slideZ = 0;
  readout = { ...readout, kmh: 0, yawDeg: 0, latG: 0, lean: 0,
    wheelDeg: 0, accel: 0 };
  if (ev === 'roof') {
    snapHeroFoot();
    say('Chhat pe pahunch gaye! Seedhi ke paas ' + enterLbl() + ' dabake utro');
  } else if (ev === 'ground') {
    snapHeroFoot();
    say('Seedhi se neeche utar gaye');
  }
}
const b5Bones: Record<string, THREE.Object3D | undefined> = {};
const _b5a = new THREE.Vector3(), _b5b = new THREE.Vector3();
function b5Bone(name: string) {
  if (!(name in b5Bones))
    b5Bones[name] = hero.group.getObjectByName(name) ?? undefined;
  return b5Bones[name];
}
// Foot-contact probe for shot matrix / Chrome capture (B7 owns __state;
// this is B5's own hook, read alongside it). Toe JOINT clearance only:
// skinned sole sits ~20mm below the toe joint at idle stance (offline
// FK, builders/B5/report.md), so soleEstMm = toeJointMm - 20.
function b5Probe(rate: number) {
  const toe = (name: string) => {
    const b = b5Bone(name); if (!b) return -999;
    b.getWorldPosition(_b5a);
    return Math.round((_b5a.y - heightAt(_b5a.x, _b5a.z)) * 1000);
  };
  const handParcelMm = (() => {
    const lh = b5Bone('LeftHand'), rh = b5Bone('RightHand');
    if (!lh || !rh || !parcelMesh.visible) return -1;
    lh.getWorldPosition(_b5a); rh.getWorldPosition(_b5b);
    return Math.round(_b5a.add(_b5b).multiplyScalar(.5)
      .distanceTo(parcelMesh.position) * 1000);
  })();
  (window as any).__b5foot = {
    gait: heroGait, effSpeed: +b5EffSpeed.toFixed(2),
    vf: +b5Vf.toFixed(2), vl: +b5Vl.toFixed(2), rate: +rate.toFixed(3),
    slidePct: +skatePct(heroGait, b5Vmag).toFixed(1), // w07 true sole
    cadenceSpm: Math.round(cadenceSpm(heroGait, rate)), // W01 cliff probe
    clampHit: rateClampHit(heroGait, b5RateSpeed), // W01 silent-skate guard
    plantW: hero.plantState().map(w => +w.toFixed(2)), // W01 footplant
    pitchDeg: +(b5Pitch * 57.3).toFixed(1), rollDeg: +(b5Roll * 57.3).toFixed(1),
    liftMm: Math.round(b5Lift * 1000), carryW: +b5CarryW.toFixed(2),
    toeLJointMm: toe('LeftToeBase'), toeRJointMm: toe('RightToeBase'),
    handParcelMm,
    // Drive42 w08: handParcel floor is ~100mm by construction
    // (wrist midpoint authored .10 below / .01 behind box centre,
    // all parcel kinds); excess over that authored offset is the
    // true grip-lag signal. Gate excess, not just the raw mm.
    handParcelExcessMm: handParcelMm < 0 ? -1 : (() => {
      const lh = b5Bone('LeftHand'), rh = b5Bone('RightHand');
      if (!lh || !rh) return -1;
      lh.getWorldPosition(_b5a); rh.getWorldPosition(_b5b);
      _b5a.add(_b5b).multiplyScalar(.5);
      _b5b.set(0, -.10, -.01).applyQuaternion(parcelMesh.quaternion)
        .add(parcelMesh.position);
      return Math.round(_b5a.distanceTo(_b5b) * 1000);
    })(),
    carryErrMm: hero.carryErr() < 0 ? -1 // Drive38 P02 grip gate
      : Math.round(hero.carryErr() * 1000),
    gripAdjust: b5Pose ? +b5Pose.gripAdjust.toFixed(2) : 0,
    tiltWarn: !!b5Pose?.tiltWarn,
  };
}
// Collision footprint per vehicle: THREE circles at -half/0/+half along
// heading (two disjoint circles left the sides with no collision).
// half + r ≈ visual half-length so contact matches what you see.
const FOOTPRINT: Record<VehicleId, { half: number; r: number }> = {
  pickup: { half: 1.53, r: 1.04 }, cycle: { half: .45, r: .32 },
  tractor: { half: .85, r: .95 }, scooter: { half: .55, r: .35 },
  auto: { half: .6, r: .75 }, truck: { half: 2.1, r: 1.1 },
  sedan: { half: 1.12, r: .92 }, lorry: { half: 1.05, r: .88 },
  bike: { half: .60, r: .36 },
  bus: { half: 3.31, r: 1.25 }, ptruck: { half: 2.44, r: 1.22 }, // Drive82 lane10: half=bodyHalfLen-r, no invisible nose/tail wall (was +.29/+.26m/end)
  thar: { half: 1.1, r: .96 }, rpickup: { half: 1.35, r: 1.02 },
  willys: { half: .85, r: .90 }, ttruck: { half: 3.19, r: 1.27 }, // Drive95 half=bodyHalfLen-r
};
// Resolve player vs world colliders. Called inside the fixed 60 Hz step
// (no low-fps tunnelling, scrub is frame-rate independent) and once more
// after traffic bumps so a bump cannot shove the player into a house.
// Drive7: fresh-contact tracking so crumple applies once per impact,
// not every substep (scrapes ground to a dead stop).
let wallContactT = 0;
let substepId = 0; const wallGate = new ContactGate(); // drive12: one velocity response/substep/normal across all resolveWorld calls
let lastWallNx = 0, lastWallNz = 0; // drive9: freshness per normal direction
const scrubSeen = new Map<string, number>(); // Drive59 w05: one scrub per obstacle per substep (resolve runs 12 passes x circles x 3 calls)
const scrubFxSeen = new Map<string, number>(); // Drive91: visual FX throttle, collider id -> substep (60/s)
function resolveWorld(dt = 1 / 60, steerIn = 0, throttle = 0) {
  const fp = FOOTPRINT[v.id];
  const offs = onFoot ? [0] : footprintOffsets(fp.half, fp.r); // drive15
  const pr = onFoot ? .35 : fp.r;
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
  let touched = false;
  const contactNormals: { nose: { nx: number; nz: number } | null; tail: { nx: number; nz: number } | null } =
    { nose: null, tail: null }; // holder: closure assignments defeat let-narrowing
  // Drive9: velocity response once per distinct normal direction per
  // call (position push still applies per circle) — the old code
  // multiplied scalar speed per circle/pass, compounding the cut.
  const applyPush = (push: { nx: number; nz: number; pen: number;
      role?: string }, off: number) => {
    touched = true;
    if (off > 0) contactNormals.nose = push; else if (off < 0) contactNormals.tail = push;
    v.x += push.nx * push.pen; v.z += push.nz * push.pen;
    prev.x += push.nx * push.pen; prev.z += push.nz * push.pen; // no interp pop
    if (onFoot) return;
    // Drive63 lane04 (P1-8): animal body contact is flesh, not a
    // house wall — positional block above + grind-pin decay so a
    // held throttle does not read creep speed against a buffalo.
    // Closing velocity is deliberately NOT cancelled here:
    // stepPeople's hitTest runs later this substep and needs the
    // true closing speed for creep-flee / crush tier / shor (a
    // pre-cancel would make every speed a silent wall-stop).
    // hitTest owns dv/scatter/shor/thud; no crash/scrape/deflect/
    // yaw-kick, and a slow touch never wall-launches the gaadi.
    if (push.role === 'animal') {
      const slideInto = v.slideX * push.nx + v.slideZ * push.nz;
      if (slideInto < 0) { v.slideX -= slideInto * push.nx;
        v.slideZ -= slideInto * push.nz; }
      const driveInto = -(fx * push.nx + fz * push.nz) * Math.sign(throttle);
      v.speed *= grindPinKeep(driveInto, throttle, v.speed, dt);
      return;
    }
    if (!wallGate.tryRespond(push.nx, push.nz, substepId)) return; // drive12
    // `into` from VELOCITY, not heading — drifting sideways into a
    // wall is a hit even though the nose points along it.
    const vel = v.velocity(), spd = Math.hypot(vel.vx, vel.vz);
    const vn = vel.vx * push.nx + vel.vz * push.nz; // normal component (<0 closing)
    const closing = -vn;
    const into = spd > .05 ? Math.max(0, Math.min(1, closing / spd)) : 0;
    // Drive9 freshness per direction: scraping one wall then hitting a
    // perpendicular wall square-on is a NEW crumple, not a scrape.
    const fresh = wallContactT <= 0
      || (lastWallNx * push.nx + lastWallNz * push.nz) < .7;
    lastWallNx = push.nx; lastWallNz = push.nz;
    if (closing > .02 || !fresh) {
      if (fresh && into > .05) wallContactT = .25; // stamp NOW: other circles are the same impact
      // Drive9: buildingSpeedKeep applies to the NORMAL component
      // only. Tangential velocity mostly survives (minus scrape
      // friction) — drifting along a wall no longer cuts forward
      // speed to 5% (the direct-stop feel Ratin reported).
      const keepN = closing > .02 ? buildingSpeedKeep(into, fresh, dt) : 1;
      const keepT = wallTangentialKeep(into, fresh, dt); // drive12 proportional scrape
      const txv = vel.vx - vn * push.nx, tzv = vel.vz - vn * push.nz; // tangential
      const nvx = txv * keepT + vn * keepN * push.nx;
      const nvz = tzv * keepT + vn * keepN * push.nz;
      // Small corner-hit yaw kick: nose/tail contact off-centre spins
      // the gaadi a little instead of stopping it dead square.
      const rx = fx * off, rz = fz * off;
      const yawKick = fresh && closing > 2
        ? Math.max(-.2, Math.min(.2, (rz * push.nx - rx * push.nz) * closing * .02)) : 0;
      v.applyImpact(nvx - vel.vx, nvz - vel.vz, yawKick);
      if (fresh && into > .05) {
        audio.crash(crashStrength(closing, MASS[v.id]) * (.35 + .65 * into), 0, 0, 'masonry'); // lane15 wall; Drive93 mass-aware (was min(1,closing/9), saturated 32kmh)
        onImpact(Math.min(1, closing / 9) * into, v.x + fx * off, v.z + fz * off); // drive10 trauma+debris
        if (into > .6 && spd > 1 && msgT <= 0) say('Thok! Ghar ki deewar hai!');
      } else if (!fresh && spd > 2) {
        audio.scrape(Math.min(1, spd / 14) * .7, 0, 0, 'masonry'); // lane15 gritty wall rub
      }
    }
    // Drive8 grind-pin drag: throttling against a wall decays speed
    // toward 0 — was readout ~13km/h while pinned.
    // drive12: throttle-only grind-pin, no .25 cliff (coast scrape rolls)
    const driveInto = -(fx * push.nx + fz * push.nz) * Math.sign(throttle);
    v.speed *= grindPinKeep(driveInto, throttle, v.speed, dt);
    // Drive15 heading deflection: panel contact yaws the gaadi
    // toward wall-parallel (was: heading stayed into the house,
    // 159/180 substeps in contact, scrape ground 60->33kmh).
    if (closing > .3 && Math.abs(v.speed) > .5) {
      const tangent = Math.atan2(push.nz, -push.nx);
      let dh = tangent - v.heading;
      dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      if (Math.abs(dh) > Math.PI / 2) dh -= Math.sign(dh) * Math.PI;
      const rate = wallDeflectRate(into, spd) * dt;
      v.heading += Math.max(-rate, Math.min(rate, dh));
    }
    // Kill slide velocity into the wall so we slide ALONG it.
    const slideInto = v.slideX * push.nx + v.slideZ * push.nz;
    if (slideInto < 0) { v.slideX -= slideInto * push.nx; v.slideZ -= slideInto * push.nz; }
  };
  // Drive8: footprint centre recomputed per collider — cx,cz went stale
  // after the first push moved v, so later colliders tested old poses.
  // Drive29 w06: registry hash query, deepest-first, 4 passes to
  // convergence (probe B19: 2-4 sequential passes oscillate in
  // corner pockets; hash makes extra passes cheap).
  // w05: on foot height-gate by footY + climb-suppress within stepUp;
  // w03: gaadi vs animal is hitTest's dv/scatter, not a wall hit.
  const heroFootY = riding && ridePose.airFrac >= 0
    ? heightAt(v.x, v.z) + ridePose.y + HORSE_RIDE.jumpTuck // fence clearance datum
    : onFoot ? footYOf(foot, heightAt(v.x, v.z)) + heroLift : undefined; // w08 airborne clears low solids
  // Drive32 w09: deepest-only per footprint circle per pass, 12
  // passes, re-query after every push — the penetration probe's
  // resolve contract. Was: apply EVERY push from one snapshot x4
  // passes; stale pen/normal after the first push ejects the centre
  // THROUGH thin colliders in corner pockets (probe L3 comment).
  // Drive68 lane03: while riding, animals.resolveStatic owns the
  // horse capsule (per-end fence bascule, herd, prop knock). This
  // rider-point resolve only moved v/prev — separating rider from
  // horse centre at fences/walls/stock for a frame, then rideStep
  // overwrote v. Skip it; nothing else here has side effects the
  // horse still needs (props knock in animals now).
  for (let pass = 0; pass < (riding ? 0 : 12); pass++) {
    let pushed = false;
    for (const off of offs) {
      const push = registryContacts(v.x + fx * off, v.z + fz * off, pr,
        heroFootY, onFoot ? crouchHeightM(heroCrouch.amount) : 1.7,
        riding ? { skipId: 'animal:' + riding, onPushable: (id: string) => { const vel = v.velocity(); knockRoadProp(id, vel.vx, vel.vz, v.x + fx * off, v.z + fz * off, false, 500); } }
          : onFoot ? { onPushable: (id: string) => { const vel = v.velocity(); knockRoadProp(id, vel.vx, vel.vz, v.x + fx * off, v.z + fz * off, true, 75); } }
          : { stepOverM: VEHICLE_STEP_OVER_M, // Drive63 lane04: animals block (flesh law in applyPush)
              vehicle: v.id,
              // Drive72 lane05: leading axle by travel direction —
              // reversing onto the porch is rear-tyre law, forward
              // is front-tyre law (sim/obstacle.ts stepCapM).
              vehicleAxle: (v.speed < -.05
                || (Math.abs(v.speed) <= .05 && throttle < 0))
                ? 'rear' as const : 'front' as const,
              // Drive67 lane10 P0: vehicleSpeed was NEVER passed, so
              // Drive65's speed-aware scrub (scrubAtSpeed) was dead
              // in-game and every crossing paid raw scrub for the
              // whole footprint travel — crawl = wall on bund/rock/
              // crate/sign (truck coast 1m/s stopped ON the bund,
              // auto pinned on a crate). Tests passed because they
              // called obstacleResponse with a speed directly.
              vehicleSpeed: v.speed,
              // Drive86 lane COLLISION: travel direction for the
              // platform descending law — reversing onto the porch
              // then driving forward OFF it must not wall (front
              // cap .248 < veranda .286). Velocity first (drift
              // counts), heading+throttle at a standstill push.
              vehicleTravel: (() => { const vel = v.velocity();
                return Math.hypot(vel.vx, vel.vz) > .05
                  ? { x: vel.vx, z: vel.vz }
                  : { x: fx * (throttle < 0 ? -1 : 1),
                      z: fz * (throttle < 0 ? -1 : 1) }; })(),
              onScrub: (c, scrub, kind) => {
                // Drive67 lane10: scrub only from the LEADING
                // footprint circle (nose forward, tail in reverse).
                // Before, any circle overlapping charged scrub, so
                // a point prop (sign/rock/scarecrow) scrubbed for
                // the whole vehicle length — a coasting tractor
                // stopped on a scarecrow, a truck at 1 m/s on a
                // sign. Now contact travel = prop width + leading
                // circle diameter; bulldozing a crate still scrubs
                // (the nose stays on it), a side swipe knocks the
                // prop with no scrub (glancing, natural).
                if (off * (v.speed < 0 ? -1 : 1) < fp.half - .01) return;
                // One scrub per physical prop (sign post+board,
                // bund runs), not per collider part: scrubGroupKey.
                const gk = scrubGroupKey(c.id);
                if (scrubSeen.get(gk) === substepId) return;
                scrubSeen.set(gk, substepId);
                const vel = v.velocity();
                if (vel.vx * c.nx + vel.vz * c.nz >= 0) return;
                // Drive91 lane COLLISION: contact visual answer
                // (sim/obstacle.ts scrubFx) — straw burst plowing a
                // haystack, snap puff, kerb scrape + trauma. Was
                // speed-only: ghost through intact baked dressing.
                // Throttled per collider id; pool/trauma bounded
                // by the law's intervalS. Player only (traffic
                // scrub stays silent, as its knock dust is).
                const fxLaw = scrubFx(c, kind as never, v.speed);
                if (fxLaw && substepId - (scrubFxSeen.get(c.id) ?? -1e9)
                    >= fxLaw.intervalS * 60) {
                  scrubFxSeen.set(c.id, substepId);
                  const px2 = v.x + fx * off, pz2 = v.z + fz * off;
                  for (let i = 0; i < fxLaw.dust; i++)
                    spawnDust(px2, heightAt(px2, pz2)
                      + Math.min(Math.max(c.y1, 0), 1.2) * .5, pz2,
                      vel.vx * .4, vel.vz * .4, fxLaw.strength,
                      fxLaw.kind === 'grey',
                      fxLaw.kind === 'straw' ? 'crop'
                        : surfaceAt(px2, pz2).kind);
                  chase.addTrauma(fxLaw.trauma);
                }
                const dec = scrub * dt;
                v.speed = Math.sign(v.speed)
                  * Math.max(0, Math.abs(v.speed) - dec);
                const sl = Math.hypot(v.slideX, v.slideZ);
                if (sl > 0) { const k = Math.max(0, sl - dec) / sl;
                  v.slideX *= k; v.slideZ *= k; }
              },
              onPushable: (id: string) => { const vel = v.velocity(); knockRoadProp(id, vel.vx, vel.vz, v.x + fx * off, v.z + fz * off, false, MASS[v.id]); } }) // Drive68 lane10 actor mass
        .find(p => !(onFoot && isClimbContact(p, heroFootY!)));
      if (push) { applyPush(push, off); pushed = true; }
    }
    if (!pushed) break;
  }
  // Wedge pivot: steering at low speed pivots the contacting end along
  // the wall instead of being pinned. Drive8: tail contact in reverse
  // pivots too (was nose-only, reverse wedge never freed), and reverse
  // steering flips the pivot sign like real reverse yaw.
  const reversing = v.speed < -.1 || (Math.abs(v.speed) <= .1 && throttle < 0);
  const wedge = reversing ? (contactNormals.tail ?? contactNormals.nose)
                          : (contactNormals.nose ?? contactNormals.tail);
  if (!onFoot && wedge && Math.abs(v.speed) < 3 && steerIn !== 0) {
    const effSteer = reversing ? -steerIn : steerIn;
    const tangent = Math.atan2(wedge.nz, -wedge.nx); // heading along wall, one way
    let dh = tangent - v.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    if (Math.abs(dh) > Math.PI / 2) dh -= Math.sign(dh) * Math.PI;
    v.heading += Math.sign(effSteer) * Math.min(Math.abs(dh), .55 * dt) *
      (Math.sign(dh) === Math.sign(effSteer) || dh === 0 ? 1 : .35);
  }
  wallContactT = touched ? Math.max(wallContactT, .25) : Math.max(0, wallContactT - dt);
}
// Push a traffic/parked footprint out of world colliders; returns the
// corrected centre + whether it hit (Drive7: shoved traffic drove
// through houses; bailed vehicles had no collision at all).
function resolveBodyWorld(x: number, z: number, heading: number, id: VehicleId,
    vx = 0, vz = 0, dt = 1 / 60) { // Drive68 lane10: real body velocity (was fixed fx*4 knock)
  const fp = FOOTPRINT[id];
  const fx = Math.sin(heading), fz = Math.cos(heading);
  let hitNx = 0, hitNz = 0, hit = false;
  // Drive87: every DISTINCT hit normal (dot<=.85), not just the
  // last — a corner hit answered only one wall, velocity into
  // the second survived and ground along it.
  const hits: { nx: number; nz: number }[] = [];
  // Drive69 lane10: traffic/parked scrub. No onScrub was passed,
  // so obstacle/knock scrub was computed then dropped — traffic
  // bulldozed crates/sacks/signs/rocks free, a shoved parked
  // gaadi slid through sacks free, player paid for the same
  // contact. Collect scrubDv (m/s opposing body velocity) under
  // the player law: leading circle only, one per prop group,
  // closing only; callers apply it to speed/knock velocity.
  let scrubDv = 0;
  const scrubSeenBody = new Set<string>();
  const velMag = Math.hypot(vx, vz), velFwd = vx * fx + vz * fz;
  // Centre recomputed per collider (drive8 stale-cx fix, as resolveWorld).
  // Drive32 w09: deepest-only + re-query (see resolveWorld).
  for (let pass = 0; pass < 12; pass++) {
    let pushed = false;
    for (const off of footprintOffsets(fp.half, fp.r)) {
      // Drive63 lane04: traffic/parked bodies stop at animal
      // capsules too (was skipRole — traffic drove through horses).
      // Positional only here; callers cancel into-velocity/speed,
      // so a buffalo in the lane stops traffic, never launches it.
      const push = registryContacts(x + fx * off, z + fz * off, fp.r,
        undefined, 1.7,
        { stepOverM: VEHICLE_STEP_OVER_M,
          vehicle: id, vehicleSpeed: Math.hypot(vx, vz),
          vehicleAxle: velFwd < -.05 ? 'rear' as const : 'front' as const, // Drive72 lane05
          vehicleTravel: { x: vx, z: vz }, // Drive86 descending law
          // Drive68 lane10: knock with the body's REAL velocity +
          // mass. Was fx*4 for everyone: a parked gaadi creeping
          // at .2m/s launched cones at 3.4m/s, a truck at 15m/s
          // knocked no harder than a cycle at 4.
          onScrub: (c: { id: string; nx: number; nz: number }, scrub: number) => {
            if (!bodyScrubApplies(off, fp.half, velFwd, velMag)) return;
            const gk = scrubGroupKey(c.id);
            if (scrubSeenBody.has(gk)) return;
            if (vx * c.nx + vz * c.nz >= 0) return; // not closing
            scrubSeenBody.add(gk);
            scrubDv += scrub * dt;
          },
          onPushable: (cid: string) => knockRoadProp(cid, vx, vz, x + fx * off, z + fz * off, false, MASS[id]) })[0];
      if (push) {
        x += push.nx * push.pen; z += push.nz * push.pen;
        hitNx = push.nx; hitNz = push.nz; hit = true; pushed = true;
        if (!hits.some(h => h.nx * push.nx + h.nz * push.nz > .85))
          hits.push({ nx: push.nx, nz: push.nz });
      }
    }
    if (!pushed) break;
  }
  return { x, z, hit, nx: hitNx, nz: hitNz, hits, scrubDv };
}
// Hero on foot vs vehicle footprints. Drive9: a moving vehicle
// KNOCKS him (slide velocity + shor) instead of the pure push-out
// snowplow; a parking-speed bumper still just nudges him along.
let heroKnockCd = 0;
function pushHeroOutOfVehicles() {
  if (!onFoot || riding) return; // rider is on the horse, not a pedestrian
  // NOTE: called several times per substep (traffic/parked/final
  // resolve) — everything here must be idempotent or cd-gated with
  // the cd ticked once per substep in heroFinalResolve.
  const vs = [
    ...parked.map(p => ({ x: p.x, z: p.z, heading: p.heading, id: p.id, vx: p.vx, vz: p.vz, pk: p as any, tr: null as any })),
    ...traffic.map(t => { const q = trafficPoseKnocked(t), tv = trafficVel(t, q);
      return { x: q.x, z: q.z, heading: q.heading, id: t.id, vx: tv.vx, vz: tv.vz, pk: null as any, tr: t as any }; }),
  ];
  for (const q of vs) {
    const fp = FOOTPRINT[q.id], fx = Math.sin(q.heading), fz = Math.cos(q.heading);
    for (const off of footprintOffsets(fp.half, fp.r)) { // DRIVE16 verifier: 3-circle push left hero inside dense footprint -> ring teleport beside own gaadi
      const cx = q.x + fx * off, cz = q.z + fz * off;
      const dx = v.x - cx, dz = v.z - cz, d = Math.hypot(dx, dz), min = fp.r + .35;
      if (d < min) {
        const nx = d > .01 ? dx / d : -fx, nz = d > .01 ? dz / d : -fz;
        v.x = cx + nx * min; v.z = cz + nz * min;
        prev.x = v.x; prev.z = v.z; // no interp pop back inside
        const qSpd = Math.hypot(q.vx, q.vz);
        const toward = -(q.vx * nx + q.vz * nz); // vehicle closing on hero
        if (toward > 1.2 && heroKnockCd <= 0) {
          heroKnockCd = .8;
          // Drive87 lane COLLISION: hero knock was mass-blind
          // (.7*v+1.4n cap 7: a 95kg cycle and an 11t bus at
          // 8 m/s knocked him identically, and the cycle paid
          // nothing). Same momentum law as NPC crush: victim
          // velocity by mass share, Newton scrub on the gaadi
          // (cycle 8->~4 m/s, bus barely notices).
          const imp = crushImpact({ vehVx: q.vx, vehVz: q.vz,
            vehMass: MASS[q.id], victimVx: v.slideX, victimVz: v.slideZ,
            victimMass: 75, nx, nz });
          if (imp) {
            v.slideX = imp.victimVx; v.slideZ = imp.victimVz;
            if (q.pk) { q.pk.vx += imp.vehDvx; q.pk.vz += imp.vehDvz; }
            else if (q.tr) applyTrafficImpulse(q.tr, q.heading,
              imp.vehDvx, imp.vehDvz, 0);
          } else { v.slideX += nx * 1.4; v.slideZ += nz * 1.4; }
          // Drive36 w11: traffic hit the hero — the victim pays no Shor.
          audio.shove();
          if (msgT <= 0) say('Arre! Gaadi ne dhakka diya — sambhal ke!');
        } else if (qSpd > .1) { // slow bumper: carried along (idempotent set, not +=)
          const along = v.slideX * q.vx + v.slideZ * q.vz;
          if (along < qSpd * qSpd * .6) { v.slideX = q.vx * .6; v.slideZ = q.vz * .6; }
        }
      }
    }
  }
}
// Drive9 hero final resolve: world LAST, so a car+wall squeeze can
// never embed the hero inside a house. If vehicle overlap remains
// unsatisfiable (pinned between gaadi and wall), step him to the
// nearest clear spot around the vehicle — along the wall, never in it.
function heroFinalResolve(dt: number) {
  if (!onFoot || riding) return; // Drive68: herd law owns stock contact
  // Drive61 wE: on a ladder/roof/in a drop, ground vehicles and
  // stock must not shove the hero sideways through the air.
  if (climb.active || falling || foot.offset > 1.2) {
    resolveWorld(dt, 0, 0); return;
  }
  if (heroKnockCd > 0) heroKnockCd -= dt; // ticked once per substep
  // Drive30 w01: hero cannot walk through stock (buffalo beat is
  // step-around, not step-through). Circle push-out, animal unmoved;
  // goat/dog also sidle/flee in animals.step. World resolve after
  // still has the final word, so this can never push into a wall.
  // Integrator merge w01+w03: capsule-spine distance (w03 capHalf/
  // capR), not w01's centre circle — the circle re-created the 2.1m
  // invisible side wall w03 removed. Registry capsule in
  // resolveWorld below then agrees instead of double-pushing.
  for (const a of animals.colliders()) { if (a.r < .9 || a.id === riding) continue; // stock only; own horse exempt
    const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
    const relx = v.x - a.x, relz = v.z - a.z;
    const along = Math.max(-a.capHalf, Math.min(a.capHalf, relx * fx + relz * fz));
    const dx = relx - fx * along, dz = relz - fz * along, d = Math.hypot(dx, dz);
    const min = a.capR + .35;
    if (d > .01 && d < min) { v.x += dx / d * (min - d); v.z += dz / d * (min - d); }
    else if (d <= .01) { // Drive63 lane04: centre on the spine (horse
      // walked/dodged onto the hero) — exit laterally, never trapped
      // inside the barrel with no normal to push along.
      v.x += fz * min; v.z += -fx * min; }
  }
  for (let i = 0; i < 3; i++) { pushHeroOutOfVehicles();
    // Drive60 w08: an open pickup/truck door panel is solid — the
    // footprint push alone let the hero walk through the swung leaf.
    for (const p of parked) {
      const leaf = vehDoorLeaf(p);
      if (!leaf || leaf.state.frac < .03) continue;
      const push = circleLeafPush(v.x, v.z, .35,
        leaf.hinge.x, leaf.hinge.z, leaf.tip.x, leaf.tip.z, .05);
      if (push) { v.x += push.nx * push.pen; v.z += push.nz * push.pen;
        prev.x = v.x; prev.z = v.z; }
    }
    resolveWorld(dt, 0, 0); }
  const vs = [...parked, ...traffic.map(t => ({ ...trafficPoseKnocked(t), id: t.id }))];
  for (const q of vs) {
    if (footprintSurfaceDist(v.x, v.z, q.x, q.z, q.heading, q.id) >= .3) continue;
    const fp = FOOTPRINT[q.id];
    let bestSpot: { x: number; z: number } | null = null, bestPen = Infinity;
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2, r = fp.half + fp.r + .7;
      const sx = q.x + Math.sin(a) * r, sz = q.z + Math.cos(a) * r;
      // must be wall-clear; among those, least total penalty
      let wallClear = true;
      for (const c of colliders) if (circleCirclePush(sx, sz, .35, c)) { wallClear = false; break; }
      if (wallClear) for (const b of boxColliders) if (circleBoxPush(sx, sz, .35, b)) { wallClear = false; break; }
      if (!wallClear) continue;
      const pen = heroPenalty(sx, sz);
      if (pen < bestPen) { bestPen = pen; bestSpot = { x: sx, z: sz }; }
    }
    if (bestSpot) { v.x = bestSpot.x; v.z = bestSpot.z; prev.x = v.x; prev.z = v.z; }
    resolveWorld(dt, 0, 0); // world has the final word, always
  }
}
// Drive61 wB people physics: vehicle vs NPC is a momentum impact
// (sim/crush.ts), not a capped stagger the NPC loop re-capped to
// dodge speed. Tiers: nudge (creep push/carry, no pass-through),
// stagger (knockback slide, stays up), knockdown/severe (ragdoll-
// lite tumble, lies down, gets up by severity). Vehicle scrub is
// the Newton reaction; thud scales with victim delta-v.
const NPC_MASS = 75;
function applyNpcCrush(n: Npc, imp: CrushImpact, nx: number, nz: number) {
  if (dlg?.npc === n) closeDlg();
  n.vx = imp.victimVx; n.vz = imp.victimVz;
  (n as any).knockSpd = Math.hypot(n.vx, n.vz);
  const fwdDot = Math.sin(n.yaw) * nx + Math.cos(n.yaw) * nz;
  const sideDot = Math.cos(n.yaw) * nx - Math.sin(n.yaw) * nz;
  const body: CrushBody = startCrush(imp, fwdDot < 0 ? -1 : 1, sideDot);
  body.pitchVel *= Math.max(.35, Math.abs(fwdDot));
  body.rollVel = imp.tumbleRate * sideDot * .7;
  if (imp.tier === 'knockdown' || imp.tier === 'severe') {
    (n as any).crush = body;
    n.state = 'down'; n.t = 0;
    const c = carriers.find(q => q.npc === n);
    if (c) { c.bundle.visible = false; c.carryW = 0; } // bundle drops
  } else {
    body.phase = 'down'; body.downFor = imp.staggerFor; body.getUpFor = .05;
    (n as any).crush = body;
    n.state = 'stagger'; n.t = imp.staggerFor;
  }
  (n as any).crushTier = imp.tier;
}
function crushThud(imp: CrushImpact, x: number, z: number) {
  const d = Math.hypot(x - v.x, z - v.z);
  if (imp.tier === 'nudge') { if (d < 12) audio.shove(); }
  else audio.crash(imp.thud, d, // lane15 body thud + pan (pan was dead: no caller passed it)
    crashSpatial(v.x, v.z, v.heading, x, z).pan, 'body'); // Drive91 pan sign = spatialize (was mirrored)
}
// Drive13: villagers resolve vs parked/traffic gaadis (was ghosting
// through both; stepPeople only covers the player vehicle).
function stepNpcVehicles(dt: number) {
  const vs = [
    ...parked.map(p => ({ x: p.x, z: p.z, heading: p.heading, id: p.id, vx: p.vx, vz: p.vz, ref: p as any })),
    ...traffic.map(t => { const q = trafficPoseKnocked(t), tv = trafficVel(t, q);
      return { x: q.x, z: q.z, heading: q.heading, id: t.id, vx: tv.vx, vz: tv.vz, ref: null as any }; }),
  ];
  for (const n of npcs) {
    if (((n as any).vehCd ?? 0) > 0) (n as any).vehCd -= dt;
    for (const q of vs) {
      const push = circleFootprintPush(n.x, n.z, .35, q.x, q.z, q.heading, FOOTPRINT[q.id]);
      if (!push) continue;
      n.x += push.nx * push.pen; n.z += push.nz * push.pen;
      if (n.state === 'down') { // lying body shoved/rolled aside, never ghosted
        const b = (n as any).crush as CrushBody | undefined;
        if (b && q.vx * push.nx + q.vz * push.nz > 1) { const sh = downBodyShove(b.vx, b.vz, q.vx, q.vz); b.vx = sh.vx; b.vz = sh.vz; } // Drive69 lane10 impulse, not overwrite
        continue; }
      const imp = crushImpact({ vehVx: q.vx, vehVz: q.vz, vehMass: MASS[q.id],
        victimVx: n.vx, victimVz: n.vz, victimMass: NPC_MASS,
        nx: push.nx, nz: push.nz });
      if (imp && imp.tier !== 'nudge' && ((n as any).vehCd ?? 0) <= 0) {
        (n as any).vehCd = 1.2;
        applyNpcCrush(n, imp, push.nx, push.nz);
        if (q.ref) { q.ref.vx += imp.vehDvx; q.ref.vz += imp.vehDvz; } // parked scrub
        crushThud(imp, n.x, n.z); // w11: no player Shor for unseen crashes
      } else if (!imp || imp.tier === 'nudge') {
        const qs = Math.hypot(q.vx, q.vz);
        if (qs > .1 && n.vx * q.vx + n.vz * q.vz < qs * qs * .6) { n.vx = q.vx * .6; n.vz = q.vz * .6; }
      }
    }
    // Drive32 w09: deepest-only + re-query (see resolveWorld).
    for (let pass = 0; pass < 12; pass++) {
      const push = registryContacts(n.x, n.z, .35, undefined, 1.7,
        { skipLowSteppable: true,
          // Drive86 lane COLLISION: a cone is not a wall for a
          // villager either (was: no onPushable, NPC pin/slide on
          // a 3kg cone; hero/gaadi/horse all knock it). Cones
          // only — crates/sacks/parcels stay solid for NPCs
          // (declined knock falls through to the solid law).
          onPushable: (id: string) => id.endsWith(':cone')
            ? (knockRoadProp(id, n.vx, n.vz, n.x, n.z, true, 75), true)
            : false })[0]; // w03 villagers step over bunds
      if (!push) break;
      n.x += push.nx * push.pen; n.z += push.nz * push.pen;
    }
  }
}
function stepPeople(dt: number) {
  if (riding) { // galloping horse vs villagers: momentum knock
    if (Math.abs(v.speed) < 1.2) return;
    const fx2 = Math.sin(v.heading), fz2 = Math.cos(v.heading);
    const hvx = fx2 * v.speed, hvz = fz2 * v.speed;
    for (const n of npcs) {
      const dx = n.x - v.x, dz = n.z - v.z, d = Math.hypot(dx, dz);
      if (d >= 1.1) continue;
      if (n.state === 'down') { n.x = v.x + dx / (d || 1) * 1.1; n.z = v.z + dz / (d || 1) * 1.1; continue; }
      const nx = d > .01 ? dx / d : fx2, nz = d > .01 ? dz / d : fz2;
      const imp = crushImpact({ vehVx: hvx, vehVz: hvz, vehMass: 555,
        victimVx: n.vx, victimVz: n.vz, victimMass: NPC_MASS, nx, nz });
      if (!imp || imp.tier === 'nudge') continue;
      n.x = v.x + nx * 1.1; n.z = v.z + nz * 1.1;
      applyNpcCrush(n, imp, nx, nz);
      v.speed += (imp.vehDvx * fx2 + imp.vehDvz * fz2); // horse scrubbed
      shor = Math.min(100, shor + 10); izzat = Math.max(0, izzat - 2);
      rep.note(n.name + ' ko ghode se takkar maari', simT, 10);
      crushThud(imp, n.x, n.z); say('Arre! Ghoda ' + n.name + ' se takra gaya!');
    }
    return; }
  if (onFoot) return;
  const vel = v.velocity(), spd = Math.hypot(vel.vx, vel.vz);
  // Drive29 w09 animal contact + Drive61 wB tiers/thud. Creeping
  // contact included: hitTest blocks stock / darts small stock.
  const ah = animals.hitTest(v.x, v.z, vel.vx, vel.vz, MASS[v.id],
    { heading: v.heading, ...FOOTPRINT[v.id] }); // Drive63 lane04 footprint touch
  if (ah) { v.applyImpact(ah.vehicleDvx, ah.vehicleDvz, 0);
    if (ah.tier !== 'nudge') audio.crash(ah.thud, 0, 0, 'body'); // lane15 animal, no metal ring
    if (msgT <= 0 || ah.tier === 'severe') say(ah.line);
    animalWitness(ah.witness, v.x, v.z); // w16
    if (ah.shor || ah.izzat) applyRep({ source: 'violence', shor: ah.shor, izzat: ah.izzat,
      cause: ah.sp + ' ko takkar', at: simT, key: ah.id }); }
  const fp = FOOTPRINT[v.id], fx = Math.sin(v.heading), fz = Math.cos(v.heading);
  for (const n of npcs) {
    const cd = ((n as any).hitCd ?? 0) - dt;
    (n as any).hitCd = cd;
    // Current + midpoint pose: swept check so a fast gaadi cannot
    // tunnel through a villager between 60 Hz substeps. Separation
    // is placed from the CURRENT pose circle.
    for (const back of [0, .5]) {
      const bx = v.x - vel.vx * dt * back, bz = v.z - vel.vz * dt * back;
      let hit = false;
      for (const off of footprintOffsets(fp.half, fp.r)) {
        const tcx = bx + fx * off, tcz = bz + fz * off;
        const cx = v.x + fx * off, cz = v.z + fz * off;
        const dx = n.x - tcx, dz = n.z - tcz, d = Math.hypot(dx, dz), min = fp.r + .35;
        if (d >= min) continue;
        const nx = d > .01 ? dx / d : fx, nz = d > .01 ? dz / d : fz;
        hit = true;
        if (/Phoolwati/.test(n.name)) {
          // Dadi seated/pinned: never displaced or launched; the
          // gaadi is scrubbed to a stop against her spot every
          // substep (no creep-through), thud/shor cd-gated, and she
          // stands+scolds via the seat-threat law.
          const closing = vel.vx * nx + vel.vz * nz;
          if (closing > 0) v.applyImpact(-closing * nx, -closing * nz, 0);
          if (cd <= 0 && spd > .8) { (n as any).hitCd = 1.2;
            audio.crash(.35, Math.hypot(n.x - v.x, n.z - v.z), crashSpatial(v.x, v.z, v.heading, n.x, n.z).pan, 'body'); // lane15 Drive91 pan sign fixed
            shor = Math.min(100, shor + 12); izzat = Math.max(0, izzat - 4);
            say('Dadi Phoolwati: Arey! Charpai ke paas gaadi?!'); }
          break;
        }
        // Positional separation always (no pass-through at any speed,
        // including creep); momentum tier decides the reaction.
        n.x = cx + nx * min; n.z = cz + nz * min;
        if (n.state === 'down') { // lying body rolled aside, no re-crush chain
          const b = (n as any).crush as CrushBody | undefined;
          if (b && vel.vx * nx + vel.vz * nz > 1) { const sh = downBodyShove(b.vx, b.vz, vel.vx, vel.vz); b.vx = sh.vx; b.vz = sh.vz; } // Drive69 lane10
          if (cd <= 0 && spd > 2) { (n as any).hitCd = 1.2; audio.shove(); }
          break;
        }
        const imp = crushImpact({ vehVx: vel.vx, vehVz: vel.vz, vehMass: MASS[v.id],
          victimVx: n.vx, victimVz: n.vz, victimMass: NPC_MASS, nx, nz,
          glancing: n.state === 'dodge' });
        if (!imp) break;
        if (imp.tier === 'nudge') { // bumper carry, no shor spam
          if (spd > .1 && n.vx * vel.vx + n.vz * vel.vz < spd * spd * .6) {
            n.vx = vel.vx * .6; n.vz = vel.vz * .6; }
          if (cd <= 0 && spd > .8) { (n as any).hitCd = 1.2; crushThud(imp, n.x, n.z); }
          break;
        }
        if (cd > 0) break;
        (n as any).hitCd = 1.2;
        applyNpcCrush(n, imp, nx, nz);
        v.applyImpact(imp.vehDvx, imp.vehDvz, 0); // mass-ratio scrub
        const shorAdd = imp.tier === 'severe' ? 26 : imp.tier === 'knockdown' ? 16 : 8 + Math.min(8, spd);
        shor = Math.min(100, shor + shorAdd);
        izzat = Math.max(0, izzat - (imp.tier === 'severe' ? 8 : imp.tier === 'knockdown' ? 5 : 3));
        rep.note(n.name + ' ko gaadi se takkar maari', simT, shorAdd); // B56
        crushThud(imp, n.x, n.z);
        if (msgT <= 0 || imp.tier === 'severe')
          say(imp.tier === 'severe' ? 'Arre! ' + n.name + ' gir gaye — gaadi roko!'
            : imp.tier === 'knockdown' ? 'Arre! ' + n.name + ' ko takkar, gir gaye!'
            : 'Arre! ' + n.name + ' ko dhakka laga — sambhal ke chalao!');
        break;
      }
      if (hit) break;
    }
  }
}
// Drive15: sustainedVehicleContact (drive8 grind-pin vs vehicles)
// removed — pinning speed readout against a movable gaadi made
// creep push a wall. sustainedPush in collision.ts is the load now;
// grindPinKeep remains for walls in resolveWorld.
const hud = document.getElementById('hud')!;
const loadingEl = document.getElementById('loading')!;
loadingEl.style.pointerEvents = 'none'; // drive17: overlay (z7) sat over touch buttons (z6) — a hung GLB soft-locked touch with no F/gaadi escape
let loadErrorShownFor: object | null = null;
let hudAcc = 1, hintKey = '', hintAt = 0; // HUD refresh throttle + controls-hint fade clock
const _camTarget = new THREE.Vector3();
let airT = 0; // drive15 airborne duration for landing thump
// Drive8 camera pull-in obstacles: static world circles (snapshot after
// buildWorld) + parked/traffic footprint circles refreshed per frame;
// building OBBs passed separately to chase.update.
const camObstacles: { x: number; z: number; r: number; y0: number; y1: number }[] = colliders.filter(c => !isLowStep(c)); // w05 + Drive72 heights for sightline occlusion
const CAM_STATIC = camObstacles.length;
// DRIVE17: parked/traffic gaadis as OBBs for camera pull-in. The old
// 3 footprint circles left a concave scallop along each side (truck
// circles r1.1 at +-2.1/0: ray through the gap settled the lens
// 0.10m INSIDE the truck side); the box (hw=r, hd=half+r, contains
// all 3 circles) has no scallop. Buildings already pass as boxes.
const camBoxes: { x: number; z: number; hw: number; hd: number; rot: number; y0?: number; y1?: number }[] = []; // Drive72 y0/y1 sightline
let interiorLens: { x: number; y: number; z: number } | null = null; // Drive33 interior glide state
let interiorRoom: InteriorRoom = DAKGHAR_ROOM; // Drive36 w09: room owning the glide (exit routing)
let interiorHouse: BuildingPlacement | null = null; // Drive59 w01: house owning the glide, if any
let interiorHut: FarHut | null = null; // Drive67 lane01: far hut owning the glide, if any
let prev = { x: v.x, z: v.z, h: v.heading, slip: 0, velA: v.heading, steer: 0, speed: 0, footOff: 0 }; // Drive24 w06 P0-3 + w05 foot offset
function resetInterp() { prev = { x: v.x, z: v.z, h: v.heading, slip: 0, velA: v.heading, steer: 0, speed: v.speed, footOff: foot.offset }; }
// Drive81 lane02: screen-space hero truth for every frame, the
// dlgProof pattern applied to the hero himself. Drive80 tester
// ranks 7/8/10 PASSed staging checks with the hero invisible —
// heroVisible/seatedErr say nothing about pixels. Captures now
// assert heroProof.inFrame + camDist. Head/torso heights are
// pose approximations (seated crown ~1.5m, riding ~2.2m); this
// proves framing, not occlusion by props/HUD — eyeball worst
// frame still owed, Gate0 still Ratin's real-Chrome drive.
const _heroPv = new THREE.Vector3();
function heroProofPx() {
  const gy = heightAt(v.x, v.z);
  const base = gy + (onFoot && !riding ? foot.offset + heroLift : 0);
  const headY = base + (riding ? 2.2 : onFoot ? 1.58 : 1.5);
  const px = (y: number) => {
    _heroPv.set(v.x, y, v.z).project(cam);
    return { x: Math.round((_heroPv.x * .5 + .5) * innerWidth),
      y: Math.round((-.5 * _heroPv.y + .5) * innerHeight),
      behind: _heroPv.z > 1 };
  };
  const head = px(headY), torso = px(base + (riding ? 1.7
    : onFoot ? 1.02 : 1.1)), feet = px(base);
  return { head, torso, feet,
    inFrame: heroInFrame(head, torso, innerWidth, innerHeight),
    camDist: +Math.hypot(cam.position.x - v.x,
      cam.position.z - v.z).toFixed(2),
    visible: hero.group.visible };
}
// Drive86 HUMAN-HOOKS helpers (?proof=1 hooks in __stage below).
// pinStagedNpc: staged NPC centre-to-centre distM in front of hero,
// facing him, AI/react frozen except the one-shot react pose.
function pinStagedNpc(render = false) {
  if (!stagedNpc) return;
  const n = stagedNpc.npc;
  const q = stagedNpcPose(v.x, v.z, v.heading, stagedNpc.distM);
  n.x = q.x; n.z = q.z; n.yaw = q.yaw; n.vx = 0; n.vz = 0;
  n.state = 'idle'; n.t = 0; n.tx = q.x; n.tz = q.z;
  (n as any).baseYaw = q.yaw; (n as any).walking = false;
  (n as any).sp = 0; (n as any).gsp = 0;
  if (stagedContactHit === true) { // re-hold the one-shot react
    (n as any).hitT = REACT_HOLD_T;
    const hp = hitReactPose(REACT_HOLD_T, (n as any).hitMag ?? .7,
      (n as any).hitSide ?? 1);
    n.person.setHitReact(hp.weight > 0 ? hp : null);
  }
  if (render) {
    n.person.group.position.set(n.x, heightAt(n.x, n.z), n.z);
    n.person.group.rotation.order = 'YXZ';
    n.person.group.rotation.set(0, n.yaw, 0);
    n.person.setRate(1); n.person.setAnim('Idle_Loop');
  }
}
function ensureStagedNpc(distM: number) {
  if (!stagedNpc) {
    // Nearest eligible villager: never Dadi (seated pin), carriers
    // (route controller), dialogue/helper NPCs, or down/staggering.
    let best: Npc | null = null, bd = Infinity;
    for (const n of npcs) {
      if (/Phoolwati/.test(n.name) || dlg?.npc === n
          || n === helperNpc || carriers.some(c => c.npc === n)
          || (n.state !== 'idle' && n.state !== 'scold')) continue;
      const d = Math.hypot(n.x - v.x, n.z - v.z);
      if (d < bd) { bd = d; best = n; }
    }
    if (!best) return; // snapshot npcName=null exposes the miss
    const n = best;
    stagedNpc = { npc: n, distM, save: {
      x: n.x, z: n.z, vx: n.vx, vz: n.vz, yaw: n.yaw,
      state: n.state, t: n.t, tx: n.tx, tz: n.tz,
      strollT: n.strollT, hitT: (n as any).hitT,
      hitMag: (n as any).hitMag, hitSide: (n as any).hitSide,
      composure: (n as any).composure,
      baseYaw: (n as any).baseYaw } };
  }
  stagedNpc.distM = distM;
  pinStagedNpc(true); // place NOW: react resolve reads true dist
}
function restoreStagedNpc() {
  if (!stagedNpc) return;
  const { npc: n, save } = stagedNpc;
  n.x = save.x; n.z = save.z; n.vx = save.vx; n.vz = save.vz;
  n.yaw = save.yaw; n.state = save.state; n.t = save.t;
  n.tx = save.tx; n.tz = save.tz; n.strollT = save.strollT;
  (n as any).hitT = save.hitT; (n as any).hitMag = save.hitMag;
  (n as any).hitSide = save.hitSide;
  (n as any).composure = save.composure;
  (n as any).baseYaw = save.baseYaw;
  n.person.setHitReact(null); // live loop re-applies if hitT < 1
  n.person.group.position.set(n.x, heightAt(n.x, n.z), n.z);
  n.person.group.rotation.set(0, n.yaw, 0);
  stagedNpc = null;
}
// Reset every hero channel except the one being frozen, so any
// freeze sequence (not just clear-first) lands deterministic.
function resetHeroChannels(except: string) {
  if (except !== 'punch') { // stale react must not haunt guard/jump
    stagedContactHit = null; lastReactKey = '';
    if (stagedNpc) { (stagedNpc.npc as any).hitT = undefined;
      stagedNpc.npc.person.setHitReact(null); }
  }
  if (except !== 'punch' && except !== 'guard') {
    heroPunch.active = null; heroPunch.t = 0; heroPunch.buffer = 0;
    heroPunch.guardT = 0; heroPunch.contactHit = null;
    heroPunch.blendFrom = null; // Drive87 carryover snapshot
    heroPunch.contactFired = false; punchTarget = null;
    hero.setPunch(null);
  }
  if (except !== 'jump') {
    heroJump.air = false; heroJump.vy = 0; heroJump.buffer = 0;
    heroLift = 0; heroJump.y = heightAt(v.x, v.z);
  }
  if (except !== 'crouch') {
    heroCrouch.amount = 0; heroCrouch.toggled = false;
  }
}
if (PROOF) (window as any).__stage = { // qa-hook: Drive43 capture staging, ?proof=1 only
  teleport(x: number, z: number, heading: number) {
    // Drive64 lane19: reject non-finite staging input outright —
    // one NaN here used to freeze every later frame in colliders.
    if (!validTeleport(x, z, heading)) return false;
    [v.x, v.z] = clampWorld(x, z); v.heading = heading; v.speed = 0;
    v.slideX = 0; v.slideZ = 0; chase.yaw = heading; resetInterp();
    // Drive86 lane-harness: __state is rewritten per rendered frame,
    // so at SwiftShader fps<<1 a harness polling right after teleport
    // read the pre-teleport x/z (Drive85 bridge: spawn z=59.3 read as
    // crossed). Sync the pose fields now; next frame overwrites all.
    const st = (window as any).__state;
    if (st) { st.x = +v.x.toFixed(1); st.z = +v.z.toFixed(1);
      st.heading = +v.heading.toFixed(2); st.kmh = 0; st.speedMs = 0; }
    return true;
  },
  // Entry-speed injection for curve/ford frames: sets forward speed
  // (and a plausible gear) once; steer/throttle stay real held keys
  // and the sim bleeds/turns from there. Never a speed lock.
  velocity(kmh: number) {
    const okKmh = validVelocityKmh(kmh); // lane19: reject NaN/Inf, clamp extremes
    if (okKmh === null) return +(v.speed * 3.6).toFixed(1);
    v.speed = okKmh / 3.6; v.slideX = 0; v.slideZ = 0;
    v.gear = okKmh < 25 ? 2 : okKmh < 45 ? 3 : okKmh < 70 ? 4 : 5;
    resetInterp();
    const st = (window as any).__state; // Drive86: same staleness sync
    if (st) { st.kmh = +(v.speed * 3.6).toFixed(1);
      st.speedMs = +v.speed.toFixed(2); st.gear = v.gear; }
    return +(v.speed * 3.6).toFixed(1);
  },
  camAt(px: number, py: number, pz: number,
        tx: number, ty: number, tz: number) {
    if (![px, py, pz, tx, ty, tz].every(isFiniteNum)) return false;
    stageCam = { p: [px, py, pz], t: [tx, ty, tz] };
    stageFollow = null;
    return true;
  },
  // Drive81 lane02: tracking proof lens for moving-hero frames
  // (walk/run/jump). camAt is a fixed world point; re-aiming it
  // per harness poll lost the hero at headless frame rates
  // (Drive80 rank 7: cam 15.7m from hero, checks still PASS).
  // followCam re-poses from the interpolated hero/vehicle pose
  // every frame. yawOffDeg: 0 rear, -90 left flank, 180 front
  // (parseProofCam convention). camY/lookY are heights above
  // ground at the hero. Mutually exclusive with camAt.
  followCam(dist: number, yawOffDeg: number, camY: number,
        lookY: number) {
    if (![dist, yawOffDeg, camY, lookY].every(isFiniteNum))
      return false;
    stageFollow = { dist: Math.max(2, Math.min(8, dist)),
      yawOffDeg, camY, lookY };
    stageCam = null;
    return true;
  },
  clearCam() { stageCam = null; stageFollow = null; },
  // Pin = graze-in-place form shot (labelled pinned in manifest);
  // release restores wander for gait frames.
  stageAnimal: (id: string, x: number, z: number, yaw: number) =>
    animals.stage(id, x, z, yaw),
  releaseAnimal: (id: string) => animals.release(id),
  // Drive86 HUMAN-HOOKS (drive84 lane12 spec): deterministic human
  // frames. Hooks do NOT eject a seated hero — capture must be on
  // foot first (__state.humanStage.onFoot exposes a seated miss).
  freezePunch: (kind: PunchKind, t?: number) => {
    resetHeroChannels('punch');
    return humanStage.freezePunch(kind, t);
  },
  freezeGuard: () => {
    resetHeroChannels('guard');
    return humanStage.freezeGuard();
  },
  freezeJump: (vy: number) => {
    resetHeroChannels('jump');
    return humanStage.freezeJump(vy);
  },
  freezeCrouch: (w?: number) => {
    resetHeroChannels('crouch');
    return humanStage.freezeCrouch(w);
  },
  stageNpc: (distM: number) => {
    const snap = humanStage.stageNpc(distM);
    ensureStagedNpc(distM);
    return { ...snap, npcName: stagedNpc?.npc.name ?? null };
  },
  clearHumanStage: () => {
    humanStage.clear();
    restoreStagedNpc();
    resetHeroChannels('none');
    lastReactKey = ''; stagedContactHit = null;
    return humanStage.snapshot();
  },
};
let heroGait: HeroGait = 'Idle_Loop'; // walkfix hysteresis (w07 heroGait.ts)
let acc = 0, last = performance.now(), fps = 0, frames = 0, fpsT = 0, simT = 0, totalFrames = 0;
let vramCache: VramReport | null = null, vramAt = -99; // Drive30 w05
let readout: Readout = { yawDeg: 0, kmh: 0, latG: 0, lean: 0, wheelDeg: 0, gear: 1, rpm: 0, rpmFrac: 0, shifting: false, accel: 0 };

let footRefYaw: number | null = null; // Drive239 movement P0-1 latched ref
function stepFoot(dt: number, input: { throttle: number; steer: number }) {
  // Drive28 B5: heavy = slower walk + no sprint, fragile = capped sprint.
  const shift = keys.has('ShiftLeft') || keys.has('ShiftRight'); // drive16: right Shift too
  // Drive58 w06: unladen sprint cap 4.6 -> 5.0 m/s (carrying
  // caps unchanged: fragile 3.6, normal 4.6, heavy no sprint).
  // Run clip sole speed is 5.55, so 5.0 is still stride-matched
  // (rate .90, cadence ~154spm, skate ~0 — heroGait gaitRate),
  // and with the 2.35 engage + knee-drive/arm/lean laws the
  // gait reads distinct from the 1.6 walk, not a fast walk.
  // Drive126 M4: fragile = A class + tilt cap; its sprint stays
  // 3.6 (careful hands), everything else reads the one table in
  // pickup.ts (carryWalkMps/carrySprintMps).
  const cap0 = shift ? 5.0 : 1.6;
  const cap1 = pickupBusy() || houseWalk ? 0 // Drive239 I1
    : carrying ? (parcelKind === 'fragile' && shift ? 3.6
                  : carrySpeed(pickupCls, shift)) : cap0;
  // Drive60 w08: crouch-walk cap (no sprint jhuk ke); airborne keeps
  // takeoff momentum (cap never cuts speed mid-jump, accel below).
  // Drive79 laneP: punching plants the feet — locomotion cap 0,
  // root motion comes only from the punch step-in profile.
  const cap = punchBusy(heroPunch) ? 0
    : heroJump.air ? Math.max(cap1, Math.abs(v.speed))
    : crouchSpeedCap(cap1, heroCrouch.amount);
  const roofNow = foot.offset > 1.8 ? roofSupportAt(v.x, v.z, heightAt(v.x, v.z) + foot.offset) : null;
  const capRoof = roofNow?.ladder.kind === 'pitched' ? Math.min(cap, 2.3) : cap;
  // B26 hero wading (L4 W4.5): depth slows walk/sprint/turn by
  // wadeFactor (ankle .85 knee .55 thigh .35, deep = struggle crawl,
  // never a wall); wet kurta soaks here, dries ~60s (stepWet).
  const wDepth = depthAt(v.x, v.z);
  heroWet = stepWet(heroWet, wDepth, dt);
  const wF = wadeFactor(wDepth);
  // B5 yaw rate ramps (was instant turntable); Drive37 W02 turnCap
  // by speed (rest 1.9 / walk 2.2 / sprint 1.35 rad/s) + asymmetric
  // yaw accel (ease in 7, stop 16: release overshoot 16.5->6.5deg).
  // Drive239 movement P0-1: tank -> camera-relative 8-way. Latch
  // reference yaw (refresh idle/dragging, slew <=.35 rad/s moving)
  // so chase want=heading+turnLead cannot chase its own tail.
  const moving = input.throttle > 0.05 || Math.abs(input.steer) > 0.05;
  if (!moving || chase.isDragging) footRefYaw = chase.viewYaw;
  else if (footRefYaw !== null) {           // slow recentre
    const d = wrapAngle(chase.viewYaw - footRefYaw);
    footRefYaw += Math.max(-.35 * dt, Math.min(.35 * dt, d));
  }
  const wantHead = moving && footRefYaw !== null
    ? footRefYaw + Math.atan2(input.steer, Math.max(input.throttle, 0))
    : v.heading;
  const headErr = wrapAngle(wantHead - v.heading);
  const yawWant = pickupBusy() || houseWalk || punchBusy(heroPunch) ? 0
    : Math.max(-1, Math.min(1, headErr * 4)) * turnCap(v.speed)
      * (0.45 + 0.55 * wF) * (heroJump.air ? .45 : 1);
  const yawAcc = yawAccelCap(b5YawRate, yawWant);
  b5YawRate += Math.max(-yawAcc * dt, Math.min(yawAcc * dt, yawWant - b5YawRate));
  v.heading += b5YawRate * dt;
  // B5 bail/knock stumble: face slide momentum (capped, only when not
  // steering/throttling) so legs scramble along velocity, not glide.
  const slideMag = Math.hypot(v.slideX, v.slideZ);
  if (slideMag > 2 && !input.steer && input.throttle <= 0) {
    let dh = Math.atan2(v.slideX, v.slideZ) - v.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    if (Math.abs(dh) < 2.2)
      v.heading += Math.max(-2.8 * dt, Math.min(2.8 * dt, dh));
  }
  // Alignment-scaled speed: no full-speed slide turning 90° into a
  // strafe; floor .35 keeps the turn itself moving. S alone keeps
  // backpedal -1.2; analog throttle (P0-2) scales magnitude.
  const alignF = moving ? Math.max(.35, Math.cos(headErr)) : 1;
  const mag = Math.min(1, Math.hypot(input.throttle, input.steer));
  const target = pickupBusy() || houseWalk ? 0
    : (input.throttle < 0 && !input.steer ? -1.2
       : moving ? capRoof * alignF * mag : 0) * wF;
  // Drive37 W02 footAccelCap: start 5.5, stop 6/7.5 (final plant,
  // was 9 m/s2 freeze); heavy parcel laboured.
  const accelCap = footAccelCap(v.speed, target,
    carrying && parcelKind === 'heavy') * (heroJump.air ? .3 : 1); // w08 air control
  v.speed += Math.max(-accelCap * dt, Math.min(accelCap * dt, target - v.speed));
  // Drive9: slide = bail momentum / vehicle knock; integrates and
  // bleeds off as a stumble (tau ~0.4s) instead of vanishing.
  v.x += (Math.sin(v.heading) * v.speed + v.slideX) * dt;
  v.z += (Math.cos(v.heading) * v.speed + v.slideZ) * dt;
  const slideDamp = Math.exp(-dt * (wDepth > .3 ? 1.1 : 2.5)); // B26 algae-bank slip: slide bleeds slower in deep water
  v.slideX *= slideDamp; v.slideZ *= slideDamp;
  if (Math.abs(v.slideX) < .01) v.slideX = 0;
  if (Math.abs(v.slideZ) < .01) v.slideZ = 0;
  readout = { ...readout, yawDeg: 0, // drive16: ground speed incl. bail slide, not forward part only
    kmh: Math.hypot(Math.sin(v.heading) * v.speed + v.slideX,
      Math.cos(v.heading) * v.speed + v.slideZ) * 3.6,
    latG: 0, lean: 0, wheelDeg: 0, accel: 0 };
}

// ?auto=1 proof drive: pure-pursuit along the ellipse road's left lane
// (same lane trafficPose drives), NOT open-loop weaving — the old
// sin(simT) steer left the road and ended nose-into a tree (hour8-auto).
// Input is sample-and-held for a whole AUTO frame (0.5 sim-s), so gains
// are gentle and speed is capped by road curvature: full throttle cannot
// hold the R~33m ends (needs ~47deg/s at 98km/h, pickup has 15-24).
// Offline replica vs the real Vehicle step: 5.85 laps/240s, max 1.99m
// from centreline (roadHalf 3.5), 24-37km/h, recovers from off-road and
// wrong-way starts. Player driving numbers are untouched (Gate0 trace).
let autoStuckT = 0, autoRevT = 0, autoRevSteer = 1, autoRecoveries = 0, autoGraceT = 0;
function autoInput(dt: number) {
  if (onFoot) return { throttle: 0, steer: 0, brake: false, handbrake: false };
  if (autoRevT > 0) { // stuck recovery: reverse out, steer opposite the way in
    autoRevT -= dt;
    return { throttle: -1, steer: autoRevSteer, brake: false, handbrake: false };
  }
  const a = Math.atan2(v.x / LOOP.a, v.z / LOOP.b);
  const arc = Math.hypot(LOOP.a * Math.cos(a), LOOP.b * Math.sin(a));
  const look = 10 + Math.abs(v.speed) * .9;
  const tgt = trafficPose({ a: a + look / arc }); // lookahead point on the lane
  // atan2 wrap, not ((x+3pi)%2pi)-pi: v.heading grows past 2pi lap after
  // lap and the naive wrap flips sign after ~1.5 laps (found in replica).
  const want = Math.atan2(tgt.x - v.x, tgt.z - v.z) - v.heading;
  const err = Math.atan2(Math.sin(want), Math.cos(want));
  const steer = Math.max(-1, Math.min(1, err * 1.9));
  const kappa = (a2: number) => { const r = Math.hypot(LOOP.a * Math.cos(a2), LOOP.b * Math.sin(a2));
    return LOOP.a * LOOP.b / (r * r * r); }; // ellipse curvature
  let target = Math.min(v.id === 'truck' || v.id === 'tractor' || v.id === 'lorry' ? 9.5 : 15,
    Math.sqrt(5.2 / Math.max(kappa(a), kappa(a + look / arc))));
  target *= Math.max(.45, 1 - Math.abs(err) * .8); // slow for big corrections
  for (const t of traffic) { // follow same-lane traffic instead of grinding it
    if (!t.driver) continue;
    const p = trafficPoseKnocked(t);
    const ahead = (p.x - v.x) * Math.sin(v.heading) + (p.z - v.z) * Math.cos(v.heading);
    const lat = Math.abs((p.x - v.x) * Math.cos(v.heading) - (p.z - v.z) * Math.sin(v.heading));
    if (ahead > 0 && ahead < 16 && lat < 2.6)
      target = Math.min(target, t.speed + Math.max(0, (ahead - 9) * .25));
  }
  const throttle = Math.max(0, Math.min(1, (target - v.speed) * .3));
  // Stuck: throttle applied but not moving (tree/house/bank collider).
  // Reverse ~1.2s steering the nose back toward the lane (reverse yaw
  // flips, hence -sign(err)); alternate on repeat so it wiggles free.
  if (autoGraceT > 0) autoGraceT -= dt;
  if (throttle > .25 && v.speed < .6 && autoGraceT <= 0) autoStuckT += dt;
  else autoStuckT = Math.max(0, autoStuckT - dt * 2);
  if (autoStuckT > 1) {
    autoStuckT = 0; autoRevT = 1.2; autoGraceT = 2.5; autoRecoveries++;
    autoRevSteer = (autoRecoveries % 2 ? -1 : 1) * (Math.sign(err) || 1);
    return { throttle: -1, steer: autoRevSteer, brake: false, handbrake: false };
  }
  return { throttle, steer, brake: v.speed > target + 3, handbrake: false };
}

// Drive87 lane COLLISION: fresh-impact gate for NON-player pairs.
// Player vs traffic/parked had hitCd+freshImpact (Drive18: no
// re-crash in sustained contact), but traffic<->parked,
// traffic<->traffic and parked<->parked fired a full restitution
// impulse EVERY substep closing stayed >.35 — probe: traffic
// re-accelerating into a parked gaadi fired 24 impulses/3s
// (repeated crash audio + restitution renewals), gated 5 with
// scrape/sustainedPush carrying the contact. Pair contact-step
// tracked by object identity; returns gap seconds, stamps now.
const pairContactStep = new WeakMap<object, Map<object, number>>();
function pairContactGap(a: object, b: object): number {
  let m = pairContactStep.get(a);
  if (!m) { m = new Map(); pairContactStep.set(a, m); }
  const gap = (substepId - (m.get(b) ?? -999)) / 60;
  m.set(b, substepId);
  return gap;
}
function stepTraffic(dt: number, throttle = 0) {
  updateTrafficRespawns(dt);
  for (const t of traffic) {
    if (!t.driver) continue;
    const p0 = trafficPoseKnocked(t);
    const ahead = (v.x - p0.x) * Math.sin(p0.heading) + (v.z - p0.z) * Math.cos(p0.heading);
    const lat = Math.abs((v.x - p0.x) * Math.cos(p0.heading) - (v.z - p0.z) * Math.sin(p0.heading));
    // Drive17 braking anticipation (sim/collision.ts): lookahead =
    // stopping distance at current speed + margin (was fixed 18-20m,
    // shorter than a launched gaadi's stopping distance, so it
    // chained into the parked fleet), sqrt comfort profile, decel
    // cap grading to an emergency tier only when required. Lateral
    // gates unchanged: off-path gaadis/people never brake traffic.
    // hardBrake = braking actually demanded; it survives the knock
    // roll-on below (drive9: shoved car must not drive back into
    // whoever it is braking for).
    const look = trafficLookahead(t.speed, 20);
    let target = t.cruise, brakeCap = TRAFFIC_BRAKE_SERVICE, hardBrake = false;
    // Drive18 emergency swerve candidate: worst (largest desired
    // lateral velocity) obstacle braking alone cannot avoid.
    // latSigned + = obstacle to the left; clearance/contactDist are
    // centre-distance geometry for trafficSwerveVel.
    let swerveVel = 0;
    const brakeFor = (dist: number, gap: number, follow = 0,
                      latSigned = 0, clearance = 0, contactDist = 0) => {
      if (!(dist > 0) || dist > gap + look) return false;
      target = Math.min(target, trafficBrakeTarget(t.cruise, dist, gap, follow));
      brakeCap = Math.max(brakeCap, trafficBrakeDecel(t.speed, dist, gap, follow));
      if (target < t.speed - .01) hardBrake = true;
      if (clearance > 0) {
        const sv = trafficSwerveVel(t.speed, dist, contactDist,
          latSigned, clearance, follow);
        if (Math.abs(sv) > Math.abs(swerveVel)) swerveVel = sv;
      }
      return true;
    };
    const latS = (v.x - p0.x) * Math.cos(p0.heading) - (v.z - p0.z) * Math.sin(p0.heading);
    const playerAhead = lat < 3.2 && brakeFor(ahead, 7, 0, latS,
      FOOTPRINT[t.id].r + FOOTPRINT[v.id].r + .25,
      FOOTPRINT[t.id].half + FOOTPRINT[t.id].r + FOOTPRINT[v.id].half + FOOTPRINT[v.id].r);
    for (const o of traffic) { if (o === t || !o.driver) continue; const q = trafficPoseKnocked(o);
      const oa = (q.x - p0.x) * Math.sin(p0.heading) + (q.z - p0.z) * Math.cos(p0.heading);
      const olS = (q.x - p0.x) * Math.cos(p0.heading) - (q.z - p0.z) * Math.sin(p0.heading);
      if (Math.abs(olS) < 3) brakeFor(oa, 6, Math.max(0, o.speed), olS,
        FOOTPRINT[t.id].r + FOOTPRINT[o.id].r + .25,
        FOOTPRINT[t.id].half + FOOTPRINT[t.id].r + FOOTPRINT[o.id].half + FOOTPRINT[o.id].r); }
    // Drive8: brake for parked vehicles and for the hero on foot in the
    // lane (was: drove straight through both — only player-in-vehicle
    // was braked for).
    const tfx0 = Math.sin(p0.heading), tfz0 = Math.cos(p0.heading);
    for (const pk of parked) {
      const pa = (pk.x - p0.x) * tfx0 + (pk.z - p0.z) * tfz0;
      const pl = Math.abs((pk.x - p0.x) * tfz0 - (pk.z - p0.z) * tfx0);
      const gap = footprintFollowGap(FOOTPRINT[t.id], FOOTPRINT[pk.id]); // Drive13: radii included, stop 0.9m clear (was inside contact)
      // Drive17: also see the parked gaadi around a bend at true arc
      // distance along the lane (projection + lateral gate alone hid
      // it until 17-26m of arc); arcLat is its distance from the lane
      // point at its own ellipse angle; 2.6m gate (opposite lane is
      // 3.4m from the lane point and must not brake traffic, road
      // centre 1.7m and in-lane ~0 still count, projection above
      // keeps the old 3.2m close-range catch).
      const ap = Math.atan2(pk.x / LOOP.a, pk.z / LOOP.b);
      const arc = ellipseArcAhead(t.a, ap, LOOP.a, LOOP.b);
      const lane = trafficPose({ a: ap });
      const arcLat = Math.hypot(pk.x - lane.x, pk.z - lane.z);
      let dist = Infinity;
      if (pa > 0 && pl < 3.2) dist = Math.min(dist, pa);
      if (arcLat < 2.6) dist = Math.min(dist, arc);
      if (dist < Infinity)
        brakeFor(dist, gap, Math.max(0, pk.vx * tfx0 + pk.vz * tfz0),
          (pk.x - p0.x) * tfz0 - (pk.z - p0.z) * tfx0,
          FOOTPRINT[t.id].r + FOOTPRINT[pk.id].r + .25, gap - .9);
    }
    if (onFoot && lat < 2.4) brakeFor(ahead, personFollowGap(FOOTPRINT[t.id]), 0, latS,
      FOOTPRINT[t.id].r + .6, FOOTPRINT[t.id].half + FOOTPRINT[t.id].r + .35);
    // Drive13: traffic brakes for villagers in the lane too (was ghosting through).
    for (const n of npcs) {
      const na = (n.x - p0.x) * tfx0 + (n.z - p0.z) * tfz0;
      const nlS = (n.x - p0.x) * tfz0 - (n.z - p0.z) * tfx0;
      if (Math.abs(nlS) < 2.4) brakeFor(na, personFollowGap(FOOTPRINT[t.id]), 0, nlS,
        FOOTPRINT[t.id].r + .6, FOOTPRINT[t.id].half + FOOTPRINT[t.id].r + .35);
    }
    // Brake lights: dim tail-light at cruise, bright when braking
    // (incl. launched overspeed bleeding down to target).
    t.brakeMat.emissiveIntensity = target < t.cruise - .5 || t.speed > target + .5 || t.knockT > 0 ? 3.2 : .35;
    if (t.knockT > 0) { t.knockT -= dt; if (!hardBrake && !playerAhead) target = Math.max(target, Math.min(t.cruise, t.speed)); } // shoved car rolls on, unless braking for player/parked/hero
    t.speed += Math.max(-brakeCap * dt, Math.min(1.6 * dt, target - t.speed));
    t.speed = Math.max(-8, Math.min(42, t.speed)); // drive16 knock overspeed bounds (see applyTrafficImpulse)
    if (t.hitCd > 0) t.hitCd -= dt;
    // Drive18 emergency swerve (trafficSwerveVel): drive knock
    // lateral velocity toward the demand at <=7 m/s^2, nose yawing
    // into it; full braking kept. Lane spring (kx decay below)
    // recovers the gaadi once the obstacle is passed/stopped for.
    if (swerveVel !== 0) {
      const lx = Math.cos(p0.heading), lz = -Math.sin(p0.heading);
      const kvLat = t.kvx * lx + t.kvz * lz;
      const dKv = Math.max(-7 * dt, Math.min(7 * dt, swerveVel - kvLat));
      t.kvx += lx * dKv; t.kvz += lz * dKv;
      t.yawVel += Math.sign(swerveVel) * .6 * dt;
    }
    t.a += t.speed * dt / p0.arc;
    // Knock physics: shoved velocity decays by tyre grip, offset springs
    // back to lane, spin settles — driver recovers, not teleport-reset.
    t.kx += t.kvx * dt; t.kz += t.kvz * dt;
    const kvMag = Math.hypot(t.kvx, t.kvz); // Drive22 knock decel capped kinetic-mu (was 21.6m/s2)
    const kDamp = kvMag > .01 ? Math.max(Math.exp(-dt * 2.4), 1 - 7.2 * dt / kvMag) : 1;
    t.kvx *= kDamp; t.kvz *= kDamp;
    t.kx *= Math.exp(-dt * .55); t.kz *= Math.exp(-dt * .55);
    t.yawOff += t.yawVel * dt; t.yawVel *= Math.exp(-dt * 2.0); // Drive22 struck spin not erased
    t.yawOff *= Math.exp(-dt * .45);
    const pBase = trafficPose(t);
    let p = { x: pBase.x + t.kx, z: pBase.z + t.kz, heading: pBase.heading + t.yawOff, arc: pBase.arc };
    { // Drive7: shoved traffic stops at houses/trees, never through them
      const rw = resolveBodyWorld(p.x, p.z, p.heading, t.id, t.speed * Math.sin(p.heading) + t.kvx, t.speed * Math.cos(p.heading) + t.kvz, dt);
      if (rw.scrubDv > 0) { // Drive69 lane10: pay prop/rock scrub
        const tvx = t.speed * Math.sin(p.heading) + t.kvx;
        const tvz = t.speed * Math.cos(p.heading) + t.kvz;
        const tm = Math.hypot(tvx, tvz);
        if (tm > 0) {
          const dv = Math.min(rw.scrubDv, tm);
          const dvx = -tvx / tm * dv, dvz = -tvz / tm * dv;
          const fwdDv = dvx * Math.sin(p.heading) + dvz * Math.cos(p.heading);
          t.speed += fwdDv;
          t.kvx += dvx - fwdDv * Math.sin(p.heading);
          t.kvz += dvz - fwdDv * Math.cos(p.heading);
        }
      }
      if (rw.hit) {
        t.kx += rw.x - p.x; t.kz += rw.z - p.z; p.x = rw.x; p.z = rw.z;
        // Drive87: answer every distinct wall normal (corner hit
        // kept velocity into the second wall); knock velocity
        // crumples (wallRestitution), never ball-bounces.
        for (const h of rw.hits) {
          const kvInto = t.kvx * h.nx + t.kvz * h.nz;
          if (kvInto < 0) { const k = 1 + wallRestitution(-kvInto);
            t.kvx -= kvInto * k * h.nx; t.kvz -= kvInto * k * h.nz; }
          const fwdInto = -(Math.sin(p.heading) * h.nx + Math.cos(p.heading) * h.nz);
          if (fwdInto > .3) t.speed *= Math.max(.15, 1 - fwdInto * .8);
        }
        t.yawVel *= .4;
      }
    }
    // Drive9 traffic↔parked MOMENTUM (was mass-blind instant stop:
    // t.speed killed to the parked car's forward component, so a
    // truck sideswiping a parked cycle stopped dead). Impulse +
    // scrape via collision.ts, separation split by inverse mass
    // (parked share scaled by closing so creep cannot bulldoze it).
    for (const pk of parked) {
      const c = footprintContact(p.x, p.z, p.heading, t.id, pk.x, pk.z, pk.heading, pk.id);
      if (!c) continue;
      const tv = trafficVel(t, p);
      const tfp = FOOTPRINT[t.id], pfp = FOOTPRINT[pk.id];
      const bodyT = { x: p.x, z: p.z, heading: p.heading, vx: tv.vx, vz: tv.vz,
        mass: MASS[t.id], yawVel: t.yawVel, halfLen: tfp.half + tfp.r };
      const bodyP = { x: pk.x, z: pk.z, heading: pk.heading, vx: pk.vx, vz: pk.vz,
        mass: MASS[pk.id], yawVel: pk.yawVel, halfLen: pfp.half + pfp.r };
      // contact normal c points parked->traffic; A=traffic so A->B = -c
      const hit = vehicleImpact(bodyT, bodyP, c.cx, c.cz, -c.nx, -c.nz);
      const closing = Math.max(0, -((tv.vx - pk.vx) * c.nx + (tv.vz - pk.vz) * c.nz));
      const pkGap = pairContactGap(t, pk); // Drive87 stamp every contact substep
      const pkShare = separationShare(MASS[t.id], MASS[pk.id], closing, 0, 0); // drive18
      const tShare = 1 - pkShare;
      t.kx += c.nx * c.pen * tShare; t.kz += c.nz * c.pen * tShare;
      p.x += c.nx * c.pen * tShare; p.z += c.nz * c.pen * tShare;
      pk.x -= c.nx * c.pen * pkShare; pk.z -= c.nz * c.pen * pkShare;
      if (hit && hit.normalSpeed > .35
          && freshImpact(pkGap, hit.normalSpeed)) { // Drive87 no re-crash
        applyTrafficImpulse(t, p.heading, hit.dvx, hit.dvz, hit.yawKick);
        pk.vx += hit.ovx; pk.vz += hit.ovz;
        pk.yawVel += Math.max(-.85, Math.min(.85, hit.oYawKick));
        { const sp = crashSpatial(v.x, v.z, v.heading, c.cx, c.cz); // Drive91 non-player crash spatialised (was dist0/pan0 full at ear)
          audio.crash(crashStrength(hit.normalSpeed, MASS[t.id], MASS[pk.id]), sp.dist, sp.pan); } // Drive93 impulse loudness
        t.knockT = Math.max(t.knockT, .8);
      } else {
        const sc = scrapeFriction(bodyT, bodyP, c.cx, c.cz, -c.nx, -c.nz, c.pen, dt);
        if (sc) {
          applyTrafficImpulse(t, p.heading, sc.dvx, sc.dvz, sc.yawKick);
          pk.vx += sc.ovx; pk.vz += sc.ovz;
          pk.yawVel += Math.max(-.85, Math.min(.85, sc.oYawKick));
          { const sp = crashSpatial(v.x, v.z, v.heading, c.cx, c.cz); audio.scrape(sc.intensity, sp.dist, sp.pan); } // Drive91
        }
        // Drive15: traffic creep-pushes parked instead of grinding.
        const pu = sustainedPush(bodyT, bodyP, c.cx, c.cz, -c.nx, -c.nz, dt,
          Math.max(0, Math.min(1, closing / 2)) * .7);
        if (pu) {
          applyTrafficImpulse(t, p.heading, pu.dvx, pu.dvz, pu.yawKick);
          pk.vx += pu.ovx; pk.vz += pu.ovz;
          pk.yawVel += Math.max(-.85, Math.min(.85, pu.oYawKick));
        }
      }
      t.brakeMat.emissiveIntensity = 3.2;
    }
    const ep = entityPose(t, t.id, p.x, p.z, p.heading, t.speed, undefined, dt);
    t.mesh.position.set(p.x, ep.pose.heave, p.z);
    t.mesh.rotation.order = 'YXZ'; t.mesh.rotation.y = p.heading;
    t.mesh.rotation.x = ep.pose.pitch; t.mesh.rotation.z = ep.pose.roll;
    poseWheels(t.mesh, ep.pose.wheels, ep.pose.loads, t.id, t.speed, ep.yaw, dt);
    // Drive6 momentum collision (was: any touch halved player speed =
    // hitting a wall). Footprint circles find contact; impulse math in
    // sim/collision.ts decides speed loss by mass/angle/closing speed,
    // pushes+spins the traffic car, deflects the player with slide.
    if (!onFoot) {
      const pf = FOOTPRINT[v.id], tf = FOOTPRINT[t.id];
      const contact = footprintContact(v.x, v.z, v.heading, v.id, p.x, p.z, p.heading, t.id);
      if (contact) {
        const pv = v.velocity();
        const tv = trafficVel(t, p), tvx = tv.vx, tvz = tv.vz; // drive9: incl. knock/spring velocity
        const bodyP = { x: v.x, z: v.z, heading: v.heading, vx: pv.vx, vz: pv.vz, mass: MASS[v.id], yawVel: v.yawRate, halfLen: pf.half + pf.r };
        const bodyT = { x: p.x, z: p.z, heading: p.heading, vx: tvx, vz: tvz, mass: MASS[t.id], yawVel: t.yawVel, halfLen: tf.half + tf.r };
        // Drive9 true contact normal (contact.n points traffic->player)
        const hit = vehicleImpact(bodyP, bodyT, contact.cx, contact.cz, -contact.nx, -contact.nz);
        // Separate penetration every substep (drive18 separationShare:
        // full boosted inverse-mass share at closing>=.4, creep scaled
        // by driveInto so separation alone cannot bulldoze).
        const closing = Math.max(0, -((pv.vx - tvx) * contact.nx + (pv.vz - tvz) * contact.nz));
        const driveInto = Math.max(0, Math.min(1,
          (Math.sin(v.heading) * -contact.nx + Math.cos(v.heading) * -contact.nz) * Math.sign(throttle)));
        const tShare = separationShare(MASS[v.id], MASS[t.id], closing, driveInto, .5);
        const pShare = 1 - tShare;
        const contactGap = (substepId - t.contactStep) / 60; // drive18 freshImpact
        t.contactStep = substepId;
        // Drive15: no grind-pin vs movable traffic either; push load below.
        v.x += contact.nx * contact.pen * pShare; v.z += contact.nz * contact.pen * pShare;
        prev.x += contact.nx * contact.pen * pShare; prev.z += contact.nz * contact.pen * pShare;
        t.kx -= contact.nx * contact.pen * tShare; t.kz -= contact.nz * contact.pen * tShare;
        if (hit && t.hitCd <= 0 && hit.normalSpeed > .35
            && freshImpact(contactGap, hit.normalSpeed)) {
          t.hitCd = .4; // Drive7: one impulse per impact, not 109 grinding renewals
          v.applyImpact(hit.dvx, hit.dvz, hit.yawKick);
          applyTrafficImpulse(t, p.heading, hit.ovx, hit.ovz, hit.oYawKick);
          t.knockT = Math.max(t.knockT, Math.min(2.2, .6 + hit.normalSpeed * .2));
          audio.crash(crashStrength(hit.normalSpeed, MASS[v.id], MASS[t.id]), 0, // Drive91 pan; Drive93 impulse loudness
            crashSpatial(v.x, v.z, v.heading, contact.cx, contact.cz).pan);
          onImpact(Math.min(1, hit.normalSpeed / 9), contact.cx, contact.cz); // drive10 trauma+debris
          if (msgT <= 0 && hit.normalSpeed > 1.2)
            say(hit.glancing > .7 ? 'Scrape! Sambhal ke' : 'Thok! Mind the traffic');
        } else {
          // Drive9 sustained scrape: parallel sideswipe (vn<=0) used to
          // cost nothing. Tangential drag + scrape audio + shor.
          const sc = scrapeFriction(bodyP, bodyT, contact.cx, contact.cz,
            -contact.nx, -contact.nz, contact.pen, dt);
          if (sc) {
            v.applyImpact(sc.dvx, sc.dvz, sc.yawKick);
            applyTrafficImpulse(t, p.heading, sc.ovx, sc.ovz, sc.oYawKick);
            audio.scrape(sc.intensity, 0, crashSpatial(v.x, v.z, v.heading, contact.cx, contact.cz).pan); // Drive91 contact-side pan
            shor = Math.min(100, shor + sc.intensity * dt * 8 * (carrying && parcelKind === 'fragile' ? 2 : 1)); // nazuk
            if (rep.lastCause !== 'gaadi ragad di' || simT - rep.lastCauseAt > 10) rep.note('gaadi ragad di', simT, 0); // w11: silent scrape Shor gets a cause
          }
          // Drive15 creep push vs traffic (driver braking: .6 drive).
          const pu = sustainedPush(bodyP, bodyT, contact.cx, contact.cz,
            -contact.nx, -contact.nz, dt, driveInto * .6);
          if (pu) {
            v.applyImpact(pu.dvx, pu.dvz, pu.yawKick);
            applyTrafficImpulse(t, p.heading, pu.ovx, pu.ovz, pu.oYawKick);
          }
        }
      }
    }
  }
  // Drive9 traffic↔traffic MOMENTUM (was 50/50 separation + front car
  // slowed to rear car's speed). Impulse/scrape with true normal and
  // total velocities; separation split by inverse mass.
  for (let i = 0; i < traffic.length; i++) for (let j = i + 1; j < traffic.length; j++) {
    const a = traffic[i], b = traffic[j];
    if (!a.driver || !b.driver) continue;
    const pa = trafficPoseKnocked(a), pb = trafficPoseKnocked(b);
    const c = footprintContact(pa.x, pa.z, pa.heading, a.id, pb.x, pb.z, pb.heading, b.id);
    if (!c) continue;
    const va = trafficVel(a, pa), vb = trafficVel(b, pb);
    const afp = FOOTPRINT[a.id], bfp = FOOTPRINT[b.id];
    const bodyA = { x: pa.x, z: pa.z, heading: pa.heading, vx: va.vx, vz: va.vz,
      mass: MASS[a.id], yawVel: a.yawVel, halfLen: afp.half + afp.r };
    const bodyB = { x: pb.x, z: pb.z, heading: pb.heading, vx: vb.vx, vz: vb.vz,
      mass: MASS[b.id], yawVel: b.yawVel, halfLen: bfp.half + bfp.r };
    const hit = vehicleImpact(bodyA, bodyB, c.cx, c.cz, -c.nx, -c.nz);
    const ttGap = pairContactGap(a, b); // Drive87
    const total = MASS[a.id] + MASS[b.id];
    const aShare = MASS[b.id] / total, bShare = MASS[a.id] / total; // inverse-mass
    a.kx += c.nx * c.pen * aShare; a.kz += c.nz * c.pen * aShare;
    b.kx -= c.nx * c.pen * bShare; b.kz -= c.nz * c.pen * bShare;
    if (hit && hit.normalSpeed > .35 && freshImpact(ttGap, hit.normalSpeed)) {
      applyTrafficImpulse(a, pa.heading, hit.dvx, hit.dvz, hit.yawKick);
      applyTrafficImpulse(b, pb.heading, hit.ovx, hit.ovz, hit.oYawKick);
      a.knockT = Math.max(a.knockT, .8); b.knockT = Math.max(b.knockT, .8);
      { const sp = crashSpatial(v.x, v.z, v.heading, c.cx, c.cz); // Drive91 non-player crash spatialised (was dist0/pan0 full at ear)
        audio.crash(crashStrength(hit.normalSpeed, MASS[a.id], MASS[b.id]), sp.dist, sp.pan); } // Drive93 impulse loudness
    } else {
      const sc = scrapeFriction(bodyA, bodyB, c.cx, c.cz, -c.nx, -c.nz, c.pen, dt);
      if (sc) {
        applyTrafficImpulse(a, pa.heading, sc.dvx, sc.dvz, sc.yawKick);
        applyTrafficImpulse(b, pb.heading, sc.ovx, sc.ovz, sc.oYawKick);
        { const sp = crashSpatial(v.x, v.z, v.heading, c.cx, c.cz); audio.scrape(sc.intensity, sp.dist, sp.pan); } // Drive91
      }
    }
    a.brakeMat.emissiveIntensity = 3.2; b.brakeMat.emissiveIntensity = 3.2;
  }
  if (onFoot) pushHeroOutOfVehicles();
  resolveWorld(dt, 0, throttle); // a traffic bump must not shove the player into a house
}

// Drive7: parked/bailed vehicles roll with drag, collide with the
// world and with the player (momentum both ways) — no frozen ghosts.
const parkedHitCd = new WeakMap<object, number>();
const parkedContactStep = new WeakMap<object, number>(); // drive18 freshImpact
// Drive8 parked body pose: pitch/roll spring state (was frozen flat).
const parkedPose = new WeakMap<object, { pitch: number; roll: number; pv: number; rv: number; prevFwd: number }>();
function stepParked(dt: number, throttle = 0) {
  for (const p of parked) {
    const sp = Math.hypot(p.vx, p.vz);
    if (sp > .01) {
      // Drive9 anisotropic friction, Drive15 forward decel
      // 2.6+.6v -> 1.5+.55v: 2.6 was handbrake-locked, so a creep
      // bumper push could never roll a parked gaadi (0.03m/3s).
      // Shoved roll: 32kmh launch ~9m (was 6.9), 17kmh ~3.6m.
      // Sideways still resisted hard (7m/s^2, stops in 1-2m).
      const pfx = Math.sin(p.heading), pfz = Math.cos(p.heading);
      let fwd = p.vx * pfx + p.vz * pfz;
      let lat = p.vx * pfz - p.vz * pfx;
      // Drive16 cap 4.6m/s^2 (~0.47g, locked-wheel slide): the
      // uncapped 1.5+.55v was 15m/s^2 at a 92km/h launch, so a
      // parked gaadi hit at 170 braked like a wall and the player
      // re-ended it into a 170-substep convoy; a centre-hit cycle
      // at 100 took 8 impacts in 4s (probe 2026-12-20). Below
      // 5.6m/s the formula is unchanged (creep push, 17km/h shove
      // roll identical); above it the launched gaadi actually
      // rolls away (contact 170->75 substeps, cycle impacts 8->2).
      fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd),
        Math.min(1.5 + Math.abs(fwd) * .55, 4.6) * dt);
      // Drive17: lateral decel capped at kinetic-mu*g, surface-
      // graded (was uncapped 7+.6|lat|: 22m/s^2 at a 25m/s side
      // launch, parked gaadi acted as a wall — see collision.ts).
      lat -= Math.sign(lat) * Math.min(Math.abs(lat),
        parkedLateralDecel(lat, surfaceAt(p.x, p.z).grip) * dt);
      p.vx = fwd * pfx + lat * pfz;
      p.vz = fwd * pfz - lat * pfx;
      p.x += p.vx * dt; p.z += p.vz * dt;
    }
    // drive42 w05: pure spin (offset hit, centre ~stopped) froze
    // forever inside the sp>.01 gate — heading never integrated and
    // yawVel never decayed, so the next contact inherited a phantom
    // spin. Integrate/decay unconditionally.
    if (p.yawVel !== 0) { p.heading += p.yawVel * dt; p.yawVel *= Math.exp(-dt * 2.0);
      if (Math.abs(p.yawVel) < 1e-4) p.yawVel = 0; }
    // World resolve EVERY substep, even at zero velocity (drive8: a
    // zero-velocity overlap — spawn/shove residue — never resolved).
    const rw = resolveBodyWorld(p.x, p.z, p.heading, p.id, p.vx, p.vz, dt);
    if (rw.scrubDv > 0) { // Drive69 lane10: shoved body pays scrub
      const pm = Math.hypot(p.vx, p.vz);
      if (pm > 0) { const k = Math.max(0, pm - rw.scrubDv) / pm;
        p.vx *= k; p.vz *= k; }
    }
    if (rw.hit) {
      p.x = rw.x; p.z = rw.z;
      // Drive87: per-normal crumple restitution (was flat 1.08
      // bounce on the last normal only — 10 m/s wall hit
      // rebounded .8 m/s, corner second-wall velocity survived).
      for (const h of rw.hits) {
        const into = p.vx * h.nx + p.vz * h.nz;
        if (into < 0) { const k = 1 + wallRestitution(-into);
          p.vx -= into * k * h.nx; p.vz -= into * k * h.nz; }
      }
    }
    const fwdSp = p.vx * Math.sin(p.heading) + p.vz * Math.cos(p.heading);
    const ep = entityPose(p, p.id, p.x, p.z, p.heading, fwdSp, p.yawVel, dt);
    p.mesh.position.set(p.x, ep.pose.heave, p.z);
    p.mesh.rotation.order = 'YXZ';
    p.mesh.rotation.y = p.heading;
    p.mesh.rotation.x = ep.pose.pitch;
    p.mesh.rotation.z = ep.pose.roll;
    poseWheels(p.mesh, ep.pose.wheels, ep.pose.loads, p.id, fwdSp, p.yawVel, dt);
    const cd = (parkedHitCd.get(p) ?? 0) - dt;
    parkedHitCd.set(p, cd);
    // Drive8: separation runs every substep; the 0.4s cooldown gates
    // only the impulse (was gating both = 6.7m ghosting at 60km/h).
    if (!onFoot) {
      const pf = FOOTPRINT[v.id], tf = FOOTPRINT[p.id];
      const contact = footprintContact(v.x, v.z, v.heading, v.id, p.x, p.z, p.heading, p.id);
      if (contact) {
        const pv = v.velocity();
        const bodyP = { x: v.x, z: v.z, heading: v.heading, vx: pv.vx, vz: pv.vz, mass: MASS[v.id], yawVel: v.yawRate, halfLen: pf.half + pf.r };
        const bodyK = { x: p.x, z: p.z, heading: p.heading, vx: p.vx, vz: p.vz, mass: MASS[p.id], yawVel: p.yawVel, halfLen: tf.half + tf.r };
        const hit = vehicleImpact(bodyP, bodyK, contact.cx, contact.cz, -contact.nx, -contact.nz); // drive9 true normal
        const closing = Math.max(0, -((pv.vx - p.vx) * contact.nx + (pv.vz - p.vz) * contact.nz));
        // Drive18 separationShare (was inverse-mass*closing/1.5: at
        // sustained re-contact closing ~0.5 the parked gaadi took
        // 17% of push-out, player position pinned = dead-stop glue).
        // Drive15 creep floor drive*.85 kept inside the helper.
        const driveInto = Math.max(0, Math.min(1,
          (Math.sin(v.heading) * -contact.nx + Math.cos(v.heading) * -contact.nz) * Math.sign(throttle)));
        const pkShare = separationShare(MASS[v.id], MASS[p.id], closing, driveInto, .85);
        const pShare = 1 - pkShare;
        const contactGap = (substepId - (parkedContactStep.get(p) ?? -999)) / 60;
        parkedContactStep.set(p, substepId);
        v.x += contact.nx * contact.pen * pShare;
        v.z += contact.nz * contact.pen * pShare;
        prev.x += contact.nx * contact.pen * pShare;
        prev.z += contact.nz * contact.pen * pShare;
        p.x -= contact.nx * contact.pen * pkShare;
        p.z -= contact.nz * contact.pen * pkShare;
        // Drive15: no grind-pin vs a movable gaadi (pin is for
        // walls); sustainedPush below is the load that slows you.
        if (hit && cd <= 0 && hit.normalSpeed > .35
            && freshImpact(contactGap, hit.normalSpeed)) { // drive18: no re-crash in sustained contact
          parkedHitCd.set(p, .4);
          v.applyImpact(hit.dvx, hit.dvz, hit.yawKick);
          p.vx += hit.ovx; p.vz += hit.ovz;
          p.yawVel += Math.max(-.85, Math.min(.85, hit.oYawKick));
          audio.crash(crashStrength(hit.normalSpeed, MASS[v.id], MASS[p.id]), 0, // Drive91 pan; Drive93 impulse loudness
            crashSpatial(v.x, v.z, v.heading, contact.cx, contact.cz).pan);
          onImpact(Math.min(1, hit.normalSpeed / 9), contact.cx, contact.cz); // drive10 trauma+debris
          if (msgT <= 0 && hit.normalSpeed > 1.2) say('Thok! Parked gaadi hai!');
        } else {
          const sc = scrapeFriction(bodyP, bodyK, contact.cx, contact.cz,
            -contact.nx, -contact.nz, contact.pen, dt); // drive9 sideswipe drag
          if (sc) {
            v.applyImpact(sc.dvx, sc.dvz, sc.yawKick);
            p.vx += sc.ovx; p.vz += sc.ovz;
            p.yawVel += Math.max(-.85, Math.min(.85, sc.oYawKick));
            audio.scrape(sc.intensity, 0, crashSpatial(v.x, v.z, v.heading, contact.cx, contact.cz).pan); // Drive91 contact-side pan
            shor = Math.min(100, shor + sc.intensity * dt * 8 * (carrying && parcelKind === 'fragile' ? 2 : 1)); // nazuk
            if (rep.lastCause !== 'gaadi ragad di' || simT - rep.lastCauseAt > 10) rep.note('gaadi ragad di', simT, 0); // w11
          }
          // Drive15 creep push: engine force through the bumper
          // rolls the parked gaadi (also transfers sub-gate taps).
          const pu = sustainedPush(bodyP, bodyK, contact.cx, contact.cz,
            -contact.nx, -contact.nz, dt, driveInto);
          if (pu) {
            v.applyImpact(pu.dvx, pu.dvz, pu.yawKick);
            p.vx += pu.ovx; p.vz += pu.ovz;
            p.yawVel += Math.max(-.85, Math.min(.85, pu.oYawKick));
          }
        }
      }
    }
  }
  // Drive9 parked↔parked momentum + inverse-mass separation
  // (zero-velocity overlaps included), hero out of footprints.
  for (let i = 0; i < parked.length; i++) for (let j = i + 1; j < parked.length; j++) {
    const a = parked[i], b = parked[j];
    const c = footprintContact(a.x, a.z, a.heading, a.id, b.x, b.z, b.heading, b.id);
    if (!c) continue;
    const afp = FOOTPRINT[a.id], bfp = FOOTPRINT[b.id];
    const bodyA = { x: a.x, z: a.z, heading: a.heading, vx: a.vx, vz: a.vz,
      mass: MASS[a.id], yawVel: a.yawVel, halfLen: afp.half + afp.r };
    const bodyB = { x: b.x, z: b.z, heading: b.heading, vx: b.vx, vz: b.vz,
      mass: MASS[b.id], yawVel: b.yawVel, halfLen: bfp.half + bfp.r };
    const hit = vehicleImpact(bodyA, bodyB, c.cx, c.cz, -c.nx, -c.nz);
    const ppGap = pairContactGap(a, b); // Drive87
    const total = MASS[a.id] + MASS[b.id];
    const aShare = MASS[b.id] / total, bShare = MASS[a.id] / total;
    a.x += c.nx * c.pen * aShare; a.z += c.nz * c.pen * aShare;
    b.x -= c.nx * c.pen * bShare; b.z -= c.nz * c.pen * bShare;
    if (hit && hit.normalSpeed > .35 && freshImpact(ppGap, hit.normalSpeed)) {
      a.vx += hit.dvx; a.vz += hit.dvz;
      a.yawVel += Math.max(-.85, Math.min(.85, hit.yawKick));
      b.vx += hit.ovx; b.vz += hit.ovz;
      b.yawVel += Math.max(-.85, Math.min(.85, hit.oYawKick));
      { const sp = crashSpatial(v.x, v.z, v.heading, c.cx, c.cz); // Drive91 non-player crash spatialised (was dist0/pan0 full at ear)
        audio.crash(crashStrength(hit.normalSpeed, MASS[a.id], MASS[b.id]), sp.dist, sp.pan); } // Drive93 impulse loudness
    } else {
      const sc = scrapeFriction(bodyA, bodyB, c.cx, c.cz, -c.nx, -c.nz, c.pen, dt);
      if (sc) {
        a.vx += sc.dvx; a.vz += sc.dvz; b.vx += sc.ovx; b.vz += sc.ovz;
        { const sp = crashSpatial(v.x, v.z, v.heading, c.cx, c.cz); audio.scrape(sc.intensity, sp.dist, sp.pan); } // Drive91
      }
    }
  }
  if (onFoot) pushHeroOutOfVehicles();
}
// ---- Drive28 B26 (Lead L4 §W4.5): push / tow / abandon / wading ----
// Model in sim/recovery.ts (pure, tested); this block is wiring only.
// Drive29: depth truth is WATER_DATUM in world/height.ts (canal
// .65m, ford .22m, johad 1.00m) via waterDepthAt/mudDepthAt — the
// stale 1.17m johad figure and B26 fallback are gone.
function depthAt(x: number, z: number): number { return waterDepthAt(x, z); }
function mudAt(x: number, z: number): number { return mudDepthAt(x, z); }
// B24+B25: per-vehicle water model + stall machine, reset on switch.
let waterModel = new WaterModel(v.id);
let stallMachine = new StallMachine(v.id);
let stallRpmScale = 1, stallRpmId: VehicleId | null = null; // Drive42 w17 audio feed
let waterLoadScale = [1, 1, 1, 1];
let stallPrompt = '';
function stepWaterStall(dt: number, throttle: number, steer: number): number {
  if (waterModel.id !== v.id) { waterModel = new WaterModel(v.id); stallMachine = new StallMachine(v.id);
    waterGripScale = [1, 1, 1, 1]; waterPose = { sink: 0, list: 0, pitch: 0 };
    (v as any).extDriveScale = 1; (v as any).extYawAccel = 0; }
  const spec = SPECS[v.id];
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
  const lx = Math.cos(v.heading), lz = -Math.sin(v.heading);
  // Drive32 w10: sample at the real patches (axleF/axleR, same as
  // updateSurface/suspension) — was +-wheelbase/2, up to 33cm off
  // the tyre on pickup/truck, so a corner on the clay edge read
  // the wrong bed. vy feeds lateral water drag (was never passed).
  const offs: [number, number][] = [ // FL FR RL RR
    [spec.axleF, spec.track / 2], [spec.axleF, -spec.track / 2],
    [spec.axleR, spec.track / 2], [spec.axleR, -spec.track / 2]];
  const samples = offs.map(([a, b]) => {
    const x = v.x + fx * a + lx * b, z = v.z + fz * a + lz * b;
    return { water: waterDepthAt(x, z), mud: mudDepthAt(x, z) };
  });
  const out = waterModel.step(dt, { vx: v.speed, vy: (v as any).vy ?? 0,
    drive: throttle, steer,
    wheelLongSlip: (v as any).wheelLongSlip ?? [0, 0, 0, 0], samples });
  waterLoadScale = out.loadScale;
  waterGripScale = out.gripScale;
  waterPose = { sink: out.sinkHeave, list: out.listRad, pitch: out.pitchRad };
  (v as any).extDriveScale = out.driveScale; // open-diff cap
  (v as any).extYawAccel = out.yawAccel; // sunk-side pull
  waterFx = { spray: out.spray, sub: out.subDepth,
    mud: samples.map(s2 => s2.mud), sink: out.sinkage,
    sinkTyre: out.sinkTyre, bow: out.bowRise };
  const st = stallMachine.update(dt, {
    depthAtIntake: out.intakeDepth, waterDepth: depthAt(v.x, v.z),
    sinkage: out.sinkage, bellyGrounded: out.bellyK > .5,
    mudDepth: mudAt(v.x, v.z), speed: v.speed, throttle, steer,
    externalRecovery: pushing || !!towRef });
  stallRpmScale = st.rpmScale; stallRpmId = v.id; // w17: engine dies audibly too
  audio.onStallEvents(st.events, v.id); // Drive51 w07 restored (w04 patch had dropped it)
  waterModel.sinkage = Math.max(0, waterModel.sinkage - st.reliefRate * dt);
  if (st.prompt && st.prompt !== stallPrompt) say(st.prompt, true);
  stallPrompt = st.prompt ?? '';
  // Hydro drag + mud suction as a velocity bleed (never reverses
  // the gaadi by itself: hill-hold clamp at zero crossing).
  const bleed = (out.dragAccel + out.suctionAccel) * dt;
  // Drive42 w06: bleed is pure resistance (hydro drag + Coulomb
  // suction) — it must never reverse the gaadi. The old
  // |throttle|>.05 exception let suction (signed against drive
  // intent at vx~0) push a bogged vehicle backwards under forward
  // throttle (~1.4 m creep in 20 s, probe2). Clamp at zero:
  // breakaway is then drive-vs-suction inside Vehicle.step —
  // if drive wins it creeps forward, if not it stays stuck.
  if (Math.sign(v.speed + bleed) === Math.sign(v.speed))
    v.speed += bleed; else v.speed = 0;
  // Lateral water drag bleeds slide (never reverses it by itself).
  const vyNow = (v as any).vy ?? 0, latBleed = out.latDragAccel * dt;
  if (vyNow !== 0 && Math.sign(vyNow + latBleed) === Math.sign(vyNow))
    (v as any).vy = vyNow + latBleed; else if (vyNow !== 0) (v as any).vy = 0;
  (window as any).__water = { sinkage: +out.sinkage.toFixed(3),
    sinkTyre: out.sinkTyre.map(x => +x.toFixed(3)),
    gripScale: out.gripScale.map(x => +x.toFixed(2)),
    driveScale: +out.driveScale.toFixed(2),
    yawAccel: +out.yawAccel.toFixed(3),
    bellyK: +out.bellyK.toFixed(2), bogged: out.bogged,
    intakeDepth: +out.intakeDepth.toFixed(3), stall: st.state };
  return st.driveScale;
}
let heroWet = 0, pushing = false, pushMsgCd = 0;
let towRef: typeof parked[number] | null = null, towPrevDist = 0;
let towEndSign = 1; // +1 rope on nose, -1 rope on rear (Drive56 w01)
let abandonedRef: typeof parked[number] | null = null;
let abandonFailed = false, abandonSaid = false;
let helperNpc: Npc | null = null, helperPaid = false;
{ // B26 abandon restore: the gaadi is where the save left it (parked
  // fleet already restored above); re-mark it, never respawn/reset.
  const ab = savedMission?.abandoned;
  if (ab && isFinite(ab.x) && isFinite(ab.z)) {
    const p = parked.filter(q => q.id === ab.id)
      .sort((a, b) => Math.hypot(a.x - ab.x, a.z - ab.z)
        - Math.hypot(b.x - ab.x, b.z - ab.z))[0];
    if (p && Math.hypot(p.x - ab.x, p.z - ab.z) < 3) abandonedRef = p;
  }
}
function noteAbandon(p: typeof parked[number]) {
  if (depthAt(p.x, p.z) <= 0.15) return;
  abandonedRef = p; abandonFailed = false; abandonSaid = false;
  say(p.id + ' paani mein khadi hai — Q dabake dhakka do, ya tractor se R rassi bandho. Chhod ke gaye toh parcel gaya!', true);
}
function pushCandidate() {
  if (!onFoot) return null;
  let best: typeof parked[number] | null = null, bd = 1.2;
  for (const p of parked) {
    if (Math.hypot(p.vx, p.vz) > 2) continue; // rolling gaadi: no push
    const d = footprintSurfaceDist(v.x, v.z, p.x, p.z, p.heading, p.id);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
const ropeGeo = new THREE.BufferGeometry();
ropeGeo.setAttribute('position',
  new THREE.BufferAttribute(new Float32Array(16 * 3), 3));
const ropeLine = new THREE.Line(ropeGeo,
  new THREE.LineBasicMaterial({ color: 0x8a6d3b }));
ropeLine.visible = false; ropeLine.frustumCulled = false;
scene.add(ropeLine); // +1 draw, only while towing
function detachTow(why: string) {
  if (!towRef) return;
  towRef = null; towEndSign = 1; ropeLine.visible = false; say(why);
}
function tryTow() {
  if (dlg || entry) return;
  if (towRef) { detachTow('Rassi khol di — gaadi azaad'); return; }
  if (onFoot) { say('Rassi tractor se bandhegi — tractor mein baith ke paas aao, phir ' + (COARSE ? '🪢' : 'R')); return; } // Drive64 lane15
  if (v.id !== 'tractor') { say('Sirf tractor rassi kheench sakta hai — ' + v.id + ' se nahi'); return; }
  // Drive44 w06: attach range was centre-to-centre <9 m, but the
  // rope runs hitch-to-tow-point — nosed across the canal with
  // the tractor on the near bank that distance already exceeds
  // ROPE_LEN+snap at centre 8-9 m, so the rope "snapped" on
  // frame 1 and the prompt blamed the player's jerk. Refuse
  // geometry that cannot work and say what to do instead.
  // Drive56 w01: the tow point was ALWAYS the nose, so a tractor
  // that reached the near (rear) end of a canal-bogged gaadi —
  // the end actually facing the bank it came from — was refused
  // as "rassi chhoti" or pulled the rope through the body.
  // towAttach (Drive32 w79, tested, never wired) picks the
  // nearer end; candidates rank by that hitch-to-end distance,
  // not centre distance. 'too-close' still attaches: a slack
  // rope taken up gently is the taught move, not a snap.
  const hx = v.x - Math.sin(v.heading) * 1.8,
    hz = v.z - Math.cos(v.heading) * 1.8;
  let best: typeof parked[number] | null = null, bd = Infinity;
  let bestEnd: 'front' | 'rear' = 'front';
  for (const p of parked) {
    if (Math.hypot(p.x - v.x, p.z - v.z) >= 9) continue;
    const a = towAttach({ x: hx, z: hz }, { x: p.x, z: p.z,
      heading: p.heading,
      halfLen: FOOTPRINT[p.id].half + FOOTPRINT[p.id].r * 0.5 });
    if (a.dist < bd) { bd = a.dist; best = p; bestEnd = a.end; }
  }
  if (!best) { say('Rassi ke liye koi gaadi paas nahi — bogged gaadi ke 9m andar aao'); return; }
  if (bd > ROPE_LEN + 0.8) {
    say('Rassi chhoti padegi — tractor aur paas lao, phir ' + (COARSE ? '🪢' : 'R') + ' dabao'); // Drive64 lane15
    return;
  }
  towRef = best; towPrevDist = bd;
  towEndSign = bestEnd === 'front' ? 1 : -1;
  ropeLine.visible = true;
  say('Rassi bandh gayi ' + best.id + ' se'
    + (bestEnd === 'rear' ? ' (peeche se — gaadi ulta kheenchegi)' : '')
    + ' — dheere kheecho, jhatka diya toh toot jayegi! ' + (COARSE ? '🪢 = kholo' : 'R = kholo'), true);
}
function recoveryPrompt(): string {
  if (dlg) return '';
  if (towRef) return '🚜 Rassi bandhi hai ' + towRef.id + ' se — dheere kheecho · ' + (COARSE ? '🪢 kholo' : 'R kholo')
    // Drive43 w07: at true bank grade nothing heavy tows straight
    // up the canal bank — teach the pull direction, not just care.
    + (depthAt(towRef.x, towRef.z) > 0.15
      && Math.abs(canalOff(towRef.x, towRef.z)) <= 3.4
      ? '\nNahar ke saath-saath / tedha kheecho — seedha kinara nahi chadhegi' : '');
  if (onFoot) {
    const p = pushCandidate();
    if (p) {
      // Drive43 w07: direction-blind push prompt read as
      // unrecoverable for auto nosed across the canal (push rolls
      // along heading, straight at the 59% bank). Teach along-
      // channel; stepRecovery swings the nose to make it true.
      const dir = pushDirectionLine({ x: p.x, heading: p.heading,
        depthM: depthAt(p.x, p.z), mudM: mudAt(p.x, p.z),
        canalOffM: canalOff(p.x, p.z),
        id: p.id, needsHelper: p.id === 'auto' });
      return 'Q dabaye rakho — ' + p.id + ' ko dhakka do'
        + (dir ? '\n' + dir
          : depthAt(p.x, p.z) > 0.15 ? ' (paani se bahar)' : '');
    }
    if (abandonedRef) {
      const d = Math.round(Math.hypot(abandonedRef.x - v.x, abandonedRef.z - v.z));
      if (d > 10) return '🚜 ' + abandonedRef.id + ' wahi khadi hai — ' + d
        + 'm, tractor rassi (' + (COARSE ? '🪢' : 'R') + ') se niklegi';
    }
    if (depthAt(v.x, v.z) > 0.1) return '💧 Paani mein chal rahe ho — dheere, phislan hai';
  } else if (v.id === 'tractor') {
    for (const p of parked)
      if (Math.hypot(p.x - v.x, p.z - v.z) < 9 && depthAt(p.x, p.z) > 0.15)
        return (COARSE ? '🪢 dabao — ' : 'R — ') + p.id + ' se rassi bandho, kheench ke nikalo';
  }
  return '';
}
// Wet-kurta darkening: hero materials collected once (GLB may land
// late, so retry until found), colour scaled by heroWet, dries 60s.
let heroMats: { m: any; base: any }[] | null = null, wetShown = -1;
function updateWetVisual() {
  if (Math.abs(heroWet - wetShown) < 0.02) return;
  if (!heroMats || !heroMats.length) {
    heroMats = [];
    hero.group.traverse((o: any) => {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      // w07: wet = cloth/leather only. Was EVERY material incl.
      // brass, paper, stitching and the blob shadow — the whole
      // hero (face/pagdi/brass) darkened 38%, not just the kurta.
      for (const m of ms) if (m && m.color && m.color.isColor
          && /BalochHero|Leather/.test(m.name ?? '')
          && !heroMats!.some(e => e.m === m))
        heroMats!.push({ m, base: m.color.clone() });
    });
    if (!heroMats.length) return;
  }
  wetShown = heroWet;
  const k = 1 - 0.28 * heroWet; // w07 soaked cloth dark, atlas skin/pagdi share the material
  for (const { m, base } of heroMats) m.color.copy(base).multiplyScalar(k);
}
let splashAcc = 0;
function stepRecovery(dt: number) {
  if (pushMsgCd > 0) pushMsgCd -= dt;
  updateWetVisual();
  // Wading splash steps (dust pool reuse, grey-white = water).
  if (onFoot && depthAt(v.x, v.z) > 0.04 && Math.abs(v.speed) > 0.3) {
    splashAcc += dt * 6;
    while (splashAcc >= 1) { splashAcc -= 1;
      spawnDust(v.x, heightAt(v.x, v.z) + depthAt(v.x, v.z), v.z,
        -Math.sin(v.heading) * v.speed, -Math.cos(v.heading) * v.speed, 0.5, true); }
  }
  // --- Push: Q held at a parked gaadi (hero behind/beside it) ---
  pushing = false;
  const cand = keys.has('KeyQ') && !dlg ? pushCandidate() : null;
  if (cand) {
    let fx = Math.sin(cand.heading), fz = Math.cos(cand.heading);
    const s = (v.x - cand.x) * fx + (v.z - cand.z) * fz; // hero long. pos
    // Drive49 w07: beside hero pushes the way he faces (end hero
    // unchanged); sign-of-s alone silently gate-blocked the
    // exact-centre stance and stranded auto at sideK .6.
    const dirSign = pushDirSign(s, FOOTPRINT[cand.id].half,
      Math.sin(v.heading) * fx + Math.cos(v.heading) * fz);
    const sideK = Math.abs(s) > FOOTPRINT[cand.id].half * 0.5 ? 1 : 0.6;
    const facing = Math.sin(v.heading) * fx * dirSign
      + Math.cos(v.heading) * fz * dirSign;
    if (facing > 0.2) {
      // Drive43 w07: light gaadi in the canal channel — held push
      // first swings the nose along the canal (hero shoving at
      // its end in silt/water), then the creep below rolls it
      // along-channel at grade ~0 instead of straight at the 59%
      // bank, where pushCreep at true grade is 0 for every light
      // class even with a helper. Rate by class mass feel; heavy
      // classes never hand-swing (tow/3-point territory). Yaw
      // runs even while creep speed is still 0 — that is the
      // swing phase the prompt teaches.
      // Drive44 w06: hero arcs with the nose (pushSwingHero) —
      // rotating the gaadi under a stationary hero closed the
      // facing>0.2 gate after ~77 deg and holding Q as taught
      // stopped working ~1 m in. Creep is also held until the
      // nose is exit-ready: creeping mid-swing drove the gaadi
      // onto the bank shoulder (off ~1 m), where the along-
      // channel grade then stalled a solo scooter before any
      // shallow exit. Swing first, then push along the bed.
      let swinging = false;
      if ((cand.id === 'cycle' || cand.id === 'scooter'
          || cand.id === 'auto')
        // Drive46 w07: silt+water band, not centre depth >= .35 —
        // a light gaadi dead on the far shoulder (off ~2.2-2.5,
        // depth .18-.32, mud .08) got no swing and no lesson and
        // pushCreep straight at the bank is 0 for every light
        // class there. Same predicate as the lesson line.
        // Drive47 w07b: pass the station so the dry silt shoulder
        // (off ~2.8, depth ~0) swings too, off the deck/ford zones.
        && inCanalPushBand(depthAt(cand.x, cand.z),
          mudAt(cand.x, cand.z), canalOff(cand.x, cand.z),
          cand.x)) {
        // Drive45 w06: swing toward the tangent sense whose
        // creep (heading x dirSign) points at the nearest exit
        // the prompt names — nearest-sense swing sent a rear
        // push east to the 65 m bridge while the line taught
        // the 28 m west culvert. Creep held until exit-ready
        // (angle AND direction), not angle alone.
        const nh = pushYawStep(cand.heading, cand.x, dt,
          cand.id === 'cycle' ? 0.5 : cand.id === 'scooter' ? 0.45 : 0.3,
          dirSign);
        const swung = pushSwingHero(
          { x: v.x, z: v.z, heading: v.heading }, cand,
          nh - cand.heading);
        v.x = swung.x; v.z = swung.z; v.heading = swung.heading;
        cand.heading = nh;
        // Drive49 w07: feet shuffle round to the push end while
        // Q held (beside stance reaches sideK 1; end hero no-op).
        const sought = pushEndSeek(
          { x: v.x, z: v.z, heading: v.heading }, cand,
          cand.heading, dirSign, FOOTPRINT[cand.id].half, dt);
        v.x = sought.x; v.z = sought.z; v.heading = sought.heading;
        fx = Math.sin(cand.heading); fz = Math.cos(cand.heading);
        swinging = !pushExitReady(cand.heading, cand.x, dirSign);
        if (swinging) pushing = true; // hauling the nose around
      }
      // NPC help: a nearby walking villager joins the push (Izzat).
      const rearX = cand.x - fx * dirSign * (FOOTPRINT[cand.id].half + 1),
        rearZ = cand.z - fz * dirSign * (FOOTPRINT[cand.id].half + 1);
      if (!helperNpc || helperNpc.state !== 'idle') {
        helperNpc = npcs.filter(n => n.state === 'idle' && dlg?.npc !== n
          && (n.person.has('Walk_Loop') || n.person.has('Walk_Carry_Loop')) // Drive40
          && Math.hypot(n.x - cand.x, n.z - cand.z) < 14)
          .sort((a, b) => Math.hypot(a.x - cand.x, a.z - cand.z)
            - Math.hypot(b.x - cand.x, b.z - cand.z))[0] ?? null;
        helperPaid = false;
      }
      let helpers = 0;
      if (helperNpc) {
        const hd = Math.hypot(rearX - helperNpc.x, rearZ - helperNpc.z);
        // Drive36 w07: steer by VELOCITY (was direct x/z at 2.2 m/s =
        // statue-glide in Idle pose, past the 2.0 stride cap, yaw
        // overwritten by look-at-player). Seek ease inside 1m doubles
        // as arrival + creep-follow of the moving rear point; the NPC
        // loop stride-matches Walk_Carry and faces travel.
        const want = seekVelocity(helperNpc.x, helperNpc.z, rearX, rearZ,
          NPC_DODGE_SPEED);
        helperNpc.tx = rearX; helperNpc.tz = rearZ;
        helperNpc.vx = want.vx; helperNpc.vz = want.vz;
        (helperNpc as any).pushYaw = Math.atan2(fx * dirSign, fz * dirSign);
        if (hd <= 1.2) {
          helpers = 1;
          helperNpc.yaw = Math.atan2(fx * dirSign, fz * dirSign);
          if (!helperPaid) { helperPaid = true; izzat = Math.min(100, izzat + 2);
            say(helperNpc.name + ' dhakke mein aa gaya! Izzat +2', true); }
        }
      }
      const grade = (heightAt(cand.x + fx * dirSign * 2, cand.z + fz * dirSign * 2)
        - heightAt(cand.x - fx * dirSign * 2, cand.z - fz * dirSign * 2)) / 4;
      const out = swinging ? { speed: 0 }
        : pushCreep(cand.id, mudAt(cand.x, cand.z),
          footingFactor(depthAt(v.x, v.z), mudAt(v.x, v.z)), helpers, grade, sideK);
      if (out.speed > 0) {
        pushing = true;
        // Creep velocity along the gaadi's heading (tyres roll);
        // stepParked friction/world-resolve stay the authority.
        cand.vx = fx * dirSign * out.speed;
        cand.vz = fz * dirSign * out.speed;
        v.x += fx * dirSign * out.speed * dt; // hero shuffles with it
        v.z += fz * dirSign * out.speed * dt;
        if (cand === abandonedRef && depthAt(cand.x, cand.z) < 0.05) {
          abandonedRef = null; say(cand.id + ' paani se bahar! Dhakka kaam kar gaya', true);
        }
      } else if (!swinging && pushMsgCd <= 0) {
        pushMsgCd = 3;
        // Drive43 w07: in the canal, speed 0 while the nose is
        // still swinging (or auto awaiting a helper) is not
        // "tow-only" — say the direction lesson, not the rope.
        const dir = pushDirectionLine({ x: cand.x,
          heading: cand.heading, depthM: depthAt(cand.x, cand.z),
          mudM: mudAt(cand.x, cand.z),
          canalOffM: canalOff(cand.x, cand.z), id: cand.id,
          needsHelper: cand.id === 'auto' && !helpers });
        say(dir ?? cand.id + ' dhakke se nahi hilegi — tractor rassi (R) chahiye'
          + (helpers ? '' : ', ya koi madad ke liye bulao'));
      }
    }
  } else if (helperNpc && !keys.has('KeyQ')) helperNpc = null;
  // --- Tow: tractor (player) + rope, tension/snap from the model ---
  if (towRef) {
    if (onFoot || v.id !== 'tractor') detachTow('Rassi khul gayi — tractor chhoda');
    else if (!parked.includes(towRef)) detachTow('Rassi khul gayi');
    else {
      const tfx = Math.sin(v.heading), tfz = Math.cos(v.heading);
      const hx = v.x - tfx * 1.8, hz = v.z - tfz * 1.8; // tractor hitch
      const pfx = Math.sin(towRef.heading), pfz = Math.cos(towRef.heading);
      // Drive56 w01: rope end chosen at attach (nose or rear);
      // every distance/grade/rope-draw below follows that end.
      const px = towRef.x + pfx * towEndSign * (FOOTPRINT[towRef.id].half + FOOTPRINT[towRef.id].r * 0.5);
      const pz = towRef.z + pfz * towEndSign * (FOOTPRINT[towRef.id].half + FOOTPRINT[towRef.id].r * 0.5);
      const dx = hx - px, dz = hz - pz, dist = Math.hypot(dx, dz);
      const radial = (dist - towPrevDist) / Math.max(dt, 1e-4);
      towPrevDist = dist;
      const grade = dist > 0.1
        ? (heightAt(hx, hz) - heightAt(px, pz)) / dist : 0;
      const out = towStep(towRef.id, dist, radial,
        mudAt(towRef.x, towRef.z), grade);
      if (out.snapped) {
        audio.shove();
        detachTow('Rassi toot gayi! Jhatka zyada tha — phir bandho, dheere kheecho');
      } else {
        if (out.accel > 0 && dist > 0.1) {
          // Net extraction accel -> creep pace along the rope
          // (parked friction would eat a dv; see recovery.ts).
          const pace = Math.min(1.6, out.accel * 1.2);
          const ux = dx / dist, uz = dz / dist;
          const along = towRef.vx * ux + towRef.vz * uz;
          if (along < pace) {
            towRef.vx += ux * (pace - along);
            towRef.vz += uz * (pace - along);
          }
          // Towed gaadi straightens behind the rope as it rolls:
          // nose toward the tractor on a front tow, nose AWAY on
          // a rear tow (she rolls backwards out, Drive56 w01).
          let dh = Math.atan2(ux * towEndSign, uz * towEndSign)
            - towRef.heading;
          dh = Math.atan2(Math.sin(dh), Math.cos(dh));
          towRef.heading += Math.max(-0.5 * dt, Math.min(0.5 * dt, dh * dt * 2));
          v.speed -= out.reactAccel * 0.35 * dt; // tractor feels the load
          if (towRef === abandonedRef && depthAt(towRef.x, towRef.z) < 0.05) {
            abandonedRef = null;
            say(towRef.id + ' kheench ke bahar nikal gayi!', true);
          }
        }
        // Rope with sag (slack sags more), hitch -> tow point.
        const pos = ropeGeo.getAttribute('position') as THREE.BufferAttribute;
        const sag = Math.max(0.05, (ROPE_LEN - dist) * 0.35);
        for (let i = 0; i < 16; i++) {
          const t = i / 15;
          pos.setXYZ(i, hx + (px - hx) * t,
            heightAt(hx, hz) + 0.55 + (heightAt(px, pz) + 0.4
              - heightAt(hx, hz) - 0.55) * t - Math.sin(t * Math.PI) * sag,
            hz + (pz - hz) * t);
        }
        pos.needsUpdate = true;
      }
    }
  }
  // --- Abandon: walk away = honest failure, gaadi persists ---
  if (abandonedRef) {
    if (!parked.includes(abandonedRef)) abandonedRef = null;
    else if (depthAt(abandonedRef.x, abandonedRef.z) < 0.05) {
      say(abandonedRef.id + ' paani se bahar hai — bach gayi!', true);
      abandonedRef = null;
    } else {
      const d = Math.hypot(abandonedRef.x - v.x, abandonedRef.z - v.z);
      const verdict = abandonVerdict(d, carrying, abandonFailed);
      if (verdict === 'failed') {
        abandonFailed = true; carrying = false; parcelDropped = false;
        streak = 0; resetPickup(); // P01 + Drive239 I2
        izzat = Math.max(0, izzat - 3);
        say('Parcel bheeg gaya, mission gaya — par ' + abandonedRef.id
          + ' wahi khadi hai, tractor rassi se ab bhi niklegi', true);
        nextMission(); saveNow();
      } else if (verdict === 'left' && !abandonSaid) {
        abandonSaid = true;
        say(abandonedRef.id + ' wahi khadi rahegi — wapas aake dhakka/rassi se nikalna');
        saveNow();
      }
    }
  }
}
// Drive64 lane19 P0: frame() re-queues rAF first (unchanged), then
// repairs any non-finite hero state to the last good pose BEFORE the
// body runs, and FrameGuard swallows a body throw after recovery.
// Before: one NaN threw in colliders before render, every frame,
// forever. Now the next frame starts finite and renders.
let lastGoodPose: PoseSnapshot = snapshotPose(v);
const frameGuard = new FrameGuard();
function recoverFrameState() {
  sanitizePose(v, lastGoodPose);
  if (!isFiniteNum(chase.yaw)) chase.yaw = v.heading;
  if (!isFiniteNum(foot.offset)) foot.offset = 0;
  acc = 0; last = performance.now(); resetInterp();
}
function frame(now: number) {
  requestAnimationFrame(frame);
  if (sanitizePose(v, lastGoodPose).length) recoverFrameState();
  if (frameGuard.run(() => frameBody(now), recoverFrameState) &&
      isFiniteNum(v.x) && isFiniteNum(v.z) && isFiniteNum(v.heading))
    lastGoodPose = snapshotPose(v);
}
function frameBody(now: number) {
  const rawDt = (now - last) / 1000; last = now;
  // max(0,...): first rAF timestamp can predate module eval (long world
  // build), which made dt/simT negative for the opening frames.
  const dt = AUTO ? 0.5 : Math.max(0, Math.min(.1, rawDt)); // AUTO: fast-forward proof drive
  acc += dt; simT += dt;
  updatePickup(dt); // Drive38 P01 FSM + align step-in, before substeps
  updateHouseWalk(dt); // Drive239 I1 door walk, same frame slot
  frames++; totalFrames++; fpsT += rawDt;
  if (fpsT >= .5) { fps = Math.round(frames / fpsT); frames = 0; fpsT = 0; }
  // Drive177 governor feed: RAW frame ms. AUTO proof mode, tab-hide
  // spikes (rawDt>=1s) and first/negative frames are excluded. A
  // sustained 200-800 ms stall is the overload the ladder exists
  // for, so it is not treated as a hitch.
  if (GOV_ON && !AUTO && rawDt > 0 && rawDt < 1) {
    const r = fpsGovStep(gov, rawDt * 1000, rawDt, ladder.length - 1);
    gov = r.state;
    if (r.changed) applyQuality(sun, renderer, scene, qAt(gov.level), flags.shadows);
  }
  if (qAt(gov.level).aniso < 4) {
    anisoSweep += rawDt;
    if (anisoSweep > 2) {
      anisoSweep = 0;
      applyAnisotropy(scene, qAt(gov.level).aniso);
    }
  }
  if (msgT > 0) msgT -= dt;
  if (msgPrioT > 0) msgPrioT -= dt;
  if (shoveCd > 0) shoveCd -= dt;

  // Drive3: no driving until the real vehicle GLB is in (never drive a
  // fallback box); a load error re-enables on the wheeled fallback and
  // is surfaced in the HUD below. Loading overlay mirrors this state.
  const vehicleReady = onFoot || !!mesh.userData.loaded || !!mesh.userData.loadError;
  const showLoading = !vehicleReady;
  const wantDisplay = showLoading ? 'flex' : 'none';
  if (loadingEl.style.display !== wantDisplay) loadingEl.style.display = wantDisplay;
  // w23: diary pauses input like dlg (was: coast+crash while reading
  // settings). w82 B1 brake-hold: brake:true, not false — zeroing
  // input used to RELEASE the brakes in a live world (downhill roll
  // / traffic hit while reading); entry path already holds brake.
  // throttle 0 + brake = hold, never reverse (sim needs throttle<0).
  let input = dlg || diary?.open || !vehicleReady ? { throttle: 0, steer: 0, brake: true, handbrake: false } : AUTO
    ? autoInput(dt)
    : {
        // Drive79 laneO: GTA map in ui/gtaControls.ts (pure, tested
        // with simulated keys). W+A/D+Space = powered handbrake
        // drift, release Space + counter-steer = catch, W+S =
        // burnout, S = brake/reverse, Shift = strong brake.
        // Handbrake is independent — nothing suppresses it.
        ...driveInputFromKeys(keys, lastSteerKey, onFoot, v.id),
        // DRIVE16: touch brake depth into the Drive15 brakeDepth
        // path. Rolling-forward only (held button at a stop =
        // reverse, as keyboard S), Shift/STOP tier wins outright.
        ...(touchBrakeDepth !== undefined && !onFoot && v.speed > .3
          && !keys.has('ShiftLeft') && !keys.has('ShiftRight')
          ? { brakeDepth: touchBrakeDepth } : {}),
      };
  // Drive239 movement P0-2: binary -> ramped analog input. Bypass AUTO
  // and burnout; cycle tap reads keydown (not throttle), touch brake
  // depth is a separate channel, so neither is double-smoothed.
  if (!AUTO && !(input as { burnout?: boolean }).burnout) {
    // Attack slower than release: tip-in graded, lift-off honest.
    // PROBE: throttle 2.2/s up, 5/s down; steer 3.0/s, 6/s centre.
    thrSm = slewTo(thrSm, input.throttle,
      Math.abs(input.throttle) > Math.abs(thrSm) ? 2.2 : 5.0, dt);
    steerSm = slewTo(steerSm, input.steer,
      Math.abs(input.steer) > Math.abs(steerSm) ? 3.0 : 6.0, dt);
    input = { ...input, throttle: thrSm, steer: steerSm };
  } else { thrSm = input.throttle; steerSm = input.steer; }
  if (entry) input = { throttle: 0, steer: 0, brake: true, handbrake: false }; // Drive24: hands busy climbing in/out
  // Drive32 v06 player sit: move keys / fast closing gaadi stand you up;
  // while claimed the foot sim is locked and v eases onto the seat
  // anchor/facing (camera, minimap, save all read v, so they agree).
  syncSeatSupport(seatReg, propStates); // Drive63 lane07: knocked charpai ejects/blocks seats
  if (sit.seat && !onFoot) sit.forceRelease(); // enter/switch bypassed E gates
  if (sit.seat && dlg) sit.stand(); // dialogue staging walks the hero
  if (sit.seat) {
    const move = ['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown',
      'ArrowLeft','ArrowRight'].some(k => keys.has(k));
    const prevSitState = sit.state;
    sit.step(dt, move, seatThreat(sit.seat.x, sit.seat.z), !!sit.seat.displaced); // lane07
    if (sit.state === 'standing' && prevSitState !== 'standing')
      snapHeroFoot(); // land on charpai/chabutra support, no sink ease
    if (sit.seat) {
      const k = Math.min(1, dt * 6);
      v.x += (sit.seat.x - v.x) * k; v.z += (sit.seat.z - v.z) * k;
      let dh2 = ((sit.seat.facing - v.heading + Math.PI * 3)
        % (Math.PI * 2)) - Math.PI;
      v.heading += dh2 * k; v.speed = 0; v.slideX = 0; v.slideZ = 0;
    }
    input = { throttle: 0, steer: 0, brake: false, handbrake: false };
  }
  if (AUTO && v.id === 'cycle' && Math.floor(simT * 2.5) !== Math.floor((simT - dt) * 2.5)) v.tap(simT);

  // Gradient resistance (drive4): bridges/banks were longitudinally
  // flat. Sample ground 2.2m ahead/behind along heading.
  if (!onFoot) {
    const gfx = Math.sin(v.heading), gfz = Math.cos(v.heading);
    v.grade = (heightAt(v.x + gfx * 2.2, v.z + gfz * 2.2)
      - heightAt(v.x - gfx * 2.2, v.z - gfz * 2.2)) / 4.4;
  }
  // Drive53 w10: parcel load is owned by the setLoadKg sync in the
  // substep loop below (Drive28 B31 graded mass; any parcel counts
  // for the feather-hold gate). The old per-frame heavy-only write
  // here ran before that sync and, since the sync only fires when
  // the kg value changes, it cleared the gate again on every frame
  // after the first for normal/fragile parcels.
  updateSurface(dt); // drive10: grip/roll/bump for this frame's substeps
  // Drive36 w07: NPC displacement snapshot BEFORE fixed substeps —
  // stepRecovery/stepPeople/stepNpcVehicles translate NPCs there and
  // stride-match evx/evz must count the whole frame (was: helper +
  // knock push-out glided uncounted in Idle pose).
  for (const n of npcs) { (n as any).px0 = n.x; (n as any).pz0 = n.z; }
  const heroX0 = v.x, heroZ0 = v.z, heroWasOnFoot = onFoot && !entry; // W01
  let heroSteps = 0;
  let prevPose = suspPose;
  while (acc >= 1 / 60) {
    heroSteps++;
    substepId++; // drive12 wallGate
    prev = { x: v.x, z: v.z, h: v.heading, footOff: foot.offset, // Drive24 w06 P0-3: camera fields interp with pose
      slip: isFinite((v as any).slipAngle) ? (v as any).slipAngle * Math.PI / 180 : v.slip,
      velA: isFinite((v as any).velAngle) ? (v as any).velAngle : v.heading,
      steer: v.steer, speed: v.speed };
    prevPose = { ...suspPose, wheels: suspPose.wheels.map(w => ({ ...w })) };
    // Drive28 B31: parcel mass -> vehicle load, synced from mission
  // state every frame (pickup/delivery/vehicle-switch/save-restore
  // all land here; log on change only). On foot the mass still
  // rides the hero (heavy = no sprint, existing), vehicle factor
  // applies the moment he mounts.
  { const kg = carrying ? PARCEL_KG[parcelKind || 'normal'] : 0;
    if (kg !== v.loadKg) { v.setLoadKg(kg);
      console.info('[load] parcel', kg + 'kg on', v.id,
        'ratio', v.loadRatio.toFixed(3)); } }
  // Drive61 wF: vertical state never leaks into gaadi/entry/seat/ride.
  if ((!onFoot || entry || riding || sit.seat)
      && jump.mode !== 'ground') resetJump(jump); // Drive67 crouchW dead
  if (riding) { // Drive58 w02: horse substep, v mirrors horse pose
    const rp = animals.rideStep(riding, 1 / 60, {
      throttle: input.throttle, steer: input.steer,
      gallop: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      jump: jumpQueued }); jumpQueued = false;
    if (rp) { v.x = rp.x; v.z = rp.z; v.heading = rp.yaw;
      v.speed = rp.speed; v.slideX = 0; v.slideZ = 0;
      ridePose = { speed: rp.speed, phase: rp.phase, y: rp.y, vy: rp.vy,
        airFrac: rp.airFrac, pitch: rp.pitch, landFrac: rp.landFrac,
        bodyBob: rp.bodyBob }; // Drive70 lane02 saddle sync
      if (rp.herdHit) { // Drive66 lane02 herd collision event
        if (rp.herdHit.tier !== 'nudge') audio.crash(rp.herdHit.thud, 0, 0, 'body'); // lane15 herd
        say(rp.herdHit.line);
        if (rp.herdHit.shor || rp.herdHit.izzat) applyRep({
          source: 'violence', shor: rp.herdHit.shor,
          izzat: rp.herdHit.izzat, cause: rp.herdHit.sp + ' ko takkar',
          at: simT, key: rp.herdHit.id }); }
      // Drive68 lane03 ride events: takeoff/landing dust + camera
      // thump (was: silent arc, thud sound only), refusal/clip
      // teach lines (was: Space/fence read as dead), landing crop
      // burst flag for the crop block.
      if (rp.tookOff || rp.landed) {
        const n = rp.landed ? 7 + Math.min(9, Math.abs(rp.speed)) : 4;
        for (let i = 0; i < n; i++)
          spawnDust(rp.x - Math.sin(rp.yaw) * .6, heightAt(rp.x, rp.z),
            rp.z - Math.cos(rp.yaw) * .6,
            -Math.sin(rp.yaw) * rp.speed, -Math.cos(rp.yaw) * rp.speed,
            rp.landed ? .9 : .55, false, surfaceAt(rp.x, rp.z).kind);
        if (rp.landed) { rideLandBurst = true;
          chase.thump(Math.min(1, .35 + Math.abs(rp.speed) / 22)); } }
      if (rp.jumpRefused && simT - rideMsgAt > 2.5) { rideMsgAt = simT;
        say(rp.jumpRefused === 'ground'
          ? 'Kechar/paani mein ghoda nahi koodta — pakki jagah lao!'
          : 'Pehle dulki pakdo — khade ghode se kood nahi hoti!'); }
      if (rp.fenceClip && simT - rideMsgAt > 2.5) { rideMsgAt = simT;
        audio.crash(.35, 0, 0, 'wood'); // lane15 fence knock
        say('Baad takra gayi! Canter pe pehle koodo, ya neechi baad dhundo'); }
      readout = { ...readout, kmh: Math.abs(rp.speed) * 3.6,
        yawDeg: 0, latG: 0, lean: 0, wheelDeg: 0, accel: 0 }; }
    else riding = null;
  } else if (onFoot && climb.active) stepClimb(1 / 60, input);
  else if (onFoot) { stepFoot(1 / 60, input); updateHeroFoot(1 / 60);
    stepHeroActions(1 / 60); stepPunchMain(1 / 60); } // + laneP punch
  else { const ds = stepWaterStall(1 / 60, input.throttle, input.steer);
    readout = v.step(1 / 60, { ...input, throttle: input.throttle * ds }); }
    stepDoors(1 / 60); // Drive60 w08 door swings + colliders before resolve
    resolveWorld(1 / 60, input.steer, input.throttle);
    stepTraffic(1 / 60, input.throttle);
    stepParked(1 / 60, input.throttle);
    stepRecovery(1 / 60); // B26 push/tow/abandon/wet (after parked friction, sets creep velocity)
    stepPeople(1 / 60); stepNpcVehicles(1 / 60); // drive9 knock; drive13 NPC vs parked/traffic
    resolveWorld(1 / 60, input.steer, input.throttle);
    if (onFoot) heroFinalResolve(1 / 60); // drive9: world LAST, never inside a house
    // Drive12: groundBumpy, not heightAt — bumpAmp roughness is sampled
    // at each tyre inside Suspension.step (field travel was 1.2-1.4cm
    // with the noise dead, 4.5-9.6cm peak-peak wired; tarmac amp=0 so
    // breakers/bridges unchanged). setBumpInput stays unused: the
    // per-tyre ground function already carries the same signal.
    if (!onFoot) { susp.setBumpInput(wheelBumps(v.id, SPECS[v.id], v.x, v.z, v.heading, rocksNear, platformsNear, kerbsNear)); // Drive60 w07 + Drive72 lane05
      suspPose = susp.step(1 / 60, v.x, v.z, v.heading, groundBumpy,
      readout.accel, readout.latG); // signed latG
      // Drive9 load wiring: per-axle loads (front pair / rear pair
      // average, clamped .55..1.45, smoothed) into Vehicle.axleLoadF/R
      // (Worker A interface; guarded assignment if fields absent), and
      // loadScale floored at .85 — the old clamp mean<=1.0 cut
      // grip/brake/drive up to -45% climbing a canal bank. Off-road
      // multiplies grip/brake scale ~.75 (dirt is slippery, drive9).
      try {
        const ws = (suspPose as any).wheels as any[] | undefined;
        if (ws && ws.length >= 4) {
          const loadOf = (w: any) => isFinite(w?.load) ? Math.max(0, Math.min(2, w.load))
            : w?.contact ? 1 : 0;
          const fT = Math.max(.55, Math.min(1.45, (loadOf(ws[0]) + loadOf(ws[1])) / 2));
          const rT = Math.max(.55, Math.min(1.45, (loadOf(ws[2]) + loadOf(ws[3])) / 2));
          const k = Math.min(1, (1 / 60) * 8);
          axleLoadFs += (fT - axleLoadFs) * k;
          axleLoadRs += (rT - axleLoadRs) * k;
          (v as any).axleLoadF = axleLoadFs;
          (v as any).axleLoadR = axleLoadRs;
          const mean = (fT + rT) / 2;
          // B35: ellipse-distance off-road grip fallback deleted;
          // per-tyre canonical surface grip owns off-road behaviour.
          (v as any).loadScale = Math.max(.85, Math.min(1.15, mean));
          // Drive12 per-tyre loads into the tyre model (audit item 6:
          // axle averaging cancelled corner loads .53/1.47 to 1.00, so
          // no tyre ever knew it was loaded). Mu retune is the .45
          // gain: Vehicle.step already carries full ax/ay transfer in
          // fzBase and ext=.15+.85*load would double-count it — raw
          // loads tightened saturated R ~8-14% and lat .87->.94g.
          // Damped .45 + smoothed (tau ~70ms, fast unload for a tyre
          // leaving the ground): partial-lock R within 3% of axle-only,
          // saturated lat <=.90g, brake 60-0 unchanged, wrong-way
          // (mirrored) loads loosen R +3-6% so sign is verifiable.
          // Airborne (load 0) feeds 0, never damped back to .55.
          for (let i = 0; i < 4; i++) {
            const L = loadOf(ws[i]);
            const tgt = L < .05 ? 0
              : Math.max(.35, Math.min(1.45, 1 + .45 * (L - 1)));
            const kw = Math.min(1, (1 / 60) * (tgt < wheelLoadsS[i] ? 30 : 14));
            wheelLoadsS[i] += (tgt - wheelLoadsS[i]) * kw;
          }
          (v as any).setWheelLoads?.(wheelLoadsS.map((w, i) => w * (waterLoadScale[i] ?? 1))); // B24 buoyancy
        }
      } catch { /* sim shape changed mid-flight; grip stays default */ }
    }
    acc -= 1 / 60;
  }
  const alpha = Math.min(1, acc / (1 / 60));
  const ix = prev.x + (v.x - prev.x) * alpha, iz = prev.z + (v.z - prev.z) * alpha;
  let dh = v.heading - prev.h;
  dh = ((dh + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const ih = prev.h + dh * alpha;
  // Drive24 w06 P0-3: alpha-blend camera inputs (144Hz drift judder).
  const camSlipNow = isFinite((v as any).slipAngle) ? (v as any).slipAngle * Math.PI / 180 : v.slip;
  const camVelNow = isFinite((v as any).velAngle) ? (v as any).velAngle : v.heading;
  let dva = camVelNow - prev.velA;
  dva = ((dva + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const iSlip = prev.slip + (camSlipNow - prev.slip) * alpha;
  const iVelA = prev.velA + dva * alpha;
  const iSteer = prev.steer + (v.steer - prev.steer) * alpha;
  const iSpeed = prev.speed + (v.speed - prev.speed) * alpha;

  const gy = heightAt(ix, iz); // real surface height (see heightAt)
  const footOff = prev.footOff + (foot.offset - prev.footOff) * alpha; // w05
  if (riding) { // Drive58 w02: seated on the barrel, bob with gait
    const rb = riderBob(ridePose.speed, ridePose.phase,
      ridePose.airFrac, input.steer, ridePose.landFrac, ridePose.bodyBob);
    heroGait = 'Idle_Loop'; hero.setAnim(heroGait); hero.setRate(1);
    hero.group.position.set(ix,
      gy + ridePose.y + HORSE_RIDE.riderOriginY + rb.bob + rb.seatLift, iz);
    hero.group.rotation.order = 'YXZ';
    hero.group.rotation.set(-ridePose.pitch * .8, ih, rb.roll);
    readout = { ...readout, kmh: Math.abs(ridePose.speed) * 3.6 };
  } else if (onFoot) {
    // Drive28 B5 foot contact + gait. Ground velocity INCLUDES bail/
    // knock slide (was |v.speed| only: statue-glide after a bail).
    const fx = Math.sin(ih), fz = Math.cos(ih), lx = Math.cos(ih), lz = -Math.sin(ih);
    // W01: displacement over this frame's substeps (collider push-out,
    // wall stop, knock, slope/step all counted). Null (no substep /
    // teleport) keeps the smoothed value; dialogue staging moves in
    // applyTalkLife after this and keeps its fixed 1.1 m/s rate.
    const disp = heroWasOnFoot
      ? displacementSpeed(heroX0, heroZ0, v.x, v.z, heroSteps / 60, ih)
      : null;
    if (disp) {
      b5DispVf = smoothSpeed(b5DispVf, disp.vf, dt);
      b5DispVl = smoothSpeed(b5DispVl, disp.vl, dt);
    } else if (!heroWasOnFoot) { b5DispVf = 0; b5DispVl = 0; }
    b5Vf = b5DispVf; b5Vl = b5DispVl;
    b5Vmag = Math.hypot(b5Vf, b5Vl);
    // Drive41: on-foot kmh readout = displacement truth, not intent.
    // stepFoot set it from v.speed, so walking into the Dakghar wall
    // read 5.8 km/h at effSpeed 0 (Drive40 carry-walk shot). Wall-pin
    // now reads ~0, matching gait/HUD; vehicle readout untouched.
    readout = { ...readout, kmh: b5Vmag * 3.6 };
    const turnSpeed = shuffleSpeed(b5YawRate); // Drive37 W02: .62 factor, 88deg/step (was .32, 170deg)
    b5EffSpeed = Math.max(b5Vmag, b5Vmag < .35 ? turnSpeed : 0);
    // Drive79 laneE (lane07): keep the takeoff gait clip in the
    // air (rate damped at setRate). Forcing Idle_Loop spent its
    // .30s crossfade — nearly half the .66s airtime — blending
    // into a static pose, then .15s back on landing: the
    // levitating-idle glitch. Mantle = Idle + press-up squat
    // (displacement speed was picking Walk mid-mantle).
    heroGait = jump.mode === 'mantle' || punchBusy(heroPunch) ? 'Idle_Loop' // laneP: planted stance, punch layer poses arms
      : heroJump.air ? heroGait
      : gaitFor(heroGait, b5EffSpeed, b5Vmag, !!dlg?.stage); // w07
    hero.setAnim(heroGait);
    // Signed stride speed: total ground speed, sign from forward part
    // (reverse/backpedal plays backwards); pure turn shuffles in place.
    b5RateSpeed = b5Vmag >= .14 ? Math.sign(b5Vf || 1) * b5Vmag
      : Math.sign(b5YawRate) * turnSpeed;
    // Slope align: sample heightAt across the stance (±.30m), 85% align
    // (ankles absorb the rest), capped so breakers/bunds don't lurch.
    // Pitch sign: rotation.x>0 = forward down / lean in; uphill (hF>hB)
    // needs forward up. Roll: rotation.z>0 = left side up.
    const d = .3, capTilt = (x: number) => Math.max(-.3, Math.min(.3, x));
    // w05: standing on a step/plinth the top is flat — terrain micro
    // slope under it must not tilt the hero.
    // Drive91: stance/slope gain blends out over footOff
    // 0..09 (stanceBlend) — binary .03 switch popped body Y
    // up to 21mm and stepped tilt gain mid-climb (bridge deck).
    const slopeK = 1 - .7 * (1 - stanceBlend(footOff));
    const slopePitch = capTilt(-Math.atan2(
      heightAt(ix + fx * d, iz + fz * d) - heightAt(ix - fx * d, iz - fz * d), 2 * d) * .85) * slopeK;
    const slopeRoll = capTilt(Math.atan2(
      heightAt(ix + lx * d, iz + lz * d) - heightAt(ix - lx * d, iz - lz * d), 2 * d) * .85) * slopeK;
    // Start/stop + cruise + carry lean; bank into turns.
    if (dt > 0) b5Accel += ((b5Vf - b5PrevVf) / dt - b5Accel) * Math.min(1, dt * 8);
    b5PrevVf = b5Vf;
    const carryLean = (parcelKind === 'heavy' ? .075
      : parcelKind === 'fragile' ? .015 : .035) * b5CarryW;
    // Drive91: gait-flag lean stepped .012 -> .023 rad in the
    // engage frame; blend by speed across 2.0-2.35 hysteresis.
    const leanK = (() => { const u = Math.max(0,
      Math.min(1, (b5Vmag - 2.0) / .35)); return u * u * (3 - 2 * u); })();
    // Drive125 (#2): explicit group-lean cap .10 rad (heavy
    // carry .075 + cruise share); brake bound -.055 preserved
    // in the accel clamp, cap is upper-only.
    const lean = Math.min(.10,
      Math.max(-.055, Math.min(.085, b5Accel * .011))
      + .012 * Math.min(1, b5Vmag / 1.6) * (1 - leanK)
      + .045 * Math.min(1, b5Vmag / 4.6) * leanK + carryLean);
    const bank = bankFor(b5YawRate, b5Vmag); // Drive37 W02: yaw*speed, sprint 7.8deg (was 3)
    const kTilt = 1 - Math.exp(-dt * 10);
    b5Pitch += (slopePitch + lean - b5Pitch) * kTilt;
    b5Roll += (slopeRoll + bank - b5Roll) * kTilt;
    if (climb.active) { // Drive61 wE lean into rails + reach sway
      const cp = climbPose(climb.phase,
        climb.vel !== 0 || climb.state !== 'climbing');
      b5Pitch += (cp.lean - b5Pitch) * kTilt;
      b5Roll += (cp.roll - b5Roll) * kTilt;
    } else if (falling) b5Pitch += (.22 - b5Pitch) * kTilt;
    // Clip sole burial (offline skinned FK): idle -6..-13mm, walk stance
    // -29..-34mm, run stance -6..-12mm. Modest gait lift halves it
    // without hovering at toe-off; residual walk-stance burial is a
    // clip/foot-IK defect (assets, B4/B7), exposed via __b5foot.
    b5Lift += (0 - b5Lift) * kTilt; // w45 ground foot IK, origin on ground
    hero.setGroundTilt(slopePitch, slopeRoll);
    // w07 stance ground: centre-only Y hovered on crests/buried in
    // furrows; blend toward fore/back mean (step footOff unaffected).
    const gyStance = gy + (stanceGroundY(gy,
      heightAt(ix + fx * .28, iz + fz * .28),
      heightAt(ix - fx * .28, iz - fz * .28)) - gy)
      * stanceBlend(footOff); // Drive91 blend, was binary .03
    // Drive90: smootherstep phase (heroActions stepAirPosePhase)
    // replaces linear dt*22/dt*10 — takeoff frame w .37 -> .06,
    // full by .09s, out over .20s into the landing squash.
    { const ap = stepAirPosePhase(jcAirPhase, heroJump.air, dt);
      jcAirPhase = ap.phase; jcAirW = ap.weight; }
    // Drive79 mantle press-up: crouch channel carries the squat
    // (sin arc over the mantle), air pose stays off.
    const mantleSquat = jump.mode === 'mantle' && jump.mantle
      ? Math.sin(Math.PI * Math.min(1, jump.mantle.t / jump.mantle.dur)) * .8 : 0;
    // Drive62 lane07: landW was hard-wired 0, so the w01 landing
    // bone dip (hips/thigh/shin via heroCrouchPose cw) never ran
    // and touchdown was pure group scaleY shrink. Wire squash.
    hero.setJumpCrouch(jcAirW, heroJump.vy ?? 0,
      Math.max(heroCrouch.amount, mantleSquat),
      heroJump.squashEased, b5Vmag); // w01 pose; Drive72 eased landW; Drive79 speed-aware air pose
    hero.group.position.set(ix, gyStance + footOff + b5Lift + heroLift, iz); // w05 step; Drive60 w08 jump lift
    hero.group.scale.y = crouchPose(heroCrouch.amount).scaleY
      * jumpPose(heroJump).stretchY; // Drive60 w08 procedural pose (no clip)
    hero.group.rotation.order = 'YXZ';
    hero.group.rotation.y = ih;
  } else {
    // Per-wheel suspension pose: body heave/pitch/roll from the four
    // spring-dampers; each tyre node travels independently, spins at its
    // own radius, front pair steers. YXZ so pitch/roll are body axes.
    // Pose interpolated with the same alpha as XZ/heading (drive4:
    // body/wheels stepped at 60Hz against smooth translation on
    // 120/144Hz displays = micro-judder over breakers).
    const lerp = (a: number, b: number) => a + (b - a) * alpha;
    const pose = {
      heave: lerp(prevPose.heave, suspPose.heave),
      pitch: lerp(prevPose.pitch, suspPose.pitch),
      roll: lerp(prevPose.roll, suspPose.roll),
      travel: suspPose.wheels.map((w, i) => lerp(prevPose.wheels[i].travel, w.travel)),
    };
    mesh.rotation.order = 'YXZ';
    // Drive32 w10: body sits IN the mud — heave drops by mean
    // sinkage, list/pitch from per-tyre sinkage difference (the
    // buried corner visibly down). Zero on firm ground.
    mesh.position.set(ix, pose.heave - waterPose.sink, iz);
    mesh.rotation.y = ih;
    mesh.rotation.x = pose.pitch + waterPose.pitch;
    // drive18 slip .06->.015: at drift slip ~13deg the .06 term still
    // cancelled 25-40% of suspension roll (pickup net 2.46deg vs
    // 3.22 susp / 3.83 cornering, truck 1.54 vs 2.31, auto 1.45 vs
    // 2.22) — body flattened in a drift instead of rolling outward.
    // Roll now comes from latG via suspension; slip term is a hint.
    mesh.rotation.z = pose.roll + waterPose.list - (v.slip * .015 + readout.lean); // drive5: .18 cancelled suspension roll, leaned INTO slide
    const spec = SPECS[v.id];
    for (const wi of mesh.userData.wheelInfo as any[]) {
      const { travel, load } = cornerTravelLoad(pose.travel, suspPose.loads,
        wi.corner, wi.centre); // Drive42 w04: same lookup as poseWheels
      const dq = squashDelta(load, v.id, wi.corner); // X06 per-vehicle squash
      const wr0 = wi.corner < 2 ? (spec.wheelRF ?? spec.wheelR) : spec.wheelR;
      wi.node.position.y = wheelNodeY(wi.basePosY, travel, dq, wi.yScale ?? 1); // Drive22 squash, patch fixed; Drive96 scale-aware
      // Drive177: deform inside steer frame (was wrap: bulge/
      // camber body-aligned at lock = spiral). Wrap = travel only.
      wi.deformNode.scale.y = 1 - dq / wr0;
      const bg = bulgeScale(dq, wr0); // X06 bulge + travel camber
      wi.deformNode.scale.x = bg.x; wi.deformNode.scale.z = bg.z;
      wi.deformNode.rotation.z = camberDelta(travel, v.id, wi.corner, wi.centre) * (wi.camberSign ?? 1);
      const sn = wi.spinNode ?? wi.node;
      sn.rotation.y = 0; sn.rotation.z = 0; // spin only; steer on steerNode
      if (wi.steer && wi.steerByParent) wi.steerNode.rotation.y = wi.baseY; // Drive24: steer node yaws it
      else if (wi.steer) {
        // Ackermann (drive4): inner front turns more than outer.
        const delta = readout.wheelDeg * Math.PI / 180;
        let ang = delta;
        if (!wi.centre && Math.abs(delta) > .002 && spec.track > .2) {
          const R = spec.wheelbase / Math.tan(delta);
          const side = wi.corner % 2 === 0 ? 1 : -1; // left = +x
          ang = Math.atan(spec.wheelbase / (R - side * spec.track / 2));
        }
        wi.steerNode.rotation.y = wi.baseY + ang;
      } else wi.steerNode.rotation.y = wi.baseY;
      // Per-wheel radius (tractor fronts spun at rear radius = 54%
      // speed) + rear lock under handbrake drift (drive4).
      const wr = wi.corner < 2 ? (spec.wheelRF ?? spec.wheelR) : spec.wheelR;
      const lock = input.handbrake && wi.corner >= 2 && Math.abs(v.speed) > 3 ? .15 : 1;
      // Drive58 w04: burnout — driven tyres visibly spin at
      // wheelSpin surface speed, held axle creep only.
      // Drive63 lane12: driven axle (sedan FWD fronts spin).
      const burn = readout.burnout ?? 0;
      const drivenCorner = (spec.driveF ?? 0) > .5
        ? wi.corner < 2 : wi.corner >= 2;
      const spin = drivenCorner
        ? cornerSpeed(v.speed, v.yawRate, spec.track, wi.corner, wi.centre)
          + (readout.wheelSpin ?? 0)
        : cornerSpeed(v.speed, v.yawRate, spec.track, wi.corner, wi.centre)
          * (1 - .8 * burn);
      sn.rotation.x -= spin * dt / wr * lock * (wi.spinSign ?? 1); // Drive22 differential; Drive177 spinSign
    }
  }
  // Drive24 W13: steering visual + seated IK / entry-exit arc.
  if (!onFoot) updateSteerVisual(mesh, v.id, readout.wheelDeg);
  crankPhase += dt * Math.max(-6, Math.min(6, v.speed * 2.2)); // cycle pedals
  shiftT = readout.shifting ? shiftT + dt / .35 : shiftT >= 1 ? 0 : Math.ceil(shiftT); // Drive25 w13 re-arm
  // Drive59 w06: look-into-turn now lives in seatedPose STEER_FEEL
  // (per-vehicle headLook/headRoll/counter-pitch, soft centre).
  // Caller headYaw = look-around only (0 here) — passing the old
  // .35*wheelDeg term would double-look. headRoll arg below stays:
  // -.5*mesh.rotation.z counters vehicle body roll, distinct from
  // STEER_FEEL head tilt into the turn; both clamp in seatedPose.
  const headYaw = 0;
  if (entry) {
    // Drive29 W04: sample the vehicle-local path; the vehicle matrix
    // (heave/pitch/roll + rolling pose) carries the climber, gait is
    // stride-matched on approach/step-back, near hand/foot IK plant
    // on handle/step through the swing (per-limb weights, assets.ts).
    entry.t += dt;
    const k = Math.min(1, entry.t / entry.path.dur);
    const smp = entry.path.sample(k);
    // Drive30 W04 synced swing; Drive97 side selects bus leaf.
    setDoorAngle(mesh, smp.doorAngle, entry.path.side);
    mesh.updateMatrixWorld(true);
    const localToWorld = (pt: [number, number, number],
        out: THREE.Vector3) =>
      out.set(pt[0], pt[1], pt[2]).applyMatrix4(mesh.matrixWorld);
    localToWorld([smp.x, smp.y, smp.z], hero.group.position);
    hero.group.rotation.order = 'YXZ';
    hero.group.rotation.set(0, ih + smp.yaw, 0);
    heroGait = smp.gait;
    hero.setAnim(smp.gait); hero.setRate(smp.gaitRate);
    seatedPose(mesh, v.id, readout.wheelDeg, smp.seatedW, headYaw,
      -.5 * mesh.rotation.z, crankPhase, shiftT, seatPose);
    seatPose.lean = smp.lean;
    seatPose.leanW = Math.max(smp.seatedW, smp.handW * .8);
    seatPose.hipsW = smp.seatedW;
    seatPose.handLW = seatPose.handRW = smp.seatedW;
    seatPose.footLW = seatPose.footRW = smp.seatedW;
    const handOut = smp.handSide === 'L' ? seatPose.handL : seatPose.handR;
    localToWorld(smp.hand, handOut);
    if (smp.handSide === 'L') seatPose.handLW = smp.handW;
    else seatPose.handRW = smp.handW;
    if (smp.foot) {
      const footOut = smp.footSide === 'L' ? seatPose.footL : seatPose.footR;
      localToWorld(smp.foot, footOut);
      if (smp.footSide === 'L') seatPose.footLW = smp.footW;
      else seatPose.footRW = smp.footW;
    }
    hero.setSeated(seatPose);
    // Hijack driver eject, same local frame; hand to flee NPC at done.
    if (entry.eject) {
      const ej = driverEject(v.id, entry.t, entry.path.yankAt);
      const g = entry.eject.person.group;
      localToWorld([ej.x, ej.y, ej.z], g.position);
      g.rotation.order = 'YXZ';
      g.rotation.set(ej.lean * .5, ih + ej.yaw, 0);
      entry.eject.person.setAnim(ej.gait);
      entry.eject.person.setRate(ej.gaitRate);
      entry.eject.person.update(dt, dt);
      if (ej.done) {
        const w = toWorld(v.x, v.z, v.heading, ej.x, ej.z);
        const dx = entry.eject.home[0] - w.x, dz = entry.eject.home[1] - w.z;
        const dl = Math.max(1, Math.hypot(dx, dz));
        npcs.push({
          person: entry.eject.person, x: w.x, z: w.z,
          vx: dx / dl * 3.4, vz: dz / dl * 3.4,
          state: 'flee', t: 6, home: entry.eject.home,
          name: 'Driver', role: 'Ghabraya Hua', talked: 0,
          yaw: ih + ej.yaw, phase: 0, strollT: 99, tx: w.x, tz: w.z,
          lines: [['npc', 'Meri gaadi! Ye kya kar diya?!'], ['hero', 'Sorry bhai, parcel urgent hai!']],
          again: [['npc', 'Gaadi wapas kar de, daakiya!'], ['hero', 'Bas ek chakkar aur!']],
        });
        // Drive13: cap transient hijack drivers (array grew forever).
        for (const i of npcCullIndices(npcs.map((n, idx) =>
            ({ transient: idx >= 6 && !(n as any).carrier, protected: dlg?.npc === n }))).sort((a, b) => b - a)) { // w03: Amro(5)+carriers are cast, not transient drivers
          scene.remove(npcs[i].person.group); npcs.splice(i, 1);
        }
        entry.eject = null;
      }
    }
    if (k >= 1) { if (entry.phase === 'out') finishExit(entry.path.land);
      else attachSeated(); }
  } else if (!onFoot) {
    if (hero.group.parent !== mesh) attachSeated();
    hero.group.rotation.set(0, 0, 0);
    const pSeat = passengerProof
      ? PASSENGER_SEATS[v.id].find(x => x.id === passengerProof) : undefined;
    if (pSeat) { // Drive32 v06 ?passenger=1 proof ride (B32 gate)
      passengerLocalPos(pSeat, hero.group.position);
      passengerPose(mesh, pSeat, 1, seatPose);
    } else {
      seatLocalPos(v.id, hero.group.position);
      seatedPose(mesh, v.id, readout.wheelDeg, 1, headYaw,
        -.5 * mesh.rotation.z, crankPhase, shiftT, seatPose);
    }
    seatPose.handLW = seatPose.handRW = seatPose.footLW
      = seatPose.footRW = seatPose.hipsW = seatPose.leanW = undefined;
    hero.setSeated(seatPose);
  } else if (riding) { // Drive58 w02 rein/stirrup IK targets
    const rb = riderBob(ridePose.speed, ridePose.phase,
      ridePose.airFrac, input.steer, ridePose.landFrac, ridePose.bodyBob);
    const fx3 = Math.sin(ih), fz3 = Math.cos(ih);
    const lx3 = Math.cos(ih), lz3 = -Math.sin(ih);
    const at = (lat: number, fwd: number, y: number,
        out: THREE.Vector3) => out.set(
      ix + lx3 * lat + fx3 * fwd, gy + ridePose.y + y + ridePose.bodyBob, // Drive70: feet/hands on tack
      iz + lz3 * lat + fz3 * fwd);
    const reinFwd = HORSE_RIDE.reinZ + (ridePose.airFrac >= 0
      ? Math.sin(Math.PI * ridePose.airFrac) * .28 : 0);
    at(HORSE_RIDE.reinX, reinFwd, HORSE_RIDE.reinY, seatPose.handL);
    at(-HORSE_RIDE.reinX, reinFwd, HORSE_RIDE.reinY, seatPose.handR);
    at(HORSE_RIDE.stirrupX, HORSE_RIDE.stirrupZ, HORSE_RIDE.stirrupY, seatPose.footL);
    at(-HORSE_RIDE.stirrupX, HORSE_RIDE.stirrupZ, HORSE_RIDE.stirrupY, seatPose.footR);
    seatPose.gripL.copy(seatPose.handL); seatPose.gripR.copy(seatPose.handR);
    seatPose.soleL.copy(seatPose.footL); seatPose.soleL.y -= .145;
    seatPose.soleR.copy(seatPose.footR); seatPose.soleR.y -= .145;
    seatPose.fingerL.set(fx3 * .65, -.75, fz3 * .65).normalize();
    seatPose.fingerR.copy(seatPose.fingerL);
    seatPose.palmL.set(-lx3 * .6, -.8, -lz3 * .6).normalize();
    seatPose.palmR.set(lx3 * .6, -.8, lz3 * .6).normalize();
    seatPose.weight = 1; seatPose.lean = rb.lean;
    seatPose.torsoYaw = 0; seatPose.headYaw = 0; seatPose.headRoll = 0;
    seatPose.hipsFwd = 0; seatPose.headPitch = 0;
    seatPose.gripKind = 'bar'; seatPose.steerRad = 0;
    seatPose.palmOffL = seatPose.palmOffR = undefined;
    seatPose.footTiltL = 0; seatPose.footTiltR = 0;
    seatPose.left.set(lx3, 0, lz3); seatPose.up.set(0, 1, 0);
    seatPose.fwd.set(fx3, 0, fz3);
    seatPose.handLW = seatPose.handRW = seatPose.footLW
      = seatPose.footRW = seatPose.hipsW = seatPose.leanW = undefined;
    hero.setSeated(seatPose);
  } else if (sit.seat) {
    // Drive32 v06 charpai/chaupal sit: vehicle IK path on registry
    // pose (butt = surface+.09 pelvis law, hands knees, feet planted).
    const pose = playerSitPose(sit.seat, heightAt(sit.seat.x, sit.seat.z));
    const w = sit.weight, sm = w * w * (3 - 2 * w);
    hero.group.position.y += (pose.y - hero.group.position.y) * sm;
    let dy2 = ((pose.yaw - hero.group.rotation.y + Math.PI * 3)
      % (Math.PI * 2)) - Math.PI;
    hero.group.rotation.y += dy2 * sm;
    seatPose.weight = w; seatPose.lean = pose.lean;
    seatPose.torsoYaw = 0; seatPose.headYaw = 0; seatPose.headRoll = 0;
    seatPose.hipsFwd = 0; seatPose.headPitch = 0; // Drive33 cycle-pose
    seatPose.handL.set(...pose.handL); seatPose.handR.set(...pose.handR);
    seatPose.footL.set(...pose.footL); seatPose.footR.set(...pose.footR);
    // Drive36 w06: palm law + ANKLE_H, same contract as seated.ts
    // (grip was == hand, so palmErr read PALM by construction; sole
    // offset was the stale .11).
    seatPose.fingerL.set(...pose.fwd).multiplyScalar(-.65)
      .addScaledVector(seatPose.up.set(0, 1, 0), -.75).normalize();
    seatPose.fingerR.copy(seatPose.fingerL);
    seatPose.gripL.copy(seatPose.handL)
      .addScaledVector(seatPose.fingerL, .03); // PALM, seated.ts
    seatPose.gripR.copy(seatPose.handR)
      .addScaledVector(seatPose.fingerR, .03);
    seatPose.soleL.copy(seatPose.footL); seatPose.soleL.y -= .145;
    seatPose.soleR.copy(seatPose.footR); seatPose.soleR.y -= .145;
    seatPose.gripKind = 'bar'; seatPose.steerRad = 0;
    seatPose.palmOffL = seatPose.palmOffR = undefined; // w11: .03 law above
    seatPose.footTiltL = 0; seatPose.footTiltR = 0;
    seatPose.left.set(...pose.left); seatPose.up.set(0, 1, 0);
    seatPose.fwd.set(...pose.fwd);
    seatPose.handLW = seatPose.handRW = seatPose.footLW
      = seatPose.footRW = seatPose.hipsW = seatPose.leanW = undefined;
    hero.setSeated(seatPose);
  } else hero.setSeated(null);
  inputThrottleNow = input.throttle; // Drive32 v04 exhaust load
  updateSkidDust(dt, ix, iz, ih, input.handbrake, longSlipNow(input.throttle), launchSlipNow(input.throttle)); // drive10 marks + dust; X07 launch
  { // Drive60 w04 crops part/shake + Drive63 lane11 wake + field dust
    const spdA = Math.abs(iSpeed);
    const cropMode = riding ? 'horse' : onFoot ? 'foot' : 'vehicle';
    const cropR = cropActorRadius(cropMode, spdA); // Drive66 speed-scaled
    // Drive68 lane03: jumping OVER sarson is wash, not trample.
    let cropStr = cropActorStrength(cropMode, spdA)
      * (riding && ridePose.airFrac >= 0 ? cropAirScale(ridePose.y) : 1);
    cropActor.value.set(ix, iz, cropR, cropStr);
    const cropHalf = cropActorHalfLen(cropMode,
      onFoot || riding ? 0 : FOOTPRINT[v.id].half); // Drive68 capsule
    cropActorDir.value.set(Math.sin(ih), Math.cos(ih), cropHalf, 0);
    // Wake stamps only while actually moving through crop (plants
    // live on kind 'crop' fields); tick always so a trail left
    // behind keeps recovering after leaving the field. Same clock
    // as the shader's uCropT (performance.now in testLoop).
    const cropNow = performance.now() / 1000;
    const surfKind = surfaceAt(ix, iz).kind;
    // Drive67: centre-only gate missed bund/edge passes — driving
    // the med beside a field parted edge plants live (radius up to
    // 3.2 m) but left no wake, so they snapped upright. Sample the
    // actor's reach: crop under any sample counts as in-crop.
    const nearCrop = (x: number, z: number, r: number) => {
      const o = r * .75;
      return surfaceAt(x + o, z).kind === 'crop'
        || surfaceAt(x - o, z).kind === 'crop'
        || surfaceAt(x, z + o).kind === 'crop'
        || surfaceAt(x, z - o).kind === 'crop';
    };
    // Drive70: grass stamps too — scrub tufts share the sway
    // shader now, so a vehicle/horse/foot trail through grass
    // parts and recovers instead of snapping upright (live actor
    // already parted them; only the wake was crop-gated).
    if (spdA > .4 && !(riding && ridePose.airFrac >= 0)
        && (surfKind === 'crop' || surfKind === 'grass'
          || nearCrop(ix, iz, cropR)))
      disturbCrops(ix, iz, cropR, cropStr, cropNow, spdA);
    // Drive68: touchdown trample burst (full strength, one stamp).
    if (rideLandBurst) { rideLandBurst = false;
      if (surfKind === 'crop' || surfKind === 'grass'
          || nearCrop(ix, iz, cropR))
        disturbCrops(ix, iz, cropR, 1, cropNow, Math.max(spdA, 6)); }
    // Drive68: gallop hoof dust via rideEffects (law existed,
    // never wired — 60 km/h on kachcha threw no dust at all).
    if (riding && ridePose.airFrac < 0
        && !['pucca', 'water', 'johad', 'ford'].includes(surfKind)) {
      rideDustAcc = Math.min(4, rideDustAcc
        + rideEffects(ridePose.speed).dust * 20 * dt);
      while (rideDustAcc >= 1) { rideDustAcc -= 1;
        spawnDust(ix - Math.sin(ih) * .7, gy, iz - Math.cos(ih) * .7,
          -Math.sin(ih) * iSpeed, -Math.cos(ih) * iSpeed,
          .7, false, surfKind); } }
    else rideDustAcc = 0;
    // Drive67 lane09: ambient bodies (unridden horse/stock/small +
    // NPCs) part/shake crops too — before this only the player did,
    // so a loose horse crossing sarson disturbed nothing. Nearest
    // in-crop body within 25 m drives the live actor2 uniform;
    // moving bodies stamp the reserved ambient wake lane, gated
    // per body by wakeSpacing. Distance gate first, so surfaceAt
    // runs for at most a handful of bodies per frame.
    let ambBest = 625, ambX = 0, ambZ = 0, ambR = 1, ambStr = 0;
    let ambSpd = 0, ambHorse = false; // Drive68 dust (bool: TS narrows closure-assigned literal)
    const ambBody = (slot: number, x: number, z: number,
        spd: number, kind: CropAmbientKind) => {
      const dx = x - ix, dz = z - iz, d2 = dx * dx + dz * dz;
      if (d2 > 625) return;
      const r = cropAmbientRadius(kind, spd);
      if (surfaceAt(x, z).kind !== 'crop' && !nearCrop(x, z, r)) return;
      const str = cropAmbientStrength(kind, spd);
      if (d2 < ambBest) { ambBest = d2; ambX = x; ambZ = z;
        ambR = r; ambStr = str; ambSpd = spd;
        ambHorse = kind === 'horse' || kind === 'stock'; }
      if (spd <= .4 || slot >= 96) return;
      const lx = x - cropAmbLastX[slot], lz = z - cropAmbLastZ[slot];
      const sp = wakeSpacing(r, spd, WAKE_AMBIENT_MAX);
      if (lx * lx + lz * lz < sp * sp) return;
      cropAmbLastX[slot] = x; cropAmbLastZ[slot] = z;
      disturbCropsAmbient(x, z, r, str, cropNow);
    };
    const nAmb = animals.cropActors(cropAmbSlots);
    for (let i = 0; i < nAmb; i++) {
      const a = cropAmbSlots[i];
      if (!a.ridden) ambBody(i, a.x, a.z, a.spd, a.kind);
    }
    for (let j = 0; j < npcs.length; j++) {
      const n = npcs[j];
      ambBody(32 + j, n.x, n.z, Math.hypot(n.vx, n.vz), 'foot');
    }
    cropActor2.value.set(ambX, ambZ, ambR, ambStr);
    tickCropWake(cropNow);
    // Drive68: dust in actual crop too (was grass-only, forward-
    // thrown, fixed .5): pollen/straw rate+strength by mode/speed,
    // spawned behind the body and thrown backward like tyre dust.
    const cropDust = cropDustRate(surfKind, cropMode, spdA);
    if (cropDust > 0) {
      cropDustAcc = Math.min(3, cropDustAcc + cropDust * dt);
      const back = cropHalf * .7 * Math.sign(iSpeed || 1);
      while (cropDustAcc >= 1) { cropDustAcc -= 1;
        spawnDust(ix - Math.sin(ih) * back, gy, iz - Math.cos(ih) * back,
          -Math.sin(ih) * iSpeed, -Math.cos(ih) * iSpeed,
          cropDustStrength(cropMode, spdA), false, surfKind); } }
    else cropDustAcc = 0;
    // Drive68: nearest ambient body in crop kicks pollen too (a
    // loose horse fleeing through sarson shook plants silently).
    const ambMode = ambHorse ? 'horse' : 'foot';
    const ambDust = ambStr > 0
      ? cropDustRate('crop', ambMode, ambSpd) : 0;
    if (ambDust > 0) {
      ambDustAcc = Math.min(3, ambDustAcc + ambDust * dt);
      while (ambDustAcc >= 1) { ambDustAcc -= 1;
        spawnDust(ambX, heightAt(ambX, ambZ), ambZ, 0, 0,
          cropDustStrength(ambMode, ambSpd), false, 'crop'); } }
    else ambDustAcc = 0; }
  updateDetail(dt, ix, iz, ih, input); // drive10 lights/contact/fog/steps
  enableCastShadows(dt); // drive10 real character shadows, blob hidden
  // Drive28 B5 stride-match, Drive32 w07 re-measured (heroGait.ts):
  // Walk authored 1.46 ✓, Run is an 8.3 m/s sprint clip — old 4.22
  // skated ~98% at sprint cap. Compromise RUN_AUTHORED 5.9 halves
  // skate to ~41% at 134spm; true fix is a ~4.5 m/s Run clip.
  // Signed total ground speed (incl. slide) so reverse/backpedal and
  // bail scramble match velocity; no moonwalk, no statue-glide.
  if (!onFoot || entry) { // seated/entry: B5 tilt must not leak in
    if (jcAirW > 0) { jcAirW = 0; jcAirPhase = 0; hero.setJumpCrouch(0, 0, 0, 0); }
    const kOff = 1 - Math.exp(-dt * 10);
    b5Pitch += (0 - b5Pitch) * kOff; b5Roll += (0 - b5Roll) * kOff;
    b5Lift += (0 - b5Lift) * kOff; b5YawRate = 0;
  }
  // w07: rate lives in action timeScale (setRate), mixer gets REAL
  // dt — was dt*b5Rate, which stretched the .15s gait crossfade to
  // .62s at walk-start rate .24 (statue blend) and compressed it at
  // sprint. heroLife/cloth already took real dt. Entry/seated set
  // their own rate; on foot we own it here.
  // Drive79 laneE: retained Walk/Run clip settles in air (x.35)
  // instead of cycling at ground cadence; warp speed damped too.
  // Drive87: damp rides eased jcAirW, not the raw air flag —
  // hard .35/1 switch teleported clip rate 2.86x at takeoff/land.
  const airDamp = heroGait === 'Idle_Loop' ? 1 : airRateDamp(jcAirW);
  const b5Rate = gaitRate(heroGait, b5RateSpeed, !!dlg?.stage) * airDamp;
  // Drive79 laneE THE jump glitch: setFootIkEnabled was never
  // called, so the plant lock latched mid-air/mantle (soleDist
  // is origin-relative) and dragged feet to a world-fixed point
  // while the body flew — leg stretch/snap every jump. Gate it.
  hero.setFootIkEnabled(onFoot && !entry && !riding && !heroJump.air
    && jump.mode !== 'mantle' && !climb.active && !falling);
  if (onFoot && !entry) hero.setRate(climb.active // Drive61 wE climb cadence
    ? climb.state !== 'climbing' ? .6
      : Math.max(.3, Math.abs(climb.vel) / 1.43)
    : b5Rate, climb.active ? Math.abs(climb.vel) : b5RateSpeed * airDamp); // Drive64 warp speed; Drive67 climb speed truth for lean/bob
  pickupIk.restore(); // undo pickup IK before mixer (clock-spin)
  hero.update(dt, dt);
  applyPickupPose(dt); // Drive38 P01 palm-frame grips, after mixer
  // Drive42 w08: parcel transform BEFORE the probe (was ~500 lines
  // later): b5Probe read last frame's parcelMesh.position against
  // this frame's hands, inflating handParcelMm by speed*frameDt
  // (160mm at walk under the .1s dt clamp / SwiftShader capture;
  // 27mm at 60fps, 53mm at 30fps in real Chrome). FSM state is
  // stepped at frame start (updatePickup), so nothing between
  // here and the old site changes the parcel inputs.
  updateParcelMesh();
  if (onFoot) b5Probe(b5Rate); // w07 skate via heroGait.skatePct


  // Drive63 lane16: step-aside gate. Riding keeps onFoot=true (v
  // mirrors the horse), so !onFoot gates never fired for a galloping
  // horse; approachCorridor returns the narrower horse corridor
  // while riding, gaadi corridor driving, null on foot.
  const corridor = approachCorridor(onFoot, !!riding);
  // Drive30 w03 carrier routing: steer each carrier along its route;
  // NPC loop below integrates + registry-resolves (animals included,
  // so they slide around the buffalo they feed) + stride-matches.
  for (const c of carriers) {
    const n = c.npc;
    if (dlg?.npc === n || n.state === 'stagger' || n.state === 'scold'
      || n.state === 'flee' || n.state === 'dodge' || n.state === 'down') continue;
    n.state = 'carry'; // reclaim after scold->idle; route just delayed
    const step = c.route.step(dt, n.x, n.z);
    (n as any).carryLoaded = step.loaded; // Drive51 w22 empty-leg clip law
    if (step.event === 'drop') animals.dropFodder(n.x, n.z);
    // Drive38 P02: grass carry pose — steadying hand ON the bundle,
    // lean/hip-drop, free arm swings (was: bundle parented at a
    // fixed offset, Walk_Carry box arms, no hand ever touched it).
    // Weight ramps at the grass lift duration on pickup, out on
    // drop; bundle appears only as hands arrive (w>.5), never pops
    // onto the head. Bundle transform = pose loadPos/loadEuler
    // through LoadLag, still a group child so hand/lean/bundle agree.
    {
      const kind: CarryKind = c.route.def.carry === 'head'
        ? 'grass-head' : 'grass-shoulder';
      if (step.event === 'pickup') { c.carryT = 0; c.lag.reset(); }
      c.carryW = carryWeightStep(c.carryW, step.loaded ? 1 : 0, kind, dt);
      if (step.loaded) c.carryT += dt;
      if (c.carryW > .001) {
        const pose = carryPose({ kind,
          speed: Math.hypot(n.vx, n.vz),
          phase: (n as any).gaitPhase ?? n.phase,
          carryT: c.carryT, seed: carriers.indexOf(c) / 3 });
        n.person.setCarry(pose, c.carryW);
        const lp = c.lag.step(pose.loadPos, kind, dt);
        c.bundle.position.set(lp[0], lp[1], lp[2]);
        c.bundle.rotation.set(pose.loadEuler[0], pose.loadEuler[1],
          pose.loadEuler[2]);
        c.bundle.scale.setScalar(pose.loadScale);
      } else n.person.setCarry(null, 0);
      c.bundle.visible = step.loaded && c.carryW > .5;
    }
    // Drive37 W03: accel-capped steering. Velocity used to be set
    // outright: 0->1.25 m/s launch, 1.25->0 stop at drop/gather and
    // instant direction snaps at waypoint corners, all in one frame
    // while the clip faded in over .15 s (launch/corner skate).
    // Approach rounds corners and eases into the pause; a loaded
    // carrier accelerates slower than an empty one.
    const dx = step.tx - n.x, dz = step.tz - n.z, d = Math.hypot(dx, dz) || 1;
    // Drive239 W1: route cruise feels crop/mud/water; loaded x.92 soft.
    const gF = npcFactorAt(n);
    let wx = dx / d * step.speed * gF, wz = dz / d * step.speed * gF;
    let accel = step.loaded ? NPC_ACCEL_CARRY : NPC_ACCEL_CARRY_EMPTY;
    if (step.speed <= 0) { wx = 0; wz = 0; accel = NPC_ACCEL_CARRY_EMPTY; }
    // Gaadi/horse bearing down: sidestep off the lane, route resumes
    // after. Drive44 w12: only in the path corridor, laterally out.
    // lane16: no step.speed gate — a carrier paused gathering/
    // dropping (speed 0, timer-based pause) in the path is a standing
    // villager and steps aside the same; route resumes after.
    if (corridor !== null && shouldDodge(n.x, n.z, v.x, v.z, v.heading, v.speed, corridor)) {
      // Drive239 W1: never sidestep a loaded carrier into the canal
      // or a baad fence — flip side once, else brace (stop, face gaadi).
      let dv = dodgeVelocity(n.x, n.z, v.x, v.z, v.heading, v.speed, 1.6,
        Math.sin(n.phase) >= 0 ? 1 : -1);
      if (!npcSidestepOk(n.x, n.z, dv.vx, dv.vz, npcGroundSamplers)) {
        const flip = dodgeVelocity(n.x, n.z, v.x, v.z, v.heading, v.speed, 1.6,
          Math.sin(n.phase) >= 0 ? -1 : 1);
        dv = npcSidestepOk(n.x, n.z, flip.vx, flip.vz, npcGroundSamplers)
          ? flip : { vx: 0, vz: 0 }; // braced: both sides bad
      }
      wx += dv.vx; wz += dv.vz;
      accel = NPC_ACCEL_SIDESTEP;
    } else if (corridor !== null) { // Drive61 wB low-speed sidestep
      const av = lowSpeedAvoid(n.x, n.z, v.x, v.z, v.heading, v.speed,
        Math.sin(n.phase) >= 0 ? 1 : -1, Math.min(1.7, corridor));
      if (av && npcSidestepOk(n.x, n.z, av.vx, av.vz, npcGroundSamplers))
        { wx += av.vx; wz += av.vz; accel = NPC_ACCEL_SIDESTEP; }
    }
    ({ vx: n.vx, vz: n.vz } = approachVelocity(n.vx, n.vz, wx, wz, accel, dt));
    // Drive32 w04 statue/skate glide: route cruise (1.05/1.25) + the
    // 1.6 sidestep stacked to 2.85 m/s, past what Walk_Carry can
    // stride-match (rate cap 3.2 x authored .62 = 1.98 m/s for the
    // woman GLB) — feet skated ~30% through every vehicle pass.
    // Cap at the dodge speed the gait law already stride-matches.
    ({ vx: n.vx, vz: n.vz } = capVelocity(n.vx, n.vz, NPC_DODGE_SPEED));
  }

  // NPC separation: idle/strolling villagers gently ease apart under 1.1m
  // so the cast never stands inside each other. Talking/flee/stagger (and
  // dodge/scold) NPCs are never moved — an idle neighbour takes the full
  // push instead. Small capped acceleration + a fraction-of-overlap nudge
  // (exponential approach, no overshoot) keeps it jitter-free; the heavy
  // idle damping in the loop below does the rest.
  // Drive27 W02 statue-glide: only Ramesh/Sunita GLBs carry Walk_Carry_Loop
  // (farmer/Seth/Dadi have none — FK/clip probe of public/assets/npc-*.glb),
  // so translating the others in idle pose IS the glide. They anchor here;
  // a walking neighbour takes the full push (share logic below). Snapshot
  // pre-separation pos so stride-match sees nudge displacement too.
  // Drive36 w07: px0/pz0 snapshot moved to frame start (pre-substep);
  // separation nudge + integration + collider push still counted.
  const canWalkNpc = (n: Npc) => n.person.has('Walk_Loop')
    || n.person.has('Walk_Carry_Loop'); // Drive40 plain walk baked
  for (let i = 0; i < npcs.length; i++) for (let j = i + 1; j < npcs.length; j++) {
    const a = npcs[i], b = npcs[j];
    const aFree = a.state === 'idle' && dlg?.npc !== a && canWalkNpc(a),
      bFree = b.state === 'idle' && dlg?.npc !== b && canWalkNpc(b);
    if (!aFree && !bFree) continue;
    let dx = b.x - a.x, dz = b.z - a.z;
    const d = Math.hypot(dx, dz);
    if (d >= 1.1) continue;
    if (d > .001) { dx /= d; dz /= d; }
    else { const t = i * 2.399 + j; dx = Math.sin(t); dz = Math.cos(t); } // coincident: deterministic split
    const overlap = 1.1 - d, accel = Math.min(.6, overlap * .9) * dt; // verifier: stronger accel overshot to 1.7m
    const nudge = overlap * Math.min(1, dt * .8);
    const share = aFree && bFree ? .5 : 1; // solo push when the other is anchored
    if (aFree) { a.vx -= dx * accel * (share * 2); a.vz -= dz * accel * (share * 2);
      a.x -= dx * nudge * share; a.z -= dz * nudge * share; }
    if (bFree) { b.vx += dx * accel * (share * 2); b.vz += dz * accel * (share * 2);
      b.x += dx * nudge * share; b.z += dz * nudge * share; }
    for (const [n, free] of [[a, aFree], [b, bFree]] as const) { // cap idle speed
      if (!free) continue;
      const sp = Math.hypot(n.vx, n.vz);
      if (sp > 1.1) { n.vx *= 1.1 / sp; n.vz *= 1.1 / sp; }
    }
  }

  nearNpc = null;
  let npcSplashBudget = 2; // Drive239 W1: nearest-2 splash cap/frame
  for (const n of npcs) {
    const dx = n.x - v.x, dz = n.z - v.z, d = Math.hypot(dx, dz);
    const talking = dlg?.npc === n;
    // Drive44 w12: talkableState adds 'carry' (carrier lines were
    // unreachable dead dialogue); LOS gate stops T-talk through a
    // house wall (staging then walked the hero into the wall).
    if (onFoot && !dlg && !pickupBusy() && d < DLG_TALK_RANGE && !climb.active && foot.offset < 1 && talkableState(n.state) && // Drive51 w10; Drive61 wE no roof talk
        !losBlocked(v.x, v.z, n.x, n.z) &&
        (!nearNpc || d < Math.hypot(nearNpc.x - v.x, nearNpc.z - v.z))) nearNpc = n;
    const isDadi = /Phoolwati/.test(n.name);
    // Drive239 W1: ground factor once per NPC per frame.
    const gF = npcFactorAt(n);
    (n as any).gF = gF; // __state probe
    if (!isDadi && (n.state === 'idle' || n.state === 'scold') && !talking
        && corridor !== null
        && !shouldDodge(n.x, n.z, v.x, v.z, v.heading, v.speed, corridor)) {
      // Drive61 wB: rolling gaadi (lane16: or walking horse) at
      // walking pace — sidestep out instead of standing till contact.
      const av = lowSpeedAvoid(n.x, n.z, v.x, v.z, v.heading, v.speed,
        Math.sin(n.phase) >= 0 ? 1 : -1, Math.min(1.7, corridor));
      if (av) {
        n.state = 'dodge'; n.t = .8;
        n.vx = av.vx; n.vz = av.vz;
        (n as any).dodgeVx = av.vx; (n as any).dodgeVz = av.vz;
      }
    }
    if (!isDadi && (n.state === 'idle' || n.state === 'scold') && !talking
        && corridor !== null
        && shouldDodge(n.x, n.z, v.x, v.z, v.heading, v.speed, corridor)) {
      // B6: dodge capped at what Walk_Carry can stride-match; no
      // clip = short lean-hop. Drive44 w12: lateral escape out of
      // the corridor (radial = sprint down the lane), trigger range
      // scales with speed, bystanders behind/beside no longer
      // scatter, and a scolding villager no longer stands in the
      // road to be hit.
      const cap = canWalkNpc(n) ? npcDodgeCap(NPC_DODGE_SPEED, gF) : NPC_LEANHOP_SPEED;
      const dv = dodgeVelocity(n.x, n.z, v.x, v.z, v.heading, v.speed, cap,
        Math.sin(n.phase) >= 0 ? 1 : -1);
      n.state = 'dodge'; n.t = .8; n.vx = dv.vx; n.vz = dv.vz;
      (n as any).dodgeVx = dv.vx; (n as any).dodgeVz = dv.vz; // w12 sustained step
    }
    if (n.t > 0 && n.state !== 'down') {
      n.t -= dt;
      if (n.t <= 0) { if (n.state === 'stagger') { n.state = 'scold'; n.t = 2.5; } else n.state = 'idle'; }
    }
    // Drive61 wB ragdoll-lite step: tumble/slide/down/get-up owns
    // velocity while active; landing thud, then scold on rising.
    const crush = (n as any).crush as CrushBody | undefined;
    if (crush) {
      const ev = stepCrush(crush, dt);
      n.vx = crush.vx; n.vz = crush.vz;
      if (ev === 'landed' && Math.hypot(n.x - v.x, n.z - v.z) < 30)
        audio.crash(crush.tier === 'severe' ? .5 : .32,
          Math.hypot(n.x - v.x, n.z - v.z),
          crashSpatial(v.x, v.z, v.heading, n.x, n.z).pan, 'body'); // lane15 landing body + pan Drive91 sign fixed
      if (crush.phase === 'done') {
        (n as any).crush = undefined;
        if (n.state === 'down') { n.state = 'scold'; n.t = 2.5; n.vx = 0; n.vz = 0; }
      }
    }
    // Village life: idle cast strolls a few metres around home, pauses,
    // looks about. Pauses for the player / when they are the parcel target
    // nearby, so delivery never becomes a chase.
    if (n.state === 'idle' && !talking && n !== helperNpc && cast.includes(n) && /Ramesh|Sunita/.test(n.name)
        && !(n.name === 'Ramesh' && opening.suppressHud && opening.beat !== 'ride')) { // w31 hold mark
      const waitForPlayer = strollWait(d, onFoot, carrying && missionTarget() === n); // Drive42 w10: ambient 3.4m, parcel target 7m
      const stroll = strollProfile(n.name); // Drive70 lane03 per-person
      n.strollT -= dt;
      if (!waitForPlayer && n.strollT <= 0) {
        n.strollT = stroll.pauseMin + Math.random() * stroll.pauseSpan;
        // Drive239 W1: validated target — never inside a house OBB,
        // deep water or johad; <=4 resamples, else stay put.
        for (let tries = 0; tries < 4; tries++) {
          const a = Math.random() * Math.PI * 2, r = Math.random() * stroll.radius;
          const tx = n.home[0] + Math.sin(a) * r;
          const tz = n.home[1] + Math.cos(a) * r;
          const okT = npcTargetOk(tx, tz, npcGroundSamplers);
          if (okT || tries === 3) {
            n.tx = okT ? tx : n.x; n.tz = okT ? tz : n.z; break;
          }
        }
      }
      const sx = n.tx - n.x, sz = n.tz - n.z, sd = Math.hypot(sx, sz);
      // Drive37 W03: seek cruise eases inside 1 m + accel cap, so the
      // stroll arrives instead of accelerating to .35 m out and
      // damp-gliding .57 m past the stop zone (sim: 3 m stroll ended
      // at 3.22 m, still walking 5.6 s). Cruise .95 vs idle damp
      // equilibrium ~.85 m/s = 1.33 steps/s amble.
      if (!waitForPlayer && sd > .12) {
        const want = seekVelocity(n.x, n.z, n.tx, n.tz, stroll.cruise * gF);
        ({ vx: n.vx, vz: n.vz } = approachVelocity(
          n.vx, n.vz, want.vx, want.vz, NPC_ACCEL_STROLL, dt));
      }
    }
    // Home-return only for walkers: farmer/Seth/Dadi easing home in idle/
    // sitting pose was the long statue-glide. Displaced non-walkers stay
    // put (knock/stagger still moves them; scold plays where they land).
    // B6: Tau/Seth have Walk_Carry now (transplanted GLBs), so a
    // displaced station NPC walks home instead of anchoring forever;
    // stroll stays Ramesh/Sunita-only (watering/chai stations).
    // Drive71 lane16: threshold is per-person (npcGait) — Amro was
    // missing from the station regex and stranded displaced.
    // Steering to a capped cruise, not accel~distance: flee accel
    // 0.6*dist toward a home 16 m away reached ~9 m/s in Idle pose
    // (hijack driver = farmer GLB) — the worst remaining statue-glide.
    const homeDist = Math.hypot(n.home[0]-n.x, n.home[1]-n.z);
    if (canWalkNpc(n) && n.state === 'idle' && !talking && n !== helperNpc &&
        !(n.name === 'Ramesh' && opening.suppressHud && opening.beat !== 'ride') &&
        homeDist > homeReturnThreshold(n.name)) {
      const want = seekVelocity(n.x, n.z, (n as any).detour?.tx ?? n.home[0], (n as any).detour?.tz ?? n.home[1], NPC_HOME_SPEED * gF);
      ({ vx: n.vx, vz: n.vz } = approachVelocity(
        n.vx, n.vz, want.vx, want.vz, NPC_ACCEL_HOME, dt)); // W03
    }
    if (n.state === 'flee') {
      const want = seekVelocity(n.x, n.z, (n as any).detour?.tx ?? n.home[0], (n as any).detour?.tz ?? n.home[1], npcDodgeCap(NPC_DODGE_SPEED, gF));
      ({ vx: n.vx, vz: n.vz } = approachVelocity(
        n.vx, n.vz, want.vx, want.vz, NPC_ACCEL_FLEE, dt)); // W03: was exp steer, 6 m/s^2 peak
      ({ vx: n.vx, vz: n.vz } = capVelocity(n.vx, n.vz, NPC_DODGE_SPEED));
    }
    // Drive44 w12: dodge velocity was set once then damped at
    // .08^dt — total travel capped ~0.6 m however fast the gaadi,
    // so the villager shuffled and stayed in the footprint. Sustain
    // the stored escape velocity for the dodge duration (accel-
    // capped, damp-exempt below); idle damp stops them after.
    if (n.state === 'dodge' && (n as any).dodgeVx !== undefined)
      ({ vx: n.vx, vz: n.vz } = approachVelocity(n.vx, n.vz,
        (n as any).dodgeVx, (n as any).dodgeVz, NPC_ACCEL_SIDESTEP, dt));
    // B6: knock/shove translation cap — 8 m/s stagger with 0.08 damp
    // slid ~3 m in Idle pose; capped lean-scramble travels ~1.2 m.
    if (n.state === 'stagger') // wB: knockback above stride cap is real, decays with body
      ({ vx: n.vx, vz: n.vz } = capVelocity(n.vx, n.vz,
        Math.max(NPC_STAGGER_CAP, (n as any).knockSpd ?? 0)));
    // w55: horn startle adds 1.6 m/s to existing velocity uncapped;
    // past 2.0 the clip rate cap (3.2 x authored) skates. Cap dodge too.
    if (n.state === 'dodge')
      ({ vx: n.vx, vz: n.vz } = capVelocity(n.vx, n.vz, NPC_DODGE_SPEED));
    // Drive36 w07: universal stride cap — idle/carry/scold had none,
    // so slow-bumper carry (0.6 x traffic 5.5-10 m/s) translated at
    // 3.3-6.0 m/s against a clip that strides ~2.0 (40-67% skate).
    // Drive61 wB: crush body velocity is momentum, not gait — the
    // stride cap must not delete knockback (the old bug).
    if (!(n as any).crush)
      ({ vx: n.vx, vz: n.vz } = capVelocity(n.vx, n.vz, NPC_DODGE_SPEED));
    if (talking || isDadi) { n.vx = 0; n.vz = 0; } // Dadi seated: never translates
    if (isDadi) { n.x = n.home[0]; n.z = n.home[1]; } // pin: separation/knock cannot slide her
    if (onFoot && !talking && d > .01 && d < .7) { // no body interpenetration
      v.x = n.x - dx / d * .7; v.z = n.z - dz / d * .7; }
    n.x += n.vx * dt; n.z += n.vz * dt;
    // Drive9: NPCs resolve against the world — a knocked/staggering
    // villager must not stagger through a house wall.
    for (let pass = 0; pass < 12; pass++) { // w09 deepest-only
      const push = registryContacts(n.x, n.z, .35, undefined, 1.7,
        { skipLowSteppable: true,
          onPushable: (id: string) => id.endsWith(':cone') // Drive86, see above
            ? (knockRoadProp(id, n.vx, n.vz, n.x, n.z, true, 75), true)
            : false })[0];
      if (!push) break;
      n.x += push.nx * push.pen; n.z += push.nz * push.pen;
    }
    // Drive239 W1: stuck detector (commanded intent proxy vs actual
    // displacement after collider push); detour overrides stroll
    // target, home/flee read (n as any).detour in their seek calls.
    {
      const st = ((n as any).stuck ??= npcStuckInit());
      const actual = dt > 0 ? Math.hypot(n.x - ((n as any).px0 ?? n.x),
        n.z - ((n as any).pz0 ?? n.z)) / dt : 0;
      const commanded = (n.state === 'idle' || n.state === 'flee'
        || n.state === 'carry') ? Math.hypot(n.vx, n.vz) : 0;
      const goal = n.state === 'flee'
        || homeDist > homeReturnThreshold(n.name)
        ? { tx: n.home[0], tz: n.home[1] } : { tx: n.tx, tz: n.tz };
      const det = (talking || isDadi || (n as any).crush) ? null
        : npcStuckStep(st, dt, n.x, n.z, goal.tx, goal.tz,
            commanded, actual, n.phase);
      (n as any).detour = det;
      if (det && n.state === 'idle') { n.tx = det.tx; n.tz = det.tz; }
    }
    // Drive32 w04: Dadi re-pin AFTER collider push — the pin above ran
    // before integration/push, so a push slid her seated pose off the
    // charpai for a frame, then next frame's pin snapped her back
    // (1-frame statue glide + jitter). Seated = never translates.
    if (isDadi) { n.x = n.home[0]; n.z = n.home[1]; }
    // W03: carry exempt — route steering owns the velocity now, and
    // the .08 knock damp against the accel cap would cap carriers at
    // ~.78 m/s instead of their 1.05/1.25 cruise.
    const damp = (n as any).crush ? 1 // wB ground friction in stepCrush owns decay
      : Math.pow(n.state === 'carry' || n.state === 'dodge' ? 1 // w12 dodge sustained above
      : n.state === 'flee' ? .55 : n.state === 'idle' ? .25 : .08, dt);
    n.vx *= damp; n.vz *= damp;
    // Stride-match on ACTUAL frame displacement (separation nudge +
    // integration + collider push), not post-damp velocity: the old sp
    // under-read ground speed, so feet skated and nudges glided uncounted.
    const evx = dt > 0 ? (n.x - ((n as any).px0 ?? n.x)) / dt : 0;
    const evz = dt > 0 ? (n.z - ((n as any).pz0 ?? n.z)) / dt : 0;
    const sp = Math.hypot(evx, evz);
    // Drive239 W1: wading splash, hero dust pool water variant.
    // Cap 2 NPCs/frame; rate 4/s each. Wet darkening NOT wired.
    const nDepth = waterDepthAt(n.x, n.z);
    if (nDepth > .04 && sp > .3 && !isDadi && npcSplashBudget > 0) {
      (n as any).splashAcc = ((n as any).splashAcc ?? 0) + dt * 4;
      while ((n as any).splashAcc >= 1) {
        (n as any).splashAcc -= 1; npcSplashBudget--;
        spawnDust(n.x, heightAt(n.x, n.z) + nDepth, n.z,
          -evx, -evz, 0.5, true, 1);
        if (npcSplashBudget <= 0) break;
      }
    }
    // Smooth facing: movement dir, else turn to a nearby on-foot player,
    // else slow look-around drift. No more snap-facing at any distance.
    // Drive10 clock-spin fix companion: idle look-around was ±0.5 rad
    // (±28°) whole-body sway — reads as rotating. Head/neck look layer
    // in assets.ts does the looking; body only drifts ±0.16 rad, slow.
    const isDadiEarly = isDadi; // Drive25 W27 C3
    // Drive32 v06 Dadi scatter wired: fast closing gaadi (player's or
    // traffic) -> she STANDS in front of the charpai + scolds 2.5s ->
    // reseats. Group lift drops .16->0 with the clip (was: scolding
    // sitting forever, B45 stand never wired). Talking pauses scatter.
    if (isDadi) {
      const threat = talking ? null : corridor !== null // lane16: ridden horse too
        ? { x: v.x, z: v.z, speed: v.speed, heading: v.heading }
        : seatThreat(n.x, n.z);
      dadiSeatNpc.step(dt, threat, !!seatReg.byId('dadi-charpai')?.displaced); // lane07: no float over knocked charpai
      if (dadiSeatNpc.state === 'standing-scold'
          && dadiPrevSeatState !== 'standing-scold')
        say('Dadi Phoolwati: Arey! Charpai ke paas gaadi?! Dheere chala, daakiya!');
      dadiPrevSeatState = dadiSeatNpc.state;
    }
    const dadiLiftY = isDadi ? dadiPose().yOff * dadiSeatNpc.lift : 0;
    // B6 walk hysteresis enter .08 / exit .05 (npcGait law): .34/.22
    // tails still translated in Idle pose past the L1 0.05 m/s gate.
    // Stagger never walks: knock reads lean-scramble, not a stroll.
    // w55: stagger above 0.9 m/s plays Walk_Carry as a scramble instead
    // of statue-sliding in Idle at up to the stagger cap; below 0.9 the
    // lean carries it. Talking/Dadi still never walk.
    const walking = npcWalking(!!(n as any).walking, sp, canWalkNpc(n),
      talking || isDadiEarly || n.state === 'down'
      || (n.state === 'stagger' && sp < .9));
    (n as any).walking = walking; (n as any).sp = sp; // __state probe
    // W03: clip rate from filtered gait speed (push-out spikes must
    // not lurch the legs); sway phase integrated from cadence so the
    // body roll stays locked to the steps at any speed (was fixed
    // sin(simT*7), in sync only by accident at one pace).
    const gsp = gaitSpeed((n as any).gsp ?? 0, walking ? sp : 0, dt);
    (n as any).gsp = gsp;
    const carryClip = useCarryClip(n.state, (n as any).carryLoaded,
      n.person.has('Walk_Carry_Loop')); // w22: empty return = Walk_Loop arms
    // Drive61 wA cadence variation: authored/cadenceMul bounds
    // added slide to <=1.8% (npcVariant) while desyncing groups.
    const walkRate = npcWalkRate(gsp,
      // Drive80 laneG: x heightMul — the group is scaled by it in
      // personMesh, so the clip's ground speed at rate 1 scales by
      // the same factor; without this a 1.02 villager slides -2%.
      authoredWalk(n.name, carryClip) * npcVariant(n.name).heightMul
        / npcVariant(n.name).cadenceMul); // Drive40
    (n as any).gaitPhase = ((n as any).gaitPhase ?? n.phase)
      + (walking ? dt * walkRate * Math.PI * (carryClip ? 1 : 1.5) : 0); // 2 steps/loop: carry 2s, Walk_Loop 1.333s
    // Drive44 w14: authored station beats (Tau/Seth/Amro) own the
    // standing facing/clip/rate; attentive pause when the player
    // stands close on foot. Movement/talk/player-facing below still
    // override the beat yaw, walking/talk/greet override its clip.
    (n as any).attentive = onFoot && !talking
      ? attentiveLatch(!!(n as any).attentive, d) : false;
    const beat = stationBeat(n.name, simT, n.phase, !!(n as any).attentive);
    (n as any).beatId = beat?.id ?? null; // __state capture probe
    // Drive56 w09: blended beat facing (turn centred on the beat
    // boundary) instead of the raw yawOff step of up to 1.15 rad
    // in the clip-cut frame; mid-beat is the authored offset.
    const beatYaw = beat ? stationBeatYaw(n.name, simT, n.phase,
      !!(n as any).attentive) ?? beat.yawOff : 0;
    let wantYaw = isDadiEarly ? Math.PI // seated: body fixed, head layer only
      : beat ? Math.PI + beatYaw + Math.sin(simT * .18 + n.phase) * .06
      : ((n as any).baseYaw ?? Math.PI) + Math.sin(simT * .18 + n.phase) * .16;
    if (sp > .25 && !isDadiEarly && n.state !== 'down') { wantYaw = Math.atan2(evx, evz); (n as any).baseYaw = wantYaw; }
    else if (n.state === 'down') wantYaw = n.yaw; // lying body does not spin to travel dir
    else if (n === helperNpc && (n as any).pushYaw !== undefined)
      wantYaw = (n as any).pushYaw; // Drive36 w07: face the gaadi, not the player
    else if (!isDadiEarly && (talking || n.state === 'scold' || (onFoot && d < 6) || simT < ((n as any).lookUntil ?? 0))) wantYaw = Math.atan2(v.x - n.x, v.z - n.z); // drive10 horn look
    let dy = ((wantYaw - n.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    // Turn fast while translating (slow dt*3.2 yaw = sideways glide);
    // keep the gentle rate only when standing/talking.
    // w55: 7/s yaw left 38 cm of sideways glide on a perpendicular
    // 2 m/s dodge (feet stride along facing, body travels across it);
    // 16/s cuts that to ~17 cm (w55.test.ts sim). Standing rates same.
    n.yaw += dy * Math.min(1, dt * (talking ? 3 : sp > .25 ? 16 : 3.2));
    // No group bob while walking: Walk_Carry pelvis already bobs .73->.81
    // (FK probe); the extra fixed-phase .045 lifted feet off the ground.
    // w55: idle group bob was +-1.2 cm of whole-body lift/sink with feet
    // planted (procedural breath/weight-shift already gives idle life);
    // keep only the stagger-scramble bob. Walk clip ankle/ball sit
    // ~2-2.5 cm lower than Idle (FK probe w55), so ease a +2 cm lift
    // in while walking instead of feet sinking at gait start.
    const bob = isDadiEarly || walking ? 0
      : sp > .25 ? Math.abs(Math.sin(simT * 9 + n.phase)) * .03 * Math.min(1, sp)
      : 0;
    const liftT = walking ? .02 : 0;
    (n as any).lift = ((n as any).lift ?? 0)
      + (liftT - ((n as any).lift ?? 0)) * Math.min(1, dt * 6);
    // Dadi air-sit fix (FK probe, npc-dadi.glb): Sitting pelvis y=.475,
    // ankle y=.055, pelvis .291 behind group origin. Charpai rope top
    // .529 (testLoop charpai strips .515+.014). Old +.42 put buttocks
    // ~.80, i.e. .27 above the rope, feet dangling over the bed.
    // +.16 => pelvis .635, buttock underside (~pelvis-.11) on the rope;
    // z-.42 toward her facing edge (yaw PI, bed half-width .485) puts
    // pelvis .13 inside the edge and feet/knees clear of the bed side,
    // dangling as a short elder's would on a .53 charpai.
    // B6: Dadi placement from B45 seat registry pose (bit-identical
    // +.16/-.42); blob shadow compensated back to the ground under
    // the charpai centre — it floated +0.18 m, disc slicing the legs.
    if (isDadiEarly) n.person.setBlobGroundOffset(
      heightAt(n.x, n.z) * dadiSeatNpc.lift - dadiLiftY, -.42); // w55 absolute seat datum
    const cPose = (n as any).crush ? crushPose((n as any).crush) : null;
    // Drive239 W1: slope pose — body leans with bund/bank gradient,
    // feet ride max stride sample (no furrow pop), eased.
    const slope = (isDadiEarly || cPose) ? null
      : npcSlopePose(heightAt, n.x, n.z, n.yaw);
    const spPrev = (n as any).slopePose ?? { pitch: 0, roll: 0 };
    if (slope) {
      const k = Math.min(1, dt * 6);
      spPrev.pitch += (slope.pitch - spPrev.pitch) * k;
      spPrev.roll += (slope.roll - spPrev.roll) * k;
      (n as any).slopePose = spPrev;
    }
    n.person.group.position.set(n.x,
      (slope ? slope.feetY : heightAt(n.x, n.z))
        * (isDadiEarly ? 1 - dadiSeatNpc.lift : 1)
        + bob + dadiLiftY + (isDadiEarly ? 0 : ((n as any).lift ?? 0))
        + (cPose ? cPose.yOff : 0),
      n.z + (isDadiEarly ? -.42 : 0));
    n.person.group.rotation.order = 'YXZ'; // body-frame pitch/roll
    n.person.group.rotation.y = n.yaw;
    // Non-walkers displaced by knock/dodge/flee lean into the motion
    // (body-frame pitch/roll, capped) so it reads stagger, not statue.
    const lean = !walking && !isDadiEarly && sp > .25 ? Math.min(.18, sp * .09) : 0;
    const fwdDot = sp > .01 ? (evx * Math.sin(n.yaw) + evz * Math.cos(n.yaw)) / sp : 0;
    const sideDot = sp > .01 ? (evx * Math.cos(n.yaw) - evz * Math.sin(n.yaw)) / sp : 0;
    // W03: slight forward pitch grows with pace (stroll ~1.4deg, flee
    // ~4deg) — upright-at-2 m/s reads as gliding on a travelator.
    n.person.group.rotation.x = cPose ? cPose.pitch
      : walking && !isDadiEarly
      ? Math.min(.07, gsp * .03) * Math.max(0, fwdDot) + spPrev.pitch
      : lean * fwdDot + (isDadiEarly ? 0 : spPrev.pitch);
    n.person.group.rotation.z = cPose ? cPose.roll
      : walking
      ? Math.sin((n as any).gaitPhase) * .018 * Math.min(1, gsp / .8)
        + spPrev.roll
      : lean ? -lean * sideDot : Math.sin(simT * .8 + n.phase) * .008
        + (isDadiEarly ? 0 : spPrev.roll);
    // Drive10 shipped clips: RamRam greeting on talk start, talking loop
    // in dialogue, idle life (farmer watering / Seth pouring chai) when
    // standing about; setAnim falls back to Idle_Loop for missing clips
    // (hero/dadi/postman have no talking loop — procedural talk layer in
    // assets.ts carries them, clock-spin fix untouched).
    const greet = simT >= ((n as any).greetFrom ?? 0)
      && simT < ((n as any).greetUntil ?? 0) && !isDadiEarly; // Drive44 w12 rippled wave
    // Drive44 w14: was Tau watering forever / Seth 9 s toggle / Amro
    // permanent Idle; stationBeat cycles authored work/rest/talk/
    // greet beats (stationIdle.ts). Non-stations keep plain idle.
    const idleLife = beat ? beat.clip
      : isDadiEarly ? 'Sitting_Idle_Loop' : 'Idle_Loop';

    // B6 Dadi regression + Drive32 v06: clip+lift from SeatedNpc —
    // Sitting only while seated (lift 1), Idle on ground while scolding.
    // w02: Tau/Ramesh have no Idle_Talking_Loop — has() guard below.
    // B6 Dadi regression: knock/shove stagger->scold fell through to
    // Idle_Loop at +0.16 m (standing ON the charpai). Drive32 v06:
    // clip+lift both come from SeatedNpc — Sitting only while seated
    // (lift 1), Idle standing on the ground (lift 0) while scolding.
    n.person.setRate(walking ? walkRate // w55 + W03 filtered gait speed
      : beat && n.state === 'idle' && !talking && !greet ? beat.rate : 1);
    n.person.setAnim(isDadiEarly
      ? (talking && dadiSeatNpc.state === 'seated'
          ? dadiPose().talkClip : dadiSeatNpc.clip)
      : walking ? (carryClip ? 'Walk_Carry_Loop' : 'Walk_Loop') // Drive40 empty-hand swing
      : greet ? 'RamRam_Greeting'
      : talking ? (n.person.has('Idle_Talking_Loop') ? 'Idle_Talking_Loop' : 'Idle_Loop')
      : n.state === 'idle' ? idleLife : 'Idle_Loop');
    // Stride-match (npcGait): rate = ground/authored per cast member,
    // clamp [0.08, 3.2]; translation caps keep sp stride-matchable so
    // slide stays <2% from stroll tail to dodge/flee. dt-scaled; real
    // dt passed for cloth springs.
    n.person.update(dt, dt); // w55 timeScale stride-match
    // Drive79 laneP hit-reaction pose clock (assets layer).
    if ((n as any).hitT !== undefined && (n as any).hitT < 1) {
      (n as any).hitT += dt;
      const hp = hitReactPose((n as any).hitT,
        (n as any).hitMag ?? .7, (n as any).hitSide ?? 1);
      n.person.setHitReact(hp.weight > 0 ? hp : null);
    }
    // Drive86 staged NPC pin LAST in its iteration: AI/separation/
    // collider pushes above cannot move the rendered staged pose,
    // and the hit-react clock is re-held at REACT_HOLD_T.
    if (stagedNpc && n === stagedNpc.npc) pinStagedNpc(true);
  }
  if (dlg && (Math.hypot(dlg.npc.x - v.x, dlg.npc.z - v.z) > 4.5 || !onFoot)) closeDlg();
  if (dlg && !dlg.stage) { // hero turns to face speaker (staging faces travel)
    const want = Math.atan2(dlg.npc.x - v.x, dlg.npc.z - v.z);
    let dy = ((want - v.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    v.heading += dy * Math.min(1, dt * 5);
  }
  applyTalkLife(dt); // after hero/NPC transforms are written; render-only
  if (onFoot && !entry && !riding) // Drive60 w08 crouch hunch + air lean
    hero.group.rotation.x += crouchPose(heroCrouch.amount).pitch
      + jumpPose(heroJump).pitch;
  // h14: contextual vehicle prompt — E-hijack existed with zero teaching.
  let vehPrompt = '', vehAction: typeof promptAction = null;
  let enterDist = Infinity; // Drive63 lane02 legal gaadi surface dist (closer-gaadi guards)
  const tap = COARSE ? 'Tap ' : ''; // drive8: touch prompts say Tap, not key names alone
  if (!onFoot && !dlg && !entry && !carrying && Math.hypot(DAKGHAR.x - v.x, DAKGHAR.z - v.z) < 5) {
    vehPrompt = tap + exitLbl() + ' — utar ke parcel uthao'; vehAction = 'exit'; }
  else if (!onFoot && !dlg && !entry && carrying) { // W33: seated at target prompted nothing
    const mp0 = missionPoint();
    if (Math.hypot(mp0.x - v.x, mp0.z - v.z) < 5) {
      vehPrompt = tap + exitLbl() + ' — utar ke ' + (missionKind === 'door' ? 'parcel darwaze par chhodo' : mp0.name + ' se baat karo');
      vehAction = 'exit'; } }
  if (onFoot && !riding && !sit.seat && !dlg && !pickupBusy() && !heightBlocked()) { // Drive25 NPC; Drive62 lane12 roof: no enter prompt; Drive52 grasp; Drive59 w03 no enter prompt while riding/seated (E dismounts/stands first)
    // drive17: prompt mirrors tryEnter legality — a LEGAL candidate
    // (not rolling/fast, no wall between) always wins the prompt, and
    // refusal reasons (rolling / too fast / deewar) are only shown when
    // E would actually refuse. Was: nearest vehicle owned the prompt,
    // so it promised 'E baitho' through a house wall and said 'rukne
    // do' while E would have entered the clear gaadi beside it.
    // Drive59 w03: same picker as tryEnter — prompt=E for the exact
    // instance E will enter/hijack, either side, all types; refusal
    // line only when E would actually refuse.
    const pick = pickEnter();
    if (pick.best) {
      vehPrompt = enterPrompt(enterLbl(), pick.best.id, pick.best.kind, COARSE);
      vehAction = 'enter'; enterDist = pick.best.surfaceDist;
    } else if (pick.refusal) {
      vehPrompt = refusalPrompt(pick.refusal, enterLbl());
      vehAction = null;
    }
  }
  const nearHorse = onFoot && !riding && !sit.seat && !dlg && !entry && !carrying // Drive63 lane02: !sit.seat mirrors tryHorse (seated E stands)
    && !pickupBusy() && !heightBlocked() && !opening.enterBlocked(carrying)
    ? animals.nearestHorse(v.x, v.z) : null; // Drive58 w02
  const horseLine = riding
    ? (COARSE ? 'Tap — ' : exitLbl() + ' — ') + 'ghode se utro · '
      + (COARSE ? '▲ dulki/canter, STOP+▲ sarpat 60, ◉ kood' // Drive64 lane15 glyphs/bindings, not dead W/Shift/Space
        : bindingLabel(settings, 'forward') + ' dulki/canter, '
          + bindingLabel(settings, 'strongBrake') + '+' + bindingLabel(settings, 'forward')
          + ' sarpat 60, ' + bindingLabel(settings, 'handbrake') + ' kood')
    : nearHorse ? (COARSE ? 'Tap — ' : enterLbl() + ' — ') + 'ghode pe chadho (ride)'
    : '';
  const houseSt = onFoot && !dlg && !entry && !riding && !sit.seat
    && !heightBlocked() && !opening.active ? houseDoorState(v.x, v.z) : null; // Drive62 lane12
  // Drive66 lane04: landmark (dakghar/haveli) door state, same gates.
  const lmSt = houseSt ? null // house state (inside/atDoor) wins
    : onFoot && !dlg && !entry && !riding && !sit.seat
      && !heightBlocked() && !opening.active
      ? landmarkDoorState(v.x, v.z) : null;
  // Drive67 lane01: far hut door state, same gates.
  const hutSt = houseSt || lmSt ? null
    : onFoot && !dlg && !entry && !riding && !sit.seat
      && !heightBlocked() && !opening.active
      ? hutDoorState(v.x, v.z) : null;
  // Drive60 w08 door prompt: same candidates B/tap act on.
  const doorPick = !(opening.active && !opening.rescued) ? pickDoor(
    doorCandidates().map(c => c.cand)) : null;
  // Drive63 lane10: at a house door houseLine already teaches E/B —
  // suppress the duplicate B line for that same door (tap = house).
  const doorLine = doorPick && !(houseSt?.atDoor
      && doorPick.id === 'house:' + houseSt.house.id)
    && !(lmSt?.atDoor && doorPick.id === 'house:' + lmSt.id)
    && !(hutSt?.atDoor && doorPick.id === 'house:' + hutSt.hut.id)
    ? doorPrompt(doorPick, COARSE ? 'Tap' : 'B') : ''; // Drive63 lane01: KeyB reserved
  const npcLine = !dlg && !entry && !sit.seat && !riding && nearNpc // Drive63 lane02 + Drive64 lane15: seated T stands, mounted T refuses — no dead talk line
    ? (COARSE ? '💬 Tap — ' : '💬 ' + bindingLabel(settings, 'talk') + ' — ') + nearNpc.name + ' se baat karo' : '';
  // Drive32 v06 seat prompt: mirrors trySeat gates (opening one-prompt
  // rule, carrying arms, speed) so the prompt never promises a refused E.
  const nearSeat = onFoot && !riding && !dlg && !entry && !carrying && !pickupBusy() && !opening.active
    && !heightBlocked() && !sit.seat && Math.abs(v.speed) <= .6 // Drive62 lane12: !riding (E dismounts) + no roof seat prompt
    ? seatReg.nearestFree(v.x, v.z, v.heading) : null;
  const seatLine = pickupBusy() ? '' : sit.seat // Drive52 w05
    ? (COARSE ? 'Tap — ' : enterLbl() + ' — ') + 'utho (stand)'
    : nearSeat ? (COARSE ? 'Tap — ' : enterLbl() + ' — ')
      + (nearSeat.type === 'charpai' ? 'charpai pe baitho' : 'chaupal pe baitho')
    : '';
  // Drive59 w01 house door prompt: mirrors tryHouse gates so E is
  // never promised where it refuses. Inside (anywhere) the exit hint
  // stays up; at the door either side E steps through.
  const anyDoorId = houseSt?.atDoor ? houseSt.house.id
    : lmSt?.atDoor ? lmSt.id
    : hutSt?.atDoor ? hutSt.hut.id : null;
  const anyLeafId = houseSt?.atDoor && houseSt.door === 'front'
    ? anyDoorId + '-front' : anyDoorId; // Drive126 front leaf
  const houseDoorShut = !!anyDoorId && !houseDoors.some(
    d => d.id === anyLeafId && d.state.target === 1
      && d.state.frac > .7); // Drive63 lane10 mirrors tryHouse
  // Drive66 lane04: no enter promise into the clay placeholder
  // (mirrors tryHouse buildingReady gate; exit/hint always show).
  const enterReady = !anyDoorId || buildingReady(anyDoorId)
    || !!(houseSt?.inside || lmSt?.inside || hutSt?.inside);
  const houseLine = houseSt?.atDoor || lmSt?.atDoor || hutSt?.atDoor
    ? !enterReady ? ''
      : (COARSE ? 'Tap — ' : enterLbl() + '/B — ')
        + (houseDoorShut ? 'darwaza kholo, andar jao' // Drive239 I1 one press walks in
          : houseSt?.inside ? 'bahar niklo (veranda)'
          : lmSt?.inside || hutSt?.inside ? 'bahar niklo'
          : lmSt?.id === 'dakghar' ? 'Dakghar ke andar jao'
          : lmSt?.id === 'haveli' ? 'Haveli ke andar jao'
          : hutSt ? 'jhopdi ke andar jao'
          : 'ghar ke andar jao')
    : houseSt?.inside
      ? 'Ghar ke andar ho — darwaze pe ' + enterLbl() + ' = bahar niklo'
      : lmSt?.inside
        ? (lmSt.id === 'dakghar' ? 'Dakghar' : 'Haveli')
          + ' ke andar ho — darwaze pe ' + enterLbl() + ' = bahar niklo'
        : hutSt?.inside
          ? 'Jhopdi ke andar ho — darwaze pe ' + enterLbl()
            + ' = bahar niklo'
          : '';
  // Drive68 lane01: at a GLB house's decorative front porch (the
  // side every mission doorstep faces) the real door is round the
  // back on the veranda — say so instead of showing nothing.
  const frontHint = !houseLine && onFoot && !dlg && !entry && !riding
    && !sit.seat && !heightBlocked() && !opening.active
    ? houseFrontHint(v.x, v.z) : null;
  const frontHintLine = frontHint
    ? frontHint.label + ' ka darwaza peeche hai — ghar ke peeche veranda se andar jao'
    : '';
  // Drive70 lane06: same wayfinding for a far hut approached from
  // behind (door round the front, no prompt at all before).
  const hutHint = !houseLine && !frontHint && onFoot && !dlg && !entry
    && !riding && !sit.seat && !heightBlocked() && !opening.active
    ? hutWrongSideHint(v.x, v.z) : null;
  const hutHintLine = hutHint
    ? hutHint.label + ' ka darwaza dusri taraf hai — ghoom ke saamne se andar jao'
    : '';
  // Drive28 B55: during the opening exactly ONE prompt may show —
  // the director's. Parcel-press legality mirrors tryParcel gates.
  const mpP = missionPoint();
  // Drive42 w19: parcel-press legality only (missions.parcelPressLegal
  // mirrors tryParcel). NPC-target range is talk-near, NOT parcel-near:
  // counting it here stole the prompt tap from the talk line and left
  // touch players no way to deliver. openingNear adds talk range below.
  // Drive47 w15: prompt mirrors the facing/LOS gates too, so it
  // never promises a press tryParcel refuses through a wall or
  // facing away. LOS/facing computed only inside press range —
  // losBlocked samples every .4m, a far target would cost hundreds
  // of collider checks per frame for a press dist already refuses.
  const parcelTx = carrying ? mpP.x
    : parcelDropped ? pickupRest[0] : DAKGHAR_PARCEL.x;
  const parcelTz = carrying ? mpP.z
    : parcelDropped ? pickupRest[2] : DAKGHAR_PARCEL.z;
  const parcelDistP = Math.hypot(parcelTx - v.x, parcelTz - v.z);
  const parcelInRange = parcelDistP < (carrying ? 3.2 : 2.6);
  const parcelNear = onFoot && !riding && !sit.seat && !entry && !dlg && !pickupBusy() && !heightBlocked() // Drive62 lane12 + Drive64 lane15 mounted/seated E dismounts/stands first
    && parcelPressLegal({ carrying, kind: missionKind, speed: v.speed,
      dist: parcelDistP,
      losClear: parcelInRange && !losBlocked(v.x, v.z, parcelTx, parcelTz),
      facingDeg: parcelInRange ? facingDegTo(parcelTx, parcelTz) : 180 });
  // w21: camera-relative bearing for the prompt arrow (HUD arrow is
  // suppressed all ride); talk-to-Amro is legal at any foot speed
  // (nearNpc has no speed gate), parcel press is not.
  const oTx = carrying ? mpP.x : parcelDropped ? pickupRest[0] : DAKGHAR.x;
  const oTz = carrying ? mpP.z : parcelDropped ? pickupRest[2] : DAKGHAR.z;
  const oRel = Math.atan2(oTx - v.x, oTz - v.z) - chase.viewYaw;
  const openingNear = parcelNear || (carrying && missionKind === 'npc'
    && onFoot && Math.hypot(mpP.x - v.x, mpP.z - v.z) < 3.2);
  const openingOwnsPrompt = opening.active && !opening.rescued; // w31
  const openingPrompt = openingOwnsPrompt && !dlg ? opening.prompt({
    coarse: COARSE, carrying, onFoot, near: openingNear,
    targetDist: Math.hypot(oTx - v.x, oTz - v.z),
    targetName: carrying ? mpP.name : 'Dakghar',
    bearingDeg: -Math.atan2(Math.sin(oRel), Math.cos(oRel)) * 180 / Math.PI,
    enterNear: vehAction === 'enter',
    labels: { enter: bindingLabel(settings, 'enter'),
      exit: bindingLabel(settings, 'exit'),
      talk: bindingLabel(settings, 'talk') }, // w13 current bindings
    tooFast: onFoot && !carrying && Math.abs(v.speed) >= 2.2
      && Math.hypot(DAKGHAR.x - v.x, DAKGHAR.z - v.z) < 3.2 }) : null;
  // Outside the opening, parcel press still needs its prompt.
  const parcelLine = !openingOwnsPrompt && parcelNear
    ? (COARSE ? 'Tap — ' : enterLbl() + ' — ') + (carrying ? 'parcel darwaze par do' : 'parcel uthao') : '';
  // Drive239 I2: carrying with no doorstep prompt — teach drop.
  const dropLine = !openingOwnsPrompt && carrying && onFoot && !entry
    && !riding && !sit.seat && !pickupBusy() && !parcelLine
    ? (COARSE ? 'Tap' : dropLbl()) + ' — parcel rakho (phir utha sakte ho)' : '';
  // w21: tap acts only on the beat that teaches it; v06: tap sits
  // outside opening (seatLine after parcel/npc priority).
  const nearLadder = onFoot && !dlg && !entry && !carrying && !pickupBusy() && !opening.active && !riding && !sit.seat && !climb.active && !falling && Math.abs(v.speed) <= 1.2
    ? nearestLadder(v.x, v.z, v.heading, footYOf(foot, heightAt(v.x, v.z))) : null;
  const ladderLine = climb.active ? (COARSE ? 'Tap — ' : enterLbl() + ' — ') + 'seedhi chhodo · '
      + (COARSE ? '▲ chadho, ▼ utro' // Drive64 lane15
        : bindingLabel(settings, 'forward') + ' chadho, ' + bindingLabel(settings, 'back') + ' utro')
    : falling ? 'Gir rahe ho — sambhal ke!'
    : nearLadder ? (COARSE ? 'Tap — ' : enterLbl() + ' — ') + (nearLadder.mode === 'up' ? 'seedhi chadho (chhat pe jao)' : 'seedhi se utro') : '';
  // Drive63 lane02 (lane03 P0-2): ONE order for stack + tap + E
  // (promptPriority.ts). Was: stack house>horse>talk>seat>ladder>
  // door>gaadi, tap ENTER>house>horse>talk>..., E horse>house>
  // seat>ladder>enter — tapping the displayed horse/talk/door/
  // seat/ladder line put you in a gaadi instead. Closer-gaadi
  // guards mirror tryHorse/trySeat exactly (.4m), demoting the
  // yielded line below enter rather than stealing its tap.
  const actionLines: Record<PromptAction, string> = {
    parcel: parcelLine, horse: horseLine,
    house: houseSt?.atDoor || lmSt?.atDoor || hutSt?.atDoor ? houseLine : '', talk: npcLine, // Drive68 lane01: hutSt was dropped, hut E had no prompt
    sit: seatLine, ladder: nearLadder ? ladderLine : '',
    door: doorLine,
    enter: vehAction === 'enter' ? vehPrompt : '',
    exit: vehAction === 'exit' ? vehPrompt : '', drop: dropLine };
  const orderedActions = promptOrder({
    parcel: !!parcelLine, horse: !!horseLine,
    house: !!actionLines.house, talk: !!npcLine, sit: !!seatLine,
    ladder: !!actionLines.ladder, door: !!doorLine,
    enter: vehAction === 'enter', exit: vehAction === 'exit',
    drop: !!dropLine,
    enterBeatsHorse: vehAction === 'enter' && !!nearHorse
      && enterDist < nearHorse.dist - .4,
    enterBeatsSit: vehAction === 'enter' && !!nearSeat
      && enterDist < Math.hypot(nearSeat.x - v.x, nearSeat.z - v.z) - .4 });
  promptAction = climb.active ? 'ladder' : falling ? null // falling line is info only, no tap verb
    : openingOwnsPrompt
    ? opening.beat === 'ride' && openingNear && carrying && missionKind === 'npc' ? 'talk'
      : (opening.beat === 'ramesh' || opening.beat === 'pickup' || opening.beat === 'ride') && parcelNear ? 'parcel' // w18 tap live under Ramesh min-display
      : opening.beat === 'ride' && vehAction === 'enter' ? 'enter' : null
    : orderedActions[0] ?? null;
  promptEl.style.cursor = promptAction ? 'pointer' : 'default';
  // w86: tap-W lesson. The HUD hint that named tapping is suppressed
  // for the whole opening ride (w21), so the lesson rides as a second
  // prompt line under the objective — only on the ride beat while the
  // HUD is suppressed (wake/ramesh keep their no-UI contract), and in
  // the normal stack afterwards (incl. a w31 rescued beat, whose
  // suppressHud is false). Retires on demonstrated rhythm / cap.
  const teachCtx = { onCycle: !onFoot && v.id === 'cycle' && !entry && !dlg && !diary?.open,
    throttleHeld: keys.has('KeyW') || keys.has('ArrowUp'),
    braking: keys.has('KeyS') || keys.has('ArrowDown')
      || keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Space'),
    speedKmh: Math.abs(v.speed) * 3.6,
    targetDist: Math.hypot(oTx - v.x, oTz - v.z),
    coarse: COARSE, forwardLabel: bindingLabel(settings, 'forward') };
  pedalTeach.update(dt, teachCtx);
  const teachLine = (!opening.suppressHud || opening.beat === 'ride')
    ? pedalTeach.line(teachCtx) : null;
  // Drive35: brake-for-curve lesson. Motor vehicles only (cycle
  // tops out under the village limit); never during the opening's
  // suppressed-HUD beats, same contract as the pedal lesson.
  const brakeCtx = { driving: !onFoot && v.id !== 'cycle' && !entry
      && !dlg && !diary?.open,
    x: v.x, z: v.z, heading: v.heading, speedKmh: v.speed * 3.6,
    gripG: v.spec.gripG, maxKmh: v.spec.maxKmh,
    braking: keys.has('KeyS') || keys.has('ArrowDown')
      || keys.has('ShiftLeft') || keys.has('ShiftRight'),
    strongBraking: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    coarse: COARSE, surfaceGrip: v.surface.grip, // Drive54 w03 mean per-tyre grip: loose shoulder teaches below 66
    brakeFade01: v.brakeFade, brakeMaxFade: v.brakeMaxFade, // X08 faded lead
    backLabel: bindingLabel(settings, 'back'),
    strongLabel: bindingLabel(settings, 'strongBrake') };
  brakeTeach.update(dt, brakeCtx);
  const brakeLine = !opening.suppressHud ? brakeTeach.line(brakeCtx) : null;
  // Drive126: counter-steer lesson inside a latched W+Space slide
  // (into-hold bogs by design; counter-hold sustains at the cap).
  const driftSt = (v as any).driftState;
  const driftCtx = { driving: !onFoot && v.id !== 'cycle'
      && v.id !== 'tractor' && !entry && !dlg && !diary?.open,
    dir: driftSt?.dir ?? 0, steer: input.steer,
    handbrake: input.handbrake, throttle: input.throttle,
    kmh: Math.abs(v.speed) * 3.6,
    sustainKmh: driftSt?.sustainKmh ?? 0, coarse: COARSE,
    leftLabel: bindingLabel(settings, 'left'),
    rightLabel: bindingLabel(settings, 'right'),
    forwardLabel: bindingLabel(settings, 'forward'),
    handbrakeLabel: bindingLabel(settings, 'handbrake') };
  driftTeach.update(dt, driftCtx);
  const driftLine = !opening.suppressHud ? driftTeach.line(driftCtx) : null;
  // Drive37 X01: canal extraction lesson. Heavy classes only
  // (light stay drowned by contract); geography+slow trigger in
  // the director, not stall state (relief keeps it 'running').
  const canalCtx = { driving: !onFoot && !entry && !dlg && !diary?.open,
    heavy: v.id === 'pickup' || v.id === 'tractor' || v.id === 'truck' || v.id === 'lorry' || v.id === 'bus' || v.id === 'ptruck' || v.id === 'thar' || v.id === 'rpickup' || v.id === 'willys' || v.id === 'ttruck',
    id: v.id, // Drive44 w18: pickup/tractor straight-first, truck seedha-nahi
    x: v.x, heading: v.heading, depthM: depthAt(v.x, v.z),
    mudM: mudAt(v.x, v.z), canalOffM: canalOff(v.x, v.z),
    speedKmh: v.speed * 3.6, coarse: COARSE,
    forwardLabel: bindingLabel(settings, 'forward'),
    backLabel: bindingLabel(settings, 'back'),
    leftLabel: bindingLabel(settings, 'left'),
    rightLabel: bindingLabel(settings, 'right') };
  canalTeach.update(dt, canalCtx);
  const canalLine = !opening.suppressHud ? canalTeach.line(canalCtx) : null;
  // Drive54 w04: light classes are the other half of the canal
  // contract (ford driveable, canal centre drowned/pedal-bogged,
  // push along-channel). lightCanalStuckLine was unit-tested in
  // Drive51 but never imported here, so a seated scooter/auto/
  // cycle driver got only the 4 s direction-blind stall toast
  // while heavy classes got the persistent lesson above. Same
  // geography/speed gates as the pure function (ford/momentum/
  // johad stay quiet); mutually exclusive with canalLine by class.
  const lightCanalLine = !opening.suppressHud
    ? lightCanalStuckLine({ driving: canalCtx.driving, id: v.id,
        x: v.x, heading: v.heading, depthM: canalCtx.depthM,
        mudM: canalCtx.mudM, canalOffM: canalCtx.canalOffM,
        speedKmh: canalCtx.speedKmh,
        stalled: stallMachine.id === v.id
          && stallMachine.state === 'stalled',
        coarse: COARSE, exitLabel: exitLbl() })
    : null;
  const nextPrompt = climb.active || falling ? ladderLine : openingOwnsPrompt
    ? [openingPrompt ?? '', teachLine ?? ''].filter(Boolean).join('\n')
    // Drive63 lane02: actionable lines in promptOrder (top line =
    // tap target); info-only lines (inside-house hint, gaadi
    // refusal, recovery) below them so they never outrank a verb.
    // Teach lessons stay on top: they teach pedals/brake/canal,
    // not the prompt tap, and are driving-only.
    : [canalLine ?? lightCanalLine ?? '', brakeLine ?? '', driftLine ?? '', teachLine ?? '',
       ...orderedActions.map(a => actionLines[a]),
       (houseSt && !houseSt.atDoor) || (lmSt && !lmSt.atDoor) || (hutSt && !hutSt.atDoor) ? houseLine : '', // Drive68 lane01 hut inside hint
       frontHintLine, hutHintLine, // Drive68/70 wrong-side wayfinding
       vehAction === null ? vehPrompt : '', recoveryPrompt(),
       parcelTooFast && !dlg ? 'Dheere! Parcel ke liye ruko' : ''].filter(Boolean).join('\n');
  promptEl.style.display = nextPrompt && !dlg ? 'block' : 'none';
  if (promptEl.textContent !== nextPrompt) promptEl.textContent = nextPrompt;

  // B35: ellipse-distance off-road drag DELETED. Drag/grip key on
  // canonical surface kind only, via per-tyre roll/grip fed to the
  // sim in updateSurface (a kachcha track 40 m from tar now drags as
  // kachcha, not as field). World bounds clamp stays (B6 owns edges).
  [v.x, v.z] = clampWorld(v.x, v.z); // v08 ring450 bounds (was 190/150)
  { // mission state machine (Drive25 W26: doorstep + terms + timer)
    const mp = missionPoint();
    const tx = carrying ? mp.x : DAKGHAR.x, tz = carrying ? mp.z : DAKGHAR.z;
    const md = Math.hypot(tx - v.x, tz - v.z);
    parcelTooFast = !dlg && onFoot && md < 3.2 && Math.abs(v.speed) >= 2.2
      && (!carrying || missionKind === 'door');
    // B55: NO walk-past pickup/delivery — tryParcel (E/tap) owns it.
    // Clock stays held until the title gesture (audio.resume above).
    if (openingLive) opening.update(dt, { carrying, deliveries,
      moved: Math.hypot(v.x - openingSpawn.x, v.z - openingSpawn.z),
      dakgharDist: Math.hypot(DAKGHAR.x - v.x, DAKGHAR.z - v.z),
      buffaloDist: Math.hypot(OPENING_STAGE.buffalo.x - v.x,
        OPENING_STAGE.buffalo.z - v.z),
      onFoot, vehicleId: v.id, targetDist: md,
      cycleDist: !onFoot && v.id === 'cycle' ? 0
        : Math.min(...parked.filter(p => p.id === 'cycle')
            .map(p => Math.hypot(p.x - v.x, p.z - v.z)), Infinity) });
    // Drive30 w01 ambient beats: temple bell + buffalo look-up, once.
    for (const ev of opening.takeEvents()) {
      if (ev === 'templeBell') audio.templeBell();
      else if (ev === 'buffaloLook') animals.notice('buffalo-0');
      else if (ev === 'rescue') { say('Bhatak gaye? HUD + naksha chalu — nishan follow karo, parcel wahi pahunchaana hai.', true); saveNow(); }
    }
    // Drive45 w01: not while a proof lens is staged — this runs every
    // frame, so post-rescue it instantly unpinned a capture-staged
    // buffalo/horse (stageAnimal true, pinned false by shot time).
    if ((!opening.active || opening.rescued) && !stageCam) { animals.release('buffalo-0'); // wander after opening/rescue
      animals.release('horse-1'); } // Drive32 w02 staged horse likewise
    // Drive42 w08: parcel transform moved to updateParcelMesh()
    // right after applyPickupPose, before b5Probe (see there).
    (window as any).__mission = { carrying, rupees, dist: Math.round(md),
      kind: missionKind, target: mp.name, deliveries, streak, izzat,
      shor: Math.round(shor), urgent: urgent(), parcelKind,
      tLeft: carrying ? Math.round(missionPar() - missionT) : null, opening: opening.beat,
      par: carrying ? Math.round(missionPar()) : null, rank: rankTitle(), openingRescue: opening.rescueReason,
      shorCause: rep.lastCause, shorLog: rep.log.slice(-8),
      pickup: { state: pickupFsm.state, mode: pickupMode, cls: pickupCls,
        handoffT: +pickupHandoffT.toFixed(2),
        t: +(pickupFrame?.t ?? 0).toFixed(2),
        ikW: +(pickupFrame?.ikW ?? 0).toFixed(2),
        // w17 capture: stance error/speed/heading must read
        // <=0.025m / <=0.5m/s / <=7deg before state leaves align.
        stepIn: { d: +Math.hypot(pickupStance.x - v.x,
            pickupStance.z - v.z).toFixed(3),
          speed: +pickupStepIn.speed.toFixed(2),
          yawErrDeg: Math.round(Math.abs(wrapAngle(
            pickupStance.yaw - v.heading)) * 57.3) },
        visualYawDeg: Math.round(pickupVisualYaw * 57.3),
        restYawDeg: Math.round(pickupRestYaw * 57.3),
        ikReady: pickupIk.ready(),
        palmL: pickupIk.lastMeasure('L'), palmR: pickupIk.lastMeasure('R') },
      }; // B56 trace + Drive38 P01 probe
  }
  const indoorNow = onFoot && (houseDoorState(v.x, v.z)?.inside
    || landmarkDoorState(v.x, v.z)?.inside
    || hutDoorState(v.x, v.z)?.inside) ? 1 : 0; // Drive68 lane13 indoor muffle
  audio.setListener(v.x, v.z, v.heading, fogOn ? .75 : 0,
    indoorNow, dlg ? .45 : 1);
  if (!keys.has('KeyH')) audio.hornStop();
  else if (honkCd <= 0 && !onFoot && !dlg) honk(); // lane13 held horn re-reacts // Drive32 w18 horn release (keyboard/touch/blur all clear the key)
  audio.update(onFoot ? null : v.id,
    (v.speed < 0 ? -1 : 1) * Math.hypot(v.speed, v.vy) * 3.6, // Drive67 lane08 signed GROUND kmh (wind/tyre under-read 15% in a 30deg drift on longitudinal alone)
    input.throttle, dt, readout.rpmFrac, readout.shifting, exhaustDarkNow * .5, stallRpmId === v.id ? stallRpmScale : 1, readout.gear,
    (readout.accel ?? 0) * (v.speed < -0.1 ? -1 : 1) + (readout.burnout ?? 0) * 2); // lane13 accel/burnout pull // w18 SIGNED kmh; Drive64 lane17 gear w17 stall rpmScale (id-guarded: seated swap before next substep must not inherit a drowned engine)
  // Drive10 screech tied to true slip (A slipAngle/lateralSlip when
  // present, else body slip) + handbrake + lateral g; loose surfaces
  // muffle it (gravel crunch, not a howl) and feed rumble instead.
  // Drive12: screech from tyre utilisation + beta. Normal corner/
  // full-lock/launch = 0, hard braking ~.65 (was silent), drift ~.93.
  // Drive43 brake lock from longitudinal slip, per-vehicle
  // normalised (brakeLockTerm/LOCK_SLIP): the Drive16 util>.68 gate
  // was pickup-calibrated — tractor/auto/truck hardest stops never
  // reached it and locked silently. Launch term unchanged.
  const brakeTerm = onFoot ? 0 : brakeLockTerm(v.id,
    Math.max(...(v as any).wheelLongSlip), readout.brakePedal ?? 0,
    v.speed);
  // Drive34: longitudinal slip, not combined util (cornering
  // saturates util in gear 1/CVT — see launchChirp in audio.ts).
  const launchTerm = launchChirp(
    Math.max(...(v as any).wheelLongSlip), readout.gear,
    readout.kmh, input.throttle);
  // Drive17: lateral screech from true slip (latScreech), not raw
  // utilisation/beta — full-lock cornering is silent now, drift
  // (alpha+beta) still saturates, brake/launch terms unchanged.
  // Drive56 w08 perf: per-tyre lat screech computed ONCE as scalars
  // (was two [0,1,2,3].map passes — latTerm here, slipW below —
  // re-running latScreech+wheelSlipAt 8x/frame with 2 array allocs,
  // plus a wheelLongSlip.slice(2) alloc). Same values/order below.
  const lat0 = latScreech(0, wheelSlipAt(0, input.handbrake));
  const lat1 = latScreech(1, wheelSlipAt(1, input.handbrake));
  const lat2 = latScreech(2, wheelSlipAt(2, input.handbrake));
  const lat3 = latScreech(3, wheelSlipAt(3, input.handbrake));
  const latTerm = Math.max(lat0, lat1, lat2, lat3);
  const hbTerm = input.handbrake && !onFoot // Drive21 straight HB screech
    ? handbrakeTerm(v.id,
        Math.max((v as any).wheelLongSlip[2],
          (v as any).wheelLongSlip[3])) : 0; // Drive43 normalised: tractor lock .41 was silent
  // Drive24 W17 per-tyre surface audio: muffle/rumble from wheelSurfS
  // (the sim's per-tyre truth), not the car-centre sample — straddling
  // a road edge used to step skid gain 1->.45 the frame the centre
  // crossed while physics was already per-wheel. Grip->muffle map
  // preserves the old anchors: tarmac(1)=1, dirt(.82)=.45,
  // grass(.72)/field(.6)=.18, interpolated between.
  const gripMean = (wheelSurfS[0][0] + wheelSurfS[1][0]
    + wheelSurfS[2][0] + wheelSurfS[3][0]) / 4;
  const bumpMean = (wheelSurfS[0][2] + wheelSurfS[1][2]
    + wheelSurfS[2][2] + wheelSurfS[3][2]) / 4;
  const bumpMax = Math.max(wheelSurfS[0][2], wheelSurfS[1][2],
    wheelSurfS[2][2], wheelSurfS[3][2]);
  const bump = (bumpMean + bumpMax) / 2; // one wheel in the khet still clatters
  const muffle = gripMean >= .82
    ? .45 + (gripMean - .82) / .18 * .55
    : gripMean >= .72 ? .18 + (gripMean - .72) / .1 * .27 : .18;
  const bite = (v as any).driftState?.catchK ?? 0; // Drive25 2c bite cue
  // Drive36 w10: raw slip to setSkid (audio applies surface gain
  // ONCE; pre-multiplying muffle here double-muffled dirt/grass
  // through the skid gate into silence). Muffled copy kept for
  // reputation/shor so village reaction tuning does not move.
  // Drive43: bite duck on the SUM (Space held through the catch used
  // to hold hbTerm at full, regrip inaudible); speed floor so a
  // gali U-turn slide speaks (was x0.25 at 4 km/h).
  const burnTerm = onFoot ? 0 : (readout.burnout ?? 0) * .95; // Drive58 w04
  const screechRaw = Math.max(latTerm, brakeTerm, launchTerm, hbTerm, burnTerm)
    * (1 - .5 * bite)
    // Burnout screeches at standstill: no ground-speed floor.
    * (burnTerm > .05 ? 1
      : (.35 + .65 * Math.min(1, Math.abs(v.speed) / 4.5)));
  const screech = screechRaw * muffle;
  // Drive43 stereo centroid: wheels [FL,FR,RL,RR] (even=left), slip
  // weight = lat screech + long slip per tyre.
  const slipW0 = lat0 + ((v as any).wheelLongSlip?.[0] ?? 0);
  const slipW1 = lat1 + ((v as any).wheelLongSlip?.[1] ?? 0);
  const slipW2 = lat2 + ((v as any).wheelLongSlip?.[2] ?? 0);
  const slipW3 = lat3 + ((v as any).wheelLongSlip?.[3] ?? 0);
  const slipTot = slipW0 + slipW1 + slipW2 + slipW3;
  const skidPan = slipTot > .05
    ? ((slipW1 + slipW3) - (slipW0 + slipW2)) / slipTot * .55 : 0;
  // Drive61 wC: per-tyre scratch voice replaces old skid howl
  // (screechRaw kept for shor/reputation); old voice muted.
  audio.setSkid(0, dt, muffle, skidPan, 0);
  { const airborne = onFoot || (suspPose as any).airborne;
    const sides = [-1, 1, -1, 1] as const;
    const agg = aggregateTyreScratch([0, 1, 2, 3].map(i => ({
      slipAngleDeg: Math.abs((v as any).wheelAlphaDeg?.[i] ?? 0),
      betaDeg: slipMag() * 57.2958, gear: readout.gear, // lane13
      longSlip: (v as any).wheelLongSlip?.[i] ?? 0,
      loadRatio: airborne ? 0 : (wheelLoadsS[i] ?? 1),
      surface: scratchSurfaceOf(wheelSurfKind[i]),
      speedKmh: Math.abs(readout.kmh), burnout: readout.burnout ?? 0,
      brakePedal: readout.brakePedal ?? 0, handbrake: input.handbrake,
      throttle: input.throttle, absPulse: v.absPulse, side: sides[i],
      lockSlip: LOCK_SLIP[v.id], // Drive64 lane17: locked axle audible on every gaadi
      kind: v.id, // Drive71 lane09: per-gaadi screech identity
    })));
    const duck = 1 - .5 * bite;
    agg.params.scratchGain *= duck; agg.params.toneGain *= duck;
    agg.params.squelchGain *= duck; agg.params.gain *= duck;
    audio.setTyreScratch(agg.params, agg.pan); }
  // Drive43 brake voice feed + handbrake ratchet on Space edge.
  audio.setBrake(onFoot ? 0 : (readout.brakePedal ?? 0),
    onFoot ? 0 : v.absPulse, onFoot ? 0 : v.brakeWarn01,
    onFoot ? 0 : v.brakeHeat);
  if (!onFoot && input.handbrake !== prevHandbrake)
    audio.handbrakeRatchet(!input.handbrake);
  prevHandbrake = !onFoot && input.handbrake;
  // Rumble factor preserves old levels at the anchors (tarmac .12,
  // dirt/grass/field 1) and interpolates across a straddle; third arg
  // is tarmac-ness for the tyre-roar voice (full on tarmac only).
  audio.setRumble(onFoot || (suspPose as any).airborne ? 0 // w17: no surface roar mid-flight
    : Math.min(1, bump * Math.min(1, Math.abs(v.speed) / 11)
      * Math.min(1, .12 + 1.6 * (1 - muffle))
      + screechRaw * (1 - muffle) * .8), bump, muffle); // Drive43 loose drift = crunch/rumble, not quiet howl
  audio.setWet(onFoot || (suspPose as any).airborne ? 0 // w10 splash from spray/bow
    : Math.max(...waterFx.spray, waterFx.bow));
  // Drive44 w11 suspension creak/bottom-out + landing thump from
  // SuspPose hitVel/airborne (computed since B32, audio never fed).
  audio.setSuspension(onFoot ? 0 : suspPose.hitVel,
    onFoot ? -1 : suspPose.hitWheel,
    !onFoot && !!(suspPose as any).airborne, dt);
  if (!dlg && !diary?.open) shor = Math.max(0, shor - dt * (1.5 // W27 + w11: diary paused par clock but decayed Shor (free refusal wait)
    + (sit.state === 'seated' && sit.seat ? sit.seat.restRate : 0))); // Drive32 v06 rest: chaupal 4.5/s, charpai 3/s
  // Drive28 B56: rev/drift/chaupal-speed/near-miss/push-help sources.
  if (!dlg && !diary?.open) {
    let nnD = 1e9, nnName = '', nearMiss: { npc: string; clearance: number } | null = null;
    for (const n of npcs) { const d = Math.hypot(n.x - v.x, n.z - v.z);
      if (d < nnD) { nnD = d; nnName = n.name; }
      if (!onFoot && n.state === 'idle') { const cl = d - FOOTPRINT[v.id].r - .35;
        if (cl > .05 && cl < 1.2 && (!nearMiss || cl < nearMiss.clearance))
          nearMiss = { npc: n.name, clearance: cl }; } }
    let push: { key: string; label: string } | null = null;
    if (onFoot && input.throttle > 0) // hold toward a stopped gaadi = dhakka
      traffic.forEach((t, i) => { if (!push && t.driver && Math.abs(t.speed) < .4) {
        const q = trafficPoseKnocked(t);
        if (Math.hypot(q.x - v.x, q.z - v.z) < 3.2 + FOOTPRINT[t.id].half)
          push = { key: 'traffic:' + i, label: 'band ' + t.id }; } });
    for (const ev of rep.update(dt, simT, { onFoot, vehicleId: v.id,
        kmh: readout.kmh, speed: v.speed, throttle: input.throttle,
        rpmFrac: readout.rpmFrac, x: v.x, z: v.z, screech,
        nearestNpcDist: nnD, nearestNpcName: nnName, nearMiss, push })) {
      applyRep(ev);
      if (ev.source === 'push-help' && ev.key) { // gaadi rolls off, driver grateful
        const t = traffic[Number(ev.key.split(':')[1])];
        if (t) t.speed = Math.max(t.speed, 2.2); }
    }
  }
  if ((carrying || parcelDropped) && !dlg && !diary?.open) missionT += dt; // W26+w23 + Drive239 I2 no pause exploit
  // Drive32 w28 passing-traffic engine pan/doppler: driver gaadis
  // only (hijacked/parked stay silent), pose the player SEES
  // (knocked) + total velocity (road + knock slide) for doppler,
  // road speed for rpm. Listener velocity = hero/gaadi ground
  // velocity; exposure ducks under own engine+wind at speed.
  audio.updateTraffic(
    traffic.filter(t => t.driver).map(t => {
      const q = trafficPoseKnocked(t), tv = trafficVel(t, q);
      return { key: t.mesh.uuid, kind: t.id, x: q.x, z: q.z,
        vx: tv.vx, vz: tv.vz, roadSpeed: t.speed };
    }),
    v.x, v.z, v.heading,
    Math.sin(v.heading) * v.speed + v.slideX,
    Math.cos(v.heading) * v.speed + v.slideZ,
    (onFoot ? 1 : Math.max(.35, .85 - Math.abs(v.speed) * 3.6 / 120))
      * (dlg ? .4 : 1), dt);
  saveT += dt;
  if (saveT > 2) saveNow(); // h14 save: onFoot+parked (was respawning seated, fleet gone); drive12 writer above
  // Player-following shadow frustum. Snapped in light space by whole
  // texels of the live box (28 m hard PCF default; 44 m if ?shadow=soft)
  // instead of 0.5 m world-axis steps. The edge-fade shader is still
  // compiled against the 44 m box, so the fade band is ~5 m on the
  // 28 m map rather than 8 m. Not a gameplay change.
  snapShadowTexel(sun, v.x, v.z);

  trees.update(simT);
  birds.step(dt, { x: v.x, z: v.z, speed: v.speed, onFoot }); // B46
  // Drive43 birds wired: poll nearest real bird per species,
  // schedule a positioned species call every 4-12 s (nearest-biased
  // pick). Egret silent by design; koel stays generic in audio.
  birdCallT -= dt;
  if (birdCallT <= 0) {
    birdCallT = 4 + Math.random() * 8;
    const aud = birds.audibleBirds(v.x, v.z)
      .filter(b => b.sp !== 'egret');
    if (aud.length && (onFoot || Math.abs(v.speed) < 14)) {
      const pick = aud[Math.floor(Math.pow(Math.random(), 1.6) * aud.length)];
      audio.birdCall(pick.sp, pick.x, pick.z);
    }
  }
  { const pv = onFoot ? { vx: 0, vz: 0 } : v.velocity();
    animals.step(dt, { x: v.x, z: v.z, speed: v.speed, onFoot,
      vx: pv.vx, vz: pv.vz,
      halfWidth: onFoot ? 0 : FOOTPRINT[v.id].r }); } // w09 + w16 + Drive68 dodge corridor
  camels.update(performance.now() / 1000, v.x, v.z); // Drive126 alert/far anchor
  animalSkins.update(dt, v.x, v.z); // Drive95 horse/cow/dog GLB skins
  // Drive71 lane03 residual: barrel phase advanced inside
  // animals.step after hero pose built; translate whole rider
  // onto rendered saddle (pose preserved, tack stays fixed).
  if (riding) { const bb = animals.rideBodyBobNow(riding);
    if (bb !== null && isFinite(bb)) {
      const dy = Math.max(-.15, Math.min(.15, bb - ridePose.bodyBob));
      hero.group.position.y += dy; ridePose.bodyBob += dy; } }
  colliderDebug?.update(cam);
  // target.y = real ground height (was 0, which left the landing thump
  // inert): dropping off a canal bank now registers in chase.update.
  const rideCam = riding ? rideCamera(ridePose.speed, ridePose.y) : null;
  chase.baseDist = rideCam ? rideCam.dist : onFoot ? FOOT_CAM_DISTS[footCam] : { cycle: 5.6, scooter: 6, auto: 6.8, pickup: 7.4, tractor: 7.6, truck: 9.4, sedan: 7.2, lorry: 7.8, bike: 6.0, bus: 13.5, ptruck: 11.5, thar: 7.6, rpickup: 7.8, willys: 7.2, ttruck: 13.0 }[v.id] * (camView === 1 && !onFoot ? .55 : 1); // Drive60 w09 close view
  // Drive68 lane08: pullbackScale existed since Drive66 (tested in
  // chase.test by setting it manually) but main NEVER set it, so
  // close view still converged toward chase framing at speed.
  chase.pullbackScale = camView === 1 && !onFoot ? .55 : 1;
  chase.accelIn = onFoot || riding ? 0 : readout.accel; // Drive68 lane08 accel surge FOV/dist
  chase.topKmh = onFoot || riding || v.id === 'cycle' ? 0 : SPECS[v.id].maxKmh; // Drive70 lane09 effort shake
  chase.pullMinDist = rideCam ? rideCam.pullMin : onFoot ? 1.6 : { cycle: 2.2, scooter: 2.4, auto: 3, pickup: 3.4, tractor: 3.4, truck: 4.6, sedan: 3.4, lorry: 3.6, bike: 2.4, bus: 7.5, ptruck: 6.0, thar: 3.6, rpickup: 3.8, willys: 3.4, ttruck: 7.0 }[v.id];
  // Drive91 lane-seated: close view = rear-3/4 driver-side for
  // cabs whose hero is dead-rear invisible (auto/bus/ptruck/
  // pickup/rpickup/thar, GLB raycast in chase.ts); chase/foot/
  // riding stay dead-rear (bias 0). Pitch drops only where the
  // side opening needs it (CLOSE_PITCH).
  const closeBias = camView === 1 && !onFoot && !riding;
  chase.yawBias = closeBias ? (CLOSE_YAW_BIAS[v.id] ?? 0) : 0;
  chase.pitch = rideCam ? rideCam.pitch : onFoot ? .24
    : closeBias ? (CLOSE_PITCH[v.id] ?? CHASE_PITCH[v.id])
    : CHASE_PITCH[v.id]; // Drive51 w17 + Drive52 w02 truck .18
  chase.baseFov = chaseFov(); // Drive34: 58 landscape / 74 portrait rest FOV; chase adds speed widening
  camObstacles.length = CAM_STATIC;
  camBoxes.length = 0;
  // Drive61 wE: on a roof, boxes whose top is below the feet
  // (house walls/porch) must not pull the lens into the roof.
  camBoxes.push(...boxColliders.filter(b => !isLowStep(b)
    && !(footOff > 1.8 && b.y1 < footOff - .2))); // w05
  for (const q of [...parked, ...traffic.map(t => ({ ...trafficPoseKnocked(t), id: t.id }))]) {
    const fp = FOOTPRINT[q.id];
    // Drive72 lane03: roof height per gaadi — chase sightline
    // occlusion skips what the lens sees over (cycle/scooter/bike
    // beside the hero used to pull/slide the camera like a truck).
    camBoxes.push({ x: q.x, z: q.z, hw: fp.r, hd: fp.half + fp.r, rot: q.heading,
      y0: 0, y1: { cycle: 1.1, scooter: 1.25, bike: 1.25, auto: 1.85,
        sedan: 1.5, pickup: 1.9, lorry: 2.6, tractor: 2.4, truck: 3.0,
        bus: 3.1, ptruck: 3.34, thar: 2.01, rpickup: 1.95, willys: 1.52, ttruck: 3.41 }[q.id] ?? 2 });
  }
  // Drive15: landing thump from suspension airborne state.
  const airNow = !onFoot && !!(suspPose as any).airborne;
  if (airNow) airT += dt; else { if (airT > .12) chase.thump(Math.min(1, airT / .45)); airT = 0; }
  // Drive67 lane12: camera target rides the LIVE crouch/jump state.
  // Was footOff - jump.crouchW*.25: jump.ts crouchW is never stepped
  // outside mantle (always 0), so the camera never lowered on crouch,
  // and heroLift was missing so it never rose with a jump either.
  camCrouchDrop = stepCamCrouchDrop(camCrouchState,
    onFoot && !riding ? heroCrouch.amount : 0, dt);
  chase.update(dt, now / 1000, _camTarget.set(ix, gy + (rideCam ? rideCam.targetY : onFoot ? footOff + heroLift - camCrouchDrop : 0), iz), ih, iSpeed, // w05 steps; Drive67 jump lift + crouch drop
    riding || onFoot ? 0 : iSlip, riding ? false : onFoot, camObstacles, camBoxes,
    riding ? input.steer : onFoot ? 0 : iSteer, input.throttle,
    iVelA); // Drive24 w06: interpolated velocity angle
  if (rideCam && rideCam.shakeAmp > 0 && !chase.reducedMotion) {
    // Drive60 w03 hoofbeat shake: gait-frequency thump, not jitter.
    const sh = Math.sin(ridePose.phase * 2) * rideCam.shakeAmp;
    cam.position.y += sh; cam.rotateZ(sh * .35); }
  // Drive65 laneF: hero head/body would fill hood/driver centre;
  // hide only there (views.ts gate), restore everywhere else.
  hero.group.visible = !heroHiddenInView(CAM_VIEWS[camView],
    onFoot, !!riding, !!dlg, !!entry);
  { // Drive65 laneF speed vignette (all views; 0 on foot/dialogue)
    const cue = speedCue(dlg || (onFoot && !riding) ? 0 : iSpeed * 3.6, // Drive68: 60 km/h gallop gets the speed cue too
      chase.reducedMotion);
    if (Math.abs(cue.vignette - speedVigShown) > .01) {
      speedVigShown = cue.vignette;
      speedVigEl.style.opacity = cue.vignette.toFixed(3); }
    if (Math.abs(cue.streak - speedStreakShown) > .01) { // Drive70 lane09
      speedStreakShown = cue.streak;
      speedStreakEl.style.opacity = cue.streak.toFixed(3); } }
  if (rigidViewActive(CAM_VIEWS[camView], onFoot, !!dlg, !!entry)) { // Drive60 w09 rigid views; Drive70 lane08 entry gate (chase owns entry/exit)
    const fx = Math.sin(ih), fz = Math.cos(ih), lx = fz, lz = -fx;
    if (camView === 4) { const tf = topViewFrame(readout.kmh); // Drive67 lane08 top frame opens with speed
      cam.position.set(ix - fx * tf.back, gy + tf.height, iz - fz * tf.back);
      cam.lookAt(ix + fx * tf.look, gy, iz + fz * tf.look); }
    else { const a = viewAnchor(v.id, CAM_VIEWS[camView])!; // Drive65 laneF per-vehicle anchor
      const [ex, ey, ez] = a.eye;
      // Drive68 lane08: rigid-mount vibe (views.rigidShake) at a
      // speed-riding freq, phase-accumulated; aim slides out
      // with speed (rigidLookAhead) instead of frozen 12m.
      const rs = rigidShake(iSpeed * 3.6, chase.reducedMotion, chase.topKmh); // Drive70 lane09 effort term
      if (rs.amp > 0) rigidPhase = (rigidPhase
        + Math.max(0, dt) * 2 * Math.PI * rs.hz) % (2 * Math.PI);
      const vib = Math.sin(rigidPhase) * rs.amp;
      // Drive70 lane09: rigid vibe was vertical+roll only (a pogo
      // stick); add the lateral component chase shake already had
      // (.45 ratio, incommensurate phase) along the gaadi's left.
      const vibLat = Math.sin(rigidPhase * .83 + 1.7) * rs.amp * .45;
      const look = rigidLookAhead(iSpeed * 3.6);
      const re = rigidEyeY(a, mesh.position.y, mesh.rotation.x, mesh.rotation.z); // Drive68 lane12 body-riding eye
      cam.position.set(ix + fx * ez + lx * (ex + vibLat), re.eyeY + vib,
        iz + fz * ez + lz * (ex + vibLat)); // Drive70 lane09 lateral vibe
      cam.lookAt(ix + fx * (ez + look) + lx * ex, re.lookY,
        iz + fz * (ez + look) + lz * ex);
      if (rs.amp > 0) cam.rotateZ(vib * 1.2); } }
  { // Drive68 lane08 gear-shift kick, all driving views (chase/
    // close/hood/driver/top): detect the gear change, then a
    // 0.32s pitch/dip envelope (views.shiftKick). First frame /
    // vehicle swap (prevGear 0 or on foot) never kicks.
    if (!onFoot && !riding && prevGear > 0 && readout.shifting
        && readout.gear !== prevGear) { // shifting gate: seated vehicle swap is not a shift
      shiftDir = readout.gear > prevGear ? 1 : -1; shiftAge = 0;
    }
    prevGear = onFoot || riding ? 0 : readout.gear;
    shiftAge += Math.max(0, dt);
    if (!onFoot && !dlg && !chase.reducedMotion) {
      const k = shiftKick(shiftAge, shiftDir);
      if (k.pitch || k.dip) { cam.position.y += k.dip; cam.rotateX(k.pitch); }
    } }
  // Drive126: haveli upper rooms (foot.offset ~3.51) keep the
  // interior clamp; courtyard/gallery/stairs have no room clamp
  // (haveliRoomAt null -> dakghar clamp blend 0 -> chase owns it).
  const havRoom = haveliRoomAt(ix, iz, gy + foot.offset);
  if (onFoot && !riding && !dlg && !climb.active
      && (foot.offset < 1.5 || havRoom)) { // Drive31 w02; Drive61 roof not indoors
    // chase dist 5.5m exits the 9.3x8.3m room through wall/door gap
    // and the frame fills with liner. The clamp target is continuous
    // behind-hero framing; the actual lens GLIDES to it (portal
    // waypoint + keep-out slide) so entry/exit/turns never pop or
    // clip liner/jamb/lintel/furniture. After blend ends with the
    // lens still inside (exit + turn east), keep gliding it out
    // through the door to the chase pose instead of snapping.
    // Drive36 w09: haveli hall gets the same interior clamp/glide as
    // the Dakghar (was raw chase pull-in: ceiling clip + door framing).
    const room = havRoom ?? DAKGHAR_ROOM;
    let ic = clampInteriorCamera(cam.position, { x: ix, z: iz }, ih, room);
    // Drive59 w01: village houses get the same clamp/glide in their
    // rotated local frame (houseInterior canonical transform).
    let houseCam: { b: BuildingPlacement; ic: typeof ic } | null = null;
    for (const b of HOUSES) {
      const r = clampHouseCamera(b, cam.position, { x: ix, z: iz }, ih);
      if (r.blend > 0 && (!houseCam || r.blend > houseCam.ic.blend))
        houseCam = { b, ic: r };
    }
    // Drive67 lane01: far huts, same clamp/glide in hut-local frame.
    let hutCam: { hut: FarHut; ic: typeof ic } | null = null;
    for (const hut of FAR_HUTS) {
      const r = clampHutCamera(hut, cam.position, { x: ix, z: iz }, ih);
      if (r.blend > 0 && (!hutCam || r.blend > hutCam.ic.blend))
        hutCam = { hut, ic: r };
    }
    if (hutCam && hutCam.ic.blend >= ic.blend
        && (!houseCam || hutCam.ic.blend >= houseCam.ic.blend)) {
      ic = hutCam.ic; interiorHut = hutCam.hut; interiorHouse = null;
    } else if (houseCam && houseCam.ic.blend >= ic.blend) {
      ic = houseCam.ic; interiorHouse = houseCam.b; interiorHut = null;
    } else if (ic.blend > 0) { interiorHouse = null; interiorHut = null; }
    if (ic.blend > 0) {
      interiorRoom = room;
      if (!interiorLens) interiorLens = ic.blend >= 1
        ? { x: ic.x, y: ic.y, z: ic.z }
        : { x: cam.position.x, y: cam.position.y, z: cam.position.z };
      interiorLens = interiorHut
        ? stepHutLens(interiorHut, interiorLens, ic, dt, { x: ix, z: iz })
        : interiorHouse
        ? stepHouseLens(interiorHouse, interiorLens, ic, dt, { x: ix, z: iz })
        : stepInteriorLens(interiorLens, ic, dt, room, { x: ix, z: iz }); // Drive42 w11 hero keep-out
      cam.position.set(interiorLens.x, interiorLens.y, interiorLens.z);
      cam.lookAt(ic.lookX, gy + ic.lookY, ic.lookZ); // look past hero into room
    } else if (interiorLens) {
      // Drive37 X02 P1-2: no z gate on glide-out. The old
      // frontInnerZ+.77 gate nulled the lens regardless of its
      // distance to the chase pose — exit + turn east/west popped
      // the camera 0.8-2.8m in one frame. Keep gliding (routed
      // out through the door first, interiorExitTarget) until the
      // lens reaches the chase pose (<.05 below), however far
      // south/east the hero has walked meanwhile.
      const chasePos = { x: cam.position.x, y: cam.position.y, z: cam.position.z };
      interiorLens = interiorHut
        ? stepHutLens(interiorHut, interiorLens,
            hutExitTarget(interiorHut, interiorLens, chasePos), dt,
            { x: ix, z: iz })
        : interiorHouse
        ? stepHouseLens(interiorHouse, interiorLens,
            houseExitTarget(interiorHouse, interiorLens, chasePos), dt,
            { x: ix, z: iz })
        : stepInteriorLens(interiorLens,
            interiorExitTarget(interiorLens, chasePos, interiorRoom), dt,
            interiorRoom, { x: ix, z: iz }); // Drive42 w11 hero keep-out
      cam.position.set(interiorLens.x, interiorLens.y, interiorLens.z);
      // Drive78 lane03: while the glide lens is still close
      // (exit + turn east/west, lens ~1.1 m out), looking at
      // gy+1.3 put the hero's feet below the frame bottom
      // (NDC y -0.97). Aim at mid-body until the lens settles
      // behind the hero, blending back to 1.3 at chase distance.
      const glideD = Math.hypot(interiorLens.x - ix, interiorLens.z - iz);
      cam.lookAt(ix, gy + 1.3 - .3 * Math.max(0,
        Math.min(1, (4.7 - glideD) / 3.5)), iz);
      if (Math.hypot(interiorLens.x - chasePos.x, interiorLens.y - chasePos.y,
          interiorLens.z - chasePos.z) < .05) {
        interiorLens = null; interiorHouse = null; interiorHut = null; }
    } else { interiorLens = null; interiorHouse = null; interiorHut = null; }
  } else if (!dlg) { interiorLens = null; interiorHouse = null; interiorHut = null; } // Drive36 w09: keep lens across dialogue, no snap on exit
  updateDlgCam(dt); // after chase: blend toward/away from dialogue two-shot
  updateHouseLod(cam.position.x, cam.position.z); // w11 after cam final
  if (proofCam && !dlg) { // Drive32 w33 proof lens: rigid heading-relative
    // view (side/rear/front/numeric) the chase recovery cannot undo.
    // Target = the staged seat when there is one (passenger socket /
    // charpai anchor), else the interpolated hero/vehicle pose.
    // Obstacle pull-in is bypassed by design: proof shots stage in
    // the open; drag orbit is overridden while ?cam= is set.
    let tx = ix, tz = iz, lookY = gy + 1.0;
    const pSeat = passengerProof && !onFoot
      ? PASSENGER_SEATS[v.id].find(x => x.id === passengerProof) : undefined;
    if (pSeat) { const w = toWorld(v.x, v.z, v.heading, pSeat.pos[0], pSeat.pos[2]);
      tx = w.x; tz = w.z; lookY = gy + Math.max(.55, pSeat.pos[1] * .8); }
    else if (sit.seat) { tx = sit.seat.x; tz = sit.seat.z; lookY = gy + .55; }
    const yaw = ih + proofCam.yawOffset;
    const dist = proofCam.dist
      ?? Math.max(3.6, Math.min(6.2, chase.baseDist * .72));
    const pitch = .13;
    cam.position.set(tx - Math.sin(yaw) * dist * Math.cos(pitch),
      gy + 1.02 + Math.sin(pitch) * dist,
      tz - Math.cos(yaw) * dist * Math.cos(pitch));
    cam.lookAt(tx, lookY, tz);
  }
  if (stageCam) { // Drive43 w09 proof lens (closeups): rigid
    // Drive45 w01: wins over dialogue too — the !dlg gate silently
    // parked the lens on the dialogue/interior camera (Drive44
    // cow-close wall interior, camDist 18.84). Explicit ?proof=1
    // staging only; capture checks still require dlg closed.
    // world-space camera so the hero can park >6m away and never
    // occlude/flush the subject; overrides chase + ?cam= while set.
    cam.position.set(stageCam.p[0], stageCam.p[1], stageCam.p[2]);
    cam.lookAt(stageCam.t[0], stageCam.t[1], stageCam.t[2]);
  }
  if (stageFollow) { // Drive81 lane02 tracking proof lens: rigid
    // heading-relative offset from the interpolated pose, applied
    // after chase/proof/stage so nothing can strand it. Look
    // target rides jump lift on foot so the airborne frame keeps
    // the hero centred instead of cropping at the apex.
    const pose = followCamPose(ix, iz, ih, stageFollow.yawOffDeg,
      stageFollow.dist, gy + stageFollow.camY,
      gy + stageFollow.lookY + (onFoot ? heroLift : 0));
    cam.position.set(pose.p[0], pose.p[1], pose.p[2]);
    cam.lookAt(pose.t[0], pose.t[1], pose.t[2]);
  }
  updateHouseInstances(cam, sun); // w11 shadow-frustum keep
  updateRoadProps(Math.min(dt, .05));
  updateWorldInstances(cam, sun); // Drive30 w02 horizon/tuft/wear/tree compaction
  capFoliage(trees.group, qAt(gov.level).foliage);
  // Drive59 w10: whole-cull parked/traffic gaadis past 170 m
  // (re-show 160 m hysteresis; fog 85-340 m, so ~1/3 fogged at
  // cull). Sim/colliders/prompts untouched — visibility only.
  // Player gaadi is never in these lists. Digiboy traffic on the
  // far side of the loop stops paying 8-19 draws there.
  for (const q of [...parked, ...traffic]) {
    const d2 = (q.mesh.position.x - cam.position.x) ** 2
      + (q.mesh.position.z - cam.position.z) ** 2;
    q.mesh.visible = q.mesh.visible
      ? d2 < VEHICLE_WHOLE_CULL_M * VEHICLE_WHOLE_CULL_M
      : d2 < VEHICLE_WHOLE_SHOW_M * VEHICLE_WHOLE_SHOW_M;
  }
  birds.cull(cam); animals.cull(cam, sun); // Drive57 w09 fauna frustum compaction
  renderer.render(scene, cam);
  // Drive30 w05 VRAM vs <=96MB cap: cached scene-walk estimate.
  if (!vramCache || simT - vramAt > 2
      || vramCache.infoGeometries !== renderer.info.memory.geometries
      || vramCache.infoTextures !== renderer.info.memory.textures) {
    vramCache = estimateVram(scene, renderer); vramAt = simT;
  }

  (window as any).__state = {
    x: +v.x.toFixed(1), z: +v.z.toFixed(1), kmh: +readout.kmh.toFixed(1),
    heading: +v.heading.toFixed(2), fps, draws: renderer.info.render.calls,
    // Drive43 w09: curve/ford honesty gates need steer + lat-g +
    // true forward speed (kmh alone cannot prove a 90/120 entry).
    steer: +v.steer.toFixed(3), latG: +readout.latG.toFixed(3),
    speedMs: +v.speed.toFixed(2), gear: readout.gear,
    wheelDeg: +readout.wheelDeg.toFixed(1), slip: +v.slip.toFixed(3),
    nearNpc: nearNpc?.name ?? null, dlg: dlg ? dlg.npc.name + ' ' + (dlg.i + 1) + '/' + dlg.lines.length : null,
    dlgCam: dlgPose ? { side: dlgPose.side, az: dlgPose.azDeg, // w19 occlusion proof
      dist: +dlgPose.dist.toFixed(2), score: dlgPose.score,
      blocked: dlgPose.blocked, panelPx: Math.round(dlgPanelPx),
      blend: +dlgCamBlend.toFixed(2) } : null,
    // w76 unoccluded-proof: dlgCam.score is analytic (collider prisms);
    // this is the screen-space half — both speakers' head/torso/feet
    // projected to px vs the panel top, so a capture can ASSERT
    // in-frame + above-panel instead of eyeballing a screenshot.
    dlgProof: dlg ? dlgProofPx() : null,
    heroProof: heroProofPx(), // Drive81 lane02 assert hero-in-frame
    dlgUi: dlg ? dlgUiPx() : null, // Drive33 plate/transcript assert
    dlgNpcLoaded: dlg ? dlg.npc.person.group.children.length > 0 : null,
    // loaded: player GLB swapped in (false = fallback boxes, hour8-canal);
    // proof shots should wait for loaded && heroLoaded before capturing.
    loaded: !!mesh.userData.loaded, loadError: mesh.userData.loadError ?? null,
    loadErrors: [...loadErrors],
    heroLoaded: hero.group.children.length > 0,
    seatedErr: +hero.seatedErr().toFixed(4),
    contactErr: +hero.contactErr().toFixed(4), // Drive29 w03: palm/sole gate <=.015, was unsurfaced
    seatedDetail: hero.seatedDetail(), // Drive32 w08 per-limb cm
    entry: entry?.phase ?? null,
    // Drive86 lane-seated: onFoot/vehicle flip at the E-press
    // (save/velocity law), pose settles entryDur later — captures
    // that read seated as !onFoot shot ptruck mid-climb through
    // the cab side with seatedConfirmed=true (drive85 item 3).
    // seated/entryK are the pose truth: assert seated &&
    // seatedErr>=0 before calling a frame seated.
    seated: !onFoot && !entry,
    entryK: entry ? +Math.min(1, entry.t / entry.path.dur).toFixed(3) : null,
    // Drive86 lane-harness: entry progress for midclimb capture
    // asserts (phase alone cannot prove a shot is mid-entry).
    entryT: entry ? +entry.t.toFixed(3) : null,
    entryFrac: entry ? +(entry.t / entry.path.dur).toFixed(3) : null,
    heroVisible: hero.group.visible, // Drive24 W13 gates
    simT: +simT.toFixed(2), frames: totalFrames, groundY: +heightAt(v.x, v.z).toFixed(3),
    footY: +(heightAt(v.x, v.z) + foot.offset).toFixed(3), // w05 step-up
    supportId: foot.supportId, supportY: +foot.supportY.toFixed(3),
    jumpMode: jump.mode, crouchW: +heroCrouch.amount.toFixed(2), // Drive67: live crouch (jump.crouchW was always 0)
    punch: heroPunch.active, punchStamina: Math.round(heroPunch.stamina), // Drive79 laneP probe
    // Drive85 punch clock + guard weight for capture asserts.
    punchT: +heroPunch.t.toFixed(3),
    guardW: +punchPose(heroPunch, simT).guardW.toFixed(3),
    // Drive86 freeze/stage snapshot + live truth (onFoot/npc/react)
    // so a capture FAILs honestly instead of shooting a seated or
    // unstaged hero. {active:false} outside ?proof=1.
    humanStage: PROOF ? { ...humanStage.snapshot(), onFoot,
      npcName: stagedNpc?.npc.name ?? null,
      npcDistActual: stagedNpc ? +Math.hypot(stagedNpc.npc.x - v.x,
        stagedNpc.npc.z - v.z).toFixed(3) : null,
      contactHit: stagedContactHit,
      hitT: stagedNpc ? ((stagedNpc.npc as any).hitT ?? null) : null }
      : { active: false },
    airY: +(jump.mode === 'ground' ? 0 : jump.y - foot.supportY).toFixed(3),
    mantleId: jump.mantle?.id ?? null,
    vramMB: +vramCache!.totalMB.toFixed(1), // w05 vs <=96MB cap
    pixelRatio: +renderer.getPixelRatio().toFixed(3),
    gov: { level: gov.level, emaMs: +gov.emaMs.toFixed(1),
      pr: renderer.getPixelRatio(), aniso: qAt(gov.level).aniso,
      step: qAt(gov.level).label, parkedM: qAt(gov.level).parkedM,
      foliage: qAt(gov.level).foliage, on: GOV_ON,
      msaa: aaOn ? 'on' : 'off' },
    shadowMapSize: sun.shadow.mapSize.x,
    shadowType: flags.shadows ? (qAt(gov.level).soft ? 'pcfsoft' : 'pcf') : 'off',
    shadowHalf: Math.abs((sun.shadow.camera as THREE.OrthographicCamera).right),
    aa: aaOn, vramCapMB: VRAM_CAP_MB,
    // Drive36 w05: caps 130 draws / 300k tris / 96MB on renderer.info
    // totals (main + shadow). Capture gates assert perfBudget.ok.
    perfBudget: assessPerfBudget({ draws: renderer.info.render.calls,
      tris: renderer.info.render.triangles, vramMB: vramCache!.totalMB }),
    vramEstMB: +renderPlan.estTotalMB.toFixed(1),
    vram: { geoMB: +vramCache!.geometryMB.toFixed(1),
      texMB: +vramCache!.textureMB.toFixed(1),
      targetMB: +vramCache!.targetMB.toFixed(1),
      msaaMB: +vramCache!.msaaMB.toFixed(1),
      geometries: vramCache!.geometries, textures: vramCache!.textures,
      infoGeometries: vramCache!.infoGeometries,
      infoTextures: vramCache!.infoTextures },
    autoRev: autoRevT > 0, opening: opening.beat, // Drive30 w01 capture proof
    camX: +cam.position.x.toFixed(2), camZ: +cam.position.z.toFixed(2),
    camY: +cam.position.y.toFixed(2),
    tris: renderer.info.render.triangles, onFoot, vehicle: v.id, shor: Math.round(shor),
    riding, rideSpeed: +ridePose.speed.toFixed(2), ladder: climb.state, ladderId: climb.ladder?.id ?? null, falling, onRoof: foot.supportId?.startsWith('roof:') ?? false,
    // Drive60 w08 actions probe: capture gates assert jump/crouch/door
    jumpAir: heroJump.air, jumpLift: +heroLift.toFixed(3),
    crouch: +heroCrouch.amount.toFixed(2),
    doors: Object.fromEntries(houseDoors.map(d =>
      [d.id, +d.state.frac.toFixed(2)])),
    parked: parked.length, meshInScene: !!mesh.parent, traffic: traffic.length,
    // Drive59 w03 fleet probe: every instance + occupant claim.
    fleet: { playerUid,
      parked: parked.map(q => ({ uid: q.uid, id: q.id,
        occupant: q.occupant, seeded: !!q.seeded,
        x: +q.x.toFixed(1), z: +q.z.toFixed(1) })),
      traffic: traffic.map(t => ({ uid: t.uid, id: t.id,
        occupant: t.occupant })) },
    debug: DEBUG, surface: surfaceAt(v.x, v.z).kind, skidSegs: skidCount, // w05 no centre cache
    dlgClip: dlg?.npc.person.resolvedClip() ?? null, heroClip: hero.resolvedClip(),
    diaryOpen: !!diary?.open, northUp: settings.northUp, bestTimes, settings, // w10 probe
    dlgSep: dlg ? +Math.hypot(dlg.npc.x - v.x, dlg.npc.z - v.z).toFixed(2) : null,
    // B6 regression probe: clip vs translation per NPC (glide = sp>0.05
    // in Idle/Sitting; Dadi must read Sitting_* in every state).
    animals: animals.stats(), // w03 probe
    dogs: animals.snapshot().filter(a => a.sp === 'dog')
      .map(a => ({ id: a.id, x: +a.x.toFixed(1), z: +a.z.toFixed(1) })), // Drive32 dog-off-counter probe
    carriers: carriers.map(c => ({ id: (c.npc as any).carrier,
      phase: c.route.phase, loaded: c.bundle.visible,
      carryW: +c.carryW.toFixed(2), // Drive38 P02
      carryErrMm: c.npc.person.carryErr() < 0 ? -1
        : Math.round(c.npc.person.carryErr() * 1000),
      x: +c.npc.x.toFixed(1), z: +c.npc.z.toFixed(1) })),
    // Drive32 v06 seats probe: player claim, Dadi scatter, passenger
    // occupancy — capture gates read these, never infer from pixels.
    seat: { state: sit.state, id: sit.seat?.id ?? null,
      type: sit.seat?.type ?? null, weight: +sit.weight.toFixed(2),
      near: seatReg.nearestFree(v.x, v.z, v.heading)?.id ?? null,
      occupants: seatReg.snapshot() },
    dadiSeat: { state: dadiSeatNpc.state, lift: +dadiSeatNpc.lift.toFixed(2) },
    passenger: { proof: passengerProof,
      vehicle: passengerProof ? v.id : null, // w33: gate asserts proof seat belongs to this gaadi
      occupants: passReg.snapshot() },
    camProof: proofCam ? { label: proofCam.label,
      yawOffsetDeg: Math.round(proofCam.yawOffset * 180 / Math.PI),
      dist: proofCam.dist } : null, // Drive32 w33 ?cam= view actually staged
    npcs: npcs.map(n => ({ name: n.name, state: n.state,
      clip: n.person.resolvedClip(), beat: (n as any).beatId ?? null, sp: +(((n as any).sp ?? 0)).toFixed(2),
      walking: !!(n as any).walking, x: +n.x.toFixed(1), z: +n.z.toFixed(1),
      yaw: +n.yaw.toFixed(2), d: +Math.hypot(n.x - v.x, n.z - v.z).toFixed(2), // Drive42 w10 close walk-proof gate
      crush: (n as any).crushTier ?? null, // Drive61 wB impact tier probe
      w: +n.person.weight().toFixed(2) })), // Drive32 w02: w>=1 or T-pose blend
  };
  if (PROOF) (window as any).__probe43 = { // qa-hook: Drive43 capture lists, ?proof=1 only
    animalList: animals.snapshot().map(a => ({ id: a.id, sp: a.sp,
      x: +a.x.toFixed(2), z: +a.z.toFixed(2), state: a.state,
      yaw: +a.yaw.toFixed(2), pinned: a.pinned,
      spd: +(a.curSpd ?? 0).toFixed(2) })),
    birdList: birds.snapshot()
      .filter(b => b.sp === 'peacock' || b.sp === 'chicken'),
    parcel: { x: +parcelMesh.position.x.toFixed(2),
      y: +parcelMesh.position.y.toFixed(2),
      z: +parcelMesh.position.z.toFixed(2),
      visible: parcelMesh.visible },
    steer: +v.steer.toFixed(3), latG: +readout.latG.toFixed(3),
    speedMs: +v.speed.toFixed(2), gear: readout.gear,
    slip: +v.slip.toFixed(3),
    water: (window as any).__water ?? null,
  };
  // Player HUD (~10Hz): mode + speed, objective with bearing arrow and
  // distance, a controls hint that is full-strength for 7s after each
  // mode/vehicle change then fades to a faint reminder, and the transient
  // message on its own fading line. Yaw/g/fps/draws/tris are ?debug=1 only.
  hudAcc += rawDt;
  if (hudAcc >= .1) { hudAcc = 0;
    // B55: no HUD/minimap until first delivery, then staged fade-in
    // (HUD -> minimap -> full). Touch buttons stay: they are input.
    // Drive36 w08: future-save latch forces HUD+minimap visible
    // even mid-opening — warning + diary-reset path must be
    // reachable before progress is earned on a no-save session.
    const stage = isFutureSaveBlocked() ? Math.max(2, opening.hudStage) : opening.hudStage;
    if (pendingFleetGone.length && stage >= 1 && msgT <= 0) { // w08 restore-cap notice, once HUD can show it
      say('Fleet full — purani ' + pendingFleetGone.join(', ') + ' hat gayi', true);
      pendingFleetGone = []; }
    if (pendingSeedGone.length && stage >= 1 && msgT <= 0) { // Drive72 lane04 seed notice
      say(pendingSeedGone.join(', ') + ' khadi nahi ho payi — 1-9 dabake bula lo', true);
      pendingSeedGone = []; }
    // w21: opacity-0 HUD/minimap/credits were still clickable and
    // screen-reader present (invisible 132px diary button top-right,
    // credits pill over the no-UI wake frame). Visibility + pointer
    // events now follow the stage; a load error always surfaces.
    const showHud = stage >= 1 || loadErrors.length > 0;
    hud.style.transition = showHud ? 'opacity .8s'
      : 'opacity .8s, visibility 0s linear .8s';
    hud.style.opacity = showHud ? '1' : '0';
    hud.style.visibility = showHud ? 'visible' : 'hidden';
    const mmEl = document.getElementById('minimap');
    if (mmEl) { mmEl.style.transition = stage >= 2 ? 'opacity .8s'
        : 'opacity .8s, visibility 0s linear .8s';
      mmEl.style.opacity = stage >= 2 ? '1' : '0';
      mmEl.style.visibility = stage >= 2 ? 'visible' : 'hidden';
      // w21+w23: opacity-0 minimap must not be tappable/focusable.
      mmEl.style.pointerEvents = stage >= 2 ? 'auto' : 'none';
      mmEl.tabIndex = stage >= 2 ? 0 : -1;
      mmEl.setAttribute('aria-hidden', stage >= 2 ? 'false' : 'true'); }
    const crEl = document.getElementById('credits');
    if (crEl) { crEl.style.transition = 'opacity .8s';
      crEl.style.opacity = showHud ? '1' : '0';
      crEl.style.visibility = showHud ? 'visible' : 'hidden'; }
    const mp = missionPoint();
    const tx = carrying ? mp.x : DAKGHAR.x, tz = carrying ? mp.z : DAKGHAR.z;
    const tLeft = Math.ceil(missionPar() - missionT);
    const dist = Math.round(Math.hypot(tx - v.x, tz - v.z));
    // Bearing relative to facing (forward = sin/cos heading; +rel = target
    // to the left, hence the negated CSS rotation for the ↑ arrow).
    const rel = Math.atan2(tx - v.x, tz - v.z) - chase.viewYaw; // camera-relative (W25)
    const arrowDeg = -Math.atan2(Math.sin(rel), Math.cos(rel)) * 180 / Math.PI;
    const key = dlg ? 'dlg' : riding ? 'horse' : sit.seat ? 'sit' // Drive64 lane15 hint contexts below
      : climb.active ? 'climb' : onFoot ? 'foot' : v.id;
    if (key !== hintKey && (onFoot || mesh.userData.loaded || mesh.userData.loadError)) { hintKey = key; hintAt = simT; } // drive5: fade clock starts when he can actually drive, not behind loading overlay
    const hintAge = simT - hintAt;
    const hintOp = DEBUG || AUTO ? .92
      : hintAge < 7 ? .92 : hintAge < 11 ? .92 - (hintAge - 7) / 4 * .07 : .85; // h14 floor; w82 C6: .55 floor was 1.77:1 over white, .85 = 6.67:1 on the .78-alpha HUD
    if (mesh.userData.loadError && loadErrorShownFor !== mesh) {
      loadErrorShownFor = mesh;
      say(`Gaadi load nahi hui (${mesh.userData.loadError}) — fallback chal raha hai, ${COARSE ? '🚗 dabake' : '1-9 se'} dusri try karo`); // drive17: touch has no 1-6
    }
    touch.setContext(onFoot ? 'foot' : v.id === 'cycle' ? 'cycle' : 'vehicle'); // drive18: sublabels match hint below (STOP daud / ◉ halka brake), no-op unless changed
    // Drive64 lane15: riding/seated/climbing are onFoot=true, so
    // they inherited the foot hint teaching gated verbs (C jhuko /
    // B darwaza / 1-9 gaadi / baat from the saddle, parcel/gaadi
    // from a charpai, everything on a ladder). Each gets its own
    // hint naming only live verbs; foot jump is the handbrake
    // ACTION (Space is its default, remappable — hard 'Space' died
    // on remap). Cycle gains its live horn/diary, vehicle its R.
    const hint = COARSE
      ? riding ? '▲ dulki · STOP+▲ sarpat 60 · ◀ ▶ lagaam · ▼ roko/peeche · ◉ baad koodo · E utro'
        : sit.seat ? 'E/💬 utho · ▲ uth ke chalo'
        : climb.active ? '▲ chadho · ▼ utro · E seedhi chhodo'
        : onFoot ? '▲ chalo · ▼ peeche · ◀ ▶ turn · STOP daud · 💬 baat · E enter · ◉ koodo · 🚪 darwaza · C jhuko · Q shove · 📯 hat · 🚗 gaadi badlo' // Drive67 lane12 touch foot hint teaches koodo (button existed, hint hid it) // Drive63 lane02 baat/jhuko buttons exist now // drive17: STOP on foot IS sprint (Shift), ▼ walks back — hint hid both
        : v.id === 'cycle' ? '▲ dabaa-dabaa pedal (taal ~2/sec, dabaye rakha = dheere) · ◀ ▶ steer · ▼ brake · ◉ halka brake · 📯 ghanti · 📷 camera · F out · 🚗 gaadi' // Drive63 lane02 touch camera pair // w86 // drive17: cycle ◉ is light brake, not drift (keyboard hint fixed drive16, touch wasn't)
        : '◀ ▶ steer · ▲ gas · ▼ brake/reverse · STOP zor/emergency brake (▼ se tez) · ◉ drift · 📯 horn · 🪢 rassi (tractor) · 📷 camera · F out · 🚗 gaadi' // Drive63 lane02 touch camera pair
      : riding ? `${bindingLabel(settings,'forward')} dulki · ${bindingLabel(settings,'strongBrake')}+${bindingLabel(settings,'forward')} sarpat 60 · ${bindingLabel(settings,'left')}/${bindingLabel(settings,'right')} lagaam · ${bindingLabel(settings,'back')} roko/peeche · ${bindingLabel(settings,'handbrake')} baad koodo · ${bindingLabel(settings,'exit')}/${bindingLabel(settings,'enter')} utro · J diary`
        : sit.seat ? `${bindingLabel(settings,'enter')}/${bindingLabel(settings,'talk')}/${bindingLabel(settings,'exit')} utho · ${bindingLabel(settings,'forward')} uth ke chalo · J diary`
        : climb.active ? `${bindingLabel(settings,'forward')} chadho · ${bindingLabel(settings,'back')} utro · ${bindingLabel(settings,'enter')} seedhi chhodo`
        : onFoot ? `${bindingLabel(settings,'forward')}${bindingLabel(settings,'left')}${bindingLabel(settings,'back')}${bindingLabel(settings,'right')} chalo · ${bindingLabel(settings,'strongBrake')} daud · ${bindingLabel(settings,'talk')} baat · ${bindingLabel(settings,'enter')} parcel/gaadi · Q shove · X mukka · ${bindingLabel(settings,'handbrake')} koodo · C jhuko · V camera · B darwaza · ${bindingLabel(settings,'horn')} hat (janwar hatao) · 1-9 gaadi · J diary`
        : v.id === 'cycle' ? `${bindingLabel(settings,'forward')} dabaa-dabaa pedal (taal ~2/sec, dabaye rakha = dheere) · ${bindingLabel(settings,'left')}/${bindingLabel(settings,'right')} steer · ${bindingLabel(settings,'back')} brake · ${bindingLabel(settings,'handbrake')} halka brake · ${bindingLabel(settings,'horn')} ghanti · V/C camera · 1-9 gaadi badlo · ${bindingLabel(settings,'exit')} bahar · J diary`
        : `${bindingLabel(settings,'forward')} chalao · ${bindingLabel(settings,'left')}/${bindingLabel(settings,'right')} mod · ${bindingLabel(settings,'back')} brake/reverse · ${bindingLabel(settings,'strongBrake')} zor/emergency brake (${bindingLabel(settings,'back')} se tez) · ${bindingLabel(settings,'handbrake')} drift · ${bindingLabel(settings,'forward')}+${bindingLabel(settings,'back')} burnout/donut · ${bindingLabel(settings,'horn')} horn · R rassi (tractor) · ${bindingLabel(settings,'mute')} awaaz · V/C camera · 1-9 gaadi · ${bindingLabel(settings,'exit')} bahar · J diary`; // w10 bound-key labels
    // B59 pure HUD render; build label kept (Ratin version proof),
    // caller-owned since w21 so hud.ts can't ship a stale drive.
    hud.innerHTML = hudHtml({ buildLabel: BUILD_LABEL,
      onFoot, vehicleId: vehicleLabel(v.id), kmh: readout.kmh, // Drive75: HUD names Tacoma, not raw id
      gear: v.speed < -.05 ? 'R' : readout.gear,
      rpm: readout.rpm, rpmFrac: readout.rpmFrac,
      showGear: !onFoot && v.id !== 'cycle', shifting: readout.shifting, // Drive68 lane08 gear flash
      maxKmh: SPECS[v.id].maxKmh, limiter: !!readout.limiter, revKmh: SPECS[v.id].revKmh, // Drive69 lane09 bar+shift; Drive71 reverse scale
      arrowDeg, carrying, urgent: urgent(), parcelKind,
      targetName: mp.name, targetIsDoor: missionKind === 'door',
      distM: dist, tLeftS: tLeft, goldLeftS: Math.ceil(GOLD_FRAC * missionPar() - missionT), deliveries,
      rupees, izzat, shor, rank: rankTitle(), streak,
      brakeFade: onFoot ? 0 : v.brakeFade,
      brakeWarn01: onFoot ? 0 : v.brakeWarn01, // X08 pre-bite warning
      esc01: onFoot ? 0 : Math.min(1, (readout.escScrub ?? 0) / 3.1), // Drive51 w04 ESC lamp
      drift: !onFoot && (v as any).driftState?.dir
        ? { kmh: Math.abs(v.speed) * 3.6,
            sustainKmh: (v as any).driftState.sustainKmh,
            betaDeg: (v as any).slipAngle,
            betaWallDeg: (v as any).driftState.betaWallDeg } : null, // Drive126 caps chip
      hint, hintOpacity: hintOp, expanded: hudExpanded,
      // Drive77: compact hint only while teaching (11s per context);
      // it used to sit at .85 opacity forever (AUTO pinned .92) and
      // was the tallest block in every screenshot. Expanded = legacy.
      showHint: !dlg && (hudExpanded || DEBUG || hintAge < 11),
      colourblindSafe: settings.colourblindSafe, // w82 C3: HUD palette
      crouch01: onFoot && !riding ? heroCrouch.amount : 0, // Drive68 lane12 jhuke chip
      air01: onFoot && heroJump.air ? 1 : 0, // Drive68 lane12 hawa chip
      camLabel: onFoot ? (footCam ? FOOT_CAM_LABELS[footCam] : '')
        : camViewLabel(CAM_VIEWS[camView]), // Drive68 lane12 live view chip
      msg: msgT > 0 ? msg : '', msgOpacity: Math.min(1, msgT),
      loadError: loadErrors.length
        ? loadErrors[loadErrors.length - 1]
          + (loadErrors.length > 1 ? ` (+${loadErrors.length - 1} aur)` : '') : '',
      debugLine: DEBUG ? `${fps} fps · ${renderer.info.render.calls} draws · `
        + `${(renderer.info.render.triangles / 1000).toFixed(0)}k tris · yaw ${readout.yawDeg.toFixed(0)}/s · `
        + `${readout.latG.toFixed(2)}g · ${v.x.toFixed(0)},${v.z.toFixed(0)} · gov${gov.level}` : '',
    });
    if (diary?.open) diary.update(diaryData());
    if (stage >= 2) minimap.draw({ px: v.x, pz: v.z, heading: v.heading,
      kmh: readout.kmh, tx, tz, carrying, dakghar: DAKGHAR,
      parked: parked.map(p => ({ x: p.x, z: p.z })),
      traffic: traffic.filter(t => t.driver).map(t => trafficPoseKnocked(t)),
      t: simT, northUp: settings.northUp, colourblindSafe: settings.colourblindSafe,
      reducedMotion: settings.reducedMotion }); // w10 unified settings
  }
}
// ?talk=1 proof: on foot 1.6m road-side (north) of the nearest NPC with
// the dialogue two-shot already open, so one screenshot proofs it. Uses
// the real startDlg path; save load/write are skipped above so the proof
// never clobbers a player's save. Screenshot after __state.dlg is set,
// heroLoaded, and ~1s for the two-shot blend (0.85s) to settle.
// Drive33: ?talk=1 = legacy nearest NPC; ?talk=dadi|seth|tau|sunita|
// ramesh|amro stages THAT speaker (unknown slug stages nothing — a
// proof of the wrong person is worse than no proof), and
// ?talkLine=N (0-based, clamped) opens on that line so ONE shot can
// proof the hero nameplate + prev-line transcript, which line 0
// (NPC plate, empty prev slot) never could.
const talkSel = (params.get('talk') ?? '').toLowerCase().replace(/[^a-z]/g, '');
const talkNpc = !TALK ? null : !talkSel || talkSel === '1'
  ? npcs.reduce((best, c) =>
      Math.hypot(c.x - v.x, c.z - v.z) < Math.hypot(best.x - v.x, best.z - v.z) ? c : best, npcs[0])
  : npcs.find(c => c.name.toLowerCase().replace(/[^a-z]/g, '').includes(talkSel)) ?? null;
if (TALK && talkNpc) {
  const n = talkNpc;
  mesh.position.set(v.x, 0, v.z); mesh.rotation.y = v.heading;
  parked.push({ mesh, id: v.id, x: v.x, z: v.z, heading: v.heading, vx: 0, vz: 0, yawVel: 0,
    uid: playerUid ?? nextVehicleUid(v.id), occupant: null }); playerUid = null; // E re-enters it
  onFoot = true; hero.group.visible = true; scene.add(hero.group); hero.setSeated(null); // Drive24 detach
  v.x = n.x; v.z = n.z - 1.6; v.speed = 0;
  v.heading = Math.atan2(n.x - v.x, n.z - v.z); // face the NPC
  chase.yaw = v.heading;
  cam.position.set(v.x - Math.sin(v.heading) * 6, 3, v.z - Math.cos(v.heading) * 6);
  cam.lookAt(n.x, 1.25, n.z); // seed startDlg's side latch + blend from behind
  resetInterp();
  startDlg(n);
  const talkLine = parseInt(params.get('talkLine') ?? '', 10);
  const openDlg = dlg as { i: number; lines: Line[] } | null; // startDlg set it; TS cannot see that
  if (openDlg && isFinite(talkLine)) {
    openDlg.i = Math.max(0, Math.min(openDlg.lines.length - 1, talkLine));
    renderDlg();
  }
}
// Drive32 v06 proof staging (save writes disabled above): ?sit=<seatId>
// seats the hero on that charpai/chaupal seat. Drive32 w33 passenger:
// ?passenger=1 (legacy, first seat of current vehicle) |
// ?passenger=<vehicleId> (swap gaadi in place, first seat) |
// ?passenger=<seatId> (exact seat, vehicle inferred — all 9 B32 seats
// reachable, incl. auto-bench-r / pickup-bed-l / pickup-bed-r).
// Pair with ?cam=side / ?cam=side-r / ?cam=rear for the butt/feet
// gate. Unknown ids stage nothing — never invent a seat.
if (params.has('sit')) {
  const seat = seatReg.byId(params.get('sit') ?? '');
  if (seat && sit.forceSit(seat)) {
    onFoot = true; hero.group.visible = true; scene.add(hero.group);
    v.x = seat.x; v.z = seat.z; v.heading = seat.facing;
    v.speed = 0; v.slideX = 0; v.slideZ = 0;
    chase.yaw = seat.facing; resetInterp(); snapHeroFoot();
  }
}
if (params.has('passenger')) {
  const stage = resolvePassengerStaging(params.get('passenger'), v.id);
  // Claim BEFORE swapping anything: a refused claim stages nothing.
  if (stage && passReg.claim(stage.vehicle, stage.seatId, PLAYER_ID)) {
    if (stage.vehicle !== v.id || onFoot) {
      // Swap the gaadi in place at the staged pose (spawn / ?at= /
      // save pose stands; speed zeroed — this is a screenshot stage,
      // not a drive-in). Drop the old mesh and any parked entry that
      // owns it (saved-on-foot restore) so no ghost duplicate of the
      // old vehicle is left enterable / camera-blocking at the spot.
      scene.remove(mesh);
      for (let i = parked.length - 1; i >= 0; i--)
        if (parked[i].mesh === mesh) parked.splice(i, 1);
      v.switch(stage.vehicle);
      v.speed = 0; v.slideX = 0; v.slideZ = 0; v.steer = 0; v.slip = 0;
      susp.reset(SPECS[v.id].suspHz, SPECS[v.id].suspTravel,
        SPECS[v.id].wheelbase, SPECS[v.id].track,
        SPECS[v.id].axleF, SPECS[v.id].axleR, SPECS[v.id].wheelHz, v.id === 'tractor', v.id === 'auto'); // X06
      wheelLoadsS = [1, 1, 1, 1]; (v as any).setWheelLoads?.(null);
      mesh = spawnVehicleMesh(stage.vehicle, paintVariantSeq++ % 3);
      mesh.position.set(v.x, heightAt(v.x, v.z), v.z);
      mesh.rotation.y = v.heading; scene.add(mesh);
    }
    passengerProof = stage.seatId; onFoot = false;
    playerUid = nextVehicleUid(v.id); // Drive59 w03 staged instance claim
    hero.group.visible = true; mesh.add(hero.group);
    hero.group.rotation.set(0, 0, 0); hero.setAnim('Idle_Loop');
    chase.yaw = v.heading; resetInterp(); // rear default; ?cam= overrides
  }
}
// Drive59 w03 DRIVE EVERY CAR: seed one enterable parked instance of
// every type not already in the world (parked or hero-driven), at
// village spots poseClear-verified at boot with small nudges. Runs at
// end of boot: poseClear needs FOOTPRINT/colliders/traffic live.
{
  // Drive75: hero-driven non-seeded gaadi (boot seated in pickup) no
  // longer suppresses the seeded village instance; dry accept gate so
  // relocation can never land in johad reeds/wet ground.
  const heroSeed = onFoot ? null
    : { id: v.id, seededUid: seededUids.has(playerUid ?? '') };
  for (const spot of PARKED_SEED) {
    if (!shouldSeed(spot.id, parked, heroSeed)) continue;
    const clear = findClearPose(spot.x, spot.z, spot.heading, spot.id,
      true, (cx, cz) => !seedDryBlock(cx, cz, spot.heading,
        FOOTPRINT[spot.id]));
    if (!clear) { // Drive72 lane04: never vanish silently (Tacoma-gone class)
      console.warn('seeded vehicle found no clear ground', spot.id, spot.x, spot.z);
      pendingSeedGone.push(vehicleLabel(spot.id)); continue;
    }
    const m = spawnVehicleMesh(spot.id, paintVariantSeq++ % 3, true); // Drive86 parked tier
    m.position.set(clear.x, .06, clear.z); m.rotation.y = spot.heading;
    scene.add(m);
    const uid = nextVehicleUid(spot.id);
    parked.push({ mesh: m, id: spot.id, x: clear.x, z: clear.z,
      heading: spot.heading, vx: 0, vz: 0, yawVel: 0,
      uid, occupant: null, seeded: true });
    if (clear.relocated) console.warn('seeded vehicle relocated',
      spot.id, spot.x, spot.z, '->', clear.x, clear.z,
      clear.dist.toFixed(1) + 'm', clear.fromBlock);
    seededUids.add(uid);
  }
}
applySettings(); // w10 boot: sensitivity/reduced/HUD scale from save
if (params.has('diary')) { diary.update(diaryData()); diary.toggle(true); } // proof shot, no save write
requestAnimationFrame(frame);
const fitCam = () => { cam.aspect = innerWidth / innerHeight;
  cam.fov = cam.aspect < 1 ? 74 : 58; }; // w80 portrait hfov 30->41deg
fitCam();
addEventListener('resize', () => {
  applySettings(); // w10 HUD scale viewport cap
  fitCam();
  cam.updateProjectionMatrix();
  renderPlan = planRender({ cssW: innerWidth, cssH: innerHeight,
    devicePixelRatio, maxPixelRatio: maxPr, shadowMapSize, antialias: aaOn });
  if (prRaw) {
    const forced = Math.min(2, Math.max(.25, parseFloat(prRaw) || 1));
    renderPlan = { ...renderPlan, pixelRatio: forced };
  }
  gov = { level: 0, emaMs: gov.emaMs, dwellS: 0, coolS: 2 };
  renderer.setPixelRatio(renderPlan.pixelRatio);
  renderer.setSize(innerWidth, innerHeight);
  applyQuality(sun, renderer, scene, qAt(0), flags.shadows);
});
