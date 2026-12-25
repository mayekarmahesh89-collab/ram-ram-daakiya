// Drive79 laneI: Tacoma headlights wrong/different + small-truck
// speed feel. Overlay lamp boxes floated proud of modelled lenses;
// indicators blinked both sides; headlight glass veiled dark; no
// beam. Pickup/lorry/truck pull + tops raised to Ratin's ask.
declare const process: any;
import * as THREE from 'three';
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
import { treatVehicle } from './assets.ts';
import { Vehicle, SPECS } from '../sim/vehicles.ts';
let fail = 0;
const ok = (n: string, c: boolean, d = '') => {
  console.log(c ? 'PASS' : 'FAIL', n, d); if (!c) fail++; };

// Fake Tacoma lamp set: head/tail/turn prims + door repeater under
// a hinge parent (the merge veto) + dark headlight glass.
{
  const root = new THREE.Group();
  const prim = (mat: string, mesh: string, w = .4, x = 0) => {
    const m = new THREE.MeshStandardMaterial({ name: mat });
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, .1, .05), m);
    o.name = mesh; o.position.x = x; root.add(o); return o;
  };
  prim('headlights', 'pickup_headlights', 1.3);
  prim('rear_lights', 'pickup_rear_lights', 1.5);
  prim('turnsignal_lights', 'pickup_turnsignal_lights', 1.9);
  const glass = prim('headlights_glass', 'pickup_headlights_glass', 1.45);
  (glass.material as THREE.MeshStandardMaterial).color.setRGB(.071, .071, .071);
  const hinge = new THREE.Group(); root.add(hinge);
  const doorMat = new THREE.MeshStandardMaterial({ name: 'turnsignal_lights' });
  const door = new THREE.Mesh(new THREE.BoxGeometry(.1, .03, .12), doorMat);
  door.name = 'door_driver_indicator'; hinge.add(door);
  const lamps = treatVehicle(root, 'pickup', 0);
  ok('lamp merge survives door repeater (was vetoed)',
    root.children.some(c => c.name === 'pickup_lamps-merged'));
  ok('indicators split L/R, independent proxies',
    !!lamps.turnL && !!lamps.turnR && !lamps.turn
    && (lamps.turnL.emissiveIntensity = 2.8, lamps.turnR.emissiveIntensity === 0));
  ok('door repeater registered + rides hinge',
    !!lamps.turnDoor && door.parent === hinge);
  const g = glass.material as THREE.MeshStandardMaterial;
  ok('headlight glass smoked cover (Drive97, was pale veil)',
    g.opacity <= .12 && g.color.r > .2 && g.color.r < .55
    && g.envMapIntensity <= .35, `op=${g.opacity} r=${g.color.r.toFixed(2)}`);
  ok('head/tail channels registered', !!lamps.head && !!lamps.tail);
}
// Wiring: overlay boxes suppressed on modelled gaadis, DRL floor,
// player beam exists and is driven.
{
  const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
  ok('overlay lamps hidden when modelled lenses present',
    main.includes('lm.group.visible = dist < 65 && !hasModelled'));
  ok('Drive81 lane08 tail carries brake w/o brake prim (sedan/bike)',
    main.includes('lamps.tail.emissiveIntensity = lamps.brake'));
  ok('DRL floor + beam wired',
    main.includes('st.head ? LAMP_EMISSIVE.head : .3')
    && main.includes('driveHeadBeam(lampsOn || fogOn)')
    && main.includes("new THREE.SpotLight"));
}
// Speed feel anchors (measured Drive75 -> Drive79).
function runTo(id: 'pickup' | 'truck' | 'lorry', kmh: number) {
  const v = new Vehicle(id);
  for (let i = 0; i < 60 * 30; i++) {
    v.step(1 / 60, { throttle: 1, steer: 0, brake: false, handbrake: false });
    if (v.speed * 3.6 >= kmh) return (i + 1) / 60;
  }
  return -1;
}
ok('Tacoma 0-60 <=7.3s cap>=165 (was 7.25/160; cap raised)',
  runTo('pickup', 60) <= 7.3 && SPECS.pickup.maxKmh >= 165,
  `0-60=${runTo('pickup', 60).toFixed(2)}`);
ok('small truck 0-60 <=9.5s top>=62 (was 9.62; 64+ broke village R gate)',
  runTo('truck', 60) <= 9.5 && SPECS.truck.maxKmh >= 62);
ok('mini lorry 0-60 <=11.5s top>=85 (was 12.93/78)',
  runTo('lorry', 60) <= 11.5 && SPECS.lorry.maxKmh >= 85,
  `0-60=${runTo('lorry', 60).toFixed(2)}`);
console.log(fail ? `drive79Tacoma: ${fail} FAIL` : 'drive79Tacoma: PASS');
process.exit(fail ? 1 : 0);
