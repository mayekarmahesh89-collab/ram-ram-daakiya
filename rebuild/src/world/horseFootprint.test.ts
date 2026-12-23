// Drive63 lane04 (lane03 P1-8): horse body footprint. The capsule
// collider existed (Drive30 w03) but three bypasses made it ghost:
//  1. horse/goat/dog cls 'pushable' + registryContacts onPushable
//     routing swallowed the contact into knockRoadProp (no-op for
//     animal: ids) — hero/riding resolveWorld never pushed out.
//  2. vehicle resolve skipped role 'animal' entirely and hitTest
//     measured the vehicle CENTRE (capR+.9): a pickup nose buried
//     ~1.4m into the barrel before any consequence, and with no
//     positional separation a creeping gaadi drove clean through.
//  3. traffic/parked resolveBodyWorld skipped animals too.
// Law now: oriented capsule blocks hero/NPC/vehicle/rider (own
// horse exempt), mount range + dismount spot stay outside it, and
// hitTest is footprint-aware so consequence fires at first touch.
declare const process: { exit(code: number): never };
import { Animals } from './animals.ts';
import { registry, registryContacts, VEHICLE_STEP_OVER_M }
  from './colliders.ts';
import { dismountSpot, horseSurfaceDist, HORSE_RIDE }
  from './horseRide.ts';
let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };

const knocked: string[] = [];
const animals = new Animals({ seed: 6304, registry });
animals.stage('horse-0', 0, 0, 0);      // yaw 0: spine along z, flank ±x
animals.stage('buffalo-0', 10, 0, 0);
animals.stage('cow-0', -10, 0, 0);
const heroOpts = { onPushable: (id: string) => knocked.push(id) };

/** Walk a circle actor into a point, main.ts resolve law: deepest
 *  registry contact push-out per substep. Returns final pose. */
function walk(x: number, z: number, vx: number, vz: number,
    secs: number, opts: object, r = .35) {
  let maxPen = 0;
  for (let t = 0; t < secs; t += 1 / 60) {
    x += vx / 60; z += vz / 60;
    for (let pass = 0; pass < 12; pass++) {
      const push = registryContacts(x, z, r, 0, 1.7, opts)[0];
      if (!push) break;
      maxPen = Math.max(maxPen, push.pen);
      x += push.nx * push.pen; z += push.nz * push.pen;
    }
  }
  return { x, z, maxPen };
}

// Hero flank approach: stops at capR(.40)+hero(.35)=.75 from spine.
{
  const end = walk(3, 0, -3, 0, 2, heroOpts);
  ok('hero blocked at horse flank, never inside barrel',
    end.x > .68 && end.x < .82, `x=${end.x.toFixed(3)}`);
  ok('animal contact never routed to knockable-prop handler',
    !knocked.some(id => id.startsWith('animal:')), knocked.join(','));
}
// Hero front approach (head-on along spine): stops at
// capHalf(.78)+capR(.40)+hero(.35)=1.53 from centre.
{
  const end = walk(0, 4, 0, -3, 2, heroOpts);
  ok('hero blocked at horse front', end.z > 1.45 && end.z < 1.62,
    `z=${end.z.toFixed(3)}`);
}
// Buffalo + cow share the system (hard cls already, pin it).
for (const [name, cx, min] of [['buffalo', 10, .81], ['cow', -10, .75]] as const) {
  const end = walk(cx + 3, 0, -3, 0, 2, heroOpts);
  ok(`hero blocked at ${name} flank`,
    end.x - cx > min - .07 && end.x - cx < min + .07,
    `dx=${(end.x - cx).toFixed(3)}`);
}
// NPC: same capsule, slide-along keeps the path moving (no pin).
{
  const end = walk(3, -2, -2, 1.2, 2.2, { skipLowSteppable: true });
  ok('NPC blocked at flank but slides along it (path not pinned)',
    end.x > .68 && end.z > 0, `x=${end.x.toFixed(2)} z=${end.z.toFixed(2)}`);
}
// Mount still works from the blocked flank pose; own horse exempt
// while ridden; dismount spot lands clear of the capsule.
{
  ok('mount range reachable from flank stop',
    horseSurfaceDist(.75, 0, 0, 0, 0) < HORSE_RIDE.mountRange
    && animals.nearestHorse(.75, 0)?.id === 'horse-0');
  const m = animals.mountHorse(.75, 0);
  ok('mount succeeds beside the footprint', !!m && m.id === 'horse-0');
  const own = registryContacts(0, 0, .35, 0, 1.7,
    { skipId: 'animal:horse-0', ...heroOpts });
  ok('rider centre not pushed by own horse',
    !own.some(c => c.id === 'animal:horse-0'));
  const down = animals.dismountHorse('horse-0');
  ok('dismount succeeds', !!down);
  for (const side of [1, -1] as const) {
    const s = dismountSpot(0, 0, 0, side);
    ok(`dismount spot side ${side} clear of capsule (no trap)`,
      horseSurfaceDist(s.x, s.z, 0, 0, 0) >= .35
      && registryContacts(s.x, s.z, .35, 0, 1.7, heroOpts)
        .every(c => c.id !== 'animal:horse-0'),
      `surf=${horseSurfaceDist(s.x, s.z, 0, 0, 0).toFixed(2)}`);
  }
}
// Vehicle slow contact: pickup footprint (half 1.4, r .95) creeping
// into the flank stops positionally, pen per substep tiny (no
// wall-launch), nose circle never inside capR+r=1.35 of spine.
{
  let cx = 7, maxPen = 0, minSpine = Infinity;
  const vehOpts = { stepOverM: VEHICLE_STEP_OVER_M, vehicle: 'pickup',
    onPushable: (id: string) => knocked.push(id) };
  for (let t = 0; t < 30; t += 1 / 60) {
    cx -= .3 / 60; // creep, throttle held
    for (let pass = 0; pass < 12; pass++) {
      let pushed = false;
      for (const off of [-1.4, 0, 1.4]) {
        const push = registryContacts(cx - off, 0, .95, undefined, 1.7,
          vehOpts).find(c => c.id === 'animal:horse-0');
        if (push) { cx += push.nx * push.pen;
          maxPen = Math.max(maxPen, push.pen); pushed = true; }
      }
      if (!pushed) break;
    }
    minSpine = Math.min(minSpine, cx - 1.4); // nose circle centre x
  }
  ok('creeping pickup stops at horse flank, no pass-through',
    cx > 2.6 && cx < 2.9 && minSpine >= 1.33,
    `cx=${cx.toFixed(3)} nose=${minSpine.toFixed(3)}`);
  ok('slow contact pen is substep-scale (no wall-launch)',
    maxPen < .05, `maxPen=${maxPen.toFixed(3)}`);
}
// hitTest footprint-aware: nose touching (centre 2.75 from spine,
// legacy centre test needed <1.3) still fires consequence.
{
  const fp = { heading: -Math.PI / 2, half: 1.4, r: .95 };
  const creep = animals.hitTest(2.78, 0, -.3, 0, 2100, fp);
  ok('creep nose-touch: horse yields, no shor',
    !!creep && creep.id === 'horse-0' && creep.tier === 'nudge'
    && creep.shor === 0, JSON.stringify(creep));
  const fast = animals.hitTest(2.78, 0, -6, 0, 2100, fp);
  ok('fast nose-touch: consequence + vehicle scrub at first touch',
    !!fast && fast.id === 'horse-0' && fast.vehicleDvx > 0
    && fast.shor > 0, JSON.stringify(fast));
  const clear = animals.hitTest(4.5, 0, -6, 0, 2100, fp);
  ok('no phantom hit while nose still clear', clear === null);
}
// Knockable props still knock (guard is animal-only).
{
  registry.register({ id: 'test:crate', x: 20, z: 0, y0: 0, y1: .64,
    cls: 'pushable', material: 'wood', entity: 'test:crate',
    knockable: true, shape: { kind: 'obb', hw: .3, hd: .3, rot: 0 } });
  const before = knocked.length;
  const contacts = registryContacts(20, 0, .35, 0, 1.7, heroOpts);
  ok('pushable prop still routed to onPushable, not a wall',
    knocked.length === before + 1
    && !contacts.some(c => c.id === 'test:crate'));
  registry.remove('test:crate');
}
animals.dispose();
console.log(fails === 0 ? '\nALL PASS' : `\n${fails} FAILURES`);
process.exit(fails === 0 ? 0 : 1);
