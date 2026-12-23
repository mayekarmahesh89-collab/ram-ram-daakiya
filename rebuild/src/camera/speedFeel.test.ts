// Drive68 lane08 speed/gear feel (Ratin: 80 vs 800 same feel).
// Run: node --experimental-strip-types src/camera/speedFeel.test.ts
import { accelFovKick, accelDistKick, ChaseCamera } from './chase.ts';
import { speedCue, rigidShake, rigidLookAhead, shiftKick } from './views.ts';
import { windBuffet, windLevelAt } from '../ui/audio.ts';
import { hudHtml } from '../ui/hud.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };

// Accel surge: launch vs cruise vs brake at the SAME speed differ.
ok('accel FOV kick launch/cruise/brake separate, bounded, NaN-safe',
  accelFovKick(3) > 3 && accelFovKick(0) === 0
    && accelFovKick(-6) < -2 && accelFovKick(99) <= 4.3 // Drive72 lane09 surge cap 3.3->4.3
    && accelFovKick(-99) >= -2.6 && accelFovKick(NaN) === 0,
  [3, 1, 0, -3, -6].map(a => accelFovKick(a).toFixed(2)).join('/'));
ok('accel dist kick lag on launch, push-in on brake, bounded',
  accelDistKick(3) > .5 && accelDistKick(0) === 0
    && accelDistKick(-6) < -.7 && accelDistKick(99) <= .84 // Drive72 lane09
    && accelDistKick(NaN) === 0);

// Rendered chase FOV at fixed 80km/h: accelerating frames wider
// than cruising, braking narrower (fake cam, chase.test pattern).
function fovAt(accel: number, reduced = false): number {
  const cam = { position: { x: 0, y: 0, z: 0,
      copy(v: { x: number; y: number; z: number }) {
        this.x = v.x; this.y = v.y; this.z = v.z; } },
    lookAt() {}, rotateZ() {}, fov: 58, updateProjectionMatrix() {} };
  const ch = new ChaseCamera(cam as never);
  ch.baseDist = 7.4; ch.pullMinDist = 3.4; ch.reducedMotion = reduced;
  ch.accelIn = accel;
  const speed = 80 / 3.6;
  for (let i = 0; i < 240; i++)
    ch.update(1 / 60, i / 60, { x: 0, y: 0, z: i * speed / 60 },
      0, speed, 0, false, [], [], 0, 1, null);
  return cam.fov;
}
const fLaunch = fovAt(3), fCruise = fovAt(0), fBrake = fovAt(-6);
ok('rendered FOV @80kmh launch > cruise > brake by >=2deg each',
  fLaunch - fCruise >= 2 && fCruise - fBrake >= 2,
  `launch=${fLaunch.toFixed(1)} cruise=${fCruise.toFixed(1)} brake=${fBrake.toFixed(1)}`);
ok('reduced motion: accel surge fully off (FOV = rest)',
  Math.abs(fovAt(3, true) - 58) < .01, fovAt(3, true).toFixed(2));

// Rigid views: shake/look separate every step, no 160 saturation.
const kmh = [25, 40, 80, 120, 160, 180, 400];
const amps = kmh.map(k => rigidShake(k).amp);
ok('rigid shake 0 <=25kmh, steps >=.8cm/40kmh, capped 4.5cm',
  amps[0] === 0 && amps[3] - amps[2] >= .008
    && amps[4] - amps[3] >= .008 && amps[5] > amps[4]
    && amps[6] <= .045 && rigidShake(160, true).amp === 0
    && rigidShake(NaN).amp === 0,
  amps.map(a => (a * 100).toFixed(2) + 'cm').join('/'));
ok('rigid shake freq rides speed (80<120<180)',
  rigidShake(80).hz < rigidShake(120).hz
    && rigidShake(120).hz < rigidShake(180).hz,
  [80, 120, 180].map(k => rigidShake(k).hz.toFixed(1)).join('/'));
ok('rigid look-ahead 12 village -> 18/24/30, bounded, NaN-safe',
  rigidLookAhead(0) === 12 && rigidLookAhead(40) === 12
    && rigidLookAhead(80) === 18 && rigidLookAhead(120) === 24
    && rigidLookAhead(160) === 30 && rigidLookAhead(400) === 30
    && rigidLookAhead(NaN) === 12);
ok('vignette separates 160 vs 180 (was saturated at 160)',
  speedCue(180).vignette - speedCue(160).vignette >= .08
    && speedCue(45).vignette === 0,
  [80, 120, 160, 180].map(k => speedCue(k).vignette.toFixed(3)).join('/'));

// Shift kick envelope.
ok('shift kick up=dip, down=squat, zero outside 0.32s',
  shiftKick(.16, 1).pitch < -.01 && shiftKick(.16, 1).dip < 0
    && shiftKick(.16, -1).pitch > .005
    && shiftKick(0, 1).pitch === 0 && shiftKick(.33, 1).pitch === 0
    && shiftKick(-1, 1).pitch === 0 && shiftKick(.16, 0).pitch === 0
    && shiftKick(NaN, 1).pitch === 0);

// Wind buffeting: silent in village, gust depth grows with speed.
function buffetRange(kmhIn: number, cycle = false): number {
  let lo = 9, hi = -9;
  for (let t = 0; t < 4; t += .01) {
    const v = windBuffet(kmhIn, t, cycle);
    lo = Math.min(lo, v); hi = Math.max(hi, v);
  }
  return hi - lo;
}
ok('wind buffet 0 <=50kmh, grows 80<120<160, bounded, cycle stronger',
  buffetRange(40) === 0 && buffetRange(80) > .05
    && buffetRange(120) > buffetRange(80)
    && buffetRange(160) > buffetRange(120)
    && buffetRange(400) <= .45 && buffetRange(120, true) > buffetRange(120)
    && windBuffet(NaN, NaN) === 1,
  [80, 120, 160].map(k => buffetRange(k).toFixed(3)).join('/'));
ok('wind level still separates 80/120/160 (Drive63 tail intact)',
  windLevelAt(120) - windLevelAt(80) > .03
    && windLevelAt(160) - windLevelAt(120) > .03);

// HUD gear flash only while shifting.
const base = { onFoot: false, vehicleId: 'pickup', kmh: 80, gear: 4,
  rpm: 3000, rpmFrac: .7, showGear: true, arrowDeg: 0, carrying: false,
  urgent: false, parcelKind: '' as const, targetName: 'x',
  targetIsDoor: false, distM: 10, tLeftS: 60, deliveries: 0, rupees: 0,
  izzat: 50, shor: 0, rank: '', streak: 0, brakeFade: 0, hint: '',
  hintOpacity: 0, showHint: false, msg: '', msgOpacity: 0,
  loadError: '', debugLine: '' };
ok('HUD gear flash class only mid-shift',
  hudHtml({ ...base, shifting: true }).includes('hud-gear hud-gear-shift')
    && !hudHtml(base).includes('hud-gear-shift'));

// Wiring: main must actually drive every new channel (the Drive66
// pullbackScale lesson: tested-but-unwired = not shipped).
// @ts-ignore node builtin in test
const { readFileSync } = await import('node:fs');
const mainSrc = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
const loopSrc = readFileSync(
  new URL('../world/testLoop.ts', import.meta.url), 'utf8');
const audioSrc = readFileSync(
  new URL('../ui/audio.ts', import.meta.url), 'utf8');
ok('main wires pullbackScale (Drive66 dead wire) + accelIn',
  mainSrc.includes('chase.pullbackScale = camView === 1')
    && mainSrc.includes('chase.accelIn = onFoot || riding ? 0 : readout.accel'));
ok('main wires rigidShake/rigidLookAhead/shiftKick + HUD shifting',
  mainSrc.includes('rigidShake(iSpeed * 3.6')
    && mainSrc.includes('rigidLookAhead(iSpeed * 3.6)')
    && mainSrc.includes('shiftKick(shiftAge, shiftDir)')
    && mainSrc.includes('shifting: readout.shifting'));
ok('road flow: 88 dashes + asphalt/dirt anisotropy 8',
  loopSrc.includes('}), 88);') && loopSrc.includes('i < 88')
    && (loopSrc.match(/anisotropy = 8/g) ?? []).length >= 3);
ok('audio update applies windBuffet to wind gain',
  audioSrc.includes('windBuffet(speed, t,'));

console.log(fails ? `${fails} FAIL` : 'speedFeel.test: PASS');
if (fails) throw new Error(fails + ' FAILURES');
