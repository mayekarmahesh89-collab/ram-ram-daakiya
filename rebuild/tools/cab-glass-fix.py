#!/usr/bin/env python3
"""Drive82 lane06: single-atlas cab glass surgery (truck B2 pattern).

bus/thar/rpickup/ptruck ship one Material_0 atlas with painted
windows, so seated.ts ensureCabGlass is a no-op and the seated hero
is invisible in those cabs. This splits the painted-window
triangles out of the body prim into a new `cab_glass` mesh whose
material is named `glass` (BLEND, double-sided, truck.glb values),
which ensureCabGlass then clears at runtime. No atlas alpha-cut:
the window faces themselves become the pane, so pillars/frames
painted between windows stay opaque bodywork.

Classification is per-vehicle, measured on the shipped GLBs
(GLB coords: nose -Z, driver +X; game wrap rotY(PI) maps that to
forward +Z, RHD driver -X):
  bus     blue-grey texels (b>=r) in the window band y1.30..2.35,
          outward horizontal faces on the side/windshield/rear
          planes. Destination board (y>2.35) and mirrors excluded.
  ptruck  blue texels (b>r+12) in the cab (z<-1.85, y1.45..2.55).
  rpickup windows are rust-washed to body colour (texel mean
          within ~5/255 of the door), so colour cannot separate
          them: geometric greenhouse band instead (local
          y.88..1.38 = game 1.23..1.73, cab z-.95..0.18, outward
          faces). Pillars inside the band become glass too.
  thar    open jeep tub, roll cage, NO windshield glass in the
          GLB: nothing to split, hero already sightline-clear.
          Reported, never modified.

Usage:
  cab-glass-fix.py [--write] [--render DIR] [bus thar rpickup ptruck]
Default is a dry-run probe: classification stats + hero sightline
rays (head/torso from driver side, passenger side, front 3/4,
rear chase) counting body-triangle blockers before/after split.
--write rewrites the GLBs in public/assets (idempotent: a GLB
that already has a `glass` material is skipped). Regenerated
GLBs are binaries the integrator commits; this script is the
reproducible source of the change.
"""
import io, json, struct, sys
import numpy as np
from PIL import Image

ASSETS = 'public/assets'
# SEAT sockets (seated.ts) + body half-width, game coords.
SEAT = {'bus': (-.65, 1.35, 3.45, 1.25), 'ptruck': (-.55, 1.42, 2.40, 1.22),
        'thar': (-.42, .95, .10, .96), 'rpickup': (-.45, .95, .30, 1.02)}


def load(path):
    d = open(path, 'rb').read()
    ln = struct.unpack('<I', d[12:16])[0]
    g = json.loads(d[20:20 + ln])
    off = 20 + ln
    bln = struct.unpack('<I', d[off:off + 4])[0]
    return g, bytearray(d[off + 8:off + 8 + bln])


def acc(g, bin, i):
    a = g['accessors'][i]
    bv = g['bufferViews'][a['bufferView']]
    dt = {5126: 'f4', 5123: 'u2', 5125: 'u4', 5121: 'u1'}[a['componentType']]
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    return np.frombuffer(bytes(bin), dtype=dt, count=a['count'] * n,
                         offset=bv.get('byteOffset', 0)
                         + a.get('byteOffset', 0)).reshape(-1, n)


def body_parts(g, bin):
    node = [n for n in g['nodes'] if n.get('name') == 'body'][0]
    prim = g['meshes'][node['mesh']]['primitives'][0]
    pos = acc(g, bin, prim['attributes']['POSITION']).astype(np.float64)
    uv = acc(g, bin, prim['attributes']['TEXCOORD_0']).astype(np.float64)
    idx = acc(g, bin, prim['indices']).astype(np.int64).ravel().reshape(-1, 3)
    ti = g['materials'][prim['material']]['pbrMetallicRoughness'][
        'baseColorTexture']['index']
    bv = g['bufferViews'][g['images'][g['textures'][ti]['source']]['bufferView']]
    im = Image.open(io.BytesIO(
        bytes(bin[bv.get('byteOffset', 0):
                  bv.get('byteOffset', 0) + bv['byteLength']]))).convert('RGB')
    return node, prim, pos, uv, idx, np.asarray(im).astype(np.int32)


def classify(name, pos, uv, idx, px):
    tri = pos[idx]
    cen = tri.mean(1)
    nrm = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    area = np.linalg.norm(nrm, axis=1) / 2
    nrm = nrm / np.maximum(np.linalg.norm(nrm, axis=1), 1e-12)[:, None]
    H, W = px.shape[:2]
    cuv = uv[idx].mean(1)
    col = px[np.clip((cuv[:, 1] % 1 * (H - 1)).astype(int), 0, H - 1),
             np.clip((cuv[:, 0] % 1 * (W - 1)).astype(int), 0, W - 1)]
    mx, mn = col.max(1), col.min(1)
    horiz = (np.abs(nrm[:, 0]) > .45) | (np.abs(nrm[:, 2]) > .45)
    if name == 'bus':
        m = (cen[:, 1] > 1.30) & (cen[:, 1] < 2.28) & horiz \
            & (col[:, 2] >= col[:, 0] - 12) & (mx <= 175) & (mx - mn <= 80) \
            & ((np.abs(cen[:, 0]) > .9) | (np.abs(cen[:, 2]) > 4.0)) \
            & ~((np.abs(cen[:, 2]) > 3.9) & (np.abs(cen[:, 0]) > 1.12)) \
            & ~((np.abs(cen[:, 2]) > 4.0) & (cen[:, 1] > 2.22))
    elif name == 'ptruck':
        m = (cen[:, 2] < -1.85) & (cen[:, 1] > 1.45) & (cen[:, 1] < 2.38) \
            & horiz & (col[:, 2] > col[:, 0] + 12) & (col[:, 2] >= 55)
    elif name == 'rpickup':
        m = (cen[:, 1] > .98) & (cen[:, 1] < 1.42) \
            & (cen[:, 2] > -.95) & (cen[:, 2] < .30) \
            & ((horiz & (np.abs(cen[:, 0]) > .55))
               | ((np.abs(nrm[:, 1]) < .90) & (cen[:, 2] < -.55)
                  & (np.abs(cen[:, 0]) < .78)))
        # rear cab window: plane cen z .29...40, y up to ~1.48
        m |= (cen[:, 1] > .98) & (cen[:, 1] < 1.42) \
            & (cen[:, 2] > -.02) & (cen[:, 2] < .45) \
            & (np.abs(cen[:, 0]) < .45) & (np.abs(nrm[:, 2]) > .30)
    else:  # thar: open tub, no glass to split
        m = np.zeros(len(idx), bool)
    return m, cen, area, col


def ray_blockers(tri_game, origin, target):
    """Moller-Trumbore count of triangles strictly between."""
    o, t = np.array(origin, float), np.array(target, float)
    d = t - o
    e1, e2 = tri_game[:, 1] - tri_game[:, 0], tri_game[:, 2] - tri_game[:, 0]
    p = np.cross(d, e2)
    det = np.einsum('ij,ij->i', e1, p)
    ok = np.abs(det) > 1e-12
    inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
    s = o - tri_game[:, 0]
    u = np.einsum('ij,ij->i', s, p) * inv
    q = np.cross(s, e1)
    v = np.einsum('j,ij->i', d, q) * inv
    tt = np.einsum('ij,ij->i', e2, q) * inv
    hit = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (tt > .02) & (tt < .98)
    return int(hit.sum())


def sightlines(name, pos, idx, glass_mask, ty):
    # GLB body-local -> game: (-x, y+ty, -z) under the PI wrap.
    gp = np.stack([-pos[:, 0], pos[:, 1] + ty, -pos[:, 2]], 1)
    tri = gp[idx]
    sx, sy, sz, hw = SEAT[name]
    head, torso = (sx, sy + .78, sz + .05), (sx, sy + .45, sz)
    cams = {'driverSide': (-hw - 3, sy + .8, sz),
            'passSide': (hw + 3, sy + .8, sz),
            'front34': (-3, sy + 1.2, sz + 4.5),
            'rearChase': (0, sy + 2.0, sz - 6.5)}
    out = {}
    for cn, cam in cams.items():
        out[cn] = {tn: (ray_blockers(tri, cam, tgt),
                        ray_blockers(tri[~glass_mask], cam, tgt))
                   for tn, tgt in (('head', head), ('torso', torso))}
    return out


def write_glb(path, g, bin, node, prim, idx, glass_mask):
    old_bv = g['accessors'][prim['indices']]['bufferView']
    def add_indices(sel):
        data = idx[sel].astype(np.uint16 if idx.max() < 65536 else np.uint32).tobytes()
        while len(bin) % 4:
            bin.append(0)
        off = len(bin)
        bin.extend(data)
        g['bufferViews'].append({'buffer': 0, 'byteOffset': off,
                                 'byteLength': len(data), 'target': 34963})
        g['accessors'].append({'bufferView': len(g['bufferViews']) - 1,
                               'componentType': 5123 if idx.max() < 65536 else 5125,
                               'count': int(sel.sum()) * 3, 'type': 'SCALAR'})
        return len(g['accessors']) - 1
    prim['indices'] = add_indices(~glass_mask)
    g['materials'].append({
        'name': 'glass', 'alphaMode': 'BLEND', 'doubleSided': True,
        'pbrMetallicRoughness': {'baseColorFactor': [.62, .72, .75, .25],
                                 'metallicFactor': 0, 'roughnessFactor': .08}})
    g['meshes'].append({'name': 'cab_glass', 'primitives': [{
        'attributes': prim['attributes'], 'indices': add_indices(glass_mask),
        'material': len(g['materials']) - 1}]})
    gnode = {'name': 'cab_glass', 'mesh': len(g['meshes']) - 1}
    if node.get('translation'):
        gnode['translation'] = node['translation']
    g['nodes'].append(gnode)
    g['scenes'][g.get('scene', 0)]['nodes'].append(len(g['nodes']) - 1)
    # Compact: drop the orphaned pre-split body index bufferView
    # (~200 KB of uint32 indices per GLB) instead of shipping it.
    new_bin = bytearray()
    for i, bv in enumerate(g['bufferViews']):
        if i == old_bv:
            bv['byteOffset'], bv['byteLength'] = 0, 0
            continue
        while len(new_bin) % 4:
            new_bin.append(0)
        data = bin[bv.get('byteOffset', 0):
                   bv.get('byteOffset', 0) + bv['byteLength']]
        bv['byteOffset'] = len(new_bin)
        new_bin.extend(data)
    bin = new_bin
    g['buffers'][0]['byteLength'] = len(bin)
    js = json.dumps(g, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    bb = bytes(bin) + b'\0' * (-len(bin) % 4)
    total = 12 + 8 + len(js) + 8 + len(bb)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(bb), 0x004E4942) + bb)
    return total


def render(name, pos, uv, idx, px, mask, ty, outdir):
    from PIL import ImageDraw
    H, W = px.shape[:2]
    gp = np.stack([-pos[:, 0], pos[:, 1] + ty, -pos[:, 2]], 1)
    tri, cuv = gp[idx], uv[idx].mean(1)
    col = px[np.clip((cuv[:, 1] % 1 * (H - 1)).astype(int), 0, H - 1),
             np.clip((cuv[:, 0] % 1 * (W - 1)).astype(int), 0, W - 1)]
    views = {'driverSide(-X)': (2, 1, 0, -1), 'passSide(+X)': (2, 1, 0, 1),
             'front(+Z)': (0, 1, 2, 1), 'rear(-Z)': (0, 1, 2, -1)}
    sheet = Image.new('RGB', (1200, 620), (24, 24, 24))
    dr = ImageDraw.Draw(sheet)
    lo, hi = gp.min(0), gp.max(0)
    for vi, (vn, (ha, va, da, ds)) in enumerate(views.items()):
        order = np.argsort(ds * tri[:, :, da].mean(1))
        sc = min(280 / max(hi[ha] - lo[ha], .01), 560 / max(hi[va] - lo[va], .01))
        for i in order:
            pts = [(vi * 300 + 10 + (p[ha] - lo[ha]) * sc,
                    600 - (p[va] - lo[va]) * sc) for p in tri[i]]
            dr.polygon(pts, fill=(255, 40, 40) if mask[i] else tuple(col[i]))
        dr.text((vi * 300 + 10, 4), f'{name} {vn} glass=red', fill=(255, 255, 0))
    sheet.save(f'{outdir}/glass-{name}.png')


def main(argv):
    write = '--write' in argv
    rdir = argv[argv.index('--render') + 1] if '--render' in argv else None
    names = [a for a in argv if a in SEAT] or list(SEAT)
    for name in names:
        path = f'{ASSETS}/{name}.glb'
        g, bin = load(path)
        if any(m.get('name') == 'glass' for m in g.get('materials', [])):
            print(f'{name}: glass material already present, skip (idempotent)')
            continue
        node, prim, pos, uv, idx, px = body_parts(g, bin)
        mask, cen, area, col = classify(name, pos, uv, idx, px)
        ty = (node.get('translation') or [0, 0, 0])[1]
        print(f'{name}: body tris {len(idx)}, glass tris {int(mask.sum())}, '
              f'glass area {area[mask].sum():.2f} m2')
        if mask.sum():
            c = cen[mask]
            print(f'  glass bbox GLB x {c[:,0].min():.2f}..{c[:,0].max():.2f} '
                  f'y {c[:,1].min():.2f}..{c[:,1].max():.2f} '
                  f'z {c[:,2].min():.2f}..{c[:,2].max():.2f} '
                  f'colmean {col[mask].mean(0).round(0)}')
            for side, sel in (('driver GLB+x', c[:, 0] > .3),
                              ('pass GLB-x', c[:, 0] < -.3),
                              ('centre', np.abs(c[:, 0]) <= .3)):
                print(f'  {side}: {int(sel.sum())} tris')
        for cn, tg in sightlines(name, pos, idx, mask, ty).items():
            print(f'  sight {cn}: ' + ' '.join(
                f'{tn} blockers {b}->{a}' for tn, (b, a) in tg.items()))
        if rdir:
            render(name, pos, uv, idx, px, mask, ty, rdir)
        if write and mask.sum():
            size = write_glb(path, g, bin, node, prim, idx, mask)
            print(f'  WROTE {path} {size} B')
        elif write:
            print('  no glass tris, GLB untouched')


if __name__ == '__main__':
    main(sys.argv[1:])
