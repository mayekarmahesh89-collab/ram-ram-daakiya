#!/usr/bin/env python3
"""Drive40: bake plain Walk_Loop into NPC GLBs from local CC0 source.

Source: Quaternius Universal Animation Library 1 (CC0-1.0, License.txt
in the pack), UAL1_Standard.glb Walk_Loop. NPCs are Quaternius
Universal Base Characters derivatives on the same 65-joint rig, but
node order/count differs per NPC (mesh/face nodes), so channels are
mapped BY NODE NAME, never by index. Shape matches the clips the NPC
builder already ships (Idle_Loop/Walk_Carry_Loop = 65 rotation
channels + root/pelvis translation): rotations copy verbatim,
root/pelvis translations re-base by rest delta so each NPC keeps its
own proportions. Scale/bone-length channels are NOT copied.
Idempotent: refuses if target already has Walk_Loop.
Usage: bake_npc_walk_loop.py UAL1_Standard.glb NPC.glb OUT.glb
"""
import json, struct, sys, copy

def load(path):
    d = open(path, 'rb').read()
    assert d[:4] == b'glTF', path
    ln = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20+ln]); off = 20 + ln
    bln = struct.unpack('<I', d[off:off+4])[0]
    return j, bytearray(d[off+8:off+8+bln])

def acc_bytes(j, bin_, i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
    o = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    ncomp = {'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]
    sz = {5126:4, 5123:2, 5125:4, 5121:1}[a['componentType']]
    stride = bv.get('byteStride', sz*ncomp)
    if stride == sz*ncomp:
        return bytes(bin_[o:o+stride*a['count']]), a
    out = bytearray()
    for k in range(a['count']):
        out += bin_[o+k*stride:o+k*stride+sz*ncomp]
    return bytes(out), a

def main():
    src_p, dst_p, out_p = sys.argv[1], sys.argv[2], sys.argv[3]
    clip = 'Walk_Loop'
    sj, sbin = load(src_p); dj, dbin = load(dst_p)
    assert clip not in [a['name'] for a in dj['animations']], \
        f'{dst_p} already has {clip}'
    src_anim = [a for a in sj['animations'] if a['name'] == clip][0]
    dst_node = {n['name']: i for i, n in enumerate(dj['nodes'])}
    # Keep the shipped NPC clip shape: every rotation channel whose
    # joint exists in the target + root/pelvis translation only.
    keep = []
    for ch in src_anim['channels']:
        name = sj['nodes'][ch['target']['node']]['name']
        path = ch['target']['path']
        if name not in dst_node:
            continue
        if path == 'rotation' or (path == 'translation'
                                  and name in ('root', 'pelvis')):
            keep.append((ch, name, path))
    rots = [k for k in keep if k[2] == 'rotation']
    assert len(rots) == 65, f'expected 65 rotation joints, got {len(rots)}'
    assert len(keep) == 67, f'expected 67 channels, got {len(keep)}'
    amap = {}
    def map_acc(si, rebase=None):
        key = (si, rebase)
        if key in amap: return amap[key]
        raw, a = acc_bytes(sj, sbin, si)
        delta = None
        if rebase is not None:
            srest = sj['nodes'][rebase[0]].get('translation', [0, 0, 0])
            drest = dj['nodes'][rebase[1]].get('translation', [0, 0, 0])
            delta = [drest[k] - srest[k] for k in range(3)]
            vals = list(struct.unpack('<%df' % (len(raw)//4), raw))
            for i in range(0, len(vals), 3):
                for k in range(3): vals[i+k] += delta[k]
            raw = struct.pack('<%df' % len(vals), *vals)
        while len(dbin) % 4: dbin.append(0)
        dj['bufferViews'].append({'buffer': 0, 'byteOffset': len(dbin),
                                  'byteLength': len(raw)})
        dbin.extend(raw)
        na = {k: v for k, v in a.items() if k != 'bufferView'}
        na['bufferView'] = len(dj['bufferViews']) - 1
        if delta is not None and 'min' in na:
            na['min'] = [na['min'][k] + delta[k] for k in range(3)]
            na['max'] = [na['max'][k] + delta[k] for k in range(3)]
        dj['accessors'].append(na)
        amap[key] = len(dj['accessors']) - 1
        return amap[key]
    samplers, channels = [], []
    for ch, name, path in keep:
        s = src_anim['samplers'][ch['sampler']]
        rebase = None
        if path == 'translation':
            rebase = (ch['target']['node'], dst_node[name])
        samplers.append({'input': map_acc(s['input']),
                         'output': map_acc(s['output'], rebase),
                         'interpolation': s.get('interpolation', 'LINEAR')})
        channels.append({'sampler': len(samplers) - 1,
                         'target': {'node': dst_node[name], 'path': path}})
    dj['animations'].append({'name': clip, 'samplers': samplers,
                             'channels': channels})
    dj['buffers'][0]['byteLength'] = len(dbin)
    js = json.dumps(dj, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    while len(dbin) % 4: dbin.append(0)
    total = 12 + 8 + len(js) + 8 + len(dbin)
    with open(out_p, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(dbin), 0x004E4942)); f.write(dbin)
    print(f'{out_p}: +{clip} ({len(channels)} channels), {total} bytes')

if __name__ == '__main__':
    main()
