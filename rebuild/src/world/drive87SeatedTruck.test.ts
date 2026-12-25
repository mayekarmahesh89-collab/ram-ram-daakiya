// Drive87 lane SEATED-TRUCK: pickup arm-margin red (0.5cm<2cm,
// elbow 152deg after Drive86 x1.09 grips), Tacoma housing glowing
// at 80% of projector, truck paint weathering without rust, auto
// card bright-cream/env-1.0. Pins the fixes; screenshot owed.
// Run: node --experimental-strip-types src/world/drive87SeatedTruck.test.ts
declare const process: any;
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
import { SEAT, STEER_FEEL, driverReach } from './seated.ts';
import { lampColour } from './assets.ts';
let fail = 0;
const ok = (c: boolean, n: string, d = '') => {
  console.log(c ? 'PASS' : 'FAIL', n, d); if (!c) fail++; };

// Arm margin: every vehicle >=2cm (Drive66 gate), pickup elbow
// bent like a driver, not locked straight.
for (const id of Object.keys(SEAT)) {
  const r = driverReach(id as any);
  const marginCm = (.98 * .544 - r.arm) * 100;
  ok(marginCm >= 2.0, `${id} arm margin ${marginCm.toFixed(1)}cm >= 2cm`);
}
{
  const r = driverReach('pickup' as any);
  ok(SEAT.pickup.lean === .20 && STEER_FEEL.pickup.lockDeg === 44.5 && STEER_FEEL.pickup.leanGain === .08,
    'pickup SEAT lean .20 + lock44.5 (Drive90 parking-R; was lock46 Drive87) supersedes leanGain .16');
  ok(r.elbowDeg >= 120 && r.elbowDeg <= 145,
    `pickup elbow ${r.elbowDeg.toFixed(0)}deg bent, was 152`);
  ok(Math.abs(r.armStraight - .422) <= .012,
    `pickup straight demand lean.20 measured .422, got ${r.armStraight.toFixed(3)}`);
  ok(r.hipDeg >= 45 && r.hipDeg <= 110 && r.kneeDeg >= 55,
    `pickup hip ${r.hipDeg.toFixed(0)} knee ${r.kneeDeg.toFixed(0)} sane`);
}
// Tacoma lamps: dark housing, bright projector, housing driven dim.
{
  const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
  ok(lampColour('front_lights')!.color < 0x333333
    && lampColour('headlights')!.emissive === 0xffe9b8,
    'housing dark / projector bright (Drive86 split kept)');
  ok(main.includes('lamps.head2.emissiveIntensity = head * .08')
    && !main.includes('head * .8'),
    'housing/DRL driven at .08x projector (Drive97, was .18x)');
  ok(main.includes('envMapIntensity: .35'),
    'auto truck-art card env capped .35 + weathered (Drive87)');
}
// Truck paint: rust chips/weep + grime in weathering, fade reduced.
{
  const paint = readFileSync(new URL('./truckPaint.ts', import.meta.url), 'utf8');
  ok(paint.includes('rust weep streak') && paint.includes('94,52,28'),
    'truck paint rust chips + weep streaks (Drive87)');
  ok(paint.includes("rgba(250,238,205,.10)"),
    'sun fade .16->.10, rust carries age (Drive87)');
  ok(paint.includes('HORN') && paint.includes('peacock'),
    'traditional motifs/lettering kept');
}
console.log(fail ? `drive87SeatedTruck: ${fail} FAIL`
  : 'drive87SeatedTruck: PASS');
process.exit(fail ? 1 : 0);
