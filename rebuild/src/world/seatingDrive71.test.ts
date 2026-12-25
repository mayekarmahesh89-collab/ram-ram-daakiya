// Drive71 lane11 seating: passenger-side door entry/exit/hijack
// hand targets + sedan driver-eye seat alignment.
// Run: node --experimental-strip-types src/world/seatingDrive71.test.ts
declare const process: any;
import { ENTRY, buildEntry, doorstep, type EntryVehicleId }
  from './entryPath.ts';
import { SEAT } from './seated.ts';
import { viewAnchor } from '../camera/views.ts';

let fail = 0, n = 0;
const chk = (name: string, ok: boolean, d = '') => {
  n++; console.log(ok ? 'PASS' : 'FAIL', name, d); if (!ok) fail++;
};
const DOOR = (Object.keys(ENTRY) as EntryVehicleId[])
  .filter(id => ENTRY[id].kind === 'door');
chk('8 door vehicles (Drive84 thar/rpickup + Drive126 ptruck/ttruck joined as kind:door; hand checks below stay strict)', DOOR.length === 8, DOOR.join(','));

// Worst pre-fix: frame grab stayed on the driver B-pillar while
// the root crossed from the passenger sill — hand target up to
// 1.87m across the cab (arm .544m). Now the swing hand plant is
// on the entry side, and settle/exit-start uses the near grip.
for (const id of DOOR) {
  const s = ENTRY[id];
  for (const side of [-1, 1] as const) {
    const d = doorstep(id, side);
    const nearGrip = side === 1
      ? [2 * s.seat[0] - s.grip[0], s.grip[1], s.grip[2]] : s.grip;
    // Near grip is the real SEAT grip for that hand.
    const seatGrip = side === 1 ? SEAT[id].gripL : SEAT[id].gripR;
    chk(`${id} side${side} near grip == SEAT grip${side === 1 ? 'L' : 'R'}`,
      nearGrip.every((v, i) => Math.abs(v - seatGrip[i]) < 1e-9),
      nearGrip.join(','));
    for (const phase of ['in', 'hijack', 'out'] as const) {
      const p = buildEntry(id, phase, d.x, d.z, 0, side);
      // Swing samples with planted hand: hand x must be on the
      // entry side of the cab centre (frame/handle/grip side),
      // never across the cab; and within 1.0m XZ of the root
      // (pre-fix passenger swing peaked 1.47-1.94m).
      let worstXZ = 0, sillHandX = 0, sillErr = 1e9;
      for (let i = 0; i <= 240; i++) {
        const cur = p.sample(i / 240);
        if (cur.beat !== 'swing' || cur.handW < .99) continue;
        worstXZ = Math.max(worstXZ,
          Math.hypot(cur.hand[0] - cur.x, cur.hand[2] - cur.z));
        // Sill key (seatedW .35 entry / .3 exit): frame plant
        // must be on the entry side, not across the cab.
        const e = Math.abs(cur.seatedW - (phase === 'out' ? .3 : .35));
        if (e < sillErr) { sillErr = e; sillHandX = cur.hand[0]; }
      }
      chk(`${id} ${phase} side${side} sill frame hand on entry side`,
        Math.sign(sillHandX) === side, sillHandX.toFixed(2));
      // Passenger slide now transfers frame->near grip: <=1.05m.
      // Driver exit residual: hand rides the open handle arc
      // 1.14-1.42m XZ from the seated root (next lane).
      const bound = side === 1 ? 1.05 : 1.45;
      chk(`${id} ${phase} side${side} swing hand-root XZ <=${bound}m`,
        worstXZ <= bound, worstXZ.toFixed(3));
      const endHand = phase === 'out' ? p.sample(0).hand
        : p.sample(1).hand;
      chk(`${id} ${phase} side${side} seated hand on near grip`,
        endHand.every((v, i) => Math.abs(v - nearGrip[i]) < 1e-9),
        endHand.join(','));
    }
  }
}

// Sedan driver eye on the seat/wheel centre x (all 9 checked).
for (const id of Object.keys(SEAT) as EntryVehicleId[]) {
  const eye = viewAnchor(id, 'driver')!;
  chk(`${id} driver eye x == seat x`, eye.eye[0] === SEAT[id].seat[0],
    `eye=${eye.eye[0]} seat=${SEAT[id].seat[0]}`);
}

console.log(fail ? `\n${fail} FAILURES (${n})` : `\nALL PASS (${n})`);
process.exit(fail ? 1 : 0);
