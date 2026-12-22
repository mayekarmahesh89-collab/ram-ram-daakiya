#!/usr/bin/env python3
"""Drive24 W14: append 7 cloth spring bones to hero.glb (gamchha/shawl,
kurta skirt x4, pagdi tail, satchel) and reweight by mask+falloff.
Run ONCE from a pristine hero.glb; refuses if cloth bones already exist.
Fresh bufferViews only (Drive20 P0 lesson: never overwrite in place,
assert every byte length). Usage: cloth_bones.py SRC DST"""
import struct, json, math, sys
import numpy as np

SRC, DST = sys.argv[1], sys.argv[2]
d = open(SRC, 'rb').read()
assert d[:4] == b'glTF'
ln = struct.unpack('<I', d[12:16])[0]
j = json.loads(d[20:20 + ln]); off = 20 + ln
bln = struct.unpack('<I', d[off:off + 4])[0]
bin_ = bytearray(d[off + 8:off + 8 + bln])
nodes = j['nodes']; name2node = {n.get('name'): i for i, n in enumerate(nodes)}
CLOTH = [  # name, parent, world head (model: +x left, +y up, +z front)
    ('SkirtFront', 'Hips',   (0.00, 0.88,  0.13)),
    ('SkirtBack',  'Hips',   (0.00, 0.88, -0.13)),
    ('SkirtLeft',  'Hips',   (0.16, 0.88,  0.00)),
    ('SkirtRight', 'Hips',   (-0.16, 0.88, 0.00)),
    ('ShawlTip',   'Spine2', (0.24, 1.30,  0.02)),   # the gamchha/shawl
    ('PagdiTail',  'Head',   (0.02, 1.58, -0.10)),   # back (-z); toe z>0 = front
    ('Satchel',    'Spine1', (-0.14, 1.38, 0.02)),   # strap top, right shoulder
]
assert not any(c[0] in name2node for c in CLOTH), 'cloth bones exist: not pristine'

def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
    dt = {5126: 'f4', 5123: 'u2', 5125: 'u4', 5121: 'u1'}[a['componentType']]
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    return np.frombuffer(bin_, dtype=dt, count=a['count'] * n,
        offset=bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n).copy()

def add_accessor(arr, typ, comp):
    raw = arr.tobytes()
    while len(bin_) % 4: bin_.append(0)
    j['bufferViews'].append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(raw)})
    bin_.extend(raw)
    j['accessors'].append({'bufferView': len(j['bufferViews']) - 1,
                           'componentType': comp, 'count': len(arr), 'type': typ})
    return len(j['accessors']) - 1

# --- world matrices of existing nodes (TRS, no scale in this rig) ---
parent = {}
for i, n in enumerate(nodes):
    for c in n.get('children', []): parent[c] = i
def qmat(q):
    x, y, z, w = q
    return np.array([[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)],
                     [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)],
                     [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])
world = {}
def world_mat(i):
    if i in world: return world[i]
    n = nodes[i]; m = np.eye(4)
    m[:3, :3] = qmat(n.get('rotation', [0, 0, 0, 1]))
    m[:3, 3] = n.get('translation', [0, 0, 0])
    world[i] = world_mat(parent[i]) @ m if i in parent else m
    return world[i]

skin = j['skins'][0]
old_joints = [nodes[i]['name'] for i in skin['joints']]
ji = {n: i for i, n in enumerate(old_joints)}
NJ = len(old_joints) + len(CLOTH)
cj = {c[0]: len(old_joints) + k for k, c in enumerate(CLOTH)}  # cloth joint idx
clamp01 = lambda v: np.clip(v, 0, 1)
smooth = lambda v: (lambda t: t * t * (3 - 2 * t))(clamp01(v))

def dense(prim):
    J = acc(prim['attributes']['JOINTS_0']); W = acc(prim['attributes']['WEIGHTS_0'])
    D = np.zeros((len(J), NJ))
    for k in range(4): D[np.arange(len(J)), J[:, k]] += W[:, k]
    return D

prims = j['meshes'][0]['primitives']
stats = {}
# --- prim 0: skirt / shawl(gamchha) / pagdi tail ---
p0 = prims[0]; pos = acc(p0['attributes']['POSITION']); D = dense(p0)
x, y, z = pos[:, 0], pos[:, 1], pos[:, 2]
skirt = (y < 0.92) & (y > 0.50) & (np.hypot(x, z) > 0.13) & \
        (D[:, ji['Hips']] + D[:, ji['LeftUpLeg']] + D[:, ji['RightUpLeg']] > 0.5)
t = smooth((0.88 - y) / 0.33)                       # waist -> hem
share = np.where(skirt, 0.15 + 0.55 * t, 0.0)
ang = np.arctan2(z, x)
quad = {}
for name, centre in [('SkirtFront', math.pi/2), ('SkirtLeft', 0.0),
                     ('SkirtBack', -math.pi/2), ('SkirtRight', math.pi)]:
    quad[name] = np.maximum(0, np.cos(ang - centre)) ** 2
qsum = sum(quad.values()); qsum[qsum == 0] = 1
D *= (1 - share)[:, None]
for name in quad: D[:, cj[name]] += share * quad[name] / qsum
stats['skirt_verts'] = int(skirt.sum())

arm_flesh = (D[:, ji['LeftForeArm']] + D[:, ji['LeftHand']] > 0.55) & (x > 0.30)
shawl = (D[:, :len(old_joints)].argmax(1) == ji['LeftArm']) & (y < 1.32) & ~arm_flesh & ~skirt
s = smooth((1.32 - y) / 0.30)                       # shoulder -> free edge
share = np.where(shawl, np.maximum(0.65 * s, 0.80 * smooth((1.05 - y) / 0.15)), 0.0)
D *= (1 - share)[:, None]; D[:, cj['ShawlTip']] += share
stats['shawl_verts'] = int(shawl.sum())

pagdi = (y > 1.42) & (z < -0.06) & (D[:, :len(old_joints)].argmax(1) == ji['Head'])
share = np.where(pagdi, 0.70 * clamp01((-z - 0.05) / 0.12), 0.0)
D *= (1 - share)[:, None]; D[:, cj['PagdiTail']] += share
stats['pagdi_verts'] = int(pagdi.sum())

# Laplacian smoothing, masked verts only, unmasked = anchors (w13 P2)
masked = skirt | shawl | pagdi
idx = acc(p0['indices']).ravel()
edges = np.vstack([idx.reshape(-1, 3)[:, [0, 1]], idx.reshape(-1, 3)[:, [1, 2]],
                   idx.reshape(-1, 3)[:, [2, 0]]])
edges = np.vstack([edges, edges[:, ::-1]])
medges = edges[masked[edges[:, 0]] & masked[edges[:, 1]]]  # masked subgraph only:
# averaging against unmasked anchors for 30 iters decays hem cloth 0.69 -> 0.26
for _ in range(8):
    acc_sum = np.zeros_like(D); cnt = np.zeros(len(D))
    np.add.at(acc_sum, medges[:, 0], D[medges[:, 1]])
    np.add.at(cnt, medges[:, 0], 1)
    avg = acc_sum / np.maximum(cnt, 1)[:, None]
    D[masked] = 0.6 * D[masked] + 0.4 * avg[masked]
    D /= D.sum(1, keepdims=True)
all_dense = [D]
# --- prims 1-6: satchel (bag rigid-ish, strap gradient, envelopes) ---
for pi, prim in enumerate(prims[1:], 1):
    pp = acc(prim['attributes']['POSITION']); DD = dense(prim)
    if pi == 2:    share = 0.15 + 0.70 * smooth((1.35 - pp[:, 1]) / 0.45)  # strap
    elif pi in (5, 6): share = np.full(len(pp), 0.90)                        # envelopes
    else:          share = np.full(len(pp), 0.85)                            # bag/brass/stitch
    DD *= (1 - share)[:, None]; DD[:, cj['Satchel']] += share
    all_dense.append(DD)

# --- append cloth nodes + joints + IBMs ---
ibm_old = acc(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
ibms = [m for m in ibm_old]
for name, par, head in CLOTH:
    pw = world_mat(name2node[par])
    local_t = pw[:3, :3].T @ (np.array(head) - pw[:3, 3])
    node_i = len(nodes)
    nodes.append({'name': name, 'translation': [float(v) for v in local_t]})
    nodes[name2node[par]].setdefault('children', []).append(node_i)
    skin['joints'].append(node_i)
    wm = np.eye(4); wm[:3, :3] = pw[:3, :3]; wm[:3, 3] = head  # axes = parent axes
    ibms.append(np.linalg.inv(wm))
ibm_arr = np.array(ibms).transpose(0, 2, 1).reshape(-1, 16).astype('<f4')
skin['inverseBindMatrices'] = add_accessor(ibm_arr, 'MAT4', 5126)

# --- prune top-4, fresh JOINTS_0 (uint8: 29 joints) / WEIGHTS_0 ---
for prim, DD in zip(prims, all_dense):
    top = np.argsort(-DD, axis=1)[:, :4]
    tw = np.take_along_axis(DD, top, 1); tw = tw / tw.sum(1, keepdims=True)
    prim['attributes']['JOINTS_0'] = add_accessor(top.astype('<u1'), 'VEC4', 5121)
    prim['attributes']['WEIGHTS_0'] = add_accessor(tw.astype('<f4'), 'VEC4', 5126)

# --- validation (fail loud; Drive20 P0 shipped because nothing printed) ---
D = all_dense[0]
hem = skirt & (y < 0.62); waist = skirt & (y > 0.82)
free = shawl & (y < 1.10); crown = (y > 1.58) & (np.abs(z) < 0.06)
skirt_cloth = [cj[n] for n in ('SkirtFront', 'SkirtBack', 'SkirtLeft', 'SkirtRight')]
stats.update(
    joints=NJ,
    hem_cloth=float(D[hem][:, skirt_cloth].sum(1).mean()),
    waist_cloth=float(D[waist][:, skirt_cloth].sum(1).mean()),
    waist_hips=float(D[waist, ji['Hips']].mean()),
    shawl_free_armchain=float(D[free][:, [ji['LeftArm'], ji['LeftForeArm'],
                                          ji['LeftHand']]].sum(1).mean()),
    shawl_free_tip=float(D[free, cj['ShawlTip']].mean()),
    crown_head=float(D[crown, ji['Head']].mean()),
    ankle_hips=float(D[y < 0.15, ji['Hips']].mean()),
    satchel_bag=float(all_dense[1][:, cj['Satchel']].mean()),
    strap_top=float(all_dense[2][acc(prims[2]['attributes']['POSITION'])[:, 1] > 1.3,
                                 cj['Satchel']].mean()),
)
print(' '.join(f'{k}={v:.3f}' if isinstance(v, float) else f'{k}={v}'
               for k, v in stats.items()))
assert NJ == 29 and stats['hem_cloth'] > 0.55 and stats['waist_cloth'] < 0.30
assert stats['shawl_free_armchain'] <= 0.55 and stats['crown_head'] > 0.95
assert stats['ankle_hips'] < 0.05 and stats['satchel_bag'] > 0.80
assert np.isfinite(np.vstack(all_dense)).all()

j['buffers'][0]['byteLength'] = len(bin_)
js = json.dumps(j).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
out = (b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(bin_)) +
       struct.pack('<I', len(js)) + b'JSON' + js +
       struct.pack('<I', len(bin_)) + b'BIN\x00' + bytes(bin_))
open(DST, 'wb').write(out)
print(f'wrote {DST} {len(out)} bytes (was {len(d)})')
