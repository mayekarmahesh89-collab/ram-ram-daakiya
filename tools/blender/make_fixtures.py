"""Procedurally build the 6 validator fixtures (drive24/w19.md section 10).
Runs INSIDE Blender 4.0.2:
  "$BLENDER_BIN" --background --factory-startup --python tools/blender/make_fixtures.py
Writes assets_src/_fixtures/*.blend (relative to repo root = cwd, or argv[0]).
Deterministic, no random. Expected: fix_pass_landmark exit 0; other five
exit 1 naming C-SOCKET-REQ / C-SCALE / C-COLOR0-WHITE / C-TRIS /
C-SOCKET-REQ+C-SOCKET-NAME respectively, no GLB for failures.
"""
from __future__ import annotations

import math
import os
import sys

OUT_DIR = os.path.join("assets_src", "_fixtures")


def reset_scene(cls, name):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.render.fps = 30  # factory default is 24; C-ACTION-FPS wants 30
    if scene.cycles:
        scene.cycles.use_denoising = False
    scene["rrd_class"] = cls
    scene["rrd_name"] = name
    scene["rrd_pivot"] = "ground"
    scene["rrd_forward"] = "-Y"
    return scene


def make_box(name, dims, subdivide_cuts=0):
    """Box with origin at ground centre (root Z=0), dims=(x,y,z) metres."""
    import bpy
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    obj = bpy.context.active_object
    obj.name = name
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    for vert in obj.data.vertices:  # lift geometry so origin sits on ground
        vert.co.z += dims[2] / 2.0
    if subdivide_cuts:
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.subdivide(number_cuts=subdivide_cuts)
        bpy.ops.object.mode_set(mode="OBJECT")
    return obj


def finish_mesh(obj, white=False):
    """UVMap (cube default) + UV1 + 'Col' BYTE_COLOR/CORNER + Principled mat."""
    import bpy
    mesh = obj.data
    if "UVMap" not in mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    if "UV1" not in mesh.uv_layers:
        uv1 = mesh.uv_layers.new(name="UV1")
        for loop in uv1.data:
            loop.uv = (loop.uv[0] * 0.5, loop.uv[1] * 0.5)
    mesh.uv_layers.active = mesh.uv_layers["UVMap"]
    col = mesh.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
    for i, item in enumerate(col.data):
        if white:
            item.color = (1.0, 1.0, 1.0, 1.0)
        else:  # non-white gradient around 0.5
            v = 0.35 + 0.3 * ((i % 7) / 6.0)
            item.color = (v, v * 0.9, v * 0.8, 1.0)
    mat = bpy.data.materials.new(name=obj.name + "_mat")
    mat.use_nodes = True  # default tree: one Principled -> output
    mesh.materials.append(mat)
    return obj


def make_socket(name, pos, rot_z=0.0):
    import bpy
    bpy.ops.object.empty_add(type="ARROWS", location=pos)
    obj = bpy.context.active_object
    obj.name = name
    obj.rotation_euler = (0.0, 0.0, rot_z)
    return obj


def landmark(name, drop_entry=False, scale_root=1.0):
    reset_scene("landmark", name)
    box = finish_mesh(make_box(name + "_walls", (8.0, 6.0, 5.0)))
    if not drop_entry:
        make_socket("skt_entry_main", (0.0, -3.0, 0.0), rot_z=math.pi)
    make_socket("skt_sign", (0.0, -3.0, 4.0))
    make_socket("skt_door_pivot_main", (0.5, -3.0, 0.0))
    make_socket("skt_light_1", (0.0, -2.9, 4.5))
    if scale_root != 1.0:
        box.scale = (scale_root, scale_root, scale_root)  # unapplied on purpose
    save(name)


def save(name):
    import bpy
    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, name + ".blend")
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(path))
    print("FIXTURE %s" % path)


def main():
    global OUT_DIR
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if argv:
        OUT_DIR = argv[0]

    landmark("fix_pass_landmark")
    landmark("fix_missing_socket", drop_entry=True)
    landmark("fix_scaled_100x", scale_root=100.0)

    reset_scene("house", "fix_white_color0")
    finish_mesh(make_box("fix_white_color0_walls", (4.0, 4.0, 3.0)), white=True)
    make_socket("skt_entry_main", (0.0, -2.0, 0.0), rot_z=math.pi)
    save("fix_white_color0")

    reset_scene("prop", "fix_over_budget")
    # 10 cuts: 6 faces * 121 quads = 726 quads = 1452 tris > 800 prop budget
    finish_mesh(make_box("fix_over_budget_body", (1.0, 1.0, 1.0), subdivide_cuts=10))
    save("fix_over_budget")

    reset_scene("vehicle", "fix_typo_socket")
    finish_mesh(make_box("fix_typo_socket_body", (1.8, 4.5, 1.5)))
    sockets = {
        "skt_wheel_fl": (-0.8, -1.5, 0.35),  # typo: want skt_whl_fl
        "skt_whl_fr": (0.8, -1.5, 0.35), "skt_whl_rl": (-0.8, 1.5, 0.35),
        "skt_whl_rr": (0.8, 1.5, 0.35), "skt_steer_pivot": (0.0, -1.5, 0.35),
        "skt_seat": (0.0, 0.2, 0.8), "skt_entry_l": (-1.2, 0.2, 0.0),
        "skt_ik_hand_l": (-0.3, -0.6, 1.0), "skt_ik_hand_r": (0.3, -0.6, 1.0),
        "skt_ik_foot_l": (-0.2, -1.0, 0.2), "skt_ik_foot_r": (0.2, -1.0, 0.2),
        "skt_vfx_exhaust": (0.6, 2.2, 0.3), "skt_light_head": (0.0, -2.2, 0.8),
        "skt_light_tail": (0.0, 2.2, 0.8),
    }
    for sock, pos in sorted(sockets.items()):
        rot = math.pi if sock in ("skt_seat", "skt_entry_l") or "ik_hand" in sock else 0.0
        make_socket(sock, pos, rot_z=rot)
    save("fix_typo_socket")
    print("RESULT fixtures=6 dir=%s" % OUT_DIR)
    return 0


if __name__ == "__main__":
    try:
        code = main()
    except Exception as exc:  # noqa: BLE001 - report, exit nonzero
        print("FAIL make_fixtures %r" % (exc,))
        code = 1
    sys.stdout.flush()
    os._exit(code)
