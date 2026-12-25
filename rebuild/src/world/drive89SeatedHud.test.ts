// Drive89 lane11: seated hero visibility + HUD occlusion.
// Headless math/markup only; Gate0 UNPASSED until Ratin drives in
// real Chrome. Worst-first premises pinned:
// 1. Cab glass .11 DoubleSide veiled ~.37 through rear+windshield
//    over a shadow-dark interior (hero read absent); .07 -> ~.25,
//    side pane ~.14, env glint capped .35 (was inherited .8).
// 2. Compact HUD hint+msg stacked +58px on 67px steady height;
//    transient msg now suppresses hint in compact only.
// 3. Prompt stack had no height cap (up to ~10 rows centre-bottom
//    over hero/gaadi); CSS clips below 3 lines, top verb kept.
declare const process: { exit(code: number): never };
import * as THREE from 'three';
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
import { dressVehicle, type SeatedVehicleId } from './seated.ts';
import { veilAlpha } from '../camera/heroProof.ts';
import { hudHtml, type HudState } from '../ui/hud.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };

// 1. Glass veil arithmetic + applied material state, all cab ids.
ok('veil .07 x2 panes ~.25 (was .37 @.11, .59 @.20)',
  veilAlpha(.07, 2) > .23 && veilAlpha(.07, 2) < .27
  && veilAlpha(.11, 2) > .34,
  veilAlpha(.07, 2).toFixed(3));
ok('veil .07 single side pane ~.14',
  Math.abs(veilAlpha(.07, 1) - .1351) < 1e-3);
for (const id of ['pickup', 'sedan', 'truck', 'lorry', 'auto',
    'bus', 'ptruck', 'rpickup'] as SeatedVehicleId[]) {
  const mesh = new THREE.Group();
  const pane = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ name: 'glass', opacity: .55,
      transparent: true, side: THREE.DoubleSide, envMapIntensity: .8 }));
  const lens = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ name: 'headlights_glass',
      opacity: .35, transparent: true, envMapIntensity: .8 }));
  mesh.add(pane, lens);
  dressVehicle(mesh, id);
  const m = pane.material as THREE.MeshStandardMaterial;
  ok(`${id} cab glass .07/env.35, lens untouched`,
    m.opacity === .07 && m.envMapIntensity === .35
    && m.transparent && !m.depthWrite
    && (lens.material as THREE.MeshStandardMaterial).opacity === .35,
    `opacity ${m.opacity} env ${m.envMapIntensity}`);
}

// 2. Compact hint/msg mutual exclusion; expanded keeps both.
const base: HudState = {
  onFoot: false, vehicleId: 'pickup', kmh: 40, gear: 3, rpm: 2000,
  rpmFrac: .4, showGear: true, arrowDeg: 0, carrying: true,
  urgent: false, parcelKind: '', targetName: 'Ramesh',
  targetIsDoor: false, distM: 42, tLeftS: 90, deliveries: 3,
  rupees: 120, izzat: 10, shor: 5, rank: '', streak: 0,
  brakeFade: 0, hint: 'WASD chalao', hintOpacity: .92,
  showHint: true, msg: 'Parcel mil gaya', msgOpacity: 1,
  loadError: '', debugLine: '', buildLabel: 'Drive89+walkfix',
};
const compact = hudHtml(base);
ok('compact msg suppresses hint (no +58px stack)',
  compact.includes('hud-msg') && !compact.includes('hud-hint'));
ok('compact hint returns when msg expires',
  hudHtml({ ...base, msg: '' }).includes('hud-hint'));
const expanded = hudHtml({ ...base, expanded: true });
ok('expanded keeps hint+msg (opt-in legacy)',
  expanded.includes('hud-hint') && expanded.includes('hud-msg'));

// 3. Prompt height cap in shell CSS; dialogue uncapped by this rule.
const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
ok('prompt capped at 3 lines, overflow hidden',
  html.includes('#prompt{max-height:calc(3*1.35em + 14px);overflow:hidden}'));
ok('cap does not touch dialogue panel rule',
  !html.includes('#dlg{max-height:calc(3*'));

// Occlusion budget with capped heights (line-height model, not
// pixel proof): HUD 204 wide, steady 67 + worst transient 30
// (msg) = 97 (was 125 hint+msg); minimap 76 @512x288 / 108
// @800x600; credits pill 123x26. Prompt excluded (content-width,
// now <=67px tall centre-bottom).
const budget = (W: number, H: number, hudH: number, mm: number) =>
  100 * (204 * hudH + mm * mm + 123 * 26) / (W * H);
ok('budget 512x288 capped <20% (was ~23.4% stacked)',
  budget(512, 288, 97, 76) < 20 && budget(512, 288, 125, 76) > 23,
  budget(512, 288, 97, 76).toFixed(2));
ok('budget 800x600 capped <7.5%',
  budget(800, 600, 97, 108) < 7.5,
  budget(800, 600, 97, 108).toFixed(2));

console.log(fails ? `drive89SeatedHud: ${fails} FAIL`
  : 'drive89SeatedHud: ALL PASS');
process.exit(fails ? 1 : 0);
