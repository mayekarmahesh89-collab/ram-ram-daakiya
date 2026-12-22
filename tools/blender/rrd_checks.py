"""Check functions, one per check ID (drive24/w19.md section 5). Runs INSIDE
Blender 4.0.2 (bpy). Checks never mutate the scene; validator never silently
fixes. Rig/animation in rrd_checks_rig.py, materials/textures in
rrd_checks_mat.py (300-LOC module cap).
ctx: dict(scene, objects, meshes, armatures, cls, budget)
"""
from __future__ import annotations

import math
import os
import statistics

from rrd_budgets import (ENVELOPE_M, NONMANIFOLD_FAIL_CLASSES, SOCKETS_REQUIRED,
                         SOCKET_PREFIX_REQUIRED, SOCKETS_OPTIONAL_PREFIXES,
                         VEHICLE_CLASSES, VEHICLE_TRIS_LOW_WARN)
from rrd_glb import finding

F = finding


def world_aabb(meshes):
    mins = [float("inf")] * 3
    maxs = [float("-inf")] * 3
    for obj in meshes:
        for corner in obj.bound_box:
            world = obj.matrix_world @ _vec(corner)
            for i in range(3):
                mins[i] = min(mins[i], world[i])
                maxs[i] = max(maxs[i], world[i])
    if mins[0] == float("inf"):
        return [0.0, 0.0, 0.0], [0.0, 0.0, 0.0]
    return mins, maxs


def _vec(corner):
    from mathutils import Vector
    return Vector(corner)


def count_tris(ctx):
    """Total tris; evaluated mesh if Decimate/Triangulate modifier present."""
    import bpy
    total = 0
    dg = None
    for obj in ctx["meshes"]:
        if any(m.type in ("DECIMATE", "TRIANGULATE") for m in obj.modifiers):
            if dg is None:
                dg = bpy.context.evaluated_depsgraph_get()
            ev = obj.evaluated_get(dg)
            mesh = ev.to_mesh()
            mesh.calc_loop_triangles()
            total += len(mesh.loop_triangles)
            ev.to_mesh_clear()
        else:
            obj.data.calc_loop_triangles()
            total += len(obj.data.loop_triangles)
    return total


def distinct_materials(ctx):
    mats = {}
    for obj in ctx["meshes"]:
        for mat in obj.data.materials:
            if mat is not None:
                mats[mat.name] = mat
    return mats


def distinct_textures(ctx):
    images = {}
    for mat in distinct_materials(ctx).values():
        if mat.use_nodes and mat.node_tree:
            for node in mat.node_tree.nodes:
                if node.type == "TEX_IMAGE" and node.image is not None:
                    images[node.image.name] = node.image
    return images


# --- scene / transform -------------------------------------------------------

def check_units(ctx):
    us = ctx["scene"].unit_settings
    if us.system != "METRIC" or abs(us.scale_length - 1.0) >= 1e-6:
        return [F("C-UNITS", "FAIL", "scene",
                  "units system=%s scale_length=%s, want METRIC/1.0"
                  % (us.system, us.scale_length))]
    return []


def check_scale_rot_pivot_fwd(ctx):
    out = []
    pivot_mode = str(ctx["scene"].get("rrd_pivot", "ground"))
    mins, maxs = world_aabb(ctx["meshes"])
    for obj in ctx["objects"]:
        dev = max(abs(s - 1.0) for s in obj.scale)
        if dev > 1e-4:
            out.append(F("C-SCALE", "FAIL", obj.name,
                         "unapplied scale %s (max dev %.4g > 1e-4); apply scale, "
                         "validator will not" % (tuple(round(s, 4) for s in obj.scale), dev),
                         round(dev, 6), 0.0001))
        if obj.type in ("MESH", "EMPTY") and not obj.name.startswith("skt_"):
            rot = obj.rotation_euler
            if max(abs(r) for r in rot) > 1e-4:
                out.append(F("C-ROT", "FAIL", obj.name,
                             "unapplied rotation %s rad" % (tuple(round(r, 4) for r in rot),)))
        if obj.parent is None and not obj.name.startswith("skt_"):
            # sockets are roots too but carry their own heights; pivot is for
            # the asset body roots only.
            if obj.matrix_world.determinant() <= 0:
                out.append(F("C-FWD", "FAIL", obj.name,
                             "matrix_world determinant <= 0 (mirrored/negative scale)"))
            z = obj.matrix_world.translation.z
            if pivot_mode == "ground" and abs(z) > 0.001:
                out.append(F("C-PIVOT", "FAIL", obj.name,
                             "root world Z=%.4fm, want 0 (rrd_pivot=ground)" % z,
                             round(z, 6), 0.001))
            elif pivot_mode == "center":
                pos = obj.matrix_world.translation
                if not all(mins[i] - 1e-6 <= pos[i] <= maxs[i] + 1e-6 for i in range(3)):
                    out.append(F("C-PIVOT", "FAIL", obj.name,
                                 "root origin %s outside world AABB (rrd_pivot=center)"
                                 % (tuple(round(v, 3) for v in pos),)))
            elif pivot_mode not in ("ground", "center"):
                out.append(F("C-PIVOT", "FAIL", "scene",
                             "rrd_pivot=%r, want ground|center" % pivot_mode))
    fwd = str(ctx["scene"].get("rrd_forward", "-Y"))
    if fwd != "-Y":
        out.append(F("C-FWD", "FAIL", "scene",
                     "rrd_forward=%r; only '-Y' accepted in Gate2" % fwd))
    return out


def check_envelope(ctx, mins, maxs):
    height = maxs[2] - mins[2]
    width = max(maxs[0] - mins[0], maxs[1] - mins[1])
    lo, hi, max_w = ENVELOPE_M[ctx["cls"]]
    if not (lo <= height <= hi and width <= max_w):
        return [F("C-ENVELOPE", "WARN", ctx["cls"],
                  "AABB height=%.2fm width=%.2fm outside envelope "
                  "height[%s,%s] width<=%s (100x import?)" % (height, width, lo, hi, max_w),
                  round(height, 3), hi)]
    return []


# --- geometry ----------------------------------------------------------------

def check_geometry(ctx, tris):
    out = []
    budget = ctx["budget"]
    if tris > budget["tris"]:
        out.append(F("C-TRIS", "FAIL", ctx["cls"],
                     "tris=%d/%d over budget" % (tris, budget["tris"]),
                     tris, budget["tris"]))
    if ctx["cls"] in VEHICLE_CLASSES and tris < VEHICLE_TRIS_LOW_WARN:
        out.append(F("C-TRIS-LOW", "WARN", ctx["cls"],
                     "tris=%d < %d on vehicle class (box-without-detail?)"
                     % (tris, VEHICLE_TRIS_LOW_WARN), tris, VEHICLE_TRIS_LOW_WARN))
    for obj in ctx["meshes"]:
        mesh = obj.data
        ngons = sum(1 for p in mesh.polygons if len(p.vertices) > 4)
        if ngons:
            out.append(F("C-NGON", "FAIL", obj.name,
                         "%d n-gon faces (author quads/tris; Triangulate "
                         "modifier does not excuse)" % ngons, ngons, 0))
        used_verts = set()
        edge_faces = {}
        for p in mesh.polygons:
            used_verts.update(p.vertices)
            vs = list(p.vertices)
            for a, b in zip(vs, vs[1:] + vs[:1]):
                key = (a, b) if a < b else (b, a)
                edge_faces[key] = edge_faces.get(key, 0) + 1
        loose_v = len(mesh.vertices) - len(used_verts)
        loose_e = sum(1 for e in mesh.edges
                      if ((e.vertices[0], e.vertices[1]) if e.vertices[0] < e.vertices[1]
                          else (e.vertices[1], e.vertices[0])) not in edge_faces)
        if loose_v or loose_e:
            out.append(F("C-LOOSE", "FAIL", obj.name,
                         "loose verts=%d loose edges=%d, want 0/0" % (loose_v, loose_e),
                         loose_v + loose_e, 0))
        zero = sum(1 for p in mesh.polygons if p.area < 1e-10)
        if mesh.polygons and zero > 0.001 * len(mesh.polygons):
            out.append(F("C-ZEROAREA", "FAIL", obj.name,
                         "zero-area faces=%d/%d (>0.1%%)" % (zero, len(mesh.polygons)),
                         zero, 0))
        nonmanifold = sum(1 for c in edge_faces.values() if c != 2)
        if nonmanifold:
            sev = "FAIL" if ctx["cls"] in NONMANIFOLD_FAIL_CLASSES else "WARN"
            out.append(F("C-NONMANIFOLD", sev, obj.name,
                         "%d edges used by !=2 faces" % nonmanifold, nonmanifold, 0))
        out.extend(_check_uv_color(ctx, obj))
        if ctx["cls"] in VEHICLE_CLASSES | {"landmark", "house"}:
            if (not any(m.type == "WEIGHTED_NORMAL" for m in obj.modifiers)
                    and not getattr(mesh, "has_custom_normals", False)):
                out.append(F("C-WEIGHTEDN", "WARN", obj.name,
                             "no weighted normals (no WEIGHTED_NORMAL modifier, "
                             "no custom normals)"))
    return out


def _check_uv_color(ctx, obj):
    out = []
    mesh = obj.data
    uv_names = [layer.name for layer in mesh.uv_layers]
    if not uv_names or mesh.uv_layers.active is None or mesh.uv_layers.active.name != "UVMap":
        out.append(F("C-UV0", "FAIL", obj.name,
                     "UV layers=%s, want active layer named 'UVMap'" % uv_names))
    if ctx["budget"]["uv1"] and "UV1" not in uv_names:
        out.append(F("C-UV1", "FAIL", obj.name,
                     "UV layers=%s, class %s requires second layer 'UV1' "
                     "(uv1_overlap=unchecked)" % (uv_names, ctx["cls"])))
    col = mesh.color_attributes.get("Col") if hasattr(mesh.color_attributes, "get") else None
    if col is None:
        out.append(F("C-COLOR0", "FAIL", obj.name,
                     "no color attribute named 'Col' (R=cavity G=wind B=dirt A=tint)"))
        return out
    if col.domain not in ("POINT", "CORNER") or col.data_type not in ("BYTE_COLOR", "FLOAT_COLOR"):
        out.append(F("C-COLOR0", "FAIL", obj.name,
                     "'Col' domain=%s data_type=%s, want POINT|CORNER / "
                     "BYTE_COLOR|FLOAT_COLOR" % (col.domain, col.data_type)))
        return out
    vals = [c for item in col.data for c in item.color[:3]]
    if vals:
        mean = statistics.fmean(vals)
        std = statistics.pstdev(vals) if len(vals) > 1 else 0.0
        if mean > 0.98 and std < 0.01:
            out.append(F("C-COLOR0-WHITE", "FAIL", obj.name,
                         "'Col' mean RGB=%.3f stddev=%.4f: unpainted/unbaked "
                         "(flat look)" % (mean, std), round(mean, 6), 0.98))
    return out


# --- sockets -----------------------------------------------------------------

def check_sockets(ctx, mins, maxs):
    out = []
    sockets = [o for o in ctx["objects"] if o.name.startswith("skt_")]
    names = [o.name for o in sockets]
    required = list(SOCKETS_REQUIRED.get(ctx["cls"], []))
    if ctx["cls"] == "prop" and bool(ctx["scene"].get("rrd_carryable", False)):
        required.append("skt_grip")
    for sock in required:
        if names.count(sock) != 1:
            out.append(F("C-SOCKET-REQ", "FAIL", sock,
                         "required socket %s present %d times, want exactly 1 "
                         "(present: %s)" % (sock, names.count(sock), sorted(names)),
                         names.count(sock), 1))
    for prefix in SOCKET_PREFIX_REQUIRED.get(ctx["cls"], []):
        if not any(n.startswith(prefix) for n in names):
            out.append(F("C-SOCKET-REQ", "FAIL", prefix,
                         "no socket with required prefix %s (present: %s)"
                         % (prefix, sorted(names))))
    exported_ids = {id(o) for o in ctx["objects"]}
    for obj in sockets:
        if obj.name not in required and not obj.name.startswith(SOCKETS_OPTIONAL_PREFIXES):
            out.append(F("C-SOCKET-NAME", "FAIL", obj.name,
                         "unknown socket name %s (typo? required=%s optional "
                         "prefixes=%s)" % (obj.name, required, list(SOCKETS_OPTIONAL_PREFIXES))))
        if obj.type != "EMPTY":
            out.append(F("C-SOCKET-TYPE", "FAIL", obj.name,
                         "socket type=%s, want EMPTY" % obj.type))
        chain, seen = obj, set()
        while chain.parent is not None and id(chain) not in seen:
            seen.add(id(chain))
            chain = chain.parent
        if id(chain) not in exported_ids:
            out.append(F("C-SOCKET-TYPE", "FAIL", obj.name,
                         "socket parent chain does not reach exported root/armature"))
        pos = obj.matrix_world.translation
        if not all(mins[i] - 0.5 <= pos[i] <= maxs[i] + 0.5 for i in range(3)):
            out.append(F("C-SOCKET-POS", "FAIL", obj.name,
                         "socket world pos=%s outside asset AABB %s..%s +0.5m margin "
                         "(left at origin?)" % (tuple(round(v, 3) for v in pos),
                                                [round(v, 2) for v in mins],
                                                [round(v, 2) for v in maxs])))
        if obj.name.startswith("skt_entry_") and abs(pos.z) > 0.05:
            out.append(F("C-SOCKET-POS", "FAIL", obj.name,
                         "entry socket Z=%.3fm, want |z|<=0.05 (on ground)" % pos.z,
                         round(pos.z, 6), 0.05))
        if obj.name == "skt_seat" or obj.name.startswith(("skt_entry_", "skt_ik_hand_")):
            rot = obj.matrix_world.to_euler()
            if max(abs(r) for r in rot) <= 1e-4:
                out.append(F("C-SOCKET-ROT", "WARN", obj.name,
                             "identity world rotation; orientation likely unauthored"))
    return out
