// Drive94 lane-animals (procedural only, nothing downloaded,
// kept Sketchfab horse/cow still auth-blocked — no bypass):
// (1) horse turn bank — matrix roll was slope-only, shader roll
// gait-phase only, so canter/gallop corners were bolt upright;
// now horseTurnLean (half physics bank, cap 11.5deg, trot-gated)
// on a smoothed yaw-rate. (2) herd alarm — shove/vehicle hit
// moved only the victim; bystander small stock now bolts from a
// close incident, big stock/horse go head-up (alarmReaction,
// deterministic, no rng draws). Still clay ceiling: banked,
// scattering clay is not a realistic horse/cow.
// Drive91 lane-animals (procedural only, picture cards A1-A12 still
// pending Ratin keep/next, NOTHING downloaded): gallop "barrel
// shrink" was applied to part>8.5 = lower legs (10-13) + contact
// disc (9), never the barrel (part 0) — planted fore hooves were
// dragged up to 12% toward the origin (~10cm fore-aft skate at
// z=.84) through fore stance and the disc pulsed, while the
// ribcage it was named for never moved. Now barrel-only x-scale
// (tack tone>=5 excluded so saddle/stirrup contact holds, legs/
// disc untouched; mirror horseBarrelShrink). Saddle blanket was a
// plain rust-red solid slab (.63 wide, vertical sides to y=1.18,
// wider than the .56 barrel): bottom edge tapered to the flank
// (zero tris) + tone-6 Rajasthani pattern in the coat shader
// (indigo border, marigold trim, cream diamonds, dust-faded hem,
// theme-graded; mirror saddleBlanketMotif). Mane/tail dark points
// were smooth clay plates: strand banding in the tone-2 branch
// (mirror hairStrandShade). Still clay ceiling — a patterned
// blanket and strand shading are not a realistic horse; that
// needs the A1/A2/A3 rigged model Ratin picks from pictures.
// Drive68 lane04 (procedural only, Quaternius pick still pending):
// horn flee was radial — honk from behind sent goat/dog/horse
// straight down the road ahead of the gaadi (measured +4.80m
// forward, 0.01m lateral in 1.6s; NPCs got lateral dodge Drive44,
// animals never did), honk spam re-triggered flee forever (goat
// herded 36.7m in 10s), and cow/buffalo never yielded to a horn
// at all (look-up only, alternating moved=0). Now: lateral flee
// off the approach line (heading from main), 4s horn habituation,
// cow ambles aside on 2nd close honk / buffalo on 3rd (scold
// counts unchanged). Herd separation share was flee-flag based:
// a goat shoved a 650kg buffalo 0.407m in ONE frame (44% share,
// full pen resolved positionally). Share is now inverse-mass
// with a per-species correction-rate cap (buffalo <=.55m/s).
// Flee/dodge yaw caps ignored grip: goat flee lat accel 9.1,
// dog 11.0, dog dodge yaw 21 m/s^2; turn rate now grip-capped
// by speed and flee slows in the turn like walk. Predictive
// dodge corridor was capR+1.0m for every gaadi — cycle and
// truck alike; now capR + vehicle halfWidth + .25 (main feeds
// FOOTPRINT r, default .75 = old law). Palette re-measured all
// coat tones (base/belly/mark/patch): hue inside 40-110deg,
// no recolour. Still clay ceiling — reactions only, not realism.
// Drive67 lane04 (procedural only, Quaternius pick still pending):
// herd separation was an orientation-blind circle (min centre dist
// 1.15*(capR sum)): two buffalo nose-to-tail could interpenetrate
// 1.30m, horse 1.44m, cow 1.00m before it engaged — live herd
// sampled 27.2% of frames with capsule pen >1cm, worst .40m.
// Separation is now capsule-vs-capsule (herdSeparation, inflated
// radii keep the old 15% side margin continuous at contact).
// Goat/dog body velocity teleported on bolt (0->4.6m/s dog flee in
// one frame, 7.7cm displacement under near-neutral legs, stance
// hoof 22% of ground speed frame 1, ~12.5cm integrated skate):
// walk/flee/dodge now accel-ramp like horse/bovine, arrival glides
// out instead of stopping dead (goat react .75->.85s so the ramped
// dodge still clears a fast vehicle). Palette measured (hue
// 52-91deg, worst nearest-hero-anchor dE 24.7): pale-coat lum
// .489 vs hero cream .429 tightened via pale compression.
// Still clay ceiling — spacing/accel only, not realism.
// Drive66 lane03 (procedural only, Quaternius pick still pending):
// horse/goat/dog shader u=fract(cyc+off-.75) made touchdown land at
// cyc=.75-off, REVERSING the authored offset tables: walk footfalls
// were FR,RR,FL,RL (diagonal-sequence, primate-style) not the
// lateral sequence RL,FL,RR,FR bovine already had; canter put the
// lead fore BEFORE the diagonal pair (suspension after the pair,
// not the lead); gallop/dog-bound ran the opposite lead to the
// table/tests. u=fract(cyc-off+.25) => touchdown cyc=off+.25:
// walk FR,RL,FL,RR (lateral, fore touchdowns FR@0/FL@.5 unchanged
// so body-roll/head-nod walk timing is untouched), canter
// RL,RR+FL,FR, gallop/bound RL,RR,FL,FR as authored. Gallop/bound
// phase-locked terms (head nod, spine pitch/flex, barrel shrink,
// dog life pitch) sign-flipped to keep their footfall relation;
// suspension lift re-phased to the measured suspension centre
// (sin(phase+.53), max ph=1.04 = gallop suspension centre; was
// sin(phase+4), max 1.13rad after centre). Bovine untouched.
// Still clay ceiling — sequence only, not realism.
// Drive64 lane09 (procedural only, Quaternius pick still pending):
// gait amp was written raw from the speed law: animalGait/bovineGait
// amp floors at .34/.40, so the frame gs crossed .05 m/s (and the
// frame it fell back) every leg teleported between neutral and the
// frozen phase pose — up to .28m hoof fore-aft in one frame
// (buffalo; goat .16m, dog .14m; horse dodge .46m), every wander
// start/stop. Displayed amp is now a rate-limited envelope
// (gaitAmpStep) and phase rate scales by sin(law)/sin(disp) x
// duty ratio, capped 1.8x (gaitRateScale: short first steps at
// quicker cadence) so stance hoof speed stays = ground speed
// through the ~.12s unfold / ~.2s settle. Steady-state amp,
// duty, footfall order unchanged. Still clay ceiling.
// Drive57 w02 (procedural only, Quaternius pick still pending):
// buffalo/cow/horse barrel was a merged-ellipsoid sausage: widest
// at the waist (plan view), near-circular cross-section (upper
// flank 87-98% of mid width), flat topline, belly bottom flat.
// shapeBarrel() deforms part-0 vertices only (zero tris/draws):
// chest/hip plan bulge + waist pinch (clamped to the old barrel
// width so stance/capsule tests hold), teardrop section (narrow
// spine, tucked belly), topline dip behind withers/hump/ridge,
// mid-belly sag + rear flank tuck (udder lifted into the belly).
// Welded smooth normals recomputed for part 0 so Lambert shading
// follows the new flank planes. Goat/dog untouched. Still clay
// ceiling — shaped ellipsoids, not realism.
// Drive56 w04 (procedural only, Quaternius pick still pending):
// buffalo/cow/goat/dog body bob switched on the walk/flee STATE
// boolean: full +-8-10mm gait bob one frame, breath bob the next
// (up to ~13mm one-frame snap at walk start/stop), and a blocked
// animal in walk state held a frozen +-10mm float/sink. Bob now
// blends gait<->breath by speed (gaitBob, same .05-.6m/s ramp as
// bovineBodyRoll). Horse support-drop path untouched. Zero
// tris/draws. Still clay ceiling — motion only, not realism.
// Drive54 w01 (procedural only, Quaternius pick still pending):
// dog was the last splayed stance (buffalo/horse Drive51, goat
// Drive52, cow Drive53): leg outer .225m on a .183m barrel
// (+23%, hind thigh .113m half-width vs .092m barrel half, paw
// centres .15m apart). Leg x tucked (front .54br->.44br, hind
// .62br->.50br) so thigh outer ~flush and paws land under the
// barrel; resize/reposition only, zero tris/draws. Still clay
// ceiling — merged ellipsoids, not realism.
// Drive53 w03 (procedural only, Quaternius pick still pending):
// cow was the stance Drive51/52 missed (hind leg outer .80m on a
// .56m barrel, cannon centres .53m): tucked + thigh/cannon/hoof
// tapered like buffalo w04. Neck capsules (buffalo/cow/goat) were
// fat sausages whose tip cap poked above the poll (buffalo part-1
// top 1.63m, neck dia = head width): slimmed/shortened so the tip
// tucks inside the skull. Horse blaze + buffalo forehead star were
// ellipsoids rotated the wrong way (long axis up-forward, proud
// plate on the face; star was the buffalo's tallest point 1.66m):
// laid along the face. Dog ear tip .77m on .56m withers shortened,
// sniff graze deepened (replica nose .234m -> .186m), goat/dog thigh balls
// slimmed, udders tucked. Resize/reposition/rotate only, zero
// tris/draws. Still clay ceiling — merged ellipsoids, not realism.
// Drive52 w04 (procedural only, Quaternius pick still pending):
// worst buffalo/horse/goat silhouettes, resize/reposition only,
// zero tris/draws. Buffalo head rode horse-high (horn top 1.76m
// on 1.45m withers, nose 1.79m, total 3.04m) over a 1.58m
// withers ridge: carriage lowered/closer, head narrower, ridge/
// chest/rump topline flattened, thigh/cannon/hoof tapered.
// Horse croup 1.61m ~ withers 1.63 and mane plates topped
// 2.01m (mohawk over the crest), muzzle front 1.84m: croup
// dropped, mane flattened onto the crest, face shortened.
// Goat head spanned .56m (nose .82m, total 1.32m on .84m spec),
// horn tip 1.00m on .76m withers, legs splayed .36m wide on a
// .29m barrel: face/horns shortened, stance tucked, cannon
// slimmed (grazeDrop +.052 holds the graze nose). Still clay
// ceiling — merged ellipsoids, not realism.
// Drive51 w23 (procedural only, Quaternius pick still pending):
// buffalo/horse stance was splayed wider than the barrel — measured
// leg outer width .90m on a .65m buffalo barrel, .71m on a .56m
// horse barrel (real stock: thigh outer ~flush with the flank,
// cannon centres ~.40m buffalo / ~.35-.38m horse apart). Leg x
// tucked under the barrel (buffalo .72br->.50br, horse legX
// .20/.21->.175/.19); resize only, zero tris/draws. Still clay
// ceiling — merged ellipsoids, not realism.
// Drive51 w01 (procedural only, Quaternius pick still pending):
// cow/goat/dog eyes were a floating ~0.82m black blade beside the
// animal — a Drive49 trailing comment swallowed the eye x argument
// and shifted the rest (see eye add below). Restored; zero
// tris/draws. Still clay ceiling — not realism.
// Drive29 W09 — visible animals: buffalo/cow/horse/goat/dog + grass carriers.
// One InstancedMesh per species = 5 draws (+1 fodder/carrier bundles),
// merged clay geometry (smooth ellipsoids/capsules, vertex colours, baked
// contact ellipse, castShadow on buffalo/cow/horse only (Drive43 w05),
// zero licence
// surface; CC0 GLB candidates in CANDIDATES.md swap in behind same API).
// Head graze / leg gait / tail swish = per-instance attribute in shader.
// Reactions delegate numbers to entities.ts PROFILES (immovable/scatter).
// Integrator: initAnimals(scene,{heightAt}), step(dt,player), honk(x,z,spd,
// onFoot) beside birds.scatter, hitTest(vehicle) in stepPeople slice.
// Drive32 w16: hit/dodge/scold verbs. Predictive vehicle dodge (TTC +
// lateral miss distance, species reaction window: horse early, cow
// late/slow so it stays a roadblock at speed, goat/dog last-second
// dart), on-foot scold ("Hat!") that finally moves a cow off the road
// by voice instead of force, on-foot shove with species consequences
// (horse rear-kick knockback, cow izzat cost), species-mass vehicle
// hit (horse != 25kg goat) + glancing hit while dodging + witness
// reaction for main to stage. All deterministic (seed tiebreaks).
// Drive37 A02 bovine realism: buffalo/cow 4-beat lateral-sequence walk
// (duty ~.61, stance hoof speed linear = no skate), two-segment legs
// (knee/hock fold in swing, parts 12-15), head yaw/ear/jaw/blink life
// (aLife attribute, bovine only), ruminate cycle, turn/accel caps for
// 450-650kg stock, tapered buffalo legs, coat gradient + wider tint/
// scale variation. Draws unchanged (6), tris down. Horse/goat/dog
// geometry, gait and shader paths untouched.
// Drive38 A05 life wiring (animalLife.ts engine, landed Drive37 as a
// module, wiring rejected stale-base): per-animal head scan/look-at/
// nod/roll, independent ear flicks, tail spring sway+lift, species
// breathing with ribcage weight — all species, via aLifeB/aLifeC
// instanced attrs (aLife name already owned by A02 bovine jaw/blink/
// ear-alert, kept; bovine head yaw stays A02 ruminate/look-at, A05
// yaw drives horse/goat/dog). Ears stay part 7 both sides (A03
// geometry; side by x sign in shader). Replaces the aAnim.w sine
// breath/head-sway/ear-flick/tail-shear stack — one life engine, not
// stacked sines. Zero extra draws/tris; life seeds off idx+species,
// never the herd rng, so spawn homes/jitter/tint are bit-identical.
// Drive38 A01 horse (rebased from Drive37 A01, Drive31 base, onto
// Drive38 HEAD): articulated two-segment legs (knee/hock fold +
// fetlock extension, lower legs parts 10-13), 4-beat walk -> trot ->
// gallop phase table (horseGait), neck+head graze chain (head part 7,
// modelled nose ~0.23m, grazeDrop retired for horse), breathing/
// head-scan/tail-burst idle, accel-limited walk/flee/dodge. Geometry
// tri-cut to the V04 per-instance cap (<=1250, was 1958 in A01) and
// S04 coat/blaze/w03 mane-side/w16 verbs preserved. Other species'
// geometry/shader paths untouched.
// Drive39 merge (A05+A01): the horse shader consumes aLifeB/aLifeC
// (breath/ear flick/head scan+pitch+roll/tail sway+lift from the
// A05 engine) in place of A01's sine idle stack; A01 gait table,
// graze chain, stamp and support-leg bob are kept. One life engine
// for every species, horse included.
// Drive42 w09 clay gait/coat (no downloads, zero tris/draws): goat/dog
// walk was a diagonal trot at every speed — now 4-beat lateral walk ->
// trot -> bound/gallop phase blend by amp (smallStockPhaseOffsets);
// flee shader amp x1.25 removed (20% over-stride vs animalGait sweep);
// swing hoof lift/tuck scaled by bound (walk clearance was 30% of leg
// = high-stepping); coat dark-points tone (mane/hoof/tail/beard/paw)
// takes the per-coat patch colour instead of one SPEC near-black for
// every coat (chestnut/grey horse manes); dust/mud now reaches horse/
// bovine lower legs (parts 10-15, was clean cannon under dusty thigh).
// Drive43 w05 cheap P1 (drive42b animals §6, no asset download —
// near-tier GLB still blocked on Ratin's picture pick): buffalo shade
// lift (palette + sheen + emissive floor, was near-black slab in
// shot 01), horse mane mirrored to +x flank (+64 tris, cap held),
// cow flank patches sunk/flattened (plate -> marking), castShadow
// buffalo/cow/horse with depth-material disc discard + shrunk outer
// contact disc, slope pitch/roll from heightAt gradient (clamp 6deg)
// so hooves/disc follow banks. Clay ceiling unchanged: form is still
// merged ellipsoids; this is "less bad while waiting", not realism.
// Drive47 w05b (procedural only, Quaternius pick still pending):
// horse gait barrel roll. The Drive46 note below credited horse
// shader barrel roll, but that roll was standing-only
// (.018*sin(tw*.16)*(1-moveB) = exactly 0 while moving), so a
// walking horse had head nod + bob over a rigid level barrel.
// horseBodyRoll: +-1.4deg walk / +-0.7deg trot / +-0.2deg gallop
// (spine pitch owns gallop), peak at FL touchdown (ph=pi, same
// -cos convention as bovine/goat/dog), barrel-only (part 0) about
// the existing y=1.0 pivot so legs/head/planted hooves untouched,
// blended with the standing roll by the same moveB (no snap).
// Zero tris/draws. Still clay ceiling — not realism.
// Drive49 w03 small-stock head articulation (procedural only,
// Quaternius pick still pending): goat/dog head was part 1 with
// the neck, so graze pitched the whole head rigidly (goat 61.9deg
// plank, horns/beard swung down; dog 35.5deg sniff plank).
// Bovine got counter-rotation Drive45, horse Drive38; small stock
// never did. Head/muzzle/nose/eyes/horns/beard now part 16 and
// counter-rotate about the poll (goat 40% -> net 37.1deg, dog
// 35% -> net 23.1deg); grazeDrop +.06/+.05 holds the nose at the
// grass (goat .168m, dog .235m, unchanged). Zero tris/draws.
// Still clay ceiling — replacement awaits Ratin's picture pick.
// Drive46 w08 (procedural only, Quaternius pick still pending):
// goat/dog gait trunk roll. Bovine had matrix hip-sway roll while
// walking and horse has shader barrel roll, but small stock moved
// with a rigid level trunk (standing weight-shift roll only, and it
// switched OFF when moving) — legs cycling under a level barrel is
// a puppet tell. smallStockBodyRoll: +-1.7deg goat / +-1.0deg dog
// at walk, peak at foreleg touchdown (weight acceptance, same
// convention as bovine sin(phase)), faded 75% in bound/pronk where
// spine flex owns the motion, blended with the standing roll so
// walk start/stop has no snap. Matrix-only: zero tris/draws.
// Still clay ceiling — replacement awaits Ratin's picture pick.
// Drive45 w07 (procedural only, Quaternius pick still pending):
// bovine head/neck articulation in graze. Buffalo/cow head was part
// 1 with the neck, so the whole head pitched the full graze angle
// (63deg buffalo) as one rigid plank — face diagonal, horns swung
// down. Head is now part 16 and counter-rotates 35% of the graze
// angle about the poll (horse had this since Drive38; bovine did
// not), so the face stays nearer vertical while the neck slopes.
// grazeDrop +.07/+.08 keeps the nose at the grass. Zero tris/draws.
// Still clay ceiling — replacement awaits Ratin's picture pick.
// Drive44 w07 (procedural only, Quaternius pick still pending):
// shared linear-stance leg pose + real duty for horse/goat/dog
// (bovine had it since Drive37; the rest skated on a sinusoid),
// horse proportions (deeper/longer barrel, thicker legs, slimmer
// neck, overlapping mane, smaller head), walk head-nod, hoof-plant
// bob. Still clay ceiling — replacement awaits Ratin's picture pick.
// Drive30 w03: registry capsule colliders (role 'animal', synced per
// step, hero/NPC blocked, vehicle resolve skips — hitTest owns it),
// animals resolve out of static hard colliders (no fleeing through
// houses), grass-carrier waypoint routes + drop/pickup cycle, sparse
// ambient vocalisations via onSound. Homes re-measured vs shipped
// registry: cow/dog homes were inside house-a-ne / haveli plinth.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PROFILES } from './entities.ts';
import { circleContact, type ColliderRegistry } from './colliders.ts';
import { insideDakghar, insideHaveli } from './dakghar.ts'; // Drive32 + Drive74 interior keep-outs
import { footfallCrossings } from '../ui/stepAudio.ts'; // Drive37 X09
import { AnimalLife, relativeBearing } from './animalLife.ts'; // Drive38 A05
import { compactInstances, cameraFrustum, shadowFrustum, sphereLive } from './faunaCull.ts'; // Drive57 w09
import { themeMaterial, themeGradeHex, THEME_GRADE_GLSL } from './theme.ts'; // Drive60 w06 rusty unify
import { crushImpact, startCrush, stepCrush, crushPose,
  type CrushBody, type CrushTier } from '../sim/crush.ts'; // Drive61 wB
import { footprintOffsets } from '../sim/collision.ts'; // Drive63 lane04
import { HORSE_RIDE, stepHorseRide, horseSurfaceDist, canClearFence,
  rideImpactScrub, horseGaitLaw, capsuleContact, herdScrubFrac,
  jumpPitch, jumpAirFrac, LAND_RECOVER, canDismount, horseGroundCap,
  type RideInput, type RideGround } from './horseRide.ts'; // Drive58 w02 + Drive60 w03 + Drive66 lane02 + Drive67 lane03
import { BOVINE_OFFSETS, horsePhaseOffsets, horseDuty, gaitDuty,
  boundBlend, smallStockPhaseOffsets, hoofEvents, hoofDustStrength,
  bovineGait, horseBodyBob, horseTurnLean, alarmReaction,
  alarmFleeDir } from './gaitEvents.ts'; // Drive94 lean + herd alarm
export { HORSE_PHASES, horsePhaseOffsets, horseDuty, gaitDuty,
  boundBlend, smallStockPhaseOffsets, quadrupedLegPose, bovineGait,
  bovineLegPose, horseSprintBlend, horseLegPose, horseBodyBob,
  horseHeadNod, horseBodyRoll, horseBarrelShrink, horseTurnLean,
  alarmReaction, alarmFleeDir }
  from './gaitEvents.ts'; // Drive93 pure gait law, re-exported

export type Species = 'buffalo' | 'cow' | 'horse' | 'goat' | 'dog';
/** Drive95 GLB skin slot (see Animals.skinFeed). */
export interface SkinSlot { id: string; sp: Species; x: number; y: number;
  z: number; yaw: number; spd: number; state: string; ridden: boolean;
  airborne: boolean; phase: number; seed: number; roll: number }
export interface AnimalPlayer { x: number; z: number; speed?: number; onFoot?: boolean;
  /** w16: player velocity for predictive dodge (vehicle only). */
  vx?: number; vz?: number;
  /** Drive68: vehicle half-width (FOOTPRINT r) for the dodge
   *  corridor; omit = .75 (the old capR+1.0 law). */
  halfWidth?: number }
export interface AnimalsOpts { seed?: number; heightAt?: (x: number, z: number) => number;
  /** Drive67 lane03: ground under the ridden horse (surface grip/
   *  roll + water/mud depth); grade is derived from heightAt along
   *  the heading in rideStep. Omit = firm flat (unit tests). */
  groundAt?: (x: number, z: number) => RideGround;
  /** Drive68 lane03: ridden horse knocks pushable/knockable props
   *  (cones/crates) instead of walling on them; main wires
   *  knockRoadProp. Omit = props still pass through, unknocked. */
  onKnockProp?: (id: string, vx: number, vz: number,
    x: number, z: number) => void;
  homes?: Partial<Record<Species, [number, number][]>>;
  onSound?: (id: string, x: number, z: number, seed?: string) => void; // Drive43 seed=animal id, per-individual pitch
  /** Drive93: dust kick at hoof strike/liftoff only (never
   *  continuous). strength 0..1, leg 0..3 FL FR RL RR. Main wires
   *  its dust particles; omit = no dust (unit tests). */
  onHoofDust?: (sp: Species, x: number, z: number, strength: number,
    kind: 'strike' | 'liftoff', leg: number) => void;
  /** Drive30 w03: when given, every animal registers a capsule
   *  collider (id 'animal:<id>', role 'animal') and syncs it each
   *  step; animals also resolve out of its static hard colliders.
   *  Omit in unit tests that don't want the singleton polluted —
   *  pass a fresh ColliderRegistry there. Main passes the singleton. */
  registry?: ColliderRegistry }
interface Spec { n: number; len: number; h: number; leg: number; neck: number;
  head: number; body: number; belly: number; dark: number; horn: number;
  /** Drive32 w03 pale marking (buffalo socks/star/muzzle, horse blaze):
   *  the feature that breaks the one-colour blob at spawn distance. */
  mark?: number;
  profile: string; graze: number; walk: number; flee: number; r: number;
  /** Drive35: extra head drop (m at full graze, scaled by distance
   *  from the neck pivot so the neck stretches instead of detaching).
   *  Rotation alone left cow/goat muzzles .70/.36m above the grass:
   *  the head is only ~.5m from the pivot, it cannot reach ground. */
  grazeDrop?: number;
  /** w03 capsule collider: half spine length + radius along yaw.
   *  Sized to the clay body (barrel half-width ~.26 buffalo) plus a
   *  forgiving margin — the old r=1.05 circle was a 2.1m invisible
   *  wall sideways and pass-through at head/tail. */
  capHalf: number; capR: number;
  /** w16: real mass (vehicle dv), dodge reaction window (s of TTC),
   *  dodge burst speed, vehicle-loss cap, hit shor/izzat. */
  mass: number; react: number; dodgeSpd: number; lossCap: number;
  shorHit: number; izzatHit: number;
  homes: [number, number][] }
// Real metres (Murrah buffalo ~1.45m withers, desi cow 1.3, horse 1.6,
// goat .75, street dog .55). Homes: spawn/chaupal/Dakghar sightlines
// (birds anchors ~(-2,45), Dakghar ~(-18,50)); integrator may re-home.
const SPEC: Record<Species, Spec> = {
  // Drive32 w02: body/belly lifted from near-black (0x3a3a40/0x2e2e34
  // read as a featureless blob against the Dakghar forecourt shadow,
  // Drive31b-01/03/04) to Murrah slate-grey; muzzle/hooves stay dark,
  // horns lightened so the crescent reads at spawn distance.
  buffalo: { n: 3, len: 2.3, h: 1.45, leg: .72, neck: .55, head: .62,
    body: 0x57534c, belly: 0x837b6e, dark: 0x2e2b27, horn: 0xcabfa4, mark: 0xd9d2c2, // Drive43 w05 shade lift (was 45423e/716a60/211f1c)
    profile: 'animal-immovable', graze: 1.1, grazeDrop: .52, walk: .55, flee: 0, r: 1.05, capHalf: .72, capR: .46, // Drive36 w07: graze nose was ~.66m up (cow/goat got drop Drive35, buffalo/horse did not)
    mass: 650, react: .55, dodgeSpd: .9, lossCap: .3, shorHit: 10, izzatHit: -2,
    homes: [[8, 38], [11, 41], [-14, 34], [16, 52]] },
  // Drive35 oversize fix: SPEC h was real (1.32 withers) but geometry
  // measured 2.00m tall / 2.83m long (head carriage + horns + len).
  // len is the nose-to-tailhead scale, not chest-to-rump: 1.78.
  // r stays .95: main.ts hero push-out gates stock on r >= .9.
  cow: { n: 3, len: 1.78, h: 1.32, leg: .68, neck: .44, head: .50,
    body: 0xd8cfc0, belly: 0xcabfa8, dark: 0x8a6a4a, horn: 0xb09a78, mark: 0x9a6b45,
    profile: 'animal-immovable', graze: 1.05, grazeDrop: .48, walk: .6, flee: 0, r: .95, capHalf: .56, capR: .40,
    mass: 450, react: .8, dodgeSpd: 1.5, lossCap: .35, shorHit: 12, izzatHit: -3,
    // w03 re-home: (-9,40) inside haveli plinth, (13,46) inside house-a-ne.
    // Drive74: that re-home landed at (-8,39.5)/(-6,37) — still inside
    // the haveli hall (inner x[-9.65,5.65] z[34.85,41.15]), so cow-0/1
    // spawned and lived indoors (Drive73 tester frame 01: cow in the
    // room, hero teleport (-2,37) stock-pushed out through the back
    // wall to z34.1). New homes: west grazing strip between the
    // flooded field (east edge x-15) and haveli west wall (x-10),
    // south of the Dakghar, clear of the chaupal sightline.
    homes: [[-12, 32], [-11, 27], [13, 44], [-25.5, 46]] }, // Drive32: [-20,44] was INSIDE Dakghar
  horse: { n: 2, len: 2.35, h: 1.62, leg: .92, neck: .72, head: .60,
    body: 0x74452a, belly: 0x9c6f42, dark: 0x2b1d14, horn: 0x2b1d14, mark: 0xe9ddc6,
    // Drive38 A01: graze = neck-chain angle (shader hardcodes 1.38,
    // head counter-rotates; modelled nose .23m) so grazeDrop = 0 —
    // the Drive36 drop would double-drop the articulated chain.
    // walk 1.0 = horseGait walk table point.
    profile: 'animal-scatter', graze: 1.38, grazeDrop: 0, walk: 1.0, flee: 6.5, r: 1.0, capHalf: .78, capR: .40,
    mass: 480, react: 1.35, dodgeSpd: 5.2, lossCap: .38, shorHit: 12, izzatHit: -2,
    // Drive32 w02: second home = OPENING_STAGE.horse (was [-24,54],
    // frame-1 left-edge crop); opening stages it exactly, returning
    // players get the same neighbourhood.
    homes: [[20, 40], [-23.8, 52]] },
  // Drive35: measured 1.16m tall / 1.45m long on a .76m-withers goat.
  goat: { n: 5, len: .84, h: .76, leg: .42, neck: .27, head: .30,
    body: 0xb8a88e, belly: 0xa08a6e, dark: 0x5a4632, horn: 0x6e5a44, mark: 0x6e4f33,
    // Drive49 grazeDrop +.06 offsets head counter-rot nose lift
    // Drive52 w04 grazeDrop .24->.292: shorter face, graze nose held
    profile: 'animal-scatter', graze: 1.08, grazeDrop: .292, walk: .7, flee: 3.8, r: .42, capHalf: .23, capR: .22,
    mass: 38, react: .85, dodgeSpd: 3.6, lossCap: .08, shorHit: 5, izzatHit: -1,
    // Drive74: spare home [2,36] was inside the haveli hall (unused
    // at n=5, a trap if n rises); [7,35] is east of the haveli east
    // wall (x6), west of the johad edge (x11).
    homes: [[4, 48], [6, 50], [-4, 52], [10, 34], [-11.5, 48], [7, 35]] },
  // Drive35: measured .86m tall / 1.32m long on a .56m-withers dog.
  dog: { n: 4, len: .74, h: .56, leg: .34, neck: .20, head: .27,
    body: 0xa87c50, belly: 0xd8c0a0, dark: 0x4a3423, horn: 0x4a3423, mark: 0x5a3d26,
    // Drive49 grazeDrop +.05 offsets head counter-rot nose lift
    // Drive53 w03 sniff deeper: graze .62->.68, drop .15->.19 (replica
    // nose hovered .234m over the ground it was supposedly sniffing)
    profile: 'animal-scatter', graze: .68, grazeDrop: .19, walk: 1.1, flee: 4.6, r: .38, capHalf: .21, capR: .19,
    mass: 20, react: .65, dodgeSpd: 4.2, lossCap: .05, shorHit: 6, izzatHit: -1,
    // w03 re-home: (9,49) inside house-a-ne, (-2,42) on haveli door-step
    homes: [[-2, 43], [5, 44], [-21, 52.8], [7, 49], [-8, 55]] } }; // Drive32: [-16,47] was INSIDE Dakghar (dog on counter run, Drive31 shot)
const SPECIES = Object.keys(SPEC) as Species[];
/** Drive74: every SPEC home incl. spares beyond n, for the audit
 *  test — a spare inside a building is a trap if n ever rises
 *  (goat [2,36] was inside the haveli hall). */
export const ANIMAL_HOMES: Record<Species, [number, number][]> =
  Object.fromEntries(SPECIES.map(sp => [sp, SPEC[sp].homes])) as
    Record<Species, [number, number][]>;
type State = 'graze' | 'idle' | 'walk' | 'flee' | 'look' | 'eat' | 'dodge' | 'down'; // w16 dodge + Drive61 wB crush-down
/** Drive61 wB planted-body brace: stock anchors through its legs,
 *  small stock is a free body. See sim/crush.ts. */
const BRACE: Record<Species, number> = { buffalo: 6, cow: 5, horse: 1.6, goat: 1, dog: 1 };
interface Animal { sp: Species; idx: number; id: string; x: number; z: number;
  yaw: number; state: State; t: number; phase: number; graze: number;
  tx: number; tz: number; home: [number, number]; hitCd: number; seed: number;
  pinned?: boolean; vocalT: number; tail: number; // w03 vocal+tail
  ridden?: boolean; rideSpd: number; ridePhase: number; // Drive58 w02
  rideY: number; rideVy: number; rideAirT: number; rideJumpCd: number; // Drive60 w03 jump arc
  rideJumpBuf: number; // Drive63 lane05 buffered Space
  rideSteer: number; rideLandT: number; rideJumpVy0: number; // Drive66 lane02
  rideClip?: boolean; // Drive68 lane03 fence-clip event once per jump
  vx: number; vz: number; verbCd: number; streak: number; streakT: number;
  hornCd: number; hornStreak: number; hornStreakT: number; // Drive68 horn habituation/yield
  followT: number; // Drive95 dog follow trot timer
  px: number; pz: number; spd: number; // Drive36 w07 actual-displacement gait
  // Drive37 A02 bovine: accel-ramped walk speed, dodge burst target
  // (current velocity chases it), head/ear/blink life state.
  curSpd: number; dvx: number; dvz: number;
  headYaw: number; ear: number; blinkT: number; blink: number;
  life: AnimalLife; prevYaw: number; // Drive38 A05 life + yaw-rate
  yawRateSm: number; // Drive94 smoothed yaw rate for turn bank
  gaitAmp: number; // Drive64 displayed-amp envelope (aAnim.z)
  crush: CrushBody | null } // Drive61 wB ragdoll-lite body
/** Drive32 w03: Dakghar door corridor. w02 moved the STAGED buffalo/
 *  horse off the spawn->door path, but release() re-homed them at the
 *  staged spot and wander targets ran home+-7m — the immovable
 *  buffalo could amble back and guard the doorway again. Buffalo/
 *  horse now treat the corridor as keep-out: wander/flee/fodder
 *  targets are pushed out to >=2.6m and movement slides along a
 *  1.55m clearance (capsule .46 + hero .35 + margin), pinned staged
 *  poses exempt. Segment = spawn (-16.2,54) -> door (-18,48.5),
 *  extended both ends so the threshold itself stays clear. */
export const DOOR_PATH = { ax: -15.9, az: 55.6, bx: -18.1, bz: 47.6 } as const;
export function doorClearance(x: number, z: number): number {
  const dx = DOOR_PATH.bx - DOOR_PATH.ax, dz = DOOR_PATH.bz - DOOR_PATH.az;
  const t = Math.max(0, Math.min(1,
    ((x - DOOR_PATH.ax) * dx + (z - DOOR_PATH.az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - (DOOR_PATH.ax + dx * t), z - (DOOR_PATH.az + dz * t));
}
/** Push a point out of the door corridor to `min` clearance (no-op
 *  when already clear). Gradient = away from closest path point. */
export function pushOutOfDoorPath(x: number, z: number, min: number): [number, number] {
  const dx = DOOR_PATH.bx - DOOR_PATH.ax, dz = DOOR_PATH.bz - DOOR_PATH.az;
  const t = Math.max(0, Math.min(1,
    ((x - DOOR_PATH.ax) * dx + (z - DOOR_PATH.az) * dz) / (dx * dx + dz * dz)));
  const cx = DOOR_PATH.ax + dx * t, cz = DOOR_PATH.az + dz * t;
  let gx = x - cx, gz = z - cz; const d = Math.hypot(gx, gz);
  if (d >= min) return [x, z];
  if (d < 1e-6) { gx = -dz; gz = dx; } // on the line: push west
  const gl = Math.hypot(gx, gz);
  return [cx + gx / gl * min, cz + gz / gl * min];
}
const doorGuarded = (sp: Species) => sp === 'buffalo' || sp === 'horse';
/** Drive36 w07 leg gait law, pure: amp/rate pair whose hoof sweep
 *  (2*leg*sin amp) equals ground travel per half-cycle (speed*pi/rate)
 *  by construction. Was rate=3.4*speed/leg, amp=.18+.09*speed: sweep
 *  0.46*leg vs ground 0.924*leg at every walk speed = ~50% skate;
 *  flee over-strided (sweep 1.16*leg). Diagonal trot pose kept —
 *  rigid body cannot gallop, flee freq drops (horse 3.8->3.0Hz). */
/** Drive44 w07 duty factor from stride amp, pure mirror of the
 *  goat/dog shader: walk amp .39-.42 -> duty .60 (3 feet down, a
 *  4-beat walk), trot amp ~.50 -> .47, bound/pronk amp .62 -> .30.
 *  Was implicit duty .50 at every speed (sinusoidal swing): a goat
 *  ambling at .7m/s trotted in support pattern while its footfalls
 *  said walk, and stance hoof speed varied +-57% (sinusoid peak vs
 *  mean) = visible skate at touchdown/liftoff, mid-stance drag. */
// gaitDuty moved to gaitEvents.ts (Drive93), re-exported above.
export function animalGait(speed: number, leg: number) {
  const amp = Math.min(.62, .34 + speed * .07);
  const duty = gaitDuty(amp);
  // Rate carries duty (bovineGait law): stance ground travel
  // speed*duty*T equals hoof sweep 2*leg*sin(amp) exactly. The old
  // rate assumed duty .5, so adding real duty without this would
  // skate 20% at walk.
  const rate = speed > 0
    ? Math.PI * speed * duty / (Math.max(.3, leg) * Math.sin(amp)) : 0;
  return { amp, rate, duty };
}
/** Drive44 w07 shared quadruped leg pose, pure mirror of the
 *  horse + goat/dog vertex shaders (bovineLegPose delegates).
 *  u = cycle fraction, 0 = touchdown (hoof furthest forward).
 *  Stance: hoof fore-aft offset LINEAR in u (constant hoof speed =
 *  ground speed, zero skate by construction); swing: smoothstep
 *  protraction, fold envelope peaks mid-swing, zero in stance;
 *  stance stretch 1/cos(rot) plants the hoof instead of arcing it
 *  leg*(1-cos amp) into the air at touchdown/liftoff (horse walk:
 *  ~10cm float, only partly masked by fetlock extension + bob). */
// quadrupedLegPose moved to gaitEvents.ts (Drive93), re-exported above.
/** Drive37 A02 bovine gait law, pure. Buffalo/cow walk is a 4-beat
 *  lateral sequence (footfalls LH 0, LF .25, RH .5, RF .75 of cycle),
 *  NOT the diagonal trot the shared shader gave every species, and
 *  duty factor ~.61 (3 feet down most of the cycle), not .5. Amp is
 *  hip swing; rate makes stance ground travel (v*duty*T) equal hoof
 *  sweep (2*leg*sin amp) exactly. leg = hip height (SPEC leg*1.02).
 *  Duty is recoverable from amp (duty = 1.04-amp clamped) so the
 *  shader needs no extra channel: amp .433 walk -> duty .607,
 *  amp .49 cow dodge -> duty .55. */
export const BOVINE_TOUCHDOWN = [.25, .75, 0, .5]; // FL FR RL RR
// bovineGait moved to gaitEvents.ts (Drive93), re-exported above.
/** One bovine leg at cycle fraction u (0 = touchdown), pure mirror
 *  of the vertex shader. Stance: hoof fore-aft offset (-sin rot) is
 *  LINEAR in u, so stance hoof speed is constant = ground speed
 *  (zero skate by construction, not on average). Swing: smoothstep
 *  protraction with knee/hock fold peaking mid-swing, zero in stance
 *  (leg folds to clear, straightens to bear weight — the rigid-strut
 *  leg was the core puppet tell). rot sign: shader rotation, hoof
 *  forward offset = -leg*sin(rot). */
// bovineLegPose moved to gaitEvents.ts (Drive93), re-exported above.
/** Drive64 lane09 displayed-amp envelope, pure: rate-limit the
 *  shader amp toward the gait-law amp (attack 3.5 rad/s — a startle
 *  still unfolds in ~.12s — release 2.2 rad/s settle-to-square).
 *  Was raw law amp: floors .34/.40 meant a one-frame leg teleport
 *  of up to .28m hoof fore-aft at every walk start/stop. */
export function gaitAmpStep(prev: number, target: number, dt: number): number {
  // Attack scales with target: walk amp unfolds ~.12s (3.5 rad/s
  // cap), flee/gallop amp (.62-.80, body already bolting) in
  // ~.07s — a startle launch over 4 frames, not .23s of leg-drag
  // at 4.6 m/s and not a one-frame teleport either.
  const attack = target > .5 ? target * 14 : Math.max(3.5, target * 8);
  const rate = (target > prev ? attack : 2.2) * Math.max(0, dt);
  return prev + Math.max(-rate, Math.min(rate, target - prev));
}
/** Drive64 lane09 phase-rate scale for a displayed amp below the
 *  law amp, pure: stance hoof speed = 2*leg*sin(disp)*rate /
 *  (2pi*dutyDisp), so a displayed amp below the law amp needs a
 *  proportionally QUICKER cadence to keep hoof speed = ground
 *  speed (short first steps, like a real animal accelerating).
 *  1 at steady state, capped 1.8x near amp 0. */
export function gaitRateScale(dispAmp: number, lawAmp: number,
    dispDuty: number, lawDuty: number): number {
  if (lawAmp <= .001 || dispAmp <= .001) return 1.8;
  // Exact no-skate scale is sin(law)/sin(disp) x dutyDisp/dutyLaw
  // (>1: short steps need quicker cadence); capped at 1.8 so the
  // first frames at amp~0 do not spin the phase frantically —
  // residual slide there is ~1cm at near-neutral amp.
  return Math.max(1, Math.min(1.8, Math.sin(lawAmp) / Math.sin(dispAmp)
    * dispDuty / Math.max(.01, lawDuty)));
}
/** Drive67 lane04 herd separation, pure: capsule-vs-capsule spine
 *  contact with both radii inflated x1.15, so the correction is
 *  the old circle law's 15% side margin but orientation-aware —
 *  nose-to-tail stock separates at spine distance, not after the
 *  bodies have already overlapped by up to 1.44m (horse). pen is
 *  continuous at the inflated boundary (0 at first touch), so
 *  grazing neighbours ease apart, never pop. Normal points from
 *  B toward A (capsuleContact convention). */
export interface HerdBody { x: number; z: number; yaw: number;
  capHalf: number; capR: number }
export function herdSeparation(a: HerdBody, b: HerdBody):
    { pen: number; nx: number; nz: number } | null {
  const hit = capsuleContact(a.x, a.z, a.yaw, a.capHalf, a.capR * 1.15,
    b.x, b.z, b.yaw, b.capHalf, b.capR * 1.15);
  return hit ? { pen: hit.pen, nx: hit.nx, nz: hit.nz } : null;
}
/** Drive68 herd collision, pure: separation share is inverse
 *  mass (was flee-flag 1 vs .35 — a 38kg goat took only 56% of
 *  the correction and teleported a 650kg buffalo .41m in one
 *  frame), and the positional correction rate is capped by mass
 *  so stock eases, never pops (buffalo .55, cow .8, horse .75,
 *  goat/dog 3.5 m/s — pair cap still exceeds walk closing speed
 *  so live-herd pen cannot accumulate). */
export function herdShare(massA: number, massB: number): number {
  const ia = 1 / Math.max(1, massA), ib = 1 / Math.max(1, massB);
  return ia / (ia + ib);
}
export function separationCapSpeed(mass: number): number {
  return Math.max(.55, Math.min(3.5, 360 / Math.max(1, mass)));
}
/** Drive68 gait grip, pure: yaw-rate cap limited by lateral
 *  grip (lat accel = speed * yaw rate). Walk speeds never bind
 *  (goat walk .7*2.4=1.7 < 5.5); flee/dodge do (dog flee was
 *  4.6*2.4=11.0 m/s^2, dog dodge yaw 4.2*5=21). */
export function gripTurnCap(cap: number, speed: number,
    grip: number): number {
  return Math.min(cap, grip / Math.max(.1, Math.abs(speed)));
}
export const TURN_GRIP: Record<Species, number> = {
  buffalo: 3, cow: 3, horse: 6, goat: 5.5, dog: 5.5 };
/** Drive68 horn flee direction, pure: lateral off the vehicle
 *  approach line (side the animal already stands on, facing
 *  tiebreak dead-ahead) with a slight forward bias so it never
 *  darts back into the gaadi — was radial, straight down-road.
 *  heading = travel direction (caller flips for reverse). */
export function hornFleeDir(ax: number, az: number, hx: number,
    hz: number, heading: number, yaw: number,
    seed: number): { dx: number; dz: number } {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  const relx = ax - hx, relz = az - hz;
  const lat = relx * fz - relz * fx;
  let side: number;
  if (Math.abs(lat) > .15) side = Math.sign(lat);
  else { // dead ahead: dart the way the body already faces
    const px = fz, pz = -fx;
    const facing = px * Math.sin(yaw) + pz * Math.cos(yaw);
    side = Math.abs(facing) > .1 ? Math.sign(facing)
      : (Math.floor(seed) % 2 ? 1 : -1);
  }
  const dx = fz * side + fx * .28, dz = -fx * side + fz * .28;
  const l = Math.hypot(dx, dz) || 1;
  return { dx: dx / l, dz: dz / l };
}
/** Drive67 lane04 small-stock accel law, pure: goat/dog were the
 *  last instant-velocity species (horse Drive38, bovine Drive37
 *  ramp; goat/dog bolted 0->flee in one frame). Accel m/s^2 by
 *  species+state: a dog reaches flee 4.6 in ~.66s, goat pronk
 *  launch 3.8 in ~.69s, walk in ~.35s; decel is the arrival
 *  glide. Dodge dart keeps a higher cap (startle, not cruise). */
export function smallStockAccel(sp: 'goat' | 'dog',
    state: 'walk' | 'flee' | 'dodge'): number {
  return state === 'dodge' ? (sp === 'dog' ? 12 : 20) // goat pronk launch
    : state === 'flee' ? (sp === 'dog' ? 7 : 5.5)
    : (sp === 'dog' ? 2.8 : 2.2);
}
export const SMALL_STOCK_DECEL = { goat: 6, dog: 7 } as const;
/** Drive70 lane03 individual temperament, pure + seed-derived (no
 *  extra rng draws: shared staging sequences must not shift). Was
 *  clone behaviour: every goat walked exactly .700 m/s, every cow
 *  .600, same 45/30/25 graze/walk/look split and 3-11s cycle for
 *  all 17 animals (90s probe) — a herd marching as one loop.
 *  walkMul .86-1.14 (gait law reads actual displacement, so stride
 *  stays matched), grazeBias shifts the graze threshold +-0.12
 *  (some animals are grazers, some restless), cycleMul .7-1.45
 *  desyncs state changes. Flee speed deliberately unvaried: panic
 *  is species-typical and dodge/horn tests key on it. */
export function temperament(seed: number): { walkMul: number;
    grazeBias: number; cycleMul: number } {
  const u = (k: number) => ((seed * k) % 1 + 1) % 1;
  return { walkMul: .86 + u(7.13) * .28,
    grazeBias: (u(3.71) - .5) * .24,
    cycleMul: .7 + u(5.37) * .75 };
}
/** Drive70 lane03 herd contact velocity scrub, pure (Drive68
 *  residual: separation was positional only, so a fleeing animal
 *  ramming stock re-penetrated every frame at full curSpd and
 *  shoved/slid through the herd). Given velocity and the outward
 *  normal (away from the other body), remove `keep`-fraction of
 *  the closing component; tangential slide is preserved so the
 *  animal deflects around the body instead of stopping dead or
 *  tunnelling. Returns scrubbed velocity + closing speed removed. */
export function scrubClosing(vx: number, vz: number,
    nx: number, nz: number, keep = .15): { vx: number; vz: number;
    closing: number } {
  const closing = -(vx * nx + vz * nz);
  if (closing <= 0) return { vx, vz, closing: 0 };
  const cut = closing * (1 - keep);
  return { vx: vx + nx * cut, vz: vz + nz * cut, closing };
}
/** Drive37 A02 ruminate cycle, pure: graze-tear ~9.5s head down,
 *  then ~5.5s head up chewing (jaw grind in shader via aLife.z).
 *  Continuous head-down graze with a pitch bob was the statue tell. */
export function bovineRuminating(now: number, seed: number): boolean {
  return ((now + seed * 3.7) % 15) >= 9.5;
}
/** Drive45 w07 bovine head counter-rotation, fraction of the graze
 *  angle the head (part 16 + ears 7 + eyes 8) rotates back about
 *  the poll in the vertex shader. Net head pitch at full graze =
 *  graze*(1-this): buffalo .72rad (41deg, was 1.1/63deg rigid),
 *  cow .68rad. Mirror in animals.test graze-nose replica. */
export const BOVINE_HEAD_COUNTER = .35;
/** Drive49 w03 goat/dog head counter-rotation, same mechanism as
 *  BOVINE_HEAD_COUNTER: fraction of the graze angle the head
 *  (part 16 + ears 7) rotates back about the poll. Net head pitch
 *  at full graze: goat 1.08*.60=.65rad (37deg, was 62deg rigid),
 *  dog .68*.65=.44rad (25deg sniff, was 36deg rigid; Drive53). */
export const SMALL_STOCK_HEAD_COUNTER = { goat: .40, dog: .35 } as const;
/** Drive37 S04 coat variation, pure data: per-instance palette +
 *  procedural patch/mottle/dust/sheen in the existing Lambert
 *  shader. Was: one vertex-colour clay palette per species and a
 *  grey instance tint (.88-1.12) — a herd of clones, buffalo a
 *  slate blob, every cow/horse/dog the same animal. Zero extra
 *  draws/tris/textures: aTone (per-vertex role) + aCoat (per-
 *  instance variant/seed) attributes only. Haryana-real coats:
 *  Murrah slate/jet, desi white-brown patch, Sahiwal red, Hariana
 *  grey; bay/chestnut/black/grey horse; Jamunapari goat; desi dog. */
export interface CoatDef { name: string; base: number; belly: number;
  mark: number; patch: number; patchAmt: number; dust: number;
  sheen: number }
export const COATS: Record<Species, CoatDef[]> = {
  buffalo: [
    // Drive43 w05: bases/bellies/patches lifted ~+0.07 lum + sheen
    // doubled — Drive41 shot 01 read pure black in shade (jet base
    // lum .155). Still the darkest stock, never a black slab.
    { name: 'murrah-slate', base: 0x57534c, belly: 0x7d766b, mark: 0xd9d2c2, patch: 0x403c36, patchAmt: .18, dust: .55, sheen: .22 },
    { name: 'jet-black', base: 0x3d3a35, belly: 0x605a52, mark: 0xcfc6b2, patch: 0x2c2925, patchAmt: .15, dust: .45, sheen: .30 },
    { name: 'dusty-grey', base: 0x6e675c, belly: 0x968d7d, mark: 0xe2dac8, patch: 0x554e42, patchAmt: .22, dust: .8, sheen: .14 },
    { name: 'pale-marked', base: 0x504c46, belly: 0x837b6e, mark: 0xefe8d6, patch: 0x3d3a34, patchAmt: .14, dust: .5, sheen: .24 } ], // Drive40 warm browns, no blue-grey
  cow: [
    { name: 'desi-white-brown', base: 0xd8cfc0, belly: 0xcabfa8, mark: 0x9a6b45, patch: 0x8a5a38, patchAmt: .75, dust: .5, sheen: .05 },
    { name: 'sahiwal-red', base: 0x9c5a36, belly: 0xb57e52, mark: 0xe4d2b2, patch: 0x7c4226, patchAmt: .3, dust: .55, sheen: .09 },
    { name: 'hariana-grey', base: 0xb9b4a8, belly: 0xd2ccc0, mark: 0x6e6252, patch: 0x8d867a, patchAmt: .35, dust: .6, sheen: .04 },
    { name: 'black-patch', base: 0xe3ded2, belly: 0xd0c8b8, mark: 0x3a3630, patch: 0x2e2b26, patchAmt: .8, dust: .45, sheen: .06 } ],
  horse: [
    { name: 'bay', base: 0x74452a, belly: 0x9c6f42, mark: 0xe9ddc6, patch: 0x5d3520, patchAmt: .16, dust: .5, sheen: .16 },
    { name: 'chestnut', base: 0x8a4f28, belly: 0xac7440, mark: 0xf0e2c8, patch: 0x6e3c1e, patchAmt: .14, dust: .5, sheen: .18 },
    { name: 'black', base: 0x2e2723, belly: 0x4a3f36, mark: 0xd8cdb6, patch: 0x1f1a17, patchAmt: .12, dust: .4, sheen: .2 },
    { name: 'grey', base: 0x9a968e, belly: 0xbcb8ae, mark: 0xece6d8, patch: 0x7c786f, patchAmt: .3, dust: .55, sheen: .08 } ],
  goat: [
    { name: 'tan', base: 0xb8a88e, belly: 0xa08a6e, mark: 0x6e4f33, patch: 0x8a6f4c, patchAmt: .4, dust: .6, sheen: .03 },
    { name: 'white-brown-patch', base: 0xe0d8c8, belly: 0xcfc2aa, mark: 0x7a5230, patch: 0x7a5230, patchAmt: .8, dust: .55, sheen: .03 },
    { name: 'black', base: 0x35302c, belly: 0x554c44, mark: 0xcabfa4, patch: 0x211d1a, patchAmt: .2, dust: .5, sheen: .07 },
    { name: 'jamunapari-brown', base: 0x7c5a3c, belly: 0x9c7c56, mark: 0x3c2c1e, patch: 0x4c3624, patchAmt: .45, dust: .6, sheen: .04 },
    { name: 'speckled-grey', base: 0xa49c90, belly: 0xbfb8aa, mark: 0x5c5248, patch: 0x6e6458, patchAmt: .65, dust: .65, sheen: .02 } ],
  dog: [
    { name: 'desi-tan', base: 0xa87c50, belly: 0xd8c0a0, mark: 0x5a3d26, patch: 0x8a6238, patchAmt: .3, dust: .65, sheen: .05 },
    { name: 'black-saddle', base: 0xb08a5c, belly: 0xe0cba8, mark: 0x2e2620, patch: 0x2e2620, patchAmt: .85, dust: .6, sheen: .06 },
    { name: 'cream', base: 0xd9c4a2, belly: 0xeadfc6, mark: 0x8a6a48, patch: 0xb99a72, patchAmt: .25, dust: .7, sheen: .04 },
    { name: 'brindle', base: 0x7c5c3a, belly: 0xa8885e, mark: 0x3e2c1c, patch: 0x46321f, patchAmt: .7, dust: .6, sheen: .05 },
    { name: 'black-tan', base: 0x3a332c, belly: 0xa87c50, mark: 0xc79a62, patch: 0x241f1b, patchAmt: .35, dust: .55, sheen: .08 } ] };
/** Dust/mud tone per species (buffalo = wet dark mud, rest dry dust). */
const COAT_DUST: Record<Species, number> = { buffalo: 0x4a3b2c,
  cow: 0x9a7d55, horse: 0x8f7350, goat: 0xa0875e, dog: 0x9a7d55 };
/** Deterministic coat for instance idx: variant cycles the palette
 *  (every animal in a species group differs; goat/dog n=5/4 over
 *  5 coats), seed/patch/dust jitter from a hash — NO rng() calls,
 *  so spawn positions/order are byte-identical to pre-S04. */
export function coatFor(sp: Species, idx: number) {
  const list = COATS[sp], variant = ((idx % list.length) + list.length) % list.length;
  const def = list[variant];
  const seed = (((idx + 1) * 2654435761 + sp.length * 40503) % 1000) / 1000;
  return { ...def, variant, seed,
    patchAmt: Math.min(1, def.patchAmt * (.75 + seed * .5)),
    dust: Math.min(1, def.dust * (.8 + ((seed * 7) % 1) * .45)) };
}
// Drive60 w06: palette colours pass the shared rusty grade
// (dusty desat + warm + soft-knee cap) so pale coats/marks
// (cow 0xe3ded2, goat 0xe0d8c8, blaze 0xefe8d6) land as warm
// cream under the golden sun instead of clipping white beside
// the hero, whose cream atlas gets the same pull-down.
const lin3 = (hex: number) => { const c = themeGradeHex(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
/** Fragment prelude: varyings + value noise + palette lookup.
 *  aTone: 0 base, 1 belly/flank, 2 dark (mane/hoof), 3 horn,
 *  4 mark (blaze/socks/patches), 5 keep (eye/nose/udder/disc). */
function coatFragment(sp: Species): string {
  const arms = COATS[sp].map((c, i) =>
    `  ${i ? 'else ' : ''}if (v < ${i}.5) { base = ${lin3(c.base)}; belly = ${lin3(c.belly)}; mark = ${lin3(c.mark)}; patchC = ${lin3(c.patch)}; sheen = ${c.sheen.toFixed(2)}; }`).join('\n');
  return `varying vec3 vCoatLocal; varying vec4 vCoat;${THEME_GRADE_GLSL}
varying float vCoatTone; varying float vCoatPart; varying vec3 vCoatTint;
float coatSheenAmt;
float coatHash(vec3 p) { return fract(sin(dot(p,
  vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float coatNoise(vec3 p) { vec3 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(mix(coatHash(i), coatHash(i + vec3(1, 0, 0)), f.x),
    mix(coatHash(i + vec3(0, 1, 0)), coatHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(coatHash(i + vec3(0, 0, 1)), coatHash(i + vec3(1, 0, 1)), f.x),
    mix(coatHash(i + vec3(0, 1, 1)), coatHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
void coatPalette(float v, out vec3 base, out vec3 belly,
    out vec3 mark, out vec3 patchC, out float sheen) {
${arms}
  else { base = ${lin3(COATS[sp][0].base)}; belly = ${lin3(COATS[sp][0].belly)}; mark = ${lin3(COATS[sp][0].mark)}; patchC = ${lin3(COATS[sp][0].patch)}; sheen = ${COATS[sp][0].sheen.toFixed(2)}; } }
`;
}
/** Replaces #include <color_fragment>: palette remap by tone,
 *  procedural patches (elongated along the spine, seeded per
 *  animal), two-octave mottle, dorsal darkening, dust/mud rising
 *  from the hooves. Contact disc (part 9) and keep-tones untouched
 *  except the instance tint they already had. */
function coatColorChunk(sp: Species): string {
  const s = SPEC[sp];
  return `{
  vec3 cBase, cBelly, cMark, cPatch; float cSheen; coatSheenAmt = 0.;
  coatPalette(vCoat.x, cBase, cBelly, cMark, cPatch, cSheen);
  vec3 coat = diffuseColor.rgb * vColor;
  float tone = vCoatTone, part = vCoatPart;
  if (tone < 1.5 || (tone > 3.5 && tone < 4.5)) {
    coat = (tone < .5 ? cBase : tone < 1.5 ? cBelly : cMark) * vCoatTint;
    float patchZone = part < .5 ? 1. : (part < 1.5 || part > 15.5) ? .3 : 0.; // Drive45 part16=head
    float pn = coatNoise(vCoatLocal * vec3(3.2, 3.8, ${(2.4 / s.len).toFixed(2)})
      + vCoat.y * 19.7);
    float pm = smoothstep(.84 - vCoat.z * .38, .92 - vCoat.z * .38, pn)
      * patchZone * step(tone, 1.5);
    coat = mix(coat, cPatch * vCoatTint, pm);
    float mottle = coatNoise(vCoatLocal * 9. + vCoat.y * 31.)
      * .65 + coatNoise(vCoatLocal * 27. + vCoat.y * 57.) * .35;
    coat *= .90 + mottle * .20;
    // Drive60 w06 fur grain: streaks stretched along the spine
    // (z), the hide stand-in for hero atlas weave; +-3% albedo.
    float fur = coatNoise(vCoatLocal * vec3(30., 30., 7.)
      + vCoat.y * 43.);
    coat *= .97 + fur * .06;
    if (part < .5 && tone < .5) // dorsal line darker than flank
      coat *= 1. - .16 * smoothstep(${(s.leg + (s.h - s.leg) * .8).toFixed(2)},
        ${s.h.toFixed(2)}, vCoatLocal.y) * (1. - smoothstep(.05, .30, abs(vCoatLocal.x)));
    coatSheenAmt = cSheen * ((part < 5.5 || part > 15.5) ? 1. : .3);
  } else if (tone > 1.5 && tone < 2.5) {
    // Drive42 w09 dark points (mane/tail/hoof/beard/paw): per-coat
    // patch colour, not one SPEC near-black — chestnut mane is
    // chestnut, grey mane grey, black-patch cow points near-black.
    coat = cPatch * vCoatTint; coatSheenAmt = cSheen * .5; }
  ${sp === 'horse' || sp === 'cow' ? `// Drive91 strand banding on mane/tail dark points (part 1/6,
  // tone 2; mirror hairStrandShade) — smooth ellipsoid plates read
  // as clay, banded albedo reads as hair fall at village distance.
  if (tone > 1.5 && tone < 2.5 && (part < 1.5 || (part > 5.5 && part < 6.5)))
    coat *= .93 + .07 * sin(vCoatLocal.z * 110. + vCoatLocal.y * 26.);` : ''}
  ${sp === 'horse' ? `// Drive91 tone 6 = Rajasthani saddle blanket (mirror
  // saddleBlanketMotif): indigo border, marigold trim, cream
  // diamonds on the rust field, weave noise, dust-faded hem.
  // Theme grade below rusts it to the pickup anchor; no bright
  // showroom cloth. Colours are pre-grade linear via lin3.
  if (tone > 5.5) {
    vec3 bp = vCoatLocal;
    float weave = coatNoise(bp * vec3(60., 60., 60.));
    bool border = bp.y < ${(SADDLE_BLANKET.bottom + .055).toFixed(3)}
      || bp.z < ${(SADDLE_BLANKET.back + .055).toFixed(3)}
      || bp.z > ${(SADDLE_BLANKET.front - .055).toFixed(3)}
      || (bp.y > ${(SADDLE_BLANKET.top - .01).toFixed(3)}
        && abs(bp.x) > ${(SADDLE_BLANKET.halfW - .055).toFixed(3)});
    bool trim = bp.y < ${(SADDLE_BLANKET.bottom + .085).toFixed(3)}
      || bp.z < ${(SADDLE_BLANKET.back + .085).toFixed(3)}
      || bp.z > ${(SADDLE_BLANKET.front - .085).toFixed(3)};
    float dia = 9.;
    dia = min(dia, abs(bp.z + .27) / .09 + abs(bp.y - 1.36) / .075);
    dia = min(dia, abs(bp.z + .02) / .09 + abs(bp.y - 1.36) / .075);
    dia = min(dia, abs(bp.z - .23) / .09 + abs(bp.y - 1.36) / .075);
    if (border) coat = ${lin3(0x2e3a5c)} * vCoatTint;
    else if (trim || dia < .45) coat = ${lin3(0xc98a2e)} * vCoatTint;
    else if (dia < 1.) coat = ${lin3(0xe6d7b8)} * vCoatTint;
    coat *= .94 + weave * .12;
    coat = mix(coat, ${lin3(COAT_DUST.horse)} * vCoatTint,
      (1. - smoothstep(1.18, 1.34, bp.y)) * .35); }` : ''}
  // Drive42 w09: parts 10-15 = horse/bovine lower legs — dust/mud
  // must reach the cannon/hoof, not stop at the knee (part<6.5 did).
  if ((part < 6.5 || (part > 9.5 && part < 15.5)) && tone < 4.5) {
    float dustM = (1. - smoothstep(0., ${(s.leg * 1.15).toFixed(2)}, vCoatLocal.y))
      * vCoat.w * .55;
    coat = mix(coat, ${lin3(COAT_DUST[sp])} * vCoatTint, dustM); }
  // Drive60 w06: keep-tones (eye/nose/udder/disc vertex colours)
  // bypass the graded palette; grade them here so a pale udder
  // or muzzle cannot clip white either. Palette tones are
  // already graded in lin3 — grading twice would double-desat.
  if (tone > 4.5) coat = themeGrade(coat);
  else { // w06 hide pale compression: flat pale flank (cow/goat
    // white breeds) has no atlas shading to break the sun, so it
    // reads white at hero-cream albedo; compress lum above .38.
    // Drive67 measured: knee .38/slope .55 still left pale coats
    // at lum .489 vs hero cream .429 (+14%, L*75 vs 70) — the
    // white-cow read. Knee .34/slope .45 caps at .447.
    float hl = dot(coat, vec3(0.2126, 0.7152, 0.0722));
    if (hl > 0.34) coat *= (0.34 + (hl - 0.34) * 0.45) / hl; }
  diffuseColor.rgb = coat;
}`;
}
/** Rim sheen (coat gloss / buffalo wet hide) via emissive: Lambert
 *  has no specular, and a Standard material would cost more than
 *  this whole pass. Fresnel only, amplitude from the palette. */
function coatSheenChunk(sp: Species): string {
  // Drive43 w05 buffalo only: diffuse-proportional emissive floor so
  // the shadow side never collapses to pure black under Lambert;
  // hue-preserving, sun side lift is the same 8% (acceptable wash).
  const floor = sp === 'buffalo'
    ? '\n  totalEmissiveRadiance += diffuseColor.rgb * .08;' : '';
  return `#include <emissivemap_fragment>
{ float fres = pow(1. - abs(dot(normalize(normal),
    normalize(vViewPosition))), 3.);
  totalEmissiveRadiance += vec3(1., .93, .80) * fres * coatSheenAmt;${floor} }`; }
/** Drive37 A03 dog/goat gait, pure mirrors of the shader terms.
 *  boundBlend: 0 = diagonal trot, 1 = dog gallop (front pair /
 *  rear pair) or goat pronk (all four together), blended in as
 *  stride amp passes flee. swingLift: knee/hock fold envelope —
 *  0 through stance (hoof planted), peak mid-swing when a real
 *  cannon folds under the thigh. Phase convention: leg angle
 *  a=sin(ph)*amp, hoof moving backward (stance) while cos(ph)>0. */
// boundBlend moved to gaitEvents.ts (Drive93), re-exported above.
export function swingLift(ph: number): number {
  const s = Math.max(0, -Math.cos(ph));
  return s * s;
}
/** Drive42 w09 small-stock phase table, pure mirror of the goat/dog
 *  vertex shader. Was diagonal trot at every speed: a goat ambling
 *  at .7m/s (Froude .12) and a dog at 1.1m/s (Fr .36) both walk a
 *  4-beat lateral sequence (LH,LF,RH,RF) like bovine/horse; trot is
 *  the intermediate gait, then dog transverse gallop (hind pair
 *  leads, front pair staggered) / goat pronk (all four together).
 *  Blends key off amp (animalGait: walk goat .389/dog .417, flee
 *  .61/.62) so no extra channel; per-leg sweep/rate unchanged, so
 *  stride-match is untouched — only footfall order changes. */
// smallStockPhaseOffsets moved to gaitEvents.ts (Drive93).
/** Drive42 w09 swing clearance scale, pure mirror: full fold lift
 *  (30% of leg) only in bound/pronk; at walk amp it was a 12.6cm
 *  goat / 10.2cm dog hoof lift every step (high-stepping puppet).
 *  Walk clearance = leg*.30*.30 (goat 3.8cm, dog 3.1cm). */
export function swingClearance(amp: number): number {
  return .30 + .70 * boundBlend(amp);
}
/** Drive46 w08 goat/dog gait trunk roll (rad, local z), pure; used
 *  directly by writeMatrices (matrix roll, origin at ground so
 *  planted hooves stay put, barrel rolls over them — bovine A02
 *  convention). Was: level trunk whenever moving. Peak toward the
 *  foreleg accepting weight: shader u=fract(ph/2pi-off+.25), walk
 *  offsets FL .25/FR .75 => FL touchdown ph=pi, FR ph=0, so
 *  -cos(ph) peaks left (+roll, top toward -x=FL side) at FL plant
 *  and right at FR plant. Goat amble rolls more than dog trot;
 *  bound/pronk fades to 25% (spine flex A03 owns that gait, roll
 *  would fight it). Ramps in over amp .05-.30 so walk start/stop
 *  blends with the standing weight-shift roll, no snap. */
/** Drive48 bovine gait roll, pure: hip-sway +-0.032 rad, sin(phase)
 *  peaks at FL touchdown (phase pi/2; shader u=fract(ph/2pi-frac),
 *  frac FL .25) and troughs at FR (3pi/2) — phase was already
 *  right, but writeMatrices switched standing roll
 *  sin(now*.55+seed)*.013 to gait roll on the `moving` boolean:
 *  up to .045 rad (2.6deg) one-frame snap at walk start/stop.
 *  Horse (moveB) and goat/dog (ssMoveB) already blend; bovine
 *  did not. moveB ramps over speed .05-.6 m/s; caller blends
 *  standing roll by (1-moveB). Still clay — motion only. */
export function bovineBodyRoll(phase: number, speed: number):
    { roll: number; moveB: number } {
  const u = Math.max(0, Math.min(1, (speed - .05) / .55));
  const moveB = u * u * (3 - 2 * u);
  return { roll: Math.sin(phase) * .032 * moveB, moveB };
}
/** Drive56 w04 gait body bob (m), pure: COM rise/fall twice per
 *  cycle, blended with the standing breath bob by the same speed
 *  ramp as bovineBodyRoll (.05-.6 m/s). Was switched on the
 *  walk/flee state boolean in writeMatrices, so walk start/stop
 *  snapped up to ~13mm in one frame and a blocked walk-state
 *  animal (phase frozen) floated/sank a static +-10mm. amp =
 *  .008 bovine / .010 goat-dog (unchanged peaks); at standstill
 *  exactly the old breath bob, at walk speed the old gait bob. */
export function gaitBob(phase: number, speed: number,
    breath: number, amp: number): number {
  const u = Math.max(0, Math.min(1, (speed - .05) / .55));
  const moveB = u * u * (3 - 2 * u);
  return Math.sin(phase * 2) * amp * moveB
    + (breath - .5) * .007 * (1 - moveB);
}
export function smallStockBodyRoll(sp: 'goat' | 'dog',
    phase: number, amp: number): number {
  const u = Math.max(0, Math.min(1, (amp - .05) / .25));
  const moveB = u * u * (3 - 2 * u);
  return -(sp === 'goat' ? .030 : .018) * Math.cos(phase)
    * moveB * (1 - .75 * boundBlend(amp));
}
/** Drive43 w05 slope conformance, pure: pitch/roll (local, radians)
 *  from heightAt sampled at the capsule ends/sides. Was body y =
 *  heightAt at centre only — uphill hooves buried, downhill floated,
 *  contact disc sliced through banks. Forward = (sin yaw, cos yaw),
 *  right = (cos yaw, -sin yaw); head is local +z, so ground rising
 *  ahead needs negative x-rotation (nose up), ground rising to the
 *  right needs positive z-rotation. Clamped +-6deg: steeper banks
 *  are for leg IK, a rigid body pitched past that reads as tipping. */
export function slopePitchRoll(
    heightAt: (x: number, z: number) => number,
    x: number, z: number, yaw: number, capHalf: number, capR: number) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const clamp = (v: number) => Math.max(-.105, Math.min(.105, v));
  const pitch = clamp(-Math.atan2(
    heightAt(x + fx * capHalf, z + fz * capHalf)
      - heightAt(x - fx * capHalf, z - fz * capHalf), 2 * capHalf));
  const roll = clamp(Math.atan2(
    heightAt(x + rx * capR, z + rz * capR)
      - heightAt(x - rx * capR, z - rz * capR), 2 * capR));
  return { pitch, roll };
}
/** Drive32 w03 idle life, pure: tail-swish rate (bursts while grazing
 *  — flies), chew bob on the graze pitch, occasional in-place stamp
 *  envelope (buffalo/horse, ~13s cycle, offset by seed). Breath,
 *  head sway and ear flicks derive from the integrated tail phase
 *  in the vertex shader, so they stay in sync for free. */
export function idlePose(sp: Species, state: State, now: number, seed: number) {
  const burst = Math.pow(Math.max(0, Math.sin(now * .43 + seed * 3.1)), 3);
  // Drive37 A03: a bolting pariah dog tucks its tail (near-still),
  // a goat fleeing wags its up-tail hard; dog wag is for people.
  const tailRate = state === 'flee' ? (sp === 'dog' ? 1.2 : 7)
    : (state === 'graze' || state === 'eat' ? 2.6 + 2.4 * burst
    : state === 'look' ? 1.3 : 2.0 + 1.4 * burst)
    * (sp === 'dog' ? 3.2 : 1);
  // Drive55 w04 graze tear-lift (procedural only, no download):
  // chew was a symmetric +-0.05 sine added to the graze channel,
  // so at full graze the head pumped past its tuned bite point
  // (channel 1.05: extra graze angle + grazeDrop, nose driven
  // below the modelled graze nose) for half of every 2.4s cycle,
  // then lifted — a metronome pump through the grass. A real
  // bite-tear dwells at the bite and only lifts/pulls to tear:
  // chew is now lift-only (<=0), a pow3 pulse with a dwell at 0,
  // same peak magnitude, so the graze channel never exceeds the
  // tuned full-graze pose. Still clay ceiling — motion only.
  const chew = state === 'graze' || state === 'eat'
    ? -Math.pow(Math.max(0, Math.sin(now * 2.6 + seed)), 3) * .055
    : state === 'look' ? Math.sin(now * .9 + seed) * .03 : 0;
  const cyc = (now + seed * 7.3) % 13;
  const stamp = (doorGuarded(sp) || sp === 'cow') // Drive37 A02: cow stamps too
    && state !== 'walk' && state !== 'flee'
    && cyc < .9 ? Math.sin(cyc / .9 * Math.PI) * .10 : 0;
  return { tailRate, chew, stamp };
}

/** Drive38 A01 horse gait table: amp/freq chosen so stance hoof
 *  sweep 2*legEff*sin(amp) == ground covered in stance
 *  speed*duty/freq (legEff .95m) within ~4% at walk/trot/gallop —
 *  no skate by design. Phase offsets FL FR RL RR: walk 4-beat
 *  lateral sequence, trot diagonal, gallop transverse. The horse
 *  vertex shader hardcodes the same offsets. */
// HORSE_PHASES moved to gaitEvents.ts (Drive93), re-exported above.
// Drive60 w03: table extended to the 60 km/h sprint (16.67 m/s).
// Drive66 lane02: table + derived no-skate cadence live in
// horseRide.ts (horseGaitLaw) so legs, rider bob and camera
// share one law; this wrapper keeps the animals-side name.
export const horseGait = horseGaitLaw;
const sstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// horsePhaseOffsets moved to gaitEvents.ts (Drive93).
/** Drive44 w07 horse duty from amp, pure mirror of the horse
 *  shader: recovers the HORSE_GAIT table duty (.60 walk @amp.46,
 *  .40 trot @.55, .28 gallop @.62) so the shader needs no extra
 *  channel. Was sinusoidal swing = duty .50 at every gait, so the
 *  table's no-skate sweep math never described the rendered hoof:
 *  stance speed varied +-57% and the hoof arced ~10cm at walk. */
// horseDuty moved to gaitEvents.ts (Drive93), re-exported above.
/** Drive60 w03 sprint blend 0 canter -> 1 at 60 km/h (amp .62->.80),
 *  pure mirror of the shader sprintB: spine flex, neck stretch,
 *  tail stream, deeper leg fold all key off this one ramp. */
// horseSprintBlend moved to gaitEvents.ts (Drive93), re-exported above.
// horseLegPose moved to gaitEvents.ts (Drive93), re-exported above.
/** Drive70 lane02: saddle/barrel vertical bob (m), pure single
 *  source for writeMatrices AND the rider (rideStep bodyBob).
 *  Was inline in writeMatrices only, while riderBob ran its own
 *  independent sine: at 60 km/h the rider's feet swung
 *  -7.5..+6.5 cm against the stirrup tread and the seat gap
 *  oscillated 4.5..18.5 cm every stride (measured over phase);
 *  canter feet +-4.5 cm. Support-leg drop (<=18 mm) + gallop
 *  suspension lift (<=90 mm, half-wave centred ph~1.04); idle
 *  breath bob. Math unchanged from the inline version. */
// horseBodyBob moved to gaitEvents.ts (Drive93), re-exported above.
/** Drive44 w07 horse head nod, pure mirror of the shader. Walk
 *  gets the counterbalance nod it lacked (was trot/gallop only, so
 *  a walking horse carried a statue head on moving legs): head
 *  dips as each hind steps under, ~2x per cycle at walk/trot,
 *  1x at gallop. Amplitude .04 walk / .025 trot / .07 gallop rad. */
// horseHeadNod moved to gaitEvents.ts (Drive93), re-exported above.
/** Drive47 w05b horse gait barrel roll (rad), pure mirror of the
 *  HORSE_VERT_BODY part-0 roll. Was: standing roll only, exactly 0
 *  while moving (rigid level barrel under nod/bob). -cos(ph) peaks
 *  toward the foreleg accepting weight: shader
 *  u=fract(ph/2pi-off+.25), walk offsets FL .25/FR .75 => FL
 *  touchdown ph=pi, FR ph=0. Amplitude .024 walk (amp .46) /
 *  .012 trot (.55) / .004 gallop (.62, spine pitch owns gallop;
 *  roll would fight it), ramped by moveB so walk start/stop
 *  blends with the standing weight-shift roll, no snap. */
// horseBodyRoll moved to gaitEvents.ts (Drive93), re-exported above.
/** Drive91 gallop ribcage shrink, pure mirror of HORSE_VERT_BODY:
 *  x-scale on barrel vertices only (part 0, tone<4.5). Was
 *  part>8.5 (lower legs + disc): fore hoof z .84->.74 mid-stance. */
// horseBarrelShrink moved to gaitEvents.ts (Drive93), re-exported above.
/** Drive91 Rajasthani saddle-blanket motif, pure mirror of the
 *  tone-6 branch in coatColorChunk. Local blanket box: x +-.315
 *  (bottom tapered to +-.277), y 1.18..1.54, z -.41...37. Side
 *  faces carry border/trim/diamonds; top is mostly under saddle. */
export const SADDLE_BLANKET = { halfW: .315, bottomHalfW: .277,
  bottom: 1.18, top: 1.54, back: -.41, front: .37 } as const;
export function saddleBlanketMotif(x: number, y: number, z: number):
    'field' | 'border' | 'trim' | 'diamond' {
  const B = SADDLE_BLANKET;
  if (y < B.bottom + .055 || z < B.back + .055 || z > B.front - .055
      || (y > B.top - .01 && Math.abs(x) > B.halfW - .055))
    return 'border';
  if (y < B.bottom + .085 || z < B.back + .085 || z > B.front - .085)
    return 'trim';
  for (const cz of [-.27, -.02, .23]) {
    const d = Math.abs(z - cz) / .09 + Math.abs(y - 1.36) / .075;
    if (d < .45) return 'trim';
    if (d < 1) return 'diamond'; }
  return 'field';
}
/** Drive91 mane/tail strand shading, pure mirror of the tone-2
 *  branch: diagonal bands across the hair fall, .86..1.0 albedo. */
export function hairStrandShade(y: number, z: number): number {
  return .93 + .07 * Math.sin(z * 110 + y * 26);
}
/** Drive38 A01 horse vertex injection (horse material only; S04
 *  coat attributes/varyings shared with the generic path): per-leg
 *  hip pivots, knee/hock fold in swing, fetlock extension in
 *  stance, neck+head graze chain, spine pitch at trot/gallop,
 *  breathing/idle-roll/head-scan/ear-flick, tail bursts, stamp
 *  encoded as negative amp (bovine convention). aAnim.w is the
 *  integrated tail phase (idlePose rates), not wall time. */
const HORSE_VERT_HEAD = `attribute float aPart; attribute vec4 aAnim;
attribute vec4 aLifeB; attribute vec4 aLifeC;
attribute float aTone; attribute vec4 aCoat;
varying vec3 vCoatLocal; varying vec4 vCoat;
varying float vCoatTone; varying float vCoatPart;
varying vec3 vCoatTint;
vec2 hrot(vec2 p, float a) { float c = cos(a), s = sin(a);
  return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
`;
const HORSE_VERT_BODY = `#include <begin_vertex>
  vCoatLocal = position; vCoat = aCoat; vCoatTone = aTone;
  vCoatPart = aPart;
  #ifdef USE_INSTANCING_COLOR
    vCoatTint = instanceColor;
  #else
    vCoatTint = vec3(1.);
  #endif
  float part = aPart; float ph = aAnim.x; float gr = aAnim.y;
  // Drive60 w03 jump encoding: aAnim.z = -(2+airFrac) airborne
  // (stamp stays the small negative it always was).
  float jumpF = aAnim.z < -1.5 ? clamp(-aAnim.z - 2., 0., 1.) : -1.;
  float stamp = aAnim.z < -1.5 ? 0. : max(0., -aAnim.z);
  float amp = jumpF >= 0. ? .62 : abs(aAnim.z);
  float tw = aAnim.w;
  float trotB = smoothstep(.47, .54, amp);
  float galB = smoothstep(.56, .615, amp);
  float sprintB = smoothstep(.62, .80, amp);
  float jumpEnv = jumpF >= 0. ? sin(3.14159 * jumpF) : 0.;
  float moveB = smoothstep(.03, .20, amp);
  if (part < .5) { // A05 breathing (aLifeB.w) + idle weight-shift roll
    transformed.x *= 1. + .014 * (aLifeB.w - .5) * 2. * (1. - moveB * .6);
    // Drive47 w05b gait roll (mirror horseBodyRoll): was standing
    // only, exactly 0 while moving — rigid level barrel at walk.
    float roll = .018 * sin(tw * .16) * (1. - moveB)
      - (.024 * (1. - trotB) + .012 * trotB * (1. - galB)
        + .004 * galB) * cos(ph) * moveB;
    float xx = transformed.x, yy = transformed.y - 1.;
    transformed.x = xx * cos(roll) - yy * sin(roll);
    transformed.y = 1. + xx * sin(roll) + yy * cos(roll); }
  if ((part > .5 && part < 1.5) || (part > 6.5 && part < 7.5)) {
    if (part > 6.5 && transformed.y > 1.93) { // A05 ear flick/prick (skull top 1.94 excluded by x~0 verts below)
      float sd = transformed.x < 0. ? -1. : 1.;
      float e = (sd < 0. ? aLifeB.x : aLifeB.y) * -sd;
      vec2 ep = vec2(transformed.x - sd * .09, transformed.y - 1.90);
      transformed.x = sd * .09 + ep.x * cos(e) - ep.y * sin(e);
      transformed.y = 1.90 + ep.x * sin(e) + ep.y * cos(e); }
    // Drive44 w07 walk nod (mirror horseHeadNod): was trot/gallop
    // only — walking horse carried a statue head on moving legs.
    float nod = (.04 * sin(ph * 2. + 1.1) * (1. - trotB)
      + .025 * sin(ph * 2.) * trotB * (1. - galB)
      - .07 * sin(ph) * galB) * moveB // Drive66 mirror
      + .20 * sprintB + .34 * jumpEnv; // Drive60 neck stretches out
    if (part > 6.5) { // head counter-rotates, face stays near-vertical
      vec2 p = hrot(vec2(transformed.y - 1.78, transformed.z - 1.18),
        -.55 * gr + nod);
      transformed.y = 1.78 + p.x; transformed.z = 1.18 + p.y; }
    vec2 p = hrot(vec2(transformed.y - 1.42, transformed.z - .70),
      1.38 * gr + nod * .5 + aLifeC.y); // graze + gait nod + A05 pitch
    transformed.y = 1.42 + p.x; transformed.z = .70 + p.y;
    // A05 head yaw: scan saccades / look-at / graze muzzle sweep,
    // damped at speed (gallop head stays on the line).
    float scan = aLifeC.x * (1. - moveB * .7);
    float dz = transformed.z - .70, xx = transformed.x;
    transformed.x = xx * cos(scan) + dz * sin(scan);
    transformed.z = .70 - xx * sin(scan) + dz * cos(scan);
    float rl = -aLifeC.w; // A05 head roll (shake/tilt)
    vec2 rp = vec2(transformed.x, transformed.y - 1.42);
    transformed.x = rp.x * cos(rl) - rp.y * sin(rl);
    transformed.y = 1.42 + rp.x * sin(rl) + rp.y * cos(rl); }
  if (part < 1.5 || (part > 6.5 && part < 7.5)) { // spine pitch
    float pitch = ((.055 + .065 * sprintB) * -sin(ph + 1.2) * galB // Drive66 footfall relation
      + .012 * sin(ph * 2.) * trotB) * (1. - jumpEnv);
    vec2 p = hrot(vec2(transformed.y - 1.24, transformed.z), pitch);
    transformed.y = 1.24 + p.x; transformed.z = p.y; }
  if ((part > 1.5 && part < 5.5) || (part > 9.5 && part < 13.5)) {
    float leg = part < 5.5 ? part - 2. : part - 10.;
    float ow = leg < .5 ? .25 : leg < 1.5 ? .75 : leg < 2.5 ? 0. : .5;
    float ot = leg < .5 ? 0. : leg < 1.5 ? .5 : leg < 2.5 ? .5 : 0.;
    float oc = leg < .5 ? .33 : leg < 1.5 ? .66 : leg < 2.5 ? 0. : .33;
    float og = leg < .5 ? .45 : leg < 1.5 ? .55 : leg < 2.5 ? 0. : .1;
    // Drive62 lane08 footfall blends (mirror horsePhaseOffsets):
    // canter 3-beat between trot and gallop; galB above still
    // drives body rock/nod/fold from amp .56 (canter rocks too).
    float canterB = smoothstep(.575, .62, amp);
    float footGalB = smoothstep(.65, .69, amp);
    float off = mix(mix(mix(ow, ot, trotB), oc, canterB), og, footGalB);
    // Drive44 w07 shared leg pose (mirror horseLegPose): linear
    // stance / smooth swing at the table duty, replacing the
    // sinusoid (duty .5, +-57% stance hoof-speed = skate, ~10cm
    // hoof arc float at walk). u=0 touchdown at cyc=off+.25
    // (Drive66: was cyc=.75-off, reversing the offset table).
    float duty = amp < .55
      ? mix(.60, .40, smoothstep(.46, .55, amp))
      : amp < .62 ? mix(.40, .28, smoothstep(.55, .62, amp))
      : amp < .70 ? mix(.28, .23, smoothstep(.62, .70, amp))
      : mix(.23, .18, smoothstep(.70, .80, amp));
    float u = fract(ph / 6.28318 - off + .25); // Drive66 lateral sequence
    float f; float foldEnv = 0.;
    if (u < duty) f = 1. - 2. * u / duty;
    else { float t = (u - duty) / (1. - duty);
      f = -1. + 2. * smoothstep(0., 1., t);
      foldEnv = sin(3.14159 * t); }
    float swing = -asin(clamp(sin(amp) * f, -1., 1.));
    float stretch = u < duty ? mix(1., min(1.12, 1. / cos(swing)), moveB) : 1.;
    if (stamp > 0.) swing = leg < .5 ? -stamp * 3. * sin(ph) : 0.;
    float front = leg < 1.5 ? 1. : 0.;
    if (jumpF >= 0.) { // Drive60 jump pose (mirror horseJumpPose)
      float tuck = sin(3.14159 * min(1., jumpF * 1.15));
      float reach = smoothstep(.62, .95, jumpF);
      swing = front > .5 ? .55 * tuck - .75 * reach
        : .85 * (1. - smoothstep(.05, .45, jumpF)) + .15 * tuck
          - .35 * reach;
      stretch = 1.; }
    float hipY = front > .5 ? 1.02 : 1.10;
    float hipZ = front > .5 ? .74 : -.72;
    float kneeY = front > .5 ? .52 : .54;
    float kneeZ = front > .5 ? .76 : -.86;
    if (part > 9.5) { // lower leg: fold in swing, extend fetlock in stance
      float bendMax = (front > .5 ? .55 : .48) + .15 * trotB + .40 * galB
        + .30 * sprintB;
      float bend = bendMax * foldEnv * moveB; // zero in stance
      if (jumpF >= 0.) { float tuck = sin(3.14159 * min(1., jumpF * 1.15));
        float reach = smoothstep(.62, .95, jumpF);
        bend = front > .5 ? 1.15 * tuck * (1. - reach * .8)
          : .55 * tuck + .35 * reach; }
      if (leg > 2.5) bend += .16 * (1. - moveB) * (.5 + .5 * sin(tw * .13));
      if (stamp > 0. && leg < .5) bend += stamp * 4. * max(0., cos(ph));
      vec2 p = hrot(vec2(transformed.y - kneeY, transformed.z - kneeZ),
        front > .5 ? bend : -bend);
      transformed.y = kneeY + p.x; transformed.z = kneeZ + p.y;
      // Fetlock sink under load, mid-stance only: the stance
      // stretch below now plants the hoof, so the old .07m
      // extension (which masked the sinusoid arc) would bury it.
      float ext = (.025 + .015 * galB) * (u < duty
        ? sin(3.14159 * u / duty) : 0.) * moveB;
      float w0 = clamp((kneeY - transformed.y) / .52, 0., 1.);
      float w = w0 * (1. - w0) * 4.; // fetlock sinks, hoof stays planted
      transformed.y -= ext * cos(swing) * w;
      transformed.z -= ext * sin(swing) * w; }
    vec2 p = hrot(vec2(transformed.y - hipY, transformed.z - hipZ), swing);
    transformed.y = hipY + p.x; transformed.z = hipZ + p.y;
    if (part > 9.5 && stamp == 0.) // stance extension plants hoof
      transformed.y = hipY + (transformed.y - hipY) * stretch; }
  if (part > 5.5 && part < 6.5) { // A05 tail sway/lift, gallop lift
    float w = max(0., 1.35 - transformed.y);
    float bend = pow(clamp(w / .95, 0., 1.), 1.25);
    transformed.x += aLifeB.z * bend * .38 * (1. - galB * .5);
    // Drive93 tail lag (mirror horseTailLag): streams behind the
    // gallop spine pitch with phase lag, not rigid/idle-clock sway.
    transformed.x += .055 * galB * (.6 + .4 * sprintB)
      * sin(ph - 1.1) * bend;
    float lift = aLifeC.z * (.35 + .65 * bend);
    vec2 tp = vec2(transformed.y - 1.50, transformed.z + .88);
    transformed.y = 1.50 + tp.x * cos(lift) - tp.y * sin(lift);
    transformed.z = -.88 + tp.x * sin(lift) + tp.y * cos(lift);
    transformed.z -= (galB * .16 + sprintB * .34 + jumpEnv * .2) * w; }
  // Drive91: ribcage shrink on the BARREL only (part 0, non-tack
  // tone), x only. Was part>8.5 x+z: lower legs/disc shrank toward
  // the origin (planted fore hoof dragged ~10cm), barrel never did.
  if (part < .5 && aTone < 4.5) {
    transformed.x *= 1. - .12 * galB * max(0., -sin(ph)); }
  if (part > 8.5 && part < 9.5 && jumpF >= 0.) {
    transformed.y -= 4.4 * jumpF * (1. - jumpF); // disc stays grounded
    transformed.x *= .62; transformed.z *= .62; }
`;
export interface HitOutcome { id: string; sp: Species; shor: number; izzat: number;
  vehicleDvx: number; vehicleDvz: number; sound: string; moved: boolean;
  /** Drive61 wB: momentum tier + thud strength for audio.crash. */
  tier: CrushTier; thud: number;
  /** w16: hit landed mid-dodge (halved consequence), witness staging
   *  for main (nearest villager scolds/looks), Hinglish HUD line. */
  glancing: boolean; witness: 'scold' | 'look'; line: string }
/** w16 on-foot verb outcome (scold = voice, shove = hit). Main
 *  applies shor/izzat, says line, stages witness, applies playerDv
 *  (horse kick). Sound already emitted via onSound. */
export interface VerbOutcome { id: string; sp: Species; verb: 'scold' | 'shove';
  moved: boolean; stubborn: boolean; shor: number; izzat: number;
  sound: string; line: string; witness: 'scold' | 'look' | 'none';
  playerDvx: number; playerDvz: number }
const VOICE: Record<Species, string> = { buffalo: 'buffalo-snort', cow: 'cow-moo',
  horse: 'horse-neigh', goat: 'goat-bleat', dog: 'dog-bark' };
const NAME: Record<Species, string> = { buffalo: 'Bhains', cow: 'Gaay',
  horse: 'Ghoda', goat: 'Bakri', dog: 'Kutta' };

/** Drive57 w02 anatomical barrel shaping (see header). Part 0
 *  only; cy/ry = barrel centre/half-depth, hl = barrel half-length,
 *  dipZ = topline-dip centre in zn units. Max |x| is clamped to
 *  the pre-shape barrel half-width: chest/hip bulge fills out to
 *  the old width, the waist pinches in — stance stays flush. */
function shapeBarrel(geo: THREE.BufferGeometry, o: { cy: number;
    ry: number; hl: number; dip: number; dipZ: number; sag: number;
    tuck: number; keepTack?: boolean }): void {
  const pos = geo.attributes.position, part = geo.attributes.aPart;
  const tone = geo.attributes.aTone;
  let cap = 0;
  for (let i = 0; i < pos.count; i++)
    if (part.getX(i) === 0 && tone.getX(i) < 4.5) // Drive60/91 tack (tone>=5) excluded
      cap = Math.max(cap, Math.abs(pos.getX(i)));
  const gauss = (v: number, w: number) => Math.exp(-(v / w) * (v / w));
  const ss = (a: number, b: number, v: number) => {
    const u = Math.max(0, Math.min(1, (v - a) / (b - a)));
    return u * u * (3 - 2 * u); };
  for (let i = 0; i < pos.count; i++) {
    if (part.getX(i) !== 0) continue;
    // Drive67 lane11: horse tack (tone 5: blanket/saddle/stirrup)
    // keeps its authored contact heights — shaping dipped the
    // saddle 39mm and dragged the stirrup tread 18mm down /
    // 40mm inboard of the sole it must meet (HORSE_RIDE).
    if (o.keepTack && tone.getX(i) > 4.5) continue; // Drive91 blanket tone 6 too
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = Math.max(-1, Math.min(1, (y - o.cy) / o.ry)), zn = z / o.hl;
    const flank = 1 - t * t; // plan shaping bites at flank height
    const plan = 1 + .055 * gauss(Math.abs(zn) - .68, .30) * flank
      - .05 * gauss(zn, .40) * flank;
    // Teardrop section: spine narrower than flank, belly tucks
    // under; mid-flank (t~0) keeps the measured barrel width.
    const section = 1 - .20 * Math.max(0, t) ** 2
      - .13 * Math.max(0, -t) ** 2;
    pos.setX(i, Math.max(-cap, Math.min(cap, x * plan * section)));
    pos.setY(i, y
      - o.dip * gauss(zn - o.dipZ, .36) * ss(.4, 1, t)
      - o.sag * gauss(zn, .48) * ss(.35, 1, -t)
      + o.tuck * gauss(zn + .80, .24) * ss(.3, 1, -t)); }
  // Welded smooth normals for part 0 (key includes colour so
  // patch/belly seams stay hard): analytic ellipsoid normals no
  // longer match the shaped flank, flat normals would facet it.
  const col = geo.attributes.color, nor = geo.attributes.normal;
  const acc = new Map<string, [number, number, number]>();
  const key = (i: number) => [pos.getX(i), pos.getY(i), pos.getZ(i),
    col.getX(i), col.getY(i), col.getZ(i)]
    .map(v => v.toFixed(4)).join(',');
  const va = new THREE.Vector3(), vb = new THREE.Vector3(),
    vc = new THREE.Vector3(), e1 = new THREE.Vector3(),
    e2 = new THREE.Vector3(), fn = new THREE.Vector3();
  for (let f = 0; f + 2 < pos.count; f += 3) {
    if (part.getX(f) !== 0) continue;
    va.fromBufferAttribute(pos, f); vb.fromBufferAttribute(pos, f + 1);
    vc.fromBufferAttribute(pos, f + 2);
    fn.crossVectors(e1.subVectors(vb, va), e2.subVectors(vc, va));
    for (const i of [f, f + 1, f + 2]) {
      const k = key(i), a = acc.get(k) ?? [0, 0, 0];
      a[0] += fn.x; a[1] += fn.y; a[2] += fn.z; acc.set(k, a); } }
  for (let i = 0; i < pos.count; i++) {
    if (part.getX(i) !== 0) continue;
    const a = acc.get(key(i)); if (!a) continue;
    const l = Math.hypot(a[0], a[1], a[2]); if (l < 1e-9) continue;
    nor.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }
  pos.needsUpdate = true; nor.needsUpdate = true;
}

function geometry(sp: Species): THREE.BufferGeometry {
  const s = SPEC[sp], parts: THREE.BufferGeometry[] = [];
  // part: 0 body, 1 neck/head, 2..5 legs FL FR RL RR, 6 tail,
  // 7 ears (w03 flick; horse: whole head, A01), 8 bovine eyes,
  // 9 contact, 10..13 horse lower legs, 12..15 bovine lower legs,
  // 16 bovine head (Drive45: counter-rotates vs neck in graze)
  const add = (g: THREE.BufferGeometry, hex: number, part: number,
    x: number, y: number, z: number, rx = 0, ry = 0, rz = 0,
    sx = 1, sy = 1, sz = 1) => {
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz)));
    const c = new THREE.Color(hex), n = g.attributes.position.count;
    const col = new Float32Array(n * 3), pt = new Float32Array(n).fill(part);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aPart', new THREE.BufferAttribute(pt, 1));
    // Drive37 S04: tone role for coat remap (see coatFragment).
    const tone = hex === 0x7a2e22 ? 6 // Drive91 saddle blanket (horse only)
      : hex === s.body ? 0 : hex === s.belly ? 1
      : hex === s.dark ? 2 : hex === s.horn ? 3
      : s.mark !== undefined && hex === s.mark ? 4 : 5;
    g.setAttribute('aTone',
      new THREE.BufferAttribute(new Float32Array(n).fill(tone), 1));
    if (!g.attributes.uv) g.setAttribute('uv',
      new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    parts.push(g); };
  // (cast: early return must not narrow sp for the shared path below)
  if ((sp as Species) === 'horse') { // Drive38 A01: real proportions, withers
    // 1.62, poll 1.78, ear top ~2.04. Tri-cut vs A01 original
    // (1958 -> V04 cap 1250): silhouette 7x5/6x4, muscles/mane/tail
    // 5x3, small parts 4x3, limbs radial 5 (upper) / 4 (cannon).
    const limb = (part: number, hex: number, x: number, y1: number, z1: number,
        y2: number, z2: number, r1: number, r2: number, seg = 5) => {
      const len = Math.hypot(y2 - y1, z2 - z1);
      add(new THREE.CylinderGeometry(r2, r1, len, seg), hex, part, x,
        (y1 + y2) / 2, (z1 + z2) / 2, Math.atan2(z2 - z1, y2 - y1)); };
    const ell = (part: number, hex: number, x: number, y: number, z: number,
        sx: number, sy: number, sz: number, rx = 0, seg: [number, number] = [5, 3]) =>
      add(new THREE.SphereGeometry(.5, seg[0], seg[1]), hex, part, x, y, z,
        rx, 0, 0, sx, sy, sz);
    // Drive44 w07 proportions (shot 02: short high barrel on stilt
    // legs, belly clearance .89 vs depth .70 read as a table).
    // Barrel deeper+longer: depth .76, top 1.59, belly .83,
    // width .56, length 1.62; chest/rump widened to match.
    ell(0, s.body, 0, 1.21, -.02, .56, .76, 1.62, 0, [6, 4]); // Drive60 seg funds tack
    ell(0, s.body, 0, 1.20, .62, .52, .70, .64, 0, [5, 3]);   // chest
    ell(0, s.body, 0, 1.21, -.62, .56, .72, .72, 0, [6, 4]);  // rump/croup
    ell(0, s.body, 0, 1.50, .58, .30, .26, .55, 0, [5, 3]);   // withers (top 1.63)
    ell(0, s.belly, 0, .94, -.02, .48, .36, 1.34, 0, [4, 3]);  // belly band
    // Drive60 w03 tack: blanket drape + leather seat (tone 5 keep
    // colours). Seat top 1.62 = HORSE_RIDE.seatY 1.61 + 10mm
    // compression (Drive67 lane11; was pelvis-below-saddle).
    { // Drive91 drape taper: bottom edge tucked to the flank
      // (+-.315 -> +-.277, z x.94) so the blanket hangs over the
      // barrel instead of standing off it as a vertical crate
      // side; top face/saddle contact unchanged, zero extra tris.
      const bg = new THREE.BoxGeometry(.63, .36, .78);
      const bp = bg.attributes.position;
      for (let i = 0; i < bp.count; i++) if (bp.getY(i) < 0) {
        bp.setX(i, bp.getX(i) * .88); bp.setZ(i, bp.getZ(i) * .94); }
      bg.computeVertexNormals();
      add(bg, 0x7a2e22, 0, 0, 1.36, -.02); } // tone 6 patterned blanket
    ell(0, 0x4a2f1c, 0, 1.54, -.02, .46, .16, .58, 0, [4, 3]); // saddle seat
    ell(0, 0x4a2f1c, 0, 1.60, .24, .30, .12, .14, 0, [4, 3]);  // pommel
    ell(0, 0x4a2f1c, 0, 1.61, -.28, .34, .14, .14, 0, [4, 3]); // cantle
    for (const sd of [-1, 1]) {
      ell(0, s.body, sd * .18, 1.10, .68, .19, .62, .46, .18, [4, 3]); // shoulder, angled
      ell(0, s.body, sd * .19, 1.13, -.68, .21, .68, .60, -.22, [4, 3]); } // hindquarter slope
    // neck (part 1, pivot 1.42/.70): tapered, crest + throat, mane
    // both flanks (Drive43 w05: was -x only, bald from +x; +64 tris)
    // Drive44 w07: neck slimmer (3 fat cylinders read as a plank
    // in graze), mane segments longer along the crest + flatter so
    // they overlap into a fall instead of a segmented ridge.
    limb(1, s.body, 0, 1.38, .72, 1.78, 1.18, .22, .135);
    limb(1, s.body, 0, 1.52, .60, 1.84, 1.10, .15, .10);
    limb(1, s.body, 0, 1.28, .86, 1.66, 1.24, .145, .095);
    ell(1, s.body, 0, 1.66, .86, .20, .34, .62, -.72, [4, 3]); // Drive60 arched crest
    for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) { const t = i / 2;
      ell(1, s.dark, sd * .07, 1.60 + t * .24, .56 + t * .50, .055, .30, .40, -.65, [4, 3]); } // mane fall, longer/fewer
    // head (part 7, counter-rotates vs neck in graze; poll 1.78/1.18)
    // Drive44 w07: head ~7% smaller (was oversized vs barrel in
    // shot 02 graze, muzzle dominated the silhouette).
    ell(7, s.body, 0, 1.75, 1.27, .26, .36, .42, .5, [5, 3]); // skull, narrower
    limb(7, s.body, 0, 1.72, 1.34, 1.45, 1.62, .15, .10);     // face taper (Drive40; w04 shortened)
    ell(7, 0x4a2e1e, 0, 1.40, 1.64, .20, .23, .26, 0, [5, 3]); // muzzle tapered
    ell(7, 0x2e1d12, 0, 1.46, 1.60, .27, .10, .16, -.5, [5, 3]); // Drive60 noseband
    ell(7, s.body, 0, 1.57, 1.29, .27, .25, .38, 0, [5, 3]);  // jaw/cheek wider
    ell(7, s.mark!, 0, 1.63, 1.49, .06, .30, .26, -.75, [4, 3]); // blaze (w03 tone 4; Drive53 rx +.62 laid the long axis up-forward = proud plate, -.75 lays it along the face)
    for (const sd of [-1, 1]) {
      ell(7, 0x1a120c, sd * .06, 1.42, 1.76, .07, .085, .055, 0, [4, 3]); // nostril flare
      ell(7, 0x120c08, sd * .145, 1.76, 1.38, .05, .055, .05, 0, [4, 3]); // eye
      ell(7, 0xf5ead8, sd * .163, 1.785, 1.405, .018, .018, .018, 0, [4, 3]); // glint
      add(new THREE.ConeGeometry(.045, .17, 5), s.body, 7,
        sd * .09, 1.96, 1.16, -.15, 0, sd * -.18); }          // pointed ear
    for (const sd of [-1, 1]) { // Drive60 bridle + rein
      limb(7, 0x2e1d12, sd * .13, 1.82, 1.22, 1.46, 1.62, .018, .018, 4);
      // Drive67 lane11: rein ran bit->withers (end +-0.11,1.54,.58)
      // and stopped 24.6cm short of the rider's hand target
      // (+-0.16,1.83,.40) — hands grasped air. Rein now ends AT
      // the hand socket (HORSE_RIDE, one truth with main.ts IK).
      // limb() is fixed-x, so the rein stays at hand x; the bit
      // end sits 5cm proud of the cheek, inside the bridle strap.
      limb(1, 0x2e1d12, sd * HORSE_RIDE.reinX, 1.47, 1.60,
        HORSE_RIDE.reinY, HORSE_RIDE.reinZ, .013, .013, 4);
      // Drive67 lane11 stirrups: none existed — soles floated
      // 15cm from the nearest vertex. Strap emerges under the
      // blanket edge (half-width .315) to a tread whose top is
      // the sole plane (stirrupY - ANKLE_H .145 = .965).
      add(new THREE.BoxGeometry(.02, .54, .05), 0x2e1d12, 0,
        sd * HORSE_RIDE.stirrupX, 1.20, HORSE_RIDE.stirrupZ);
      add(new THREE.BoxGeometry(.05, .018, .17), 0x3a332c, 0,
        sd * HORSE_RIDE.stirrupX, HORSE_RIDE.stirrupY - .145 - .009,
        HORSE_RIDE.stirrupZ); }
    // legs: upper 2-5 (hip pivot), lower 10-13 (knee/hock pivot)
    const legX = [-.175, .175, -.19, .19]; // Drive51 w23 stance tuck (was .20/.21: leg outer .71m on .56m barrel); Drive44 thicker thigh kept
    for (let i = 0; i < 4; i++) { const x = legX[i], front = i < 2;
      if (front) {
        limb(2 + i, s.body, x, 1.02, .74, .52, .76, .14, .08); // forearm (Drive44 thicker: visible leg was a stick below belly)
        ell(2 + i, s.body, x, .52, .76, .11, .12, .11, 0, [4, 3]); // knee
        limb(10 + i, s.dark, x, .52, .76, .16, .77, .058, .047, 4); // cannon (Drive44)
        ell(10 + i, s.dark, x, .14, .76, .075, .09, .075, 0, [4, 3]); // fetlock
        limb(10 + i, s.dark, x, .15, .77, .07, .82, .038, .042, 4); // pastern slope
        add(new THREE.CylinderGeometry(.062, .070, .085, 5), 0x2e2620,
          10 + i, x, .043, .84);                               // hoof dia .14 (Drive44)
      } else {
        limb(2 + i, s.body, x, 1.18, -.70, .80, -.58, .15, .10); // thigh (Drive44 thicker, width cap .72)
        limb(2 + i, s.body, x, .82, -.60, .54, -.86, .105, .068, 4); // gaskin (Drive44)
        ell(2 + i, s.body, x, .54, -.86, .10, .12, .10, 0, [4, 3]); // hock point
        limb(10 + i, s.dark, x, .54, -.86, .16, -.82, .058, .047, 4); // Drive44 cannon
        ell(10 + i, s.dark, x, .14, -.81, .075, .09, .075, 0, [4, 3]);
        limb(10 + i, s.dark, x, .15, -.82, .07, -.77, .038, .042, 4);
        add(new THREE.CylinderGeometry(.062, .070, .085, 5), 0x2e2620,
          10 + i, x, .043, -.75);
      } }
    // tail (part 6): dock + tapered fall to .40m, shader lag/burst
    limb(6, s.body, 0, 1.46, -.88, 1.31, -.98, .07, .05, 4); // w04 dock on lowered croup (shader pivot 1.50 kept)
    ell(6, s.dark, 0, 1.02, -1.03, .13, .60, .15, .12);
    ell(6, s.dark, 0, .58, -1.00, .11, .50, .13, .08);
    // contact: Drive32/33 two-tone disc (A01 single near-black disc
    // superseded), sized to the A01 barrel/hoof footprint
    // Drive43 w05: outer disc shrunk + lightened — castShadow now
    // grounds the horse, full disc double-darkened into a rug.
    add(new THREE.CircleGeometry(.5, 10), 0x5a4c38, 9, 0, .015, -.05,
      -Math.PI / 2, 0, 0, .62, 1.72, 1);
    add(new THREE.CircleGeometry(.5, 10), 0x2e2418, 9, 0, .02, -.05,
      -Math.PI / 2, 0, 0, .57, 1.46, 1);
    const geo = mergeGeometries(parts.map(q => q.index ? q.toNonIndexed() : q))!;
    // Drive57 w02 barrel shaping: fit horse — shallow sag, deeper
    // sway dip behind the withers (zn .72), flank tuck at the hip.
    shapeBarrel(geo, { cy: 1.21, ry: .38, hl: .81, dip: .04,
      dipZ: .02, sag: .022, tuck: .04, keepTack: true });
    geo.userData.neckPivot = [1.42, .70]; geo.userData.hipY = 1.02;
    geo.userData.eyeY = 1.76; geo.userData.kneeY = .52;
    geo.userData.grazeAngle = s.graze; geo.userData.grazeDrop = 0;
    geo.userData.headPivot = [1.78, 1.18]; geo.userData.headCounter = 0; // Drive45: horse counter-rot is A01 part-7
    // Drive39 A05 life pivots for the horse shader (ear base .09/1.90,
    // tail dock 1.50/-.88, chest .62, belly .89 — measured above).
    geo.userData.life = { earX: .09, earY: 1.90, tailY: 1.50,
      tailZ: -.88, tailLen: 1.10, tailReach: .38, tailLiftScale: 1,
      chestZ: .62, chestSpan: .80, bellyY: .89, breathAmp: .026 };
    return geo;
  }
  // Drive32 w02: silhouette spheres (barrel/chest/rump/head) at 6x4
  // read as faceted blobs (buffalo worst, Drive31b). Those four go
  // 8x6 on large stock; paid for by leg capsules radial 5->4 and
  // hooves 6->5 sides, staying under the 19k instanced tris gate
  // (blanket 9x7 measured 26.5k). Small parts keep 6x4.
  const big = sp !== 'goat' && sp !== 'dog';
  // Drive35: cow/goat/dog clay pass. trio = the three species whose
  // head carriage overshot SPEC (buffalo Drive33 / horse Drive34
  // already fixed); their geometry below is untouched.
  const trio = sp === 'cow' || sp === 'goat' || sp === 'dog';
  const hp = 16; // Drive45 bovine / Drive49 goat+dog head part (generic path; horse returns above)
  const sphLow = (r: number) => new THREE.SphereGeometry(r, 5, 3); // 20 tris
  const sphTiny = (r: number) => new THREE.SphereGeometry(r, 4, 3); // 16 tris
  const sph = (r: number, silhouette = false) =>
    new THREE.SphereGeometry(r, silhouette && big ? 8 : 6,
      silhouette && big ? 6 : 4);
  const L = s.len, by = s.leg + (s.h - s.leg) * .52, br = (s.h - s.leg) * .56;
  // Drive35: trio barrel was a narrow tube (cow .45m wide on a 1.32m
  // animal, legs outside it = table). Real barrel ~.57 cow/.30 goat/
  // .20 dog: widen, legs tuck under the edge (below).
  // Drive37 A03: pariah dog barrel narrows to a tucked waist (was a
  // uniform tube); goat keeps a rumen barrel. Chest/rump carry mass.
  add(sp === 'dog' || sp === 'goat' ? sphLow(.5) : sph(.5, true), s.body, 0, 0, by + (sp === 'dog' ? br * .10 : 0), 0, 0, 0, 0,
    br * (sp === 'buffalo' ? 1.60 : sp === 'horse' ? 1.48 : sp === 'dog' ? 1.34 : sp === 'goat' ? 1.50 : trio ? 1.58 : 1.25), // Drive40 buffalo barrel .51->.65m wide (slab)
    br * (sp === 'dog' ? 1.78 : 2), L * .92); // barrel (Drive34 horse wider)
  // w03: chest/rump one tone lighter than the barrel + a pale belly
  // band low on the flank — three same-colour ellipsoids merged into
  // one blob in shade (buffalo worst); the band also separates the
  // legs from the body mass in profile.
  const flank = sp === 'horse' ? s.belly : s.body; // Drive40 buffalo chest/rump body tone (pale flank = two-tone slab)
  add(sp === 'dog' || sp === 'goat' ? sphLow(.5) : sph(.5, true), flank, 0, 0, by + br * (sp === 'dog' ? .02 : .12), L * .30, 0, 0, 0,
    br * (sp === 'buffalo' ? 1.50 : sp === 'horse' ? 1.38 : sp === 'dog' ? 1.52 : sp === 'goat' ? 1.40 : trio ? 1.46 : 1.15),
    br * (sp === 'dog' ? 2.08 : sp === 'buffalo' ? 1.82 : 1.9), L * .42); // chest (w04 buffalo top 1.54->1.52)
  add(sp === 'dog' || sp === 'goat' ? sphLow(.5) : sph(.5, true), flank, 0, 0, by + br * .10, -L * .32, 0, 0, 0,
    br * (sp === 'buffalo' ? 1.54 : sp === 'horse' ? 1.42 : sp === 'dog' ? 1.44 : sp === 'goat' ? 1.46 : trio ? 1.50 : 1.18),
    br * (sp === 'buffalo' ? 1.84 : 1.92), L * .44); // rump (w04 buffalo top 1.53->1.52)
  if (sp === 'buffalo' || sp === 'horse')
    add(sp === 'buffalo' ? sphLow(.5) : sph(.5), s.belly, 0, 0, by - br * .62, -L * .02, 0, 0, 0,
      br * 1.44, br * .95, L * .78); // belly band (Drive40 wider, under barrel edge)
  if (trio) { // Drive35 belly band + flank patches: one-tone barrel
    // was the clay tell at close range; patches sit 2cm proud of the
    // flank (marking with slight relief), asymmetric like real stock.
    add(sphLow(.5), s.belly, 0, 0, by - br * (sp === 'dog' ? .58 : .72), -L * .02, 0, 0, 0,
      br * 1.42, br * (sp === 'dog' ? .68 : .85), L * .78); // dog belly tucks up
    // Drive37 A03: dog/goat patches low-seg + flatter (was a raised
    // polygonal plate); dog gets a dark saddle, goat a dorsal stripe.
    const sphPatch = () => sp === 'cow'
      ? new THREE.SphereGeometry(.5, 5, 4) : sphLow(.5);
    // Drive43 w05 cow only: patches sunk (centre .60->.56 br) +
    // flattened (thickness .24->.20 br, footprint +~10%) so they
    // read as markings, not armour plates (max |x| .270 -> ~.25).
    // Goat/dog keep Drive37 values. Shader patch noise carries the
    // marking if the cap footprint shrinks — capture must confirm.
    const cp = sp === 'cow';
    add(sphPatch(), s.mark!, 0, br * (cp ? .56 : .60), by + br * .18, -L * .10, .35, 0, .25,
      br * (cp ? .20 : .24), br * (cp ? 1.10 : 1.0), L * (cp ? .35 : .32)); // patch R (rear flank)
    add(sphPatch(), s.mark!, 0, -br * (cp ? .56 : .60), by + br * .30, L * .16, -.3, 0, -.2,
      br * (cp ? .20 : .24), br * (cp ? .90 : .82), L * (cp ? .27 : .25)); // patch L (shoulder)
    if (sp === 'dog' || sp === 'goat')
      add(sphLow(.5), s.mark!, 0, 0, by + br * .80, -L * .04, 0, 0, 0,
        br * (sp === 'dog' ? .92 : .34), br * .30, L * .68); // saddle / dorsal stripe
  }
  if (sp === 'buffalo') // Drive33 withers ridge: breaks the smooth barrel top line
    add(sphLow(.5), flank, 0, 0, by + br * .72, L * .27, -.3, 0, 0, br * .92, br * .60, L * .30); // w04 ridge top 1.58->1.52
  // Drive35 hump: top was 1.59m (h+.06 + .21); zebu hump tops ~1.45.
  if (sp === 'cow') add(sphLow(.5), s.body, 0, 0, s.h - .02, L * .30, -.25, 0, 0, .30, .30, .44); // hump
  if (sp === 'cow') for (const sd of [-1, 1]) // A02 hip pins: zebu pelvis points
    add(sphTiny(.5), s.body, 0, sd * br * .62, by + br * .78, -L * .40, 0, 0, 0,
      .13, .15, .17);
  if (sp === 'buffalo') {
    add(sphLow(.5), 0xa88974, 0, 0, s.leg * .69, -L * .30, 0, 0, 0, .27, .28, .33); // udder (Drive53 raised: hung as a centre blob between the front-view legs)
    for (const sd of [-1, 1]) // A02 rear teats
      add(new THREE.ConeGeometry(.026, .10, 4), 0x9c7a64, 0,
        sd * .06, s.leg * .69 - .13, -L * .33, Math.PI); }
  if (sp === 'cow' || sp === 'goat') { // Drive35 smaller, tucked under rump
    add(sphLow(.5), sp === 'cow' ? 0xa88974 : 0xc9a189, 0, 0, s.leg * (sp === 'cow' ? .68 : .70), -L * .27, 0, 0, 0,
      sp === 'cow' ? .20 : .13, sp === 'cow' ? .20 : .12, sp === 'cow' ? .25 : .16); // udder (Drive53 tucked: front-view centre blob)
    if (sp === 'cow') for (const sd of [-1, 1]) // A02 rear teats
      add(new THREE.ConeGeometry(.022, .09, 4), 0x9c7a64, 0,
        sd * .05, s.leg * .68 - .11, -L * .30, Math.PI); }
  // neck+head (part 1, graze pivot at chest top-front)
  const nz = L * .44, ny = by + br * .55, tilt = sp === 'horse' ? -.7 : sp === 'dog' ? -.45 : -.35;
  // w03: horse neck thinner (crest/mane carries the silhouette),
  // buffalo gets a dewlap so throat != chest in profile.
  // Drive34: buffalo/horse neck axis chest->head-base (~50deg);
  // Math.PI/2+tilt+.5 laid it near-horizontal (horse giraffe plank,
  // head centre 2.02m on 1.62m withers, ears 2.58m).
  // Drive35: trio neck axis was Math.PI/2+tilt+.5 (1.62-1.72 rad =
  // horizontal plank, head centre .72*neck above the pivot: cow poll
  // 1.78m, horn tip 2.00m). Same chest->head-base axis as buffalo.
  const neckRx = sp === 'horse' ? .92 : sp === 'buffalo' ? 1.02
    : sp === 'cow' ? 1.0 : sp === 'goat' ? .95 : .9;
  // Drive53 w03: neck capsule slimmed/shortened (buffalo/cow/goat) —
  // dia equalled head width and the tip cap poked above the poll
  // (buffalo part-1 top 1.63m vs skull top ~1.59); tip now tucks
  // inside the skull, base still buried in the chest (graze-safe).
  add(new THREE.CapsuleGeometry(br * (sp === 'horse' ? .50 : sp === 'buffalo' || sp === 'cow' ? .39 : sp === 'goat' ? .40 : .46), s.neck * (sp === 'buffalo' ? .85 : sp === 'cow' || sp === 'goat' ? .90 : 1), 1, sp === 'dog' || sp === 'goat' ? 4 : 5), s.body, 1,
    0, ny + s.neck * (sp === 'horse' ? .24 : sp === 'buffalo' ? 0 : sp === 'cow' ? .12 : sp === 'goat' ? .14 : .20), // w04 buffalo neck to lowered head
    nz + s.neck * (sp === 'horse' ? .28 : sp === 'buffalo' ? .10 : sp === 'cow' ? .18 : sp === 'goat' ? .20 : .26), neckRx);
  if (sp === 'cow') // Drive35 zebu dewlap; A02 longer hanging fold
    add(sphTiny(.5), s.body, 1, 0, ny - br * .58, nz + s.neck * .20, .45, 0, 0,
      .09, .56, .40);
  if (sp === 'buffalo')
    add(sphLow(.5), s.belly, 1, 0, ny - br * .40, nz + s.neck * .28, .5, 0, 0,
      .16, .52, .42); // dewlap (w04 hangs below lowered throat)
  if (sp === 'dog') // Drive37 A03 neck ruff: pariah mane wedge
    add(sphLow(.5), s.mark!, 1, 0, ny + br * .10, nz - s.neck * .10, .55, 0, 0,
      br * .92, br * 1.12, s.neck * .85); // Drive53 ruff lowered/shrunk (dark wedge over the withers)
  if (sp === 'goat') { // Drive37 A03 throat skin + wattles (Jamunapari)
    add(sphTiny(.5), s.body, 1, 0, ny - br * .42, nz + s.neck * .30, .5, 0, 0,
      .07, .30, .22);
    for (const sd of [-1, 1])
      add(sphTiny(.5), s.dark, 1, sd * .035, ny - br * .55, nz + s.neck * .52,
        0, 0, sd * .15, .035, .11, .035); }
  // Drive33: buffalo head carriage low + close (was horse-high: head
  // centre 1.72m on a 1.45m withers animal, muzzle 2.0m ahead of centre
  // = 0.9m past the collider capsule, read as a blob with a balloon).
  // Drive35 trio head carriage: alert poll ~1.55 cow / .92 goat /
  // .68 dog (was 1.78/1.07/.78 before horns/ears).
  const hz = nz + s.neck * (sp === 'buffalo' ? .36 : sp === 'horse' ? .52 // w04 buffalo head closer
      : sp === 'cow' ? .50 : sp === 'goat' ? .55 : .58),
    hy = ny + s.neck * (sp === 'buffalo' ? .10 : sp === 'horse' ? .42 // w04 buffalo low carriage (hy 1.48->1.38)
      : sp === 'cow' ? .34 : sp === 'goat' ? .38 : .40);
  // w03: horse head longer/narrower than stock (was same ellipsoid).
  add(sp === 'dog' || sp === 'goat' ? sphLow(.5) : sph(.5, true), s.body, hp, 0, hy, hz, .35, 0, 0,
    s.head * (sp === 'horse' ? .52 : sp === 'dog' ? .54 : sp === 'goat' ? .56 : sp === 'buffalo' ? .54 : .60), // w04 buffalo head .38->.33 wide
    s.head * (trio ? .82 : sp === 'buffalo' ? .70 : .78), // w04 buffalo head depth .48->.43
    s.head * (sp === 'horse' ? 1.28 : sp === 'goat' ? 1.10 : sp === 'dog' ? 1.08 : trio ? 1.12 : 1.05)); // w04 goat skull shorter
  // w03: buffalo muzzle pale (Murrah marking) with a dark nose tip;
  // horse muzzle stays dark under the blaze (below).
  // Drive35 trio muzzle pale (was one dark clay blob on cow/goat)
  // with a dark nose tip + nostrils below: the face reads close-up.
  // Drive37 A03: dog wedge muzzle (long, tapered, lower than skull)
  // and goat long face under a convex forehead — was one blunt blob.
  add(sp === 'dog' || sp === 'goat' ? sphLow(.5) : sph(.5),
    sp === 'dog' ? s.body : trio || sp === 'buffalo' ? (sp === 'buffalo' ? s.mark! : s.belly) : s.dark, hp,
    0, hy - s.head * (sp === 'dog' ? .28 : .22),
    hz + s.head * (sp === 'dog' ? .52 : sp === 'goat' ? .50 : .52), .2, 0, 0, // w04 goat face shorter
    s.head * (sp === 'dog' ? .38 : .44), s.head * (sp === 'dog' ? .40 : .46),
    s.head * (sp === 'dog' ? .64 : sp === 'goat' ? .62 : .62)); // muzzle
  if (sp === 'dog') // brow stop between skull and wedge
    add(sphTiny(.5), s.body, hp, 0, hy + s.head * .16, hz + s.head * .34, .5, 0, 0,
      s.head * .40, s.head * .30, s.head * .34);
  if (sp === 'goat') // Roman nose: convex forehead sloping to muzzle
    add(sphTiny(.5), s.body, hp, 0, hy + s.head * .24, hz + s.head * .26, .65, 0, 0,
      s.head * .42, s.head * .52, s.head * .40);
  if (trio) {
    add(sphLow(.5), 0x2e2119, hp, 0, hy - s.head * (sp === 'dog' ? .34 : .26),
      hz + s.head * (sp === 'dog' ? .82 : sp === 'goat' ? .72 : .76), .2, 0, 0, // w04 goat nose .82->.78
      s.head * .36, s.head * .34, s.head * .28); // nose tip
    if (sp !== 'dog') for (const sd of [-1, 1]) // nostrils (cone4, 8 tris)
      add(new THREE.ConeGeometry(s.head * .07, s.head * .12, 4), 0x14100c, hp,
        sd * s.head * .15, hy - s.head * .28, hz + s.head * (sp === 'goat' ? .72 : .86), Math.PI / 2); // w04 goat nostrils with nose
    if (sp === 'cow') // poll tuft between the horns
      add(sphTiny(.5), s.mark!, hp, 0, hy + s.head * .36, hz - s.head * .10, .3, 0, 0,
        s.head * .34, s.head * .22, s.head * .36);
  }
  if (sp === 'buffalo') {
    add(sphLow(.5), s.dark, hp, 0, hy - s.head * .26, hz + s.head * .75, .2, 0, 0,
      s.head * .34, s.head * .34, s.head * .3); // nose tip
    add(sphLow(.5), s.mark!, hp, 0, hy + s.head * .28, hz + s.head * .30, -.55, 0, 0,
      s.head * .30, s.head * .30, s.head * .22); // forehead star (Drive53 rx +.5 = proud plate + tallest point 1.66m; -.55 lays it on the forehead)
    for (const sd of [-1, 1]) // A02 nostrils (cow had them, buffalo did not)
      add(new THREE.ConeGeometry(s.head * .07, s.head * .12, 4), 0x14100c, hp,
        sd * s.head * .15, hy - s.head * .28, hz + s.head * .80, Math.PI / 2);
  }
  if (sp === 'horse')
    add(sph(.5), s.mark!, 1, 0, hy + s.head * .16, hz + s.head * .40, .55, 0, 0,
      s.head * .15, s.head * .55, s.head * .34); // blaze (face stripe)
  for (const sd of [-1, 1]) { // ears (part 7, w03 flick) + eyes
    // w03: buffalo ears big + drooping sideways under the horns,
    // horse ears tall points; both in flank tone so they read
    // against the head instead of merging into it.
    if (sp === 'horse')
      add(new THREE.ConeGeometry(s.head * .13, s.head * .36, 5), s.body, 7,
        sd * s.head * .30, hy + s.head * .46, hz - s.head * .22,
        -.15, 0, sd * -.18);
    else if (sp === 'dog') { // Drive37 A03: pariah ears stand UP —
      // pointed triangles, dark back, pale inner. Floppy read as a
      // pet Labrador, not a Haryana street dog. Tip stays <.78m.
      add(new THREE.ConeGeometry(s.head * .19, s.head * .36, 5), s.mark!, 7, // Drive53 ear .46->.36 head (tip .77m doberman spike on .56m withers)
        sd * s.head * .30, hy + s.head * .34, hz - s.head * .14,
        -.12, 0, sd * -.20, .55, 1, 1);
      add(new THREE.ConeGeometry(s.head * .10, s.head * .24, 4), s.belly, 7,
        sd * s.head * .28, hy + s.head * .31, hz - s.head * .06,
        -.12, 0, sd * -.20, .4, 1, 1); }
    else if (trio) // Drive35 ears: cow long/drooping sideways, goat
      // pendulous (Jamunapari) — Drive37 longer, past the jaw line.
      add(sp === 'goat' || sp === 'cow' ? sphLow(.5) : sph(.5), sp === 'cow' ? s.belly : s.mark!, 7,
        sd * s.head * (sp === 'cow' ? .48 : .46),
        hy + s.head * (sp === 'cow' ? .18 : .02),
        hz - s.head * .18,
        0, 0, sd * (sp === 'cow' ? 1.05 : .30),
        s.head * (sp === 'cow' ? .34 : .15),
        s.head * (sp === 'cow' ? .14 : .66),
        s.head * (sp === 'cow' ? .20 : .28));
    else
      add(sphLow(.5), s.belly, 7,
        sd * s.head * .46, hy + s.head * .16, hz - s.head * .18, // w04 ears in with narrower head
        0, 0, sd * .9, s.head * .34, s.head * .20, s.head * .42);
    const eye = sp === 'buffalo' || sp === 'horse' || sp === 'cow' ? .052 : .042;
    // Drive35 trio eyes on the head surface (was buried at .27*head
    // inside a .31*head half-width), low-seg sphere pays for detail.
    // A02 bovine eyes = part 8 (blink in shader) + catchlight dot:
    // a matte black bead with no highlight reads as a hole, not an eye.
    // Drive49 goat/dog eyes ride the head (part 16); cow part 8.
    // Drive51 w01: the Drive49 trailing comment swallowed the x
    // argument (sd * s.head * .29), shifting every later arg: eyes
    // became one coincident ~0.82m black blade floating +0.63..1.41m
    // to the +x side of cow/goat/dog (sz defaulted to 1). Restored.
    if (trio) add(sphLow(.5), 0x14100c, sp === 'cow' ? 8 : hp,
      sd * s.head * .29, hy + s.head * .10, hz + s.head * .34,
      0, 0, 0, eye, eye, eye);
    else add(sp === 'buffalo' ? sphLow(.5) : sph(.5), 0x14100c,
      sp === 'buffalo' ? 8 : 1, sd * s.head * .235, hy + s.head * .10, // w04 eyes on narrower skull
      hz + s.head * .34, 0, 0, 0, eye, eye, eye);
    if (sp === 'buffalo' || sp === 'cow')
      add(sphTiny(.5), 0xf5efe2, 8, sd * s.head * (sp === 'cow' ? .315 : .26), // w04 buffalo catchlight with eye
        hy + s.head * .135, hz + s.head * .375, 0, 0, 0, .016, .016, .016); }
  if (sp === 'buffalo') for (const sd of [-1, 1]) // Drive33: Murrah crescent swept back/down.
    // w03 R.37 at x+-.30 spanned 1.46m and topped 2.28m — the blob's halo.
    add(new THREE.TorusGeometry(.25, .06, 4, 7, Math.PI * .95), s.horn, hp,
      sd * .25, hy + .16, hz - .10, .85, sd * .35, sd * 2.35);
  // Drive35 horns: bases at the poll, swept out/back — cow tip was
  // the 2.00m extreme, goat horns stood up like a crown (1.16m).
  if (sp === 'cow') for (const sd of [-1, 1]) { // A02 zebu horn curves
    // out then up (one straight cone read as a spike); dark tip segment.
    add(new THREE.ConeGeometry(.045, .20, 5), s.horn, hp,
      sd * s.head * .40, hy + s.head * .40, hz - s.head * .20,
      -.35, 0, sd * -1.05);
    add(new THREE.ConeGeometry(.028, .17, 5), s.dark, hp,
      sd * s.head * .55, hy + s.head * .49, hz - s.head * .24,
      -.30, 0, sd * -.35); }
  if (sp === 'goat') for (const sd of [-1, 1]) { // Drive37 A03:
    // Beetal horns sweep back in an arc over the neck (two segments,
    // tips down-back) — was a short crown spike. Tip z behind poll.
    add(new THREE.ConeGeometry(.038, .24, 5), s.horn, hp,
      sd * s.head * .30, hy + s.head * .40, hz - s.head * .28, // w04 horn tip 1.00->.96
      -1.25, 0, sd * -.30);
    add(new THREE.ConeGeometry(.024, .18, 5), s.horn, hp,
      sd * s.head * .36, hy + s.head * .42, hz - s.head * .58,
      -1.72, 0, sd * -.18); }
  if (sp === 'goat') add(new THREE.ConeGeometry(.034, .13, 5), s.dark, hp,
    0, hy - s.head * .54, hz + s.head * .30, Math.PI); // beard
  if (sp === 'horse') { // w03 segmented mane + forelock (was one slab)
    for (let i = 0; i < 3; i++)
      add(sph(.5), s.dark, 1, -.05, ny + s.neck * (.24 + i * .20), // -x: spawn-cam flank
        nz + s.neck * (-.04 + i * .20), -.7, 0, .12, .10, .26, s.neck * .46);
    add(sph(.5), s.dark, 1, 0, hy + s.head * .44, hz - s.head * .05,
      .4, 0, 0, .12, .14, .22); // forelock
  }
  // legs: thigh + cannon + hoof, part per leg for diagonal gait
  const legPos: [number, number][] = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
  legPos.forEach(([sd, fb], i) => {
    const x = sd * br * (sp === 'buffalo' ? .50 : sp === 'horse' ? .60
      : sp === 'goat' ? (fb > 0 ? .45 : .50) // w04 goat stance tucked (was .54/.62, outer .36 on .29 barrel)
      : sp === 'dog' ? (fb > 0 ? .44 : .50) : fb > 0 ? .48 : .52), // Drive54 dog tuck (was .54/.62: leg outer .225m on .183m barrel); Drive53 cow tuck (was .64/.74: hind outer .80m on .56m barrel, cannon centres .53m; now outer ~.63m, centres .34/.37m)
      z = fb * L * .34; // Drive51 w23: buffalo .72br put leg outer .90m on .65m barrel (splayed); .50br = centres +-0.20m, thigh ~flush
    if (sp === 'dog' || sp === 'goat') { // Drive37 A03 leg anatomy:
      // muscle thigh ellipsoid blended into the body (was a detached
      // cone stilt), knee/hock joint, slim cannon, angled pastern,
      // dog paw / goat split hoof. Hind cannon set back at the hock.
      const hind = fb < 0, hz2 = z + (hind ? -s.leg * .07 : 0);
      add(sphLow(.5), s.body, 2 + i, x, s.leg * .88, z + (hind ? s.leg * .05 : 0),
        hind ? .38 : -.06, 0, 0,
        br * (sp === 'goat' ? (hind ? .52 : .46) : hind ? .68 : .54), s.leg * (hind ? .82 : .64), br * (hind ? 1.22 : 1.02)); // w04 goat thigh in; Drive53 shoulder/hip ball slimmed
      add(sphTiny(.5), s.body, 2 + i, x, s.leg * .50, hz2 + (hind ? -s.leg * .04 : s.leg * .02),
        0, 0, 0, br * .36, br * .36, br * .36); // knee / hock
      add(new THREE.CylinderGeometry(br * (sp === 'goat' ? .145 : .18), br * (sp === 'goat' ? .11 : .13), s.leg * .46, 4),
        sp === 'goat' ? s.mark! : s.body, 2 + i, x, s.leg * .30,
        hz2 + (hind ? -s.leg * .03 : 0), hind ? -.10 : .04); // cannon (w04 goat dia .069->.055)
      add(new THREE.CylinderGeometry(br * (sp === 'goat' ? .105 : .125), br * (sp === 'goat' ? .125 : .15), s.leg * .16, 4),
        sp === 'goat' ? s.mark! : s.belly, 2 + i, x, s.leg * .10,
        hz2 + s.leg * .035, .45); // pastern slopes forward to the foot
      if (sp === 'dog')
        add(new THREE.CylinderGeometry(br * .17, br * .20, .05, 5), s.dark,
          2 + i, x, .025, hz2 + s.leg * .10, 0, 0, 0, 1, 1, 1.7); // paw
      else for (const td of [-1, 1]) // split hoof: two toes
        add(new THREE.CylinderGeometry(br * .095, br * .11, .055, 4), s.dark, // w04 goat hoof toes slimmer
          2 + i, x + td * br * .12, .028, hz2 + s.leg * .09, 0, 0, 0, 1, 1, 1.45);
      return;
    }
    if (trio) { // Drive35 tapered leg (cow): thigh/cannon cylinders +
      // knee/hock joint sphere (was two fat capsules = clay pillars).
      add(new THREE.CylinderGeometry(br * (fb > 0 ? .30 : .36), br * .20, // Drive53 cow thigh taper (hind dia .30m pillar)
          s.leg * .52, sp === 'cow' ? 6 : 5), s.body, 2 + i, x,
        s.leg * .76, z, fb > 0 ? 0 : .22);
      add(sphTiny(.5), s.body, 2 + i, x, s.leg * .52, z + (fb > 0 ? .02 : -.03),
        0, 0, 0, br * (sp === 'cow' ? .44 : .38),
        br * (sp === 'cow' ? .44 : .38), br * (sp === 'cow' ? .44 : .38)); // knee/hock
      // A02 cow lower leg = part 12+i so the shader can fold the
      // knee/hock in swing; goat/dog keep single-piece parts.
      add(new THREE.CylinderGeometry(br * .16, br * .115, s.leg * .52, 5), // Drive53 cow cannon slim
        s.belly, 12 + i, // trio block is cow-only here (dog/goat returned above)
        x, s.leg * .30,
        z + (fb > 0 ? .01 : -.02)); // cannon: pale stockings / goat dark
      add(new THREE.CylinderGeometry(br * .14, br * .165, .06, 4), s.dark, // Drive53 cow hoof slim
        12 + i, x, .03, z + (fb > 0 ? .02 : -.01), 0, 0, 0,
        1, 1, 1.15); // cow hoof
      return;
    }
    if (sp === 'buffalo') { // A02 tapered leg like cow's (was two fat
      // capsules = clay pillars, worst on the biggest animal) + knee/
      // hock sphere; cannon+hoof = part 12+i for shader fold. Dusty
      // cannon, not bright socks: village buffalo legs are mud-caked.
      add(new THREE.CylinderGeometry(br * (fb > 0 ? .32 : .38), br * .23, // w04 thigh taper (hind dia .36->.31)
          s.leg * .52, 6), s.body, 2 + i, x, s.leg * .76, z, fb > 0 ? 0 : .22);
      add(sphTiny(.5), s.body, 2 + i, x, s.leg * .52, z + (fb > 0 ? .02 : -.03),
        0, 0, 0, br * .54, br * .54, br * .54); // knee/hock
      add(new THREE.CylinderGeometry(br * .16, br * .12, s.leg * .52, 5),
        0x5d5348, 12 + i, x, s.leg * .30, z + (fb > 0 ? .01 : -.02)); // Drive40 dark mud cannon; w04 dia .156->.131
      add(new THREE.CylinderGeometry(br * .145, br * .165, .07, 4), s.dark, // w04 hoof dia .18->.15
        12 + i, x, .035, z + (fb > 0 ? .02 : -.01), 0, 0, 0, 1.1, 1, 1.2);
      return; }
    add(new THREE.CapsuleGeometry(br * (fb > 0 ? .27 : .34), s.leg * .42, 1, 4),
      s.body, 2 + i, x, s.leg * .78, z, fb > 0 ? 0 : .12);
    // w03 cannon contrast: horse dark stockings — legs must separate
    // from body + contact disc in profile.
    add(new THREE.CapsuleGeometry(br * .20, s.leg * .5, 1, 4),
      s.dark, 2 + i, x, s.leg * .34, z + (fb > 0 ? .01 : -.03));
    add(new THREE.CylinderGeometry(br * .22, br * .26, .07, 5), s.dark, 2 + i,
      x, .035, z + .02); });
  // tail (part 6, swish): curve tube + tuft; dog tail up-curved
  const up = sp === 'dog' || sp === 'goat'; // Drive35: goat tail UP (was hanging like a cow's)
  const tz = sp === 'horse' ? .46 : .52; // Drive34: horse tail was len extreme (-1.31m)
  // Drive37 A03: dog sickle tail curves up and over the back with a
  // pale tip (was a tiny curl blob); goat tail short, thick, up.
  const curve = sp === 'dog'
    ? new THREE.CatmullRomCurve3([new THREE.Vector3(0, by + br * .55, -L * .48),
        new THREE.Vector3(0, by + br * 1.30, -L * .60),
        new THREE.Vector3(0, by + br * 1.72, -L * .46)])
    : new THREE.CatmullRomCurve3([new THREE.Vector3(0, by + br * .5, -L * tz),
    new THREE.Vector3(0, by + (up ? br * .95 : -br * .2), -L * (up ? .56 : tz)), // Drive33 tail in
    new THREE.Vector3(0, up ? by + br * 1.45 : s.leg * .55,
      -L * (up ? .50 : tz - .02))]);
  add(new THREE.TubeGeometry(curve, sp === 'dog' || sp === 'goat' ? 4 : 5,
      sp === 'horse' ? .085 : sp === 'cow' ? .033 : sp === 'goat' ? .034 : .032, 4),
    sp === 'horse' ? s.dark : s.body, 6, 0, 0, 0);
  if (!up) add(sp === 'buffalo' || sp === 'cow' ? sphLow(.5) : sph(.5),
    s.dark, 6, 0,
    s.leg * (sp === 'horse' ? .40 : .48), -L * (sp === 'horse' ? .44 : .50), 0, 0, 0,
    sp === 'horse' ? .13 : .09, sp === 'horse' ? .34 : .2,
    sp === 'horse' ? .13 : .09); // tail tuft (buffalo pale tip)
  if (sp === 'goat') add(sphTiny(.5), s.dark, 6, 0, by + br * 1.5, -L * .49,
    0, 0, 0, .07, .11, .07); // Drive35 goat tail tip
  if (sp === 'dog') add(sphTiny(.5), s.belly, 6, 0, by + br * 1.72, -L * .45,
    0, 0, 0, .045, .065, .045); // pale sickle tip
  const disc = new THREE.CircleGeometry(.5, 10); // baked contact ellipse
  // Drive32 w02: smaller + warmer/lighter — the old near-black disc
  // (br*2.6 x L*1.05) merged with the buffalo body into one blob.
  // Drive43 w05: buffalo/cow outer disc shrunk + lightened (real
  // shadow grounds them now); goat/dog keep the full disc.
  const shadowSp = sp === 'buffalo' || sp === 'cow';
  add(disc, shadowSp ? 0x5a4c38 : 0x4a3d2c, 9, 0, .015, 0, -Math.PI / 2, 0, 0,
    br * (shadowSp ? 1.55 : 1.9), L * (shadowSp ? .72 : .84), 1); // Drive33
  // Drive34: darker inner contact core under the barrel — one flat
  // tone read as a rug, hooves floated; two tones ground the mass.
  if (sp === 'buffalo' || sp === 'horse' || trio) // Drive35: trio too
    add(new THREE.CircleGeometry(.5, 10), 0x2e2418, 9, 0, .02, 0,
      -Math.PI / 2, 0, 0, br * 1.45, L * .62, 1);
  const geo = mergeGeometries(parts.map(p => p.index ? p.toNonIndexed() : p))!;
  // Drive57 w02 barrel shaping (buffalo/cow; goat/dog keep their
  // A03 bodies). Dip sits behind the ridge/hump, sag is the
  // rumen belly, tuck lifts the rear flank + udder. Shaped before
  // the coat gradient so its dorsal/dust ramps follow the form.
  if (sp === 'buffalo' || sp === 'cow')
    shapeBarrel(geo, { cy: by, ry: br, hl: L * .46,
      dip: .03,
      dipZ: sp === 'buffalo' ? -.05 : -.18,
      sag: sp === 'buffalo' ? .04 : .035,
      tuck: sp === 'buffalo' ? .05 : .045 });
  if (sp === 'buffalo' || sp === 'cow') { // A02 coat gradient: one flat
    // vertex tone per part under Lambert = clay. Dorsal darker, belly
    // paler, lower legs warm-dusty (mud/dust line). Contact disc (9)
    // and eyes (8) exempt. Buffalo stronger (blob history), cow mild.
    const pos = geo.attributes.position, col = geo.attributes.color,
      part = geo.attributes.aPart, strong = sp === 'buffalo';
    for (let i = 0; i < pos.count; i++) {
      const pt = part.getX(i); if (pt === 9 || pt === 8) continue;
      const y = pos.getY(i), t = Math.max(0, Math.min(1, y / s.h));
      let r = 1, g = 1, b = 1;
      const shade = strong ? 1.07 - .20 * t : 1.04 - .09 * t;
      r *= shade; g *= shade; b *= shade * (strong ? .97 + .05 * t : 1);
      const dust = Math.max(0, 1 - y / (s.leg * .62));
      if (dust > 0) { const k = dust * (strong ? .30 : .18);
        r *= 1 + .16 * k; g *= 1 + .02 * k; b *= 1 - .22 * k; }
      col.setXYZ(i, Math.min(1, col.getX(i) * r),
        Math.min(1, col.getY(i) * g), Math.min(1, col.getZ(i) * b)); } }
  geo.userData.neckPivot = [ny, nz]; geo.userData.hipY = s.leg * 1.02;
  geo.userData.eyeY = hy + s.head * .10; // A02 blink pivot (bovine)
  geo.userData.kneeY = s.leg * .52;
  geo.userData.grazeAngle = s.graze; geo.userData.grazeDrop = s.grazeDrop ?? 0;
  geo.userData.headPivot = [hy, hz]; // Drive45 poll (head centre)
  geo.userData.headCounter = sp === 'buffalo' || sp === 'cow'
    ? BOVINE_HEAD_COUNTER
    : SMALL_STOCK_HEAD_COUNTER[sp as 'goat' | 'dog'] ?? 0; // Drive49
  // Drive38 A05 life pivots/constants for the shader (animalLife.ts
  // signs). Ear pivot = ear base toward skull, per A03 ear placement.
  geo.userData.life = {
    earX: s.head * (sp === 'buffalo' ? .32 : sp === 'cow' ? .30
      : sp === 'horse' ? .22 : sp === 'goat' ? .30 : .20),
    earY: hy + s.head * (sp === 'buffalo' ? .13 : sp === 'cow' ? .14
      : sp === 'horse' ? .28 : sp === 'goat' ? .30 : .19),
    tailY: by + br * .5,
    tailZ: -L * (sp === 'horse' ? .46 : sp === 'dog' ? .48 : .52),
    tailLen: sp === 'dog' ? .18 : sp === 'goat' ? .20 : by + .1,
    tailReach: sp === 'buffalo' ? .30 : sp === 'cow' ? .28
      : sp === 'horse' ? .38 : sp === 'goat' ? .12 : .22,
    // dog/goat tails are already carried up (A03); lift modulates.
    tailLiftScale: sp === 'dog' || sp === 'goat' ? .45 : 1,
    chestZ: L * .30, chestSpan: L * .55, bellyY: by - br,
    breathAmp: sp === 'dog' ? .045 : sp === 'goat' ? .034
      : sp === 'horse' ? .026 : .03 };
  return geo;
}
/** Drive32 w03: exported for the readability gate in animals.test. */
export function animalGeometry(sp: Species): THREE.BufferGeometry {
  return geometry(sp);
}
/** Grass/fodder bundle: 1 merged geometry, instanced for carriers + piles. */
export function grassBundleGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, r = .10 + (i % 5) * .035;
    const g = new THREE.ConeGeometry(.022, .85, 4);
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(Math.cos(a) * r, .42, Math.sin(a) * r),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(
        Math.sin(a) * .38, 0, Math.cos(a) * .38)), new THREE.Vector3(1, 1, 1)));
    const c = new THREE.Color(i % 3 ? 0x6e8a3a : 0x9aa84e), n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let j = 0; j < n; j++) { col[j * 3] = c.r; col[j * 3 + 1] = c.g; col[j * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n), 1));
    parts.push(g.toNonIndexed()); }
  const tie = new THREE.TorusGeometry(.17, .03, 5, 10);
  tie.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, .3, 0));
  const n = tie.attributes.position.count, col = new Float32Array(n * 3);
  const c = new THREE.Color(0x8a6a42);
  for (let j = 0; j < n; j++) { col[j * 3] = c.r; col[j * 3 + 1] = c.g; col[j * 3 + 2] = c.b; }
  tie.setAttribute('color', new THREE.BufferAttribute(col, 3));
  tie.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n), 1));
  parts.push(tie.toNonIndexed());
  return mergeGeometries(parts)!;
}
/** Grass carriers (Drive30 w03 routing). Waypoints are A*-routed
 *  over the shipped registry (NPC-blocking clearance >=0.5m along
 *  every leg; straight field->home lines crossed houses — farmer leg
 *  worst clearance was -4.09m through house-a-ne). 'to' is the
 *  re-homed animal home where the bundle drops and grazers converge.
 *  Main binds each route to a dedicated NPC (never mission cast:
 *  Sunita/Tau have stations + delivery duty) + a bundle mesh. */
export interface GrassCarrierDef {
  id: string; npc: string; name: string; role: string;
  carry: 'head' | 'shoulder';
  from: [number, number]; to: [number, number];
  /** Field -> home waypoints, inclusive of both ends. */
  waypoints: [number, number][];
  /** Stagger so the village never drops three bundles at once. */
  startLeg: 'toHome' | 'toField'; startIdx: number;
}
export const GRASS_CARRIERS: GrassCarrierDef[] = [
  { id: 'carrier-woman-1', npc: 'npc-woman', name: 'Kamla', role: 'Ghaas Wali',
    carry: 'head', from: [26, 30], to: [-8, 39.5],
    waypoints: [[26, 30], [5, 43], [-2, 43], [-2, 40], [-8, 39.5]],
    startLeg: 'toHome', startIdx: 0 },
  { id: 'carrier-woman-2', npc: 'npc-woman', name: 'Rajbala', role: 'Ghaas Wali',
    carry: 'head', from: [-30, 62], to: [8, 38],
    waypoints: [[-30, 62], [-7, 54], [7, 42], [8, 41], [8, 38]],
    startLeg: 'toHome', startIdx: 1 },
  { id: 'carrier-farmer-1', npc: 'npc-farmer', name: 'Balwan', role: 'Ghaas Wala',
    carry: 'shoulder', from: [30, 58], to: [13, 44],
    waypoints: [[30, 58], [24, 45], [19, 43], [13, 44]],
    startLeg: 'toField', startIdx: 2 },
];
export type CarrierPhase = 'toHome' | 'drop' | 'toField' | 'gather';
export interface CarrierStep {
  /** Steering target for the NPC this frame. */
  tx: number; tz: number; speed: number;
  /** Bundle on head/shoulder (visible mesh). */
  loaded: boolean; phase: CarrierPhase;
  /** Fired once on entering drop/gather-end: main calls
   *  animals.dropFodder(x,z) on 'drop'. */
  event: 'drop' | 'pickup' | null;
}
/** Pure carrier cycle: field -(loaded)-> home, drop pause, return
 *  empty, gather pause, repeat. Owns no NPC/mesh; main integrates
 *  the villager toward (tx,tz) at speed and resolves colliders in
 *  the NPC loop, so a knock/stagger just delays the route. */
export class GrassCarrierRoute {
  phase: CarrierPhase; private idx: number; private pauseT = 0;
  private bestD = Infinity; private stuckT = 0;
  readonly def: GrassCarrierDef;
  constructor(def: GrassCarrierDef) {
    this.def = def;
    this.phase = def.startLeg;
    this.idx = Math.max(0, Math.min(def.waypoints.length - 1, def.startIdx));
  }
  get loaded(): boolean { return this.phase === 'toHome'; } // drop: pile is down, head is bare
  /** Spawn pose for the bound NPC. */
  startPose(): [number, number] { return this.def.waypoints[this.idx]; }
  step(dt: number, x: number, z: number): CarrierStep {
    const wp = this.def.waypoints;
    let event: CarrierStep['event'] = null;
    if (this.phase === 'drop' || this.phase === 'gather') {
      this.pauseT -= dt;
      const at = this.phase === 'drop' ? this.def.to : this.def.from;
      if (this.pauseT <= 0) {
        if (this.phase === 'gather') event = 'pickup';
        this.phase = this.phase === 'drop' ? 'toField' : 'toHome';
        this.idx = this.phase === 'toField' ? wp.length - 2 : 1;
      }
      return { tx: at[0], tz: at[1], speed: 0,
        loaded: this.phase === 'toHome', phase: this.phase, event };
    }
    const [tx, tz] = wp[this.idx];
    const d = Math.hypot(tx - x, tz - z);
    // Blocked-waypoint escape: a crate/animal/NPC can pin the carrier
    // in push-out equilibrium short of the waypoint. No progress for
    // 4s => skip it (final waypoint: accept arrival from 1.8m, the
    // bundle still drops beside the animals).
    if (d < this.bestD - .05) { this.bestD = d; this.stuckT = 0; }
    else this.stuckT += dt;
    const lastIdx = this.phase === 'toHome' ? wp.length - 1 : 0;
    const arrived = d < .7 || (this.stuckT > 4 &&
      (this.idx !== lastIdx || d < 1.8));
    if (arrived) {
      this.bestD = Infinity; this.stuckT = 0;
      const last = this.phase === 'toHome' ? wp.length - 1 : 0;
      if (this.idx === last) {
        this.phase = this.phase === 'toHome' ? 'drop' : 'gather';
        this.pauseT = this.phase === 'drop' ? 3 : 6;
        if (this.phase === 'drop') event = 'drop';
        const at = this.phase === 'drop' ? this.def.to : this.def.from;
        return { tx: at[0], tz: at[1], speed: 0,
          loaded: false, phase: this.phase, event };
      }
      this.idx += this.phase === 'toHome' ? 1 : -1;
    }
    const [nx, nz] = wp[this.idx];
    return { tx: nx, tz: nz, speed: this.loaded ? 1.05 : 1.25,
      loaded: this.loaded, phase: this.phase, event };
  }
}

export class Animals {
  group = new THREE.Group();
  private animals: Animal[] = [];
  private meshes = new Map<Species, THREE.InstancedMesh>();
  private animAttr = new Map<Species, THREE.InstancedBufferAttribute>();
  // Drive37 A02 bovine life channel: headYaw, earAlert, jaw, blink.
  private lifeAttr = new Map<Species, THREE.InstancedBufferAttribute>();
  // Drive38 A05 all-species life: aLifeB=(earL,earR,tailSway,breath)
  // aLifeC=(headYaw,headPitch,tailLift,headRoll), animalLife.ts poses.
  private lifeBAttr = new Map<Species, THREE.InstancedBufferAttribute>();
  private lifeCAttr = new Map<Species, THREE.InstancedBufferAttribute>();
  private fodder: THREE.InstancedMesh; private fodderAt: [number, number][] = [];
  private heightAt: (x: number, z: number) => number;
  private groundAt?: AnimalsOpts['groundAt'];
  private onKnockProp?: AnimalsOpts['onKnockProp'];
  private knockCd = new Map<string, number>(); // Drive68 prop re-knock gate
  private onSound?: AnimalsOpts['onSound']; private rng: () => number;
  private onHoofDust?: AnimalsOpts['onHoofDust'];
  private registry?: ColliderRegistry;
  private fodderTris = 0; now = 0; // Drive37 V04: hidden fodder is not submitted
  private trisPer = new Map<Species, number>(); // Drive57 w09 submitted-tris stats
  private bounds = new Map<Species, { r: number; cy: number; cxz: number }>(); // Drive57 w09 cull spheres
  constructor(opts: AnimalsOpts = {}) {
    this.heightAt = opts.heightAt ?? (() => 0); this.onSound = opts.onSound;
    this.onHoofDust = opts.onHoofDust;
    this.groundAt = opts.groundAt; this.onKnockProp = opts.onKnockProp;
    this.registry = opts.registry;
    let seed = opts.seed ?? 29009;
    this.rng = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (const sp of SPECIES) {
      const s = SPEC[sp], geo = geometry(sp);
      this.trisPer.set(sp, geo.attributes.position.count / 3);
      geo.computeBoundingSphere();
      const bs = geo.boundingSphere!;
      this.bounds.set(sp, { r: bs.radius, cy: bs.center.y,
        cxz: Math.hypot(bs.center.x, bs.center.z) });
      // Drive60 w06: Lambert -> theme hide PBR (hero cloth family:
      // env .10/rough .92/warm sheen/specular .24). Lambert had no
      // env/specular response, so stock read flat clay beside the
      // hero. Same draws/tris; coat shader chunks are compatible
      // (color_fragment/emissivemap_fragment/vColor/vViewPosition).
      const mat = themeMaterial('hide', { name: 'theme-hide-' + sp });
      mat.customProgramCacheKey = () => 'animals-' + sp; // S04: species shader differs
      const attr = new THREE.InstancedBufferAttribute(new Float32Array(s.n * 4), 4);
      attr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aAnim', attr); this.animAttr.set(sp, attr);
      const bovine = sp === 'buffalo' || sp === 'cow'; // Drive37 A02
      if (bovine) { const life = new THREE.InstancedBufferAttribute(
          new Float32Array(s.n * 4), 4);
        life.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute('aLife', life); this.lifeAttr.set(sp, life); }
      for (const [name, map] of [['aLifeB', this.lifeBAttr],
          ['aLifeC', this.lifeCAttr]] as const) { // Drive38 A05
        const at = new THREE.InstancedBufferAttribute(
          new Float32Array(s.n * 4), 4);
        at.setUsage(THREE.DynamicDrawUsage);
        geo.setAttribute(name, at); map.set(sp, at); }
      const coatAttr = new THREE.InstancedBufferAttribute(
        new Float32Array(s.n * 4), 4); // S04 variant/seed/patch/dust
      for (let i = 0; i < s.n; i++) { const c = coatFor(sp, i);
        coatAttr.setXYZW(i, c.variant, c.seed, c.patchAmt, c.dust); }
      geo.setAttribute('aCoat', coatAttr);
      const [py, pz] = geo.userData.neckPivot as number[];
      const lf = geo.userData.life as Record<string, number>; // A05
      const f3 = (v: number) => v.toFixed(3);
      mat.onBeforeCompile = sh => { sh.vertexShader =
        (sp === 'horse' ? HORSE_VERT_HEAD
        : 'attribute float aPart; attribute vec4 aAnim;\n'
        + (bovine ? 'attribute vec4 aLife;\n' : '')
        + 'attribute vec4 aLifeB; attribute vec4 aLifeC;\n' // A05
        + 'attribute float aTone; attribute vec4 aCoat;\n'
        + 'varying vec3 vCoatLocal; varying vec4 vCoat;\n'
        + 'varying float vCoatTone; varying float vCoatPart;\n'
        + 'varying vec3 vCoatTint;\n') + sh.vertexShader.replace(
        '#include <begin_vertex>', sp === 'horse' ? HORSE_VERT_BODY
        : `#include <begin_vertex>
        vCoatLocal = position; vCoat = aCoat; vCoatTone = aTone;
        vCoatPart = aPart;
        #ifdef USE_INSTANCING_COLOR
          vCoatTint = instanceColor;
        #else
          vCoatTint = vec3(1.);
        #endif
        float part = aPart;
        // Drive38 A05 breathing: ribcage weight peaks at the chest,
        // fades to rump/neck (udder/hump barely move); aLifeB.w is
        // the species-rate breath waveform, not a tail-phase sine.
        if (part < .5) {
          float bw = smoothstep(${f3(lf.chestZ - lf.chestSpan)},
              ${f3(lf.chestZ)}, transformed.z)
            * (1. - smoothstep(${f3(lf.chestZ)},
              ${f3(lf.chestZ + lf.chestSpan * .8)}, transformed.z));
          float brth = (aLifeB.w - .5) * 2.;
          transformed.x *= 1. + ${lf.breathAmp.toFixed(3)} * brth * bw;
          ${sp === 'buffalo' || sp === 'cow' // horse: A01 shader above
            ? `transformed.x += sin(aAnim.w * .21) * .018
            * max(0., transformed.y - ${by0(s)}); // Drive34 weight shift`
            : ''}
          transformed.y += brth * bw * ${lf.breathAmp.toFixed(3)}
            * max(0., transformed.y - ${f3(lf.bellyY)}) * .55; }
        ${sp === 'dog' || sp === 'goat' ? `
        // Drive37 A03 spine flex: at flee amp the back arches/extends
        // with the bound (dog) / pronk (goat); head counter-bobs.
        if (part < 1.5 || (part > 5.5 && part < 7.5) || part > 15.5) { // Drive49 head flexes with neck
          float flex = smoothstep(.44, .60, aAnim.z);
          // Drive66 sign: bound/pronk hind td cyc .25-.33, fore
          // .67-.75 — rear rises over hind stance, front over fore.
          transformed.y += -sin(aAnim.x) * flex * transformed.z * .16
            + ((part > .5 && part < 1.5) || part > 15.5 ? -sin(aAnim.x + 2.4) * flex * .035 : 0.); }` : ''}
        ${bovine ? `if (part > 7.5 && part < 8.5) // A02 blink (pre-head-rot)
          transformed.y = ${geo.userData.eyeY.toFixed(3)}
            + (transformed.y - ${geo.userData.eyeY.toFixed(3)})
            * (1. - .85 * aLife.w);` : ''}
        if (part > 6.5 && part < 7.5) { // A05 per-ear flick/droop/
          // prick about the ear base; part 7 = both ears (A03), side
          // by x sign (ear verts never cross x=0, measured in test).
          float sd = transformed.x < 0. ? -1. : 1.;
          float e = (sd < 0. ? aLifeB.x : aLifeB.y) * -sd;
          vec2 ep = vec2(transformed.x - sd * ${f3(lf.earX)},
            transformed.y - ${f3(lf.earY)});
          transformed.x = sd * ${f3(lf.earX)} + ep.x * cos(e) - ep.y * sin(e);
          transformed.y = ${f3(lf.earY)} + ep.x * sin(e) + ep.y * cos(e); }
        if ((part > .5 && part < 1.5) || (part > 6.5 && part < 7.5)
            || (part > 7.5 && part < 8.5) || part > 15.5) {
          ${bovine || sp === 'goat' || sp === 'dog' ? `// Drive45/49 head articulation: head/ears/eyes counter-
          // rotate about the poll by a fraction of the graze angle
          // before the neck rotation, so the face stays nearer
          // vertical (was one rigid neck+head plank, horns down).
          if (part > 6.5) {
            float ca = -aAnim.y * ${(s.graze * (bovine ? BOVINE_HEAD_COUNTER
              : SMALL_STOCK_HEAD_COUNTER[sp as 'goat' | 'dog'])).toFixed(3)};
            vec2 cp = vec2(transformed.y - ${geo.userData.headPivot[0].toFixed(3)},
              transformed.z - ${geo.userData.headPivot[1].toFixed(3)});
            transformed.y = ${geo.userData.headPivot[0].toFixed(3)}
              + cp.x * cos(ca) - cp.y * sin(ca);
            transformed.z = ${geo.userData.headPivot[1].toFixed(3)}
              + cp.x * sin(ca) + cp.y * cos(ca); }` : ''}
          float a = aAnim.y * ${s.graze.toFixed(2)} + aLifeC.y; // graze+A05 pitch
          vec2 p = vec2(transformed.y - ${py.toFixed(3)}, transformed.z - ${pz.toFixed(3)});
          transformed.y = ${py.toFixed(3)} + p.x * cos(a) - p.y * sin(a);
          transformed.z = ${pz.toFixed(3)} + p.x * sin(a) + p.y * cos(a);
          // Drive35 graze drop (cow/goat): neck stretches toward the
          // grass, scaled by pivot distance so the base stays attached.
          transformed.y -= aAnim.y * ${(s.grazeDrop ?? 0).toFixed(2)}
            * min(1., length(p) / .5);
          ${bovine ? `// A02 jaw lateral grind (muzzle only) + head yaw
          // about the neck pivot: graze sweep / look-at / ruminate.
          // Bovine yaw stays A02-owned (sign: + toward local -x);
          // A05 yaw below is horse/goat/dog only (+ toward +x).
          transformed.x += aLife.z * .022
            * clamp((transformed.z - ${pz.toFixed(3)} - .30) / .30, 0., 1.);
          vec2 hp = vec2(transformed.x, transformed.z - ${pz.toFixed(3)});
          transformed.x = hp.x * cos(aLife.x) - hp.y * sin(aLife.x);
          transformed.z = ${pz.toFixed(3)}
            + hp.x * sin(aLife.x) + hp.y * cos(aLife.x);`
          : `// A05 head yaw: idle scan saccades / look-at / graze
          // muzzle sweep (animalLife.ts), about the neck pivot.
          vec2 hp = vec2(transformed.x, transformed.z - ${pz.toFixed(3)});
          transformed.x = hp.x * cos(aLifeC.x) + hp.y * sin(aLifeC.x);
          transformed.z = ${pz.toFixed(3)}
            - hp.x * sin(aLifeC.x) + hp.y * cos(aLifeC.x);`}
          float rl = -aLifeC.w; // A05 head roll (dog curiosity tilt)
          vec2 rp = vec2(transformed.x, transformed.y - ${py.toFixed(3)});
          transformed.x = rp.x * cos(rl) - rp.y * sin(rl);
          transformed.y = ${py.toFixed(3)} + rp.x * sin(rl) + rp.y * cos(rl); }
        ${bovine ? `if (part > 6.5 && part < 7.5) {
          // A02 ear orientation: alert = up/out toward the threat,
          // ruminate/graze = drooped sideways. Ears move before the
          // head does in real stock; CPU eases aLife.y fast. (A05
          // per-ear flick rotation above composes with this.)
          transformed.y += aLife.y * .032;
          transformed.x += sign(transformed.x) * aLife.y * .028; }` : ''}
        ${bovine ? `if ((part > 1.5 && part < 5.5)
            || (part > 11.5 && part < 15.5)) {
          // A02 bovine leg: 4-beat lateral sequence, duty from amp,
          // stance hoof linear, swing fold (mirror of bovineLegPose).
          float li = part < 5.5 ? part - 2. : part - 12.;
          float frac = li < .5 ? .25 : li < 1.5 ? .75 : li < 2.5 ? 0. : .5;
          float lz = li < 1.5 ? ${(s.len * .34).toFixed(3)}
            : -${(s.len * .34).toFixed(3)};
          float hip = ${geo.userData.hipY.toFixed(3)};
          float rot = 0.; float fold = 0.; float stretch = 1.;
          if (aAnim.z < 0.) { // stamp: one foreleg lifts + folds
            if (li < .5) { rot = aAnim.z * sin(aAnim.x);
              fold = -4. * aAnim.z * max(0., cos(aAnim.x)); } }
          else if (aAnim.z > .001) {
            float amp = aAnim.z;
            float duty = clamp(1.04 - amp, .52, .64);
            float u = fract(aAnim.x / 6.2831853 - frac);
            float f;
            if (u < duty) f = 1. - 2. * u / duty;
            else { float t = (u - duty) / (1. - duty);
              f = -1. + 2. * smoothstep(0., 1., t);
              fold = clamp(amp * 1.25, 0., .70) * sin(3.14159265 * t); } // Drive64 fold floor removed (mirror quadrupedLegPose)
            rot = -asin(clamp(sin(amp) * f, -1., 1.));
            if (u < duty) stretch = min(1.12, 1. / cos(rot)); }
          if (part > 11.5) { // lower leg folds about knee/hock first:
            // fore cannon trails back, hind cannon tucks forward.
            float ky = ${geo.userData.kneeY.toFixed(3)};
            float kz = lz + (li < 1.5 ? .02 : -.03);
            float fd = li < 1.5 ? fold : -fold * .7;
            vec2 kp = vec2(transformed.y - ky, transformed.z - kz);
            transformed.y = ky + kp.x * cos(fd) - kp.y * sin(fd);
            transformed.z = kz + kp.x * sin(fd) + kp.y * cos(fd); }
          vec2 p = vec2(transformed.y - hip, transformed.z - lz);
          transformed.y = hip + p.x * cos(rot) - p.y * sin(rot);
          transformed.z = lz + p.x * sin(rot) + p.y * cos(rot);
          if (part > 11.5) // stance extension plants the hoof (above)
            transformed.y = hip + (transformed.y - hip) * stretch; }` : ''}
        if (!${bovine} && part > 1.5 && part < 5.5) {
          ${sp === 'dog' || sp === 'goat' ? `
          // Drive37 A03 + Drive42 w09: 4-beat lateral walk blends
          // to trot, then gallop pairs (dog) / pronk (goat) as amp
          // reaches flee (mirror: smallStockPhaseOffsets); cannon
          // folds at knee (front, hoof tucks back) / hock (hind,
          // hoof tucks forward) through swing, planted in stance.
          // No flee amp multiplier: x1.25 over-strode the gait law
          // sweep by 20% (hoof skate at exactly the fastest gait).
          float bound = smoothstep(.50, .62, aAnim.z); // Drive93 mirror boundBlend
          float trotB = smoothstep(.42, .50, aAnim.z);
          float ow = part < 2.5 ? .25 : part < 3.5 ? .75
            : part < 4.5 ? 0. : .5;
          float ot = (part == 2. || part == 5.) ? 0. : .5;
          float ob = ${sp === 'dog'
            ? 'part < 2.5 ? .42 : part < 3.5 ? .50 : part < 4.5 ? 0. : .08'
            : '0.'};
          // Drive44 w07 shared leg pose (mirror quadrupedLegPose +
          // gaitDuty): linear stance at duty .60 walk -> .30 bound,
          // replacing the sinusoid (duty .5, +-57% stance hoof
          // speed = skate). u=0 touchdown at cyc=off+.25 (Drive66:
          // was cyc=.75-off = diagonal-sequence walk, reversed bound).
          float off = mix(mix(ow, ot, trotB), ob, bound);
          float duty = clamp(1.168 - 1.4 * aAnim.z, .30, .60);
          float u = fract(aAnim.x / 6.28318 - off + .25); // Drive66 lateral sequence
          float f; float foldEnv = 0.;
          if (u < duty) f = 1. - 2. * u / duty;
          else { float t = (u - duty) / (1. - duty);
            f = -1. + 2. * smoothstep(0., 1., t);
            foldEnv = sin(3.14159 * t); }
          float a = -asin(clamp(sin(aAnim.z) * f, -1., 1.));
          float stretch = u < duty
            ? min(1.12, 1. / cos(a)) : 1.;` : `
          float ph = aAnim.x + ((part == 2. || part == 5.) ? 0. : 3.14159);
          float a = sin(ph) * aAnim.z;
          float foldEnv = 0.; float stretch = 1.;`}
          float hip = ${geo.userData.hipY.toFixed(3)};
          // Drive36 w07: pivot at the leg (z=+-.34len), not body centre
          // (was: front hoof sank ~16cm, rear floated ~20cm, buffalo walk)
          float lz = part < 3.5 ? ${(s.len * .34).toFixed(3)} : -${(s.len * .34).toFixed(3)};
          vec2 p = vec2(transformed.y - hip, transformed.z - lz);
          transformed.y = hip + p.x * cos(a) - p.y * sin(a);
          transformed.z = lz + p.x * sin(a) + p.y * cos(a);
          if (stretch > 1.) // stance extension plants the hoof
            transformed.y = hip + (transformed.y - hip) * stretch;
          ${sp === 'dog' || sp === 'goat' ? `
          float sw = foldEnv * foldEnv; // fold peaks mid-swing only
          float clr = .30 + .70 * bound; // w09 swingClearance mirror
          float kneeY = ${(s.leg * .52).toFixed(3)};
          float low = clamp((kneeY - transformed.y) / kneeY, 0., 1.);
          transformed.y += sw * low * low * ${(s.leg * .30).toFixed(3)}
            * clr * smoothstep(.02, .20, aAnim.z); // Drive64: was step() snap during amp envelope
          transformed.z += (part < 3.5 ? -1. : 1.) * sw * low
            * ${(s.leg * .22).toFixed(3)} * clr * smoothstep(.02, .20, aAnim.z);` : ''} }
        if (part > 5.5 && part < 6.5) { // A05 tail: spring sway with
          // progressive bend (base near-still, tip travels) + lift/
          // tuck about the tail base. Was rigid sin(aAnim.w) shear.
          float prog = clamp(length(vec2(transformed.y - ${f3(lf.tailY)},
            transformed.z - ${f3(lf.tailZ)})) / ${f3(lf.tailLen)}, 0., 1.);
          float bend = pow(prog, 1.25);
          transformed.x += aLifeB.z * bend * ${f3(lf.tailReach)};
          float lift = aLifeC.z * ${lf.tailLiftScale.toFixed(2)}
            * (.35 + .65 * bend);
          vec2 tp = vec2(transformed.y - ${f3(lf.tailY)},
            transformed.z - ${f3(lf.tailZ)});
          transformed.y = ${f3(lf.tailY)} + tp.x * cos(lift) - tp.y * sin(lift);
          transformed.z = ${f3(lf.tailZ)} + tp.x * sin(lift) + tp.y * cos(lift); }`);
        sh.fragmentShader = coatFragment(sp) + sh.fragmentShader
          .replace('#include <color_fragment>', coatColorChunk(sp))
          .replace('#include <emissivemap_fragment>', coatSheenChunk(sp)); };
      const mesh = new THREE.InstancedMesh(geo, mat, s.n);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      // Drive43 w05 P1-4: real shadow for the big stock only
      // (buffalo/cow/horse, 8 instances, +3 shadow-pass draws).
      // Depth material discards the part-9 contact disc (it would
      // cast a second offset ellipse) but does NOT replay the
      // vertex-shader gait/graze displacement — shadow is rest pose,
      // body mass correct, head/legs may differ while grazing/
      // walking. receiveShadow stays off (acne + shade collapse).
      mesh.castShadow = sp === 'buffalo' || sp === 'cow' || sp === 'horse';
      if (mesh.castShadow) {
        const depth = new THREE.MeshDepthMaterial(
          { depthPacking: THREE.RGBADepthPacking });
        depth.customProgramCacheKey = () => 'animals-depth';
        depth.onBeforeCompile = sh => {
          sh.vertexShader = 'attribute float aPart; varying float vPart;\n'
            + sh.vertexShader.replace('#include <begin_vertex>',
              '#include <begin_vertex>\n vPart = aPart;');
          sh.fragmentShader = 'varying float vPart;\n'
            + sh.fragmentShader.replace(
              '#include <clipping_planes_fragment>',
              '#include <clipping_planes_fragment>\n'
              + ' if (vPart > 8.5 && vPart < 9.5) discard;'); };
        mesh.customDepthMaterial = depth; }
      mesh.receiveShadow = false; mesh.name = `animals-${sp}`;
      const tint = new THREE.Color();
      for (let i = 0; i < s.n; i++) { const v = .94 + this.rng() * .12; // S04: palette carries variation, tint only shades (same rng calls)
        mesh.setColorAt(i, tint.setRGB(v, v * (.96 + this.rng() * .06), v * .94)); }
      this.meshes.set(sp, mesh); this.group.add(mesh);
      const homes = opts.homes?.[sp] ?? s.homes;
      for (let i = 0; i < s.n; i++) { const home = homes[i % homes.length];
        this.animals.push({ sp, idx: i, id: `${sp}-${i}`,
          x: home[0] + (this.rng() - .5) * 3, z: home[1] + (this.rng() - .5) * 3,
          yaw: this.rng() * Math.PI * 2, state: sp === 'dog' ? 'idle' : 'graze',
          t: 2 + this.rng() * 6, phase: this.rng() * 6.28, graze: sp === 'dog' ? 0 : 1,
          tx: home[0], tz: home[1], home, hitCd: 0, seed: this.rng() * 100,
          vocalT: 8 + this.rng() * 30, tail: this.rng() * 6.28, vx: 0, vz: 0, verbCd: 0,
          streak: 0, streakT: 0, hornCd: 0, hornStreak: 0, hornStreakT: 0,
          followT: 0,
          px: 0, pz: 0, spd: 0,
          curSpd: 0, dvx: 0, dvz: 0, headYaw: 0, ear: 0,
          blinkT: 1 + (i * 1.37) % 4, blink: 0,
          ridden: false, rideSpd: 0, ridePhase: 0,
          rideY: 0, rideVy: 0, rideAirT: 0, rideJumpCd: 0, rideJumpBuf: 0,
          rideSteer: 0, rideLandT: 0, rideJumpVy0: 0,
          life: new AnimalLife(sp,
            (i + 1) * 7919 + SPECIES.indexOf(sp) * 104729),
          prevYaw: 0, yawRateSm: 0, crush: null, gaitAmp: 0 }); } }
    for (const a of this.animals) { a.prevYaw = a.yaw; this.writeLife(a); }
    const fgeo = grassBundleGeometry();
    this.fodderTris = (fgeo.attributes.position.count / 3) * 5;
    this.fodder = new THREE.InstancedMesh(fgeo,
      themeMaterial('fodder', { name: 'theme-fodder' }), 5); // w06
    this.fodder.frustumCulled = false; this.fodder.name = 'fodder-bundles';
    this.fodder.count = 0; this.fodder.visible = false; this.group.add(this.fodder); // Drive30 w02: no draw at count 0
    { // w03: spawn jitter must not birth a cow in a wall; Drive32 keep-out runs registry-free
      for (const a of this.animals) this.resolveStatic(a);
      if (this.registry) for (const a of this.animals) this.registry.register(this.colliderInput(a));
    }
    this.writeMatrices();
  }
  // Drive37 V04: report submitted work, not allocated work — fodder is
  // count=0/visible=false until dropFodder, so it is 0 draws / 0 tris at
  // spawn (was: phantom +1 draw / +1,220 tris in every budget reading).
  stats() { const fodderOn = this.fodder.visible && this.fodder.count > 0;
    // Drive57 w09: submitted work after cull() compaction — species
    // pools count only their live prefix (full pool before any cull,
    // so headless readings are unchanged: 5 draws / 17,258 tris).
    let draws = fodderOn ? 1 : 0, tris = fodderOn ? this.fodderTris : 0;
    for (const [sp, mesh] of this.meshes) {
      if (mesh.visible && mesh.count > 0) draws++;
      tris += (this.trisPer.get(sp) ?? 0) * mesh.count;
    }
    return { draws,
    tris: Math.round(tris),
    animals: this.animals.length,
    grazing: this.animals.filter(a => a.state === 'graze' || a.state === 'eat').length,
    fleeing: this.animals.filter(a => a.state === 'flee').length,
    dodging: this.animals.filter(a => a.state === 'dodge').length }; }
  snapshot() { return this.animals.map(a => ({ id: a.id, sp: a.sp, x: a.x, z: a.z,
    state: a.state, graze: a.graze, yaw: a.yaw, pinned: !!a.pinned,
    coat: coatFor(a.sp, a.idx).name,
    vx: a.vx, vz: a.vz, streak: a.streak, spd: a.spd,
    headYaw: a.headYaw, curSpd: a.curSpd, gaitAmp: a.gaitAmp, // Drive64 probe
    ridden: !!a.ridden, rideSpd: a.rideSpd, ridePhase: a.ridePhase,
    rideY: a.rideY, rideAirT: a.rideAirT,
    crushTier: a.crush?.tier ?? null, crushPhase: a.crush?.phase ?? null,
    life: { ...a.life.pose } })); } // Drive38 A05 pose probe
  /** Drive67 lane09: crop-disturbance feed — fills caller-owned
   *  slots in place (snapshot() allocates a map + life spread per
   *  animal, too much for a per-frame crop check), returns count.
   *  kind maps species to cropSway's ambient profiles; the ridden
   *  horse is flagged so main skips it (player actor covers it). */
  cropActors(out: { x: number; z: number; spd: number;
      kind: 'horse' | 'stock' | 'small'; ridden: boolean }[]): number {
    const n = Math.min(out.length, this.animals.length);
    for (let i = 0; i < n; i++) {
      const a = this.animals[i], o = out[i];
      o.x = a.x; o.z = a.z; o.spd = a.curSpd; o.ridden = !!a.ridden;
      o.kind = a.sp === 'horse' ? 'horse'
        : a.sp === 'goat' || a.sp === 'dog' ? 'small' : 'stock';
    }
    return n;
  }
  /** Drive95: GLB skin feed — fills caller-owned slots in place
   *  (snapshot() allocates; this runs per frame). y is ground +
   *  ride jump height; clip body-bob lives in the GLB clips, so
   *  the procedural bob is not added. roll = crush side-fall. */
  skinFeed(out: SkinSlot[]): number {
    const n = Math.min(out.length, this.animals.length);
    for (let i = 0; i < n; i++) {
      const a = this.animals[i], o = out[i];
      o.id = a.id; o.sp = a.sp; o.x = a.x; o.z = a.z; o.yaw = a.yaw;
      o.y = this.heightAt(a.x, a.z)
        + (a.sp === 'horse' && a.ridden ? a.rideY : 0);
      o.spd = a.ridden ? Math.abs(a.rideSpd) : a.curSpd;
      o.state = a.state; o.ridden = !!a.ridden;
      o.airborne = a.sp === 'horse' && !!a.ridden && a.rideAirT > 0;
      o.phase = a.phase; o.seed = a.seed;
      o.roll = a.crush ? crushPose(a.crush).pitch * .92 : 0;
    }
    return n;
  }
  /** Drive95: hide the procedural clay mesh for species whose
   *  GLB skin loaded (called by animalSkins on load success;
   *  on load failure the clay stays — never an invisible animal).
   *  Sim/colliders/ride law are untouched either way. */
  setSkinSpecies(sp: Species, on: boolean): void {
    const mesh = this.meshes.get(sp); if (mesh) mesh.visible = !on;
  }
  private writeLife(a: Animal): void {
    const o = a.life.pose;
    this.lifeBAttr.get(a.sp)!.setXYZW(a.idx, o.earL, o.earR,
      o.tailSway, o.breath);
    this.lifeCAttr.get(a.sp)!.setXYZW(a.idx, o.headYaw, o.headPitch,
      o.tailLift, o.headRoll); }
  /** Drive30 w01: pin one animal at an authored spot (opening
   *  buffalo). Pinned = graze/look in place, never wanders/flees/
   *  walks to fodder; hitTest immovable numbers unchanged. */
  stage(id: string, x: number, z: number, yaw: number): boolean {
    // Drive64 lane19: staging boundary — a non-finite pose would
    // poison the animal + its collider sync every frame after.
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(yaw))
      return false;
    const a = this.animals.find(q => q.id === id); if (!a) return false;
    a.x = x; a.z = z; a.yaw = yaw; a.tx = x; a.tz = z;
    a.home = [x, z]; a.pinned = true;
    a.state = 'graze'; a.graze = 1; a.t = 6;
    this.syncColliders(); // integrator: capsule follows staged pose
    this.writeMatrices(); return true; }
  /** Release a staged animal back to normal wander from where it stands. */
  release(id: string): boolean {
    const a = this.animals.find(q => q.id === id); if (!a?.pinned) return false;
    a.pinned = false;
    // w03: wander centre must not sit in the door corridor, or the
    // released buffalo drifts back onto the threshold (see DOOR_PATH).
    a.home = doorGuarded(a.sp) ? pushOutOfDoorPath(a.x, a.z, 3.4) : [a.x, a.z];
    a.t = Math.min(a.t, 2); return true; }
  /** Drive58 w02: nearest mountable horse within E range of (x,z),
   *  capsule-surface distance. Null = no prompt, no mount. */
  nearestHorse(x: number, z: number) {
    let best: Animal | null = null, bd: number = HORSE_RIDE.mountRange;
    for (const a of this.animals) {
      // Drive67 lane03: no mounting a bolting horse (mount zeroed
      // a 6.5 m/s flee mid-stride); prompt returns when it settles.
      if (a.sp !== 'horse' || a.ridden || a.spd > 2.2) continue;
      const d = horseSurfaceDist(x, z, a.x, a.z, a.yaw,
        SPEC.horse.capHalf, SPEC.horse.capR);
      if (d < bd) { bd = d; best = a; } }
    return best ? { id: best.id, x: best.x, z: best.z, yaw: best.yaw,
      dist: bd } : null; }
  /** Mount the nearest horse in range. Unpins a staged horse (the
   *  opening horse is rideable once the parcel gate allows), kills
   *  graze/dodge state, zeroes velocity: the rider owns it now. */
  mountHorse(x: number, z: number) {
    const near = this.nearestHorse(x, z); if (!near) return null;
    const a = this.animals.find(q => q.id === near.id)!;
    a.ridden = true; a.pinned = false; a.state = 'idle'; a.t = 999;
    a.ridePhase = a.phase; // Drive66: rider bob on the leg phase
    a.graze = 0; a.vx = 0; a.vz = 0; a.dvx = 0; a.dvz = 0;
    a.spd = 0; a.curSpd = 0; a.rideSpd = 0; a.home = [a.x, a.z];
    a.rideY = 0; a.rideVy = 0; a.rideAirT = 0; a.rideJumpCd = 0;
    a.rideJumpBuf = 0; a.rideSteer = 0; a.rideLandT = 0;
    a.rideJumpVy0 = 0;
    a.life.alert(.5);
    this.onSound?.('horse-snort', a.x, a.z, a.id);
    this.syncColliders(); this.writeMatrices();
    return { id: a.id, x: a.x, z: a.z, yaw: a.yaw }; }
  /** Dismount: horse stays where left, AI resumes from there. */
  dismountHorse(id: string) {
    const a = this.animals.find(q => q.id === id && q.ridden);
    if (!a) return null;
    // Drive67 lane03: refuse at canter/gallop/airborne (main.ts
    // pre-checks for the refusal line; this is the hard guard).
    if (!canDismount(a.rideSpd, a.rideAirT)) return null;
    a.ridden = false; a.state = 'idle'; a.t = 3; a.rideSpd = 0;
    a.rideY = 0; a.rideVy = 0; a.rideAirT = 0; a.rideJumpCd = 0;
    a.rideJumpBuf = 0; a.rideSteer = 0; a.rideLandT = 0;
    a.rideJumpVy0 = 0;
    a.spd = 0; a.curSpd = 0; a.vx = 0; a.vz = 0; a.dvx = 0; a.dvz = 0;
    a.home = doorGuarded(a.sp) ? pushOutOfDoorPath(a.x, a.z, 3.4)
      : [a.x, a.z];
    this.syncColliders(); this.writeMatrices();
    return { id: a.id, x: a.x, z: a.z, yaw: a.yaw }; }
  /** Drive58 w02: one fixed ride substep (main.ts calls at 60 Hz
   *  beside stepFoot, so rider/horse/camera stay in lockstep).
   *  px/pz snapshot BEFORE the move: step() derives gait speed from
   *  displacement, which is what animates the legs (horseGait). */
  rideStep(id: string, dt: number, input: RideInput) {
    const a = this.animals.find(q => q.id === id && q.ridden);
    if (!a) return null;
    for (const [k, v] of this.knockCd) {
      if (v - dt <= 0) this.knockCd.delete(k);
      else this.knockCd.set(k, v - dt); }
    a.px = a.x; a.pz = a.z;
    const wasAir = a.rideAirT > 0;
    // Drive67 lane03: sample the ground the hooves are on + grade
    // along heading (heightAt +-2 m), unless caller supplied it.
    if (!input.ground && this.groundAt) {
      const fx0 = Math.sin(a.yaw), fz0 = Math.cos(a.yaw);
      input = { ...input, ground: { ...this.groundAt(a.x, a.z),
        grade: (this.heightAt(a.x + fx0 * 2, a.z + fz0 * 2)
          - this.heightAt(a.x - fx0 * 2, a.z - fz0 * 2)) / 4 } };
    }
    const next = stepHorseRide({ x: a.x, z: a.z, yaw: a.yaw,
      speed: a.rideSpd, phase: a.ridePhase, y: a.rideY, vy: a.rideVy,
      airT: a.rideAirT, jumpCd: a.rideJumpCd,
      jumpBuf: a.rideJumpBuf, steerSm: a.rideSteer,
      landT: a.rideLandT, jumpVy0: a.rideJumpVy0 }, dt, input);
    a.x = next.x; a.z = next.z; a.yaw = next.yaw;
    a.rideSpd = next.speed; a.ridePhase = next.phase;
    a.rideY = next.y ?? 0; a.rideVy = next.vy ?? 0;
    a.rideAirT = next.airT ?? 0; a.rideJumpCd = next.jumpCd ?? 0;
    a.rideJumpBuf = next.jumpBuf ?? 0;
    a.rideSteer = next.steerSm ?? 0; a.rideLandT = next.landT ?? 0;
    a.rideJumpVy0 = next.jumpVy0 ?? 0;
    if (wasAir && a.rideAirT <= 0)
      this.onSound?.('step-horse', a.x, a.z, a.id); // landing thud
    a.spd = Math.abs(next.speed); a.curSpd = a.spd;
    a.vx = Math.sin(a.yaw) * next.speed;
    a.vz = Math.cos(a.yaw) * next.speed;
    a.state = 'idle'; a.graze = Math.max(0, a.graze - dt * 2);
    const preX = a.x, preZ = a.z;
    // Drive66 lane02 herd contact, capsule-vs-capsule, BEFORE the
    // static resolve (which now skips animal capsules for the
    // ridden horse: this law owns the herd). Was Drive64 lane07
    // 3-station circles: head-on gallop pinned dead against a
    // cow/buffalo with no hit event, flank contact slid around
    // the body and exited still at 60 km/h, victim a statue.
    // Now: victim yields a mass share capped to a flesh shift
    // (immovable stock barely moves once contact is established,
    // so no snowplow), horse yields the rest, contact entry
    // scrubs speed by herdScrubFrac and crushes/startles the
    // victim like hitTest; sustained head-on contact caps speed
    // so throttle cannot grind-rebuild against the body.
    // Airborne with tuck clearing the withers = jumped it.
    let herdHit: { id: string; sp: Species; tier: CrushTier;
      shor: number; izzat: number; thud: number; line: string;
      closing: number } | null = null;
    { const hs = SPEC.horse, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
      for (const o of this.animals) {
        if (o === a) continue;
        const os = SPEC[o.sp];
        if (a.rideAirT > 0
            && a.rideY + HORSE_RIDE.jumpTuck >= os.h + .05) continue;
        const hit = capsuleContact(a.x, a.z, a.yaw, hs.capHalf, hs.capR,
          o.x, o.z, o.yaw, os.capHalf, os.capR);
        if (!hit) continue;
        const closing = -(fx * a.rideSpd * hit.nx
          + fz * a.rideSpd * hit.nz);
        const entry = closing > .4 && o.hitCd <= 0;
        const share = o.pinned ? 0 : o.crush ? .15
          : hs.mass / (hs.mass + os.mass);
        const oCap = entry ? os.dodgeSpd * dt * 2
          : os.flee > 0 && !o.crush ? os.dodgeSpd * dt : 0;
        const oMove = Math.min(hit.pen * share, oCap);
        o.x -= hit.nx * oMove; o.z -= hit.nz * oMove;
        a.x += hit.nx * (hit.pen - oMove);
        a.z += hit.nz * (hit.pen - oMove);
        if (!entry) {
          if (closing > .05 && os.flee > 0 && !o.pinned && !o.crush
              && o.state !== 'flee' && o.state !== 'dodge') {
            o.state = 'flee'; o.t = 1.2;
            o.tx = o.x - hit.nx * 8; o.tz = o.z - hit.nz * 8; }
          // Sustained contact: forward speed into the body is
          // spent, proportional to head-on-ness (glancing brush
          // keeps most of it, broadside wall stops the grind).
          const headOn = Math.max(0, -(fx * hit.nx + fz * hit.nz));
          if (a.rideSpd > 0)
            a.rideSpd *= 1 - .5 * headOn * headOn;
          continue; }
        o.hitCd = 1.2; o.life.alert(1);
        const glancing = closing < .45 * Math.abs(a.rideSpd);
        const imp = crushImpact({ vehVx: fx * a.rideSpd,
          vehVz: fz * a.rideSpd, vehMass: 555,
          victimVx: o.vx, victimVz: o.vz, victimMass: os.mass,
          nx: -hit.nx, nz: -hit.nz, brace: BRACE[o.sp], glancing });
        const tier = imp?.tier ?? 'nudge';
        a.rideSpd *= 1 - herdScrubFrac(os.mass, BRACE[o.sp],
          closing, glancing);
        if (imp && !o.pinned && tier !== 'nudge') {
          const side = Math.floor(o.seed) % 2 ? 1 : -1;
          o.crush = startCrush(imp, 1, side);
          if (tier === 'stagger') { o.crush.phase = 'down';
            o.crush.downFor = imp.staggerFor; o.crush.getUpFor = .05; }
          o.vx = imp.victimVx; o.vz = imp.victimVz;
          o.dvx = o.vx; o.dvz = o.vz;
          o.state = 'down'; o.t = imp.downFor + imp.getUpFor + 1;
        } else if (os.flee > 0 && !o.pinned) {
          o.state = 'flee'; o.t = 2;
          o.tx = o.x - hit.nx * 16; o.tz = o.z - hit.nz * 16;
        } else { o.state = 'look'; o.t = 3; }
        this.onSound?.(o.sp === 'dog' ? 'dog-yelp' : VOICE[o.sp],
          o.x, o.z, o.id);
        if (!herdHit) herdHit = { id: o.id, sp: o.sp, tier,
          shor: Math.round((os.shorHit
            + Math.min(6, Math.abs(a.rideSpd) * .5))
            * (glancing ? .5 : 1)),
          izzat: os.izzatHit, thud: imp?.thud ?? .1, closing,
          line: glancing ? `${NAME[o.sp]} hat-te hat-te ghode se takra gayi!`
            : tier === 'severe' || tier === 'knockdown'
              ? `Arre! Ghoda ${NAME[o.sp]} se takra gaya — woh gir gayi!`
              : `Ghoda ${NAME[o.sp]} se takra gaya — sambhal ke!` };
      }
      a.spd = Math.abs(a.rideSpd); a.curSpd = a.spd;
      a.vx = fx * a.rideSpd; a.vz = fz * a.rideSpd; }
    let fenceClipNow = false; // Drive68 lane03
    this.resolveStatic(a); // walls stop the horse, not just rider
    // Drive63 lane05: if the resolve ate the forward displacement
    // (wall pin / landing astride a fence), scrub rideSpd toward
    // what the body actually did — HUD speed stays honest and the
    // horse can be backed/turned out instead of grinding at 60.
    { const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
      const intended = (preX - a.px) * fx + (preZ - a.pz) * fz;
      const actual = (a.x - a.px) * fx + (a.z - a.pz) * fz;
      if (intended > .001) {
        // Drive68 lane03: airborne resolve ate the arc = clipped
        // a too-tall fence/bund. Once per jump (was silent pin).
        if (a.rideAirT > 0 && actual / intended < .7
            && Math.abs(a.rideSpd) > 2 && !a.rideClip) {
          a.rideClip = true; fenceClipNow = true; }
        a.rideSpd = rideImpactScrub(a.rideSpd, actual / intended,
          dt, a.rideAirT > 0);
        a.spd = Math.abs(a.rideSpd); a.curSpd = a.spd;
        a.vx = fx * a.rideSpd; a.vz = fz * a.rideSpd; } }
    this.syncColliders();
    const airFrac = jumpAirFrac(a.rideAirT, a.rideJumpVy0);
    const fenceClip = fenceClipNow;
    if (a.rideAirT <= 0) a.rideClip = false;
    return { id: a.id, x: a.x, z: a.z, yaw: a.yaw,
      // Drive68 lane03 ride events for dust/thump/teach lines.
      tookOff: !wasAir && a.rideAirT > 0,
      landed: wasAir && a.rideAirT <= 0,
      jumpRefused: next.jumpRefused ?? null, fenceClip,
      speed: a.rideSpd, phase: a.ridePhase, y: a.rideY,
      // Drive70 lane02: saddle bob at the rider's phase, so main
      // seats the rider/feet/hands on the moving tack instead of
      // an independent sine (feet +-7.5 cm vs stirrup at 60).
      bodyBob: horseBodyBob(Math.abs(a.rideSpd), a.ridePhase,
        a.life.pose.breath),
      vy: a.rideVy, airT: a.rideAirT, airFrac, herdHit,
      groundCap: horseGroundCap(input.ground),
      landFrac: a.rideLandT > 0
        ? 1 - a.rideLandT / LAND_RECOVER : -1,
      pitch: jumpPitch(a.rideVy, a.rideAirT > 0,
        a.rideAirT, a.rideLandT) }; }
  /** Drive71 lane03 residual: barrel bob at the RENDERED phase
   *  (a.phase after step(), exact writeMatrices inputs). Main
   *  translates hero group by (this - bodyBobUsed) after step()
   *  to close divergence frames (air crawl, herd scrub, 144Hz
   *  no-substep frames where ridePose is stale). */
  rideBodyBobNow(id: string): number | null {
    const a = this.animals.find(q => q.id === id && q.ridden);
    return a ? horseBodyBob(a.spd, a.phase, a.life.pose.breath)
      : null; }
  /** Look up at the player (opening beat / approach). Pinned-safe. */
  notice(id: string): boolean {
    const a = this.animals.find(q => q.id === id); if (!a) return false;
    if (a.state === 'graze' || a.state === 'eat' || a.state === 'idle') {
      a.state = 'look'; a.t = 3; a.life.alert(.65); // A05 ears/head up
      if (a.sp === 'buffalo') this.onSound?.('buffalo-snort', a.x, a.z, a.id); }
    return true; }
  colliders() { return this.animals.map(a => ({ id: a.id, x: a.x, z: a.z,
    r: SPEC[a.sp].r, profile: SPEC[a.sp].profile, yaw: a.yaw,
    capHalf: SPEC[a.sp].capHalf, capR: SPEC[a.sp].capR })); }
  private colliderInput(a: Animal) {
    const s = SPEC[a.sp], fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
    return { id: `animal:${a.id}`, x: a.x, z: a.z, y0: 0, y1: s.h,
      cls: (s.flee > 0 ? 'pushable' : 'hard') as 'pushable' | 'hard',
      material: 'flesh', entity: a.id, role: 'animal', vehiclePushable: true,
      shape: { kind: 'capsule2d' as const,
        ax: -fx * s.capHalf, az: -fz * s.capHalf,
        bx: fx * s.capHalf, bz: fz * s.capHalf, r: s.capR } };
  }
  private resolveStatic(a: Animal): void {
    if (a.pinned) return; // integrator: staged spot is authored
    // Drive32: no animal inside the Dakghar. Dog home was inside the
    // room and dogs trot after the hero through the door, ending
    // pinned against/on the counter run. Birth-inside (jitter) or
    // separation pushes land here: exit south to the apron.
    if (insideDakghar(a.x, a.z)) { a.x = Math.max(-19.5, Math.min(-16.5, a.x));
      a.z = 48.55; a.tx = a.x; a.tz = 50.5; if (a.state === 'walk') a.state = 'idle'; }
    // Drive74: same law for the haveli hall. It had neither half:
    // cow homes were inside (cow-0/1 lived indoors, Drive73 frame
    // 01) and anything following the hero through the 1.76m darwaza
    // stayed in — wall resolve cannot eject an animal standing in
    // open hall. Exit south through the darwaza column to the
    // veranda (z42.55, between columns x-3.25/-0.75), target the
    // chabutra. Pinned staged poses exempt above, as Dakghar.
    // Ridden horse exempt: the player chose to ride through the
    // darwaza (walls still block in the real registry); ejecting
    // horse+rider to the veranda mid-gallop is a pop, and it broke
    // horseRide's fence-clip route through the hall footprint.
    if (insideHaveli(a.x, a.z) && !a.ridden) { a.x = Math.max(-2.9, Math.min(-1.1, a.x));
      a.z = 42.55; a.tx = a.x; a.tz = 44.5; if (a.state === 'walk') a.state = 'idle'; }
    if (!this.registry) return;
    const s = SPEC[a.sp];
    for (let pass = 0; pass < 2; pass++)
      // Drive64 lane07: query widened for the ridden horse — animal
      // capsule centres sit ~2.4m away at contact, outside the
      // own-body query radius, so the herd never even candidate-
      // tested. One horse, cheap.
      for (const c of this.registry.query(a.x, a.z,
          s.capHalf + s.capR + (a.ridden ? 1.2 : 0))) {
        if (c.shape.kind === 'heightfield') continue;
        // Drive66 lane02: animal capsules skipped here for
        // everyone again — rideStep's capsule-vs-capsule herd
        // law owns ridden-horse-vs-herd (Drive64 lane07 station
        // circles pinned/slid with no hit event); AI herd
        // behaviour unchanged.
        if (c.role === 'animal') continue;
        // Drive68 lane03: cones/crates/sacks are NOT walls for a
        // 555 kg horse+rider (Ratin: road objects must not act as
        // walls; vehicles already knock them). Was: pushable =
        // solid here, so a gallop pinned/scrubbed on a traffic
        // cone while main's knock never got a chance. Knock once
        // per contact (cd), pass through; jumped-over props
        // (tuck clears the top) are not knocked. AI animals keep
        // the old solid read (they walk around props).
        if (a.ridden && (c.cls === 'pushable' || c.knockable)) {
          if (Math.abs(a.rideSpd) > .4 && !this.knockCd.has(c.id)
              && !(a.rideAirT > 0
                && a.rideY + HORSE_RIDE.jumpTuck >= c.y1)) {
            const fx2 = Math.sin(a.yaw), fz2 = Math.cos(a.yaw);
            for (const off of [-s.capHalf, 0, s.capHalf]) {
              if (!circleContact(c, a.x + fx2 * off,
                  a.z + fz2 * off, s.capR)) continue;
              this.knockCd.set(c.id, .8);
              this.onKnockProp?.(c.id, fx2 * a.rideSpd,
                fz2 * a.rideSpd, a.x + fx2 * off, a.z + fz2 * off);
              break; } }
          continue; }
        if (c.cls !== 'hard' && c.cls !== 'pushable' && c.cls !== 'climbable') continue;
        const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
        let best: { nx: number; nz: number; pen: number } | null = null;
        for (const off of [-s.capHalf, 0, s.capHalf]) {
          // Drive60 w03 + Drive63 lane05 per-end bascule: airborne
          // ridden horse clears fences/bunds station by station
          // (forehand lifted rising, hindquarters falling); houses
          // (top > jumpClearMax) still block every station.
          if (a.ridden && canClearFence(c.y1, a.rideY,
              a.rideAirT > 0, off, a.rideVy)) continue;
          const hit = circleContact(c, a.x + fx * off, a.z + fz * off, s.capR);
          if (hit && (!best || hit.pen > best.pen)) best = hit;
        }
        if (best) { a.x += best.nx * best.pen; a.z += best.nz * best.pen; }
      }
  }
  private syncColliders(): void {
    if (!this.registry) return;
    for (const a of this.animals)
      this.registry.update(`animal:${a.id}`, this.colliderInput(a));
  }
  dispose(): void {
    if (this.registry) for (const a of this.animals)
      this.registry.remove(`animal:${a.id}`);
  }
  /** Carrier drops fodder: nearby grazers walk to it and eat (head down). */
  dropFodder(x: number, z: number): number {
    if (this.fodderAt.length >= 5) this.fodderAt.shift();
    this.fodderAt.push([x, z]); this.fodder.count = this.fodderAt.length; this.fodder.visible = true;
    const m = new THREE.Matrix4();
    this.fodderAt.forEach(([fx, fz], i) => { m.makeRotationY(i * 1.7);
      m.setPosition(fx, this.heightAt(fx, fz), fz); this.fodder.setMatrixAt(i, m); });
    this.fodder.instanceMatrix.needsUpdate = true;
    let called = 0;
    for (const a of this.animals) if (a.sp !== 'dog' && !a.pinned && !a.ridden &&
      Math.hypot(a.x - x, a.z - z) < 22 && a.state !== 'flee') {
      a.state = 'walk'; a.tx = x + (this.rng() - .5) * 2.4;
      a.tz = z + (this.rng() - .5) * 2.4;
      if (doorGuarded(a.sp)) [a.tx, a.tz] = pushOutOfDoorPath(a.tx, a.tz, 2.6);
      a.t = 14; called++; }
    return called; }
  /** w16: lateral dodge burst away from an approach line. Side =
   *  whichever side of the line the animal already stands (seed
   *  tiebreak dead-ahead); slight forward bias so it never dodges
   *  back into the vehicle. Returns false if pinned/already moving. */
  private startDodge(a: Animal, px: number, pz: number,
      dirx: number, dirz: number): boolean {
    if (a.pinned || a.ridden || a.state === 'dodge' || a.state === 'flee') return false;
    const s = SPEC[a.sp];
    const relx = a.x - px, relz = a.z - pz;
    const lat = relx * dirz - relz * dirx; // signed side of approach line
    const side = Math.abs(lat) > .15 ? Math.sign(lat)
      : (Math.floor(a.seed) % 2 ? 1 : -1);
    const perpx = dirz * side, perpz = -dirx * side;
    a.dvx = (perpx + dirx * .25) * s.dodgeSpd;
    a.dvz = (perpz + dirz * .25) * s.dodgeSpd;
    // A02 bovine / A01 horse (480kg) start at 30% burst and
    // accelerate to it in step(); Drive67 goat/dog start at 70/35%
    // (was instant full dart velocity in one frame).
    const k0 = a.sp === 'goat' ? .7 : a.sp === 'dog' ? .35 : a.sp === 'horse' ? .5 : .3;
    a.vx = a.dvx * k0; a.vz = a.dvz * k0;
    a.state = 'dodge'; a.t = a.sp === 'cow' || a.sp === 'buffalo' ? .95
      : a.sp === 'horse' ? .75 : a.sp === 'goat' ? .65 : .55; // A01 + Drive67 goat ramp needs the longer burst to clear
    a.life.alert(.9); // Drive38 A05 startle: ears prick, breath catch
    a.tx = a.x + perpx * (s.capR + 2.4); a.tz = a.z + perpz * (s.capR + 2.4);
    return true; }
  /** w16 scold ("Hat! Hat!"): voice shoo, the kind way to clear the
   *  road. Dog/goat bolt, horse sidesteps, cow ambles aside (+izzat
   *  once), buffalo only yields to persistence (2nd scold). Repeat
   *  inside verbCd = stubborn ear-flick, no spam-clearing. Nearest
   *  animal in a 9m facing cone; null = nobody to scold. */
  /** Drive94 herd alarm (see alarmReaction): bystanders react to
   *  a shove/vehicle hit on a herd-mate. Small stock bolts away
   *  from the incident (hornCd habituation gate reused so alarm
   *  cannot chain-herd them), big stock/horse head-up only.
   *  Never interrupts dodge/flee/down/crush/pinned/ridden, never
   *  steals a walking animal's route for a mere look. */
  private alarmHerd(victim: Animal, severity: number): void {
    for (const a of this.animals) {
      if (a === victim || a.ridden || a.pinned || a.crush
          || a.state === 'dodge' || a.state === 'flee'
          || a.state === 'down') continue;
      const d = Math.hypot(a.x - victim.x, a.z - victim.z);
      const r = alarmReaction(a.sp, d, severity);
      if (r === 'flee' && a.hornCd <= 0) {
        const dir = alarmFleeDir(a.x, a.z, victim.x, victim.z, a.seed);
        a.state = 'flee'; a.t = 1.4; a.life.alert(1);
        a.hornCd = Math.max(a.hornCd, 3);
        a.tx = a.x + dir.dx * 9; a.tz = a.z + dir.dz * 9;
        if (doorGuarded(a.sp))
          [a.tx, a.tz] = pushOutOfDoorPath(a.tx, a.tz, 2.6);
      } else if (r !== 'none'
          && (a.state === 'graze' || a.state === 'eat'
            || a.state === 'idle')) {
        a.state = 'look'; a.t = Math.max(a.t, 1.8);
        a.life.alert(.8); } } }
  scold(x: number, z: number, heading: number): VerbOutcome | null {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    let best: Animal | null = null, bd = 9;
    for (const a of this.animals) { if (a.ridden) continue;
      const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz);
      if (d < bd && (d < 2 || (dx * fx + dz * fz) / (d || 1) > .35)) {
        bd = d; best = a; } }
    if (!best) return null;
    const a = best, out = (moved: boolean, stubborn: boolean, shor: number,
      izzat: number, sound: string, line: string): VerbOutcome =>
      ({ id: a.id, sp: a.sp, verb: 'scold', moved, stubborn, shor, izzat,
        sound, line, witness: 'none', playerDvx: 0, playerDvz: 0 });
    if (a.verbCd > 0 || a.pinned) { a.life.alert(.5); // stubborn ear-flick
      if (a.state === 'graze') { a.state = 'look'; a.t = 1.4; }
      return out(false, true, 0, 0, '',
        `${NAME[a.sp]} sun ke bhi nahi hili — ziddi hai!`); }
    a.streak++; a.streakT = 20;
    a.verbCd = a.sp === 'cow' || a.sp === 'buffalo' ? 6 : 3;
    const awayx = (a.x - x) / (bd || 1), awayz = (a.z - z) / (bd || 1);
    if (a.sp === 'dog' || a.sp === 'goat') {
      a.state = 'flee'; a.t = 1.6; a.life.alert(1);
      a.tx = a.x + awayx * 9; a.tz = a.z + awayz * 9;
      this.onSound?.(VOICE[a.sp], a.x, a.z, a.id);
      return out(true, false, 1, 0, VOICE[a.sp],
        `Hat! ${NAME[a.sp]} bhaag gayi`); }
    if (a.sp === 'horse') {
      this.startDodge(a, x, z, fx, fz);
      this.onSound?.('horse-neigh', a.x, a.z, a.id);
      return out(true, false, 1, 0, 'horse-neigh',
        'Hat! Ghoda side ho gaya'); }
    if (a.sp === 'buffalo' && a.streak < 2) {
      a.state = 'look'; a.t = 2.2; a.life.alert(.75);
      this.onSound?.('buffalo-snort', a.x, a.z, a.id);
      return out(false, true, 1, 0, 'buffalo-snort',
        'Bhains ne naak sikodi — ek baar aur bolo'); }
    // cow (or persuaded buffalo): amble perpendicular, off the line
    const lat = (a.x - x) * fz - (a.z - z) * fx;
    const side = Math.abs(lat) > .15 ? Math.sign(lat)
      : (Math.floor(a.seed) % 2 ? 1 : -1);
    a.state = 'walk'; a.t = 9; a.life.alert(.6);
    a.tx = a.x + fz * side * 5.5 + fx * 1; a.tz = a.z - fx * side * 5.5 + fz * 1;
    this.onSound?.(VOICE[a.sp], a.x, a.z, a.id);
    return out(true, false, 0, a.streak === 1 ? 1 : 0, VOICE[a.sp],
      `Hat hat! ${NAME[a.sp]} side ho gayi — bina maare`); }
  /** w16 on-foot hit (Q shove fallback when no villager in reach).
   *  Dog/goat bolt with a yelp/bleat, horse sidesteps — and kicks
   *  if struck from behind (playerDv), cow barely shifts but the
   *  village notices (witness scold, izzat cost). 2.3m facing cone. */
  shove(x: number, z: number, heading: number): VerbOutcome | null {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    let best: Animal | null = null, bd = 2.3;
    for (const a of this.animals) { if (a.ridden) continue;
      const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz);
      if (d < bd && (d < .8 || (dx * fx + dz * fz) / (d || 1) > .2)) {
        bd = d; best = a; } }
    if (!best) return null;
    const a = best;
    if (a.verbCd > 0) return { id: a.id, sp: a.sp, verb: 'shove',
      moved: false, stubborn: true, shor: 0, izzat: 0, sound: '',
      line: `${NAME[a.sp]} pehle se pareshan hai!`, witness: 'none',
      playerDvx: 0, playerDvz: 0 };
    a.verbCd = 2.5; a.streak++; a.streakT = 20; a.life.alert(1); // A05
    this.alarmHerd(a, .75); // Drive94 bystanders bolt / head-up
    const awayx = (a.x - x) / (bd || 1), awayz = (a.z - z) / (bd || 1);
    const base = { id: a.id, sp: a.sp, verb: 'shove' as const,
      stubborn: false, playerDvx: 0, playerDvz: 0 };
    if (a.sp === 'dog' || a.sp === 'goat') {
      const sound = a.sp === 'dog' ? 'dog-yelp' : 'goat-bleat';
      if (!a.pinned) { a.state = 'flee'; a.t = 1.8;
        a.tx = a.x + awayx * 11; a.tz = a.z + awayz * 11; }
      this.onSound?.(sound, a.x, a.z, a.id);
      return { ...base, moved: !a.pinned, shor: a.sp === 'dog' ? 5 : 4,
        izzat: a.sp === 'dog' ? -1 : 0, sound, witness: 'look',
        line: `${NAME[a.sp]} ko dhakka — arre!` }; }
    if (a.sp === 'horse') {
      // struck from behind the horse's facing = rear kick
      const behind = Math.sin(a.yaw) * -awayx + Math.cos(a.yaw) * -awayz < -.45;
      this.startDodge(a, x, z, fx, fz);
      this.onSound?.('horse-neigh', a.x, a.z, a.id);
      return { ...base, moved: true, shor: 6, izzat: -1,
        sound: 'horse-neigh', witness: 'scold',
        playerDvx: behind ? -awayx * 3.4 : 0,
        playerDvz: behind ? -awayz * 3.4 : 0,
        line: behind ? 'Ghode ne laat maari — peeche se mat maro!'
          : 'Ghoda bidak gaya!' }; }
    // cow/buffalo: a shove barely shifts 450kg+, and it costs izzat
    if (!a.pinned) { a.state = 'walk'; a.t = 5;
      a.tx = a.x + awayx * 1.4; a.tz = a.z + awayz * 1.4; }
    else { a.state = 'look'; a.t = 2.5; }
    this.onSound?.(VOICE[a.sp], a.x, a.z, a.id);
    return { ...base, moved: !a.pinned, shor: 6,
      izzat: a.sp === 'cow' ? -2 : -1, sound: VOICE[a.sp],
      witness: 'scold',
      line: a.sp === 'cow' ? 'Gaay ko maara? Gaon dekh raha hai!'
        : 'Bhains ko dhakka? Woh nahi hilegi' }; }
  /** Horn: scatter species bolt LATERALLY off the approach line
   *  if close+fast (Drive68; heading optional for old callers —
   *  radial fallback), habituating for 4s so honk spam cannot
   *  herd them down the road; cow ambles aside on the 2nd close
   *  honk, buffalo on the 3rd (was look-up forever); far+slow
   *  is look-up only. Big stock never flees. */
  honk(x: number, z: number, speed: number, onFoot: boolean,
      heading?: number): number {
    let moved = 0;
    const travel = heading === undefined ? undefined
      : heading + (speed < 0 ? Math.PI : 0);
    for (const a of this.animals) { if (a.ridden) continue;
      const dx = a.x - x, dz = a.z - z, d = Math.hypot(dx, dz);
      if (d > 20) continue;
      const s = SPEC[a.sp];
      if (s.flee > 0 && !a.pinned && !a.crush && d < 7 && !onFoot
          && Math.abs(speed) > 2 && a.hornCd <= 0
          && a.state !== 'dodge' && a.state !== 'flee'
          && !(d > 4.5 && Math.abs(speed) < 4)) {
        a.state = 'flee'; a.t = 1.6; a.life.alert(1); // A05 startle
        a.hornCd = 4; // habituation: re-honk cannot re-aim the bolt
        if (travel !== undefined) {
          const dir = hornFleeDir(a.x, a.z, x, z, travel, a.yaw, a.seed);
          a.tx = a.x + dir.dx * 11; a.tz = a.z + dir.dz * 11;
        } else { a.tx = a.x + dx / (d || 1) * 14;
          a.tz = a.z + dz / (d || 1) * 14; }
        if (doorGuarded(a.sp)) [a.tx, a.tz] = pushOutOfDoorPath(a.tx, a.tz, 2.6);
        moved++;
        if (a.sp === 'dog') this.onSound?.('dog-bark', a.x, a.z, a.id); }
      else if ((a.sp === 'cow' || a.sp === 'buffalo') && !a.pinned
          && !a.crush && !onFoot && d < 6.5 && Math.abs(speed) > 1.2
          && (a.state === 'graze' || a.state === 'eat'
            || a.state === 'idle' || a.state === 'look')) {
        a.hornStreak++; a.hornStreakT = 12; a.life.alert(.75);
        const need = a.sp === 'cow' ? 2 : 3;
        if (a.hornStreak >= need && a.hornCd <= 0) {
          // yield: amble perpendicular off the line, like scold
          a.hornStreak = 0; a.hornCd = 8;
          a.state = 'walk'; a.t = 9;
          if (travel !== undefined) {
            const dir = hornFleeDir(a.x, a.z, x, z, travel, a.yaw, a.seed);
            a.tx = a.x + dir.dx * 5.5; a.tz = a.z + dir.dz * 5.5;
          } else { const side = Math.floor(a.seed) % 2 ? 1 : -1;
            a.tx = a.x + dz / (d || 1) * side * 5.5;
            a.tz = a.z - dx / (d || 1) * side * 5.5; }
          if (doorGuarded(a.sp))
            [a.tx, a.tz] = pushOutOfDoorPath(a.tx, a.tz, 2.6);
          moved++; this.onSound?.(VOICE[a.sp], a.x, a.z, a.id);
        } else {
          if (a.state === 'graze' || a.state === 'eat') moved++;
          a.state = 'look'; a.t = 2.2;
          if (d < 9 && a.sp === 'buffalo')
            this.onSound?.('buffalo-snort', a.x, a.z, a.id); } }
      else if (a.state === 'graze' || a.state === 'eat') {
        a.state = 'look'; a.t = 2.2; moved++; a.life.alert(.75);
        if (d < 9 && a.sp === 'buffalo') this.onSound?.('buffalo-snort', a.x, a.z, a.id); } }
    return moved; }
  /** Vehicle contact. Drive61 wB: momentum reaction (sim/crush.ts)
   *  owns the animal — speed/mass-scaled knockback velocity, tumble,
   *  down/get-up by tier — while the established entities.ts
   *  lossCap/stop numbers still own the vehicle scrub (buffalo/cow
   *  stop the gaadi, scatter species cost it a mass-ratio slice).
   *  Creeping contact (<0.4 m/s) no longer passes through: stock
   *  blocks the gaadi, goat/dog dart clear, no shor spam. Caller
   *  applies vehicleDv + Shor/Izzat + thud. */
  hitTest(vx: number, vz: number, vSpeedX: number, vSpeedZ: number,
      vehicleMass: number,
      fp?: { heading: number; half: number; r: number }): HitOutcome | null {
    const spd = Math.hypot(vSpeedX, vSpeedZ);
    if (!isFinite(spd) || spd < .05) return null;
    for (const a of this.animals) { if (a.ridden) continue;
      const s = SPEC[a.sp];
      // w03: distance to the body capsule spine, not the centre —
      // a buffalo's head/tail is ~1.2m from centre and used to be
      // drivable-through at the ends, wall-like at the flank.
      // Drive63 lane04: with a footprint, test the gaadi's actual
      // footprint circles against the capsule — the centre test
      // (capR+.9) let a pickup nose bury ~1.4m into the barrel
      // before firing, and once resolve blocks positionally the
      // centre would never get that close, so consequence must
      // fire at first nose/tail/flank touch (pen >= -.05: the
      // positional block leaves the circles just touching).
      const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
      let nx = 0, nz = 0, touch = false;
      if (fp) {
        const hx = Math.sin(fp.heading), hz = Math.cos(fp.heading);
        let bestPen = -Infinity;
        for (const off of footprintOffsets(fp.half, fp.r)) {
          const cx = vx + hx * off, cz = vz + hz * off;
          const relx = cx - a.x, relz = cz - a.z;
          const along = Math.max(-s.capHalf,
            Math.min(s.capHalf, relx * fx + relz * fz));
          const dx = a.x + fx * along - cx, dz = a.z + fz * along - cz;
          const d = Math.hypot(dx, dz), pen = s.capR + fp.r - d;
          if (pen > bestPen) { bestPen = pen;
            nx = d > 1e-6 ? dx / d : hx; nz = d > 1e-6 ? dz / d : hz; }
        }
        touch = bestPen >= -.05;
      } else {
        const relx = vx - a.x, relz = vz - a.z;
        const along = Math.max(-s.capHalf, Math.min(s.capHalf, relx * fx + relz * fz));
        const dx = a.x + fx * along - vx, dz = a.z + fz * along - vz,
          d = Math.hypot(dx, dz);
        touch = d <= s.capR + .9;
        nx = dx / (d || 1); nz = dz / (d || 1);
      }
      if (!touch) continue;
      const closing = vSpeedX * nx + vSpeedZ * nz;
      if (closing <= 0) continue;
      if (spd < .4) { // creep: block or dart, never ghost through
        if (s.flee > 0 && !a.pinned && !a.crush) {
          a.state = 'flee'; a.t = 1.2;
          a.tx = a.x + nx * 8; a.tz = a.z + nz * 8;
          a.vx = nx * s.flee * .7; a.vz = nz * s.flee * .7;
          return { id: a.id, sp: a.sp, shor: 0, izzat: 0, tier: 'nudge',
            thud: 0, vehicleDvx: -vSpeedX * .3, vehicleDvz: -vSpeedZ * .3,
            sound: '', moved: true, glancing: false, witness: 'look',
            line: `${NAME[a.sp]} hat gayi — dheere chalao` }; }
        // Stock/horse/pinned: cancel the closing component (wall).
        return { id: a.id, sp: a.sp, shor: 0, izzat: 0, tier: 'nudge',
          thud: 0, vehicleDvx: -closing * nx, vehicleDvz: -closing * nz,
          sound: '', moved: false, glancing: false, witness: 'look',
          line: `${NAME[a.sp]} raaste mein hai — horn bajao, dhakka nahi` }; }
      if (a.hitCd > 0) continue;
      const p = PROFILES[s.profile]; a.hitCd = p.hitCd; a.life.alert(1);
      this.alarmHerd(a, Math.min(1, .5 + spd / 12)); // Drive94
      // w16: species mass, not profile mass (horse 480kg != goat 38);
      // a hit mid-dodge is glancing — the animal was already leaving.
      const glancing = a.state === 'dodge';
      const k = Math.min(s.lossCap, s.mass / (vehicleMass + s.mass)) *
        (glancing ? .45 : 1);
      const stop = (p.vehicleStop > 0 ? Math.max(0, closing) * p.vehicleStop : 0) *
        (glancing ? .5 : 1);
      // Drive61 wB momentum knockback into a ragdoll-lite body.
      // Pinned (opening staging) keeps its authored spot: tier is
      // reported but no body is launched off the mark.
      const imp = crushImpact({ vehVx: vSpeedX, vehVz: vSpeedZ, vehMass: vehicleMass,
        victimVx: a.vx, victimVz: a.vz, victimMass: s.mass, nx, nz,
        brace: BRACE[a.sp], glancing });
      const tier = imp?.tier ?? 'nudge';
      let moved = false;
      if (imp && !a.pinned && tier !== 'nudge') {
        const side = Math.floor(a.seed) % 2 ? 1 : -1;
        a.crush = startCrush(imp, 1, side);
        if (tier === 'stagger') { // shoved, stays on its feet
          a.crush.phase = 'down'; a.crush.downFor = imp.staggerFor;
          a.crush.getUpFor = .05; }
        a.vx = imp.victimVx; a.vz = imp.victimVz;
        a.dvx = a.vx; a.dvz = a.vz;
        a.state = 'down'; a.t = imp.downFor + imp.getUpFor + 1;
        moved = true;
      } else if (s.flee > 0 && !a.pinned) { a.state = 'flee'; a.t = 2;
        a.tx = a.x + nx * 16; a.tz = a.z + nz * 16; moved = true; }
      else { a.state = 'look'; a.t = 3; } // buffalo/cow/pinned: stand, stare
      const sound = a.sp === 'dog' ? 'dog-yelp' : VOICE[a.sp];
      this.onSound?.(sound, a.x, a.z, a.id);
      return { id: a.id, sp: a.sp, tier, thud: imp?.thud ?? .1,
        shor: Math.round((s.shorHit + Math.min(6, spd * .5)) *
          (glancing ? .5 : 1) * (tier === 'severe' ? 1.6 : tier === 'knockdown' ? 1.25 : 1)),
        izzat: s.izzatHit,
        vehicleDvx: -vSpeedX * k - nx * stop, vehicleDvz: -vSpeedZ * k - nz * stop,
        sound, moved, glancing,
        witness: a.sp === 'cow' || a.sp === 'horse' || a.sp === 'buffalo'
          ? 'scold' : 'look',
        line: glancing ? `${NAME[a.sp]} hat-te hat-te takra gayi!`
          : tier === 'severe' ? `Arre! ${NAME[a.sp]} gir gayi — gaadi roko!`
          : tier === 'knockdown' ? `${NAME[a.sp]} ko takkar, gir gayi!`
          : `${NAME[a.sp]} ko takkar — sambhal ke!` }; }
    return null; }
  /** Drive57 w09: frustum-compact every species pool for this frame
   *  (faunaCull contract: after step, camera final, before render).
   *  Casting stock (buffalo/cow/horse) is kept while inside the sun
   *  shadow frustum even off-camera, so its shadow cannot pop out
   *  from under it — same shadow-keep rule as house compaction.
   *  Sphere covers body length/height plus graze head reach. */
  cull(cam: THREE.PerspectiveCamera, sun?: THREE.DirectionalLight): void {
    const frustum = cameraFrustum(cam);
    const shadow = sun ? shadowFrustum(sun) : null;
    for (const sp of SPECIES) {
      const mesh = this.meshes.get(sp); if (!mesh) continue;
      const bd = this.bounds.get(sp)!;
      // Geometry sphere (SPEC len understates the clay: cow geo is
      // 2.83 m long vs len 1.78) + margin for gait/graze shader
      // displacement and the .94-1.04 per-instance scale.
      const r = (bd.r + bd.cxz) * 1.1 + .3;
      const live: number[] = [];
      for (const a of this.animals) {
        if (a.sp !== sp) continue;
        const y = this.heightAt(a.x, a.z) + bd.cy;
        if (sphereLive(frustum, a.x, y, a.z, r)
            || (mesh.castShadow && shadow
              && sphereLive(shadow, a.x, y, a.z, r))) live.push(a.idx);
      }
      const attrs = [this.animAttr.get(sp)!, this.lifeBAttr.get(sp)!,
        this.lifeCAttr.get(sp)!];
      const life = this.lifeAttr.get(sp); if (life) attrs.push(life);
      compactInstances(mesh, live, attrs);
    }
    // Fodder bundles: whole-pool visibility only (dropFodder rewrites
    // identity slots; cull re-evaluates every frame).
    if (this.fodder.count > 0) {
      this.fodder.visible = this.fodderAt.some(([fx, fz]) =>
        sphereLive(frustum, fx, this.heightAt(fx, fz) + .4, fz, 1));
    }
  }
  step(dt: number, player: AnimalPlayer): void {
    this.now += dt;
    for (const a of this.animals) { const s = SPEC[a.sp];
      // Drive58 w02: ridden horse moved in rideStep substeps; keep
      // its pre-move snapshot so displacement gait (legs) is real.
      if (!a.ridden) { a.px = a.x; a.pz = a.z; }
      if (a.hitCd > 0) a.hitCd -= dt; a.t -= dt;
      if (a.verbCd > 0) a.verbCd -= dt; // w16
      if (a.streakT > 0 && (a.streakT -= dt) <= 0) a.streak = 0;
      if (a.hornCd > 0) a.hornCd -= dt; // Drive68
      if (a.hornStreakT > 0 && (a.hornStreakT -= dt) <= 0)
        a.hornStreak = 0;
      const pd = Math.hypot(a.x - player.x, a.z - player.z);
      if (a.ridden) { // rider owns it: no AI, no vocal, no door slide
        a.spd = Math.abs(a.rideSpd); a.curSpd = a.spd; continue; }
      // approach: dogs trot up curious on foot, goats sidle off, stock watch
      // Drive78 lane09: radius scales with approach speed (was fixed
      // 5 m: 0.30 s warning at a 60 km/h gallop, and the radial flee
      // target sent goat/dog straight down the rider's track at
      // 3.8/4.6 m/s — measured latAtPass 0.00, minD 0.01-0.12 m,
      // i.e. herd-hit/ghost-through every time; canter same).
      if (a.followT > 0) a.followT -= dt; // Drive95
      if (!a.crush && a.state !== 'flee' && player.onFoot
          && (pd < Math.max(5, Math.min(11, (player.speed ?? 0) * .65))
            // Drive95: a street dog that has noticed you on foot
            // follows at a trot from up to 16 m (was: curiosity
            // only inside 5 m, then it wandered off).
            || (a.sp === 'dog' && pd < 16
              && (player.speed ?? 0) <= 3.2))) {
        if (a.pinned) { if (a.state === 'graze') { a.state = 'look'; a.t = 1.6; } }
        // Drive64 lane07: fast approach (ridden gallop feeds
        // onFoot+speed; hero sprint too) startles dog/goat into
        // flight — was: dog trotted UP to greet a 60 km/h gallop
        // and the ridden horse ghosted through it. Drive78 lane09:
        // lateral dodge burst (same law as vehicle dodge, then
        // flee along the dodge heading) instead of radial flee
        // down-track; trigger at ~0.65 s TTC at gallop.
        else if ((a.sp === 'dog' || a.sp === 'goat')
            && (player.speed ?? 0) > 3.2) {
          const d = pd || 1;
          this.startDodge(a, player.x, player.z,
            (a.x - player.x) / d, (a.z - player.z) / d);
          a.life.alert(1); }
        else if (a.sp === 'dog' && pd > 1.6) { a.tx = player.x; a.tz = player.z;
          a.state = 'walk'; a.t = Math.max(a.t, .5); a.followT = 2; }
        else if (a.sp === 'goat' && pd < 2.2) { a.state = 'flee'; a.t = .8;
          a.tx = a.x + (a.x - player.x) * 4; a.tz = a.z + (a.z - player.z) * 4; }
        else if (a.state === 'graze') { a.state = 'look'; a.t = 1.6; } }
      // w16 predictive dodge: vehicle bearing down (TTC inside the
      // species reaction window + predicted miss inside body width).
      // Slow traffic never triggers — cow stays a roadblock you
      // scold/honk around, not a pinball. On-foot sprint startles
      // only the horse (goat/dog already sidle in approach above).
      if (!a.crush && !player.onFoot && player.vx !== undefined && a.state !== 'dodge'
          && a.state !== 'flee' && !a.pinned) {
        const pvx = player.vx, pvz = player.vz ?? 0;
        const spd = Math.hypot(pvx, pvz);
        if (spd > .8) { const dirx = pvx / spd, dirz = pvz / spd;
          const relx = a.x - player.x, relz = a.z - player.z;
          const along = relx * dirx + relz * dirz;
          const lat = Math.abs(relx * dirz - relz * dirx);
          const ttc = along / spd;
          // Drive61 wB low-speed avoidance: a gaadi rolling at
          // walking pace used to produce no reaction until contact
          // (spd>3 gate). Goat/dog/horse/cow sidestep with a longer
          // TTC window; buffalo only alerts — it stays the roadblock
          // you honk/scold around, per the w16 design.
          const react = spd > 3 ? s.react : 2.8;
          // Drive68: corridor = body + actual gaadi half-width
          // (cycle .32 dodges nobody at 1.2m offset, truck 1.1
          // does; was capR+1.0 for everything).
          if (along > 0 && ttc < react && ttc > .1 &&
              lat < s.capR + (player.halfWidth ?? .75) + .25) {
            if (spd <= 3 && a.sp === 'buffalo') {
              if (a.state === 'graze' || a.state === 'eat') {
                a.state = 'look'; a.t = Math.max(a.t, 1.6); a.life.alert(.8); } }
            else this.startDodge(a, player.x, player.z, dirx, dirz); } }
      } else if (player.onFoot && a.sp === 'horse'
          // Drive64 lane07: trigger scales with approach speed —
          // 2.6m at a 60 km/h gallop is .16s, no time to sidestep
          // before the capsule block lands.
          && pd < Math.max(2.6, Math.min(7, (player.speed ?? 0) * .4))
          && (player.speed ?? 0) > 3.2 && a.state !== 'dodge') {
        const d = pd || 1;
        this.startDodge(a, player.x, player.z,
          (a.x - player.x) / d, (a.z - player.z) / d);
      }
      let speed = 0; let turnF = 1; // Drive68 horse flee turn factor (displacement only: a.spd is the ramp state)
      if (a.crush) { // Drive61 wB ragdoll-lite: tumble/slide/down/rise
        a.curSpd = 0; // Drive67 post-crush flee ramps from rest
        const ev = stepCrush(a.crush, dt);
        a.vx = a.crush.vx; a.vz = a.crush.vz;
        a.x += a.vx * dt; a.z += a.vz * dt;
        speed = Math.hypot(a.vx, a.vz);
        a.graze = Math.max(0, a.graze - dt * 3);
        if (ev === 'landed' && a.crush.tier === 'severe')
          this.onSound?.(VOICE[a.sp], a.x, a.z, a.id);
        if (a.crush.phase === 'done') {
          const tier = a.crush.tier; a.crush = null;
          a.vx = 0; a.vz = 0; a.dvx = 0; a.dvz = 0;
          if (s.flee > 0 && tier !== 'stagger') { a.state = 'flee'; a.t = 1.6;
            a.tx = a.x + Math.sin(a.yaw) * 12; a.tz = a.z + Math.cos(a.yaw) * 12; }
          else { a.state = 'look'; a.t = 2.5; } }
      }
      else if (a.state === 'dodge') { // w16 burst, decaying; then flee/look
        const decay = Math.exp(-(a.sp === 'horse' ? 1.7 : 2.6) * dt);
        a.dvx *= decay; a.dvz *= decay; // A01 horse burst sustains
        { // accel cap every species (Drive67: goat/dog included)
          const acc = (a.sp === 'buffalo' ? 1.4 : a.sp === 'cow' ? 2.2
            : a.sp === 'horse' ? 7.5
            : smallStockAccel(a.sp, 'dodge')) * dt;
          a.vx += THREE.MathUtils.clamp(a.dvx - a.vx, -acc, acc);
          a.vz += THREE.MathUtils.clamp(a.dvz - a.vz, -acc, acc); }
        speed = Math.hypot(a.vx, a.vz);
        a.x += a.vx * dt; a.z += a.vz * dt;
        if (speed > .2) { const want = Math.atan2(a.vx, a.vz);
          let dy = want - a.yaw; while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          // A02: 650kg buffalo yaws ~.6 rad/s, cow ~.8 (was 1.1 both:
          // stock spun like goats while travelling sideways).
          const turn = gripTurnCap(a.sp === 'buffalo' ? .6
            : a.sp === 'cow' ? .8 : a.sp === 'horse' ? 1.2 : 5,
            speed, TURN_GRIP[a.sp]); // A01 cap + Drive68 grip
          a.yaw += THREE.MathUtils.clamp(dy, -turn * dt, turn * dt); }
        if (a.t <= 0) { a.curSpd = Math.hypot(a.vx, a.vz); // Drive67 flee ramp starts from dodge speed
          a.vx = 0; a.vz = 0; a.dvx = 0; a.dvz = 0;
          if (s.flee > 0) { a.state = 'flee'; a.t = 1.1;
            a.tx = a.x + Math.sin(a.yaw) * 9; a.tz = a.z + Math.cos(a.yaw) * 9; }
          else { a.state = 'look'; a.t = 2.2; } }
      }
      else if (a.state === 'walk' || a.state === 'flee') {
        const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
        speed = a.state === 'flee' ? s.flee
          : s.walk * temperament(a.seed).walkMul; // Drive70 lane03
        // Drive95: following dog trots to keep up (walk 1.1 m/s
        // fell behind a walking hero and gave up); eases as it
        // closes so it settles beside, not into, the hero.
        if (a.sp === 'dog' && a.followT > 0 && a.state === 'walk')
          speed = Math.max(speed, Math.min(3.1, d * .6));
        if (a.sp === 'horse') { // A01: accel-limited, no instant gallop
          const rate = speed > a.spd ? (a.state === 'flee' ? 3.2 : 1.4) : 2.2;
          a.spd += Math.max(-rate * dt, Math.min(rate * dt, speed - a.spd));
          speed = a.spd; }
        if (d < .5 || a.t <= 0) { // Drive67 goat/dog glide out like horse
          speed = a.sp === 'horse' ? a.spd
            : a.sp === 'goat' || a.sp === 'dog' ? a.curSpd : 0;
          a.curSpd = a.sp === 'horse' ? a.spd
            : a.sp === 'goat' || a.sp === 'dog' ? a.curSpd : 0;
          a.state = this.fodderAt.some(([fx, fz]) =>
            Math.hypot(a.x - fx, a.z - fz) < 2.2) ? 'eat'
            : a.sp === 'dog' ? 'idle' : 'graze';
          // w03: eating a dropped bundle lasts — carrier payoff must
          // still be visible when the player looks back (was 3-10s).
          a.t = a.state === 'eat' ? 9 + this.rng() * 7 : 3 + this.rng() * 7; }
        else { const want = Math.atan2(dx, dz);
          let dy = want - a.yaw; while (dy > Math.PI) dy -= Math.PI * 2;
          while (dy < -Math.PI) dy += Math.PI * 2;
          // A02 bovine mass: buffalo turns .55 rad/s, cow .8 (was 2.4
          // for everything = spinning cow), accelerates .4/.55 m/s^2
          // from standstill, and slows while turning (arc, not pivot).
          const bovine = a.sp === 'buffalo' || a.sp === 'cow';
          // Drive68: grip caps yaw rate at speed (flee lat accel
          // was 9-11 m/s^2); walk caps unchanged (never bind).
          const turnCap = gripTurnCap(a.sp === 'buffalo' ? .55
            : a.sp === 'cow' ? .8
            : a.sp === 'horse' ? (a.state === 'flee' ? 1.2 : .9) : 2.4,
            a.sp === 'horse' ? a.spd : a.curSpd, TURN_GRIP[a.sp]); // A01
          a.yaw += THREE.MathUtils.clamp(dy, -turnCap * dt, turnCap * dt);
          if (bovine && a.state === 'walk') {
            const acc = (a.sp === 'buffalo' ? .4 : .55) * dt;
            a.curSpd += THREE.MathUtils.clamp(speed - a.curSpd, -acc * 1.6, acc);
            speed = a.curSpd
              * Math.max(.35, Math.min(1, 1.15 - Math.abs(dy) * .45));
          } else if (a.sp === 'goat' || a.sp === 'dog') {
            // Drive67 accel ramp (was instant walk/flee velocity);
            // Drive68 flee also slows in the turn (floor .55 vs
            // walk .45 — a bolting goat arcs, never pivots at
            // full speed under a grip-capped yaw).
            const acc = smallStockAccel(a.sp,
              a.state === 'flee' ? 'flee' : 'walk') * dt;
            const dec = SMALL_STOCK_DECEL[a.sp] * dt;
            a.curSpd += THREE.MathUtils.clamp(speed - a.curSpd, -dec, acc);
            speed = a.curSpd * Math.max(a.state === 'walk' ? .45 : .55,
              Math.min(1, 1.15 - Math.abs(dy) * .45));
          } else { a.curSpd = speed;
            if (a.sp === 'horse' && a.state === 'flee')
              turnF = Math.max(.6, Math.min(1, 1.15 - Math.abs(dy) * .45));
          }
          const nx = a.x + Math.sin(a.yaw) * speed * turnF * dt;
          const nz = a.z + Math.cos(a.yaw) * speed * turnF * dt;
          // Drive32: threshold stop — dog waits at the Dakghar door
          // instead of following the hero in to the counter.
          // Drive74: haveli darwaza likewise (dog home is the
          // chabutra (-2,43), 1.7m from the threshold).
          if ((insideDakghar(nx, nz) && !insideDakghar(a.x, a.z))
              || (insideHaveli(nx, nz) && !insideHaveli(a.x, a.z))) {
            speed = 0; a.curSpd = 0;
            a.state = a.sp === 'dog' ? 'idle' : 'graze'; a.t = 2.5;
            a.tx = a.x; a.tz = a.z;
          } else { a.x = nx; a.z = nz; } } }
      else if (a.t <= 0) { // graze/idle/look cycle, wander near home
        if (a.pinned) { a.state = a.state === 'look' ? 'graze' : 'look';
          a.t = 3 + this.rng() * 5; }
        else { const r = this.rng();
        const temp = temperament(a.seed); // Drive70 lane03
        // Drive37 A03: dogs sniff the ground (graze pose, nose down)
        // between trots near the player — was idle statue or walk.
        // Player-gated so distant staging/sim sequences are unchanged.
        if (r < .45 + temp.grazeBias && a.sp !== 'dog'
            || a.sp === 'dog' && r < .30 + temp.grazeBias * .5 && pd < 14) {
          // Dog sniff replaces a walk draw: consume its two target
          // rng draws so the shared sequence staging other species
          // (buffalo scold test) does not shift.
          if (a.sp === 'dog') { this.rng(); this.rng(); }
          a.state = this.fodderAt.some(([fx, fz]) =>
            Math.hypot(a.x - fx, a.z - fz) < 2.2) && a.sp !== 'dog' ? 'eat' : 'graze'; }
        else if (r < .75) { a.state = 'walk';
          a.tx = a.home[0] + (this.rng() - .5) * 14;
          a.tz = a.home[1] + (this.rng() - .5) * 14;
          // Drive37 A03: goats drift toward a herd-mate, not solo
          // random points — a lone goat wandering off reads wrong.
          // Seed-derived (no extra rng draws: the shared sequence
          // staging other species' tests must not shift).
          if (a.sp === 'goat' && pd < 45) { const mate = this.animals.find(
              q => q.sp === 'goat' && q !== a && !q.pinned);
            if (mate && a.seed % 10 < 8) {
              a.tx = mate.x + (a.seed * 3.7 % 3) - 1.5;
              a.tz = mate.z + (a.seed * 5.3 % 3) - 1.5; } }
          if (doorGuarded(a.sp))
            [a.tx, a.tz] = pushOutOfDoorPath(a.tx, a.tz, 2.6); }
        else a.state = a.sp === 'dog' ? 'idle' : 'look';
        a.t = (3 + this.rng() * 8) * temp.cycleMul; } }
      // A01 horse arrival glide: legs and body decelerate together
      // (was: body stopped dead, gait amp snapped to 0 = skate/stop).
      if (a.sp === 'horse' && a.state !== 'walk' && a.state !== 'flee'
          && a.state !== 'dodge' && a.spd > .05 && !a.pinned) {
        a.x += Math.sin(a.yaw) * a.spd * dt;
        a.z += Math.cos(a.yaw) * a.spd * dt;
        a.spd = Math.max(0, a.spd - 2.2 * dt); speed = a.spd; a.curSpd = a.spd; }
      // Drive67 goat/dog arrival glide: legs/body decelerate
      // together (was dead stop from flee speed in one frame).
      if ((a.sp === 'goat' || a.sp === 'dog') && a.state !== 'walk'
          && a.state !== 'flee' && a.state !== 'dodge'
          && a.curSpd > .05 && !a.pinned && !a.crush) {
        a.x += Math.sin(a.yaw) * a.curSpd * dt;
        a.z += Math.cos(a.yaw) * a.curSpd * dt;
        a.curSpd = Math.max(0, a.curSpd - SMALL_STOCK_DECEL[a.sp] * dt);
        speed = a.curSpd; }
      a.vocalT -= dt; // w03 ambient vocalisation, sparse + near only
      if (a.vocalT <= 0) {
        a.vocalT = 20 + ((a.seed * 7.13) % 25);
        if (pd < 30 && a.state !== 'flee') {
          // X09 vocal variety: buffalo sometimes bellows, horse
          // snorts, dog whines — deterministic per individual.
          const alt = ((a.seed * 3.7) % 1) < .4;
          const id = a.sp === 'cow' ? 'cow-moo'
            : a.sp === 'buffalo' ? (alt ? 'buffalo-bellow' : 'buffalo-snort')
            : a.sp === 'goat' ? 'goat-bleat'
            : a.sp === 'dog' ? (alt ? 'dog-whine' : 'dog-bark')
            : (alt ? 'horse-snort' : 'horse-neigh');
          if (((a.sp === 'dog' || a.sp === 'goat') && (a.seed % 2) < 1)
            || ((a.sp === 'cow' || a.sp === 'buffalo' || a.sp === 'horse')
              && (a.seed % 3) < 1.5))
            this.onSound?.(id, a.x, a.z, a.id);
        }
      }
      // w03: buffalo/horse slide along the door corridor, never
      // settle in it (flee/wander/fodder paths included).
      if (doorGuarded(a.sp) && !a.pinned)
        [a.x, a.z] = pushOutOfDoorPath(a.x, a.z, 1.55);
      if (a.state !== 'walk' && a.state !== 'flee'
          && a.sp !== 'goat' && a.sp !== 'dog') a.curSpd = 0; // Drive67 glide keeps curSpd
      a.spd = speed; } // Drive36 w07: pose written after separation below
    // w03 separation, Drive67 capsule-vs-capsule (herdSeparation),
    // Drive68 inverse-mass share + rate cap: bodies ease apart
    // along the spine-contact normal, immovable stock yields
    // least. Was an orientation-blind circle that let
    // nose-to-tail bodies overlap >1m. Then static resolve +
    // registry sync so hero/NPC/camera-debug see the true pose.
    for (let i = 0; i < this.animals.length; i++)
      for (let j = i + 1; j < this.animals.length; j++) {
        const A = this.animals[i], B = this.animals[j];
        if (A.ridden || B.ridden) continue; // Drive66 herd law owns it
        const sa = SPEC[A.sp], sb = SPEC[B.sp];
        const hit = herdSeparation(
          { x: A.x, z: A.z, yaw: A.yaw, capHalf: sa.capHalf, capR: sa.capR },
          { x: B.x, z: B.z, yaw: B.yaw, capHalf: sb.capHalf, capR: sb.capR });
        if (!hit) continue;
        // Drive68: inverse-mass share + correction-rate cap
        // (pinned/crush unmoved; leftover redistributes to
        // whichever side still has cap headroom).
        const aFree = !A.pinned && !A.crush, bFree = !B.pinned && !B.crush;
        if (!aFree && !bFree) continue;
        const shareA = aFree && bFree ? herdShare(sa.mass, sb.mass)
          : aFree ? 1 : 0;
        const capA = aFree ? separationCapSpeed(sa.mass) * dt : 0;
        const capB = bFree ? separationCapSpeed(sb.mass) * dt : 0;
        let moveA = Math.min(hit.pen * shareA, capA);
        let moveB = Math.min(hit.pen * (1 - shareA), capB);
        const left = hit.pen - moveA - moveB;
        if (left > 0) { const extraA = Math.min(left, capA - moveA);
          moveA += extraA;
          moveB += Math.min(left - extraA, capB - moveB); }
        A.x += hit.nx * moveA; A.z += hit.nz * moveA;
        B.x -= hit.nx * moveB; B.z -= hit.nz * moveB;
        // Drive70 lane03 velocity scrub (Drive68 residual): kill
        // most of the closing velocity so a fleeing/walking animal
        // deflects around stock instead of re-penetrating at full
        // speed every frame. Dodge carries vx/vz (+burst dvx/dvz);
        // walk/flee carry heading*curSpd (horse: a.spd ramp).
        for (const [P, sgn] of [[A, 1], [B, -1]] as const) {
          if (P.pinned || P.crush || P.ridden) continue;
          const ox = hit.nx * sgn, oz = hit.nz * sgn; // outward
          if (P.state === 'flee') { // dodge exempt: escaping a
            // gaadi into a herd-mate must shove through, not stop
            // in the footprint (w16 dodge lat .90 -> .29 scrubbed);
            // walk exempt: purposeful
            // trot/converge must not stall against herd-mates (dog
            // approach test); positional separation suffices at
            // walk closing speeds, tunnelling is a flee/dodge case.
            const cur = P.sp === 'horse' ? P.spd : P.curSpd;
            if (cur > 0) {
              const vx = Math.sin(P.yaw) * cur, vz = Math.cos(P.yaw) * cur;
              const s3 = scrubClosing(vx, vz, ox, oz);
              const next = Math.max(0, cur - s3.closing * .85);
              if (P.sp === 'horse') P.spd = next; else P.curSpd = next;
            } }
        }
      }
    for (const a of this.animals) this.resolveStatic(a); // Drive32 keep-out even registry-free
    // Drive36 w07: gait phase/amp from ACTUAL displacement (separation
    // push, door slide, static resolve, treadmill stall all counted —
    // was commanded speed, so legs swung fore-aft while sliding
    // sideways or standing pinned). Cap kills spawn-overlap spikes.
    for (const a of this.animals) { const s = SPEC[a.sp];
      const bovine = a.sp === 'buffalo' || a.sp === 'cow'; // Drive37 A02
      const gs = a.crush && a.crush.phase !== 'air' ? 0 // wB: no gallop while lying/sliding
        : dt > 0 ? Math.min(Math.hypot(a.x - a.px, a.z - a.pz) / dt,
        Math.max(a.spd, s.walk) * 1.2 + .3) : 0;
      // A02 ruminate: graze state cycles head-down tear / head-up chew
      // (pinned opening buffalo stays down; eat at fodder stays down).
      const ruminating = bovine && a.state === 'graze' && !a.pinned
        && bovineRuminating(this.now, a.seed);
      let grazeWant = a.state === 'graze' || a.state === 'eat' ? 1 : 0;
      if (ruminating) grazeWant = 0;
      if (a.sp === 'horse' && gs > .15) grazeWant = 0; // A01: no graze at speed
      a.graze += (grazeWant - a.graze)
        * Math.min(1, dt * (a.sp === 'horse' ? .9 : 1.8)); // A01 slower neck
      const idle = idlePose(a.sp, a.state, this.now, a.seed);
      a.tail += dt * idle.tailRate;
      const hg = a.sp === 'horse' ? horseGait(gs) : null; // A01 table
      const gait = bovine ? bovineGait(gs, s.leg * 1.02)
        : animalGait(gs, s.leg);
      // Drive64 lane09: displayed amp envelope + stride-matched
      // phase scale (see gaitAmpStep). Duty mirrors the shaders'
      // amp->duty recovery so the scale is exact, not ~5% off.
      // Drive67 lane03 turn-on-haunches: ridden horse steered at
      // a standstill yawed 0.55 rad/s with statue legs (phase 0,
      // amp 0 — a turntable). Rein at rest now steps the walk
      // gait in place, scaled by smoothed steer.
      const turnStep = a.ridden && a.sp === 'horse' && gs <= .5
        ? Math.min(1, Math.abs(a.rideSteer)) : 0;
      const lawAmp = Math.max(gs > .05 ? (hg ? hg.amp : gait.amp) : 0,
        .46 * turnStep);
      a.gaitAmp = gaitAmpStep(a.gaitAmp, lawAmp, dt);
      const dutyOf = (amp: number) => bovine
        ? Math.max(.52, Math.min(.64, 1.04 - amp))
        : hg ? horseDuty(amp) : gaitDuty(amp);
      const rateScale = gaitRateScale(a.gaitAmp, lawAmp,
        dutyOf(a.gaitAmp), dutyOf(lawAmp));
      const prevPhase = a.phase; // Drive38 X09 hoof/paw contact hook
      // Drive67 lane03: phase sign follows FORWARD displacement.
      // gs is a magnitude, so a backing ridden horse cycled its
      // legs forward (stance skate 2x); AI animals never reverse.
      const fwdSign = a.ridden && dt > 0
        ? Math.sign((a.x - a.px) * Math.sin(a.yaw)
            + (a.z - a.pz) * Math.cos(a.yaw)) || 1 : 1;
      a.phase += dt * (gs > .05
        ? (hg ? hg.freq * Math.PI * 2 : gait.rate) * rateScale
          * fwdSign
          * (a.ridden && a.rideAirT > 0 ? .3 : 1) // Drive66 air crawl
        : turnStep > 0 ? .68 * Math.PI * 2 * turnStep
        : idle.stamp > 0 && a.gaitAmp < .02 ? 7 : 0);
      // Drive66 lane02: rider bob/camera phase IS the leg phase.
      // Was two integrators (ridePhase from commanded speed,
      // a.phase from displacement+envelope) with an arbitrary
      // mount offset — measured .76 rad apart, rider bouncing
      // against the spine pitch it should ride.
      if (a.ridden) a.ridePhase = a.phase;
      // X09: diagonal pair plants at phase pi/2, 3pi/2 (horse 4-beat
      // offsets shift individual plants; crossings still bound the
      // rate); near only, one event/frame max (no burst-fire).
      if (gs > .05 && !(a.ridden && a.rideAirT > 0)
        && Math.hypot(a.x - player.x, a.z - player.z) < 26
        && footfallCrossings(Math.min(prevPhase, a.phase),
            Math.max(prevPhase, a.phase)) > 0) // Drive67: backing too
        this.onSound?.(`step-${a.sp}`, a.x, a.z, a.id);
      // Drive93 hoof dust: strike/liftoff events only, near only,
      // strength by speed (hoofDustStrength). Offsets/duty are the
      // same tables the shaders render, so dust lands when the
      // rendered hoof does. Airborne/backing: no dust.
      if (this.onHoofDust && gs > 1.1 && fwdSign > 0
          && !(a.ridden && a.rideAirT > 0)
          && Math.hypot(a.x - player.x, a.z - player.z) < 45) {
        const offs = hg ? horsePhaseOffsets(a.gaitAmp)
          : bovine ? BOVINE_OFFSETS
          : smallStockPhaseOffsets(a.sp as 'goat' | 'dog', a.gaitAmp);
        for (const ev of hoofEvents(prevPhase / (Math.PI * 2),
            a.phase / (Math.PI * 2), offs, dutyOf(a.gaitAmp),
            bovine ? 0 : -.25)) {
          const str = hoofDustStrength(gs, ev.kind);
          if (str > 0) this.onHoofDust(a.sp, a.x, a.z, str,
            ev.kind, ev.leg);
        }
      }
      // A02 head bob counter-phase while walking (graze channel).
      const headBob = bovine && gs > .05 ? Math.sin(a.phase) * .028 : 0;
      this.animAttr.get(a.sp)!.setXYZW(a.idx, a.phase,
        a.graze + idle.chew * (ruminating ? .3 : 1) + headBob,
        // bovine/horse stamp encoded negative: shader lifts one foreleg
        a.ridden && a.rideAirT > 0
          ? -(2 + Math.max(0, jumpAirFrac(a.rideAirT, a.rideJumpVy0)))
          : a.gaitAmp > .005 ? a.gaitAmp // Drive64 envelope (incl. settle)
          : bovine || hg ? -idle.stamp : idle.stamp, a.tail);
      { // Drive38 A05 life step: head scan/look-at, ear flicks, tail
        // inertia, breathing. Player bearing in animal-local frame.
        let dyaw = a.yaw - a.prevYaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        a.prevYaw = a.yaw;
        // Drive94 smoothed yaw rate for the turn bank (cap the
        // raw rate: dodge/turntable snaps are not cornering).
        const yr = dt > 0
          ? Math.max(-2, Math.min(2, dyaw / dt)) : 0;
        a.yawRateSm += (yr - a.yawRateSm) * Math.min(1, dt * 6);
        a.life.step(dt, {
          state: a.state === 'dodge' ? 'flee' : a.state === 'down' ? 'idle' : a.state, // wB down: breathing life only
          speed: gs, graze: a.graze, gaitPhase: a.phase,
          yawRate: dt > 0 ? dyaw / dt : 0,
          playerBearing: relativeBearing(a.yaw,
            player.x - a.x, player.z - a.z),
          playerDist: Math.hypot(player.x - a.x, player.z - a.z) });
        this.writeLife(a);
        if (!bovine) a.headYaw = a.life.pose.headYaw; // snapshot probe
      }
      if (bovine) { // A02 head/ear/jaw/blink life (aLife channel)
        const relx = player.x - a.x, relz = player.z - a.z;
        const pd = Math.hypot(relx, relz);
        const lx = relx * Math.cos(a.yaw) - relz * Math.sin(a.yaw);
        const lz = relx * Math.sin(a.yaw) + relz * Math.cos(a.yaw);
        const toPlayer = THREE.MathUtils.clamp(Math.atan2(-lx, lz), -.65, .65);
        let yawT = 0, earT = 0, jaw = 0;
        if (a.state === 'look' || a.state === 'dodge') {
          yawT = pd < 25 ? toPlayer : 0; earT = 1; }
        else if (ruminating) { yawT = pd < 8 ? toPlayer
            : Math.sin(this.now * .21 + a.seed) * .18;
          earT = -.6; jaw = Math.sin(this.now * 7 + a.seed * 9); }
        else if (a.state === 'graze' || a.state === 'eat') {
          yawT = a.pinned ? 0 : Math.sin(this.now * .32 + a.seed * 2.1) * .30;
          earT = -.3;
          jaw = Math.sin(this.now * (a.state === 'eat' ? 5.2 : 2.6)
            + a.seed) * (a.state === 'eat' ? .4 : .25); }
        else if (a.state === 'walk') {
          yawT = Math.sin(this.now * .45 + a.seed * 1.7) * .09; earT = .25; }
        else { const scan = Math.pow(Math.max(0,
            Math.sin(this.now * .19 + a.seed * 2.7)), 3);
          yawT = Math.sin(this.now * .37 + a.seed) * .45 * scan;
          earT = .1 + .5 * scan; }
        const headRate = (a.sp === 'buffalo' ? 1.7 : 2.1) * dt;
        a.headYaw += THREE.MathUtils.clamp(yawT - a.headYaw, -headRate, headRate);
        a.ear += THREE.MathUtils.clamp(earT - a.ear, -3 * dt, 3 * dt);
        a.blinkT -= dt;
        if (a.blinkT <= -.13) a.blinkT = 2.8 + ((a.seed * 13.7) % 4.2);
        a.blink = a.blinkT < 0 ? Math.sin(-a.blinkT / .13 * Math.PI) : 0;
        this.lifeAttr.get(a.sp)!.setXYZW(a.idx, a.headYaw, a.ear, jaw, a.blink);
      } }
    if (this.registry) this.syncColliders();
    for (const attr of this.animAttr.values()) attr.needsUpdate = true;
    for (const attr of this.lifeAttr.values()) attr.needsUpdate = true;
    for (const attr of this.lifeBAttr.values()) attr.needsUpdate = true;
    for (const attr of this.lifeCAttr.values()) attr.needsUpdate = true;
    this.writeMatrices(); }
  private writeMatrices(): void {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(),
      qYaw = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0),
      e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (const a of this.animals) {
      const bovine = a.sp === 'buffalo' || a.sp === 'cow'; // Drive37 A02
      // A02 bovine bob oscillates +-8mm; the old +30mm abs() lift
      // floated every hoof off the ground at bob peak.
      // Drive44 w07: goat/dog bob was +30mm abs() lift — every
      // hoof floated at bob peak (bovine fixed this Drive37, small
      // stock kept it). Now +-10mm about ground, hooves planted
      // by stance stretch; COM still rises/falls twice per cycle.
      // Drive56 w04: speed-blended gait<->breath bob (gaitBob) —
      // was state-boolean switch, ~13mm snap at walk start/stop.
      let bob = gaitBob(a.phase, a.spd, a.life.pose.breath,
        bovine ? .008 : .010);
      if (a.sp === 'horse') // Drive70 lane02: horseBodyBob single
        bob = horseBodyBob(a.spd, a.phase, a.life.pose.breath);
        // source (support drop + suspension + breath, math same)
      // w03 weight shift: slow roll while standing (feet stay planted
      // to ~1cm at this amplitude). A02 bovine walking: hip sway roll
      // +-2.2deg + pitch at stride frequency (origin at ground, so
      // hooves stay planted while the barrel rolls over them — rigid
      // level body was a puppet tell); goat/dog got theirs Drive46.
      // A01 horse roll/pitch live in its shader (barrel-only), so
      // the matrix stays level or planted hooves would lift.
      // Drive43 w05: slope pitch/roll (all species, horse included —
      // whole-body conformance, shader barrel roll is separate)
      // composed in local frame: q = yaw * (pitch, roll). Euler XYZ
      // with yaw would pitch about a world axis on turned animals.
      const slope = slopePitchRoll(this.heightAt, a.x, a.z, a.yaw,
        SPEC[a.sp].capHalf, SPEC[a.sp].capR);
      // Drive46 w08: goat/dog gait trunk roll (was level trunk
      // while moving), blended with standing roll by the same
      // amp ramp smallStockBodyRoll uses, so no snap at walk
      // start/stop. Bovine/horse paths unchanged.
      const ssAmp = a.sp === 'goat' || a.sp === 'dog'
        ? animalGait(a.spd, SPEC[a.sp].leg).amp : 0;
      const ssU = Math.max(0, Math.min(1, (ssAmp - .05) / .25));
      const ssMoveB = ssU * ssU * (3 - 2 * ssU);
      const bovRoll = bovine ? bovineBodyRoll(a.phase, a.spd)
        : { roll: 0, moveB: 0 };
      const jumpPitchM = a.sp === 'horse' && a.ridden
          && (a.rideAirT > 0 || a.rideLandT > 0)
        ? -jumpPitch(a.rideVy, a.rideAirT > 0,
            a.rideAirT, a.rideLandT) : 0;
      const crush = a.crush ? crushPose(a.crush) : null; // Drive61 wB
      e.set((bovine ? Math.sin(a.phase * 2) * .008 * bovRoll.moveB : 0)
          + slope.pitch + jumpPitchM + (crush ? crush.roll * .3 : 0), 0,
        (a.sp === 'horse' ? horseTurnLean(a.spd, a.yawRateSm) // Drive94 bank
          : bovine ? bovRoll.roll
            + Math.sin(this.now * .55 + a.seed) * .013
              * (1 - bovRoll.moveB)
          : smallStockBodyRoll(a.sp as 'goat' | 'dog', a.phase, ssAmp)
            + Math.sin(this.now * .55 + a.seed) * .013
              * (1 - ssMoveB)) + slope.roll
          + (crush ? crush.pitch * .92 : 0)); // quadruped falls on its side
      q.setFromEuler(e).premultiply(qYaw.setFromAxisAngle(Y, a.yaw));
      // Drive36 w07: per-instance scale .96-1.02 (was identical clones,
      // tint only); origin at ground so hooves stay planted. A02
      // bovine: wider range + independent length/height (body
      // condition) so no two silhouettes in a herd match.
      const sc = .96 + ((a.seed * 7.13) % 1) * .06;
      v.set(a.x, this.heightAt(a.x, a.z) + bob
        + (a.sp === 'horse' && a.ridden ? a.rideY : 0)
        + (crush ? crush.yOff * .7 : 0), a.z);
      if (bovine) { const base = a.sp === 'buffalo' ? .94 : .95;
        const range = a.sp === 'buffalo' ? .10 : .08;
        const sy = base + ((a.seed * 7.13) % 1) * range;
        const sz = base + ((a.seed * 3.71) % 1) * range;
        one.set(sy, sy, sz); }
      else one.set(sc, sc, sc);
      if (jumpPitchM) { // rotate about y=1.15 barrel centre
        const c = Math.cos(jumpPitchM), sn = Math.sin(jumpPitchM);
        const fx2 = Math.sin(a.yaw), fz2 = Math.cos(a.yaw);
        v.y += 1.15 * (1 - c);
        v.x -= fx2 * 1.15 * sn; v.z -= fz2 * 1.15 * sn; }
      m.compose(v, q, one); this.meshes.get(a.sp)!.setMatrixAt(a.idx, m); }
    for (const mesh of this.meshes.values()) mesh.instanceMatrix.needsUpdate = true; }
}
function by0(s: Spec): string { return (s.leg + (s.h - s.leg) * .52).toFixed(3); }
export function initAnimals(scene: THREE.Scene, opts: AnimalsOpts = {}): Animals {
  const a = new Animals(opts); scene.add(a.group); return a; }
