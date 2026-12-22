// Drive42 w05: contact-point velocity (spin) in vehicleImpact/scrape.
// Run: node --experimental-strip-types src/sim/collision-w05.test.ts
declare const process: any;
import { vehicleImpact, scrapeFriction, type Body } from './collision.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const body = (o: Partial<Body>): Body => ({ x: 0, z: 0, heading: 0, vx: 0, vz: 0,
  mass: 2100, yawVel: 0, halfLen: 2.35, ...o });

// 1. Zero spin = unchanged headline numbers (40km/h equal rear-end).
{
  const h = vehicleImpact(body({ vz: 40 / 3.6 }), body({ z: 4.7 }), 0, 2.35, 0, 1)!;
  chk('rear-end unchanged', Math.abs(h.dvz + 5.994) < .01 && Math.abs(h.ovz - 5.994) < .01,
    `dvA=${h.dvz.toFixed(3)} dvB=${h.ovz.toFixed(3)}`);
  chk('linear momentum conserved', Math.abs(2100 * (h.dvx + h.ovx)) < 1e-9
    && Math.abs(2100 * (h.dvz + h.ovz)) < 1e-9);
}
// 2. Spinning struck gaadi: tail swinging into A is a hit even with
//    both centres stationary. B at z=4.7 yawing -0.85: contact
//    (0,2.35) is r=(0,-2.35) from B; yawVel +0.85 gives point vel
//    yaw*(rz,-rx) = (-2.0, 0). Normal A->B = +x (side contact), so
//    closing vn = 0 - (-2.0) = +2.0 m/s. Centre-only math read 0.
{
  const a = body({ x: -2.35, z: 2.35 });
  const still = vehicleImpact(a, body({ z: 4.7 }), 0, 2.35, 1, 0);
  const spun = vehicleImpact(a, body({ z: 4.7, yawVel: .85 }), 0, 2.35, 1, 0);
  chk('stationary centres, no spin = no hit', still === null);
  chk('tail swing-in registers', !!spun && spun.normalSpeed > 1.9,
    `vn=${spun?.normalSpeed.toFixed(2)}`);
  chk('spin hit conserves linear momentum', !!spun
    && Math.abs(spun.dvx + spun.ovx) < 1e-9 && Math.abs(spun.dvz + spun.ovz) < 1e-9);
}
// 3. Spin away = separating, no phantom impulse.
{
  const a = body({ x: -2.35, z: 2.35 });
  chk('tail swing-away separating',
    vehicleImpact(a, body({ z: 4.7, yawVel: -.85 }), 0, 2.35, 1, 0) === null);
}
// 4. NaN yawVel/heading = no contact, never NaN impulse (finiteBody).
{
  chk('NaN yawVel guarded',
    vehicleImpact(body({ vz: 5, yawVel: NaN }), body({ z: 4.7 }), 0, 2.35, 0, 1) === null);
  chk('NaN heading guarded',
    scrapeFriction(body({ heading: NaN, vz: 5 }), body({ x: 1.8 }), .9, 0, 1, 0, .1, 1 / 60) === null);
}
// 5. Scrape sees spin: centres matched, B yawing so contact point
//    slips tangentially -> friction fires; no spin -> null.
{
  const a = body({ vz: 5 }), b = body({ x: 1.8, vz: 5 });
  chk('matched centres no scrape', scrapeFriction(a, b, .9, 0, 1, 0, .1, 1 / 60) === null);
  const sc = scrapeFriction(a, { ...b, yawVel: .8 }, .9, 0, 1, 0, .1, 1 / 60);
  chk('spin slip scrapes', !!sc && sc.intensity > 0, `intensity=${sc?.intensity.toFixed(2)}`);
}
console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
