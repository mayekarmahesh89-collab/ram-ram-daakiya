// Drive87 lane COLLISION: momentum gaps on Drive86 base (2eb57bf).
// 1. Milestone white stone: 11t bus dead-stopped (house law).
// 2. Non-player pairs re-fired restitution every substep.
// 3. Hero knock mass-blind (cycle = bus), cycle paid nothing.
// 4. Parked wall bounce flat 8% + last-normal-only (corner grind).
// Bridge/cone/rock/porch re-verified by drive86Collision (186).
// Run: node --experimental-strip-types src/sim/drive87Collision.test.ts
declare const process: any;
// @ts-ignore node builtin
import { readFileSync } from 'node:fs';
import { obstacleResponse } from './obstacle.ts';
import { crushImpact } from './crush.ts';
import { vehicleImpact, freshImpact, wallRestitution, MASS } from './collision.ts';
let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};
const mn = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');

// 1. Milestone momentum split + mis-tag guardrails
const ms = { cls: 'hard', y0: -.09, y1: .69, footprintR: .26,
  material: 'concrete', thinM: .15, role: 'milestone' };
for (const id of ['pickup','tractor','truck','lorry','bus','ptruck','thar','rpickup'] as const) {
  const r = obstacleResponse(id, ms, 8);
  chk(`${id} milestone push+scrub, not wall`, r.response === 'push' && r.scrub > 0,
    `scrub=${r.scrub.toFixed(2)}`);
}
for (const id of ['cycle','scooter','auto','bike','sedan'] as const)
  chk(`${id} milestone still solid`, obstacleResponse(id, ms, 8).response === 'block');
chk('milestone scrub mass-graded bus<pickup',
  obstacleResponse('bus', ms).scrub < obstacleResponse('pickup', ms).scrub);
chk('mis-tagged wall (thin .6) still blocks bus',
  obstacleResponse('bus', { ...ms, thinM: .6 }).response === 'block');
chk('mis-tagged tall (span 2) still blocks bus',
  obstacleResponse('bus', { ...ms, y1: 1.9 }).response === 'block');
chk('untagged same box still blocks bus',
  obstacleResponse('bus', { ...ms, role: undefined }).response === 'block');
chk('milestone role wired in main', mn.includes("role: 'milestone'"));

// 2. Re-fire gate: sustained traffic->parked contact, engine re-accel
for (const gated of [false, true]) {
  let tv = 6, pv = 0, imp = 0, last = -999;
  for (let s = 0; s < 180; s++) {
    const dt = 1 / 60;
    tv += Math.min(1.6 * dt, Math.max(-6.5 * dt, 6 - tv));
    pv -= Math.sign(pv) * Math.min(Math.abs(pv),
      Math.min(1.5 + Math.abs(pv) * .55, 4.6) * dt);
    const gap = (s - last) / 60; last = s;
    if (tv - pv > .35 && (!gated || freshImpact(gap, tv - pv))) {
      const hit = vehicleImpact(
        { x: 0, z: 0, heading: 0, vx: 0, vz: tv, mass: 2100, yawVel: 0, halfLen: 2.57 },
        { x: 0, z: 5, heading: 0, vx: 0, vz: pv, mass: 2100, yawVel: 0, halfLen: 2.57 },
        0, 2.5, 0, 1);
      if (hit) { tv += hit.dvz; pv += hit.ovz; imp++; }
    }
  }
  chk(gated ? 'gated pair impulses <=6/3s' : 'ungated pair re-fires >=15/3s (the bug)',
    gated ? imp <= 6 : imp >= 15, `imp=${imp} tv=${tv.toFixed(2)} pv=${pv.toFixed(2)}`);
}
chk('pair gate wired all 3 non-player sites',
  mn.includes('pairContactGap(t, pk)') && mn.includes('pairContactGap(a, b)')
  && (mn.match(/freshImpact\((pkGap|ttGap|ppGap)/g) ?? []).length === 3);

// 3. Hero crush momentum: cycle << bus victim, cycle pays scrub
const hero = (id: keyof typeof MASS) => crushImpact({ vehVx: 0, vehVz: 8,
  vehMass: MASS[id], victimVx: 0, victimVz: 0, victimMass: 75, nx: 0, nz: 1 })!;
chk('hero knock cycle < scooter < pickup <= bus',
  hero('cycle').victimVz < hero('scooter').victimVz
  && hero('scooter').victimVz < hero('pickup').victimVz
  && hero('pickup').victimVz <= hero('bus').victimVz,
  `cycle=${hero('cycle').victimVz.toFixed(2)} bus=${hero('bus').victimVz.toFixed(2)} (old both 7)`);
chk('cycle pays Newton scrub, bus ~none',
  hero('cycle').vehDvz < -3 && hero('bus').vehDvz > -.2,
  `cycleDv=${hero('cycle').vehDvz.toFixed(2)} busDv=${hero('bus').vehDvz.toFixed(2)}`);
chk('hero crush wired (no mass-blind .7v knock)',
  mn.includes('hero knock was mass-blind') && !mn.includes('q.vx * .7 + nx * 1.4'));

// 4. Wall restitution crumple + per-normal wiring
chk('wall restitution tap springy, speed dead',
  wallRestitution(.5) === .18 && wallRestitution(8) === 0
  && wallRestitution(3) > 0 && wallRestitution(3) < .18
  && wallRestitution(0) === 0 && wallRestitution(NaN) === 0,
  `e(.5)=${wallRestitution(.5)} e(3)=${wallRestitution(3).toFixed(3)} e(8)=${wallRestitution(8)}`);
{ // corner: velocity into both walls answered per normal
  let vx = -6, vz = -6;
  for (const h of [{ nx: 1, nz: 0 }, { nx: 0, nz: 1 }]) {
    const into = vx * h.nx + vz * h.nz;
    if (into < 0) { const k = 1 + wallRestitution(-into);
      vx -= into * k * h.nx; vz -= into * k * h.nz; }
  }
  chk('corner hit: no into-wall velocity survives', vx >= 0 && vz >= 0,
    `v=(${vx.toFixed(2)},${vz.toFixed(2)}) was (-6,0) last-normal-only`);
}
chk('per-normal hits wired, flat 1.08 bounce gone',
  mn.includes('for (const h of rw.hits)') && !mn.includes('* 1.08'));

console.log(fails ? `drive87Collision: ${fails} FAIL` : 'drive87Collision: ALL PASS');
process.exit(fails ? 1 : 0);
