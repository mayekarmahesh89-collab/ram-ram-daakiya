// B42 trace tests: node --experimental-strip-types src/world/entities.test.ts
declare const process: any;
import { EntityRegistry, PROFILES, MATERIALS } from './entities.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => { console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++; };
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const person = (r: EntityRegistry, id: string, x = 0, z = 0, extra: object = {}) =>
  r.register({ id, kind: 'person', profile: 'person', material: 'flesh',
    collider: { shape: 'circle', r: .35 }, x, z, ...extra });

// Player-vehicle knock: exact stepPeople numbers (cycle mass 95).
{
  const r = new EntityRegistry(); person(r, 'tau');
  const o = r.react('tau', { type: 'player-vehicle', vx: 0, vz: 10, nx: 0, nz: 1, vehicleMass: 95 });
  chk('player knock vel .55v+1.6n', near(o.vz, 7.1) && near(o.vx, 0), `${o.vx},${o.vz}`);
  chk('player stagger .8+10*.06', o.state === 'stagger' && near(o.stateT, 1.4));
  chk('player shor 8+min(17,10) izzat -3', near(o.shor, 18) && o.izzat === -3);
  const k = Math.min(.25, 75 / (95 + 75));
  chk('cycle vehicle loss mass-ratio', near(o.vehicleDvz, -10 * k), `${o.vehicleDvz}`);
  chk('hitCd blocks re-hit', !r.react('tau',
    { type: 'player-vehicle', vx: 0, vz: 10, nx: 0, nz: 1, vehicleMass: 95 }).applied);
  r.step(1.4); chk('stagger->scold 2.5', r.get('tau')!.state === 'scold' && near(r.get('tau')!.t, 2.5));
  r.step(2.5); chk('scold->idle', r.get('tau')!.state === 'idle');
  const fast = new EntityRegistry(); person(fast, 'a');
  const o2 = fast.react('a', { type: 'player-vehicle', vx: 0, vz: 30, nx: 0, nz: 1, vehicleMass: 5200 });
  chk('knock capped 8, stagger capped 2, shor capped 25',
    near(Math.hypot(o2.vx, o2.vz), 8) && near(o2.stateT, 2) && near(o2.shor, 25));
  chk('truck loss tiny', near(o2.vehicleDvz, -30 * 75 / 5275));
  const slow = new EntityRegistry(); person(slow, 'a');
  chk('spd<.4 gated', !slow.react('a',
    { type: 'player-vehicle', vx: 0, vz: .39, nx: 0, nz: 1, vehicleMass: 95 }).applied);
  chk('talking gated', !slow.react('a',
    { type: 'player-vehicle', vx: 0, vz: 5, nx: 0, nz: 1, vehicleMass: 95, talking: true }).applied);
}
// Traffic knock: closing gate 1.2, shor +8, izzat 0, vehCd separate.
{
  const r = new EntityRegistry(); person(r, 'a');
  const carry = r.react('a', { type: 'traffic-vehicle', vx: 0, vz: 1, nx: 0, nz: 1 });
  chk('slow bumper carry .6, no shor', !carry.applied && near(carry.carryVz!, .6) && carry.shor === 0);
  const o = r.react('a', { type: 'traffic-vehicle', vx: 0, vz: 5, nx: 0, nz: 1, talking: true });
  chk('traffic knock shor8 izzat0 close-dlg', o.applied && o.shor === 8 && o.izzat === 0
    && o.events.some(e => e.type === 'close-dialogue'));
  chk('traffic stagger from closing', near(o.stateT, .8 + 5 * .06));
  chk('vehCd blocks, hitCd untouched', !r.react('a',
    { type: 'traffic-vehicle', vx: 0, vz: 5, nx: 0, nz: 1 }).applied && r.get('a')!.hitCd <= 0);
}
// Hero knock: .7v+1.4n cap 7, shor 6, cd .8.
{
  const r = new EntityRegistry(); person(r, 'hero');
  const o = r.react('hero', { type: 'hero-vehicle', vx: 0, vz: 20, nx: 0, nz: 1 });
  chk('hero knock capped 7 shor6', near(o.vz, 7) && o.shor === 6);
  chk('hero cd blocks', !r.react('hero', { type: 'hero-vehicle', vx: 0, vz: 20, nx: 0, nz: 1 }).applied);
}
// Shove: range 2.6, facing >.2, idle-only anti-farm, 3.4, stagger 1.1, +12/-2.
{
  const r = new EntityRegistry(); person(r, 'a', 0, 2);
  const o = r.react('a', { type: 'shove', heading: 0, fromX: 0, fromZ: 0 });
  chk('shove exact', o.applied && near(o.vz, 3.4) && near(o.stateT, 1.1) && o.shor === 12 && o.izzat === -2);
  const r2 = new EntityRegistry(); person(r2, 'a', 0, -2);
  chk('shove behind gated', !r2.react('a', { type: 'shove', heading: 0, fromX: 0, fromZ: 0 }).applied);
  const r3 = new EntityRegistry(); const e = person(r3, 'a', 0, 2); e.state = 'scold';
  chk('shove non-idle anti-farm', !r3.react('a', { type: 'shove', heading: 0, fromX: 0, fromZ: 0 }).applied);
}
// Horn: startle <6.5 moving, wave >=3.5 cd 9, look 2.2, cast cd 1.2.
{
  const r = new EntityRegistry(); person(r, 'near', 0, 5); person(r, 'far', 0, 10);
  const out = r.hornAll(0, 0, false, 5);
  chk('horn startle dodge .7 +1.6', r.get('near')!.state === 'dodge' && near(r.get('near')!.vz, 1.6));
  chk('horn wave far', r.get('far')!.greetUntil > 0 && near(r.get('far')!.waveCd, 9));
  chk('horn cast cd', r.hornAll(0, 0, false, 5).length === 0 && out.length === 2);
  const r2 = new EntityRegistry(); person(r2, 'a', 0, 5);
  r2.hornAll(0, 0, true, 0);
  chk('horn on foot no startle/wave<3.5..5 waves', r2.get('a')!.state === 'idle');
}
// Approach dodge: <6, >3.5, walker 2.6 / non-walker 1.5, pinned exempt.
{
  const r = new EntityRegistry(); person(r, 'w', 0, 5, { canWalk: true });
  person(r, 's', 3, 4); person(r, 'dadi', -3, 4, { pinned: true });
  chk('approach walker 2.6', near(r.react('w',
    { type: 'approach', fromX: 0, fromZ: 0, onFoot: false, speed: 4 }).vz, 2.6));
  const o = r.react('s', { type: 'approach', fromX: 0, fromZ: 0, onFoot: false, speed: 4 });
  chk('approach non-walker 1.5', near(Math.hypot(o.vx, o.vz), 1.5) && near(o.stateT, .8));
  chk('approach pinned exempt', !r.react('dadi',
    { type: 'approach', fromX: 0, fromZ: 0, onFoot: false, speed: 4 }).applied);
}
// Witness: <=12m + LOS, gasp <=6, look beyond, occluded silent.
{
  const r = new EntityRegistry((x0, _z0, x1) => x0 > 8 && x1 === 0);
  person(r, 'victim'); person(r, 'close', 4, 0); person(r, 'mid', 10, 0); person(r, 'far', 20, 0);
  const o = r.react('victim', { type: 'player-vehicle', vx: 0, vz: 5, nx: 0, nz: 1, vehicleMass: 650 });
  const w = o.events.filter(e => e.type === 'witness');
  chk('witness gasp only (mid occluded, far out)', w.length === 1
    && w[0].type === 'witness' && w[0].reaction === 'gasp', JSON.stringify(w));
}
// New profiles by data only + immovable/scatter/prop/material table.
{
  const r = new EntityRegistry();
  r.register({ id: 'buffalo', kind: 'animal', profile: 'animal-immovable', material: 'flesh',
    collider: { shape: 'circle', r: .9 }, x: 0, z: 0 });
  const o = r.react('buffalo', { type: 'player-vehicle', vx: 0, vz: 8, nx: 0, nz: 1, vehicleMass: 2100 });
  chk('buffalo unmoved, vehicle closing cancelled',
    o.vx === 0 && o.vz === 0 && o.state === 'idle' && o.vehicleDvz < -8, `${o.vehicleDvz}`);
  r.register({ id: 'goat', kind: 'animal', profile: 'animal-scatter', material: 'flesh',
    collider: { shape: 'circle', r: .3 }, x: 5, z: 0 });
  const g = r.react('goat', { type: 'player-vehicle', vx: 5, vz: 0, nx: 1, nz: 0, vehicleMass: 95 });
  chk('goat flees at fleeSpeed', g.state === 'flee' && near(g.vx, PROFILES['animal-scatter'].fleeSpeed));
  r.register({ id: 'fence1', kind: 'prop', profile: 'prop-pushable', material: 'fence',
    collider: { shape: 'box', hw: 1, hd: .1, rot: 0 }, x: 9, z: 0 });
  r.react('fence1', { type: 'player-vehicle', vx: 0, vz: 5, nx: 0, nz: 1, vehicleMass: 650 });
  chk('fence breaks above breakSpeed', r.get('fence1')!.broken === true);
  chk('material table: mud dents, brick stops, hay absorbs, charpai flips',
    MATERIALS.mud.action === 'dent' && MATERIALS.brick.action === 'stop'
    && MATERIALS.hay.action === 'absorb' && MATERIALS.charpai.action === 'flip');
  r.registerProfile({ ...PROFILES.person, id: 'test-only', massKg: 10, shorBase: 99 });
  r.register({ id: 't', kind: 'person', profile: 'test-only', material: 'flesh',
    collider: { shape: 'soft', reason: 'test' }, x: 0, z: 9 });
  chk('data-only profile works', r.react('t',
    { type: 'player-vehicle', vx: 0, vz: 1, nx: 0, nz: 1, vehicleMass: 95 }).shor === 100);
  chk('duplicate id throws', (() => { try { person(r, 't'); return false; } catch { return true; } })());
  r.dispose(); chk('dispose clears', r.list().length === 0);
}
console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
process.exit(fail ? 1 : 0);
