// Drive28 B56 scripted trace (L9 B2 accept, headless half):
// each new source fires once per cooldown, honk farming = 0,
// refusal -> Seth chai -> delivery completable, Shor 0->refusal->0
// in <=90s of good behaviour. Run:
//   node --experimental-strip-types src/sim/reputation.test.ts
declare const process: any;
import { ShorTracker, hudShor, CHAUPAL, SHOR_REFUSAL, SHOR_DECAY, type RepFrame } from './reputation.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => { console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++; };
const frame = (o: Partial<RepFrame> = {}): RepFrame => ({
  onFoot: false, vehicleId: 'pickup', kmh: 0, speed: 0, throttle: 0,
  rpmFrac: 0, x: 60, z: -60, screech: 0, nearestNpcDist: 99,
  nearestNpcName: 'Tau Ramphal', nearMiss: null, push: null, ...o });
const run = (t: ShorTracker, f: RepFrame, now: number, secs: number) => {
  const evs: any[] = [];
  for (let s = 0; s < secs; s += 1 / 60) evs.push(...t.update(1 / 60, now + s, f));
  return evs;
};

// --- honk: elder close = Shor, repeat <9s = 0, polite = wave Izzat ---
{
  const t = new ShorTracker();
  const e1 = t.honk(0, { npc: 'Dadi Phoolwati', dist: 4, elder: true, idle: true, kmh: 0, shor: 0, vehicleId: 'pickup' });
  chk('honk elder <=6.5m +7', e1?.shor === 7, JSON.stringify(e1));
  chk('honk repeat same NPC <9s = 0', t.honk(5, { npc: 'Dadi Phoolwati', dist: 4, elder: true, idle: true, kmh: 0, shor: 7, vehicleId: 'pickup' }) === null);
  chk('honk same NPC after 9s fires', t.honk(9.5, { npc: 'Dadi Phoolwati', dist: 4, elder: true, idle: true, kmh: 0, shor: 7, vehicleId: 'pickup' })?.shor === 7);
  chk('cycle bell near elder = no Shor', (t.honk(30, { npc: 'Tau Ramphal', dist: 4, elder: true, idle: true, kmh: 0, shor: 0, vehicleId: 'cycle' })?.shor ?? 0) === 0);
  const w = new ShorTracker().honk(0, { npc: 'Sunita', dist: 10, elder: false, idle: true, kmh: 0, shor: 5, vehicleId: 'pickup' });
  chk('polite honk wave-back Izzat +1', w?.izzat === 1 && w?.shor === 0, JSON.stringify(w));
  chk('wave-back blocked at high Shor', new ShorTracker().honk(0, { npc: 'Sunita', dist: 10, elder: false, idle: true, kmh: 0, shor: 60, vehicleId: 'pickup' }) === null);
}

// --- continuous sources, each once per cooldown ---
{
  const t = new ShorTracker();
  const rev = frame({ throttle: 1, rpmFrac: .9, speed: 0, nearestNpcDist: 6 });
  chk('rev blip 0.5s = 0', run(t, rev, 0, .5).length === 0);
  const r1 = run(t, rev, 1, 2);
  chk('rev sustained near NPC +6 once', r1.length === 1 && r1[0].shor === 6, JSON.stringify(r1));
  chk('rev cooldown 12s', run(t, rev, 4, 2).length === 0);
  chk('rev far from NPCs = 0', run(new ShorTracker(), frame({ throttle: 1, rpmFrac: .9, nearestNpcDist: 30 }), 0, 2).length === 0);

  const drift = frame({ screech: .8, kmh: 35, speed: 9.7, x: CHAUPAL.x + 5, z: CHAUPAL.z });
  const d1 = run(t, drift, 20, 1);
  chk('drift near chaupal +6, cause names chaupal', d1.length === 1 && /chaupal/.test(d1[0].cause), JSON.stringify(d1));
  chk('drift cooldown 10s', run(t, drift, 22, 1).length === 0);
  chk('drift far from village = 0', run(new ShorTracker(), frame({ screech: .8, kmh: 35, speed: 9.7 }), 0, 1).length === 0);

  const fast = frame({ kmh: 52, speed: 14.4, x: CHAUPAL.x, z: CHAUPAL.z + 8 });
  const f1 = run(t, fast, 40, 1);
  chk('speed >40 past chaupal +5 once', f1.length === 1 && f1[0].shor === 5, JSON.stringify(f1));
  chk('speed 39 past chaupal = 0', run(new ShorTracker(), frame({ kmh: 39, speed: 10.8, x: CHAUPAL.x, z: CHAUPAL.z }), 0, 1).length === 0);

  const nm = frame({ kmh: 34, speed: 9.4, nearMiss: { npc: 'Sunita', clearance: .7 } });
  const n1 = run(t, nm, 60, .5);
  chk('near-miss <1.2m >25km/h +8', n1.length === 1 && n1[0].shor === 8, JSON.stringify(n1));
  chk('near-miss cooldown per NPC', run(t, nm, 62, .5).length === 0);
  chk('near-miss slow = 0', run(new ShorTracker(), frame({ kmh: 20, speed: 5.5, nearMiss: { npc: 'Sunita', clearance: .7 } }), 0, .5).length === 0);
  chk('contact clearance ~0 = no double-count', run(new ShorTracker(), frame({ kmh: 34, speed: 9.4, nearMiss: { npc: 'Sunita', clearance: 0 } }), 0, .5).length === 0);

  const push = frame({ onFoot: true, push: { key: 'traffic:1', label: 'band auto' } });
  chk('push tap 1s = 0', run(t, push, 80, 1).length === 0);
  const p1 = run(t, push, 82, 2);
  chk('push-help held 1.5s Izzat +2 with key', p1.length === 1 && p1[0].izzat === 2 && p1[0].key === 'traffic:1', JSON.stringify(p1));
  chk('push-help anti-farm 90s', run(t, push, 86, 2).length === 0);
}

// --- memory: refusal names cause, gossip bands, HUD legibility ---
{
  const t = new ShorTracker();
  t.note('gaadi chheen li', 0, 25);
  chk('refusal names recent cause', t.refusalCause(30) === 'gaadi chheen li');
  chk('stale cause falls back', /shor macha/.test(t.refusalCause(999)));
  chk('gossip 24/25/50', t.gossip(24) === null && /Chaupal/.test(t.gossip(25)!) && /Poora gaon/.test(t.gossip(50)!));
  chk('hudShor hidden <2', hudShor(0) === '');
  chk('hudShor under threshold', hudShor(38) === 'Shor 38 · 45 par parcel band', hudShor(38));
  chk('hudShor over threshold + wait', hudShor(52) === 'Shor 52 · parcel band (5s)', hudShor(52));
}

// --- full loop: 0 -> refusal -> chai -> delivery -> 0, <=90s ---
{
  const t = new ShorTracker();
  let shor = 0, now = 0;
  const apply = (evs: any[]) => { for (const e of evs) shor = Math.min(100, shor + e.shor); };
  apply(run(t, frame({ throttle: 1, rpmFrac: .9, nearestNpcDist: 6 }), now, 1)); now += 1;      // rev +6
  const h = t.honk(now, { npc: 'Dadi Phoolwati', dist: 4, elder: true, idle: true, kmh: 0, shor, vehicleId: 'pickup' });
  if (h) shor += h.shor; now += 2;                                                                  // honk +7
  apply(run(t, frame({ screech: .8, kmh: 35, speed: 9.7, x: CHAUPAL.x + 5, z: CHAUPAL.z }), now, .5)); now += 1; // drift +6
  apply(run(t, frame({ kmh: 52, speed: 14.4, x: CHAUPAL.x, z: CHAUPAL.z + 8 }), now, .5)); now += 1;              // speed +5
  apply(run(t, frame({ kmh: 34, speed: 9.4, nearMiss: { npc: 'Sunita', clearance: .7 } }), now, .5)); now += 1;   // near-miss +8
  t.note('gaadi chheen li', now, 25); shor = Math.min(100, shor + 25);                              // hijack (existing)
  console.log('  loop: shor at refusal =', shor, 't =', now.toFixed(1) + 's, cause =', t.refusalCause(now));
  chk('loop reaches refusal >45', shor > SHOR_REFUSAL, 'shor=' + shor);
  shor = Math.max(0, shor - 35); now += 6;                                                          // Seth chai (existing valve)
  chk('chai -35 un-refuses (delivery completable)', shor <= SHOR_REFUSAL, 'shor=' + shor);
  const decaySecs = shor / SHOR_DECAY; now += decaySecs; shor = 0;                                  // good behaviour
  console.log('  loop: back to 0 at t =', now.toFixed(1) + 's (decay', decaySecs.toFixed(1) + 's)');
  chk('0->refusal->0 within 90s', now <= 90, 't=' + now.toFixed(1));
}

console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
process.exit(fail ? 1 : 0);
