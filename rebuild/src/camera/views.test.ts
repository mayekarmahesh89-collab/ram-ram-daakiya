// Drive65 laneF: per-vehicle hood/driver anchors + speed cue.
// Run: node --experimental-strip-types src/camera/views.test.ts
import { CAM_VIEWS, nextCamView, viewAnchor, heroHiddenInView,
  speedCue, topViewFrame } from './views.ts';
import { Vehicle } from '../sim/vehicles.ts'; // Drive67 lane08
import type { VehicleId } from '../sim/vehicles.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };

// Measured SEAT sockets (world/seated.ts) + FOOTPRINT nose half+r
// (main.ts), copied so this suite runs without three/node_modules.
const SEAT: Record<VehicleId, [number, number, number]> = {
  cycle: [0, .87, -.27], scooter: [0, .87, -.08], tractor: [0, 1.37, -.48],
  auto: [0, .680, .28], pickup: [-.414, .698, .164] /* Drive90: copy follows Drive86 scaled SEAT */, truck: [-.45, 1.12, 1.54],
  sedan: [-.43, .585, -.04], lorry: [-.33, .712, .93], bike: [0, .785, -.30],
  bus: [-.65, 1.35, 3.45], ptruck: [-.55, 1.45, 2.40],
  thar: [-.42, .95, .10], rpickup: [-.45, .95, .30],
  willys: [-.38, .78, -.55], ttruck: [-.55, 1.55, 2.90], // Drive95
};
const NOSE: Record<VehicleId, number> = {
  cycle: .77, scooter: .90, tractor: 1.80, auto: 1.35, pickup: 2.35,
  truck: 3.20, sedan: 2.04, lorry: 1.93, bike: .96,
  bus: 4.56, ptruck: 3.66, thar: 1.94, rpickup: 2.34, willys: 1.57, ttruck: 4.16, // Drive95 frontZ
};
const IDS = Object.keys(SEAT) as VehicleId[];

// Old one-size driver eye (side +.38, z .2, y 1.35) for contrast:
// truck eye was 1.34m behind its seat on the passenger side.
ok('old anchor was broken (truck dz -1.34, wrong side)',
  Math.abs((.2 - SEAT.truck[2]) + 1.34) < 1e-9 && .38 > 0);

for (const id of IDS) {
  const d = viewAnchor(id, 'driver')!, h = viewAnchor(id, 'hood')!;
  const [sx, sy, sz] = SEAT[id];
  ok(`${id} driver eye at seat x (driver side), eye height, near seat z`,
    d.eye[0] === sx && d.eye[1] - sy >= .45 && d.eye[1] - sy <= .75
      && Math.abs(d.eye[2] - sz) <= .35,
    `eye=${d.eye.join(',')} seat=${SEAT[id].join(',')}`);
  ok(`${id} hood eye ahead of seat, behind nose, above ground clutter`,
    h.eye[2] > sz + .4 && h.eye[2] < NOSE[id] && h.eye[1] >= 1.1
      && h.eye[0] === 0,
    `eye=${h.eye.join(',')} nose=${NOSE[id]}`);
}
ok('chase/close/top have no rigid anchor (chase camera owns them)',
  viewAnchor('truck', 'chase') === null
    && viewAnchor('truck', 'close') === null
    && viewAnchor('truck', 'top') === null);
ok('view cycle wraps both directions',
  CAM_VIEWS[nextCamView(4, 1)] === 'chase'
    && CAM_VIEWS[nextCamView(0, -1)] === 'top'
    && CAM_VIEWS[nextCamView(1, 1)] === 'hood');
ok('hero hidden only driving hood/driver',
  heroHiddenInView('driver', false, false, false, false)
    && heroHiddenInView('hood', false, false, false, false)
    && !heroHiddenInView('chase', false, false, false, false)
    && !heroHiddenInView('top', false, false, false, false)
    && !heroHiddenInView('driver', true, false, false, false)
    && !heroHiddenInView('driver', false, true, false, false)
    && !heroHiddenInView('driver', false, false, true, false)
    && !heroHiddenInView('driver', false, false, false, true));

// Speed cue: village untouched, every 40kmh step separates, bounded.
const kmh = [0, 30, 45, 60, 100, 140, 180, 400];
const vig = kmh.map(k => speedCue(k).vignette);
ok('vignette 0 at/below 45kmh (village untouched)',
  vig[0] === 0 && vig[1] === 0 && vig[2] === 0, vig.map(v => v.toFixed(3)).join('/'));
ok('vignette steps >=.12 per 40kmh 60->180, bounded .55',
  vig[4] - vig[3] >= .12 && vig[5] - vig[4] >= .12
    && vig[6] - vig[5] >= .08 && vig[7] <= .55 && vig[6] <= .55,
  vig.map(v => v.toFixed(3)).join('/'));
ok('reduced-motion/NaN kill vignette (shake: rigidShake, speedFeel.test)',
  speedCue(160, true).vignette === 0
    && speedCue(NaN).vignette === 0
    && speedCue(180).vignette > speedCue(160).vignette); // Drive68: no 160 saturation

// Wiring: main must actually use anchors/cue/hide, vignette below
// prompt z-order (prompt z7) so it can never occlude the prompt.
// @ts-ignore node builtin in test
const { readFileSync } = await import('node:fs');
const mainSrc = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
ok('main wires views module (anchor + cue + hero hide)',
  mainSrc.includes("from './camera/views'")
    && mainSrc.includes('viewAnchor(v.id, CAM_VIEWS[camView])')
    && mainSrc.includes('speedCue(')
    && mainSrc.includes('heroHiddenInView(CAM_VIEWS[camView]'));
ok('old one-size rigid anchor gone',
  !mainSrc.includes("const fwd = camView === 2 ? 1.6 : .2"));
ok('speed vignette below prompt, pointer-events none',
  mainSrc.includes("speedVigEl.id = 'speed-vignette'")
    && /speed-vignette[\s\S]{0,300}z-index:5/.test(mainSrc)
    && /speed-vignette[\s\S]{0,300}pointer-events:none/.test(mainSrc));

// Drive67 lane08 top view: village frame bit-identical, distinct
// steps 60/100/140/180, preview (ground intercept of top frame edge
// at landscape speed-FOV) holds >=1.4s, pitch stays top-down >=60deg,
// height never below old 26 (no cab/ground clip), bounded/NaN-safe.
{
  const fovAt = (k: number) => 58 + 2 * (1 - Math.exp(-k / 14)) + .13 * k;
  const preview = (k: number) => { const f = topViewFrame(k);
    const pitch = Math.atan2(f.height, f.back + f.look);
    const top = pitch - fovAt(k) * Math.PI / 360;
    return (f.height / Math.tan(top) - f.back) / (k / 3.6); };
  const pitchDeg = (k: number) => { const f = topViewFrame(k);
    return Math.atan2(f.height, f.back + f.look) * 180 / Math.PI; };
  const ks = [60, 100, 140, 180], fr = ks.map(topViewFrame);
  ok('top frame <=40kmh = old fixed frame (26/2/4)',
    [0, 30, 40].every(k => { const f = topViewFrame(k);
      return f.height === 26 && f.back === 2 && f.look === 4; }));
  ok('top height+look step every 40kmh 60->180',
    fr.every((f, i) => i === 0 || (f.height - fr[i - 1].height >= 2
      && f.look - fr[i - 1].look >= 2.5)),
    fr.map(f => `${f.height.toFixed(1)}/${f.look.toFixed(1)}`).join(' '));
  ok('top preview >=1.4s at 60/100/140/180 (was 1.55/1.02/.81/.69)',
    ks.every(k => preview(k) >= 1.4),
    ks.map(k => preview(k).toFixed(2) + 's').join('/'));
  ok('top pitch >=60deg, height>=26, bounded + NaN-safe',
    ks.every(k => pitchDeg(k) >= 60 && topViewFrame(k).height >= 26)
      && topViewFrame(400).height <= 35 && topViewFrame(NaN).height === 26
      && topViewFrame(-140).height === topViewFrame(140).height,
    ks.map(k => pitchDeg(k).toFixed(0)).join('/'));
  ok('main wires topViewFrame + signed ground-kmh audio feed',
    mainSrc.includes('topViewFrame(readout.kmh)')
      && mainSrc.includes('Math.hypot(v.speed, v.vy)'));
}
// Drive67 lane08 speedometer honesty: readout.kmh is GROUND speed.
// 100km/h longitudinal + 30deg drift vy must read ~115, not 100;
// straight line stays the longitudinal number.
{
  const drift = new Vehicle('pickup');
  drift.speed = 100 / 3.6; drift.vy = drift.speed * Math.tan(Math.PI / 6);
  const rd = drift.step(1 / 240, { throttle: 0, steer: 0, brake: false, handbrake: false });
  ok('drift speedo reads ground speed (~115 @100 long +30deg)',
    rd.kmh > 108 && rd.kmh < 120, rd.kmh.toFixed(1));
  const straight = new Vehicle('pickup'); straight.speed = 100 / 3.6;
  const rs = straight.step(1 / 240, { throttle: 0, steer: 0, brake: false, handbrake: false });
  ok('straight speedo = longitudinal (traces unchanged)',
    Math.abs(rs.kmh - Math.abs(straight.speed) * 3.6) < .5,
    `${rs.kmh.toFixed(2)} vs ${(Math.abs(straight.speed) * 3.6).toFixed(2)}`);
}

console.log(fails ? `${fails} FAIL` : 'views.test: PASS');
if (fails) throw new Error(fails + ' FAILURES');

// Drive68 lane12: labels, foot distance cycle, body-riding rigid eye.
{
  const { camViewLabel, FOOT_CAM_DISTS, FOOT_CAM_LABELS, nextFootCam,
    rigidEyeY } = await import('./views.ts');
  ok('every view has a Hinglish label, none is the raw enum',
    CAM_VIEWS.every(v => camViewLabel(v).length > 2
      && camViewLabel(v) !== v),
    CAM_VIEWS.map(camViewLabel).join('/'));
  ok('foot cam default is the old 5.5m, cycle wraps, labels align',
    FOOT_CAM_DISTS[0] === 5.5 && FOOT_CAM_DISTS.length === 3
      && FOOT_CAM_LABELS.length === 3
      && FOOT_CAM_DISTS[nextFootCam(0, 1)] === 4.0
      && FOOT_CAM_DISTS[nextFootCam(2, 1)] === 5.5
      && FOOT_CAM_DISTS[nextFootCam(0, -1)] === 7.5);
  const truckHood = viewAnchor('truck', 'hood')!;
  const flat = rigidEyeY(truckHood, 10, 0, 0);
  ok('flat road reproduces old terrain eye exactly',
    Math.abs(flat.eyeY - (10 + truckHood.eye[1])) < 1e-9
      && Math.abs(flat.lookY - (flat.eyeY - truckHood.lookDrop)) < 1e-9,
    `eyeY=${flat.eyeY.toFixed(3)}`);
  ok('airborne body +1m lifts eye +1m (was terrain-locked)',
    Math.abs(rigidEyeY(truckHood, 11, 0, 0).eyeY - flat.eyeY - 1) < 1e-9);
  // pitch<0 = nose up (suspension convention): hood eye rises by
  // sin(.1)*ez; nose-down pitch lowers it. Roll lifts driver side.
  const noseUp = rigidEyeY(truckHood, 10, -.1, 0).eyeY;
  const noseDn = rigidEyeY(truckHood, 10, .1, 0).eyeY;
  ok('pitch sign: nose-up raises hood eye, nose-down lowers it',
    Math.abs(noseUp - flat.eyeY - Math.sin(.1) * truckHood.eye[2]) < 1e-9
      && noseDn < flat.eyeY, `${noseUp.toFixed(3)}/${noseDn.toFixed(3)}`);
  const drv = viewAnchor('pickup', 'driver')!;
  ok('roll sign: +roll drops driver-side eye (ex<0)',
    rigidEyeY(drv, 0, 0, .05).eyeY < rigidEyeY(drv, 0, 0, 0).eyeY);
  const steep = rigidEyeY(truckHood, 10, -.35, 0);
  ok('gaze pitch half-rate capped: look rise <= sin(.06)*6',
    steep.lookY - (steep.eyeY - truckHood.lookDrop)
      <= Math.sin(.06) * 6 + 1e-9
      && steep.lookY > steep.eyeY - truckHood.lookDrop);
  ok('non-finite body pose falls back level, never NaN',
    Number.isFinite(rigidEyeY(truckHood, NaN, Infinity, NaN).eyeY));
  ok('main wires foot-cam + rigid eye + labels',
    mainSrc.includes('FOOT_CAM_DISTS[footCam]')
      && mainSrc.includes('rigidEyeY(a, mesh.position.y')
      && mainSrc.includes('camViewLabel(CAM_VIEWS[camView])')
      && !mainSrc.includes("say('Camera: ' + CAM_VIEWS[camView])"));
}
