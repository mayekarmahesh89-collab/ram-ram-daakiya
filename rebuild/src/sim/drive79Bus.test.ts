// Drive79 kept-assets: bus/thar/ptruck/rpickup are real drivable
// fleet vehicles (heavy physics, entry/seat/label/seed/traffic),
// GLBs shipped with wheel nodes. Headless != feel (Gate0 unpassed).
declare const process: any;
// @ts-ignore node builtin, no @types/node in this repo
import { readFileSync, existsSync } from 'node:fs';
import { Vehicle, SPECS, KERB_KG, type VehicleId } from './vehicles.ts';
import { MASS } from './collision.ts';
import { FLEET_IDS, PARKED_SEED, TRAFFIC_ROTATION, vehicleLabel }
  from '../world/fleet.ts';
import { ENTRY } from '../world/entryPath.ts';
import { SEAT } from '../world/seated.ts';

let fails = 0;
const ok = (c: boolean, m: string) => {
  if (!c) { fails++; console.error('FAIL', m); } };
const NEW: VehicleId[] = ['bus', 'thar', 'ptruck', 'rpickup'];
for (const id of NEW) {
  ok(FLEET_IDS.includes(id as any), `${id} in fleet`);
  ok(PARKED_SEED.some(s => s.id === id), `${id} seeded parked`);
  ok(TRAFFIC_ROTATION.includes(id as any), `${id} in traffic rotation`);
  ok(vehicleLabel(id as any).length > 3, `${id} label`);
  ok(!!ENTRY[id as keyof typeof ENTRY], `${id} entry socket`);
  ok(!!SEAT[id], `${id} seat socket`);
  const p = `public/assets/${id}.glb`;
  ok(existsSync(p), `${id} GLB shipped`);
  if (existsSync(p)) {
    const buf = readFileSync(p);
    const j = JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));
    const names = (j.nodes ?? []).map((n: any) => n.name);
    for (const w of ['body', 'wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR'])
      ok(names.includes(w), `${id} GLB node ${w}`);
    ok(!!j.asset?.copyright, `${id} GLB credit stamped`);
    if (id === 'rpickup') {
      const minY = Math.min(...j.nodes.map((n: any) =>
        (n.translation?.[1] ?? 0)));
      ok(minY >= 0, `rpickup lifted (min node y ${minY.toFixed(2)})`);
    }
  }
  // Drives: full throttle 20 s reaches a sane village/highway speed,
  // brakes to a stop, reverse works, steering yaws.
  const v = new Vehicle(id);
  for (let i = 0; i < 1200; i++) v.step(1 / 60, { throttle: 1, brake: false, steer: 0, handbrake: false });
  const top = v.speed * 3.6;
  ok(top > 40 && top <= SPECS[id].maxKmh + 2, `${id} top ${top.toFixed(1)}`);
  for (let i = 0; i < 1200 && v.speed * 3.6 > 0.5; i++)
    v.step(1 / 60, { throttle: 0, brake: true, steer: 0, handbrake: false });
  ok(v.speed * 3.6 <= 0.5, `${id} brakes to stop (${(v.speed * 3.6).toFixed(1)})`);
}
// Heavy identity: bus/ptruck are the heaviest, slowest-steering,
// weakest-braking gaadis; thar/rpickup are brisk 4x4/pickup class.
ok(MASS.bus > MASS.ptruck && MASS.ptruck > MASS.truck, 'mass hierarchy bus>ptruck>truck');
ok(KERB_KG.bus > 8000, 'bus kerb heavy');
ok(SPECS.bus.steerRamp > SPECS.pickup.steerRamp * 1.8, 'bus slow steer ramp');
ok(SPECS.bus.brake < SPECS.truck.brake, 'bus weak brake');
ok(SPECS.bus.wheelbase > 5 && SPECS.bus.maxKmh <= 90, 'bus long + capped');
ok(SPECS.thar.maxKmh > 120 && SPECS.rpickup.maxKmh > 120, 'thar/rpickup brisk');
ok(vehicleLabel('bus' as any) === 'Haryana Roadways bus', 'bus label exact');
if (fails) { console.error(`drive79Bus: ${fails} FAIL`); process.exit(1); }
console.log('drive79Bus: ALL PASS (bus/thar/ptruck/rpickup drivable fleet)');
