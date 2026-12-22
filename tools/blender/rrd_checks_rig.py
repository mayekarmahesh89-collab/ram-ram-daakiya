"""Rig/animation checks (drive24/w19.md section 5). Runs INSIDE Blender 4.0.2.
4.0 API only: action.fcurves (no layered Actions), mesh.color_attributes.
"""
from __future__ import annotations

import math
import re

from rrd_budgets import (ACTIONS_APPROVED, ACTIONS_LOOP, ACTIONS_ROOT_MOTION_OK,
                         BONES_APPROVED, RIG_REQUIRED_CLASSES, VEHICLE_CLASSES)
from rrd_glb import finding

F = finding
_JIGGLE_RE = re.compile(r"^jiggle_[a-z0-9_]+$")


def referenced_actions(ctx):
    actions = {}
    for arm in ctx["armatures"]:
        anim = arm.animation_data
        if anim is None:
            continue
        if anim.action is not None:
            actions[anim.action.name] = anim.action
        for track in anim.nla_tracks:
            for strip in track.strips:
                if strip.action is not None:
                    actions[strip.action.name] = strip.action
    return actions


def check_rig(ctx):
    out = []
    scene = ctx["scene"]
    if scene.render.fps != 30:
        out.append(F("C-ACTION-FPS", "FAIL", "scene",
                     "scene.render.fps=%d, want 30 (Blender factory default is 24; "
                     "set it explicitly)" % scene.render.fps, scene.render.fps, 30))
    if not ctx["armatures"]:
        if ctx["cls"] in RIG_REQUIRED_CLASSES:
            out.append(F("C-RIG-MISSING", "FAIL", ctx["cls"],
                         "class %s must have an armature, none in exported set"
                         % ctx["cls"]))
        return out
    out.extend(_check_bones(ctx))
    out.extend(_check_weights(ctx))
    actions = referenced_actions(ctx)
    for name, action in sorted(actions.items()):
        if name not in ACTIONS_APPROVED:
            out.append(F("C-ACTIONS", "FAIL", name,
                         "action %r not in approved %s (.001 duplicates also fail)"
                         % (name, sorted(ACTIONS_APPROVED))))
        start, end = action.frame_range
        if end - start < 1:  # length >= 2 frames inclusive
            out.append(F("C-ACTION-FPS", "FAIL", name,
                         "action frame range %.1f..%.1f length <2" % (start, end)))
        out.extend(_check_action_curves(ctx, name, action))
    out.extend(_check_loop_seams(ctx, actions))
    return out


def _check_bones(ctx):
    out = []
    total = 0
    for arm in ctx["armatures"]:
        bones = [b.name for b in arm.data.bones]
        total += len(bones)
        for bone in bones:
            if ctx["cls"] in VEHICLE_CLASSES:
                ok = bool(_JIGGLE_RE.match(bone))
                want = "^jiggle_[a-z0-9_]+$"
            else:
                ok = bone in BONES_APPROVED
                want = "approved set %s" % sorted(BONES_APPROVED)
            if not ok:
                out.append(F("C-BONES", "FAIL", bone,
                             "bone %r not in %s (no finger bones)" % (bone, want)))
    if total > ctx["budget"]["bones"]:
        out.append(F("C-BONES", "FAIL", ctx["cls"],
                     "bones=%d/%d" % (total, ctx["budget"]["bones"]),
                     total, ctx["budget"]["bones"]))
    return out


def _check_weights(ctx):
    out = []
    bone_names = {b.name for arm in ctx["armatures"] for b in arm.data.bones}
    for obj in ctx["meshes"]:
        skinned = any(m.type == "ARMATURE" for m in obj.modifiers) or bool(obj.vertex_groups)
        if not skinned:
            if ctx["cls"] in RIG_REQUIRED_CLASSES:
                out.append(F("C-WEIGHTS", "FAIL", obj.name,
                             "mesh has no armature modifier/vertex groups on "
                             "rig-required class %s" % ctx["cls"]))
            continue
        group_names = {g.index: g.name for g in obj.vertex_groups}
        for name in group_names.values():
            if name not in bone_names:
                out.append(F("C-WEIGHTS", "FAIL", obj.name,
                             "vertex group %r matches no bone" % name))
        over, bad_sum, unweighted = 0, 0, 0
        for vert in obj.data.vertices:
            weights = [g.weight for g in vert.groups if g.weight > 0.0]
            if len(weights) > 4:
                over += 1
            if not weights:
                unweighted += 1
            elif abs(sum(weights) - 1.0) > 0.01:
                bad_sum += 1
        if over:
            out.append(F("C-WEIGHTS", "FAIL", obj.name,
                         "%d verts with >4 influences" % over, over, 0))
        if bad_sum:
            out.append(F("C-WEIGHTS", "FAIL", obj.name,
                         "%d verts weights sum != 1.0+-0.01" % bad_sum, bad_sum, 0))
        if unweighted and ctx["cls"] in RIG_REQUIRED_CLASSES:
            out.append(F("C-WEIGHTS", "FAIL", obj.name,
                         "%d unweighted verts on %s" % (unweighted, ctx["cls"]),
                         unweighted, 0))
    return out


def _check_action_curves(ctx, name, action):
    out = []
    for fcurve in action.fcurves:  # 4.0 API
        if fcurve.data_path.endswith(".scale") and "pose.bones" in fcurve.data_path:
            out.append(F("C-BONESCALE", "WARN", name,
                         "scale fcurve %s breaks IK <5mm" % fcurve.data_path))
    if name in ACTIONS_ROOT_MOTION_OK:
        return out
    for bone in ("root", "hips"):
        needle = 'pose.bones["%s"].location' % bone
        for fcurve in action.fcurves:
            if needle in fcurve.data_path:
                values = [kp.co[1] for kp in fcurve.keyframe_points]
                if values and max(values) - min(values) > 0.01:
                    out.append(F("C-ROOTMOTION", "FAIL", name,
                                 "%s location axis %d range=%.3fm > 0.01m "
                                 "(root motion only in %s)"
                                 % (bone, fcurve.array_index,
                                    max(values) - min(values),
                                    sorted(ACTIONS_ROOT_MOTION_OK)),
                                 round(max(values) - min(values), 6), 0.01))
    return out


def _check_loop_seams(ctx, actions):
    """idle/walk/run first-vs-last pose diff <=2deg (clock-spin/pose-pop detector)."""
    out = []
    scene = ctx["scene"]
    original_frame = scene.frame_current
    try:
        for name in sorted(ACTIONS_LOOP & set(actions)):
            action = actions[name]
            start, end = int(action.frame_range[0]), int(action.frame_range[1])
            poses = []
            for arm in ctx["armatures"]:
                if arm.animation_data is None:
                    continue
                prev_action = arm.animation_data.action
                arm.animation_data.action = action
                frames = []
                for frame in (start, end):
                    scene.frame_set(frame)
                    frames.append({pb.name: pb.rotation_quaternion.copy()
                                   for pb in arm.pose.bones})
                arm.animation_data.action = prev_action
                poses.append(frames)
            worst, worst_bone = 0.0, None
            for first, last in poses:
                for bone, quat in first.items():
                    if bone in last:
                        angle = math.degrees(quat.rotation_difference(last[bone]).angle)
                        if angle > worst:
                            worst, worst_bone = angle, bone
            if worst > 2.0:
                out.append(F("C-LOOPSEAM", "FAIL", name,
                             "loop seam max bone angle diff=%.2fdeg on %s "
                             "(frames %d vs %d), want <=2deg"
                             % (worst, worst_bone, start, end), round(worst, 3), 2.0))
    finally:
        scene.frame_set(original_frame)
    return out
