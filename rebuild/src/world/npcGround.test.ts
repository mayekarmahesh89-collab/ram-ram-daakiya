// Drive177 W1 pins: NPC ground factor table, dodge floor, slope cap,
// target rejection, stuck wall sim, sidestep landing check.
// Run: node --experimental-strip-types src/world/npcGround.test.ts
declare const process: any;
import { npcGroundFactor, npcDodgeCap, npcSlopePose, npcTargetOk,
  npcStuckInit, npcStuckStep, npcSidestepOk,
  NPC_DODGE_GROUND_FLOOR } from './npcGround.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const near = (a: number, b: number, e = 1e-9) => Math.abs(a - b) <= e;

// Factor table (drive172 W1 numbers, verbatim)
chk('pucca 1', near(npcGroundFactor('pucca', 0, 0), 1));
chk('patri .95', near(npcGroundFactor('patri', 0, 0), .95));
chk('bund .85', near(npcGroundFactor('bund', 0, 0), .85));
chk('crop .72', near(npcGroundFactor('crop', 0, 0), .72));
chk('grass .92', near(npcGroundFactor('grass', 0, 0), .92));
chk('sand .8', near(npcGroundFactor('sand', 0, 0), .8));
chk('mud .6', near(npcGroundFactor('mud', 0, 0), .6));
chk('ford dry .8', near(npcGroundFactor('ford', 0, 0), .8));
chk('loaded crop x.92', near(npcGroundFactor('crop', 0, 0, true), .72 * .92));
chk('loaded pucca no penalty', near(npcGroundFactor('pucca', 0, 0, true), 1));
// Water reuses hero wadeFactor: ankle .12->.85, knee .45->.55,
// canal depth .65 -> between .55 and .35, johad 1.0 -> .22
chk('ankle .85', near(npcGroundFactor('water', .12, 0), .6)); // min(.6,.85)
chk('ford knee .55', near(npcGroundFactor('ford', .45, 0), .55));
const canal = npcGroundFactor('water', .65, 0);
chk('canal .65m crawl band', canal > .35 && canal < .55, `${canal}`);
chk('johad 1m .22', near(npcGroundFactor('johad', 1.0, 0), .22));
chk('flooded mud silt .6', near(npcGroundFactor('mud', .08, .08), .6));
chk('never a wall', npcGroundFactor('water', 3, 0) >= .12);

// Dodge floor: safety case
chk('dodge floor const', NPC_DODGE_GROUND_FLOOR === .55);
chk('dodge in johad floored', near(npcDodgeCap(1.7, .22), 1.7 * .55));
chk('dodge in crop unfloored', near(npcDodgeCap(1.7, .72), 1.7 * .72));
chk('dodge on pucca full', near(npcDodgeCap(1.7, 1), 1.7));

// Slope pose: flat, bank, cap, furrow feetY
const flat = npcSlopePose(() => 2, 0, 0, 0);
chk('flat zero', flat.pitch === 0 && flat.roll === 0 && flat.feetY === 2);
const bank = npcSlopePose((x, z) => z * .59, 0, 0, 0); // canal inner slope
chk('bank pitch capped', near(bank.pitch, -.16), `${bank.pitch}`);
const gentle = npcSlopePose((x, z) => z * .1, 0, 0, 0);
chk('gentle pitch sign', gentle.pitch < 0 && gentle.pitch > -.16);
const furrow = npcSlopePose((x, z) => Math.abs(z) > .2 ? .15 : 0, 0, 0, 0);
chk('furrow feetY steps over', near(furrow.feetY, .15));

// Target validation
const S = { obbDist: (x: number) => x, waterDepth: () => 0,
  kind: () => 'grass' as const };
chk('target in OBB rejected', !npcTargetOk(.3, 0, S));
chk('target clear ok', npcTargetOk(2, 0, S));
chk('deep water rejected', !npcTargetOk(2, 0,
  { ...S, waterDepth: () => .65 }));
chk('johad surface rejected', !npcTargetOk(2, 0,
  { ...S, kind: () => 'johad' as const }));
chk('ford shallow ok', npcTargetOk(2, 0,
  { ...S, waterDepth: () => .2, kind: () => 'ford' as const }));

// Stuck wall sim: commanded .9, actual 0 (wall) -> detour at 1.2 s,
// lateral waypoint, clears on arrival; no detour while moving.
{
  const st = npcStuckInit(); let det = null; let t = 0;
  for (let i = 0; i < 200 && !det; i++) {
    t += 1 / 60;
    det = npcStuckStep(st, 1 / 60, 0, 0, 0, 10, .9, 0, 0);
  }
  chk('stuck detour fires ~1.2s', !!det && t > 1.15 && t < 1.3, `${t}`);
  chk('detour is lateral', !!det && Math.abs(det.tx) > 2 && Math.abs(det.tz) < .01);
  const st2 = npcStuckInit(); let det2 = null;
  for (let i = 0; i < 600; i++)
    det2 = npcStuckStep(st2, 1 / 60, 0, 0, 0, 10, .9, .85, 0) ?? det2;
  chk('no detour while moving', det2 === null);
  const st3 = npcStuckInit(); let det3 = null;
  for (let i = 0; i < 600; i++)
    det3 = npcStuckStep(st3, 1 / 60, 0, 0, 0, 10, .1, 0, 0) ?? det3;
  chk('no detour when barely commanded', det3 === null);
}

// Sidestep landing: canal side unsafe, patri side safe
const dry = { obbDist: () => 5, waterDepth: () => 0 };
const canalSide = { obbDist: () => 5,
  waterDepth: (x: number) => x > 1 ? .65 : 0 };
chk('sidestep dry ok', npcSidestepOk(0, 0, 1.6, 0, dry));
chk('sidestep into canal rejected', !npcSidestepOk(0, 0, 1.6, 0, canalSide));
chk('sidestep away from canal ok', npcSidestepOk(0, 0, -1.6, 0, canalSide));
chk('sidestep into wall rejected', !npcSidestepOk(0, 0, 1.6, 0,
  { obbDist: () => .1, waterDepth: () => 0 }));

console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
