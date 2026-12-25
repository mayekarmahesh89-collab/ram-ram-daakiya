// Drive184 G6 physics slice1: flag-off invisibility pin.
// Run (memory gate green only): node --experimental-strip-types src/sim/drive184PhysicsV2.test.ts
declare const process: any;
import { Vehicle, PHYSICS_V2 } from './vehicles.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
chk('PHYSICS_V2 ships false', PHYSICS_V2 === false);
const v = new Vehicle('pickup');
let r: any;
for (let i = 0; i < 120; i++)
  r = v.step(1 / 60, { throttle: 1, steer: 0, brake: false, handbrake: false });
chk('flag-off readout has no kappa/omega/fxWheel/fzNorm/physicsV2 keys',
  !('kappa' in r) && !('omega' in r) && !('fxWheel' in r)
  && !('fzNorm' in r) && !('physicsV2' in r));
// Length pins: every() on a truncated/empty array passes vacuously.
chk('shadow arrays are 4-wheel (FL FR RL RR)',
  [v.wheelOmega, v.wheelKappa, v.wheelFx, v.wheelFzNorm]
    .every((a: number[]) => a.length === 4));
chk('shadow untouched flag-off: omega/kappa/fx zero, fzNorm unit each',
  v.wheelOmega.every((x: number) => x === 0)
  && v.wheelKappa.every((x: number) => x === 0)
  && v.wheelFx.every((x: number) => x === 0)
  && v.wheelFzNorm.every((x: number) => x === 1));
// Omega=speed/r pin collapses to 0=0 if speed is ~0 (front/rear
// radius split then untested); require real rolling speed first.
chk('rolling speed >1 m/s before switch (omega pin non-vacuous)',
  v.speed > 1, `speed=${v.speed}`);
// Dirty the shadow state first: flag-off it is already zero/unit, so
// asserting reset without this would pass even if switch() forgot.
v.wheelKappa = [1, -1, 2, -2]; v.wheelFx = [9, 9, 9, 9];
v.wheelFzNorm = [4, 0, 0, 0]; v.wheelOmega = [999, -999, 123, -123];
v.switch('sedan');
const rF = (v.spec as any).wheelRF ?? v.spec.wheelR;
chk('switch resets kappa/fx zero, fzNorm unit, omega=speed/r',
  [v.wheelOmega, v.wheelKappa, v.wheelFx, v.wheelFzNorm]
    .every((a: number[]) => a.length === 4)
  && v.wheelKappa.every((x: number) => x === 0)
  && v.wheelFx.every((x: number) => x === 0)
  && v.wheelFzNorm.every((x: number) => x === 1)
  && v.wheelOmega.every((x: number, i: number) =>
    Math.abs(x - v.speed / (i < 2 ? rF : v.spec.wheelR)) < 1e-9));
console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
