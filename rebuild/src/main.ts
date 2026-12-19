import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Vehicle, SPECS, type VehicleId, type Readout } from './sim/vehicles';
import { Suspension } from './sim/suspension';
import { MASS, vehicleImpact, scrapeFriction, circleBoxPush, circleCirclePush, buildingSpeedKeep } from './sim/collision';
import { LOOP, heightAt } from './world/height';
import { ChaseCamera } from './camera/chase';
import { buildWorld, colliders, boxColliders } from './world/testLoop';
import { vehicleMesh, personMesh, preloadVehicles, loadErrors, type Person } from './world/assets';
import { GameAudio } from './ui/audio';
import { mountTouch } from './ui/touch';
const audio = new GameAudio();

const params = new URLSearchParams(location.search);
const AUTO = params.has('auto'); // hands-off proof drive: ?auto=1
const TALK = params.has('talk'); // dialogue two-shot proof: ?talk=1 (see bottom)
const DEBUG = params.has('debug'); // ?debug=1: yaw/g/fps/draws line in HUD (hidden in normal play)
const COARSE = matchMedia('(pointer:coarse)').matches; // touch labels in the controls hint

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; // h14: Neutral left paint/glass dead; ACES+env below
renderer.toneMappingExposure = 1.15;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
const { sun, trees } = buildWorld(scene);
const cam = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, .1, 700);
const chase = new ChaseCamera(cam);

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
if (!AUTO && !TALK && !params.has('fresh')) { try {
  // Drive9: versioned key, fresh Tacoma spawn for the drive9 gate.
  // Read drive9, drop older keys (drive8/drive7/legacy).
  localStorage.removeItem('daakiya-save-drive8'); localStorage.removeItem('daakiya-save-drive7');
  localStorage.removeItem('daakiya-save');
  const sv = JSON.parse(localStorage.getItem('daakiya-save-drive9') || 'null');
  const IDS = ['pickup','cycle','tractor','scooter','auto','truck'];
  if (sv && isFinite(sv.x) && isFinite(sv.z) && IDS.includes(sv.id)) {
    v.switch(sv.id); v.x = Math.max(-190, Math.min(190, sv.x)); v.z = Math.max(-150, Math.min(150, sv.z));
    v.heading = isFinite(sv.heading) ? sv.heading : v.heading;
    savedMission = sv; savedShor = isFinite(sv.shor) ? Math.max(0, Math.min(100, sv.shor)) : 0; chase.yaw = v.heading;
  } else if (sv) localStorage.removeItem('daakiya-save-drive9'); // corrupt/legacy: never brick
} catch { try { localStorage.removeItem('daakiya-save-drive9'); } catch {} } }
if (params.has('at')) { const [ax, az, ah] = (params.get('at') || '').split(',').map(Number);
  if (isFinite(ax) && isFinite(az)) { v.x = ax; v.z = az; if (isFinite(ah)) v.heading = ah; chase.yaw = v.heading; } } // proof-shot placement
void preloadVehicles(); // drive3: all 6 GLBs up front, 1-6 never shows a fallback
let mesh = vehicleMesh(v.id); scene.add(mesh);
const susp = new Suspension(SPECS[v.id].suspHz, SPECS[v.id].suspTravel,
  SPECS[v.id].wheelbase, SPECS[v.id].track, SPECS[v.id].axleF, SPECS[v.id].axleR);
let suspPose = susp.step(1 / 60, v.x, v.z, v.heading, heightAt, 0, 0, 0);
let axleLoadFs = 1, axleLoadRs = 1; // drive9 smoothed per-axle loads
let onFoot = false;
const hero: Person = personMesh('assets/hero.glb');
hero.group.visible = false; scene.add(hero.group);
const parked: { mesh: THREE.Group; id: VehicleId; x: number; z: number; heading: number; vx: number; vz: number; yawVel: number }[] = []; // Drive7: bailed vehicles keep rolling + collide
// h14: restore parked fleet + on-foot state from save (see save writer below)
if (savedMission && Array.isArray(savedMission.parked)) {
  const IDS2 = ['pickup','cycle','tractor','scooter','auto','truck'];
  for (const p of savedMission.parked.slice(0, 6)) {
    if (!p || !IDS2.includes(p.id) || !isFinite(p.x) || !isFinite(p.z)) continue;
    const px = Math.max(-190, Math.min(190, p.x)), pz = Math.max(-150, Math.min(150, p.z));
    const m = vehicleMesh(p.id); m.position.set(px, .06, pz); m.rotation.y = isFinite(p.heading) ? p.heading : 0;
    scene.add(m); parked.push({ mesh: m, id: p.id, x: px, z: pz, heading: m.rotation.y, vx: 0, vz: 0, yawVel: 0 });
  }
  if (savedMission.onFoot) { onFoot = true; hero.group.visible = true; scene.remove(mesh);
    // h14 verifier: toggleFoot already parked this vehicle before saving —
    // spawning another copy duplicated it every reload. Reuse the parked
    // entry; only spawn beside the hero if the save has none (legacy).
    const mine = parked.filter(p => p.id === v.id)
      .sort((a, b) => Math.hypot(a.x - v.x, a.z - v.z) - Math.hypot(b.x - v.x, b.z - v.z))[0];
    if (mine) mesh = mine.mesh;
    else { const m = vehicleMesh(v.id);
      const px = v.x - Math.cos(v.heading) * 1.6, pz = v.z + Math.sin(v.heading) * 1.6;
      m.position.set(px, .06, pz); m.rotation.y = v.heading; scene.add(m);
      parked.push({ mesh: m, id: v.id, x: px, z: pz, heading: v.heading, vx: 0, vz: 0, yawVel: 0 }); mesh = m; } }
}

const keys = new Set<string>();
mountTouch(keys, {
  onTap: () => { void audio.resume(); if (!onFoot && v.id === 'cycle') v.tap(performance.now() / 1000); },
  onAction: code => { void audio.resume();
    if (code === 'KeyF') toggleFoot(); else if (code === 'KeyE') tryEnter(); else if (code === 'KeyQ') tryShove(); else if (code === 'KeyV') cycleVehicle();
    else if (code === 'KeyH') audio.horn(); else if (code === 'Escape' && dlg) closeDlg(); }, // drive8 touch horn/dialogue-close
});
let shor = savedShor, saveT = 0, msg = '', msgT = 0;
const say = (s: string) => { msg = s; msgT = 4; };

addEventListener('pointerdown', () => void audio.resume());
addEventListener('keydown', e => { void audio.resume();
  if (e.repeat) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if ((e.code === 'KeyW' || e.code === 'ArrowUp') && !onFoot && v.id === 'cycle') v.tap(performance.now() / 1000);
  const map: Record<string, VehicleId> = {
    Digit1: 'pickup', Digit2: 'cycle', Digit3: 'tractor',
    Digit4: 'scooter', Digit5: 'auto', Digit6: 'truck',
  };
  if (dlg) { // talking: only advance/close, never enter/shove/switch
    if (e.code === 'Escape') closeDlg();
    else if (e.code === 'KeyT' || e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') advanceDlg();
    return;
  }
  if (e.code === 'KeyT' && onFoot && nearNpc) { startDlg(nearNpc); return; }
  if (map[e.code]) switchVehicle(map[e.code]); // Drive6: 1-6 also on foot (Ratin: change cars in same test)
  if (e.code === 'KeyF') toggleFoot();
  if (e.code === 'KeyE') tryEnter();
  if (e.code === 'KeyQ') tryShove();
  if (e.code === 'KeyH') audio.horn();
  if (e.code === 'KeyM') audio.setMuted((window as any).__muted = !(window as any).__muted);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

let drag = false;
addEventListener('pointerdown', () => drag = true);
addEventListener('pointerup', () => { drag = false; chase.releaseDrag(); });
addEventListener('pointermove', e => { if (drag && !dlg) chase.drag(e.movementX, e.movementY, performance.now() / 1000); });

const VEHICLE_ORDER: VehicleId[] = ['pickup', 'cycle', 'tractor', 'scooter', 'auto', 'truck'];
function cycleVehicle() { // touch gaadi button = 1-6 for coarse pointers
  switchVehicle(VEHICLE_ORDER[(VEHICLE_ORDER.indexOf(v.id) + 1) % VEHICLE_ORDER.length]);
}
// ---- Drive8 integration helpers ----
// Parked fleet cap: 1-6 swapping used to grow the fleet without limit.
const PARKED_MAX = 6;
function capParked() {
  while (parked.length > PARKED_MAX) { // despawn oldest, but say so (drive9: silent vanish)
    const gone = parked.shift()!;
    scene.remove(gone.mesh);
    say('Fleet full — purani ' + gone.id + ' hat gayi');
  }
}
function addParked(p: typeof parked[number]) { parked.push(p); capParked(); }

// Deepest footprint-circle contact between vehicle A and B, or null.
// Normal points from B toward A. margin inflates both radii (clearance
// tests); pen is overlap depth including margin.
function footprintContact(ax: number, az: number, ah: number, aid: VehicleId,
                          bx: number, bz: number, bh: number, bid: VehicleId, margin = 0) {
  const af = FOOTPRINT[aid], bf = FOOTPRINT[bid];
  const afx = Math.sin(ah), afz = Math.cos(ah), bfx = Math.sin(bh), bfz = Math.cos(bh);
  let best: { cx: number; cz: number; nx: number; nz: number; pen: number } | null = null;
  for (const ao of [af.half, 0, -af.half]) for (const bo of [bf.half, 0, -bf.half]) {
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
function poseClear(x: number, z: number, heading: number, id: VehicleId, includePlayerPose = false) {
  const fp = FOOTPRINT[id], fx = Math.sin(heading), fz = Math.cos(heading);
  for (const off of [fp.half, 0, -fp.half]) {
    const cx = x + fx * off, cz = z + fz * off;
    for (const c of colliders) if (circleCirclePush(cx, cz, fp.r + .12, c)) return false;
    for (const b of boxColliders) if (circleBoxPush(cx, cz, fp.r + .12, b)) return false;
  }
  // Drive9: never spawn on a villager or on the hero himself.
  for (const off of [fp.half, 0, -fp.half]) {
    const cx = x + fx * off, cz = z + fz * off;
    for (const n of npcs) if (Math.hypot(cx - n.x, cz - n.z) < fp.r + .55) return false;
    if (onFoot && Math.hypot(cx - v.x, cz - v.z) < fp.r + .55) return false;
  }
  for (const p of parked) if (footprintContact(x, z, heading, id, p.x, p.z, p.heading, p.id, .25)) return false;
  for (const t of traffic) { const q = trafficPoseKnocked(t);
    if (footprintContact(x, z, heading, id, q.x, q.z, q.heading, t.id, .25)) return false; }
  if (includePlayerPose && footprintContact(x, z, heading, id, v.x, v.z, v.heading, v.id, .25)) return false;
  return true;
}
// Search a small local grid around a candidate spawn; null = nowhere
// clear (caller refuses with a prompt instead of spawning overlapped).
function findClearPose(x: number, z: number, heading: number, id: VehicleId, includePlayerPose = false) {
  const fx = Math.sin(heading), fz = Math.cos(heading), lx = fz, lz = -fx;
  const offs: [number, number][] = [[0, 0], [2.4, 0], [-2.4, 0], [0, 3.2], [0, -3.2],
    [3.6, 2.2], [-3.6, 2.2], [3.6, -2.2], [-3.6, -2.2], [0, 6.5], [0, -6.5], [6.5, 0], [-6.5, 0]];
  for (const [lat, fwd] of offs) {
    const cx = x + lx * lat + fx * fwd, cz = z + lz * lat + fz * fwd;
    if (poseClear(cx, cz, heading, id, includePlayerPose)) return { x: cx, z: cz };
  }
  return null;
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
    for (const off of [fp.half, 0, -fp.half]) {
      const d = Math.hypot(x - (q.x + fx * off), z - (q.z + fz * off));
      if (d < fp.r + .35) pen += fp.r + .35 - d;
    }
  }
  return pen;
}
// Enter a parked vehicle (E key and same-id 1-6 on foot share this).
// Drive8: camera eases behind the vehicle (alignTo), no 180° snap.
function enterParked(p: typeof parked[number]) {
  const i = parked.indexOf(p); if (i >= 0) parked.splice(i, 1);
  mesh = p.mesh; if (!mesh.parent) scene.add(mesh); // never enter an invisible vehicle
  mesh.rotation.x = 0; mesh.rotation.z = 0;
  v.switch(p.id); v.x = p.x; v.z = p.z; v.heading = p.heading;
  // Drive9: carry the full rolling velocity — forward part is road
  // speed, lateral remainder stays as slide (was: magnitude folded
  // into speed, sideways roll became forward surge / vanished).
  const pfx = Math.sin(p.heading), pfz = Math.cos(p.heading);
  v.speed = p.vx * pfx + p.vz * pfz;
  v.slideX = p.vx - v.speed * pfx; v.slideZ = p.vz - v.speed * pfz;
  v.steer = 0; v.slip = 0;
  susp.reset(SPECS[v.id].suspHz, SPECS[v.id].suspTravel, SPECS[v.id].wheelbase, SPECS[v.id].track, SPECS[v.id].axleF, SPECS[v.id].axleR);
  onFoot = false; hero.group.visible = false;
  chase.alignTo(v.heading); resetInterp();
}

function switchVehicle(id: VehicleId) {
  if (dlg) return; // drive9: touch V bypassed the keydown dialogue guard
  if (id === v.id && !onFoot) return;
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
    if (mine && Math.hypot(mine.x - v.x, mine.z - v.z) < 15) {
      if (Math.hypot(mine.vx, mine.vz) > 3.5) { say(id + ' abhi ludhak rahi hai — rukne do'); return; }
      enterParked(mine); say('Back in the ' + id); return;
    }
  }
  // Drive7: the old vehicle STAYS in the world where it is (rolling if
  // moving); the new gaadi spawns stopped beside it. Drive8: the spawn
  // pose is overlap-checked (walls/fleet/traffic) BEFORE mutating any
  // state — nowhere clear = refuse with a prompt, nothing changes.
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
  const cand = onFoot ? { x: v.x + fx * 2.5, z: v.z + fz * 2.5 }
                      : { x: v.x + fz * 3.2, z: v.z - fx * 3.2 }; // beside the old gaadi
  const spot = findClearPose(cand.x, cand.z, v.heading, id, !onFoot);
  if (!spot) {
    say(COARSE ? 'Jagah nahi hai — thoda aage badho, phir 🚗 dabao'
               : 'Jagah nahi hai — thoda aage badho, phir 1-6 dabao');
    return;
  }
  if (onFoot) { onFoot = false; hero.group.visible = false; }
  else {
    const vel = v.velocity();
    addParked({ mesh, id: v.id, x: v.x, z: v.z, heading: v.heading,
      vx: vel.vx, vz: vel.vz, yawVel: 0 });
  }
  v.x = spot.x; v.z = spot.z;
  v.speed = 0; v.slideX = 0; v.slideZ = 0;
  v.switch(id); v.steer = 0; v.slip = 0;
  susp.reset(SPECS[id].suspHz, SPECS[id].suspTravel, SPECS[id].wheelbase, SPECS[id].track, SPECS[id].axleF, SPECS[id].axleR);
  mesh = vehicleMesh(id); scene.add(mesh);
  say('Gaadi: ' + id + ' · F bahar niklo');
  resetInterp();
}
function toggleFoot() { if (dlg) return;
  if (onFoot) { say(COARSE ? 'Gaadi ke paas jaake E dabao' : 'Walk to a vehicle and press E to enter'); return; }
  // Drive6: F always works. Slow = step out; fast = GTA bail, hero
  // carries momentum and stumbles to a stop (was: blocked >7km/h, so
  // Ratin could not get out and see the character).
  // Drive8: exit side is checked — both sides scored against walls and
  // vehicle footprints, clearest wins (was: blind left, could land
  // inside a house or in the traffic lane).
  mesh.rotation.x = 0; mesh.rotation.z = 0; v.slip = 0;
  const lx = Math.cos(v.heading), lz = -Math.sin(v.heading); // left/driver side first
  const vehPose = { x: v.x, z: v.z, heading: v.heading, id: v.id };
  let bestOff = 1.9, bestPen = Infinity;
  for (const off of [1.9, -1.9, 2.6, -2.6, 1.4, -1.4]) {
    const pen = heroPenalty(v.x + lx * off, v.z + lz * off, vehPose);
    if (pen < bestPen - 1e-6) { bestPen = pen; bestOff = off; }
    if (bestPen <= 0) break;
  }
  onFoot = true;
  { const vel = v.velocity(); // Drive7: bailed gaadi rolls on, collides, can be re-entered
    addParked({ mesh, id: v.id, x: v.x, z: v.z, heading: v.heading, vx: vel.vx, vz: vel.vz, yawVel: 0 }); }
  const bailSpeed = v.speed;
  const bailVel = v.velocity(); // drive9: full velocity incl. slide, not just road speed
  v.x += lx * bestOff; v.z += lz * bestOff; // clearest side, clear of the bodywork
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
  hero.group.visible = true;
  say(Math.abs(bailSpeed) > 2
    ? (COARSE ? 'Bail! Sambhal ke — E enter, 🚗 gaadi badlo' : 'Bail! Sambhal ke — E to enter, 1-6 gaadi badlo')
    : (COARSE ? 'On foot — E enter, 🚗 gaadi badlo, Q shove' : 'On foot — E to enter a vehicle, 1-6 gaadi badlo, Q shove'));
  resetInterp();
}

// Traffic: ellipse loop, left-hand lane offset, true tangent heading,
// per-vehicle cruise speed, brakes when player is ahead-close.
// Hijacking removes a vehicle from traffic, so a capped replacement is
// queued and respawned far from the player after a delay (never pop-in
// nearby, never more than TRAFFIC_MAX on the loop).
const TRAFFIC_MAX = 4, TRAFFIC_RESPAWN_DELAY = 8; // seconds
interface Traffic {
  mesh: THREE.Group; a: number; cruise: number; id: VehicleId; driver: boolean; speed: number;
  brake: THREE.Mesh; brakeMat: THREE.MeshStandardMaterial; occupant: THREE.Mesh;
  // Drive6 knock state: collision shoves the car off its lane line with
  // real velocity + spin; driver recovers back to lane over ~3s.
  kx: number; kz: number; kvx: number; kvz: number; yawOff: number; yawVel: number; knockT: number; hitCd: number;
}
const traffic: Traffic[] = [];
const trafficRespawns: { id: VehicleId; cruise: number; t: number }[] = [];

// vehicleMesh convention (assets.ts): forward = +Z local, so rear = -Z and
// local -X is the (Indian, right-hand-drive) driver's side. Per-vehicle
// rear-light offset/height and driver seat estimate, in metres.
const TRAFFIC_FIT: Record<VehicleId, { rearZ: number; lightX: number; lightY: number; lightW?: number; seat: [number, number, number] }> = {
  pickup:  { rearZ: -2.44, lightX: .80, lightY: .88, lightW: .09, seat: [-.36, 1.05, .3] }, // Tacoma (drive3): rear face z=-2.42, brake pair just proud of modelled tail-lights
  tractor: { rearZ: -1.75, lightX: .62, lightY: .95, seat: [0, 1.18, -.45] },
  auto:    { rearZ: -1.32, lightX: .52, lightY: .78, seat: [0, .95, .55] },
  scooter: { rearZ: -.92,  lightX: .16, lightY: .72, seat: [0, 1.0, -.08] },
  truck:   { rearZ: -3.1,  lightX: .85, lightY: .95, seat: [-.45, 1.25, 1.2] },
  cycle:   { rearZ: -.85,  lightX: .12, lightY: .65, seat: [0, 1.05, -.15] },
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
const occupantGeo = mergeGeometries([
  new THREE.CapsuleGeometry(.21, .42, 3, 8),               // torso
  new THREE.SphereGeometry(.155, 10, 8).translate(0, .5, 0), // head
])!;
const occupantMat = new THREE.MeshStandardMaterial({ color: 0x2e2620, roughness: .95 });

function spawnTraffic(id: VehicleId, cruise: number, a: number) {
  if (traffic.length >= TRAFFIC_MAX) return;
  const mesh = vehicleMesh(id);
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x550000, emissive: 0xff1a08, emissiveIntensity: .35, roughness: .4,
  });
  const brake = new THREE.Mesh(brakeGeo(id), brakeMat);
  const occupant = new THREE.Mesh(occupantGeo, occupantMat);
  occupant.position.set(...TRAFFIC_FIT[id].seat);
  mesh.add(brake, occupant); // survive the async GLB swap inside vehicleMesh
  scene.add(mesh);
  const t: Traffic = { mesh, a, cruise, id, driver: true, speed: cruise, brake, brakeMat, occupant,
    kx: 0, kz: 0, kvx: 0, kvz: 0, yawOff: 0, yawVel: 0, knockT: 0, hitCd: 0 };
  const p = trafficPose(t);
  mesh.position.set(p.x, 0, p.z); mesh.rotation.y = p.heading;
  traffic.push(t);
}
{
  const ids: VehicleId[] = ['auto', 'scooter', 'tractor', 'pickup'];
  const cruise = [7, 9, 5.5, 10];
  for (let i = 0; i < TRAFFIC_MAX; i++) spawnTraffic(ids[i], cruise[i], 1.7 + i * 1.55);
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
  t.speed = Math.max(-2, Math.min(SPECS[t.id].maxKmh / 3.6, t.speed + fwd));
  t.kvx += dvx - fwd * fx; t.kvz += dvz - fwd * fz;
  t.yawVel += Math.max(-.55, Math.min(.55, yawKick));
}

// NPC cast: real animated GLBs, idle / dodge / stagger / flee / scold.
type Line = [who: 'npc' | 'hero', text: string];
interface Npc { person: Person; x: number; z: number; vx: number; vz: number; state: string; t: number; home: [number, number];
  name: string; role: string; lines: Line[]; again: Line[]; talked: number; yaw: number; phase: number; strollT: number; tx: number; tz: number }
const npcs: Npc[] = [];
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
    ['assets/npc-postman.glb', 11, 53, 'Ramesh', 'Senior Daakiya', [
      ['npc', 'Oye naye daakiya! Rasta yaad hua ya abhi bhi bhatakta hai?'],
      ['hero', 'Ramesh bhai, Sarsonpur ab jeb mein hai.'],
      ['npc', 'Shabaash. Ek nuskha — parcel pehle, shor baad mein. Samjha?'],
      ['hero', 'Samajh gaya bhai. Shor kam, kaam zyada.']],
     [['npc', 'Daak kabhi rukti nahi, beta.'], ['hero', 'Aur daakiya bhi nahi!']]],
    ['assets/npc-shopkeeper.glb', -16, 54, 'Seth Banwari', 'Dukaan Wala', [
      ['npc', 'Aao aao daakiya ji! Chai piyoge ya seedha udhaar likhun?'],
      ['hero', 'Seth ji, pehle parcel, chai uske baad.'],
      ['npc', 'Dukaan pe parcel chhodna ho toh counter pe rakh dena, main de dunga.'],
      ['hero', 'Dhanyavaad Seth ji, ye toh kaam asaan ho gaya.']],
     [['npc', 'Batao, aaj kya chahiye?'], ['hero', 'Bas aapki dua, Seth ji.']]],
  ];
  cast.forEach(([url, x, z, name, role, lines, again], i) => {
    const person = personMesh(url);
    person.group.position.set(x, 0, z);
    scene.add(person.group);
    npcs.push({ person, x, z, vx: 0, vz: 0, state: 'idle', t: 0, home: [x, z],
      name, role, lines, again, talked: 0, yaw: Math.PI, phase: i * 1.7, strollT: 3 + i * 2.3, tx: x, tz: z });
  });
}

// Dialogue (Team C): T talk on foot (E stays enter/hijack), T/E/Space or
// tap advances, Esc closes. Panel is plain DOM from main.ts — no index.html
// change, pointer-events only on the prompt/panel so camera drag survives.
const dlgEl = document.createElement('div');
dlgEl.style.cssText = 'position:fixed;z-index:7;left:50%;transform:translateX(-50%);' +
  ('bottom:calc(' + (matchMedia('(pointer:coarse)').matches ? '148px' : '12px') + ' + env(safe-area-inset-bottom));width:min(92vw,520px);display:none;') +
  'background:rgba(24,18,10,.88);color:#fff7e8;border:1px solid rgba(255,201,51,.55);' +
  'border-radius:12px;padding:10px 14px 8px;font-family:system-ui,sans-serif;cursor:pointer;' +
  'box-shadow:0 6px 24px rgba(0,0,0,.45)';
const promptEl = document.createElement('div');
promptEl.style.cssText = 'position:fixed;z-index:7;left:50%;transform:translateX(-50%);' +
  'bottom:calc(' + (matchMedia('(pointer:coarse)').matches ? '148px' : '16px') + ' + env(safe-area-inset-bottom));display:none;cursor:pointer;' +
  'background:rgba(24,18,10,.78);color:#ffe9b0;border:1px solid rgba(255,201,51,.5);' +
  'border-radius:999px;padding:6px 14px;font:600 13px system-ui,sans-serif;white-space:nowrap';
document.body.append(dlgEl, promptEl);
let dlg: { npc: Npc; lines: Line[]; i: number } | null = null;
let nearNpc: Npc | null = null;
function renderDlg() {
  if (!dlg) { dlgEl.style.display = 'none'; return; }
  const [who, text] = dlg.lines[dlg.i];
  const name = who === 'hero' ? 'Daakiya (tum)' : dlg.npc.name + ' · ' + dlg.npc.role;
  dlgEl.innerHTML = '<div style="display:inline-block;background:#ffc933;color:#241a08;' +
    'font-weight:700;font-size:12px;border-radius:6px;padding:2px 8px;margin-bottom:6px">' + name + '</div>' +
    '<div style="font-size:16px;line-height:1.35">' + text + '</div>' +
    '<div style="opacity:.65;font-size:11px;margin-top:6px;text-align:right">' +
    (dlg.i + 1) + '/' + dlg.lines.length + (COARSE ? ' · tap aage · ✕ band</div>' : ' · T/E/tap aage · Esc band</div>');
  dlgEl.style.display = 'block';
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
const dlgCamPos = new THREE.Vector3(), dlgCamLook = new THREE.Vector3(0, .82, 0);
const _chasePos = new THREE.Vector3(), _chaseLook = new THREE.Vector3(), _look = new THREE.Vector3();
function updateDlgCam(dt: number) {
  dlgCamBlend = Math.max(0, Math.min(1, dlgCamBlend + (dlg ? dt / .85 : -dt / .7)));
  if (dlgCamBlend <= 0) return; // chase cam exactly as chase.update left it
  if (dlg) { // refresh authored pose; after close it stays frozen for ease-out
    const n = dlg.npc, mx = (v.x + n.x) / 2, mz = (v.z + n.z) / 2;
    let ax = n.x - v.x, az = n.z - v.z;
    const sep = Math.hypot(ax, az);
    if (sep > .2) { ax /= sep; az /= sep; } else { ax = Math.sin(v.heading); az = Math.cos(v.heading); }
    // 3.15m at conversational range, widening ~1:1 with extra separation
    // so a pair standing 3.2m apart still fits; the aspect term only bites
    // in portrait, where the horizontal FOV would otherwise crop a body.
    const dist = Math.min(7.5, Math.max(
      3.15 + Math.max(0, sep - 1.6) * .95,
      (sep / 2 + .5) / (.8 * Math.tan(cam.fov * Math.PI / 360) * cam.aspect)));
    // Lerp toward authored pose (not assign): reopening mid ease-out must not snap.
    _look.set(mx - az * dlgCamSide * dist, 1.36, mz + ax * dlgCamSide * dist);
    dlgCamPos.lerp(_look, Math.min(1, dt * 4));
    for (let pass = 0; pass < 3; pass++) { // never sit inside a house/tree while talking
      for (const c of colliders) {
        const dx = dlgCamPos.x - c.x, dz = dlgCamPos.z - c.z, d = Math.hypot(dx, dz), min = c.r + .35;
        if (d < min) { const s = d > .01 ? min / d : 0;
          dlgCamPos.x = d > .01 ? c.x + dx * s : c.x - az * dlgCamSide * min;
          dlgCamPos.z = d > .01 ? c.z + dz * s : c.z + ax * dlgCamSide * min; }
      }
      for (const b of boxColliders) { // drive8: building OBBs too, not just circles
        const push = circleBoxPush(dlgCamPos.x, dlgCamPos.z, .35, b);
        if (push) { dlgCamPos.x += push.nx * push.pen; dlgCamPos.z += push.nz * push.pen; }
      }
    }
    dlgCamLook.set(mx, .82, mz); // midpoint, hip height: feet clear the panel (above)
  }
  const s = dlgCamBlend * dlgCamBlend * (3 - 2 * dlgCamBlend); // smoothstep ease
  _chasePos.copy(cam.position);
  cam.getWorldDirection(_chaseLook);
  _chaseLook.multiplyScalar(Math.max(2, Math.min(8, _chasePos.distanceTo(dlgCamLook)))).add(_chasePos);
  cam.position.lerpVectors(_chasePos, dlgCamPos, s);
  cam.lookAt(_look.lerpVectors(_chaseLook, dlgCamLook, s));
}
function startDlg(n: Npc) {
  drag = false; chase.releaseDrag(); // two-shot owns the camera while talking
  if (dlgCamBlend <= 0) dlgCamPos.copy(cam.position); // lerp seed, never from origin
  { // latch the side the camera is already on
    const mx = (v.x + n.x) / 2, mz = (v.z + n.z) / 2;
    let ax = n.x - v.x, az = n.z - v.z; const sep = Math.hypot(ax, az);
    if (sep > .2) { ax /= sep; az /= sep; } else { ax = Math.sin(v.heading); az = Math.cos(v.heading); }
    dlgCamSide = ((cam.position.x - mx) * -az + (cam.position.z - mz) * ax) >= 0 ? 1 : -1;
  }
  const target = carrying && missionTarget() === n;
  const lines: Line[] = shor > 45 // h14 verifier: scold first, else thanks-then-refusal
    ? [['npc', 'Arre! Itna shor kyun macha rakha hai gaon mein?'], ['hero', 'Maaf karo, ab shaanti se chalunga.'], ...n.again]
    : target
      ? [['hero', 'Ram Ram! Aapka parcel aaya hai.'], ['npc', 'Waah, time par pahuncha diya! Dhanyavaad beta.'], ...n.again]
      : n.talked ? n.again : n.lines;
  dlg = { npc: n, lines, i: 0 }; v.speed = 0; keys.clear(); renderDlg();
}
function advanceDlg() {
  if (!dlg) return;
  if (++dlg.i >= dlg.lines.length) closeDlg(true); else renderDlg();
}
function closeDlg(finished = false) {
  // h14: Esc on line 1 used to burn the first conversation (talked++ always),
  // and delivery auto-completed by walking past — the parcel dialogue never
  // played. Now: talked counts only finished talks, and delivery is credited
  // here, after actually talking to the target. Shor>45: refused.
  if (dlg && finished) { dlg.npc.talked++;
    if (carrying && missionTarget() === dlg.npc) {
      if (shor > 45) say('Pehle shor kam karo! Parcel nahi liya.');
      else { carrying = false;
        const pay = 30 + Math.round(2 * Math.hypot(dlg.npc.x - DAKGHAR.x, dlg.npc.z - DAKGHAR.z));
        rupees += pay;
        missionIdx = (missionIdx + 1 + Math.floor(Math.random() * (cast.length - 1))) % cast.length;
        say(DELIVER_LINES[Math.floor(Math.random() * DELIVER_LINES.length)] + ' +₹' + pay + ' — next parcel at Dakghar'); }
    } }
  dlg = null; keys.clear(); renderDlg(); }
dlgEl.addEventListener('pointerdown', e => { e.stopPropagation(); advanceDlg(); });
promptEl.addEventListener('pointerdown', e => { e.stopPropagation(); if (nearNpc && !dlg) startDlg(nearNpc); });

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
  if (dlg) lastTalkNpc = dlg.npc;
  // Bone-level talk gesture (assets.ts eases internally; pass raw targets).
  hero.setTalk(who === 'hero' ? 1 : who ? .35 : 0);
  if (dlg) dlg.npc.person.setTalk(who === 'npc' ? 1 : .35);
  else if (lastTalkNpc) lastTalkNpc.person.setTalk(0);
  const k = Math.min(1, dt * 4);
  heroTalkW += ((who === 'hero' ? 1 : who ? .35 : 0) - heroTalkW) * k;
  npcTalkW += ((who === 'npc' ? 1 : who ? .35 : 0) - npcTalkW) * k;
  const settle = .35 + .65 * Math.exp(-talkT * .4); // nod fades as the line runs
  const pulse = (ph: number) => Math.pow(Math.max(0, Math.sin(simT * 2.3 + ph)), 3);
  const nod = (w: number, ph: number) => w * (.012 + .02 * settle * pulse(ph)); // ≤1.8° lean-in
  const talkW = Math.max(heroTalkW, npcTalkW);
  // Hero: YXZ so pitch/roll are local (forward = facing), not world axes.
  hero.group.rotation.order = 'YXZ';
  hero.group.rotation.x = nod(heroTalkW, 0);
  if (onFoot) hero.group.rotation.y += .025 * Math.sin(simT * 1.15) * heroTalkW; // shoulder-turn; yaw reset to ih above
  const shift = (Math.sin(simT * .45) + Math.sin(simT * .19 + 1.3)) / 2; // -1..1, slow
  hero.group.rotation.z = .016 * shift * talkW;
  if (onFoot && talkW > .01) { // sway across the feet; position reset next frame
    hero.group.position.x += Math.cos(v.heading) * .03 * shift * talkW;
    hero.group.position.z -= Math.sin(v.heading) * .03 * shift * talkW;
    hero.group.position.y += .006 * pulse(0) * heroTalkW;
  }
  for (const n of npcs) {
    const g = n.person.group;
    if (dlg && n === dlg.npc) {
      g.rotation.order = 'YXZ';
      g.rotation.x = nod(npcTalkW, 2.1); // phase-offset: never nods in lockstep
      g.rotation.y += .025 * Math.sin(simT * 1.15 + 2.1) * npcTalkW;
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
  for (const off of [fp.half, 0, -fp.half])
    best = Math.min(best, Math.hypot(px - (qx + fx * off), pz - (qz + fz * off)) - fp.r);
  return best;
}
// Drive9 cheap LOS: sample the segment hero->vehicle against building
// boxes so E cannot enter through a house wall.
function losBlocked(x0: number, z0: number, x1: number, z1: number) {
  const d = Math.hypot(x1 - x0, z1 - z0), steps = Math.max(1, Math.ceil(d / .4));
  for (let i = 1; i < steps; i++) {
    const x = x0 + (x1 - x0) * i / steps, z = z0 + (z1 - z0) * i / steps;
    for (const b of boxColliders) if (circleBoxPush(x, z, .05, b)) return true;
  }
  return false;
}
function tryEnter() {
  if (dlg) return;
  if (!onFoot) { say(COARSE ? 'Pehle F dabake bahar niklo' : 'Press F to get out first'); return; }
  // nearest enterable: parked own vehicles, then slow traffic (hijack)
  // h14: nearest LEGAL candidate — a too-fast traffic vehicle no longer
  // blocks entering your own parked vehicle half a metre farther away.
  let best: { d: number; kind: string; ref: any } | null = null, fastNear: Traffic | null = null;
  let rollingNear = false, wallNear = false;
  for (const p of parked) {
    const d = footprintSurfaceDist(v.x, v.z, p.x, p.z, p.heading, p.id);
    if (d > 1.7) continue;
    // Drive9: a bailed gaadi still rolling at 50km/h is not enterable.
    if (Math.hypot(p.vx, p.vz) > 3.5) { rollingNear = true; continue; }
    if (losBlocked(v.x, v.z, p.x, p.z)) { wallNear = true; continue; }
    if (!best || d < best.d) best = { d, kind: 'parked', ref: p };
  }
  for (const t of traffic) {
    if (!t.driver) continue;
    const p = trafficPoseKnocked(t);
    const d = footprintSurfaceDist(v.x, v.z, p.x, p.z, p.heading, t.id);
    if (d > 1.7) continue;
    // Drive9: hijack check on TOTAL velocity incl. knock slide — a car
    // sliding sideways at 30km/h with road speed 5 is not slow.
    const tv = trafficVel(t, p);
    if (Math.hypot(tv.vx, tv.vz) * 3.6 > 15) { fastNear = t; continue; }
    if (losBlocked(v.x, v.z, p.x, p.z)) { wallNear = true; continue; }
    if (!best || d < best.d) best = { d, kind: 'traffic', ref: t };
  }
  if (!best) { say(fastNear
    ? 'Too fast to hijack (' + Math.round(Math.hypot(trafficVel(fastNear, trafficPoseKnocked(fastNear)).vx, trafficVel(fastNear, trafficPoseKnocked(fastNear)).vz) * 3.6) + ' km/h) — stand in its path, it will brake'
    : rollingNear ? 'Gaadi abhi ludhak rahi hai — rukne do, phir E dabao'
    : wallNear ? 'Deewar beech mein hai — dusri taraf se aao'
    : COARSE ? 'Gaadi paas nahi — paas jaake E dabao' : 'No vehicle within reach — walk closer, press E'); return; }
  if (best.kind === 'parked') {
    const p = best.ref as typeof parked[number];
    enterParked(p); say('Back in the ' + p.id); // drive8: shared path, eased camera
    return;
  } else {
    const t = best.ref as Traffic;
    const p = trafficPoseKnocked(t);
    t.driver = false; t.speed = 0;
    // It is the player's vehicle now: no phantom driver / traffic brake
    // lights, and it leaves the traffic set. Queue a capped replacement
    // so repeated hijacks cannot drain the loop to empty.
    t.mesh.remove(t.brake, t.occupant);
    t.brakeMat.dispose();
    traffic.splice(traffic.indexOf(t), 1);
    if (traffic.length + trafficRespawns.length < TRAFFIC_MAX)
      trafficRespawns.push({ id: t.id, cruise: t.cruise, t: TRAFFIC_RESPAWN_DELAY });
    scene.remove(t.mesh);
    mesh = t.mesh; scene.add(mesh);
    const hv = trafficVel(t, p); // drive9: carry its motion, no dead stop on enter
    v.switch(t.id); v.x = p.x; v.z = p.z; v.heading = p.heading; v.steer = 0; v.slip = 0;
    { const hfx = Math.sin(p.heading), hfz = Math.cos(p.heading);
      v.speed = hv.vx * hfx + hv.vz * hfz;
      v.slideX = hv.vx - v.speed * hfx; v.slideZ = hv.vz - v.speed * hfz; }
    susp.reset(SPECS[v.id].suspHz, SPECS[v.id].suspTravel, SPECS[v.id].wheelbase, SPECS[v.id].track, SPECS[v.id].axleF, SPECS[v.id].axleR);
    onFoot = false; hero.group.visible = false;
    shor = Math.min(100, shor + 25);
    say('Hijacked the ' + t.id + ' — driver fled! Shor +' + 25);
    // driver actually flees
    const person = personMesh('assets/npc-farmer.glb');
    scene.add(person.group);
    npcs.push({
      person, x: p.x + 1.2, z: p.z, vx: 3.2, vz: 1.5,
      state: 'flee', t: 6, home: [p.x + 30, p.z + 12],
      name: 'Driver', role: 'Ghabraya Hua', talked: 0, yaw: 0, phase: 0, strollT: 99, tx: p.x, tz: p.z,
      lines: [['npc', 'Meri gaadi! Ye kya kar diya?!'], ['hero', 'Sorry bhai, parcel urgent hai!']],
      again: [['npc', 'Gaadi wapas kar de, daakiya!'], ['hero', 'Bas ek chakkar aur!']],
    });
  }
  chase.alignTo(v.heading); resetInterp(); // drive8: ease, no 180° snap
}

let shoveCd = 0;
function tryShove() { if (dlg) return;
  if (!onFoot) { say('Get out first (F) to shove'); return; }
  if (shoveCd > 0) return; shoveCd = .45;
  let best: Npc | null = null, bd = 2.6;
  for (const n of npcs) {
    const dx = n.x - v.x, dz = n.z - v.z, d = Math.hypot(dx, dz);
    const facing = d < .01 || (dx * Math.sin(v.heading) + dz * Math.cos(v.heading)) / d > .2;
    if (d < bd && facing) { bd = d; best = n; }
  }
  if (!best) { say('No one in reach to shove'); return; }
  if (best.state !== 'idle') { say(best.name + ' pehle se pareshan hai!'); return; } // h14: no +12 Shor farming
  best.vx = Math.sin(v.heading) * 3.4; best.vz = Math.cos(v.heading) * 3.4;
  best.state = 'stagger'; best.t = 1.1;
  shor = Math.min(100, shor + 12);
  audio.shove(); say('Shove! "Arre!" — Shor +12');
}

// Village loop (Phase 4): Dakghar parcel -> deliver to a villager -> rupees.
const DAKGHAR = { x: -18, z: 50 };
const marker = new THREE.Group();
// Objective marker: a soft painted ground ring (canvas radial texture on
// one flat plane — feathered edge, faint filled centre) instead of the old
// solid floating torus, plus a slim, very faint beam that fades out as you
// arrive so it never fills the screen at conversational range. Still just
// 2 draws; marker y is set from heightAt() per frame so it hugs the surface.
const ringTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!, C = 128;
  const fill = g.createRadialGradient(C, C, 0, C, C, 104);
  fill.addColorStop(0, 'rgba(255,205,110,.20)');
  fill.addColorStop(.75, 'rgba(255,205,110,.10)');
  fill.addColorStop(1, 'rgba(255,205,110,0)');
  g.fillStyle = fill; g.beginPath(); g.arc(C, C, 104, 0, Math.PI * 2); g.fill();
  for (const [r, w, a] of [[104, 13, .16], [104, 7, .38], [104, 3.5, .9]] as const) {
    g.strokeStyle = `rgba(255,214,130,${a})`; g.lineWidth = w;
    g.beginPath(); g.arc(C, C, r, 0, Math.PI * 2); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
})();
const ringMat = new THREE.MeshBasicMaterial({ map: ringTex, transparent: true,
  opacity: .9, depthWrite: false });
const ring = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4).rotateX(-Math.PI / 2), ringMat);
ring.position.y = .015; ring.renderOrder = 2;
const beamMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true,
  opacity: .05, side: THREE.DoubleSide, depthWrite: false });
const beam = new THREE.Mesh(new THREE.CylinderGeometry(.26, .55, 7, 12, 1, true), beamMat);
beam.position.y = 3.5; beam.renderOrder = 2;
marker.add(ring, beam); scene.add(marker);
let rupees = isFinite(savedMission?.rupees) ? Math.max(0,savedMission.rupees) : 0, carrying = !!savedMission?.carrying, missionIdx = isFinite(savedMission?.missionIdx) ? Math.max(0,Math.floor(savedMission.missionIdx)) : 0;
const cast = npcs.slice(0, 5); // hijack-fleeing drivers never become targets
const DELIVER_LINES = ['"Dhanyavaad beta!"', '"Ram Ram! Parcel aa gaya."',
  '"Bahut badhiya, daakiya ji!"', '"Shukriya! Chai piyoge?"', '"Waah, time par!"'];
function missionTarget() {
  return carrying ? cast[missionIdx % cast.length] : null;
}
// Collision footprint per vehicle: THREE circles at -half/0/+half along
// heading (two disjoint circles left the sides with no collision).
// half + r ≈ visual half-length so contact matches what you see.
const FOOTPRINT: Record<VehicleId, { half: number; r: number }> = {
  pickup: { half: 1.4, r: .95 }, cycle: { half: .45, r: .32 },
  tractor: { half: .85, r: .95 }, scooter: { half: .55, r: .35 },
  auto: { half: .6, r: .75 }, truck: { half: 2.1, r: 1.1 },
};
// Resolve player vs world colliders. Called inside the fixed 60 Hz step
// (no low-fps tunnelling, scrub is frame-rate independent) and once more
// after traffic bumps so a bump cannot shove the player into a house.
// Drive7: fresh-contact tracking so crumple applies once per impact,
// not every substep (scrapes ground to a dead stop).
let wallContactT = 0;
let lastWallNx = 0, lastWallNz = 0; // drive9: freshness per normal direction
function resolveWorld(dt = 1 / 60, steerIn = 0, throttle = 0) {
  const fp = FOOTPRINT[v.id];
  const offs = onFoot ? [0] : [fp.half, 0, -fp.half];
  const pr = onFoot ? .35 : fp.r;
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
  let touched = false;
  const contactNormals: { nose: { nx: number; nz: number } | null; tail: { nx: number; nz: number } | null } =
    { nose: null, tail: null }; // holder: closure assignments defeat let-narrowing
  // Drive9: velocity response once per distinct normal direction per
  // call (position push still applies per circle) — the old code
  // multiplied scalar speed per circle/pass, compounding the cut.
  const responded: { nx: number; nz: number }[] = [];
  const applyPush = (push: { nx: number; nz: number; pen: number }, off: number) => {
    touched = true;
    if (off > 0) contactNormals.nose = push; else if (off < 0) contactNormals.tail = push;
    v.x += push.nx * push.pen; v.z += push.nz * push.pen;
    prev.x += push.nx * push.pen; prev.z += push.nz * push.pen; // no interp pop
    if (onFoot) return;
    if (responded.some(r => r.nx * push.nx + r.nz * push.nz > .85)) return;
    responded.push({ nx: push.nx, nz: push.nz });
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
      const keepT = fresh ? 1 - .25 * into * into
                          : Math.exp(-(.45 + into * into * 1.2) * dt);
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
        audio.crash(Math.min(1, closing / 9) * (.35 + .65 * into));
        if (into > .6 && spd > 1 && msgT <= 0) say('Thok! Ghar ki deewar hai!');
      } else if (!fresh && spd > 2) {
        audio.scrape(Math.min(1, spd / 14) * .7); // panel rub along wall
      }
    }
    // Drive8 grind-pin drag: throttling against a wall decays speed
    // toward 0 — was readout ~13km/h while pinned.
    const driveSign = Math.sign(throttle || v.speed);
    const driveInto = -(fx * push.nx + fz * push.nz) * driveSign;
    if (driveInto > .25 && Math.sign(v.speed) === driveSign)
      v.speed *= Math.exp(-dt * 7 * driveInto);
    // Kill slide velocity into the wall so we slide ALONG it.
    const slideInto = v.slideX * push.nx + v.slideZ * push.nz;
    if (slideInto < 0) { v.slideX -= slideInto * push.nx; v.slideZ -= slideInto * push.nz; }
  };
  // Drive8: footprint centre recomputed per collider — cx,cz went stale
  // after the first push moved v, so later colliders tested old poses.
  for (let pass = 0; pass < 2; pass++) for (const off of offs) {
    for (const c of colliders) {
      const push = circleCirclePush(v.x + fx * off, v.z + fz * off, pr, c);
      if (push) applyPush(push, off);
    }
    for (const b of boxColliders) {
      const push = circleBoxPush(v.x + fx * off, v.z + fz * off, pr, b);
      if (push) applyPush(push, off);
    }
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
function resolveBodyWorld(x: number, z: number, heading: number, id: VehicleId) {
  const fp = FOOTPRINT[id];
  const fx = Math.sin(heading), fz = Math.cos(heading);
  let hitNx = 0, hitNz = 0, hit = false;
  // Centre recomputed per collider (drive8 stale-cx fix, as resolveWorld).
  for (let pass = 0; pass < 2; pass++) for (const off of [fp.half, 0, -fp.half]) {
    for (const c of colliders) {
      const push = circleCirclePush(x + fx * off, z + fz * off, fp.r, c);
      if (push) { x += push.nx * push.pen; z += push.nz * push.pen; hitNx = push.nx; hitNz = push.nz; hit = true; }
    }
    for (const b of boxColliders) {
      const push = circleBoxPush(x + fx * off, z + fz * off, fp.r, b);
      if (push) { x += push.nx * push.pen; z += push.nz * push.pen; hitNx = push.nx; hitNz = push.nz; hit = true; }
    }
  }
  return { x, z, hit, nx: hitNx, nz: hitNz };
}
// Hero on foot vs vehicle footprints. Drive9: a moving vehicle
// KNOCKS him (slide velocity + shor) instead of the pure push-out
// snowplow; a parking-speed bumper still just nudges him along.
let heroKnockCd = 0;
function pushHeroOutOfVehicles() {
  if (!onFoot) return;
  // NOTE: called several times per substep (traffic/parked/final
  // resolve) — everything here must be idempotent or cd-gated with
  // the cd ticked once per substep in heroFinalResolve.
  const vs = [
    ...parked.map(p => ({ x: p.x, z: p.z, heading: p.heading, id: p.id, vx: p.vx, vz: p.vz })),
    ...traffic.map(t => { const q = trafficPoseKnocked(t), tv = trafficVel(t, q);
      return { x: q.x, z: q.z, heading: q.heading, id: t.id, vx: tv.vx, vz: tv.vz }; }),
  ];
  for (const q of vs) {
    const fp = FOOTPRINT[q.id], fx = Math.sin(q.heading), fz = Math.cos(q.heading);
    for (const off of [fp.half, 0, -fp.half]) {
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
          let kx = q.vx * .7 + nx * 1.4, kz = q.vz * .7 + nz * 1.4;
          const ksp = Math.hypot(kx, kz);
          if (ksp > 7) { kx *= 7 / ksp; kz *= 7 / ksp; }
          v.slideX += kx; v.slideZ += kz;
          shor = Math.min(100, shor + 6);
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
  if (!onFoot) return;
  if (heroKnockCd > 0) heroKnockCd -= dt; // ticked once per substep
  for (let i = 0; i < 3; i++) { pushHeroOutOfVehicles(); resolveWorld(dt, 0, 0); }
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
// Drive9 people physics (minimal, no gore): player vehicle vs NPC.
// Was zero collision — drive through a villager at 60km/h. Now a
// light-body knock: NPC gets velocity + stagger + shor, the gaadi
// loses a little speed scaled by mass ratio (cycle loses a lot,
// truck barely notices). NPC world-resolve lives in the NPC loop.
function stepPeople(dt: number) {
  if (onFoot) return;
  const vel = v.velocity(), spd = Math.hypot(vel.vx, vel.vz);
  if (spd < .4) return;
  const fp = FOOTPRINT[v.id], fx = Math.sin(v.heading), fz = Math.cos(v.heading);
  for (const n of npcs) {
    const cd = ((n as any).hitCd ?? 0) - dt;
    (n as any).hitCd = cd;
    if (cd > 0 || dlg?.npc === n) continue;
    for (const off of [fp.half, 0, -fp.half]) {
      const cx = v.x + fx * off, cz = v.z + fz * off;
      const dx = n.x - cx, dz = n.z - cz, d = Math.hypot(dx, dz), min = fp.r + .35;
      if (d >= min) continue;
      const nx = d > .01 ? dx / d : fx, nz = d > .01 ? dz / d : fz;
      // knock the villager clear with the gaadi's momentum, capped
      let kx = vel.vx * .55 + nx * 1.6, kz = vel.vz * .55 + nz * 1.6;
      const ksp = Math.hypot(kx, kz);
      if (ksp > 8) { kx *= 8 / ksp; kz *= 8 / ksp; }
      n.vx = kx; n.vz = kz;
      n.x = cx + nx * min; n.z = cz + nz * min;
      n.state = 'stagger'; n.t = Math.min(2, .8 + spd * .06);
      (n as any).hitCd = 1.2;
      // gaadi loses speed by mass ratio: 75kg person vs vehicle mass
      const k = 75 / (MASS[v.id] + 75);
      v.applyImpact(-vel.vx * k, -vel.vz * k, 0);
      shor = Math.min(100, shor + 8 + Math.min(17, spd));
      audio.shove();
      if (msgT <= 0) say('Arre! ' + n.name + ' ko dhakka laga — sambhal ke chalao!');
      break;
    }
  }
}
// Drive8 sustained vehicle contact (grind-pin / creep): every substep,
// not just on impulse. Normal (nx,nz) points from the other vehicle
// toward the player. Throttling into it decays speed toward 0; below
// 0.35 m/s closing, friction cancels the closing velocity instead of
// the separation share bulldozing the other car.
function sustainedVehicleContact(nx: number, nz: number, dt: number, throttle: number,
                                 otherVx: number, otherVz: number) {
  const vel = v.velocity();
  const closing = -((vel.vx - otherVx) * nx + (vel.vz - otherVz) * nz);
  if (closing > 0 && closing < .35) {
    const k = closing * Math.min(1, dt * 12);
    v.applyImpact(nx * k, nz * k, 0);
  }
  const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
  const driveSign = Math.sign(throttle || v.speed);
  const driveInto = -(fx * nx + fz * nz) * driveSign;
  if (driveInto > .25 && Math.sign(v.speed) === driveSign)
    v.speed *= Math.exp(-dt * 6 * driveInto);
}
const hud = document.getElementById('hud')!;
const loadingEl = document.getElementById('loading')!;
let loadErrorShownFor: object | null = null;
let hudAcc = 1, hintKey = '', hintAt = 0; // HUD refresh throttle + controls-hint fade clock
const _camTarget = new THREE.Vector3();
// Drive8 camera pull-in obstacles: static world circles (snapshot after
// buildWorld) + parked/traffic footprint circles refreshed per frame;
// building OBBs passed separately to chase.update.
const camObstacles: { x: number; z: number; r: number }[] = [...colliders];
const CAM_STATIC = camObstacles.length;
let prev = { x: v.x, z: v.z, h: v.heading };
function resetInterp() { prev = { x: v.x, z: v.z, h: v.heading }; }
let acc = 0, last = performance.now(), fps = 0, frames = 0, fpsT = 0, simT = 0, totalFrames = 0;
let readout: Readout = { yawDeg: 0, kmh: 0, latG: 0, lean: 0, wheelDeg: 0, gear: 1, rpm: 0, rpmFrac: 0, shifting: false, accel: 0 };

function stepFoot(dt: number, input: { throttle: number; steer: number }) {
  const sprint = keys.has('ShiftLeft') ? 4.6 : 2.4;
  v.heading += input.steer * 2.4 * dt;
  const target = input.throttle * sprint;
  v.speed += Math.max(-8 * dt, Math.min(8 * dt, target - v.speed));
  // Drive9: slide = bail momentum / vehicle knock; integrates and
  // bleeds off as a stumble (tau ~0.4s) instead of vanishing.
  v.x += (Math.sin(v.heading) * v.speed + v.slideX) * dt;
  v.z += (Math.cos(v.heading) * v.speed + v.slideZ) * dt;
  const slideDamp = Math.exp(-dt * 2.5);
  v.slideX *= slideDamp; v.slideZ *= slideDamp;
  if (Math.abs(v.slideX) < .01) v.slideX = 0;
  if (Math.abs(v.slideZ) < .01) v.slideZ = 0;
  readout = { ...readout, yawDeg: 0, kmh: Math.abs(v.speed) * 3.6, latG: 0, lean: 0, wheelDeg: 0, accel: 0 };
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
  let target = Math.min(v.id === 'truck' || v.id === 'tractor' ? 9.5 : 15,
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

function stepTraffic(dt: number, throttle = 0) {
  updateTrafficRespawns(dt);
  for (const t of traffic) {
    if (!t.driver) continue;
    const p0 = trafficPoseKnocked(t);
    const ahead = (v.x - p0.x) * Math.sin(p0.heading) + (v.z - p0.z) * Math.cos(p0.heading);
    const lat = Math.abs((v.x - p0.x) * Math.cos(p0.heading) - (v.z - p0.z) * Math.sin(p0.heading));
    // Drive9: brake for the player during knock recovery too (was:
    // knockT disabled braking, shoved car drove back into him).
    const playerAhead = ahead > 0 && ahead < 26 && lat < 3.2;
    let target = playerAhead ? Math.max(0, t.cruise * (ahead - 7) / 19) : t.cruise;
    for (const o of traffic) { if (o === t || !o.driver) continue; const q = trafficPoseKnocked(o);
      const oa = (q.x - p0.x) * Math.sin(p0.heading) + (q.z - p0.z) * Math.cos(p0.heading);
      const ol = Math.abs((q.x - p0.x) * Math.cos(p0.heading) - (q.z - p0.z) * Math.sin(p0.heading));
      if (oa > 0 && oa < 18 && ol < 3) target = Math.min(target, Math.max(0, o.speed * (oa - 6) / 12)); }
    // Drive8: brake for parked vehicles and for the hero on foot in the
    // lane (was: drove straight through both — only player-in-vehicle
    // was braked for). hardBrake survives the knock roll-on below.
    let hardBrake = false;
    const tfx0 = Math.sin(p0.heading), tfz0 = Math.cos(p0.heading);
    for (const pk of parked) {
      const pa = (pk.x - p0.x) * tfx0 + (pk.z - p0.z) * tfz0;
      const pl = Math.abs((pk.x - p0.x) * tfz0 - (pk.z - p0.z) * tfx0);
      const gap = FOOTPRINT[t.id].half + FOOTPRINT[pk.id].half + 1.6;
      if (pa > 0 && pa < gap + 20 && pl < 3.2) {
        const follow = Math.max(0, pk.vx * tfx0 + pk.vz * tfz0);
        target = Math.min(target, follow + t.cruise * Math.max(0, Math.min(1, (pa - gap) / 20)));
        hardBrake = true;
      }
    }
    if (onFoot) {
      const gap = FOOTPRINT[t.id].half + 1.4;
      if (ahead > 0 && ahead < gap + 18 && lat < 2.4) {
        target = Math.min(target, t.cruise * Math.max(0, Math.min(1, (ahead - gap) / 18)));
        hardBrake = true;
      }
    }
    // Brake lights: dim tail-light at cruise, bright when braking for player.
    t.brakeMat.emissiveIntensity = target < t.cruise - .5 || t.knockT > 0 ? 3.2 : .35;
    if (t.knockT > 0) { t.knockT -= dt; if (!hardBrake && !playerAhead) target = Math.max(target, Math.min(t.cruise, t.speed)); } // shoved car rolls on, unless braking for player/parked/hero
    t.speed += Math.max(-6.5 * dt, Math.min(1.6 * dt, target - t.speed));
    t.speed = Math.max(-2, Math.min(SPECS[t.id].maxKmh / 3.6, t.speed)); // Drive7 sideswipe cap
    if (t.hitCd > 0) t.hitCd -= dt;
    t.a += t.speed * dt / p0.arc;
    // Knock physics: shoved velocity decays by tyre grip, offset springs
    // back to lane, spin settles — driver recovers, not teleport-reset.
    t.kx += t.kvx * dt; t.kz += t.kvz * dt;
    const kDamp = Math.exp(-dt * 2.4);
    t.kvx *= kDamp; t.kvz *= kDamp;
    t.kx *= Math.exp(-dt * .55); t.kz *= Math.exp(-dt * .55);
    t.yawOff += t.yawVel * dt; t.yawVel *= Math.exp(-dt * 2.8);
    t.yawOff *= Math.exp(-dt * .8);
    const pBase = trafficPose(t);
    let p = { x: pBase.x + t.kx, z: pBase.z + t.kz, heading: pBase.heading + t.yawOff, arc: pBase.arc };
    { // Drive7: shoved traffic stops at houses/trees, never through them
      const rw = resolveBodyWorld(p.x, p.z, p.heading, t.id);
      if (rw.hit) {
        t.kx += rw.x - p.x; t.kz += rw.z - p.z; p.x = rw.x; p.z = rw.z;
        const kvInto = t.kvx * rw.nx + t.kvz * rw.nz;
        if (kvInto < 0) { t.kvx -= kvInto * rw.nx; t.kvz -= kvInto * rw.nz; }
        const fwdInto = -(Math.sin(p.heading) * rw.nx + Math.cos(p.heading) * rw.nz);
        if (fwdInto > .3) t.speed *= Math.max(.15, 1 - fwdInto * .8);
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
      const total = MASS[t.id] + MASS[pk.id];
      const pkShare = MASS[t.id] / total * Math.max(0, Math.min(1, closing / 1.5));
      const tShare = 1 - pkShare;
      t.kx += c.nx * c.pen * tShare; t.kz += c.nz * c.pen * tShare;
      p.x += c.nx * c.pen * tShare; p.z += c.nz * c.pen * tShare;
      pk.x -= c.nx * c.pen * pkShare; pk.z -= c.nz * c.pen * pkShare;
      if (hit && hit.normalSpeed > .35) {
        applyTrafficImpulse(t, p.heading, hit.dvx, hit.dvz, hit.yawKick);
        pk.vx += hit.ovx; pk.vz += hit.ovz;
        pk.yawVel += Math.max(-.55, Math.min(.55, hit.oYawKick));
        audio.crash(Math.min(1, hit.normalSpeed / 9));
        t.knockT = Math.max(t.knockT, .8);
      } else {
        const sc = scrapeFriction(bodyT, bodyP, c.cx, c.cz, -c.nx, -c.nz, c.pen, dt);
        if (sc) {
          applyTrafficImpulse(t, p.heading, sc.dvx, sc.dvz, sc.yawKick);
          pk.vx += sc.ovx; pk.vz += sc.ovz;
          pk.yawVel += Math.max(-.55, Math.min(.55, sc.oYawKick));
          audio.scrape(sc.intensity);
        }
      }
      t.brakeMat.emissiveIntensity = 3.2;
    }
    t.mesh.position.set(p.x, heightAt(p.x, p.z), p.z);
    t.mesh.rotation.y = p.heading;
    for (const w of t.mesh.userData.spin as THREE.Object3D[]) w.rotation.x -= t.speed * dt / SPECS[t.id].wheelR;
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
        const bodyP = { x: v.x, z: v.z, heading: v.heading, vx: pv.vx, vz: pv.vz, mass: MASS[v.id], yawVel: 0, halfLen: pf.half + pf.r };
        const bodyT = { x: p.x, z: p.z, heading: p.heading, vx: tvx, vz: tvz, mass: MASS[t.id], yawVel: t.yawVel, halfLen: tf.half + tf.r };
        // Drive9 true contact normal (contact.n points traffic->player)
        const hit = vehicleImpact(bodyP, bodyT, contact.cx, contact.cz, -contact.nx, -contact.nz);
        // Separate penetration every substep, split by inverse mass —
        // but the traffic share scales with closing speed (drive8 creep:
        // at <0.35 m/s closing the player takes ~all of it instead of
        // bulldozing a braked car along by separation alone).
        const closing = Math.max(0, -((pv.vx - tvx) * contact.nx + (pv.vz - tvz) * contact.nz));
        const total = MASS[v.id] + MASS[t.id];
        const tShare = MASS[v.id] / total * Math.max(0, Math.min(1, closing / 1.5));
        const pShare = 1 - tShare;
        sustainedVehicleContact(contact.nx, contact.nz, dt, throttle, tvx, tvz);
        v.x += contact.nx * contact.pen * pShare; v.z += contact.nz * contact.pen * pShare;
        prev.x += contact.nx * contact.pen * pShare; prev.z += contact.nz * contact.pen * pShare;
        t.kx -= contact.nx * contact.pen * tShare; t.kz -= contact.nz * contact.pen * tShare;
        if (hit && t.hitCd <= 0 && hit.normalSpeed > .35) {
          t.hitCd = .4; // Drive7: one impulse per impact, not 109 grinding renewals
          v.applyImpact(hit.dvx, hit.dvz, hit.yawKick);
          applyTrafficImpulse(t, p.heading, hit.ovx, hit.ovz, hit.oYawKick);
          t.knockT = Math.max(t.knockT, Math.min(2.2, .6 + hit.normalSpeed * .2));
          audio.crash(Math.min(1, hit.normalSpeed / 9));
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
            audio.scrape(sc.intensity);
            shor = Math.min(100, shor + sc.intensity * dt * 8);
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
    const total = MASS[a.id] + MASS[b.id];
    const aShare = MASS[b.id] / total, bShare = MASS[a.id] / total; // inverse-mass
    a.kx += c.nx * c.pen * aShare; a.kz += c.nz * c.pen * aShare;
    b.kx -= c.nx * c.pen * bShare; b.kz -= c.nz * c.pen * bShare;
    if (hit && hit.normalSpeed > .35) {
      applyTrafficImpulse(a, pa.heading, hit.dvx, hit.dvz, hit.yawKick);
      applyTrafficImpulse(b, pb.heading, hit.ovx, hit.ovz, hit.oYawKick);
      a.knockT = Math.max(a.knockT, .8); b.knockT = Math.max(b.knockT, .8);
      audio.crash(Math.min(1, hit.normalSpeed / 9));
    } else {
      const sc = scrapeFriction(bodyA, bodyB, c.cx, c.cz, -c.nx, -c.nz, c.pen, dt);
      if (sc) {
        applyTrafficImpulse(a, pa.heading, sc.dvx, sc.dvz, sc.yawKick);
        applyTrafficImpulse(b, pb.heading, sc.ovx, sc.ovz, sc.oYawKick);
        audio.scrape(sc.intensity);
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
// Drive8 parked body pose: pitch/roll spring state (was frozen flat).
const parkedPose = new WeakMap<object, { pitch: number; roll: number; pv: number; rv: number; prevFwd: number }>();
function stepParked(dt: number, throttle = 0) {
  for (const p of parked) {
    const sp = Math.hypot(p.vx, p.vz);
    if (sp > .01) {
      // Drive9 anisotropic friction: tyres roll forward far (decel
      // 2.6+0.6v, ~9.3m from 40km/h) but resist sideways hard
      // (7m/s^2, stops in 1-2m) — a shoved gaadi no longer ice-skates
      // sideways as far as it rolls forward.
      const pfx = Math.sin(p.heading), pfz = Math.cos(p.heading);
      let fwd = p.vx * pfx + p.vz * pfz;
      let lat = p.vx * pfz - p.vz * pfx;
      fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), (2.6 + Math.abs(fwd) * .6) * dt);
      lat -= Math.sign(lat) * Math.min(Math.abs(lat), (7 + Math.abs(lat) * .6) * dt);
      p.vx = fwd * pfx + lat * pfz;
      p.vz = fwd * pfz - lat * pfx;
      p.x += p.vx * dt; p.z += p.vz * dt;
      p.heading += p.yawVel * dt; p.yawVel *= Math.exp(-dt * 2.5);
    }
    // World resolve EVERY substep, even at zero velocity (drive8: a
    // zero-velocity overlap — spawn/shove residue — never resolved).
    const rw = resolveBodyWorld(p.x, p.z, p.heading, p.id);
    if (rw.hit) {
      p.x = rw.x; p.z = rw.z;
      const into = p.vx * rw.nx + p.vz * rw.nz;
      if (into < 0) { p.vx -= into * rw.nx * 1.08; p.vz -= into * rw.nz * 1.08; }
    }
    p.mesh.position.set(p.x, heightAt(p.x, p.z), p.z);
    // Wheels spin with roll speed; body pitch/roll spring-settles
    // (dive under drag decel, roll from yaw) instead of frozen pose.
    const fwdSp = p.vx * Math.sin(p.heading) + p.vz * Math.cos(p.heading);
    for (const w of p.mesh.userData.spin as THREE.Object3D[])
      w.rotation.x -= fwdSp * dt / SPECS[p.id].wheelR;
    let pose = parkedPose.get(p);
    if (!pose) parkedPose.set(p, pose = { pitch: 0, roll: 0, pv: 0, rv: 0, prevFwd: fwdSp });
    const aLong = Math.max(-8, Math.min(8, (fwdSp - pose.prevFwd) / Math.max(dt, 1e-4)));
    pose.prevFwd = fwdSp;
    const pitchT = Math.max(-.05, Math.min(.05, -aLong * .008));
    const rollT = Math.max(-.06, Math.min(.06, -p.yawVel * fwdSp * .012));
    pose.pv += ((pitchT - pose.pitch) * 45 - pose.pv * 9) * dt; pose.pitch += pose.pv * dt;
    pose.rv += ((rollT - pose.roll) * 45 - pose.rv * 9) * dt; pose.roll += pose.rv * dt;
    p.mesh.rotation.order = 'YXZ';
    p.mesh.rotation.y = p.heading;
    p.mesh.rotation.x = pose.pitch;
    p.mesh.rotation.z = pose.roll;
    const cd = (parkedHitCd.get(p) ?? 0) - dt;
    parkedHitCd.set(p, cd);
    // Drive8: separation runs every substep; the 0.4s cooldown gates
    // only the impulse (was gating both = 6.7m ghosting at 60km/h).
    if (!onFoot) {
      const pf = FOOTPRINT[v.id], tf = FOOTPRINT[p.id];
      const contact = footprintContact(v.x, v.z, v.heading, v.id, p.x, p.z, p.heading, p.id);
      if (contact) {
        const pv = v.velocity();
        const bodyP = { x: v.x, z: v.z, heading: v.heading, vx: pv.vx, vz: pv.vz, mass: MASS[v.id], yawVel: 0, halfLen: pf.half + pf.r };
        const bodyK = { x: p.x, z: p.z, heading: p.heading, vx: p.vx, vz: p.vz, mass: MASS[p.id], yawVel: p.yawVel, halfLen: tf.half + tf.r };
        const hit = vehicleImpact(bodyP, bodyK, contact.cx, contact.cz, -contact.nx, -contact.nz); // drive9 true normal
        // Parked share scales with closing speed (drive8 creep: below
        // 0.35 m/s the braked parked car does not move at all; the
        // player takes the full separation + sustained-contact drag).
        const closing = Math.max(0, -((pv.vx - p.vx) * contact.nx + (pv.vz - p.vz) * contact.nz));
        const total = MASS[v.id] + MASS[p.id];
        const pkShare = MASS[v.id] / total * Math.max(0, Math.min(1, closing / 1.5));
        const pShare = 1 - pkShare;
        v.x += contact.nx * contact.pen * pShare;
        v.z += contact.nz * contact.pen * pShare;
        prev.x += contact.nx * contact.pen * pShare;
        prev.z += contact.nz * contact.pen * pShare;
        p.x -= contact.nx * contact.pen * pkShare;
        p.z -= contact.nz * contact.pen * pkShare;
        sustainedVehicleContact(contact.nx, contact.nz, dt, throttle, p.vx, p.vz);
        if (hit && cd <= 0 && hit.normalSpeed > .35) {
          parkedHitCd.set(p, .4);
          v.applyImpact(hit.dvx, hit.dvz, hit.yawKick);
          p.vx += hit.ovx; p.vz += hit.ovz;
          p.yawVel += Math.max(-.55, Math.min(.55, hit.oYawKick));
          audio.crash(Math.min(1, hit.normalSpeed / 9));
          if (msgT <= 0 && hit.normalSpeed > 1.2) say('Thok! Parked gaadi hai!');
        } else {
          const sc = scrapeFriction(bodyP, bodyK, contact.cx, contact.cz,
            -contact.nx, -contact.nz, contact.pen, dt); // drive9 sideswipe drag
          if (sc) {
            v.applyImpact(sc.dvx, sc.dvz, sc.yawKick);
            p.vx += sc.ovx; p.vz += sc.ovz;
            p.yawVel += Math.max(-.55, Math.min(.55, sc.oYawKick));
            audio.scrape(sc.intensity);
            shor = Math.min(100, shor + sc.intensity * dt * 8);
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
    const total = MASS[a.id] + MASS[b.id];
    const aShare = MASS[b.id] / total, bShare = MASS[a.id] / total;
    a.x += c.nx * c.pen * aShare; a.z += c.nz * c.pen * aShare;
    b.x -= c.nx * c.pen * bShare; b.z -= c.nz * c.pen * bShare;
    if (hit && hit.normalSpeed > .35) {
      a.vx += hit.dvx; a.vz += hit.dvz;
      a.yawVel += Math.max(-.55, Math.min(.55, hit.yawKick));
      b.vx += hit.ovx; b.vz += hit.ovz;
      b.yawVel += Math.max(-.55, Math.min(.55, hit.oYawKick));
      audio.crash(Math.min(1, hit.normalSpeed / 9));
    } else {
      const sc = scrapeFriction(bodyA, bodyB, c.cx, c.cz, -c.nx, -c.nz, c.pen, dt);
      if (sc) {
        a.vx += sc.dvx; a.vz += sc.dvz; b.vx += sc.ovx; b.vz += sc.ovz;
        audio.scrape(sc.intensity);
      }
    }
  }
  if (onFoot) pushHeroOutOfVehicles();
}
function frame(now: number) {
  requestAnimationFrame(frame);
  const rawDt = (now - last) / 1000; last = now;
  // max(0,...): first rAF timestamp can predate module eval (long world
  // build), which made dt/simT negative for the opening frames.
  const dt = AUTO ? 0.5 : Math.max(0, Math.min(.1, rawDt)); // AUTO: fast-forward proof drive
  acc += dt; simT += dt;
  frames++; totalFrames++; fpsT += rawDt;
  if (fpsT >= .5) { fps = Math.round(frames / fpsT); frames = 0; fpsT = 0; }
  if (msgT > 0) msgT -= dt;
  if (shoveCd > 0) shoveCd -= dt;

  // Drive3: no driving until the real vehicle GLB is in (never drive a
  // fallback box); a load error re-enables on the wheeled fallback and
  // is surfaced in the HUD below. Loading overlay mirrors this state.
  const vehicleReady = onFoot || !!mesh.userData.loaded || !!mesh.userData.loadError;
  const showLoading = !vehicleReady;
  const wantDisplay = showLoading ? 'flex' : 'none';
  if (loadingEl.style.display !== wantDisplay) loadingEl.style.display = wantDisplay;
  const input = dlg || !vehicleReady ? { throttle: 0, steer: 0, brake: false, handbrake: false } : AUTO
    ? autoInput(dt)
    : {
        // S overrides W (GTA): holding W and tapping S must brake, not
        // cancel to coast. Either Shift is the strong brake.
        throttle: (keys.has('KeyS') || keys.has('ArrowDown')) ? -1
          : (keys.has('KeyW') || keys.has('ArrowUp')) ? 1 : 0,
        steer: (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + (keys.has('KeyD') || keys.has('ArrowRight') ? -1 : 0),
        brake: (keys.has('ShiftLeft') || keys.has('ShiftRight')) && !onFoot,
        handbrake: keys.has('Space'),
      };
  if (AUTO && v.id === 'cycle' && Math.floor(simT * 2.5) !== Math.floor((simT - dt) * 2.5)) v.tap(simT);

  // Gradient resistance (drive4): bridges/banks were longitudinally
  // flat. Sample ground 2.2m ahead/behind along heading.
  if (!onFoot) {
    const gfx = Math.sin(v.heading), gfz = Math.cos(v.heading);
    v.grade = (heightAt(v.x + gfx * 2.2, v.z + gfz * 2.2)
      - heightAt(v.x - gfx * 2.2, v.z - gfz * 2.2)) / 4.4;
  }
  let prevPose = suspPose;
  while (acc >= 1 / 60) {
    prev = { x: v.x, z: v.z, h: v.heading };
    prevPose = { ...suspPose, wheels: suspPose.wheels.map(w => ({ ...w })) };
    if (onFoot) stepFoot(1 / 60, input); else readout = v.step(1 / 60, input);
    resolveWorld(1 / 60, input.steer, input.throttle);
    stepTraffic(1 / 60, input.throttle);
    stepParked(1 / 60, input.throttle);
    stepPeople(1 / 60); // drive9: vehicle vs villager knock
    resolveWorld(1 / 60, input.steer, input.throttle);
    if (onFoot) heroFinalResolve(1 / 60); // drive9: world LAST, never inside a house
    if (!onFoot) { suspPose = susp.step(1 / 60, v.x, v.z, v.heading, heightAt,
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
          const eN = Math.sqrt((v.x / LOOP.a) ** 2 + (v.z / LOOP.b) ** 2);
          const off = Math.abs(eN - 1) * Math.min(LOOP.a, LOOP.b) > LOOP.roadHalf + 1.2;
          (v as any).loadScale = Math.max(.85, Math.min(1.15, mean)) * (off ? .75 : 1);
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

  const gy = heightAt(ix, iz); // real surface height (see heightAt)
  if (onFoot) {
    hero.group.position.set(ix, gy, iz);
    hero.group.rotation.y = ih;
    hero.setAnim(Math.abs(v.speed) > .4 ? 'Walk_Loop' : 'Idle_Loop');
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
    mesh.position.set(ix, pose.heave, iz);
    mesh.rotation.y = ih;
    mesh.rotation.x = pose.pitch;
    mesh.rotation.z = pose.roll - (v.slip * .06 + readout.lean); // drive5: .18 cancelled suspension roll, leaned INTO slide
    const spec = SPECS[v.id];
    for (const wi of mesh.userData.wheelInfo as any[]) {
      const travel = wi.centre
        ? (pose.travel[wi.corner < 2 ? 0 : 2] + pose.travel[wi.corner < 2 ? 1 : 3]) / 2
        : pose.travel[wi.corner];
      wi.node.position.y = wi.basePosY + travel;
      wi.node.rotation.order = 'YXZ'; // steer then spin: XYZ wobbled steered wheels +-sin(steer) per rev
      if (wi.steer) {
        // Ackermann (drive4): inner front turns more than outer.
        const delta = readout.wheelDeg * Math.PI / 180;
        let ang = delta;
        if (!wi.centre && Math.abs(delta) > .002 && spec.track > .2) {
          const R = spec.wheelbase / Math.tan(delta);
          const side = wi.corner % 2 === 0 ? 1 : -1; // left = +x
          ang = Math.atan(spec.wheelbase / (R - side * spec.track / 2));
        }
        wi.node.rotation.y = wi.baseY + ang;
      }
      // Per-wheel radius (tractor fronts spun at rear radius = 54%
      // speed) + rear lock under handbrake drift (drive4).
      const wr = wi.corner < 2 ? (spec.wheelRF ?? spec.wheelR) : spec.wheelR;
      const lock = input.handbrake && wi.corner >= 2 && Math.abs(v.speed) > 3 ? .15 : 1;
      wi.node.rotation.x -= v.speed * dt / wr * lock;
    }
  }
  hero.update(dt);


  // NPC separation: idle/strolling villagers gently ease apart under 1.1m
  // so the cast never stands inside each other. Talking/flee/stagger (and
  // dodge/scold) NPCs are never moved — an idle neighbour takes the full
  // push instead. Small capped acceleration + a fraction-of-overlap nudge
  // (exponential approach, no overshoot) keeps it jitter-free; the heavy
  // idle damping in the loop below does the rest.
  for (let i = 0; i < npcs.length; i++) for (let j = i + 1; j < npcs.length; j++) {
    const a = npcs[i], b = npcs[j];
    const aFree = a.state === 'idle' && dlg?.npc !== a, bFree = b.state === 'idle' && dlg?.npc !== b;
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
  for (const n of npcs) {
    const dx = n.x - v.x, dz = n.z - v.z, d = Math.hypot(dx, dz);
    const talking = dlg?.npc === n;
    if (onFoot && !dlg && d < 3.2 && (n.state === 'idle' || n.state === 'scold') &&
        (!nearNpc || d < Math.hypot(nearNpc.x - v.x, nearNpc.z - v.z))) nearNpc = n;
    if (n.state === 'idle' && !talking && !onFoot && d < 6 && Math.abs(v.speed) > 3.5 && d > .01) {
      n.state = 'dodge'; n.t = .8; n.vx = dx / d * 2.6; n.vz = dz / d * 2.6;
    }
    if (n.t > 0) {
      n.t -= dt;
      if (n.t <= 0) { if (n.state === 'stagger') { n.state = 'scold'; n.t = 2.5; } else n.state = 'idle'; }
    }
    // Village life: idle cast strolls a few metres around home, pauses,
    // looks about. Pauses for the player / when they are the parcel target
    // nearby, so delivery never becomes a chase.
    if (n.state === 'idle' && !talking && cast.includes(n) && /Ramesh|Sunita/.test(n.name)) {
      const waitForPlayer = d < 7 && (onFoot || (carrying && missionTarget() === n));
      n.strollT -= dt;
      if (!waitForPlayer && n.strollT <= 0) {
        n.strollT = 4 + Math.random() * 6;
        const a = Math.random() * Math.PI * 2, r = Math.random() * 3;
        n.tx = n.home[0] + Math.sin(a) * r; n.tz = n.home[1] + Math.cos(a) * r;
      }
      const sx = n.tx - n.x, sz = n.tz - n.z, sd = Math.hypot(sx, sz);
      if (!waitForPlayer && sd > .35) { n.vx += sx / sd * dt * 1.1; n.vz += sz / sd * dt * 1.1; }
    }
    if (n.state === 'idle' && Math.hypot(n.home[0]-n.x,n.home[1]-n.z) > 4) { n.vx += (n.home[0]-n.x)*dt*.35; n.vz += (n.home[1]-n.z)*dt*.35; }
    if (n.state === 'flee') { n.vx += (n.home[0] - n.x) * dt * .6; n.vz += (n.home[1] - n.z) * dt * .6; }
    if (talking) { n.vx = 0; n.vz = 0; }
    n.x += n.vx * dt; n.z += n.vz * dt;
    // Drive9: NPCs resolve against the world — a knocked/staggering
    // villager must not stagger through a house wall.
    for (let pass = 0; pass < 2; pass++) {
      for (const c of colliders) { const push = circleCirclePush(n.x, n.z, .35, c);
        if (push) { n.x += push.nx * push.pen; n.z += push.nz * push.pen; } }
      for (const b of boxColliders) { const push = circleBoxPush(n.x, n.z, .35, b);
        if (push) { n.x += push.nx * push.pen; n.z += push.nz * push.pen; } }
    }
    const damp = Math.pow(n.state === 'flee' ? .55 : n.state === 'idle' ? .25 : .08, dt);
    n.vx *= damp; n.vz *= damp;
    const sp = Math.hypot(n.vx, n.vz);
    // Smooth facing: movement dir, else turn to a nearby on-foot player,
    // else slow look-around drift. No more snap-facing at any distance.
    let wantYaw = ((n as any).baseYaw ?? Math.PI) + Math.sin(simT * .35 + n.phase) * .5;
    if (sp > .3) { wantYaw = Math.atan2(n.vx, n.vz); (n as any).baseYaw = wantYaw; }
    else if (talking || n.state === 'scold' || (onFoot && d < 6)) wantYaw = Math.atan2(v.x - n.x, v.z - n.z);
    let dy = ((wantYaw - n.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    n.yaw += dy * Math.min(1, dt * (talking ? 6 : 3.2));
    const bob = sp > .3 ? Math.abs(Math.sin(simT * 7 + n.phase)) * .045 : Math.sin(simT * 1.6 + n.phase) * .012;
    n.person.group.position.set(n.x, bob, n.z);
    n.person.group.rotation.y = n.yaw;
    n.person.group.rotation.z = sp > .3 ? Math.sin(simT * 7 + n.phase) * .02 : Math.sin(simT * .8 + n.phase) * .008;
    n.person.setAnim(sp > .45 ? 'Walk_Carry_Loop' : 'Idle_Loop');
    n.person.update(dt);
  }
  if (dlg && (Math.hypot(dlg.npc.x - v.x, dlg.npc.z - v.z) > 4.5 || !onFoot)) closeDlg();
  if (dlg) { // hero turns to face the speaker; two-shot cam overrides below
    const want = Math.atan2(dlg.npc.x - v.x, dlg.npc.z - v.z);
    let dy = ((want - v.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    v.heading += dy * Math.min(1, dt * 5);
  }
  applyTalkLife(dt); // after hero/NPC transforms are written; render-only
  // h14: contextual vehicle prompt — E-hijack existed with zero teaching.
  let vehPrompt = '';
  const tap = COARSE ? 'Tap ' : ''; // drive8: touch prompts say Tap, not key names alone
  if (!onFoot && !dlg && !carrying && Math.hypot(DAKGHAR.x - v.x, DAKGHAR.z - v.z) < 5)
    vehPrompt = tap + 'F — utar ke parcel uthao'; // h14 verifier: seated in ring did nothing, unexplained
  if (onFoot && !dlg && !nearNpc) {
    let bd = 1.7; // drive9: footprint surface distance, matches tryEnter
    for (const p of parked) { const d = footprintSurfaceDist(v.x, v.z, p.x, p.z, p.heading, p.id);
      if (d <= bd) { bd = d; vehPrompt = Math.hypot(p.vx, p.vz) > 3.5
        ? tap + 'E — ' + p.id + ' ludhak rahi hai, rukne do'
        : tap + 'E — ' + p.id + ' mein baitho'; } }
    for (const t of traffic) { if (!t.driver) continue;
      const p = trafficPoseKnocked(t), d = footprintSurfaceDist(v.x, v.z, p.x, p.z, p.heading, t.id);
      if (d <= bd) { bd = d;
        const tv = trafficVel(t, p), kmh = Math.hypot(tv.vx, tv.vz) * 3.6;
        vehPrompt = kmh > 15
          ? tap + 'E — hijack? ' + Math.round(kmh) + ' km/h, pehle roko (raaste mein khade ho)'
          : tap + 'E — ' + t.id + ' hijack karo!'; } }
  }
  promptEl.style.display = (nearNpc || vehPrompt) && !dlg ? 'block' : 'none';
  if (!dlg && nearNpc) promptEl.textContent = (COARSE ? '💬 Tap — ' : '💬 T — ') + nearNpc.name + ' se baat karo';
  else if (!dlg && vehPrompt) promptEl.textContent = vehPrompt;

  // surface model: off-road (outside ellipse road band) drags hard; world bounds
  const eNorm = Math.sqrt((v.x / LOOP.a) ** 2 + (v.z / LOOP.b) ** 2);
  const offRoad = !onFoot && Math.abs(eNorm - 1) * Math.min(LOOP.a, LOOP.b) > LOOP.roadHalf + 1.2;
  // Drive9 dirt/field feel: rolling drag ~1.1m/s^2 at ALL speeds
  // (was: nothing below 32.4km/h, grip/brake identical to tarmac;
  // grip/brake scale .75 is applied via loadScale in the substep),
  // plus progressive scrub above 9m/s so fields still cap ~32km/h.
  if (offRoad) {
    const dec = 1.1 * dt + (Math.abs(v.speed) > 9
      ? Math.min(Math.abs(v.speed) - 9, 1.6 * dt) : 0);
    v.speed -= Math.sign(v.speed) * Math.min(Math.abs(v.speed), dec);
  }
  v.x = Math.max(-190, Math.min(190, v.x)); v.z = Math.max(-150, Math.min(150, v.z));
  { // mission state machine
    const tgt = missionTarget();
    const tx = tgt ? tgt.x : DAKGHAR.x, tz = tgt ? tgt.z : DAKGHAR.z;
    const md = Math.hypot(tx - v.x, tz - v.z);
    marker.position.set(tx, heightAt(tx, tz) + .02, tz); // ground-hugging
    const pulse = .5 + .5 * Math.sin(simT * 2.2); // slow, gentle breath
    ring.scale.setScalar(1 + pulse * .03);
    ringMat.opacity = .82 + pulse * .13;
    // Beam is a distant landmark only: gone inside ~5m, full past ~21m.
    beamMat.opacity = (.045 + pulse * .025) * Math.max(0, Math.min(1, (md - 5) / 16));
    beam.visible = beamMat.opacity > .004;
    // h14: pickup on foot at the Dakghar ring only; delivery via dialogue
    // (closeDlg). Driving slowly past used to complete both, dialogue unseen.
    if (!dlg && !carrying && onFoot && md < 3.2 && Math.abs(v.speed) < 1.2) {
      carrying = true; say('Parcel uthaya! Marked villager se baat karke deliver karo'); }
    (window as any).__mission = { carrying, rupees, dist: Math.round(md) };
  }
  audio.update(onFoot ? null : v.id, readout.kmh, input.throttle, dt, readout.rpmFrac, readout.shifting);
  // Drive8 tyre skid from drift slip + handbrake + lateral g (was silent).
  audio.setSkid(onFoot ? 0 : Math.max(0, Math.min(1,
    ((Math.abs(v.slip) - .06) * 2.2
      + (input.handbrake && Math.abs(v.speed) > 4 ? .35 : 0)
      + Math.max(0, Math.abs(readout.latG) - .55) * .8)
    * Math.min(1, Math.abs(v.speed) / 6))));
  shor = Math.max(0, shor - dt * 1.5);
  saveT += dt;
  if (!AUTO && !TALK && saveT > 2) { saveT = 0; try { localStorage.setItem('daakiya-save-drive9', JSON.stringify({ x: v.x, z: v.z, heading: v.heading, id: v.id, shor, rupees, missionIdx, carrying, onFoot, parked: parked.map(p => ({ id: p.id, x: p.x, z: p.z, heading: p.heading })) })); } catch {} } // h14 save: onFoot+parked (was respawning seated, fleet gone)
  // player-following shadow frustum, snapped to reduce texel swimming
  const snap = 0.5; // h14: 2m steps made shadows visibly jump while driving
  sun.position.set(Math.round(v.x / snap) * snap - 58, 40, Math.round(v.z / snap) * snap + 32); // late-afternoon, matches testLoop sky glow
  sun.target.position.set(Math.round(v.x / snap) * snap, 0, Math.round(v.z / snap) * snap);
  sun.target.updateMatrixWorld();

  trees.update(simT);
  // target.y = real ground height (was 0, which left the landing thump
  // inert): dropping off a canal bank now registers in chase.update.
  chase.baseDist = onFoot ? 5.5 : { cycle: 5.6, scooter: 6, auto: 6.8, pickup: 7.4, tractor: 7.6, truck: 9.4 }[v.id]; // closer: car shrank at speed
  chase.pullMinDist = onFoot ? 1.6 : { cycle: 2.2, scooter: 2.4, auto: 3, pickup: 3.4, tractor: 3.4, truck: 4.6 }[v.id];
  camObstacles.length = CAM_STATIC;
  for (const q of [...parked, ...traffic.map(t => ({ ...trafficPoseKnocked(t), id: t.id }))]) {
    const fp = FOOTPRINT[q.id], qfx = Math.sin(q.heading), qfz = Math.cos(q.heading);
    for (const off of [fp.half, 0, -fp.half])
      camObstacles.push({ x: q.x + qfx * off, z: q.z + qfz * off, r: fp.r });
  }
  chase.update(dt, now / 1000, _camTarget.set(ix, gy, iz), ih, v.speed, v.slip, onFoot, camObstacles, boxColliders, input.steer, input.throttle); // drive9 intent: align cancel + reverse swing
  updateDlgCam(dt); // after chase: blend toward/away from dialogue two-shot
  renderer.render(scene, cam);

  (window as any).__state = {
    x: +v.x.toFixed(1), z: +v.z.toFixed(1), kmh: +readout.kmh.toFixed(1),
    heading: +v.heading.toFixed(2), fps, draws: renderer.info.render.calls,
    nearNpc: nearNpc?.name ?? null, dlg: dlg ? dlg.npc.name + ' ' + (dlg.i + 1) + '/' + dlg.lines.length : null,
    // loaded: player GLB swapped in (false = fallback boxes, hour8-canal);
    // proof shots should wait for loaded && heroLoaded before capturing.
    loaded: !!mesh.userData.loaded, loadError: mesh.userData.loadError ?? null,
    loadErrors: [...loadErrors],
    heroLoaded: hero.group.children.length > 0,
    simT: +simT.toFixed(2), frames: totalFrames, groundY: +heightAt(v.x, v.z).toFixed(3),
    autoRev: autoRevT > 0,
    tris: renderer.info.render.triangles, onFoot, vehicle: v.id, shor: Math.round(shor),
    parked: parked.length, meshInScene: !!mesh.parent, traffic: traffic.length,
    debug: DEBUG,
  };
  // Player HUD (~10Hz): mode + speed, objective with bearing arrow and
  // distance, a controls hint that is full-strength for 7s after each
  // mode/vehicle change then fades to a faint reminder, and the transient
  // message on its own fading line. Yaw/g/fps/draws/tris are ?debug=1 only.
  hudAcc += rawDt;
  if (hudAcc >= .1) { hudAcc = 0;
    const tgt = missionTarget();
    const tx = tgt ? tgt.x : DAKGHAR.x, tz = tgt ? tgt.z : DAKGHAR.z;
    const dist = Math.round(Math.hypot(tx - v.x, tz - v.z));
    // Bearing relative to facing (forward = sin/cos heading; +rel = target
    // to the left, hence the negated CSS rotation for the ↑ arrow).
    const rel = Math.atan2(tx - v.x, tz - v.z) - v.heading;
    const arrowDeg = -Math.atan2(Math.sin(rel), Math.cos(rel)) * 180 / Math.PI;
    const key = dlg ? 'dlg' : onFoot ? 'foot' : v.id;
    if (key !== hintKey && (onFoot || mesh.userData.loaded || mesh.userData.loadError)) { hintKey = key; hintAt = simT; } // drive5: fade clock starts when he can actually drive, not behind loading overlay
    const hintAge = simT - hintAt;
    const hintOp = DEBUG || AUTO ? .92
      : hintAge < 7 ? .92 : hintAge < 11 ? .92 - (hintAge - 7) / 4 * .37 : .55; // h14: .16 floor = gone before a new player tried everything
    if (mesh.userData.loadError && loadErrorShownFor !== mesh) {
      loadErrorShownFor = mesh;
      say(`Gaadi load nahi hui (${mesh.userData.loadError}) — fallback chal raha hai, 1-6 se dusri try karo`);
    }
    const hint = COARSE
      ? onFoot ? '▲ chalo · ◀ ▶ turn · 💬 tap baat · E enter · Q shove · 🚗 gaadi badlo'
        : v.id === 'cycle' ? 'Tap ▲ pedal tez · ◀ ▶ steer · ◉ drift · F out · 🚗 gaadi'
        : '◀ ▶ steer · ▲ gas · ▼ brake · STOP zor brake · ◉ drift · 📯 horn · F out · 🚗 gaadi'
      : onFoot ? 'WASD chalo · Shift daud · T baat · E gaadi · Q shove'
        : v.id === 'cycle' ? 'Tap W pedal tez · A/D steer · Space brake · 1-6 gaadi badlo · F bahar'
        : 'W chalao · A/D mod · S brake/reverse · Shift zor brake · Space drift · H horn · 1-6 gaadi · F bahar'; // drive5: S is primary brake, was never stated
    hud.innerHTML =
      `<div class="hud-top"><span class="hud-mode">${onFoot ? 'On foot' : v.id}</span>` +
      `<span class="hud-speed">${readout.kmh.toFixed(0)}<small> km/h</small></span></div>` +
      (onFoot || v.id === 'cycle' ? '' :
        `<div class="hud-gear"><span>${v.speed < -.2 ? 'R' : readout.kmh < .5 ? 'N' : readout.gear}</span>` +
        `<span class="hud-rpm"><i style="width:${(readout.rpmFrac * 100).toFixed(0)}%"></i></span>` +
        `<small>${Math.round(readout.rpm)} rpm</small></div>`) +
      `<div class="hud-obj"><span class="hud-arrow" style="transform:rotate(${arrowDeg.toFixed(0)}deg)">↑</span>` +
      `<span>📦 ${carrying && tgt ? 'Deliver: ' + tgt.name + ' se baat karo' : 'Parcel uthao — Dakghar'} · ${dist}m</span>` +
      `<span class="hud-meta">₹${rupees}${shor >= 2 ? ` · <span${shor > 45 ? ' class="hud-shor"' : ''}>Shor ${shor.toFixed(0)}</span>` : ''}</span></div>` +
      (dlg ? '' : `<div class="hud-hint" style="opacity:${hintOp.toFixed(2)}">${hint}</div>`) +
      (msgT > 0 ? `<div class="hud-msg" style="opacity:${Math.min(1, msgT).toFixed(2)}">${msg}</div>` : '') +
      // Drive8: person/building/vehicle GLB failures in HUD, not console-only.
      (loadErrors.length ? `<div class="hud-msg">⚠ Load fail: ${loadErrors[loadErrors.length - 1]}${loadErrors.length > 1 ? ` (+${loadErrors.length - 1} aur)` : ''}</div>` : '') +
      (DEBUG ? `<div class="hud-debug">${fps} fps · ${renderer.info.render.calls} draws · ` +
        `${(renderer.info.render.triangles / 1000).toFixed(0)}k tris · yaw ${readout.yawDeg.toFixed(0)}°/s · ` +
        `${readout.latG.toFixed(2)}g · ${v.x.toFixed(0)},${v.z.toFixed(0)}</div>` : '');
  }
}
// ?talk=1 proof: on foot 1.6m road-side (north) of the nearest NPC with
// the dialogue two-shot already open, so one screenshot proofs it. Uses
// the real startDlg path; save load/write are skipped above so the proof
// never clobbers a player's save. Screenshot after __state.dlg is set,
// heroLoaded, and ~1s for the two-shot blend (0.85s) to settle.
if (TALK && npcs.length) {
  const n = npcs.reduce((best, c) =>
    Math.hypot(c.x - v.x, c.z - v.z) < Math.hypot(best.x - v.x, best.z - v.z) ? c : best);
  mesh.position.set(v.x, 0, v.z); mesh.rotation.y = v.heading;
  parked.push({ mesh, id: v.id, x: v.x, z: v.z, heading: v.heading, vx: 0, vz: 0, yawVel: 0 }); // E re-enters it
  onFoot = true; hero.group.visible = true;
  v.x = n.x; v.z = n.z - 1.6; v.speed = 0;
  v.heading = Math.atan2(n.x - v.x, n.z - v.z); // face the NPC
  chase.yaw = v.heading;
  cam.position.set(v.x - Math.sin(v.heading) * 6, 3, v.z - Math.cos(v.heading) * 6);
  cam.lookAt(n.x, 1.25, n.z); // seed startDlg's side latch + blend from behind
  resetInterp();
  startDlg(n);
}
requestAnimationFrame(frame);
addEventListener('resize', () => {
  cam.aspect = innerWidth / innerHeight;
  cam.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
