// Drive38 P02: setCarry wiring against REAL GLBs (personAnim pattern).
// Headless bone-math asserts only — NOT a realism/feel pass. Gate is
// Ratin seeing grass/parcel carry moving in real Chrome.
// Run: node --experimental-strip-types src/world/carryWiring.test.ts
declare const process: any;
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
// @ts-ignore node builtin in test
import { dirname, join } from 'node:path';
// @ts-ignore node builtin in test
import { fileURLToPath } from 'node:url';
import { carryPose, type CarryKind } from './carryPose.ts';
// @ts-ignore three types in node test
import * as THREE from 'three';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const pub = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'assets');
const b64 = (f: string) => readFileSync(join(pub, f)).toString('base64');
(globalThis as any).window = {
  __GLB_B64: { 'npc-woman.glb': b64('npc-woman.glb'),
               'npc-farmer.glb': b64('npc-farmer.glb'),
               'hero.glb': b64('hero.glb') },
  fetch: globalThis.fetch,
};
const { personMesh } = await import('./assets.ts');

async function load(url: string, clip: string) {
  const p: any = personMesh(url);
  for (let i = 0; i < 200 && !p.has(clip); i++)
    await new Promise(r => setTimeout(r, 25));
  if (!p.has(clip)) throw new Error(`${url} never loaded ${clip}`);
  return p;
}
const step = (p: any, sec: number) => {
  for (let t = 0; t < sec; t += 1 / 60) p.update(1 / 60, 1 / 60);
};
const handPos = (p: any, name: string) => {
  const v = new THREE.Vector3();
  p.group.getObjectByName(name).getWorldPosition(v);
  return v;
};
const dist = (a: any, b: readonly number[]) =>
  Math.hypot(a.x - b[0], a.y - b[1], a.z - b[2]);

async function carryCase(tag: string, url: string, clip: string,
    kind: CarryKind, handL: string, handR: string) {
  const p = await load(url, clip);
  p.setAnim(clip); step(p, .5);
  chk(`${tag} carryErr -1 before carry`, p.carryErr() === -1);
  const pose = carryPose({ kind, speed: 1.05, phase: .7, carryT: 9, seed: .3 });
  p.setCarry(pose, 1);
  step(p, 2); // 120 frames: clock-spin would integrate the lean/IK
  const err = p.carryErr();
  chk(`${tag} ${kind} carryErr <= .02 at full weight`,
    err >= 0 && err <= .02, `err=${(err * 1000).toFixed(1)}mm`);
  // Grip hand on authored target, or on the reach-clamped target
  // when the authored one is past this rig's arm (woman grass-head:
  // walk shoulder y~1.14, arm .449 m — clamp lands palm on bundle
  // lower side; carryErr above gates the clamped contact <= .02).
  if (pose.gripL) chk(`${tag} grip hand L on target/clamp`,
    dist(handPos(p, handL), pose.handL) <= .06,
    `d=${(dist(handPos(p, handL), pose.handL) * 1000).toFixed(1)}mm`);
  if (pose.gripR) chk(`${tag} grip hand R on target/clamp`,
    dist(handPos(p, handR), pose.handR) <= .06,
    `d=${(dist(handPos(p, handR), pose.handR) * 1000).toFixed(1)}mm`);
  // Free arm: reach-clamped hang, never straight-arm past NPC reach.
  const free = pose.gripL ? handR : handL;
  const freeTgt = pose.gripL ? pose.handR : pose.handL;
  if (!pose.gripL || !pose.gripR)
    chk(`${tag} free hand hangs below shoulder, near target`,
      handPos(p, free).y < 1.1 && dist(handPos(p, free), freeTgt) <= .12,
      `y=${handPos(p, free).y.toFixed(2)} d=${dist(handPos(p, free), freeTgt).toFixed(3)}`);
  // Release: err back to -1, hands leave the carry targets (restore
  // discipline — no frozen carry pose, no integrated lean).
  p.setCarry(null, 0); step(p, .5);
  chk(`${tag} release carryErr -1`, p.carryErr() === -1);
  const gripHand = pose.gripR ? handR : handL;
  const gripTgt = pose.gripR ? pose.handR : pose.handL;
  chk(`${tag} release hand leaves grip target`,
    dist(handPos(p, gripHand), gripTgt) > .05,
    `d=${dist(handPos(p, gripHand), gripTgt).toFixed(3)}`);
  return p;
}

await carryCase('Kamla(woman)', 'assets/npc-woman.glb', 'Walk_Carry_Loop',
  'grass-head', 'hand_l', 'hand_r');
await carryCase('Balwan(farmer)', 'assets/npc-farmer.glb', 'Walk_Carry_Loop',
  'grass-shoulder', 'hand_l', 'hand_r');
// Hero GLB cannot load in node (GLTFLoader texture path needs
// self/Image); hero setCarry shares this solver + the seated-proven
// Mixamo frame constants, and __b5foot carryErrMm measures it in
// Chrome capture. NPC rigs are the unproven half — gated here.

console.log(fail ? `carryWiring: ${fail} FAIL` : 'carryWiring: ALL PASS');
process.exit(fail ? 1 : 0);
