// B46 (Drive28, L7 Task 5): visible birds — sparrows, crows, pigeons.
// Drive32 w15: + peacock (canal-ford trees, where soundscape.ts already
// anchors the peacock cry — the voice now has a bird; train-fan display),
// rose-ringed parakeet (true boid flock: cohesion+alignment+separation),
// egret (wades johad shore / flooded field / canal bank, flushes early).
// Drive37 S03: + desi chicken (murgi/murga scratch-peck yard flock,
// ground-flee before flutter, hen/rooster variants in one draw), peahens
// (dull, short train, never display; display faces the hen, stepped turn,
// no clock-spin), shader leg-swing + per-instance scale variance.
// One InstancedMesh per species = 7 draws, ~18k tris, no per-bird physics,
// seeded RNG only. Procedural clay birds (no GLB/licence surface): merged
// body/head/beak/tail/wings, vertex colours; wing flap = per-instance
// attribute injected into MeshLambertMaterial (scene lighting/fog kept).
// Forward +Z, perch pos = feet. Integrator: initBirds(scene,{heightAt}), step(dt,
// {x,z,speed,onFoot}), scatter(x,z,22) from honk(), gate audio on audibleSpecies().
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { W70_BIJUKA, W70_BIJUKA_ARM_Y } from './w70.ts';
import { compactInstances, cameraFrustum, sphereLive } from './faunaCull.ts'; // Drive57 w09
import { themeMaterial, themeGradeHex, attachThemeDetail } from './theme.ts'; // Drive60 w06 rusty unify
export type BirdSpecies = 'sparrow' | 'crow' | 'pigeon' | 'peacock' | 'parakeet' | 'egret' | 'chicken';
export type PerchKind = 'eave'|'roof'|'wire'|'branch'|'rail'|'post'|'ground';
export interface Perch { id: string; kind: PerchKind; species: BirdSpecies[];
  x: number; y: number; z: number; yaw: number } // ground: y = offset above heightAt
export interface BirdPlayer { x: number; z: number; speed?: number; onFoot?: boolean }
export interface BirdsOpts { seed?: number; heightAt?: (x: number, z: number) => number;
  perches?: Perch[]; counts?: Partial<Record<BirdSpecies, number>>;
  onScatter?: (species: BirdSpecies, count: number, x: number, z: number) => void }
interface Spec { n: number; scale: number; cruise: number; max: number;
  flapHz: number; flapDuty: number; orbitR: number; orbitY: number;
  anchor: [number, number]; body: number; head: number; wing: number; belly: number;
  coh: number; ali: number; // boid cohesion/alignment weights (separation shared)
  flush: number; // scatter/proximity radius multiplier: egret wary, peacock bold
  wander: number; hop: number; // ground hop half-extent (m) / hop speed (m/s)
  peckHz: number; peckAmp: number; home: PerchKind[] } // resettle habitat preference
const SPEC: Record<BirdSpecies, Spec> = {
  sparrow: { n: 14, scale: .20, cruise: 6.5, max: 9.5, flapHz: 11, flapDuty: 1, orbitR: 9, orbitY: 6,
    anchor: [-12, 47], body: 0x8a6a4a, head: 0x6e4f36, wing: 0x75563c, belly: 0xd8c6a4,
    coh: .8, ali: .8, flush: 1, wander: 1.7, hop: 1.1, peckHz: 2.2, peckAmp: .95,
    home: ['eave', 'wire', 'rail', 'post', 'branch'] },
  crow: { n: 8, scale: .48, cruise: 8.5, max: 12, flapHz: 5.5, flapDuty: .75, orbitR: 20, orbitY: 13,
    anchor: [-4, 44], body: 0x23242a, head: 0x17181d, wing: 0x2e3038, belly: 0x3a3d46,
    coh: .3, ali: .4, flush: 1, wander: 1.7, hop: 1.1, peckHz: 2.2, peckAmp: .95,
    home: ['eave', 'roof', 'wire', 'branch', 'rail', 'post', 'ground'] },
  pigeon: { n: 18, scale: .34, cruise: 9, max: 13, flapHz: 7, flapDuty: .75, orbitR: 13, orbitY: 9,
    anchor: [-2, 45], body: 0x8d929c, head: 0x5d7a72, wing: 0x767c88, belly: 0xb9bdc4,
    coh: 1.1, ali: 1.2, flush: 1, wander: 1.7, hop: 1.1, peckHz: 2.2, peckAmp: .95,
    home: ['ground'] },
  // Mor: mostly ground strut + display; short reluctant flight to next ground
  // slot. Anchor = soundscape peacock cry (-40,4) canal-ford trees.
  peacock: { n: 4, scale: .50, cruise: 7, max: 9.5, flapHz: 4.5, flapDuty: 1, orbitR: 10, orbitY: 7,
    anchor: [-40, 4], body: 0x0e6b6e, head: 0x1a4fae, wing: 0xb08d57, belly: 0x1450a0,
    coh: .15, ali: .2, flush: .65, wander: 2.8, hop: .55, peckHz: .8, peckAmp: .5,
    home: ['ground'] },
  // Tota: fast direct flock flight over johad/sarson, screeching crossings.
  parakeet: { n: 12, scale: .22, cruise: 11, max: 15, flapHz: 9, flapDuty: .9, orbitR: 16, orbitY: 14,
    anchor: [24, 30], body: 0x4da33a, head: 0x5cb84a, wing: 0x3d8c33, belly: 0x9cc24a,
    coh: 1.6, ali: 1.8, flush: 1.1, wander: 1.2, hop: .8, peckHz: 2.2, peckAmp: .95,
    home: ['branch', 'wire', 'roof', 'eave'] },
  // Bagula: slow stalk in the shallows, slow flap-glide, flushes far off.
  egret: { n: 6, scale: .38, cruise: 8, max: 10.5, flapHz: 2.8, flapDuty: .55, orbitR: 18, orbitY: 11,
    anchor: [20, 40], body: 0xf2f0e8, head: 0xf2f0e8, wing: 0xe9e6da, belly: 0xf7f5ee,
    coh: .5, ali: .9, flush: 1.35, wander: 1.1, hop: .35, peckHz: 1.1, peckAmp: 1.15,
    home: ['ground'] },
  // Murgi: Dakghar/kirana yard flock, mostly ground. Flight = short flutter
  // to the next ground slot (orbitY 2.4), never a soaring orbit.
  chicken: { n: 9, scale: .40, cruise: 5.5, max: 7, flapHz: 8.5, flapDuty: 1, orbitR: 6, orbitY: 2.4,
    anchor: [-15.7, 53.7], body: 0xb98a56, head: 0x9a6b3a, wing: 0x8a5f36, belly: 0xd9bd8f,
    coh: .9, ali: .5, flush: .8, wander: 2.0, hop: .55, peckHz: 3.4, peckAmp: .75,
    home: ['ground'] } };
const SPECIES = Object.keys(SPEC) as BirdSpecies[];
export const BIRD_SPEC = SPEC; // Drive60 w06 theme census (coat colours)
/** Perch slots on geometry that exists today (testLoop/buildings): haveli
 *  chhajja y3.86, parapet merlons y7.65, clothesline y2.52, chaupal chabutra
 *  top y.32, Dakghar postbox/parcel tops, south pole arms y6.68 (no wires
 *  exist yet — arms are the honest 'wire' perch), peepal crown edge by spawn.
 *  Drive32 w15: peepal crown slots for parakeets; peacock ground at canal
 *  ford bank / johad bund rim / peepal shade; egret shallows on johad shore
 *  (e~.92, feet y offset puts them at the -.35 waterline on real heightAt),
 *  flooded field (-36,24), canal bank by culvert. Tree positions beyond the
 *  known peepal are procedural in trees.ts and not importable here, so no
 *  invented branch slots elsewhere. Scarecrow/tapri: registerPerch() later. */
export function defaultPerches(): Perch[] {
  const out: Perch[] = [];
  const line = (id: string, kind: PerchKind, sp: BirdSpecies[], n: number,
    x0: number, y: number, z0: number, x1: number, z1: number, yaw: number) => {
    for (let i = 0; i < n; i++) { const u = n === 1 ? 0 : i / (n - 1);
      out.push({ id: `${id}${i}`, kind, species: sp, x: x0 + (x1 - x0) * u, y,
        z: z0 + (z1 - z0) * u, yaw }); } };
  line('chhajja', 'eave', ['sparrow', 'pigeon', 'parakeet'], 12, -8.5, 3.86, 42.05, 4.5, 42.05, 0);
  line('parapet', 'roof', ['crow', 'pigeon', 'parakeet'], 11, -8.5, 7.65, 41.55, 1.5, 41.55, 0); // on merlons
  line('clothes', 'wire', ['sparrow', 'parakeet'], 8, 7.4, 2.54, 36.6, 7.4, 39.4, -Math.PI / 2); // w15: denser, tota row
  line('rail', 'rail', ['sparrow'], 4, -3.1, 5.2, 42.5, -0.9, 42.5, 0);
  line('chaupalA', 'ground', ['pigeon', 'crow'], 10, -6.2, .32, 44.2, 2.2, 44.2, Math.PI);
  line('chaupalB', 'ground', ['pigeon', 'crow'], 10, -5.7, .32, 45.2, 2.7, 45.2, Math.PI); // 2 rows
  line('dakgharA', 'ground', ['sparrow', 'pigeon'], 4, -20.5, .12, 49.8, -16, 49.8, .6);
  line('dakgharB', 'ground', ['sparrow', 'pigeon'], 4, -20, .12, 51.4, -15.5, 51.4, .6); // 2 rows
  out.push({ id: 'postbox', kind: 'post', species: ['sparrow', 'crow'], x: -14.5, y: 1.42, z: 52.5, yaw: .8 });
  out.push({ id: 'parcels', kind: 'post', species: ['sparrow'], x: -21.3, y: 1.3, z: 47.5, yaw: 1.2 });
  out.push({ id: 'tank', kind: 'roof', species: ['crow'], x: -7.5, y: 8.58, z: 36.4, yaw: 2.4 });
  out.push({ id: 'peepal', kind: 'branch', species: ['crow', 'sparrow', 'parakeet'], x: -25.6, y: 5.4, z: 59.2, yaw: 1.1 });
  for (const i of [0, 17]) { // south pole arms, spawn side (testLoop poles)
    const a = i / 18 * Math.PI * 2, px = Math.sin(a) * 102, pz = Math.cos(a) * 72;
    for (const s of [-.55, .55]) out.push({ id: `pole${i}_${s}`, kind: 'wire',
      species: ['crow', 'parakeet'], x: px + Math.cos(a) * s, y: 6.68, z: pz - Math.sin(a) * s, yaw: a }); }
  // Drive32 w15 new-species slots (appended: existing slot order unchanged).
  for (const [id, x, y, z] of [ // peepal crown, parakeet roost
    ['peepalB', -24.4, 5.9, 58.2], ['peepalC', -26.8, 6.1, 60.1],
    ['peepalD', -25.1, 5.2, 60.6], ['peepalE', -27.0, 5.6, 58.4]] as const)
    out.push({ id, kind: 'branch', species: ['parakeet', 'sparrow'], x, y, z, yaw: 1.1 });
  for (const [id, x, z, yaw] of [ // peacock ground: ford bank x2, johad bund, peepal shade
    ['morFordA', -38, 6.5, .7], ['morFordB', -42.5, 1.5, 2.2],
    ['morJohad', 9.7, 40, -1.2], ['morPeepal', -23.5, 56.5, 2.8]] as const)
    out.push({ id, kind: 'ground', species: ['peacock'], x, y: .05, z, yaw });
  for (const [id, x, z, yaw] of [ // egret shallows: johad shore e~.92 x3
    ['bagJohadA', 13.2, 35.8, .9], ['bagJohadB', 26.5, 35.2, -.7],
    ['bagJohadC', 27.8, 43.5, -2.0],
    ['bagFloodA', -44, 20, 1.4], ['bagFloodB', -30, 28.5, -.4], // flooded field
    ['bagCanal', 6, 4.9, 2.6]] as const) // canal bank by culvert
    out.push({ id, kind: 'ground', species: ['egret'], x, y: .14, z, yaw });
  for (const [id, x, z, yaw] of [ // murgi yard: Dakghar/kirana front x6
    ['murgiA', -17.5, 53.6, .4], ['murgiB', -15.8, 54.2, 2.1],
    ['murgiC', -14.2, 53.5, -1.0], ['murgiD', -16.6, 52.4, 1.4],
    ['murgiE', -13.4, 54.4, -.5], ['murgiF', -18.6, 54.6, 2.8],
    ['murgiTokaA', 4.6, 47.6, -.8], ['murgiTokaB', 6.2, 48.1, 1.9], // toka chaff
    ['murgiTokaC', 7.6, 47.3, .2]] as const)
    out.push({ id, kind: 'ground', species: ['chicken'], x, y: .05, z, yaw });
  // INTEGRATOR: verify murgi slots vs colliders/road in capture; placed from
  // Dakghar/chaupal anchors, wander clamp limits damage from a bad slot.
  W70_BIJUKA.forEach((b, i) => {
    const c = Math.cos(b.ry), s = Math.sin(b.ry);
    out.push({ id: `bijuka${i}`, kind: 'post', species: ['crow', 'sparrow'],
      x: b.x + .55 * c, y: W70_BIJUKA_ARM_Y + .04, z: b.z - .55 * s, yaw: b.ry }); });
  return out; }
type State = 'perch' | 'ground' | 'wait' | 'fly' | 'land';
interface Bird { sp: BirdSpecies; idx: number; state: State; pos: THREE.Vector3;
  vel: THREE.Vector3; yaw: number; pitch: number; roll: number; fold: number;
  perch: Perch | null; target: Perch | null; t: number; phase: number;
  delay: number; hopTo: THREE.Vector3 | null; seedYaw: number;
  display: number; displayT: number; // peacock train raise 0..1.15 / timer
  variant: number; // 1 male (murga/mor), .7 cockerel, 0 hen/peahen
  scaleVar: number; gait: number; // clone fix / leg-swing phase (rad)
  fleeT: number; fleeX: number; fleeZ: number; fleeSpeed: number }
function birdGeometry(sp: BirdSpecies): THREE.BufferGeometry {
  const s = SPEC[sp], parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, hex: number, x: number, y: number, z: number,
    rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => {
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz)));
    // Drive60 w06 rusty grade at bake: egret 0xf2f0e8/0xf7f5ee
    // lands warm cream (was pure-white Lambert blob in sun),
    // peacock/parakeet saturation dusted into the village family.
    const c = themeGradeHex(hex), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(g); };
  if (sp === 'peacock') { // unit ~2.1m train-to-beak at scale .5; feet y=0
    add(new THREE.SphereGeometry(.5, 6, 4), s.body, 0, .62, 0, -.5, 0, 0, .66, .62, 1.1);
    add(new THREE.SphereGeometry(.42, 6, 4), s.belly, 0, .78, .38, 0, 0, 0, .62, .8, .7); // blue breast
    add(new THREE.CylinderGeometry(.11, .17, .78, 6), s.head, 0, 1.14, .5, .28); // neck
    add(new THREE.SphereGeometry(.19, 6, 4), s.head, 0, 1.54, .62);
    for (const side of [-1, 1]) add(new THREE.SphereGeometry(.07, 4, 3), 0xf4f1e6,
      side * .14, 1.58, .66, 0, 0, 0, .35, 1, .8); // white cheek stripes
    add(new THREE.ConeGeometry(.06, .3, 5), 0x4a4238, 0, 1.52, .86, Math.PI / 2 + .15);
    for (const rz of [-.38, 0, .38]) { // crest fan: stem + paddle tip
      add(new THREE.CylinderGeometry(.014, .014, .24, 4), s.head,
        Math.sin(rz) * .1, 1.8, .6, 0, 0, rz);
      add(new THREE.SphereGeometry(.05, 4, 3), 0x2e9e8c,
        Math.sin(rz) * .21, 1.93, .6, 0, 0, 0, 1, 1.25, .4); }
    for (const side of [-1, 1]) // barred buff wings past |x|=.16 hinge
      add(new THREE.SphereGeometry(.5, 5, 3), s.wing, side * .38, .66, -.14,
        0, side * .35, side * -.08, .7, .13, .8);
    for (const side of [-1, 1])
      add(new THREE.CylinderGeometry(.035, .045, .62, 5), 0x6b6257, side * .14, .31, .02);
    // Train: 9 feather strips (S03 denser fan) from pivot (0,.55,-.45), eye-spots near tips.
    // Shader raises z<-.55 verts about the pivot for display (fold~1).
    for (let i = 0; i < 9; i++) { const ry = (i - 4) * .17;
      const dx = -Math.sin(ry), dz = -Math.cos(ry);
      add(new THREE.BoxGeometry(.15, .03, 2.3), i % 2 ? 0x3f9e57 : 0x2e7d4f,
        dx * 1.15, .5, -.45 + dz * 1.15, -.1, ry);
      add(new THREE.SphereGeometry(.11, 5, 3), 0xc9a227,
        dx * 1.95, .44, -.45 + dz * 1.95, 0, ry, 0, 1, .28, 1.35);
      add(new THREE.SphereGeometry(.065, 5, 3), 0x1a6fae,
        dx * 1.95, .465, -.45 + dz * 1.95, 0, ry, 0, 1, .28, 1.35); }
  } else if (sp === 'parakeet') { // long pointed tail, red hooked beak, neck ring
    add(new THREE.SphereGeometry(.5, 6, 4), s.body, 0, .42, 0, -.45, 0, 0, .58, .6, 1.0);
    add(new THREE.SphereGeometry(.5, 6, 3), s.belly, 0, .33, .12, -.45, 0, 0, .46, .44, .78);
    add(new THREE.SphereGeometry(.27, 6, 4), s.head, 0, .72, .4);
    add(new THREE.CylinderGeometry(.24, .26, .1, 7), 0xd77a8c, 0, .59, .33, .55); // rose ring
    add(new THREE.ConeGeometry(.11, .3, 5), 0xc23b2e, 0, .67, .67, Math.PI / 2 + .55);
    add(new THREE.ConeGeometry(.13, 1.6, 4), 0x2e8c7a, 0, .3, -1.02,
      -Math.PI / 2 - .13, 0, 0, .55, 1, .3); // tail streamer, tip back-down
    for (const side of [-1, 1])
      add(new THREE.SphereGeometry(.5, 5, 3), s.wing, side * .5, .5, -.08,
        0, side * .45, side * -.1, 1.15, .09, .5);
    for (const side of [-1, 1])
      add(new THREE.CylinderGeometry(.03, .04, .3, 5), 0x7a7a72, side * .11, .15, .04);
  } else if (sp === 'egret') { // white, S-neck, dagger beak, stilt legs
    add(new THREE.SphereGeometry(.5, 6, 4), s.body, 0, .95, 0, -.25, 0, 0, .6, .58, 1.15);
    add(new THREE.BoxGeometry(.3, .05, .55), s.wing, 0, 1.0, -.62, .15); // short tail
    add(new THREE.SphereGeometry(.2, 5, 4), s.body, 0, 1.12, .42); // neck base
    add(new THREE.CylinderGeometry(.085, .11, .52, 5), s.body, 0, 1.4, .5, -.35); // S rise
    add(new THREE.SphereGeometry(.15, 5, 4), s.body, 0, 1.64, .42); // S crown
    add(new THREE.SphereGeometry(.17, 6, 4), s.head, 0, 1.76, .58, 0, 0, 0, .8, .85, 1.15);
    add(new THREE.ConeGeometry(.07, .62, 5), 0xe8b93a, 0, 1.74, 1.02, Math.PI / 2 + .08);
    for (const side of [-1, 1]) // broad slow wings past |x|=.16 hinge
      add(new THREE.SphereGeometry(.5, 5, 3), s.wing, side * .62, 1.02, -.05,
        0, side * .25, side * -.06, 1.5, .09, .62);
    for (const side of [-1, 1]) {
      add(new THREE.CylinderGeometry(.028, .035, .95, 5), 0x222222, side * .13, .48, .02);
      add(new THREE.BoxGeometry(.12, .03, .2), 0x222222, side * .13, .015, .06); }
  } else if (sp === 'chicken') { // desi murgi; variant shader shrinks
    // comb/tail on hens (comb y>1.08, tail z<-.45 & y>.75 zones)
    add(new THREE.SphereGeometry(.5, 6, 4), s.body, 0, .62, -.05, -.55, 0, 0, .68, .66, 1.05);
    add(new THREE.SphereGeometry(.42, 5, 3), s.belly, 0, .55, .28, -.4, 0, 0, .6, .62, .7);
    add(new THREE.CylinderGeometry(.12, .17, .42, 5), s.head, 0, .88, .38, .3); // neck
    add(new THREE.SphereGeometry(.24, 5, 4), s.head, 0, 1.05, .5);
    for (const cz of [.38, .5, .62]) add(new THREE.SphereGeometry(.09, 4, 3),
      0xc22e2e, 0, 1.24, cz, 0, 0, 0, .35, 1.15, .8); // comb lobes
    add(new THREE.BoxGeometry(.08, .18, .1), 0xc22e2e, 0, .86, .58); // wattle
    add(new THREE.ConeGeometry(.07, .28, 5), 0xd9a03a, 0, 1.02, .78, Math.PI / 2 + .25);
    for (const ry of [-.28, 0, .28]) // arched sickle tail (murga read)
      add(new THREE.BoxGeometry(.09, .03, .85), 0x2e4a3a,
        -Math.sin(ry) * .3, .92, -.62, -.95, ry);
    for (const side of [-1, 1]) // wings past |x|=.16 hinge
      add(new THREE.SphereGeometry(.5, 5, 3), s.wing, side * .4, .62, -.08,
        0, side * .3, side * -.08, .62, .16, .85);
    for (const side of [-1, 1]) {
      add(new THREE.CylinderGeometry(.03, .04, .45, 5), 0xd9a03a, side * .13, .225, .02);
      add(new THREE.BoxGeometry(.16, .03, .24), 0xd9a03a, side * .13, .015, .08); }
  } else {
    const plump = sp === 'pigeon' ? 1.18 : sp === 'crow' ? .92 : 1;
    add(new THREE.SphereGeometry(.5, 6, 4), s.body, 0, .40, 0, -.35, 0, 0, .62 * plump, .58, 1.05);
    add(new THREE.SphereGeometry(.5, 6, 3), s.belly, 0, .31, .14, -.35, 0, 0, .5 * plump, .42, .8);
    add(new THREE.SphereGeometry(.30, 5, 4), s.head, 0, .70, .42);
    add(new THREE.ConeGeometry(.09, sp === 'crow' ? .42 : .26, 5), 0x2b241c, 0, .68, .72, Math.PI / 2 + .18);
    add(new THREE.BoxGeometry(.34, .05, sp === 'crow' ? .85 : .62), s.wing,
      0, .44, -.62, sp === 'sparrow' ? -.5 : -.22); // tail, cocked on sparrows
    for (const side of [-1, 1]) // wings: flattened clay paddles past |x|=.16 hinge
      add(new THREE.SphereGeometry(.5, 5, 3), s.wing, side * .52, .50, -.05,
        0, side * .38, side * -.10, 1.05, .10, .52);
    for (const side of [-1, 1]) add(new THREE.CylinderGeometry(.035, .045, .34, 5), 0x4a3a2c, side * .13, .17, .04); // legs
  }
  const geo = mergeGeometries(parts)!; parts.forEach(g => g.dispose()); return geo; }
export class Birds { // registerPerch(p) adds scarecrow/tapri slots later
  readonly group = new THREE.Group();
  private birds: Bird[] = []; private perches: Perch[];
  private meshes = new Map<BirdSpecies, THREE.InstancedMesh>();
  private flap = new Map<BirdSpecies, THREE.InstancedBufferAttribute>();
  // Drive57 w09 cull bounds per species: geometry bounding sphere
  // (radius + centre height / horizontal offset, unscaled).
  private bounds = new Map<BirdSpecies, { r: number; cy: number; cxz: number }>();
  private rng: () => number; private heightAt: (x: number, z: number) => number;
  private onScatter?: BirdsOpts['onScatter'];
  private time = 0; private lodAcc = 0; private ambientT = 6; // ambient flight timer
  private dummy = new THREE.Object3D(); private tmp = new THREE.Vector3(); private tmp2 = new THREE.Vector3(); // scratch
  constructor(opts: BirdsOpts = {}) {
    let a = (opts.seed ?? 46028) >>> 0; // mulberry32, seeded scatter/wander
    this.rng = () => { a = a + 0x6D2B79F5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    this.heightAt = opts.heightAt ?? (() => 0); this.onScatter = opts.onScatter;
    this.perches = (opts.perches ?? defaultPerches()).map(p => ({ ...p }));
    for (const sp of SPECIES) {
      const n = opts.counts?.[sp] ?? SPEC[sp].n, geo = birdGeometry(sp);
      const flapAttr = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); // flap,fold,variant,gait
      flapAttr.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aFlap', flapAttr);
      // Drive60 w06: Lambert -> theme feather PBR (hero family).
      const mat = themeMaterial('feather',
        { side: THREE.DoubleSide, name: 'theme-feather-' + sp });
      mat.customProgramCacheKey = () => `birds-${sp}`; // w15: peacock train chunk
      const legTop = sp === 'peacock' ? .62 : sp === 'egret' ? .95
        : sp === 'chicken' ? .45 : .34;
      const legAmp = sp === 'chicken' || sp === 'peacock' ? .5
        : sp === 'egret' ? .4 : .35;
      mat.onBeforeCompile = sh => { sh.vertexShader = 'attribute vec4 aFlap;\n' +
        sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          if (aFlap.z < .5) {` + (sp === 'chicken' ? `
            if (transformed.y > 1.08) transformed.y = 1.08 + (transformed.y - 1.08) * .3;
            if (transformed.z < -.45 && transformed.y > .75) {
              transformed.y = .68 + (transformed.y - .75) * .35;
              transformed.z = -.45 + (transformed.z + .45) * .6; }` :
            sp === 'peacock' ? `
            if (transformed.z < -.55) { transformed.z = -.45 + (transformed.z + .45) * .3;
              transformed.y = .55 + (transformed.y - .55) * .5; transformed.x *= .55; }
            if (transformed.y > 1.7) transformed.y = 1.7 + (transformed.y - 1.7) * .5;` : '') + `
          }
          float flapA = aFlap.x;` + (sp === 'peacock' ? `
          flapA = max(flapA, -.85); // display droop, not wing collapse` : '') + `
          if (abs(transformed.x) > .16) { float d = abs(transformed.x) - .16;
            transformed.y += sin(flapA) * d - aFlap.y * d * .05;
            transformed.z -= aFlap.y * d * .55;
            transformed.x = sign(transformed.x) * (.16 + cos(flapA) * d); }` +
          (sp === 'peacock' ? `
          if (transformed.z < -.55) { // train display: aFlap.x = -.28 - raise
            float raise = clamp(-aFlap.x - .28, 0., 1.2) * smoothstep(.9, 1., aFlap.y);
            float dy = transformed.y - .55, dz = transformed.z + .45;
            transformed.y = .55 + dy * cos(raise) - dz * sin(raise);
            transformed.z = -.45 + dy * sin(raise) + dz * cos(raise);
            transformed.x *= 1. + .6 * sin(raise); }` : '') + `
          // Leg swing: merged legs rotate about hip, anti-phase; zone
          // excludes body core and train. Idle gait eases to k*pi = neutral.
          if (transformed.y < ${legTop} && abs(transformed.x) > .03
              && abs(transformed.x) < .22 && transformed.z > -.2 && transformed.z < .25) {
            float ph = aFlap.w + (transformed.x > 0. ? 3.14159 : 0.);
            float drop = ${legTop} - transformed.y;
            transformed.z += sin(ph) * ${legAmp} * drop;
            transformed.y += max(0., sin(ph)) * .18 * drop; }`); };
      attachThemeDetail(mat, 160); // w06 feather grain, wraps flap shader
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
      mesh.name = `birds-${sp}`;
      const tint = new THREE.Color();
      const henPal: [number, number, number][] = [[1.05, .8, .6], [.95, .95, .9],
        [.45, .42, .4], [1.1, .95, .75]]; // russet/white/black/buff hens
      for (let i = 0; i < n; i++) { const v = .86 + this.rng() * .26;
        if (sp === 'chicken' && i > 0 && i !== 6) { const c = henPal[i % 4];
          mesh.setColorAt(i, tint.setRGB(c[0], c[1], c[2])); }
        else if (sp === 'chicken') mesh.setColorAt(i, tint.setRGB(1.15, .75, .5));
        else if (sp === 'peacock' && i % 2 === 1) // peahen dull brown-green
          mesh.setColorAt(i, tint.setRGB(.62, .58, .38));
        else mesh.setColorAt(i, tint.setRGB(v, v * (0.97 + this.rng() * .05), v)); }
      this.meshes.set(sp, mesh); this.flap.set(sp, flapAttr); this.group.add(mesh);
      geo.computeBoundingSphere();
      const bs = geo.boundingSphere!;
      this.bounds.set(sp, { r: bs.radius, cy: bs.center.y,
        cxz: Math.hypot(bs.center.x, bs.center.z) });
      for (let i = 0; i < n; i++) this.birds.push({ sp, idx: i, state: 'perch',
        pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, roll: 0,
        fold: 1, perch: null, target: null, t: 0, phase: this.rng() * Math.PI * 2,
        delay: 0, hopTo: null, seedYaw: this.rng() * Math.PI * 2,
        display: 0, displayT: 0,
        // ford pair male+hen, johad male, peepal hen; murga + toka cockerel
        variant: sp === 'peacock' ? (i % 2 === 0 ? 1 : 0)
          : sp === 'chicken' ? (i === 0 ? 1 : i === 6 ? .7 : 0) : 1,
        scaleVar: sp === 'chicken' && i === 0 ? 1.1
          : sp === 'peacock' && i % 2 === 1 ? .92 : .92 + this.rng() * .16,
        gait: 0, fleeT: 0, fleeX: 0, fleeZ: 0, fleeSpeed: 0 });
    }
    this.placeInitial(); this.writeMatrices(); }
  registerPerch(p: Perch): void { this.perches.push({ ...p }); }
  private perchPos(p: Perch, out: THREE.Vector3): THREE.Vector3 { return out.set(p.x,
    p.kind === 'ground' ? this.heightAt(p.x, p.z) + p.y : p.y, p.z); }
  private freePerch(sp: BirdSpecies, near?: THREE.Vector3): Perch | null {
    const taken = new Set(this.birds.flatMap(b => [b.perch?.id, b.target?.id]));
    const cands = this.perches.filter(p => p.species.includes(sp) && !taken.has(p.id));
    if (!cands.length) return null;
    if (!near) return cands[Math.floor(this.rng() * cands.length)];
    const home = SPEC[sp].home;
    const score = (p: Perch) => (p.x - near.x) ** 2 + (p.z - near.z) ** 2
      + (home.includes(p.kind) ? 0 : 160); // habitat: pigeons/egrets to ground, etc.
    cands.sort((p, q) => score(p) - score(q));
    return cands[Math.floor(this.rng() * Math.min(6, cands.length))]; }
  private placeInitial(): void {
    // Spawn-visible (<5s): pigeons ground at chaupal + 4 circling it, sparrows
    // chhajja/clothesline/Dakghar, crows parapet/pole arm/peepal, parakeets
    // clothesline/parapet + 3 launched across, egrets white on johad shore,
    // peacocks at ford (cry anchor) / johad bund / peepal shade.
    const want: Record<BirdSpecies, [PerchKind, number][]> = {
      pigeon: [['ground', 11], ['roof', 2], ['eave', 1]],
      sparrow: [['eave', 6], ['wire', 3], ['ground', 3], ['rail', 1], ['post', 1]],
      crow: [['roof', 4], ['wire', 2], ['branch', 1], ['ground', 1]],
      peacock: [['ground', 4]],
      parakeet: [['wire', 5], ['branch', 4], ['roof', 2], ['eave', 1]],
      egret: [['ground', 6]],
      chicken: [['ground', 9]] };
    for (const b of this.birds) {
      let slot: Perch | null = null;
      for (const [kind, quota] of want[b.sp]) {
        if (this.birds.filter(o => o.sp === b.sp && o.perch?.kind === kind).length >= quota) continue;
        const taken = new Set(this.birds.map(o => o.perch?.id));
        slot = this.perches.find(p => p.kind === kind && p.species.includes(b.sp)
          && !taken.has(p.id)) ?? null;
        if (slot) break; }
      slot ??= this.freePerch(b.sp);
      if (!slot) { const s0 = SPEC[b.sp]; b.pos.set(s0.anchor[0], s0.orbitY, s0.anchor[1]);
        b.state = 'fly'; b.t = 6; continue; } // counts > slots: airborne, never origin
      b.perch = slot; this.perchPos(slot, b.pos);
      b.state = slot.kind === 'ground' ? 'ground' : 'perch';
      b.yaw = slot.yaw + (this.rng() - .5) * .9; }
    let launched = 0; // motion in the spawn frame, not just specks
    for (const b of this.birds) if (b.sp === 'pigeon' && b.state === 'ground' && launched < 4) {
      this.launch(b, b.pos.x - 6, b.pos.z + 8, 0); b.t = 9 + launched * 2; launched++; }
    let tota = 0; // parakeet crossing over chaupal toward johad/sarson anchor
    for (const b of this.birds) if (b.sp === 'parakeet' && b.state === 'perch' && tota < 3) {
      this.launch(b, b.pos.x - 6, b.pos.z + 8, tota * .18); b.t = 10 + tota * 2; tota++; } }
  private launch(b: Bird, tx: number, tz: number, delay: number): void {
    b.perch = null; b.target = null; b.hopTo = null; b.delay = delay;
    b.display = 0; b.displayT = 0;
    b.state = delay > 0 ? 'wait' : 'fly';
    b.t = b.sp === 'chicken' ? 2 + this.rng() * 1.6 // short flutter only
      : 5 + this.rng() * 6; b.fleeT = 0;
    const dx = b.pos.x - tx, dz = b.pos.z - tz, d = Math.hypot(dx, dz) || 1;
    const spread = (this.rng() - .5) * 1.1, cos = Math.cos(spread), sin = Math.sin(spread);
    b.vel.set(((dx / d) * cos - (dz / d) * sin) * 2.2,
      b.sp === 'chicken' ? 1.6 + this.rng() // reluctant flutter
        : b.sp === 'peacock' ? 1.9 + this.rng() * 1.1 // heavy burst
        : 2.6 + this.rng() * 1.6,
      ((dx / d) * sin + (dz / d) * cos) * 2.2);
    b.yaw = Math.atan2(b.vel.x, b.vel.z); }
  /** Ground-flee: run away wings half-open (chicken/peacock first response). */
  private flee(b: Bird, tx: number, tz: number): void {
    const dx = b.pos.x - tx, dz = b.pos.z - tz, d = Math.hypot(dx, dz) || 1;
    const spread = (this.rng() - .5) * .8, cos = Math.cos(spread), sin = Math.sin(spread);
    b.fleeX = (dx / d) * cos - (dz / d) * sin;
    b.fleeZ = (dx / d) * sin + (dz / d) * cos;
    b.fleeSpeed = b.sp === 'chicken' ? 2.8 + this.rng() * .8 : 1.6 + this.rng() * .5;
    b.fleeT = (3 + this.rng() * 4) / b.fleeSpeed; // 3-7m chicken, ~2-4m mor
    b.hopTo = null; b.displayT = 0; b.yaw = Math.atan2(b.fleeX, b.fleeZ); }
  /** Horn/shove/fast pass: seeded burst, stagger 0-.35s, then resettle.
   *  Radius scales per species (flush): egrets go early, peacocks hold. */
  scatter(x: number, z: number, radius = 18): number {
    let n = 0; const bySp = new Map<BirdSpecies, number>();
    for (const b of this.birds) {
      if (b.state === 'fly' || b.state === 'wait') continue;
      if (Math.hypot(b.pos.x - x, b.pos.z - z) > radius * SPEC[b.sp].flush) continue;
      // Chickens mostly run; peahens/mor run half the time, else burst up.
      if (b.state === 'ground' && ((b.sp === 'chicken' && this.rng() < .7)
          || (b.sp === 'peacock' && this.rng() < .5))) this.flee(b, x, z);
      else this.launch(b, x, z, this.rng() * .35);
      n++;
      bySp.set(b.sp, (bySp.get(b.sp) ?? 0) + 1); }
    for (const [sp, c] of bySp) this.onScatter?.(sp, c, x, z);
    return n; }
  /** Species perched/ground within earshot — gate audio on this (crow->caw,
   *  sparrow->chatter, peacock->cry, parakeet->screech, chicken->cluck/crow; koel has no visible
   *  bird, keep reserved; pigeon/egret silent). */
  audibleSpecies(x: number, z: number, earshot = 28): BirdSpecies[] {
    const seen = new Set<BirdSpecies>();
    for (const b of this.birds) if ((b.state === 'perch' || b.state === 'ground')
      && Math.hypot(b.pos.x - x, b.pos.z - z) <= earshot) seen.add(b.sp);
    return [...seen]; }
  /** Drive43: nearest perched/ground bird per species within
   *  earshot, WITH position — audibleSpecies() alone forced
   *  positionless calls (crow cawing from inside a house). Audio
   *  schedules species calls at these real positions. */
  audibleBirds(x: number, z: number, earshot = 34):
      { sp: BirdSpecies; x: number; z: number; dist: number }[] {
    const best = new Map<BirdSpecies,
      { sp: BirdSpecies; x: number; z: number; dist: number }>();
    for (const b of this.birds) {
      if (b.state !== 'perch' && b.state !== 'ground') continue;
      const dist = Math.hypot(b.pos.x - x, b.pos.z - z);
      if (dist > earshot) continue;
      const cur = best.get(b.sp);
      if (!cur || dist < cur.dist)
        best.set(b.sp, { sp: b.sp, x: b.pos.x, z: b.pos.z, dist });
    }
    return [...best.values()].sort((a2, b2) => a2.dist - b2.dist); }
  stats(): { draws: number; tris: number; birds: number; perched: number;
      ground: number; flying: number; displaying: number } {
    let tris = 0;
    for (const m of this.meshes.values()) { const g = m.geometry;
      tris += ((g.index ? g.index.count : g.attributes.position.count) / 3) * m.count; }
    const c = (s: State[]) => this.birds.filter(b => s.includes(b.state)).length;
    return { draws: [...this.meshes.values()].filter(m => m.visible && m.count > 0).length, tris: Math.round(tris), birds: this.birds.length, perched: c(['perch']),
      ground: c(['ground']), flying: c(['fly', 'land', 'wait']),
      displaying: this.birds.filter(b => b.display > .5).length }; }
  snapshot(): { sp: BirdSpecies; state: State; x: number; y: number; z: number;
      yaw: number; display: number; variant: number; flee: boolean;
      scratch: boolean }[] {
    return this.birds.map(b => ({ sp: b.sp, state: b.state, x: +b.pos.x.toFixed(3),
      y: +b.pos.y.toFixed(3), z: +b.pos.z.toFixed(3), yaw: +b.yaw.toFixed(3),
      display: +b.display.toFixed(3), variant: b.variant, flee: b.fleeT > 0,
      scratch: b.sp === 'chicken' && b.state === 'ground' && b.fleeT <= 0
        && !b.hopTo && Math.sin(this.time * .7 + b.phase * 5) > .3 })); }
  /** Drive57 w09: frustum-compact every species pool for this frame
   *  (faunaCull contract: after step, camera final, before render).
   *  Birds cast no shadow, so no shadow-keep. Sphere radius covers
   *  the scaled geometry plus wing-flap/train shader spread. */
  cull(cam: THREE.PerspectiveCamera): void {
    const frustum = cameraFrustum(cam);
    for (const sp of SPECIES) {
      const mesh = this.meshes.get(sp); if (!mesh) continue;
      const bd = this.bounds.get(sp)!, sc0 = SPEC[sp].scale;
      const live: number[] = [];
      for (const b of this.birds) {
        if (b.sp !== sp) continue;
        const sc = sc0 * b.scaleVar;
        if (sphereLive(frustum, b.pos.x, b.pos.y + bd.cy * sc, b.pos.z,
            (bd.r + bd.cxz) * sc * 1.25 + .15)) live.push(b.idx);
      }
      compactInstances(mesh, live, [this.flap.get(sp)!]);
    }
  }
  step(dt: number, player: BirdPlayer): void {
    if (!(dt > 0)) return;
    // LOD by nearest bird (w15 habitats span ford..johad, not one anchor):
    // frozen >120m from every bird, 4Hz tick 60-120m (L7 shared rule).
    let nearD = Infinity;
    for (const b of this.birds)
      nearD = Math.min(nearD, Math.hypot(b.pos.x - player.x, b.pos.z - player.z));
    if (nearD > 120) return;
    // Drive52 w01: the accumulated LOD dt must be simulated in full, in
    // <=.05s substeps (same step cap as the near path). Passing the 0.25s
    // accumulation through the .05 cap discarded 80% of simulated time,
    // so birds crawled at ~1/5 speed in the 60-120m band. Matrices are
    // still written once, after the last substep.
    let total = Math.min(dt, .05);
    if (nearD > 60) { this.lodAcc += dt; if (this.lodAcc < .25) return;
      total = Math.min(this.lodAcc, .3); this.lodAcc = 0; }
    for (let rem = total; rem > 1e-9; rem -= Math.min(.05, rem))
      this.tick(Math.min(.05, rem), player);
    this.writeMatrices(); }
  private tick(dt: number, player: BirdPlayer): void {
    this.time += dt;
    const speed = Math.abs(player.speed ?? 0); // hero gentler than a fast gaadi
    const radius = player.onFoot ? 5 : speed > 3 ? Math.min(18, 8 + speed * .4) : 0;
    if (radius > 0) for (const b of this.birds)
      if ((b.state === 'perch' || b.state === 'ground') && b.t <= 0
        && Math.hypot(b.pos.x - player.x, b.pos.z - player.z) < radius * SPEC[b.sp].flush
        && (b.state === 'ground' || b.pos.y < 4.5)) { // roof birds watch you pass
        if (b.state === 'ground' && b.fleeT <= 0
            && (b.sp === 'peacock' || (b.sp === 'chicken'
              && (player.onFoot || speed < 8 || this.rng() < .5))))
          this.flee(b, player.x, player.z); // part and run, no explosion
        else if (b.fleeT <= 0) this.launch(b, player.x, player.z, this.rng() * .3); }
    this.ambientT -= dt; // one short relocation flight every ~8-15s
    if (this.ambientT <= 0) { this.ambientT = 8 + this.rng() * 7;
      const idle = this.birds.filter(b => (b.state === 'perch' || b.state === 'ground')
        && b.sp !== 'chicken' && b.sp !== 'peacock'); // murgi/mor never ambient-fly
      if (idle.length) { const b = idle[Math.floor(this.rng() * idle.length)];
        this.launch(b, b.pos.x + (this.rng() - .5) * 8, b.pos.z + (this.rng() - .5) * 8, 0);
        b.t = 3.5 + this.rng() * 3; } }
    for (const b of this.birds) this.stepBird(b, dt, player); }
  private stepBird(b: Bird, dt: number, player: BirdPlayer): void {
    const s = SPEC[b.sp]; b.t -= dt;
    if (b.state === 'wait') { b.delay -= dt; if (b.delay <= 0) b.state = 'fly'; return; }
    if (b.state === 'perch' || b.state === 'ground') {
      const fleeing = b.fleeT > 0;
      b.fold += ((fleeing ? .45 : 1) - b.fold) * Math.min(1, dt * 5); // half-open run
      b.roll *= .8;
      let moving = 0; // ground speed this tick: drives gait/head-bob
      // Peacock display (males only): to nearest peahen, else player <18m;
      // no audience = no display. Stepped turn + strut arc, no clock-spin.
      if (b.sp === 'peacock' && b.state === 'ground') {
        let aud: { x: number; z: number } | null = null, audD = 25;
        for (const o of this.birds) if (o.sp === 'peacock' && o.variant < .5
            && o.state === 'ground') { const d = Math.hypot(o.pos.x - b.pos.x, o.pos.z - b.pos.z);
          if (d < audD) { audD = d; aud = o.pos; } }
        if (!aud && Math.hypot(player.x - b.pos.x, player.z - b.pos.z) < 18) aud = player;
        if (b.variant < .5 || fleeing) b.displayT = 0;
        else if (b.displayT > 0) { b.displayT -= dt;
          if (aud) { let dy = Math.atan2(aud.x - b.pos.x, aud.z - b.pos.z) - b.yaw;
            dy = Math.atan2(Math.sin(dy), Math.cos(dy));
            b.yaw += THREE.MathUtils.clamp(dy, -dt * .5, dt * .5); }
          b.pos.x += Math.sin(b.yaw) * dt * .12; b.pos.z += Math.cos(b.yaw) * dt * .12;
          moving = .12; }
        else if (aud && this.rng() < dt / 40) b.displayT = 6 + this.rng() * 3;
        const target = b.displayT > 0 ? 1.15 : 0;
        b.display += (target - b.display) * Math.min(1, dt * 1.6); }
      const scratching = b.sp === 'chicken' && b.state === 'ground' && !fleeing
        && !b.hopTo && Math.sin(this.time * .7 + b.phase * 5) > .3;
      const peck = b.state === 'ground' && b.display < .2 && !fleeing
        ? Math.max(0, Math.sin(this.time * s.peckHz + b.phase * 3)) ** 6 : 0;
      b.pitch = (b.sp === 'sparrow' ? -.06 : b.sp === 'peacock' ? -.18
          : b.sp === 'egret' ? -.1 : b.sp === 'chicken' ? -.12 : .10)
        + peck * s.peckAmp * (scratching ? 1.3 : 1)
        + Math.sin(this.time * 1.7 + b.phase) * .05; // peck/scratch + tail-flick
      if (scratching) b.roll = Math.sin(this.time * 11 + b.phase) * .14; // one-leg scratch
      if (!fleeing && b.display < .2)
        b.yaw += Math.sin(this.time * .23 + b.seedYaw) * dt * .35;
      if (b.state === 'ground' && fleeing) { // run, wings half-open, then settle
        b.fleeT -= dt; moving = b.fleeSpeed;
        b.pos.x += b.fleeX * dt * b.fleeSpeed; b.pos.z += b.fleeZ * dt * b.fleeSpeed;
        b.pos.y = this.heightAt(b.pos.x, b.pos.z) + .05
          + Math.abs(Math.sin(b.gait)) * .03;
        b.yaw = Math.atan2(b.fleeX, b.fleeZ); b.pitch = -.05;
        if (b.fleeT <= 0) b.t = 2; } // settle grace vs proximity re-trigger
      else if (b.state === 'ground' && b.display < .2) { // wander, home slot
        if (!b.hopTo && !scratching && this.rng() < dt * .25 && b.perch) {
          this.perchPos(b.perch, this.tmp);
          let tx = this.tmp.x + (this.rng() - .5) * 2 * s.wander;
          let tz = this.tmp.z + (this.rng() - .5) * 2 * s.wander;
          if (b.sp === 'chicken') { // flock-biased, clamped to home yard
            let cx = 0, cz = 0, cn = 0;
            for (const o of this.birds) if (o.sp === 'chicken' && o.state === 'ground'
                && Math.hypot(o.pos.x - this.tmp.x, o.pos.z - this.tmp.z) < 6) {
              cx += o.pos.x; cz += o.pos.z; cn++; }
            if (cn) { tx = tx * .45 + (cx / cn) * .55; tz = tz * .45 + (cz / cn) * .55; }
            const hd = Math.hypot(tx - this.tmp.x, tz - this.tmp.z);
            if (hd > 3.2) { tx = this.tmp.x + (tx - this.tmp.x) / hd * 3.2;
              tz = this.tmp.z + (tz - this.tmp.z) / hd * 3.2; } }
          b.hopTo = new THREE.Vector3(tx, this.tmp.y, tz); }
        if (b.hopTo) { this.tmp.copy(b.hopTo).sub(b.pos); this.tmp.y = 0;
          const d = this.tmp.length();
          if (d < .08) { b.pos.y = b.hopTo.y; b.hopTo = null; }
          else { b.yaw = Math.atan2(this.tmp.x, this.tmp.z); moving = s.hop;
            b.pos.addScaledVector(this.tmp.normalize(), Math.min(d, dt * s.hop));
            b.pos.y = (b.perch ? this.perchPos(b.perch, this.tmp2).y : b.pos.y)
              + Math.abs(Math.sin(this.time * 9 + b.phase)) * .02; } }
        // Ground separation: no interpenetration at a slot/flock.
        for (const o of this.birds) { if (o === b || o.state !== 'ground') continue;
          const dx = b.pos.x - o.pos.x, dz = b.pos.z - o.pos.z, d2 = dx * dx + dz * dz;
          if (d2 > 1e-4 && d2 < .12) { const d = Math.sqrt(d2), push = (.35 - d) * dt * 2;
            b.pos.x += dx / d * push; b.pos.z += dz / d * push; } } }
      // Gait: stride-matched phase while moving, ease to neutral at idle.
      if (moving > 0) { b.gait += dt * moving * (b.sp === 'chicken' ? 19
          : b.sp === 'peacock' ? 10 : 14);
        if (b.sp === 'chicken' || b.sp === 'peacock')
          b.pitch += Math.sin(b.gait * 2) * .07; } // head-bob synced to steps
      else { const k = Math.round(b.gait / Math.PI) * Math.PI;
        b.gait += (k - b.gait) * Math.min(1, dt * 6); }
      return; }
    b.fold = Math.max(0, b.fold - dt * 4);
    if (b.state === 'fly' && b.t <= 0) { // resettle, never onto the daakiya
      const slot = this.freePerch(b.sp, b.pos);
      if (slot && Math.hypot(slot.x - player.x, slot.z - player.z)
          > (slot.kind === 'ground' ? 6 : 3)) { b.target = slot; b.state = 'land'; b.t = 9; }
      else b.t = 2.5; }
    const accel = this.tmp.set(0, 0, 0);
    if (b.state === 'land' && b.target) {
      this.perchPos(b.target, this.tmp2);
      const d = this.tmp2.distanceTo(b.pos);
      // Touchdown: ease the last stretch onto the slot, snap only the final
      // <=.035m. (A comment once ate `b.target = null; b.pos.copy(...)`,
      // leaving birds up to .42m off-slot — hovering/sunk into the perch —
      // then teleporting in y on the first ground hop; restoring the snap
      // alone teleports up to .42m in one frame instead.)
      if (d < (b.target.kind === 'ground' ? .42 : .22)) {
        if (d > .035) { const k = Math.min(1, dt * 7); // guided settle
          b.pos.lerp(this.tmp2, k); b.vel.multiplyScalar(1 - k);
          b.fold += (1 - b.fold) * Math.min(1, dt * 5); // wings tuck
          let dy = b.target.yaw - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          b.yaw += dy * k; b.pitch *= 1 - k; b.roll *= 1 - k; return; }
        b.perch = b.target; b.target = null; b.pos.copy(this.tmp2);
        b.vel.set(0, 0, 0); b.state = b.perch.kind === 'ground' ? 'ground' : 'perch';
        b.yaw = b.perch.yaw + (this.rng() - .5) * .8; b.t = 2; return; } // settle grace
      this.tmp2.y += Math.min(1.4, d * .25); // flare in from above the slot
      accel.copy(this.tmp2).sub(b.pos).normalize()
        .multiplyScalar(Math.min(s.cruise, 1.6 + d * .9)).sub(b.vel).multiplyScalar(2.2);
      if (b.t <= 0) { b.target = null; b.state = 'fly'; b.t = 3; } // slot lost, retry
    } else { // boid: habitat orbit + cohesion/alignment/separation (same flock)
      const ang = this.time * (s.cruise / s.orbitR) * (b.sp === 'crow' ? -1 : 1) + b.phase;
      this.tmp2.set(s.anchor[0] + Math.cos(ang) * s.orbitR,
        s.orbitY + Math.sin(this.time * .5 + b.phase) * 1.6,
        s.anchor[1] + Math.sin(ang) * s.orbitR);
      accel.copy(this.tmp2).sub(b.pos).multiplyScalar(.55);
      let n = 0, cx = 0, cy = 0, cz = 0, vx = 0, vy = 0, vz = 0;
      for (const o of this.birds) {
        if (o === b || o.sp !== b.sp || (o.state !== 'fly' && o.state !== 'land')) continue;
        n++; cx += o.pos.x; cy += o.pos.y; cz += o.pos.z;
        vx += o.vel.x; vy += o.vel.y; vz += o.vel.z;
        const dx = b.pos.x - o.pos.x, dy = b.pos.y - o.pos.y, dz = b.pos.z - o.pos.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > .01 && d2 < 6.25) { accel.x += dx / d2 * 2.4; accel.y += dy / d2 * 2.4;
          accel.z += dz / d2 * 2.4; } }
      if (n > 0) { // cohesion toward flock centroid, alignment to mean velocity
        accel.x += (cx / n - b.pos.x) * s.coh * .35;
        accel.y += (cy / n - b.pos.y) * s.coh * .35;
        accel.z += (cz / n - b.pos.z) * s.coh * .35;
        accel.x += (vx / n - b.vel.x) * s.ali * .6;
        accel.y += (vy / n - b.vel.y) * s.ali * .6;
        accel.z += (vz / n - b.vel.z) * s.ali * .6; }
      accel.y += Math.sin(this.time * s.flapHz * Math.PI + b.phase) * .7; // flap bob
      accel.y -= b.vel.y * (b.sp === 'chicken' ? 1.4 : .35); // vertical damping
      if (b.pos.y > s.orbitY + 6) accel.y -= (b.pos.y - s.orbitY - 6) * 2; } // soft ceiling
    const maxA = b.state === 'land' ? 14 : 9;
    if (accel.lengthSq() > maxA * maxA) accel.setLength(maxA);
    b.vel.addScaledVector(accel, dt);
    const sp = b.vel.length(), cap = b.state === 'land' ? s.cruise : s.max;
    if (sp > cap) b.vel.multiplyScalar(cap / sp);
    else if (sp < 2.4 && b.state === 'fly') b.vel.setLength(2.4);
    if (b.sp === 'chicken') b.vel.y = THREE.MathUtils.clamp(b.vel.y, -2.2, 2.2);
    b.pos.addScaledVector(b.vel, dt);
    // Feet-origin floor: +.35 here popped ground birds (slot y .05) up
    // .30m in one frame on flush takeoff; +.02 is ground contact.
    b.pos.y = Math.max(b.pos.y, this.heightAt(b.pos.x, b.pos.z) + .02);
    if (sp > .5) { const targetYaw = Math.atan2(b.vel.x, b.vel.z);
      let dy = targetYaw - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      b.yaw += dy * Math.min(1, dt * 5);
      b.roll += (THREE.MathUtils.clamp(-dy * 1.6, -.85, .85) - b.roll) * Math.min(1, dt * 4);
      b.pitch = THREE.MathUtils.clamp(-Math.asin(b.vel.y / Math.max(sp, .1)), -.7, .8); } }
  private writeMatrices(): void {
    for (const b of this.birds) {
      const s = SPEC[b.sp], d = this.dummy;
      d.position.copy(b.pos); d.rotation.order = 'YXZ';
      d.rotation.set(b.pitch, b.yaw, b.roll);
      const sc = s.scale * b.scaleVar;
      d.scale.set(sc * (1 - b.fold * .48), sc, sc); // folded = tucked
      d.updateMatrix(); this.meshes.get(b.sp)!.setMatrixAt(b.idx, d.matrix);
      const glide = s.flapDuty >= 1 ? 1 // flap-glide duty; sparrow/peacock bound/burst
        : (1 - s.flapDuty) + s.flapDuty * Math.max(0, Math.sin(this.time * .45 + b.phase * 2));
      const shiver = b.display > .5 ? Math.sin(this.time * 16 + b.phase) * .03 : 0;
      this.flap.get(b.sp)!.setXYZW(b.idx, b.fold > .5 ? -.28 - b.display - shiver
        : b.fleeT > 0 ? .35 + Math.sin(this.time * 13 + b.phase) * .25 // half-open run
        : Math.sin(this.time * s.flapHz * Math.PI * 2 + b.phase) * .95 * glide - .1,
        b.fold, b.variant, b.gait); }
    for (const m of this.meshes.values()) m.instanceMatrix.needsUpdate = true;
    for (const f of this.flap.values()) f.needsUpdate = true; }
  dispose(): void { for (const m of this.meshes.values()) { m.geometry.dispose();
      (m.material as THREE.Material).dispose(); this.group.remove(m); }
    this.meshes.clear(); this.birds = []; } }
export function initBirds(scene: THREE.Scene, opts: BirdsOpts = {}): Birds { // init/step/dispose
  const b = new Birds(opts); scene.add(b.group); return b; }
