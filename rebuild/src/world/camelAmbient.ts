// camelAmbient.ts — Drive95 lane-animals (was Drive94 Mint static).
// Ratin kept the kenchoo camel (CC BY, after yankobe) and it was
// downloaded 2026-12-24; it replaces the Drive94 static Mint
// dromedary. The source clip is a 12.6 s standing idle (neck/head
// sway, tail, weight shift — legs near-static, measured), so the
// camels stay tethered at their spots but now breathe/sway with
// real articulation instead of whole-body micro-motion on a
// statue. No walk clip exists in the source; a walking camel
// needs a different model, not statue-sliding this one.
// Model: "Camel (Download the original glb)" by kenchoo, CC BY
// 4.0, decimated 79165->11979 tris, sandy dust regrade, textures
// 512, 0.75 x 2.17 x 2.57 m, head +Z, ground Y=0 (assets/camel.glb).
import * as THREE from 'three';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF, reportLoadError } from './assets.ts';
import type { ColliderRegistry } from './colliders.ts';
import { camelPose, farTickStep, skinNearStep } from './animalSkinLaw.ts';

export interface CamelSpot { x: number; z: number; yaw: number;
  scale: number; phase: number }
/** West grazing strip x[-15,-10] (flooded field E edge x-15,
 *  haveli W wall x-10), clear of cow homes (-12,32)/(-11,27).
 *  Placement NOT screenshot-verified — integrator to confirm. */
export const CAMELS: CamelSpot[] = [
  { x: -12.8, z: 36.5, yaw: .6, scale: 1, phase: 0 },
  { x: -11.4, z: 39.8, yaw: -2.1, scale: .94, phase: 2.4 },
];
export const CAMEL_DIMS = { w: .747, h: 2.17, len: 2.567 } as const;

/** Leg bones by exact GLB name (census 2026-12-24), leg 0..3 =
 *  FL FR RL RR: [hip, knee, foot]. Hip hinge local Y, knee
 *  local X, foot root-level (counter-rotated in update). */
const CAMEL_LEGS: [string, string, string][] = [
  ['FrontLeg.L', 'FrontUpLeg.L', 'FrontFoot.L'],
  ['FrontLeg.R', 'FrontUpLeg.R', 'FrontFoot.R'],
  ['BackLeg.L', 'BackUpLeg.L', 'BackFoot.L'],
  ['BackLeg.R', 'BackUpLeg.R', 'BackFoot.R'],
];
/** Phase 2 wander stays OFF until strip-clearance screenshot +
 *  leg-overlay probe; root then moves at camelPose identity
 *  speed only. Tethered bouts below never move the root. */
const CAMEL_WANDER = false;

export interface Camels { group: THREE.Group;
  update: (t: number, camX: number, camZ: number) => void;
  loaded: () => boolean }
export function initCamels(scene: THREE.Scene, opts: {
  heightAt?: (x: number, z: number) => number;
  registry?: ColliderRegistry } = {}): Camels {
  const group = new THREE.Group(); scene.add(group);
  const heightAt = opts.heightAt ?? (() => 0);
  interface CamelLeg { hip: THREE.Object3D; knee: THREE.Object3D;
    foot: THREE.Object3D; hipQ: THREE.Quaternion;
    kneeQ: THREE.Quaternion; footQ: THREE.Quaternion }
  interface CamelInst { obj: THREE.Object3D; idx: number;
    mixer: THREE.AnimationMixer; act?: THREE.AnimationAction;
    legs: CamelLeg[]; casters: THREE.Mesh[]; near: boolean;
    spot: CamelSpot; x: number; z: number; yaw: number;
    phase: number; boutT: number; nextBout: number;
    targetYaw: number; seed: number; farAcc: number; env: number }
  const camels: CamelInst[] = [];
  const qTmp = new THREE.Quaternion(), qTgt = new THREE.Quaternion();
  const xAxis = new THREE.Vector3(1, 0, 0);
  const yAxis = new THREE.Vector3(0, 1, 0);
  const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  let isLoaded = false;
  let lastT = 0;
  // Capsule colliders register immediately (role 'animal', flesh,
  // vehiclePushable like stock) so a slow GLB load never leaves a
  // walk-through gap where the camel will stand.
  if (opts.registry) CAMELS.forEach((s, i) => {
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), half = .72 * s.scale;
    opts.registry!.register({ id: `animal:camel-${i}`, x: s.x, z: s.z,
      y0: 0, y1: CAMEL_DIMS.h * s.scale, cls: 'hard', material: 'flesh',
      entity: `camel-${i}`, role: 'animal', vehiclePushable: true,
      shape: { kind: 'capsule2d', ax: -fx * half, az: -fz * half,
        bx: fx * half, bz: fz * half, r: .38 * s.scale } });
  });
  loadGLTF('assets/camel.glb').then(gltf => {
    CAMELS.forEach((spot, idx) => {
      const obj = skeletonClone(gltf.scene);
      const casters: THREE.Mesh[] = [];
      obj.traverse(o => { const m = o as THREE.Mesh;
        if (m.isMesh) { m.castShadow = true; casters.push(m);
          m.receiveShadow = false;
          m.frustumCulled = false;
          const mat = (m.material as THREE.MeshStandardMaterial).clone();
          if ('envMapIntensity' in mat) mat.envMapIntensity = .35;
          m.material = mat; } });
      obj.position.set(spot.x, heightAt(spot.x, spot.z), spot.z);
      obj.rotation.y = spot.yaw;
      obj.scale.setScalar(spot.scale);
      group.add(obj);
      // Bind capture before play; <4 legs => no overlay, no bout
      // (tethered idle fallback, never statue-slide/rotate).
      const legs: CamelLeg[] = [];
      for (const [h, k, f] of CAMEL_LEGS) {
        const hip = obj.getObjectByName(h);
        const knee = obj.getObjectByName(k);
        const foot = obj.getObjectByName(f);
        if (hip && knee && foot) legs.push({ hip, knee, foot,
          hipQ: hip.quaternion.clone(),
          kneeQ: knee.quaternion.clone(),
          footQ: foot.quaternion.clone() }); }
      if (legs.length < 4) legs.length = 0;
      const mixer = new THREE.AnimationMixer(obj);
      const clip = gltf.animations.find(c => c.name === 'idle')
        ?? gltf.animations[0];
      let act: THREE.AnimationAction | undefined;
      if (clip) {
        act = mixer.clipAction(clip);
        act.setLoop(THREE.LoopRepeat, Infinity);
        act.time = spot.phase % clip.duration; // no lockstep statues
        act.play();
      }
      camels.push({ obj, idx, mixer, act, legs, casters,
        near: true, spot, x: spot.x, z: spot.z, yaw: spot.yaw,
        phase: spot.phase, boutT: 0, nextBout: 0,
        targetYaw: spot.yaw, seed: .37 + idx * .41,
        farAcc: 0, env: 0 });
    });
    isLoaded = true;
  }).catch(err => { console.warn('camel GLB failed', err);
    reportLoadError('camel.glb', err); });
  return { group, loaded: () => isLoaded,
    update(t: number, camX: number, camZ: number) {
      // main passes performance.now()/1000; mixer wants dt.
      const dt = lastT ? Math.min(.1, Math.max(0, t - lastT)) : 0;
      lastT = t;
      for (const c of camels) {
        const dist = Math.hypot(c.x - camX, c.z - camZ);
        const was = c.near;
        c.near = skinNearStep(c.near, dist, false);
        if (c.near !== was)
          for (const m of c.casters) m.castShadow = c.near;
        c.obj.visible = true; // drawn at every range, as skins
        if (!c.near) { // Drive239 camel §1: 2 Hz idle tick, bout
          // clock keeps honest time (was frozen idle statue).
          const f = farTickStep(c.farAcc, dt, 0);
          c.farAcc = f.acc;
          if (f.tick) { c.mixer.update(f.stepDt);
            if (c.boutT > 0) c.boutT -= f.stepDt; }
          continue; }
        // Bout: hero within 18 m => alert face-hero (clamped);
        // else periodic step-turn. Both gated by nextBout
        // cooldown (Drive239 §2: alert previously retriggered
        // back-to-back while hero stood near). No honk edge is
        // wired in main; proximity is the honest trigger today.
        if (!c.nextBout) c.nextBout = t + 6 + c.idx * 7;
        if (c.boutT <= 0 && c.legs.length === 4 && t >= c.nextBout) {
          if (dist < 18) {
            const heroYaw = Math.atan2(camX - c.x, camZ - c.z);
            const dy = wrapPi(heroYaw - c.spot.yaw);
            if (Math.abs(dy) > .18) {
              c.targetYaw = c.spot.yaw
                + Math.max(-.6, Math.min(.6, dy));
              c.boutT = 2.5; c.nextBout = t + 14 + c.seed * 8; }
            else c.nextBout = t + 4; // already facing: recheck soon
          } else {
            c.targetYaw = c.spot.yaw
              + (((c.seed * 7.31 + t * .013) % 1) - .5) * .7;
            c.boutT = 2 + (c.seed * 5 % 1);
            c.nextBout = t + 14 + c.seed * 8; } }
        // Envelope: ramp in/out over .45 s. Overlay applied every
        // frame env>0, decays to bind/mixer pose at env=0 — knee/
        // foot are NOT in the idle clip, so without this they
        // stayed frozen bent after every bout.
        c.env = Math.max(0, Math.min(1,
          c.env + (c.boutT > 0 ? dt : -dt) / .45));
        if (c.boutT > 0) c.boutT -= dt;
        c.mixer.update(dt);
        if (c.env > 0 && c.legs.length === 4) {
          const v = CAMEL_WANDER ? .65 : .5; // pseudo-speed tethered
          const pose = camelPose(v, c.phase);
          c.phase += Math.PI * 2 * pose.freq * dt * c.env;
          const dy = wrapPi(c.targetYaw - c.yaw);
          c.yaw += Math.max(-.25 * dt, Math.min(.25 * dt, dy))
            * c.env;
          if (CAMEL_WANDER) { // root at identity speed, r<=3.5 m
            c.x += Math.sin(c.yaw) * v * dt;
            c.z += Math.cos(c.yaw) * v * dt;
            const dx = c.x - c.spot.x, dz = c.z - c.spot.z;
            const r = Math.hypot(dx, dz);
            if (r > 3.5) { c.x = c.spot.x + dx / r * 3.5;
              c.z = c.spot.z + dz / r * 3.5;
              c.targetYaw = Math.atan2(-dx, -dz); }
            if (opts.registry) {
              const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
              const half = .72 * c.spot.scale;
              opts.registry.update(`animal:camel-${c.idx}`,
                { x: c.x, z: c.z, shape: { kind: 'capsule2d',
                  ax: -fx * half, az: -fz * half,
                  bx: fx * half, bz: fz * half,
                  r: .38 * c.spot.scale } }); } }
          // Tethered amp .45 = weight-shift step, not identity
          // gait (full amp in place would skate .29 m/stance).
          const ampScale = (CAMEL_WANDER ? 1 : .45) * c.env;
          for (let leg = 0; leg < 4; leg++) {
            const b = c.legs[leg], lp = pose.legs[leg];
            // Hip is mixer-animated: blend by env, back to clip.
            qTgt.copy(b.hipQ).multiply(qTmp.setFromAxisAngle(
              yAxis, lp.hip * ampScale));
            b.hip.quaternion.slerp(qTgt, c.env);
            // Knee/foot not in clip: exact env-scaled target,
            // env=0 is bind — no frozen bent knee/foot.
            qTgt.copy(b.kneeQ).multiply(qTmp.setFromAxisAngle(
              xAxis, lp.knee * ampScale));
            b.knee.quaternion.copy(qTgt);
            // Foot joint is root-level: world-Y pre-multiply by
            // the same signed hip angle or the ankle tears.
            qTgt.copy(qTmp.setFromAxisAngle(yAxis,
              lp.hip * ampScale)).multiply(b.footQ);
            b.foot.quaternion.copy(qTgt); } }
        if (c.act) c.act.setEffectiveWeight(1 - .55 * c.env);
        c.obj.position.set(c.x, heightAt(c.x, c.z), c.z);
        c.obj.rotation.y = c.yaw;
      }
    } };
}
