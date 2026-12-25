// Drive91 lane-seated: close view rear-3/4 driver-side bias.
// GLB triangle raycast (glass excluded, head seat+.62..+.92 /
// torso +.25..+.55; pickup/rpickup dead-rear reproduce Drive90
// exactly): auto/bus/ptruck head 0/12 dead-rear at every pitch,
// auto 0 at bias <=25deg, ptruck torso 0/9 at EVERY angle
// (cargo box + cab door, architectural). Close bias+pitch:
// auto 42deg/.08 head 6/12 torso 8/9, bus 35deg/.08 6/12+9/9,
// ptruck 45deg/.08 2/12+0/9 (sliver, honest), pickup 32deg
// 11/12 (torso 9->6), rpickup 45deg 6/12+8/9, thar 38deg
// 12/12+5/9. Chase stays dead-rear (centred driving); sedan/
// lorry unlisted (probe-invalid GLBs, no guessed angles).
// Headless math only; Gate0 UNPASSED until Ratin drives Chrome.
declare const process: { exit(code: number): never };
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
import { ChaseCamera, CHASE_PITCH, CLOSE_YAW_BIAS,
  CLOSE_PITCH } from './chase.ts';
import { camViewLabel } from './views.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const mkCam = (): any => ({
  position: { x: 0, y: 0, z: 0,
    copy(v: any) { this.x = v.x; this.y = v.y; this.z = v.z; } },
  lookAt() {}, rotateZ() {}, fov: 58, updateProjectionMatrix() {} });

ok('close bias table Drive94 retune (rad, driver-side +)',
  // Drive94: rear windows cut since Drive91, big biases pointed
  // at pillars/cargo side (bus 6/12, ptruck 1/12 close head);
  // small biases thread the windows, thar/auto/lorry 45deg side.
  CLOSE_YAW_BIAS.auto === .785 && CLOSE_YAW_BIAS.bus === .14
  && CLOSE_YAW_BIAS.ptruck === .14 && CLOSE_YAW_BIAS.pickup === .26
  && CLOSE_YAW_BIAS.rpickup === .09 && CLOSE_YAW_BIAS.thar === .785
  && CLOSE_YAW_BIAS.lorry === .785
  && !('sedan' in CLOSE_YAW_BIAS)
  && !('truck' in CLOSE_YAW_BIAS));
ok('close pitch only auto/bus/ptruck .08, chase pitch untouched',
  CLOSE_PITCH.auto === .08 && CLOSE_PITCH.bus === .08
  && CLOSE_PITCH.ptruck === .08 && !('pickup' in CLOSE_PITCH)
  && CHASE_PITCH.auto === .08 && CHASE_PITCH.bus === .08 // Drive93: rear-window pitch (was .24/.22/.20, head 0/12)
  && CHASE_PITCH.ptruck === .08 && CHASE_PITCH.pickup === .08);
ok('close label names the driver side',
  camViewLabel('close') === 'paas driver-side');

// Settled close lens per cab: driver side (-X), rear (-Z),
// bias angle recovered from lens position.
const settle = (id: string, base: number, bias: number,
    pitch: number) => {
  const c: any = mkCam(); const ch = new ChaseCamera(c);
  ch.baseDist = base; ch.pullMinDist = 3; ch.pitch = pitch;
  ch.yawBias = bias; ch.snapTo(0, base);
  for (let i = 0; i < 600; i++)
    ch.update(1 / 60, i / 60, { x: 0, y: 0, z: 0 }, 0, 0, 0,
      false, [], [], 0, 0, 0);
  return { c, ch };
};
const cabs: [string, number][] = [['auto', 6.8 * .55],
  ['bus', 13.5 * .55], ['ptruck', 11.5 * .55],
  ['pickup', 7.4 * .55], ['rpickup', 7.8 * .55], ['thar', 7.6 * .55]];
for (const [id, base] of cabs) {
  const pitch = CLOSE_PITCH[id] ?? CHASE_PITCH[id];
  const { c, ch } = settle(id, base, CLOSE_YAW_BIAS[id], pitch);
  const ang = Math.atan2(-c.position.x, -c.position.z);
  ok(`${id} close lens driver-side rear`,
    // Drive94: x<-1 assumed Drive91 big biases; bus/ptruck/
    // pickup/rpickup now thread their rear windows at 5-15deg
    // (x -.34..-.92), angle exactness below stands.
    c.position.x < 0 && c.position.z < -1
    && Math.abs(ang - CLOSE_YAW_BIAS[id]) < .02
    && Math.abs(ch.viewYaw - CLOSE_YAW_BIAS[id]) < .02,
    `x${c.position.x.toFixed(2)} y${c.position.y.toFixed(2)} `
    + `z${c.position.z.toFixed(2)} ang${(ang * 180 / Math.PI).toFixed(1)}deg`);
}
// Bias 0 = dead-rear bit-identical framing (chase/foot).
{
  const { c } = settle('auto', 6.8, 0, CHASE_PITCH.auto);
  ok('bias 0 lens dead-rear x~0', Math.abs(c.position.x) < .01
    && c.position.z < -5, `x${c.position.x.toFixed(3)} z${c.position.z.toFixed(2)}`);
}
// View switch glides: frame-1 arc bounded, settled ~1s, and
// switching back to chase returns dead-rear (no stranded bias).
{
  const c: any = mkCam(); const ch = new ChaseCamera(c);
  ch.baseDist = 13.5 * .55; ch.pullMinDist = 7.5;
  ch.pitch = CHASE_PITCH.bus; ch.snapTo(0, 13.5 * .55);
  for (let i = 0; i < 300; i++)
    ch.update(1 / 60, i / 60, { x: 0, y: 0, z: 0 }, 0, 0, 0,
      false, [], [], 0, 0, 0);
  const x0 = c.position.x, z0 = c.position.z;
  ch.yawBias = CLOSE_YAW_BIAS.bus; ch.pitch = CLOSE_PITCH.bus;
  ch.update(1 / 60, 10, { x: 0, y: 0, z: 0 }, 0, 0, 0,
    false, [], [], 0, 0, 0);
  const arc1 = Math.hypot(c.position.x - x0, c.position.z - z0);
  for (let i = 0; i < 72; i++)
    ch.update(1 / 60, 10 + i / 60, { x: 0, y: 0, z: 0 }, 0, 0, 0,
      false, [], [], 0, 0, 0);
  const ang = Math.atan2(-c.position.x, -c.position.z);
  ok('bus close switch frame1 arc <12cm, settled at bias by 1.2s',
    arc1 < .12 && Math.abs(ang - CLOSE_YAW_BIAS.bus) < .03,
    `arc1=${arc1.toFixed(3)} ang=${(ang * 180 / Math.PI).toFixed(1)}`);
  ch.yawBias = 0; ch.pitch = CHASE_PITCH.bus;
  for (let i = 0; i < 180; i++)
    ch.update(1 / 60, 20 + i / 60, { x: 0, y: 0, z: 0 }, 0, 0, 0,
      false, [], [], 0, 0, 0);
  ok('back to chase: bias fully released, dead-rear',
    Math.abs(c.position.x) < .05 && Math.abs(ch.viewYaw) < .01,
    `x${c.position.x.toFixed(3)} viewYaw${ch.viewYaw.toFixed(3)}`);
}
// Main wiring: bias only in close view, never foot/riding.
const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
ok('main wires closeBias gate + tables',
  main.includes('const closeBias = camView === 1 && !onFoot && !riding;')
  && main.includes('chase.yawBias = closeBias ? (CLOSE_YAW_BIAS[v.id] ?? 0) : 0;')
  && main.includes('CLOSE_PITCH[v.id] ?? CHASE_PITCH[v.id]'));

console.log(fails ? `drive91Seated: ${fails} FAIL`
  : 'drive91Seated: ALL PASS');
process.exit(fails ? 1 : 0);
