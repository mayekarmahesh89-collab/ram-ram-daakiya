// Drive90 lane7: seated-in-cab roof occlusion + HUD occlusion.
// GLB triangle raycast (raw shell, glass excluded; head grid
// seat+.62..+.92, x seat+-.10, rest dist=base*.88, lens
// y=1.6+sin(pitch)*dist): pickup head 6->9/12 @pitch .12->.08,
// sedan 5->8/12 @.14->.08, lorry 1->3/12 @.20->.12 (close
// 2->6), rpickup 3->4/12 @.14->.12 (close 4->6); gains hold at
// 50km/h dist. Auto/bus/ptruck head 0/12 at every pitch
// .05-.24 (canopy/passenger-body/cargo dead-rear, physical).
// Headless math only; Gate0 UNPASSED until Ratin drives Chrome.
declare const process: { exit(code: number): never };
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
import { CHASE_PITCH } from '../camera/chase.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };

ok('pitch table Drive90', CHASE_PITCH.pickup === .08
  && CHASE_PITCH.sedan === .08 && CHASE_PITCH.lorry === .12
  && CHASE_PITCH.rpickup === .12 && CHASE_PITCH.truck === .18
  && CHASE_PITCH.auto === .08 && CHASE_PITCH.bus === .08 // Drive93 rear-window pitch
  && CHASE_PITCH.ptruck === .08 && CHASE_PITCH.thar === .14);

// Lens geometry per retuned cab: rest lens above roof, behind
// tail; pull-floor lens still behind tail (no interior clip).
const lens = (pitch: number, dist: number) =>
  ({ y: 1.6 + Math.sin(pitch) * dist, z: -Math.cos(pitch) * dist });
const cabs: [string, number, number, number, number][] = [
  // id, baseDist, pullFloor, roofY, tailZ
  ['pickup', 7.4, 3.4, 1.80, -2.63], ['sedan', 7.2, 3.4, 1.51, -2.02],
  ['lorry', 7.8, 3.6, 1.85, -1.92], ['rpickup', 7.8, 3.8, 1.95, -2.34],
];
for (const [id, base, floor, roof, tail] of cabs) {
  const rest = lens(CHASE_PITCH[id], base * .88);
  const fl = lens(CHASE_PITCH[id], floor);
  ok(`${id} rest lens over roof/behind tail`,
    rest.y > roof + .25 && rest.z < tail - 3,
    `y${rest.y.toFixed(2)} roof${roof} z${rest.z.toFixed(2)}`);
  ok(`${id} pull-floor lens behind tail`, fl.z < tail - .7,
    `y${fl.y.toFixed(2)} z${fl.z.toFixed(2)} tail${tail}`);
}

// Interior lift: vinyl/dash luminance up, warm emissive floor.
const seated = readFileSync(new URL('./seated.ts', import.meta.url), 'utf8');
const lum = (hex: number) => {
  const c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]
    .map(v => { const u = v / 255; return u <= .03928 ? u / 12.92
      : Math.pow((u + .055) / 1.055, 2.4); });
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
};
ok('vinyl lifted 0x4a3f36->0x6b5a48 + emissive',
  seated.includes('color: 0x6b5a48') && seated.includes('emissive: 0x140e08')
  && lum(0x6b5a48) > lum(0x4a3f36) * 1.8,
  `lum ${lum(0x4a3f36).toFixed(3)}->${lum(0x6b5a48).toFixed(3)}`);
ok('dash lifted 0x35302b->0x4a423a + emissive',
  seated.includes('color: 0x4a423a') && seated.includes('emissive: 0x0d0a07')
  && lum(0x4a423a) > lum(0x35302b) * 1.8);

// HUD short-window shrink + honest worst-case budget incl.
// prompt (260x67 capped) and transient msg (HUD 97 tall).
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
ok('short HUD cap 176 (was 204), micro bar 18',
  html.includes('calc(176px / var(--hud-scale,1))')
  && html.includes('.hud-micro .hud-bar{width:18px}'));
ok('short minimap 68 (was 76), credits pill shrunk',
  html.includes('#minimap{width:68px;height:68px}')
  && html.includes('#credits summary{padding:2px 6px;min-height:20px'));
const budget = (hudW: number, hudH: number, mm: number,
    crH: number, prompt: number) =>
  100 * (hudW * hudH + mm * mm + 123 * crH + prompt) / (512 * 288);
ok('512x288 steady budget <13.5% (was 15.36)',
  budget(176, 67, 68, 22, 0) < 13.5
  && budget(204, 67, 76, 26, 0) > 15,
  budget(176, 67, 68, 22, 0).toFixed(2));
ok('512x288 worst (msg+prompt) <29% (was ~31.4)',
  budget(176, 97, 68, 22, 260 * 67) < 29
  && budget(204, 97, 76, 26, 260 * 67) > 31,
  budget(176, 97, 68, 22, 260 * 67).toFixed(2));

console.log(fails ? `drive90SeatedHud: ${fails} FAIL`
  : 'drive90SeatedHud: ALL PASS');
process.exit(fails ? 1 : 0);
