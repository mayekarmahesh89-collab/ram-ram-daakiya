"""Plain-python GLB inspection (stdlib struct+json, NO bpy).

Used by export_asset.py (post-export C-GLB-*), finalize_ship.py (post-optimize
re-gate on the SHIP glb -- drive25/w19.md: bare gltf-transform optimize deletes
skt_* empties and prunes TEXCOORD_1, so the ship file must be re-checked, not
just the pre-optimize one), and test_validator.py.
"""
from __future__ import annotations

import json
import struct

from rrd_budgets import BUDGETS, SOCKETS_REQUIRED, SOCKET_PREFIX_REQUIRED


def finding(fid, severity, obj, message, measured=None, limit=None):
    return dict(id=fid, severity=severity, object=obj, message=message,
                measured=measured, limit=limit)


def parse_glb(path):
    """Return the glTF JSON dict of a binary GLB. Raises ValueError if malformed."""
    with open(path, "rb") as fh:
        data = fh.read()
    if len(data) < 20 or data[:4] != b"glTF":
        raise ValueError("not a GLB (bad magic)")
    version, _length = struct.unpack_from("<II", data, 4)
    if version != 2:
        raise ValueError("GLB version %d, expected 2" % version)
    chunk_len, chunk_type = struct.unpack_from("<II", data, 12)
    if chunk_type != 0x4E4F534A:  # 'JSON'
        raise ValueError("first GLB chunk is not JSON")
    return json.loads(data[20:20 + chunk_len].decode("utf-8"))


def glb_node_names(gltf):
    return [n.get("name", "") for n in gltf.get("nodes", [])]


def glb_attributes(gltf):
    attrs = set()
    for mesh in gltf.get("meshes", []):
        for prim in mesh.get("primitives", []):
            attrs.update(prim.get("attributes", {}).keys())
    return attrs


def check_glb(path, cls, label="glb"):
    """C-GLB-SIZE + C-GLB-NODES findings for one GLB file. [] == pass."""
    import os
    out = []
    budget = BUDGETS[cls]["glb"]
    size = os.path.getsize(path)
    if size > budget:
        out.append(finding("C-GLB-SIZE", "FAIL", label,
                           "%s bytes=%d/%d (ship cap; if raw export already over, "
                           "optimize will not save it)" % (label, size, budget),
                           size, budget))
    try:
        gltf = parse_glb(path)
    except (ValueError, OSError) as exc:
        out.append(finding("C-GLB-NODES", "FAIL", label, "unparseable GLB: %s" % exc))
        return out
    names = glb_node_names(gltf)
    for sock in SOCKETS_REQUIRED.get(cls, []):
        if sock not in names:
            out.append(finding("C-GLB-NODES", "FAIL", sock,
                               "required socket %s missing from %s nodes %s"
                               % (sock, label, sorted(names))))
    for prefix in SOCKET_PREFIX_REQUIRED.get(cls, []):
        if not any(n.startswith(prefix) for n in names):
            out.append(finding("C-GLB-NODES", "FAIL", prefix,
                               "no node with required prefix %s in %s" % (prefix, label)))
    attrs = glb_attributes(gltf)
    if "COLOR_0" not in attrs:
        out.append(finding("C-GLB-NODES", "FAIL", label,
                           "COLOR_0 missing from %s primitive attributes %s"
                           % (label, sorted(attrs))))
    if BUDGETS[cls]["uv1"] and "TEXCOORD_1" not in attrs:
        out.append(finding("C-GLB-NODES", "FAIL", label,
                           "TEXCOORD_1 (UV1) missing from %s attributes %s"
                           % (label, sorted(attrs))))
    if gltf.get("cameras"):
        out.append(finding("C-GLB-NODES", "FAIL", label,
                           "%s contains cameras (export_cameras must be False)" % label))
    ext = gltf.get("extensionsUsed", [])
    if "KHR_lights_punctual" in ext:
        out.append(finding("C-GLB-NODES", "FAIL", label,
                           "%s contains KHR_lights_punctual (lights are sockets)" % label))
    return out


def _quat_mul(a, b):
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return (aw * bx + ax * bw + ay * bz - az * by,
            aw * by - ax * bz + ay * bw + az * bx,
            aw * bz + ax * by - ay * bx + az * bw,
            aw * bw - ax * bx - ay * by - az * bz)


def _quat_rotate(q, v):
    x, y, z, w = q
    # v' = v + 2*cross(q_xyz, cross(q_xyz, v) + w*v)
    cx = y * v[2] - z * v[1] + w * v[0]
    cy = z * v[0] - x * v[2] + w * v[1]
    cz = x * v[1] - y * v[0] + w * v[2]
    return (v[0] + 2.0 * (y * cz - z * cy),
            v[1] + 2.0 * (z * cx - x * cz),
            v[2] + 2.0 * (x * cy - y * cx))


def socket_world_transforms(gltf):
    """{skt_name: {pos:[x,y,z] glTF, quat_wxyz:[w,x,y,z]}} composing parent chain.

    Assumes unit scale (validator C-SCALE enforces it in the source .blend).
    Matrix-form nodes (node['matrix']) are not produced by our export path.
    """
    nodes = gltf.get("nodes", [])
    parent = {}
    for i, node in enumerate(nodes):
        for child in node.get("children", []):
            parent[child] = i

    def world(i):
        node = nodes[i]
        pos = tuple(node.get("translation", (0.0, 0.0, 0.0)))
        quat = tuple(node.get("rotation", (0.0, 0.0, 0.0, 1.0)))  # xyzw
        if i in parent:
            p_pos, p_quat = world(parent[i])
            rp = _quat_rotate(p_quat, pos)
            pos = (p_pos[0] + rp[0], p_pos[1] + rp[1], p_pos[2] + rp[2])
            quat = _quat_mul(p_quat, quat)
        return pos, quat

    out = {}
    for i, node in enumerate(nodes):
        name = node.get("name", "")
        if name.startswith("skt_"):
            pos, (x, y, z, w) = world(i)
            out[name] = {"pos": [round(v, 6) for v in pos],
                         "quat_wxyz": [round(w, 6), round(x, 6),
                                       round(y, 6), round(z, 6)]}
    return out
