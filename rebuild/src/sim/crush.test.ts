// Drive61 wB crush tiers: node --experimental-strip-types src/sim/crush.test.ts
declare const process: any;
import { crushImpact, crushTierFor, startCrush, stepCrush, crushPose,
  lowSpeedAvoid } from './crush.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++; };
const hit = (vehMass: number, closing: number, victimMass = 75, brace = 1) =>
  crushImpact({ vehVx: 0, vehVz: closing, vehMass, victimVx: 0, victimVz: 0,
    victimMass, nx: 0, nz: 1, brace })!;

// Tier ladder by victim dv, same vehicle (pickup 2100 vs person 75).
chk('pickup 3.6km/h nudge', hit(2100, 1).tier === 'nudge', hit(2100, 1).dv.toFixed(2));
chk('pickup 7km/h stagger', hit(2100, 2).tier === 'stagger');
chk('pickup 11km/h knockdown', hit(2100, 3).tier === 'knockdown');
chk('pickup 22km/h severe', hit(2100, 6).tier === 'severe');
chk('pickup 60km/h severe, victim speed capped 13',
  hit(2100, 16.7).tier === 'severe' && Math.hypot(hit(2100, 16.7).victimVx, hit(2100, 16.7).victimVz) <= 13.01);
// Mass matters at equal speed: cycle 18km/h knocks down, truck 4km/h staggers.
chk('cycle 18km/h knockdown', hit(95, 5).tier === 'knockdown', hit(95, 5).dv.toFixed(2));
chk('truck 4km/h stagger only', hit(5200, 1.1).tier === 'stagger');
chk('scooter 14km/h knockdown', hit(180, 4).tier === 'knockdown');
// Knockback scales with speed and mass.
chk('knockback grows with speed', hit(2100, 6).dv > hit(2100, 3).dv * 1.8);
chk('heavier vehicle transfers more', hit(5200, 4).dv > hit(95, 4).dv);
// Vehicle scrub: cycle loses ~half its speed into a person, truck ~2%.
{
  const cyc = hit(95, 8), trk = hit(5200, 8);
  chk('cycle scrubbed hard', -cyc.vehDvz > 3 && -cyc.vehDvz < 8, (-cyc.vehDvz).toFixed(2));
  chk('truck barely scrubbed but nonzero', -trk.vehDvz > .05 && -trk.vehDvz < .4,
    (-trk.vehDvz).toFixed(3));
  chk('scrub never reverses vehicle', hit(95, 20).vehDvz > -20 * .9 - .01);
}
// Momentum sanity (unbraced, uncapped): M*vehDv + m*dvVictim ~ 0.
{
  const h = hit(650, 6);
  chk('momentum conserved', Math.abs(650 * h.vehDvz + 75 * h.victimVz) < 1e-9,
    `${(650 * h.vehDvz + 75 * h.victimVz).toExponential(2)}`);
}
// Animals: braced stock barely moves at low speed, falls at high;
// goat/dog launched; horse between.
chk('buffalo 18km/h pickup staggers, not launched',
  hit(2100, 5, 650, 6).tier === 'stagger', hit(2100, 5, 650, 6).dv.toFixed(2));
chk('buffalo 54km/h pickup severe', hit(2100, 15, 650, 6).tier === 'severe');
chk('cow 29km/h knockdown', hit(2100, 8, 450, 5).tier === 'knockdown');
chk('goat 18km/h severe launch', hit(2100, 5, 38).tier === 'severe');
chk('horse 18km/h knockdown', hit(2100, 5, 480, 1.6).tier === 'knockdown');
// Glancing (already dodging) softens; fleeing victim reduces closing.
{
  const full = hit(2100, 6);
  const gl = crushImpact({ vehVx: 0, vehVz: 6, vehMass: 2100, victimVx: 0,
    victimVz: 0, victimMass: 75, nx: 0, nz: 1, glancing: true })!;
  chk('glancing softer', gl.dv < full.dv * .65);
  const flee = crushImpact({ vehVx: 0, vehVz: 6, vehMass: 2100, victimVx: 0,
    victimVz: 4, victimMass: 75, nx: 0, nz: 1 })!;
  chk('fleeing victim softer', flee.dv < full.dv * .5);
}
// Separating / NaN = no impulse.
chk('separating null', crushImpact({ vehVx: 0, vehVz: -3, vehMass: 2100,
  victimVx: 0, victimVz: 0, victimMass: 75, nx: 0, nz: 1 }) === null);
chk('NaN null', crushImpact({ vehVx: NaN, vehVz: 3, vehMass: 2100,
  victimVx: 0, victimVz: 0, victimMass: 75, nx: 0, nz: 1 }) === null);
chk('tier boundaries', crushTierFor(1.09) === 'nudge' && crushTierFor(1.1) === 'stagger'
  && crushTierFor(2.8) === 'knockdown' && crushTierFor(5.5) === 'severe');
// Down/get-up timing by severity; thud grows.
chk('knockdown down 2.4-5s then getup ~1.1s',
  hit(2100, 3).downFor > 2.4 && hit(2100, 3).downFor < 5 && hit(2100, 3).getUpFor === 1.1);
chk('severe stays down 6-14s, slower rise',
  hit(2100, 16).downFor >= 6 && hit(2100, 16).downFor <= 14 && hit(2100, 16).getUpFor === 1.8);
chk('stagger stays on feet', hit(2100, 2).downFor === 0 && hit(2100, 2).staggerFor > 1);
chk('thud scales', hit(2100, 1).thud < hit(2100, 3).thud
  && hit(2100, 3).thud < hit(2100, 10).thud && hit(2100, 10).thud <= 1);
// Ragdoll-lite: launch, land (event), slide to stop, lie flat, rise.
{
  const imp = hit(2100, 6);
  const b = startCrush(imp, 1, .5);
  let x = 0, z = 0, landed = 0, upAt = -1, maxY = 0, maxPitch = 0;
  for (let t = 0; t < 30; t += 1 / 60) {
    const ev = stepCrush(b, 1 / 60);
    x += b.vx / 60; z += b.vz / 60;
    maxY = Math.max(maxY, b.y); maxPitch = Math.max(maxPitch, Math.abs(b.pitch));
    if (ev === 'landed') landed++;
    if (ev === 'up') { upAt = t; break; }
  }
  chk('severe body launched + tumbled', maxY > .25 && maxPitch > 1.2,
    `maxY=${maxY.toFixed(2)} pitch=${maxPitch.toFixed(2)}`);
  chk('landed exactly once', landed === 1);
  chk('travelled metres, no teleport (per-step bounded)', z > 3 && z < 14, `z=${z.toFixed(1)}`);
  chk('stays down by severity then rises', upAt > imp.downFor && upAt < imp.downFor + 4,
    `upAt=${upAt.toFixed(1)} downFor=${imp.downFor.toFixed(1)}`);
  chk('ends upright at rest', b.phase === 'done' && b.pitch === 0
    && Math.hypot(b.vx, b.vz) < .01);
  const pose = crushPose(b);
  chk('pose finite', [pose.pitch, pose.roll, pose.yOff].every(isFinite));
}
{ // knockdown rises sooner than severe
  const rise = (closing: number) => {
    const b = startCrush(hit(2100, closing), -1);
    for (let t = 0; t < 30; t += 1 / 60) if (stepCrush(b, 1 / 60) === 'up') return t;
    return -1; };
  chk('knockdown rises before severe', rise(3) > 0 && rise(3) < rise(10),
    `${rise(3).toFixed(1)} vs ${rise(10).toFixed(1)}`);
}
{ // stagger body: slides, stays upright, done after staggerFor
  const imp = hit(2100, 2); const b = startCrush(imp, 1);
  b.phase = 'down'; b.downFor = imp.staggerFor; b.getUpFor = .05;
  let z = 0, maxPitch = 0, doneAt = -1;
  for (let t = 0; t < 5; t += 1 / 60) { const ev = stepCrush(b, 1 / 60);
    z += b.vz / 60; maxPitch = Math.max(maxPitch, Math.abs(b.pitch));
    if (ev === 'up') { doneAt = t; break; } }
  chk('stagger body slides upright then recovers', z > .4 && maxPitch < .2 && doneAt > 0,
    `z=${z.toFixed(2)} pitch=${maxPitch.toFixed(2)} t=${doneAt.toFixed(2)}`);
}
// Low-speed avoidance: corridor + TTC, lateral escape, speed window.
{
  const a = lowSpeedAvoid(0.5, 4, 0, 0, 0, 2)!; // ahead 4m, right .5, 7km/h
  chk('low-speed sidestep fires', !!a && a.vx > .8, a && a.vx.toFixed(2));
  chk('escapes away from centreline (left side -> left)',
    lowSpeedAvoid(-0.5, 4, 0, 0, 0, 2)!.vx < -.8);
  chk('no reaction behind vehicle', lowSpeedAvoid(0, -3, 0, 0, 0, 2) === null);
  chk('no reaction far beside', lowSpeedAvoid(4, 4, 0, 0, 0, 2) === null);
  chk('parked vehicle no scatter', lowSpeedAvoid(0, 2, 0, 0, 0, 0) === null);
  chk('fast vehicle left to shouldDodge', lowSpeedAvoid(0, 6, 0, 0, 0, 8) === null);
  chk('reverse gear corridor flips', !!lowSpeedAvoid(0.4, -3, 0, 0, 0, -2));
  const near = lowSpeedAvoid(0, 1, 0, 0, 0, 2.5)!;
  chk('dead-ahead close = flee fwd+out', near.vz > .5 && Math.abs(near.vx) > .8
    && near.urgency > .7);
  // Drive63 lane16: horse corridor 1.05 — walking horse sidesteps
  // the villager in its path, clear bystander at 1.2 m stands;
  // default gaadi corridor still reacts at 1.2 m.
  chk('lane16 walking-horse corridor', !!lowSpeedAvoid(0, 2, 0, 0, 0, 1, 1, 1.05)
    && lowSpeedAvoid(1.2, 2, 0, 0, 0, 1, 1, 1.05) === null
    && !!lowSpeedAvoid(1.2, 2, 0, 0, 0, 1));
}
console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
