// Drive82 lane06: single-atlas cab glass + RHD seat/door proof.
// Run: node --experimental-strip-types src/world/drive82CabGlass.test.ts
// GLB facts measured by tools/cab-glass-fix.py (dry-run probe);
// this test pins them so a re-exported atlas GLB cannot silently
// seal the seated hero back inside a painted cab.
import * as THREE from 'three';
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
import { SEAT, dressVehicle, cabGlassState, BUS_DOOR } from './seated.ts';
import { ENTRY, entryGate, doorstep } from './entryPath.ts';
declare const process: any;
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};

type Id = 'bus' | 'ptruck' | 'thar' | 'rpickup';
const IDS: Id[] = ['bus', 'ptruck', 'thar', 'rpickup'];
// Body triangle totals before the split (cab-glass-fix probe):
// split must conserve triangles, glass share is the window area.
const BODY_TRIS: Record<Id, number> = {
  bus: 16824, ptruck: 17528, thar: 13628, rpickup: 15754 };
const GLASS_MIN: Record<Id, number> = {
  bus: 1500, ptruck: 150, thar: 0, rpickup: 800 };

function glbJson(id: Id) {
  const buf = readFileSync(new URL(
    `../../public/assets/${id}.glb`, import.meta.url));
  const ln = buf.readUInt32LE(12);
  return { g: JSON.parse(buf.subarray(20, 20 + ln).toString()), size: buf.length };
}

for (const id of IDS) {
  const { g, size } = glbJson(id);
  const mats = g.materials.map((m: any) => m.name);
  const glassMat = g.materials.findIndex((m: any) => m.name === 'glass');
  const bodyNode = g.nodes.find((n: any) => n.name === 'body');
  const bodyPrim = g.meshes[bodyNode.mesh].primitives[0];
  const bodyTris = g.accessors[bodyPrim.indices].count / 3;
  if (id === 'thar') {
    // Open jeep tub, roll cage, no windshield glass in the GLB:
    // hero head/torso sightline-clear from both sides (probe
    // blockers 0), so no glass prim is the CORRECT state.
    chk('thar open cab: no glass prim, body tris conserved',
      glassMat < 0 && bodyTris === BODY_TRIS.thar,
      `mats=${mats} tris=${bodyTris}`);
  } else {
    const glassNode = g.nodes.find((n: any) => n.name === 'cab_glass');
    const glassPrim = glassNode
      ? g.meshes[glassNode.mesh].primitives[0] : null;
    const glassTris = glassPrim
      ? g.accessors[glassPrim.indices].count / 3 : 0;
    chk(`${id} glass material BLEND double-sided`,
      glassMat >= 0 && g.materials[glassMat].alphaMode === 'BLEND'
      && g.materials[glassMat].doubleSided === true);
    chk(`${id} cab_glass prim uses glass material, in scene`,
      !!glassPrim && glassPrim.material === glassMat
      && g.scenes[g.scene ?? 0].nodes.includes(g.nodes.indexOf(glassNode)));
    chk(`${id} split conserves body tris, glass >= ${GLASS_MIN[id]}`,
      bodyTris + glassTris === BODY_TRIS[id] && glassTris >= GLASS_MIN[id],
      `body=${bodyTris} glass=${glassTris} size=${size}`);
    // Glass shares body position attribute: pane sits exactly on
    // the painted window surface, no floating quad.
    chk(`${id} glass prim shares body POSITION accessor`,
      glassPrim.attributes.POSITION === bodyPrim.attributes.POSITION);
  }
  // Every index accessor inside the BIN chunk.
  const binLen = g.buffers[0].byteLength;
  chk(`${id} bufferViews within BIN`, g.bufferViews.every((bv: any) =>
    (bv.byteOffset ?? 0) + bv.byteLength <= binLen));
}

// RHD proof. Game frame (entryPath law): forward +Z, driver -X,
// hero Left +X. GLB nose is -Z with wheel_FR at +X; assets.ts
// rotY(PI) wrap maps GLB +X (driver) to game -X. Seat/grip/pivot/
// entry must all sit on that same -X side or the hero drives
// from the passenger seat / climbs through the wrong door.
for (const id of IDS) {
  const s = SEAT[id], e = ENTRY[id];
  chk(`${id} RHD seat x<0`, s.seat[0] < 0, `seat=${s.seat}`);
  chk(`${id} grip centre on seat x, wheel exists at pivot`,
    Math.abs((s.gripL[0] + s.gripR[0]) / 2 - s.seat[0]) < .01
    && s.wheel === true && (s.wheelR ?? 0) > 0
    && Math.abs(s.pivot[0] - s.seat[0]) < .01,
    `gripC=${(s.gripL[0] + s.gripR[0]) / 2} pivot=${s.pivot}`);
  chk(`${id} entry hand/step on driver -X side`,
    e.hand[0] < 0 && (e.step === null || e.step[0] < 0),
    `hand=${e.hand} step=${e.step}`);
  const d = doorstep(id, -1);
  chk(`${id} driver doorstep clear of body, gate accepts`,
    d.x < -(e.halfWidth + .4) && entryGate(id, d.x, d.z).ok
    && entryGate(id, d.x, d.z).side === -1,
    `doorstep=${d.x},${d.z}`);
  // Passenger side stays enterable (slide across / bus step):
  // Indian bus passenger entry is left/front = game +X, and the
  // hero may board there and slide to the RHD seat.
  const dp = doorstep(id, 1);
  chk(`${id} passenger (+X) entry also gated ok`,
    entryGate(id, dp.x, dp.z).ok && entryGate(id, dp.x, dp.z).side === 1);
}
// Bus/ptruck driver sits ahead of the front axle (cab-over /
// forward-control), thar/rpickup behind it — seat z sanity vs
// measured GLB front wheel centres (game z = -GLB z).
chk('bus seat ahead of front axle', SEAT.bus.seat[2] > 2.89);
chk('ptruck seat ahead of front axle', SEAT.ptruck.seat[2] > 2.09);
chk('thar seat behind front axle', SEAT.thar.seat[2] < 1.22);
chk('rpickup seat behind front axle', SEAT.rpickup.seat[2] < 1.49);

// cabGlassState + dressVehicle clearing on synthetic meshes.
function synth(matName: string) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ name: matName });
  grp.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat));
  return grp;
}
for (const id of IDS) {
  chk(`${id} painted atlas reads painted/open, glass prim reads pane`,
    cabGlassState(synth('Material_0'), id)
      === (id === 'thar' ? 'open' : 'painted')
    && cabGlassState(synth('glass'), id) === 'pane');
}
const grp = synth('glass');
dressVehicle(grp, 'bus');
const cleared = (grp.children[0] as THREE.Mesh)
  .material as THREE.MeshStandardMaterial;
chk('dressVehicle clears cab_glass pane (transparent, opacity<=.20)',
  cleared.transparent && cleared.opacity <= .20 && !cleared.depthWrite,
  `opacity=${cleared.opacity}`);

// Drive83 lane06 + Drive86 lane-bus: bus door (atlas has no painted
// door; SOLID livery leaf + tapered frame both sides at the entry
// sector, no swing). Drive83 frame at x1.258 floated 9-20cm off the
// measured wall (1.145-1.169 lower, tapering to 1.043@y2.25) as a
// transparent-inside wireframe over the front wheel.
{
  const before = grp.children.length;
  dressVehicle(grp, 'bus'); // idempotent: panel added once, above
  const panels = grp.children.filter(c => c.name === 'bus_door_panel');
  chk('bus door panel added once (idempotent dressVehicle)',
    panels.length === 1 && grp.children.length === before,
    `panels=${panels.length}`);
  // Drive97 NAMED REBASE: leaf geometry moved into hinge
  // groups; bbox/vert assertions read all door meshes in
  // world space. Intent unchanged (leaf hugs wall, sector).
  const bb = new THREE.Box3();
  let doorVerts = 0;
  grp.updateMatrixWorld(true);
  grp.traverse(o => {
    const m = o as THREE.Mesh;
    if (m.isMesh && /^bus_door_(panel|leaf_)/.test(m.name)) {
      m.geometry.computeBoundingBox();
      bb.union(m.geometry.boundingBox!.clone()
        .applyMatrix4(m.matrixWorld));
      doorVerts += m.geometry.attributes.position.count;
    }
  });
  const geo = (panels[0] as THREE.Mesh).geometry;
  // Tread/handle reach |x|1.29; the leaf face itself must hug the
  // wall (outer 1.187, <=2cm proud), never the old 1.268 float.
  chk('bus door both sides, tread proud, leaf hugs wall',
    bb.min.x < -1.24 && bb.max.x > 1.28 // measured -1.255..1.290 Drive125
    && BUS_DOOR.xPanel + .015 < 1.20 && BUS_DOOR.xHead < 1.09,
    `x ${bb.min.x.toFixed(3)}..${bb.max.x.toFixed(3)}`);
  const mat = (panels[0] as THREE.Mesh)
    .material as THREE.MeshStandardMaterial;
  const cols = geo.attributes.color;
  chk('bus door solid opaque vertex-coloured livery (not wireframe)',
    !!cols && mat.vertexColors && !mat.transparent && mat.opacity === 1
    && doorVerts > 500,
    `verts=${doorVerts}`);
  chk('bus door panel spans entry sector (doorZ/step inside)',
    bb.min.z <= ENTRY.bus.doorZ && bb.max.z >= ENTRY.bus.doorZ
    && bb.min.y < ENTRY.bus.step![1] && bb.max.y > 2.1
    && Math.abs(bb.min.z - (BUS_DOOR.zRear - .0225)) < .02
    && Math.abs(bb.max.z - (BUS_DOOR.zFront + .0225)) < .02,
    `y ${bb.min.y.toFixed(2)}..${bb.max.y.toFixed(2)} `
    + `z ${bb.min.z.toFixed(2)}..${bb.max.z.toFixed(2)}`);
  chk('bus door panel no shadow, glass still pane',
    !(panels[0] as THREE.Mesh).castShadow
    && cabGlassState(grp, 'bus') === 'pane');
  const other = synth('glass');
  dressVehicle(other, 'ptruck');
  chk('no door panel on ptruck (bus-only fix)',
    !other.children.some(c => c.name === 'bus_door_panel'));
}

console.log(fail ? `FAILURES ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
