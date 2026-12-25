#!/usr/bin/env python3
"""Drive96 TUK-HANDLEBAR: author steering assembly into auto.glb.

Verified 2026-12-24 (drive95/lane-tuk-plan gate 1): the Sketchfab tuk-tuk
body has NO handlebar -- cockpit bar zone (|x|<.35, y .75-1.05,
z -.65..-.35 GLB) holds 3 tris (cowl edge); seat cushion top y~.69
z -.39..-.13, dash/windshield base z~-.85. So the plan's fallback applies:
delete nothing, author bar+column+grips as `steering_assembly` under a
`steering` column node (assets.ts Drive24 contract: pivot child,
pivot.rotation.y = steerRad; seated.ts steerPoint rotates hands about
SEAT.auto pivot/pivotAxis -- both MUST be the same line).

Column axis: through front axle (0,.20,-1.04) GLB, raked 25deg toward
driver: A=(0,cos25,sin25)=(.9063,.4226) in (y,z). Game mapping rotY(pi):
SEAT.auto pivot [0,.20,1.04], pivotAxis [0,.9063,-.4226], steerRatio 1
(direct column; old 1.6 swung grips through the windshield -- measured
glass-plane clearance -99mm at full lock, +20mm at ratio 1 with the bar
centre below).
Bar centre GLB (0,.99,-.595) -> game grips (+/-.245,.99,.595).
Grip tube r=.020 matches seated.ts palmSurfaceGap tubeR for auto.

Surgical GLB edit: appends one mesh/material/nodes + plain (non-meshopt)
bufferViews to the integrated meshopt GLB. Body/wheel geometry, atlas,
credits extras untouched except modifications text appended.
Idempotent: refuses if `steering` node already present.
Usage: tuk-handlebar.py [path/to/auto.glb]
"""
import json, math, struct, sys
import numpy as np

PATH = sys.argv[1] if len(sys.argv) > 1 else "public/assets/auto.glb"
RAKE = math.radians(25)
PIVOT = np.array([0.0, 0.20, -1.04])                 # GLB, front axle
AXIS = np.array([0.0, math.cos(RAKE), math.sin(RAKE)])
BAR_C = np.array([0.0, 0.99, -0.595])                # GLB bar centre
GRIP_X, GRIP_R = 0.245, 0.020

verts, norms, cols, idx = [], [], [], []
STEEL = (0.62, 0.60, 0.56)   # COLOR_0 multipliers on base factor
RUBBER = (0.16, 0.15, 0.14)
DARK = (0.30, 0.28, 0.25)    # shroud / clamp / pod
PODFACE = (0.75, 0.72, 0.62)

def _basis(d):
    d = d / np.linalg.norm(d)
    a = np.array([1.0, 0, 0]) if abs(d[0]) < 0.9 else np.array([0.0, 1, 0])
    u = np.cross(d, a); u /= np.linalg.norm(u)
    return d, u, np.cross(d, u)

def tube(p0, p1, r0, r1=None, col=STEEL, seg=12, cap0=True, cap1=True):
    r1 = r0 if r1 is None else r1
    p0, p1 = np.array(p0, float), np.array(p1, float)
    d, u, v = _basis(p1 - p0)
    base = len(verts)
    for p, r in ((p0, r0), (p1, r1)):
        for i in range(seg):
            t = 2 * math.pi * i / seg
            n = math.cos(t) * u + math.sin(t) * v
            verts.append(p + r * n); norms.append(n); cols.append(col)
    for i in range(seg):
        a, b = base + i, base + (i + 1) % seg
        idx.extend([(a, b, b + seg), (a, b + seg, a + seg)])
    for p, r, flip, cap in ((p0, r0, True, cap0), (p1, r1, False, cap1)):
        if not cap: continue
        c = len(verts); verts.append(p); norms.append(-d if flip else d); cols.append(col)
        ring = base if flip else base + seg
        for i in range(seg):
            a, b = ring + i, ring + (i + 1) % seg
            idx.append((c, b, a) if flip else (c, a, b))

def sphere(c, r, col=DARK, seg=12, rings=8, squash=(1, 1, 1)):
    c = np.array(c, float); base = len(verts)
    for j in range(rings + 1):
        ph = math.pi * j / rings
        for i in range(seg):
            th = 2 * math.pi * i / seg
            n = np.array([math.sin(ph) * math.cos(th), math.cos(ph),
                          math.sin(ph) * math.sin(th)])
            verts.append(c + r * n * np.array(squash)); norms.append(n); cols.append(col)
    for j in range(rings):
        for i in range(seg):
            a = base + j * seg + i; b = base + j * seg + (i + 1) % seg
            idx.extend([(a, b, b + seg), (a, b + seg, a + seg)])

def box(c, half, col=DARK, tilt_x=0.0):
    c = np.array(c, float); hx, hy, hz = half
    rot = np.array([[1, 0, 0], [0, math.cos(tilt_x), -math.sin(tilt_x)],
                    [0, math.sin(tilt_x), math.cos(tilt_x)]])
    faces = [((1,0,0),[(1,-1,-1),(1,1,-1),(1,1,1),(1,-1,1)]),
             ((-1,0,0),[(-1,-1,1),(-1,1,1),(-1,1,-1),(-1,-1,-1)]),
             ((0,1,0),[(-1,1,-1),(1,1,-1),(1,1,1),(-1,1,1)]),
             ((0,-1,0),[(-1,-1,1),(1,-1,1),(1,-1,-1),(-1,-1,-1)]),
             ((0,0,1),[(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]),
             ((0,0,-1),[(1,-1,-1),(-1,-1,-1),(-1,1,-1),(1,1,-1)])]
    for n, quad in faces:
        base = len(verts)
        for q in quad:
            verts.append(c + rot @ (np.array(q) * [hx, hy, hz]))
            norms.append(rot @ np.array(n, float)); cols.append(col)
        idx.extend([(base, base + 1, base + 2), (base, base + 2, base + 3)])

def axis_pt(t): return PIVOT + t * AXIS

# Column (on-axis: rotation-invariant) + coaxial shroud frustum swallowing
# the dash intersection; shroud is a surface of revolution about AXIS so
# steering rotation cannot move it (fixed-body look, one draw).
tube(axis_pt(0.28), axis_pt(0.90), 0.021, col=STEEL)
tube(axis_pt(0.50), axis_pt(0.76), 0.055, 0.038, col=DARK, cap0=False)
tube(axis_pt(0.76), axis_pt(0.785), 0.038, 0.024, col=DARK, cap0=False)  # shroud lip at dash emergence
# Clamp at column top + swept riser arm to bar centre.
clamp = axis_pt(0.885)
sphere(clamp, 0.036, col=DARK, squash=(1.25, 0.85, 1.0))
tube(clamp, BAR_C, 0.017, col=STEEL)
for s in (-1, 1):  # twin brace arms clamp -> bar, triangulates the riser
    tube(clamp + [s * 0.028, -0.01, 0], BAR_C + [s * 0.075, 0, 0], 0.009, col=STEEL)
# Bar tube + grips (grip centres = SEAT.auto grips, mirrored x) + ridges.
tube(BAR_C + [-0.305, 0, 0], BAR_C + [0.305, 0, 0], 0.016, col=STEEL)
for s in (-1, 1):
    g0, g1 = BAR_C + [s * 0.185, 0, 0], BAR_C + [s * 0.300, 0, 0]
    tube(g0, g1, GRIP_R, col=RUBBER, seg=14)
    for k in range(4):  # grip ridges
        x = s * (0.205 + 0.024 * k)
        tube(BAR_C + [x - 0.003, 0, 0], BAR_C + [x + 0.003, 0, 0],
             GRIP_R + 0.0018, col=RUBBER, seg=14, cap0=False, cap1=False)
    sphere(BAR_C + [s * 0.302, 0, 0], 0.021, col=DARK, squash=(0.55, 1, 1))  # bar end
    # Lever blade under grip, angled down-forward (clear of palm tube).
    box(BAR_C + [s * 0.235, -0.038, -0.018], (0.055, 0.004, 0.011),
        col=STEEL, tilt_x=0.5)
    tube(BAR_C + [s * 0.185, -0.012, -0.006], BAR_C + [s * 0.185, -0.034, -0.016],
         0.008, col=DARK)  # lever perch
# Speedo pod on bar centre, face tilted up toward driver (+z GLB).
box(BAR_C + [0, 0.012, -0.004], (0.058, 0.038, 0.026), col=DARK, tilt_x=-0.42)
box(BAR_C + [0, 0.030, 0.014], (0.046, 0.028, 0.004), col=PODFACE, tilt_x=-0.42)

# Bake into steering-local space (origin PIVOT, +Y along AXIS via
# rotX(+rake)); node children then carry identity/local transforms and
# assets.ts attach() preserves world placement at rest.
_R = np.array([[1, 0, 0], [0, math.cos(RAKE), -math.sin(RAKE)],
               [0, math.sin(RAKE), math.cos(RAKE)]])  # local -> GLB world
assert np.allclose(_R @ [0, 1, 0], AXIS)
pos_w = np.array(verts, float)
pos = ((pos_w - PIVOT) @ _R).astype(np.float32)      # world -> local
nor = (np.array(norms, float) @ _R).astype(np.float32)
grip_local = {s: ((np.array([s * GRIP_X, BAR_C[1], BAR_C[2]]) - PIVOT) @ _R)
              for s in (-1, 1)}
assert np.allclose(PIVOT + _R @ grip_local[-1], [-GRIP_X, BAR_C[1], BAR_C[2]])
col = np.array(cols, np.float32); ind = np.array(idx, np.uint32).ravel()
print(f"assembly verts {len(pos)} tris {len(ind)//3} "
      f"bbox {pos.min(0).round(3)} {pos.max(0).round(3)}")

d = open(PATH, 'rb').read()
assert d[:4] == b'glTF'
clen = struct.unpack('<I', d[12:16])[0]
g = json.loads(d[20:20 + clen])
off = 20 + clen
blen = struct.unpack('<I', d[off:off + 4])[0]
bin_ = bytearray(d[off + 8:off + 8 + blen])
assert not any(n.get('name') == 'steering' for n in g['nodes']), 'already patched'
old_tris = sum(g['accessors'][p['indices']]['count'] // 3
               for m in g['meshes'] for p in m['primitives'])

def pad4(b):
    while len(b) % 4: b.append(0)
    return b

def add_view(data: bytes, target=None):
    pad4(bin_)
    bv = {'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(data)}
    if target: bv['target'] = target
    bin_.extend(data)
    g['bufferViews'].append(bv)
    return len(g['bufferViews']) - 1

def add_acc(view, ctype, count, typ, mn=None, mx=None):
    a = {'bufferView': view, 'componentType': ctype, 'count': count, 'type': typ}
    if mn is not None: a['min'], a['max'] = mn, mx
    g['accessors'].append(a)
    return len(g['accessors']) - 1

pv = add_view(pos.tobytes(), 34962); nv = add_view(nor.tobytes(), 34962)
cv = add_view(col.tobytes(), 34962); iv = add_view(ind.tobytes(), 34963)
pa = add_acc(pv, 5126, len(pos), 'VEC3',
             [float(x) for x in pos.min(0)], [float(x) for x in pos.max(0)])
na = add_acc(nv, 5126, len(nor), 'VEC3')
ca = add_acc(cv, 5126, len(col), 'VEC3')
ia = add_acc(iv, 5125, len(ind), 'SCALAR')
g['materials'].append({
    'name': 'daak_iron',  # assets.ts TRIM/iron: finish only, colour kept
    'pbrMetallicRoughness': {'baseColorFactor': [0.42, 0.40, 0.36, 1.0],
                             'metallicFactor': 0.45, 'roughnessFactor': 0.45},
    'doubleSided': True})
g['meshes'].append({'name': 'steering_assembly', 'primitives': [{
    'attributes': {'POSITION': pa, 'NORMAL': na, 'COLOR_0': ca},
    'indices': ia, 'material': len(g['materials']) - 1}]})
mesh_i = len(g['meshes']) - 1
# steering node: origin ON axis line, local +Y along AXIS (rotX(+rake):
# +Y -> (0,cos,sin)). Children authored in GLB world coords; assets.ts
# attach() under an identity pivot preserves them at rest.
q = [math.sin(RAKE / 2), 0.0, 0.0, math.cos(RAKE / 2)]  # rotX(+rake)
steer_i = len(g['nodes'])
g['nodes'] += [
    {'name': 'steering', 'translation': [float(x) for x in PIVOT],
     'rotation': q, 'children': [steer_i + 1, steer_i + 2, steer_i + 3]},
    {'name': 'steering_assembly', 'mesh': mesh_i},
    {'name': 'grip_L', 'translation': [float(x) for x in grip_local[-1]]},
    {'name': 'grip_R', 'translation': [float(x) for x in grip_local[1]]},
]
g['scenes'][g.get('scene', 0)]['nodes'].append(steer_i)
g['buffers'][0]['byteLength'] = len(pad4(bin_))
mod = ('; Drive96: authored handlebar/column/grips (steering_assembly, '
       'source model had none), steering node + grip_L/R sockets')
if mod.strip('; ') not in g['asset'].get('extras', {}).get('modifications', ''):
    g['asset']['extras']['modifications'] += mod
js = pad4(bytearray(json.dumps(g, separators=(',', ':')).encode()))
# JSON chunk pads with spaces per spec; pad4 used NULs -- fix tail padding.
raw = json.dumps(g, separators=(',', ':')).encode()
js = bytearray(raw + b' ' * ((4 - len(raw) % 4) % 4))
out = (b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(bin_))
       + struct.pack('<I', len(js)) + b'JSON' + bytes(js)
       + struct.pack('<I', len(bin_)) + b'BIN\x00' + bytes(bin_))
open(PATH, 'wb').write(out)
new_tris = sum(g['accessors'][p['indices']]['count'] // 3
               for m in g['meshes'] for p in m['primitives'])
print(f"{PATH}: {len(d)} -> {len(out)} B, tris {old_tris} -> {new_tris}, "
      f"nodes {[n.get('name') for n in g['nodes']]}")
