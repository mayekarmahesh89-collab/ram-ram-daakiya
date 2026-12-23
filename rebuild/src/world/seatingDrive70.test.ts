// Drive70 lane11: traffic occupant limbs — hands on grip sockets,
// shins to foot sockets, for every vehicle type that can appear in
// traffic (initial sedan/bike/tractor/lorry + rotation all nine).
import * as THREE from 'three';
import { SEAT, occupantGeometry, trafficOccupantFit } from './seated.ts';
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : (fail++, console.log('FAIL', m)); };
for (const [id, s] of Object.entries(SEAT)) {
  const geo = occupantGeometry(id as any);
  ok(geo === occupantGeometry(id as any), `${id} occupant geo cached`);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const f = trafficOccupantFit(id as any);
  const cos = Math.cos(f.rotX), sin = Math.sin(f.rotX);
  // Placed vertex -> vehicle-local (apply fit rotX + pos).
  const placed = (i: number): [number, number, number] => {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    return [x + f.pos[0], y * cos - z * sin + f.pos[1],
      y * sin + z * cos + f.pos[2]];
  };
  const nearest = (w: [number, number, number]) => {
    let best = Infinity;
    for (let i = 0; i < pos.count; i++) {
      const p = placed(i);
      best = Math.min(best, Math.hypot(p[0]-w[0], p[1]-w[1], p[2]-w[2]));
    }
    return best;
  };
  for (const [name, w, tol] of [
    ['gripL', s.gripL, .055], ['gripR', s.gripR, .055],
    ['ankleL', [s.footL[0], s.footL[1] + .09, s.footL[2]], .06],
    ['ankleR', [s.footR[0], s.footR[1] + .09, s.footR[2]], .06],
  ] as [string, [number,number,number], number][]) {
    const d = nearest(w);
    ok(d <= tol, `${id} occupant ${name} surface ${(d*1000).toFixed(0)}mm from socket (hand/foot sphere)`);
  }
  // Crown unchanged by limbs; butt origin preserved.
  const bb = new THREE.Box3().setFromBufferAttribute(pos);
  ok(bb.max.y <= .845 + .002, `${id} occupant crown local ${bb.max.y.toFixed(3)} <= .845`);
  ok(pos.count > 1500, `${id} occupant limbed vertex count ${pos.count}`);
}
console.log(`seatingDrive70: ${pass} PASS / ${fail} FAIL`);
// @ts-ignore node builtin in test
if (fail) process.exit(1);
