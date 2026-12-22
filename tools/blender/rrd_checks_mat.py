"""Material/texture checks (drive24/w19.md section 5). Runs INSIDE Blender
4.0.2. Split from rrd_checks.py for the 300-LOC module cap.
"""
from __future__ import annotations

import os

from rrd_checks import distinct_materials, distinct_textures
from rrd_glb import finding

F = finding


def check_materials(ctx):
    out = []
    mats = distinct_materials(ctx)
    if len(mats) > ctx["budget"]["mats"]:
        out.append(F("C-MATS", "FAIL", ctx["cls"],
                     "materials=%d/%d (draw-call proxy)" % (len(mats), ctx["budget"]["mats"]),
                     len(mats), ctx["budget"]["mats"]))
    for obj in ctx["meshes"]:
        if not [m for m in obj.data.materials if m is not None]:
            out.append(F("C-MAT-PRINCIPLED", "FAIL", obj.name, "mesh has no material"))
    allow_alpha = bool(ctx["scene"].get("rrd_allow_alpha", False))
    emissive_ok = bool(ctx["scene"].get("rrd_emissive", False))
    for mat in mats.values():
        if not mat.use_nodes or mat.node_tree is None:
            out.append(F("C-MAT-PRINCIPLED", "FAIL", mat.name, "material has no node tree"))
            continue
        bsdfs = [n for n in mat.node_tree.nodes if n.type.startswith("BSDF_")]
        principled = [n for n in bsdfs if n.type == "BSDF_PRINCIPLED"]
        if len(principled) != 1 or len(bsdfs) != 1:
            out.append(F("C-MAT-PRINCIPLED", "FAIL", mat.name,
                         "BSDF nodes=%s, want exactly one Principled"
                         % [n.type for n in bsdfs]))
            continue
        node = principled[0]
        metal = node.inputs["Metallic"].default_value
        rough = node.inputs["Roughness"].default_value
        if metal > 0.9 and rough < 0.2 and not mat.name.endswith("_chrome"):
            out.append(F("C-MAT-METAL", "FAIL", mat.name,
                         "Metallic=%.2f Roughness=%.2f mirror metal; rename "
                         "*_chrome if intended" % (metal, rough)))
        # 4.0 Principled default Emission Strength is 1.0 with black emission
        # colour, so strength alone would fail every default material.
        strength_in = node.inputs.get("Emission Strength")
        color_in = node.inputs.get("Emission Color") or node.inputs.get("Emission")
        if strength_in is not None and color_in is not None and not emissive_ok:
            strength = strength_in.default_value
            rgb = color_in.default_value[:3]
            linked = bool(color_in.links) or bool(strength_in.links)
            if strength > 0 and (linked or max(rgb) > 0.001):
                out.append(F("C-MAT-EMISSIVE", "FAIL", mat.name,
                             "emission strength=%.2f colour=%s but scene "
                             "rrd_emissive is not True"
                             % (strength, tuple(round(v, 3) for v in rgb))))
        blend = getattr(mat, "blend_method", "OPAQUE")
        if blend == "BLEND" and not allow_alpha:
            out.append(F("C-MAT-ALPHA", "FAIL", mat.name,
                         "blend_method=BLEND but rrd_allow_alpha is not True"))
        if ctx["cls"] == "foliage" and (
                blend != "CLIP" or abs(getattr(mat, "alpha_threshold", 0.5) - 0.5) > 0.01):
            out.append(F("C-MAT-ALPHA", "WARN", mat.name,
                         "foliage wants blend_method=CLIP alpha_threshold=0.5, "
                         "got %s/%.2f" % (blend, getattr(mat, "alpha_threshold", 0.0))))
    out.extend(_check_textures(ctx))
    return out


def _check_textures(ctx):
    out = []
    images = distinct_textures(ctx)
    if len(images) > ctx["budget"]["tex_n"]:
        out.append(F("C-TEX", "FAIL", ctx["cls"],
                     "textures=%d/%d distinct images" % (len(images), ctx["budget"]["tex_n"]),
                     len(images), ctx["budget"]["tex_n"]))
    for img in images.values():
        w, h = img.size
        cap = ctx["budget"]["tex"]
        if max(w, h) > cap or w == 0 or h == 0 or (w & (w - 1)) or (h & (h - 1)):
            out.append(F("C-TEX", "FAIL", img.name,
                         "size=%dx%d, want power-of-two <=%d" % (w, h, cap),
                         max(w, h), cap))
        packed = getattr(img, "packed_file", None) is not None
        path = os.path.normpath(img.filepath) if img.filepath else ""
        if not packed and "assets_src" not in path.split(os.sep):
            out.append(F("C-TEX", "FAIL", img.name,
                         "image not packed and filepath %r not inside assets_src/ "
                         "(no external absolute paths)" % img.filepath))
    return out


