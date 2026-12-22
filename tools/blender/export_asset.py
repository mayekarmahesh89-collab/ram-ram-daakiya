"""Validate one .blend and export GLB (drive24/w19.md sections 2,3,6,7,8;
drive25/w19.md corrections). Runs INSIDE Blender 4.0.2:

  "$BLENDER_BIN" --background --factory-startup --python tools/blender/export_asset.py -- \
    --blend assets_src/landmark/dakghar.blend --out-dir assets_out \
    [--class landmark] [--report-only] [--manifest assets_ship/manifest.json]

Exit: 0 pass (WARN ok, GLB written unless --report-only) / 1 FAIL check
(report written, no GLB, manifest untouched) / 2 usage / 3 environment.
Validator never silently fixes. Stdout: PASS|WARN|FAIL lines FAIL-first,
final RESULT line greppable.
"""
from __future__ import annotations

import argparse
import datetime
import hashlib
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from rrd_budgets import BUDGETS  # noqa: E402
from rrd_glb import check_glb, finding  # noqa: E402

F = finding


def _round6(value):
    if isinstance(value, float):
        return round(value, 6)
    if isinstance(value, dict):
        return {k: _round6(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_round6(v) for v in value]
    return value


def sort_findings(findings):
    rank = {"FAIL": 0, "WARN": 1}
    return sorted(findings, key=lambda f: (rank.get(f["severity"], 2),
                                           f["id"], str(f["object"])))


def write_report(path, report):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(_round6(report), fh, indent=2, sort_keys=True)
        fh.write("\n")


def sha256_file(path):
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def socket_transforms_gltf(objects):
    """Blender (x,y,z) -> glTF (x,z,-y); quaternion via basis change C R C^-1."""
    from mathutils import Matrix
    basis = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))  # rows: glTF axes in Blender
    out = {}
    for obj in objects:
        if not obj.name.startswith("skt_"):
            continue
        pos = obj.matrix_world.translation
        rot = basis @ obj.matrix_world.to_3x3().normalized() @ basis.transposed()
        quat = rot.to_quaternion()  # wxyz
        out[obj.name] = {"pos": [round(pos.x, 6), round(pos.z, 6), round(-pos.y, 6)],
                         "quat_wxyz": [round(quat.w, 6), round(quat.x, 6),
                                       round(quat.y, 6), round(quat.z, 6)]}
    return out


def upsert_manifest(manifest_path, name, entry):
    manifest = {"version": 1, "assets": {}}
    if os.path.exists(manifest_path):
        with open(manifest_path, encoding="utf-8") as fh:
            manifest = json.load(fh)
    manifest.setdefault("version", 1)
    manifest.setdefault("assets", {})[name] = entry
    os.makedirs(os.path.dirname(os.path.abspath(manifest_path)), exist_ok=True)
    tmp = manifest_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(_round6(manifest), fh, indent=2, sort_keys=True)
        fh.write("\n")
    os.replace(tmp, manifest_path)  # atomic


def exported_objects(scene):
    noexport = set()
    for coll in scene.collection.children_recursive if hasattr(
            scene.collection, "children_recursive") else []:
        if coll.name == "RRD_NOEXPORT":
            noexport.update(id(o) for o in coll.all_objects)
    return [o for o in scene.objects
            if not o.hide_render and id(o) not in noexport]


def main(argv):
    parser = argparse.ArgumentParser(prog="export_asset.py")
    parser.add_argument("--blend", required=True)
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--class", dest="cls", default=None)
    parser.add_argument("--report-only", action="store_true")
    parser.add_argument("--manifest", default=None)
    args = parser.parse_args(argv)  # unknown arg -> argparse exit 2

    if not os.path.isfile(args.blend):
        print("FAIL C-CLASS blend not found: %s" % args.blend)
        return 2
    if args.cls is not None and args.cls not in BUDGETS:
        print("FAIL C-CLASS unknown --class %r" % args.cls)
        return 2

    import bpy
    if bpy.app.version[:2] != (4, 0):
        print("FAIL ENV Blender %s, pin 4.0.2" % (bpy.app.version_string,))
        return 3
    try:
        import io_scene_gltf2  # noqa: F401
    except ImportError:
        print("FAIL ENV glTF addon io_scene_gltf2 missing")
        return 3
    try:
        os.makedirs(args.out_dir, exist_ok=True)
    except OSError as exc:
        print("FAIL ENV output dir unwritable: %s" % exc)
        return 3

    name = os.path.splitext(os.path.basename(args.blend))[0]
    report_path = os.path.join(args.out_dir, name + ".validate-report.json")
    glb_path = os.path.join(args.out_dir, name + ".glb")

    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(args.blend))
    scene = bpy.context.scene
    if scene.cycles:
        scene.cycles.use_denoising = False  # mandatory: no OpenImageDenoiser here

    findings = []
    rrd_class = scene.get("rrd_class")
    rrd_name = scene.get("rrd_name")
    if not rrd_class or rrd_class not in BUDGETS:
        findings.append(F("C-CLASS", "FAIL", "scene",
                          "rrd_class=%r missing/unknown, want one of %s"
                          % (rrd_class, sorted(BUDGETS))))
    elif args.cls is not None and args.cls != rrd_class:
        findings.append(F("C-CLASS", "FAIL", "scene",
                          "CLI --class %s != rrd_class %s (never override silently)"
                          % (args.cls, rrd_class)))
    if rrd_name != name:
        findings.append(F("C-CLASS", "FAIL", "scene",
                          "rrd_name=%r != blend basename %r" % (rrd_name, name)))

    objects = exported_objects(scene)
    meshes = [o for o in objects if o.type == "MESH"]
    armatures = [o for o in objects if o.type == "ARMATURE"]
    cls = rrd_class if rrd_class in BUDGETS else (args.cls or "unknown")
    counts = {"tris": 0, "tris_budget": BUDGETS[cls]["tris"] if cls in BUDGETS else 0,
              "materials": 0, "draws_est": 0, "textures": [], "bones": 0,
              "actions": [], "sockets": sorted(o.name for o in objects
                                               if o.name.startswith("skt_"))}
    aabb = {"min": [0.0, 0.0, 0.0], "max": [0.0, 0.0, 0.0]}
    glb_info = None

    if not findings:  # C-CLASS failure aborts: budgets unknown
        import rrd_checks
        import rrd_checks_mat
        import rrd_checks_rig
        ctx = dict(scene=scene, objects=objects, meshes=meshes,
                   armatures=armatures, cls=cls, budget=BUDGETS[cls])
        tris = rrd_checks.count_tris(ctx)
        mins, maxs = rrd_checks.world_aabb(meshes)
        aabb = {"min": mins, "max": maxs}
        mats = rrd_checks.distinct_materials(ctx)
        textures = rrd_checks.distinct_textures(ctx)
        counts.update(
            tris=tris, materials=len(mats), draws_est=len(mats),
            textures=[{"name": n, "size": list(textures[n].size)}
                      for n in sorted(textures)],
            bones=sum(len(a.data.bones) for a in armatures),
            actions=sorted(rrd_checks_rig.referenced_actions(ctx)))
        findings += rrd_checks.check_units(ctx)
        findings += rrd_checks.check_scale_rot_pivot_fwd(ctx)
        findings += rrd_checks.check_envelope(ctx, mins, maxs)
        findings += rrd_checks.check_geometry(ctx, tris)
        findings += rrd_checks_mat.check_materials(ctx)
        findings += rrd_checks_rig.check_rig(ctx)
        findings += rrd_checks.check_sockets(ctx, mins, maxs)

    failed = any(f["severity"] == "FAIL" for f in findings)

    if not failed and not args.report_only:
        for obj in bpy.context.view_layer.objects:
            obj.select_set(False)
        for obj in objects:
            obj.select_set(True)
        roots = [o for o in objects if o.parent is None and o.type in ("MESH", "ARMATURE")]
        bpy.context.view_layer.objects.active = (roots or objects)[0]
        bpy.ops.export_scene.gltf(
            filepath=os.path.abspath(glb_path), export_format="GLB",
            export_apply=True, export_yup=True,
            export_animations=True, export_skins=True, export_morph=False,
            export_colors=True, export_cameras=False, export_lights=False,
            export_texcoords=True, export_normals=True, export_tangents=False,
            export_materials="EXPORT", export_image_format="AUTO",
            export_extras=True, use_selection=True, use_visible=False,
            use_renderable=False, export_all_influences=False,
            export_influence_nb=4, export_frame_range=False,
            export_force_sampling=True)
        glb_findings = check_glb(glb_path, cls, label=glb_path)
        findings += glb_findings
        failed = any(f["severity"] == "FAIL" for f in findings)
        if failed:
            if os.path.exists(glb_path):
                os.remove(glb_path)  # delete partial/failed GLB
        else:
            glb_info = {"path": glb_path, "bytes": os.path.getsize(glb_path),
                        "sha256": sha256_file(glb_path)}
            if args.manifest:
                tex_est = sum(t["size"][0] * t["size"][1] * 4 // 4
                              for t in counts["textures"])  # KTX2 estimate, labelled
                upsert_manifest(args.manifest, name, {
                    "class": cls, "glb": glb_path, "sha256": glb_info["sha256"],
                    "bytes": glb_info["bytes"], "tris": counts["tris"],
                    "draws_est": counts["draws_est"], "tex_bytes_est": tex_est,
                    "sockets": socket_transforms_gltf(objects),
                    "instances_planned": 1, "report": report_path})
    elif failed and os.path.exists(glb_path):
        os.remove(glb_path)  # no stale GLB may ship after a failed validation

    findings = sort_findings(findings)
    report = {
        "asset": name, "class": cls, "blend": args.blend,
        "blender_version": bpy.app.version_string.split()[0],
        "result": "fail" if failed else "pass",
        "counts": counts, "aabb_m": aabb, "findings": findings,
        "glb": glb_info,
        "exported_at": datetime.datetime.now(datetime.timezone.utc)
        .strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    write_report(report_path, report)
    for f in findings:
        print("%s %s [%s] %s" % (f["severity"], f["id"], f["object"], f["message"]))
    if not findings:
        print("PASS ALL no findings")
    print("RESULT %s asset=%s class=%s tris=%d/%d draws_est=%d report=%s"
          % ("fail" if failed else "pass", name, cls, counts["tris"],
             counts["tris_budget"], counts["draws_est"], report_path))
    sys.stdout.flush()
    return 1 if failed else 0


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    try:
        code = main(argv)
    except SystemExit as exc:  # argparse
        code = exc.code if isinstance(exc.code, int) else 2
    sys.stdout.flush()
    os._exit(code)  # Blender swallows SystemExit codes; propagate exactly
