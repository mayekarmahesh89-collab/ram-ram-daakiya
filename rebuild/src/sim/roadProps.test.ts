import { makeCone, knockCone, stepCone, makeProp, knockProp, stepProp } from './roadProps.ts';
let fail = 0; const chk = (n: string, ok: boolean, d = '') => { console.log(ok ? 'ok' : 'FAIL', n, d); if (!ok) fail++; };
// truck at 15 m/s: cone flies, tips, slides to rest metres away
const c = makeCone('cone-0:cone', 0, 0); knockCone(c, 0, 15);
chk('cone takes velocity capped', Math.hypot(c.vx, c.vz) <= 12.01 && c.vz > 10);
for (let i = 0; i < 600; i++) stepCone(c, 1 / 60);
chk('cone travelled >8m', c.z > 8); chk('cone tipped over', c.tip === 1);
chk('cone at rest', c.vx === 0 && c.vz === 0);
// hero walk nudge: small push, no teleport
const w = makeCone('cone-1:cone', 5, 5); knockCone(w, 1.4, 0);
for (let i = 0; i < 120; i++) stepCone(w, 1 / 60);
chk('walk nudge moves <1m', w.x - 5 > .05 && w.x - 5 < 1);
// stationary actor does nothing; reset after 25s rest
const s = makeCone('cone-2:cone', 0, 0); knockCone(s, 0, 0);
chk('no phantom knock', s.vx === 0 && s.tip === 0);
knockCone(s, 5, 0); for (let i = 0; i < 60 * 40; i++) stepCone(s, 1 / 60);
chk('cone reset home upright', s.x === 0 && s.tip === 0);
// Drive62 lane04: crates/sacks/charpai knockable, mass by profile.
// Truck 15 m/s into a crate: half speed, tips, tumbles metres, resets.
const cr = makeProp('crate', 'crate@0,0:crate', 0, 0);
chk('home prop not dirty', stepProp(cr, 1 / 60, 0) === false);
knockProp(cr, 0, 15);
chk('crate takes half truck speed', Math.abs(cr.vz - 7.5) < .01);
for (let i = 0; i < 600; i++) stepProp(cr, 1 / 60, 0);
chk('crate travelled 3-8m', cr.z > 3 && cr.z < 8);
chk('crate tipped', cr.tip === 1);
for (let i = 0; i < 60 * 30; i++) stepProp(cr, 1 / 60, 0);
chk('crate reset home upright', cr.z === 0 && cr.tip === 0);
// Slow bulldoze: keep-up floor, slides upright, no tip.
const cb = makeProp('crate', 'crate@1,0:crate', 0, 0); knockProp(cb, 1.5, 0);
chk('bulldozed crate keeps up', cb.vx > 1.4);
for (let i = 0; i < 300; i++) stepProp(cb, 1 / 60, 0);
chk('bulldozed crate upright, <1m', cb.tip === 0 && cb.x > .05 && cb.x < 1);
// Grain sacks: truck hit barely moves them, slump not tip.
const sk = makeProp('sacks', 'sacks@0,0:sacks', 0, 0); knockProp(sk, 0, 15);
chk('sacks take little speed', sk.vz > 3.5 && sk.vz < 4.5);
for (let i = 0; i < 600; i++) stepProp(sk, 1 / 60, 0);
chk('sacks travelled <1.6m', sk.z > .5 && sk.z < 1.6);
chk('sacks slump, no tip-over', sk.tip <= .12);
// Hero shoves sacks at walk speed (sustained contact re-knock).
const sh = makeProp('sacks', 'sacks@1,0:sacks', 0, 0);
for (let i = 0; i < 120; i++) { knockProp(sh, 1.4, 0, { shove: true }); stepProp(sh, 1 / 60, 0); }
chk('hero shove carries sacks ~2.7m', sh.x > 2.2 && sh.x < 3.2);
const shX = sh.x;
for (let i = 0; i < 300; i++) stepProp(sh, 1 / 60, 0);
chk('released sacks stop short', sh.x - shX < .3);
// Charpai off a scooter: slides and flips, drags to rest.
const ch = makeProp('charpai', 'charpai@0,0:bed', 0, 0); knockProp(ch, 8, 0);
chk('charpai takes scooter speed fraction', Math.abs(ch.vx - 3.6) < .01);
for (let i = 0; i < 600; i++) stepProp(ch, 1 / 60, 0);
chk('charpai flipped, travelled 1-2.5m', ch.tip === 1 && ch.x > 1 && ch.x < 2.5);
// Off-centre bumper clip deflects sideways (actor centre given).
const df = makeProp('crate', 'crate@2,0:crate', 0, 0);
knockProp(df, 10, 0, { ax: -2, az: .8 });
chk('off-centre hit deflects aside', df.vz < -1 && df.vx > 3);
// Stacked crate: support gone (groundY 0) = falls; supported stays.
const st = makeProp('crate', 'crate@3,0:crate', 0, 0, { homeY: .64 });
for (let i = 0; i < 120; i++) stepProp(st, 1 / 60, .64);
chk('stacked crate stays stacked', st.y === .64);
for (let i = 0; i < 120; i++) stepProp(st, 1 / 60, 0);
chk('unsupported crate falls to ground', st.y === 0 && st.vy === 0);
// Seat charpai resets sooner (12s) so seat anchors realign.
const seat = makeProp('charpai', 'charpai-dadi@-11,54:bed', 0, 0, { resetT: 12 });
knockProp(seat, 6, 0);
for (let i = 0; i < 60 * 14; i++) stepProp(seat, 1 / 60, 0);
chk('seat charpai home within ~13s', seat.x === 0 && seat.tip === 0);
// Drive64 lane18: dakghar parcels/mailbags knockable, never walls.
const pa = makeProp('parcels', 'dakghar-forecourt:parcels', 0, 0);
knockProp(pa, 0, 8); // scooter-speed hit
chk('parcels take scooter fraction', Math.abs(pa.vz - 4.4) < .01);
for (let i = 0; i < 600; i++) stepProp(pa, 1 / 60, 0);
chk('parcels scattered/tipped 1.5-4m', pa.tip === 1 && pa.z > 1.5 && pa.z < 4);
const mb = makeProp('mailbags', 'dakghar-forecourt:mail-bags', 0, 0);
knockProp(mb, 10, 0);
chk('mailbags take less than parcels', mb.vx > 3 && mb.vx < 4);
for (let i = 0; i < 600; i++) stepProp(mb, 1 / 60, 0);
chk('mailbags slump-roll <1.5m', mb.tip <= .35 && mb.x > .4 && mb.x < 1.5);
const mbShove = makeProp('mailbags', 'dakghar-forecourt:mail-bags', 0, 0);
for (let i = 0; i < 120; i++) { knockProp(mbShove, 1.4, 0, { shove: true }); stepProp(mbShove, 1 / 60, 0); }
chk('hero shove carries mailbags', mbShove.x > 2.2 && mbShove.x < 3.2);
// Drive80 laneG: partial tip rights itself (was frozen lean till
// reset), centre hit barely spins vs bumper clip, tipped cone
// digs in instead of puck-sliding 20m. Slump kinds keep slump.
{
  const lean = makeProp('crate', 'crate@9,0:crate', 0, 0);
  knockProp(lean, 2.3, 0);
  for (let i = 0; i < 300; i++) stepProp(lean, 1 / 60, 0);
  chk('laneG clipped crate rights itself, no frozen lean',
    lean.tip === 0 && lean.x > .3 && lean.x < 1,
    `tip=${lean.tip} x=${lean.x.toFixed(2)}`);
  const leanCh = makeProp('charpai', 'charpai@9,0:bed', 0, 0);
  knockProp(leanCh, 2.0, 0);
  for (let i = 0; i < 300; i++) stepProp(leanCh, 1 / 60, 0);
  chk('laneG clipped charpai rights itself', leanCh.tip === 0,
    `tip=${leanCh.tip}`);
  const centre = makeProp('crate', 'crate@8,0:crate', 0, 0);
  knockProp(centre, 10, 0, { ax: -2, az: 0 });
  const clip = makeProp('crate', 'crate@7,0:crate', 0, 0);
  knockProp(clip, 10, 0, { ax: -2, az: .8 });
  chk('laneG centre hit spins << bumper clip',
    Math.abs(centre.spin) < Math.abs(clip.spin) * .4
    && Math.abs(clip.spin) > .6,
    `centre=${centre.spin.toFixed(3)} clip=${clip.spin.toFixed(3)}`);
  const puck = makeCone('cone-9:cone', 0, 0); knockCone(puck, 0, 15);
  for (let i = 0; i < 600; i++) stepCone(puck, 1 / 60);
  chk('laneG tipped cone digs in (8m pin kept, <16m)',
    puck.z > 8 && puck.z < 16 && puck.tip === 1,
    `z=${puck.z.toFixed(2)} tip=${puck.tip}`);
  const slump = makeProp('sacks', 'sacks@9,0:sacks', 0, 0);
  knockProp(slump, 0, 15);
  for (let i = 0; i < 300; i++) stepProp(slump, 1 / 60, 0);
  chk('laneG sacks keep settled slump', slump.tip > .02 && slump.tip <= .12,
    `tip=${slump.tip.toFixed(3)}`);
}
if (fail) throw new Error('roadProps FAIL'); console.log('roadProps ALL PASS');
