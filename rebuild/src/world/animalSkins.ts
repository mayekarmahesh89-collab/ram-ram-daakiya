// Drive95 lane-animals: Sketchfab GLB skins for horse/cow/dog,
// replacing the procedural clay bodies (buffalo/goat stay clay —
// no licence-safe realistic rigged model was kept for them).
// The sim in animals.ts is untouched: behaviour, colliders, ride
// law (60 km/h gallop, Space fence jump), scold/shove/honk all
// keep working; this module only draws the body and plays clips
// from the sim state (Animals.skinFeed).
//
// Models (CC BY 4.0, credits in CREDITS.md + GLB extras):
// horse.glb Ayan gallop clip only (Drive96: procedural legs at
// walk/trot/canter from the sim phase, clip phase-locked for
// spine/neck/tail, see animalSkinLaw), cow.glb idle clip +
// procedural leg swing, dog.glb Animal Animator wolf retextured
// tan as a street dog with real idle/walk/trot/gallop/sniff/sit.
// On any load failure the clay body stays visible.
import * as THREE from 'three';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF, reportLoadError } from './assets.ts';
import type { Animals, SkinSlot, Species } from './animals.ts';
import { horsePose, HORSE_CLIP_PHASE_OFF, dogClipLaw,
  cowPose, skinNearStep, farTickStep, type SkinSpecies }
  from './animalSkinLaw.ts';

const URLS: Record<SkinSpecies, string> = {
  horse: 'assets/horse.glb',
  cow: 'assets/cow.glb',
  dog: 'assets/dog.glb',
};
const COUNTS: Record<SkinSpecies, number> = { horse: 2, cow: 3, dog: 4 };
/** Cow leg bones for the walk overlay, leg 0..3 = FL FR RL RR. */
const COW_LEGS: [string, string][] = [
  ['Cow_l_FrontLeg_HipSHJnt', 'Cow_l_FrontLeg_Knee1SHJnt'],
  ['Cow_r_FrontLeg_HipSHJnt', 'Cow_r_FrontLeg_Knee1SHJnt'],
  ['Cow_l_HindLeg_HipSHJnt', 'Cow_l_HindLeg_Knee1SHJnt'],
  ['Cow_r_HindLeg_HipSHJnt', 'Cow_r_HindLeg_Knee1SHJnt'],
];

/** Horse leg bones, leg 0..3 = FL FR RL RR, [hip, knee,
 *  fetlock]. Three strips dots from GLB node names
 *  (upper_arm.L_38 -> upper_armL_38), so match by pattern. */
const HORSE_LEGS: RegExp[][] = [
  [/^upper_arm\.?L/, /^forearm\.?L/, /^hand\.?L/],
  [/^upper_arm\.?R/, /^forearm\.?R/, /^hand\.?R/],
  [/^thigh\.?L/, /^shin\.?L/, /^foot\.?L/],
  [/^thigh\.?R/, /^shin\.?R/, /^foot\.?R/],
];
interface HorseBone { bone: THREE.Object3D;
  bindQ: THREE.Quaternion; bindP: THREE.Vector3 }

interface SkinInstance {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  current: string;
  weight: number; // smoothed horse gallop-clip weight
  procW: number; // smoothed horse procedural-leg weight
  idleT: number; // dog sit timer / horse idle-breath timer
  near: boolean; // Drive126 far state (10 Hz pose, root drawn)
  farAcc: number; // far-moving tick accumulator
  casters: THREE.Mesh[]; // shadow casters, off when far
  horseLegs: HorseBone[][]; // [leg][hip,knee,fetlock]
  neck: HorseBone | null;
  legBones: { hip: THREE.Object3D; knee: THREE.Object3D;
    hipQ: THREE.Quaternion; kneeQ: THREE.Quaternion;
    hipP: THREE.Vector3 }[];
}

export interface AnimalSkins {
  group: THREE.Group;
  loaded: () => SkinSpecies[];
  update: (dt: number, camX: number, camZ: number) => void;
}

export function initAnimalSkins(scene: THREE.Scene,
    animals: Animals): AnimalSkins {
  const group = new THREE.Group(); scene.add(group);
  const byId = new Map<string, SkinInstance>();
  const loadedSet = new Set<SkinSpecies>();
  const slots: SkinSlot[] = Array.from({ length: 24 }, () => ({
    id: '', sp: 'cow' as Species, x: 0, y: 0, z: 0, yaw: 0, spd: 0,
    state: 'idle', ridden: false, airborne: false, phase: 0,
    seed: 0, roll: 0 }));
  const qTmp = new THREE.Quaternion();
  const qTgt = new THREE.Quaternion();
  const vTmp = new THREE.Vector3();
  const vScale = new THREE.Vector3();
  const xAxis = new THREE.Vector3(1, 0, 0);

  for (const sp of Object.keys(URLS) as SkinSpecies[]) {
    loadGLTF(URLS[sp]).then(gltf => {
      for (let i = 0; i < COUNTS[sp]; i++) {
        const root = skeletonClone(gltf.scene);
        const casters: THREE.Mesh[] = [];
        root.traverse(o => {
          const m = o as THREE.Mesh;
          if (m.isMesh) {
            m.castShadow = sp !== 'dog';
            if (m.castShadow) casters.push(m);
            m.receiveShadow = false;
            m.frustumCulled = false; // skinned bounds lie; cull by sim pos
            const src = m.material as THREE.MeshStandardMaterial;
            const mat = src.clone();
            // Per-individual dusty tint so a herd is not clones.
            const v = .9 + ((i * 37 + sp.length * 11) % 10) * .018;
            mat.color.setRGB(v, v * .985, v * .955);
            if ('envMapIntensity' in mat) mat.envMapIntensity = .35;
            m.material = mat;
          }
        });
        const mixer = new THREE.AnimationMixer(root);
        const actions = new Map<string, THREE.AnimationAction>();
        for (const clip of gltf.animations) {
          const act = mixer.clipAction(clip);
          act.setLoop(THREE.LoopRepeat, Infinity);
          actions.set(clip.name, act);
        }
        const legBones: SkinInstance['legBones'] = [];
        if (sp === 'cow') {
          for (const [hipName, kneeName] of COW_LEGS) {
            const hip = root.getObjectByName(hipName);
            const knee = root.getObjectByName(kneeName);
            if (hip && knee) legBones.push({ hip, knee,
              hipQ: hip.quaternion.clone(), hipP: hip.position.clone(),
              kneeQ: knee.quaternion.clone() });
          }
        }
        const horseLegs: HorseBone[][] = [];
        let neck: HorseBone | null = null;
        if (sp === 'horse') {
          const find = (re: RegExp): HorseBone | null => {
            let hit: THREE.Object3D | null = null;
            root.traverse(o => { if (!hit && re.test(o.name)) hit = o; });
            return hit ? { bone: hit,
              bindQ: (hit as THREE.Object3D).quaternion.clone(),
              bindP: (hit as THREE.Object3D).position.clone() }
              : null;
          };
          for (const leg of HORSE_LEGS) {
            const bones = leg.map(find);
            if (bones.every(Boolean))
              horseLegs.push(bones as HorseBone[]);
          }
          neck = find(/^spine\.?010/);
          if (horseLegs.length < 4)
            console.warn('horse leg bones not found', horseLegs.length);
        }
        root.visible = false;
        group.add(root);
        byId.set(`${sp}-${i}`, { root, mixer, actions,
          current: '', weight: 0, procW: 1, idleT: 0, near: true,
          farAcc: 0, casters, legBones,
          horseLegs, neck });
      }
      loadedSet.add(sp);
      animals.setSkinSpecies(sp, true); // clay off only once GLB is in
    }).catch(err => {
      console.warn(`${sp} GLB failed, keeping clay body`, err);
      reportLoadError(`${sp}.glb`, err);
    });
  }

  function play(inst: SkinInstance, clip: string, fade = .28) {
    if (inst.current === clip) return;
    const next = inst.actions.get(clip); if (!next) return;
    const prev = inst.actions.get(inst.current);
    next.reset().setEffectiveWeight(1).play();
    if (prev && prev !== next) prev.crossFadeTo(next, fade, false);
    inst.current = clip;
  }

  return {
    group,
    loaded: () => [...loadedSet],
    update(dt: number, camX: number, camZ: number) {
      if (!byId.size) return;
      const n = animals.skinFeed(slots);
      for (let i = 0; i < n; i++) {
        const s = slots[i];
        const inst = byId.get(s.id); if (!inst) continue;
        const dist = Math.hypot(s.x - camX, s.z - camZ);
        const wasNear = inst.near;
        inst.near = skinNearStep(inst.near, dist, s.ridden);
        // Drive126: root drawn + posed at every range. Far-moving
        // ticks pose/mixer at 10 Hz (phase-fed horse/cow stay in
        // sync; dog clip lags, it has no sim-phase lock anyway);
        // far-stationary freezes. Never statue-slide, never ghost.
        inst.root.visible = true;
        inst.root.position.set(s.x, s.y, s.z);
        inst.root.rotation.set(0, s.yaw, s.roll, 'YXZ');
        if (inst.near !== wasNear)
          for (const m of inst.casters) m.castShadow = inst.near;
        let stepDt = dt;
        if (!inst.near) { // Drive183 travel-bounded tick, idle 2Hz
          const f = farTickStep(inst.farAcc, dt, s.spd);
          inst.farAcc = f.acc;
          if (!f.tick) continue;
          stepDt = f.stepDt; }
        if (s.sp === 'horse') {
          const pose = horsePose(s.spd, s.phase, s.airborne);
          // Smooth weights so gait changes / jump takeoff never
          // pop leg amplitude.
          inst.weight += (pose.clipWeight - inst.weight)
            * Math.min(1, stepDt * 5);
          inst.procW += (pose.procWeight - inst.procW)
            * Math.min(1, stepDt * 6);
          inst.idleT = s.spd > .18 ? 0 : inst.idleT + stepDt;
          const act = inst.actions.get('gallop');
          if (act) {
            if (!act.isRunning()) act.play();
            act.setEffectiveWeight(inst.weight);
            act.setEffectiveTimeScale(1);
            // Phase-lock the clip to the sim gait phase: spine/
            // neck/tail move with the procedural legs, hoof
            // dust and rider bob instead of a free-running clock.
            const cyc = s.phase / (Math.PI * 2)
              + HORSE_CLIP_PHASE_OFF;
            act.time = (cyc - Math.floor(cyc))
              * act.getClip().duration;
          }
          inst.mixer.update(0);
          const pw = inst.procW;
          if (pw > .001) {
            for (let leg = 0; leg < inst.horseLegs.length; leg++) {
              const lp = pose.legs[leg], bones = inst.horseLegs[leg];
              const angs = [lp.hip, lp.knee, lp.fetlock];
              for (let j = 0; j < 3; j++) {
                qTgt.copy(bones[j].bindQ).multiply(
                  qTmp.setFromAxisAngle(xAxis, angs[j]));
                bones[j].bone.quaternion.slerp(qTgt, pw);
              }
              // Scapula/hip slide: drop the leg root in world Y
              // (parent-space offset) to plant the hoof at stance
              // extremes instead of floating on the pendulum arc.
              const hipBone = bones[0].bone;
              if (hipBone.parent) {
                hipBone.parent.getWorldQuaternion(qTmp).invert();
                hipBone.parent.getWorldScale(vScale);
                vTmp.set(0, -lp.drop, 0).applyQuaternion(qTmp)
                  .divide(vScale).add(bones[0].bindP);
                hipBone.position.lerp(vTmp, pw);
              }
            }
            if (inst.neck) {
              // Gait nod + idle breathing (neck bone is not in
              // the gallop clip, so no fight with the mixer).
              const breath = s.spd <= .18
                ? .022 * Math.sin(inst.idleT * 1.35 + s.seed)
                : 0;
              qTgt.copy(inst.neck.bindQ).multiply(
                qTmp.setFromAxisAngle(xAxis, pose.neck + breath));
              inst.neck.bone.quaternion.slerp(qTgt,
                1 - Math.exp(-stepDt * 8)); // Drive183 frame-rate indep
            }
            inst.root.position.y += pose.bob * pw;
            inst.root.rotation.set(pose.pitch * pw, s.yaw,
              s.roll + pose.roll * pw, 'YXZ');
          }
        } else if (s.sp === 'dog') {
          inst.idleT = s.spd > .18 ? 0 : inst.idleT + stepDt;
          const law = dogClipLaw(s.spd, s.state, inst.idleT, s.seed, inst.current);
          play(inst, law.clip);
          const act = inst.actions.get(law.clip);
          if (act) act.setEffectiveTimeScale(law.timeScale);
          inst.mixer.update(stepDt);
        } else { // cow: graze fades, procedural bovine legs (Q1/Q2)
          play(inst, 'idle', .4);
          const pose = cowPose(s.spd, s.phase);
          const act = inst.actions.get('idle');
          if (act) {
            act.setEffectiveWeight(pose.grazeW);
            act.setEffectiveTimeScale(.85 + ((s.seed * 3.71) % 1) * .3);
          }
          inst.mixer.update(stepDt);
          for (let leg = 0; leg < inst.legBones.length; leg++) {
            const b = inst.legBones[leg], lp = pose.legs[leg];
            qTgt.copy(b.hipQ).multiply(qTmp.setFromAxisAngle(xAxis, lp.hip));
            b.hip.quaternion.slerp(qTgt, pose.moveB);
            qTgt.copy(b.kneeQ).multiply(qTmp.setFromAxisAngle(xAxis, lp.knee));
            b.knee.quaternion.slerp(qTgt, pose.moveB);
            if (b.hip.parent && b.hipP) {
              b.hip.parent.getWorldQuaternion(qTmp).invert();
              b.hip.parent.getWorldScale(vScale);
              vTmp.set(0, -lp.drop, 0).applyQuaternion(qTmp)
                .divide(vScale).add(b.hipP);
              b.hip.position.copy(b.hipP).lerp(vTmp, pose.moveB);
            }
          }
        }
      }
    },
  };
}
