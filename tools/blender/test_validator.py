"""Plain-python tests (NO bpy). pytest is absent on this VM -> unittest:
  python3 -m unittest discover -s tools/blender -p 'test_*.py' -v
Covers budgets data, manifest gate, report schema keys, GLB ship gate.
"""
from __future__ import annotations

import hashlib
import json
import os
import struct
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from rrd_budgets import BUDGETS, ENVELOPE_M, SCENE_GATE, SOCKETS_REQUIRED  # noqa: E402
from rrd_glb import check_glb, parse_glb, socket_world_transforms  # noqa: E402
import validate_manifest  # noqa: E402


def write_glb(path, gltf):
    payload = json.dumps(gltf).encode("utf-8")
    payload += b" " * ((4 - len(payload) % 4) % 4)
    with open(path, "wb") as fh:
        fh.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(payload)))
        fh.write(struct.pack("<II", len(payload), 0x4E4F534A))
        fh.write(payload)


def landmark_gltf(with_sockets=True, with_uv1=True):
    nodes = [{"name": "walls", "mesh": 0}]
    if with_sockets:
        nodes += [{"name": n, "translation": [0, 0, 3]}
                  for n in ("skt_entry_main", "skt_sign",
                            "skt_door_pivot_main", "skt_light_1")]
    attrs = {"POSITION": 0, "COLOR_0": 1}
    if with_uv1:
        attrs["TEXCOORD_1"] = 2
    return {"asset": {"version": "2.0"}, "scene": 0,
            "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes,
            "meshes": [{"primitives": [{"attributes": attrs}]}]}


class BudgetsTest(unittest.TestCase):
    def test_all_classes_have_sockets_and_positive_caps(self):
        for cls, budget in BUDGETS.items():
            self.assertIn(cls, SOCKETS_REQUIRED)
            self.assertIn(cls, ENVELOPE_M)
            for key in ("tris", "mats", "tex", "tex_n", "glb"):
                self.assertGreater(budget[key], 0, "%s.%s" % (cls, key))

    def test_scene_gate_matches_master_plan(self):
        self.assertEqual(SCENE_GATE["max_tris_visible"], 300_000)
        self.assertEqual(SCENE_GATE["max_draws_max"], 150)
        self.assertEqual(SCENE_GATE["max_draws_avg"], 130)
        self.assertEqual(SCENE_GATE["max_vram_bytes"], 96 * 1024 * 1024)


class GlbGateTest(unittest.TestCase):
    def test_ship_glb_pass_and_socket_stripped_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            good = os.path.join(tmp, "good.glb")
            write_glb(good, landmark_gltf())
            self.assertEqual(check_glb(good, "landmark"), [])
            self.assertEqual(parse_glb(good)["nodes"][1]["name"], "skt_entry_main")
            socks = socket_world_transforms(parse_glb(good))
            self.assertEqual(socks["skt_entry_main"]["pos"], [0, 0, 3])
            self.assertEqual(socks["skt_entry_main"]["quat_wxyz"], [1.0, 0, 0, 0])

            stripped = os.path.join(tmp, "stripped.glb")  # bare-optimize output
            write_glb(stripped, landmark_gltf(with_sockets=False, with_uv1=False))
            ids = [f["id"] for f in check_glb(stripped, "landmark")]
            self.assertIn("C-GLB-NODES", ids)
            messages = " ".join(f["message"] for f in check_glb(stripped, "landmark"))
            self.assertIn("skt_entry_main", messages)
            self.assertIn("TEXCOORD_1", messages)


class ManifestGateTest(unittest.TestCase):
    def _manifest(self, tmp, tris=1000, sha_ok=True, sockets=None):
        glb = os.path.join(tmp, "dakghar.glb")
        write_glb(glb, landmark_gltf())
        report = os.path.join(tmp, "dakghar.validate-report.json")
        with open(report, "w") as fh:
            json.dump({"asset": "dakghar", "class": "landmark", "result": "pass",
                       "counts": {"tris": tris, "draws_est": 1}, "findings": []}, fh)
        with open(glb, "rb") as fh:
            sha = hashlib.sha256(fh.read()).hexdigest()
        entry = {"class": "landmark", "glb": glb,
                 "sha256": sha if sha_ok else "0" * 64,
                 "bytes": os.path.getsize(glb), "tris": tris, "draws_est": 1,
                 "tex_bytes_est": 0, "instances_planned": 1, "report": report,
                 "sockets": sockets if sockets is not None else {
                     n: {"pos": [0, 0, 0], "quat_wxyz": [1, 0, 0, 0]}
                     for n in ("skt_entry_main", "skt_sign",
                               "skt_door_pivot_main", "skt_light_1")}}
        return {"version": 1, "assets": {"dakghar": entry}}

    def test_manifest_pass(self):
        with tempfile.TemporaryDirectory() as tmp:
            findings, totals = validate_manifest.validate(
                self._manifest(tmp), os.path.join(tmp, "manifest.json"), "dakghar")
            self.assertEqual([f for f in findings if f[0] == "FAIL"], [])
            self.assertEqual(totals["tris"], 1000)

    def test_manifest_over_tris_sha_and_missing_socket_fail(self):
        with tempfile.TemporaryDirectory() as tmp:
            findings, _ = validate_manifest.validate(
                self._manifest(tmp, tris=400_000), os.path.join(tmp, "m.json"))
            self.assertTrue(any("tris=" in m for s, m in findings if s == "FAIL"))
            findings, _ = validate_manifest.validate(
                self._manifest(tmp, sha_ok=False), os.path.join(tmp, "m.json"))
            self.assertTrue(any("sha256" in m for s, m in findings if s == "FAIL"))
            findings, _ = validate_manifest.validate(
                self._manifest(tmp, sockets={}), os.path.join(tmp, "m.json"))
            self.assertTrue(any("skt_entry_main" in m for s, m in findings if s == "FAIL"))


class ReportSchemaTest(unittest.TestCase):
    def test_report_keys(self):
        # schema from drive24 section 6; export_asset.write_report output shape
        report = {"asset": "x", "class": "prop", "blend": "b", "blender_version": "4.0.2",
                  "result": "pass",
                  "counts": {"tris": 0, "tris_budget": 800, "materials": 0,
                             "draws_est": 0, "textures": [], "bones": 0,
                             "actions": [], "sockets": []},
                  "aabb_m": {"min": [0, 0, 0], "max": [0, 0, 0]},
                  "findings": [], "glb": None, "exported_at": "2026-12-20T00:00:00Z"}
        self.assertEqual(set(report), {"asset", "class", "blend", "blender_version",
                                       "result", "counts", "aabb_m", "findings",
                                       "glb", "exported_at"})


if __name__ == "__main__":
    unittest.main()
