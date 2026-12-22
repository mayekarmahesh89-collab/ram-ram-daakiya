#!/usr/bin/env python3
"""Drive28 B6: transplant Walk_Carry_Loop postman -> farmer/shopkeeper.

All five NPC GLBs share one 65-joint rig with identical node order
(verified: only node 66 root name differs), so this is an exact clip
copy, not a retarget guess. Rotation channels copy verbatim.
Translation channels are re-based per node:
    target_anim = target_rest + (source_anim - source_rest)
so farmer/Seth keep their own proportions (pelvis .902/.881 vs
postman .891) instead of being resized to Ramesh.
Idempotent: refuses if target already has the clip.
Usage: transplant_walk_clip.py SRC.glb DST.glb OUT.glb [CLIP]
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
    clip = sys.argv[4] if len(sys.argv) > 4 else 'Walk_Carry_Loop'
    sj, sbin = load(src_p); dj, dbin = load(dst_p)
    assert [n['name'] for n in sj['nodes'][:-1]] == [n['name'] for n in dj['nodes'][:-1]], \
        'rig node order differs — transplant unsafe, real retarget needed'
    assert clip not in [a['name'] for a in dj['animations']], f'{dst_p} already has {clip}'
    anim = copy.deepcopy([a for a in sj['animations'] if a['name'] == clip][0])
    # map source accessor -> new target accessor, appending buffer data
    amap = {}
    def map_acc(si, rebase_node=None):
        key = (si, rebase_node)
        if key in amap: return amap[key]
        raw, a = acc_bytes(sj, sbin, si)
        if rebase_node is not None:  # VEC3 translations: shift by rest delta
            srest = sj['nodes'][rebase_node].get('translation', [0,0,0])
            drest = dj['nodes'][rebase_node].get('translation', [0,0,0])
            delta = [drest[k]-srest[k] for k in range(3)]
            vals = list(struct.unpack('<%df' % (len(raw)//4), raw))
            for i in range(0, len(vals), 3):
                for k in range(3): vals[i+k] += delta[k]
            raw = struct.pack('<%df' % len(vals), *vals)
        while len(dbin) % 4: dbin.append(0)
        dj['bufferViews'].append({'buffer': 0, 'byteOffset': len(dbin), 'byteLength': len(raw)})
        dbin.extend(raw)
        na = {k: v for k, v in a.items() if k != 'bufferView'}
        na['bufferView'] = len(dj['bufferViews']) - 1
        if rebase_node is not None and 'min' in na:
            srest = sj['nodes'][rebase_node].get('translation', [0,0,0])
            drest = dj['nodes'][rebase_node].get('translation', [0,0,0])
            na['min'] = [na['min'][k]+drest[k]-srest[k] for k in range(3)]
            na['max'] = [na['max'][k]+drest[k]-srest[k] for k in range(3)]
        dj['accessors'].append(na)
        amap[key] = len(dj['accessors']) - 1
        return amap[key]
    node_of_sampler = {}
    for ch in anim['channels']:
        if ch['target']['path'] == 'translation':
            node_of_sampler[ch['sampler']] = ch['target']['node']
    for idx, s in enumerate(anim['samplers']):
        s['input'] = map_acc(s['input'])
        s['output'] = map_acc(s['output'], node_of_sampler.get(idx))
    dj['animations'].append(anim)
    dj['buffers'][0]['byteLength'] = len(dbin)
    js = json.dumps(dj, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    while len(dbin) % 4: dbin.append(0)
    total = 12 + 8 + len(js) + 8 + len(dbin)
    with open(out_p, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(dbin), 0x004E4942)); f.write(dbin)
    print(f'{out_p}: +{clip} ({len(anim["channels"])} channels), {total} bytes')

if __name__ == '__main__':
    main()
