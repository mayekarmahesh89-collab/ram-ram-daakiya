// finiteGuard.test.ts — Drive64 lane19 P0: NaN injection must not
// freeze or throw. Run: node --experimental-strip-types src/sim/finiteGuard.test.ts
declare const process: any;
import { isFiniteNum, sanitizePose, snapshotPose, validTeleport,
  validVelocityKmh, FrameGuard } from './finiteGuard.ts';
import { ColliderRegistry, registryContacts } from '../world/colliders.ts';

let n = 0;
const ok = (c: boolean, m: string) => { n++; if (!c) throw new Error('FAIL ' + m); };

ok(isFiniteNum(1.5) && !isFiniteNum(NaN) && !isFiniteNum(Infinity)
  && !isFiniteNum('3') && !isFiniteNum(undefined), 'isFiniteNum rejects NaN/Inf/non-number');

// sanitize: position restores, velocity zeroes, finite state untouched
{
  const good = snapshotPose({ x: 10, z: -4, heading: 1.2, speed: 8,
    slideX: 1, slideZ: 0, steer: .3, slip: .1 });
  const s = { ...good, x: NaN, heading: Infinity, speed: NaN, slideZ: -Infinity };
  const bad = sanitizePose(s, good);
  ok(s.x === 10 && s.z === -4 && s.heading === 1.2, 'pose restored from last good');
  ok(s.speed === 0 && s.slideZ === 0 && s.slideX === 1, 'velocity zeroed, finite kept');
  ok(bad.join(',') === 'x,heading,speed,slideZ', 'repaired fields named: ' + bad);
  ok(sanitizePose({ ...good }, good).length === 0, 'finite pose is a no-op');
}

// __stage boundaries
ok(validTeleport(1, 2, 0) && !validTeleport(NaN, 2, 0)
  && !validTeleport(1, Infinity, 0) && !validTeleport(1, 2, undefined),
  'teleport rejects non-finite');
ok(validVelocityKmh(60) === 60 && validVelocityKmh(NaN) === null
  && validVelocityKmh(Infinity) === null && validVelocityKmh(9999) === 260
  && validVelocityKmh(-999) === -40, 'velocity rejects non-finite, clamps extremes');

// Collider queries: NaN/Infinity/huge return empty, never throw/hang
{
  const reg = new ColliderRegistry();
  reg.register({ id: 'post', shape: { kind: 'circle', r: .3 }, x: 0, z: 0,
    y0: 0, y1: 1, cls: 'hard', material: 'iron',
    visual: { bounds: [-.3, -.3, .3, .3], src: 'test' } });
  ok(reg.query(0, 0, 1).length === 1, 'finite query still finds collider');
  for (const [x, z, r] of [[NaN, 0, 1], [0, NaN, 1], [0, 0, NaN],
      [Infinity, 0, 1], [0, 0, Infinity], [0, 0, -1], [0, 0, 1e9],
      [1e9, 0, 1], [0, -1e9, 1]] as const)
    ok(reg.query(x, z, r).length === 0, `query(${x},${z},${r}) empty, no throw`);
  ok(reg.queryAABB(NaN, 0, 1, 1).length === 0
    && reg.queryAABB(1, 1, -1, -1).length === 0
    && reg.queryAABB(-1e9, -1e9, 1e9, 1e9).length === 0,
    'queryAABB bad/huge bounds empty, no throw');
  ok(reg.deepestContact(NaN, 0, .35) === null
    && reg.deepestContact(0, 0, NaN) === null, 'deepestContact NaN -> null');
  ok(registryContacts(NaN, NaN, .35).length === 0
    && registryContacts(0, 0, Infinity).length === 0,
    'registryContacts NaN -> empty');
  // dynamic update with NaN keeps last good collider, no throw
  const kept = reg.update('post', { x: NaN, z: Infinity });
  ok(kept.x === 0 && reg.get('post')!.x === 0, 'update NaN keeps old collider');
  ok(reg.update('post', { x: 5 }).x === 5, 'finite update still moves collider');
}

// Frame loop: NaN injected mid-run -> throw once, recover, keep going
{
  const logs: string[] = [];
  const guard = new FrameGuard((m) => logs.push(m));
  const reg = new ColliderRegistry();
  const state = { x: 3, z: 4, heading: 0, speed: 5, slideX: 0, slideZ: 0 };
  let lastGood = snapshotPose(state);
  let rendered = 0;
  for (let frame = 0; frame < 30; frame++) {
    if (frame === 10) { state.x = NaN; state.speed = NaN; } // injection
    if (frame === 20) state.z = Infinity;                    // again
    const repaired = sanitizePose(state, lastGood);
    if (repaired.length) state.speed = 0;
    guard.run(() => {
      // the old freeze site: collider query on raw state, then render
      reg.query(state.x, state.z, .35);
      if (!Number.isFinite(state.x + state.z + state.speed))
        throw new Error('poisoned state reached frame body');
      rendered++;
    }, () => { sanitizePose(state, lastGood); });
    if (Number.isFinite(state.x)) lastGood = snapshotPose(state);
  }
  ok(rendered === 30, `all 30 frames rendered despite NaN injection (${rendered})`);
  ok(Number.isFinite(state.x) && Number.isFinite(state.z), 'state finite after recovery');

  // a body that throws for a non-NaN reason: swallowed + recovered,
  // next frames run, logging throttled (not per-frame spam)
  let calls = 0;
  for (let i = 0; i < 130; i++)
    guard.run(() => { calls++; throw new Error('boom'); }, () => {});
  ok(calls === 130 && guard.consecutive === 130, 'throwing body never stops the loop');
  ok(logs.length === 3, `log throttled to first+60th+120th (${logs.length})`);
  ok(guard.run(() => {}, () => {}) && guard.consecutive === 0,
    'success resets consecutive count');
  // recovery itself throwing must not escape
  ok(guard.run(() => { throw new Error('x'); },
    () => { throw new Error('recover boom'); }) === false,
    'throwing recover() is contained');
}

console.log(`finiteGuard.test: ${n} checks ok`);
