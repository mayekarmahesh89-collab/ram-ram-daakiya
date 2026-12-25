// Drive81 lane02: hero/seated visibility — tracking proof lens,
// hero-in-frame check, cab-glass veil. Headless framing/math
// only; Gate0 UNPASSED until Ratin drives in real Chrome, and
// walk/run feel is not proven by any check here.
//
// Drive80 tester evidence this pins against:
// - rank 7 hero-walk-close: hero (-16.2,53) Walk_Loop, cam
//   (-29.29,1.5,61.76) = 15.7m away, hero invisible, checks PASS.
// - rank 8 hero-jump: cam 3.3m as staged, hero behind bollard/HUD.
// - rank 10 hud-spawn-mounted: seatedErr 0, heroVisible true,
//   cab read empty behind the .20-opacity DoubleSide veil (.59).
declare const process: { exit(code: number): never };
import * as THREE from 'three';
import { followCamPose, pointInFrame, heroInFrame, veilAlpha }
  from './heroProof.ts';
import { dressVehicle, type SeatedVehicleId } from '../world/seated.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const near = (a: number, b: number, e = 1e-9) => Math.abs(a - b) < e;

// Tracking lens geometry (parseProofCam/sideCam convention).
{
  // Left flank at heading 0 = +X side, harness sideCam parity:
  // sideCam(-16.2,53,0,3.2,1.5,1.05) = cam (-13,1.5,53).
  const f = followCamPose(-16.2, 53, 0, -90, 3.2, 1.5, 1.05);
  ok('follow left flank matches sideCam', near(f.p[0], -13)
    && near(f.p[1], 1.5) && near(f.p[2], 53)
    && near(f.t[0], -16.2) && near(f.t[2], 53),
    `p=${f.p.map(n => n.toFixed(2))}`);
  // The lens follows: hero walks +2.5m, camera moves with him,
  // distance stays exactly the staged flank (rank-7 regression:
  // fixed camAt ended 15.7m away).
  const g = followCamPose(-16.2, 55.5, 0, -90, 3.2, 1.5, 1.05);
  ok('follow lens tracks walking hero at staged dist',
    near(Math.hypot(g.p[0] + 16.2, g.p[2] - 55.5), 3.2)
    && near(g.p[2] - f.p[2], 2.5));
  const rear = followCamPose(0, 0, 0, 0, 5, 2, 1);
  ok('follow rear sits behind heading', near(rear.p[0], 0)
    && near(rear.p[2], -5));
  const front = followCamPose(0, 0, 0, 180, 5, 2, 1);
  ok('follow front sits ahead (seated face/hands shot)',
    near(front.p[2], 5));
  const east = followCamPose(10, 10, Math.PI / 2, -90, 3, 1.5, 1);
  ok('follow flank rotates with heading', near(east.p[0], 10)
    && near(east.p[2], 7), `p=${east.p.map(n => n.toFixed(2))}`);
}

// Hero-in-frame assertion (what rank 7/8 checks lacked).
{
  const vw = 512, vh = 288;
  ok('centred head+torso in frame', heroInFrame(
    { x: 256, y: 80, behind: false },
    { x: 256, y: 150, behind: false }, vw, vh));
  ok('hero behind HUD-left still counts in frame (occlusion is eyeball)',
    pointInFrame({ x: 60, y: 100, behind: false }, vw, vh));
  ok('off-frame hero rejected (rank 7 class)', !heroInFrame(
    { x: 640, y: 90, behind: false },
    { x: 640, y: 160, behind: false }, vw, vh));
  ok('behind-lens hero rejected', !heroInFrame(
    { x: 256, y: 100, behind: true },
    { x: 256, y: 160, behind: true }, vw, vh));
  ok('head cropped above frame rejected', !heroInFrame(
    { x: 256, y: -12, behind: false },
    { x: 256, y: 60, behind: false }, vw, vh));
}

// Cab-glass veil: .11 restores intended see-through driver.
{
  ok('veil .20 x2 panes = .59 (rank-10 empty cab)',
    Math.abs(veilAlpha(.20, 2) - .5904) < 1e-3,
    veilAlpha(.20, 2).toFixed(3));
  ok('veil .11 x2 panes ~.37 (driver readable)',
    veilAlpha(.11, 2) > .34 && veilAlpha(.11, 2) < .40,
    veilAlpha(.11, 2).toFixed(3));
  ok('veil single pane .11 = .21', Math.abs(veilAlpha(.11, 1)
    - .2079) < 1e-3);
  // dressVehicle actually applies .11 to cab glass, lens kept.
  const cabIds: SeatedVehicleId[] = ['pickup', 'sedan', 'truck',
    'lorry', 'auto'];
  for (const id of cabIds) {
    const mesh = new THREE.Group();
    const pane = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ name: 'glass', opacity: .55,
        transparent: true, side: THREE.DoubleSide }));
    const lens = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ name: 'headlights_glass',
        opacity: .35, transparent: true }));
    mesh.add(pane, lens);
    dressVehicle(mesh, id);
    const m = pane.material as THREE.MeshStandardMaterial;
    ok(`${id} cab glass .11 for seated hero`,
      m.opacity === .07 && m.transparent && !m.depthWrite
      && (lens.material as THREE.MeshStandardMaterial)
        .opacity === .35, `opacity ${m.opacity}`);
  }
}

console.log(fails ? `drive81HeroVis: ${fails} FAIL`
  : 'drive81HeroVis: ALL PASS');
process.exit(fails ? 1 : 0);
