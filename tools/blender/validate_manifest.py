"""Scene-level budget gate over manifest.json (drive24/w19.md section 8).
Plain Python 3.10, NO bpy:
  python3 tools/blender/validate_manifest.py assets_ship/manifest.json [--slice dakghar]
Exit 0 pass / 1 gate fail / 2 usage or unreadable manifest.
Draws: house/prop/foliage instanced -> counted once; other classes per instance.
Ship-total cap (25MB) is the Dakghar-slice cap: enforced only with --slice.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rrd_budgets import (BUDGETS, INSTANCED_CLASSES, SCENE_GATE,  # noqa: E402
                         SOCKETS_REQUIRED, SOCKET_PREFIX_REQUIRED)


def resolve(path, manifest_path):
    """Manifest paths are repo-relative; try cwd, then manifest dir's parent."""
    candidates = [path,
                  os.path.join(os.path.dirname(os.path.abspath(manifest_path)),
                               "..", path),
                  os.path.join(os.path.dirname(os.path.abspath(manifest_path)), path)]
    for cand in candidates:
        if os.path.isfile(cand):
            return cand
    return None


def sha256_file(path):
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def validate(manifest, manifest_path, slice_name=None):
    """Return (findings, totals). findings: list of (severity, message)."""
    findings = []
    assets = manifest.get("assets", {})
    if manifest.get("version") != 1:
        findings.append(("FAIL", "manifest version=%r, want 1" % manifest.get("version")))
    tris = draws = vram = ship = 0
    for name in sorted(assets):
        entry = assets[name]
        cls = entry.get("class")
        instances = int(entry.get("instances_planned", 1))
        if cls not in BUDGETS:
            findings.append(("FAIL", "%s: unknown class %r" % (name, cls)))
            continue
        tris += int(entry.get("tris", 0)) * instances
        draws += int(entry.get("draws_est", 0)) * (1 if cls in INSTANCED_CLASSES
                                                   else instances)
        vram += int(entry.get("tex_bytes_est", 0))
        ship += int(entry.get("bytes", 0))
        glb = resolve(entry.get("glb", ""), manifest_path)
        if glb is None:
            findings.append(("FAIL", "%s: glb %r not found" % (name, entry.get("glb"))))
        elif entry.get("sha256") != sha256_file(glb):
            findings.append(("FAIL", "%s: sha256 mismatch for %s "
                             "(manifest stale vs ship file)" % (name, entry.get("glb"))))
        report_path = resolve(entry.get("report", ""), manifest_path)
        if report_path is None:
            findings.append(("FAIL", "%s: report %r not found" % (name, entry.get("report"))))
        else:
            with open(report_path, encoding="utf-8") as fh:
                if json.load(fh).get("result") != "pass":
                    findings.append(("FAIL", "%s: report result != pass" % name))
        sockets = entry.get("sockets", {})
        for sock in SOCKETS_REQUIRED.get(cls, []):
            if sock not in sockets:
                findings.append(("FAIL", "%s: required socket %s missing from "
                                 "manifest entry" % (name, sock)))
        for prefix in SOCKET_PREFIX_REQUIRED.get(cls, []):
            if not any(s.startswith(prefix) for s in sockets):
                findings.append(("FAIL", "%s: no socket with prefix %s" % (name, prefix)))
    gate = SCENE_GATE
    if tris > gate["max_tris_visible"]:
        findings.append(("FAIL", "tris=%d/%d over scene gate"
                         % (tris, gate["max_tris_visible"])))
    if draws > gate["max_draws_max"]:
        findings.append(("FAIL", "draws=%d/%d over scene gate"
                         % (draws, gate["max_draws_max"])))
    elif draws > gate["max_draws_avg"]:
        findings.append(("WARN", "draws=%d over avg target %d (max %d)"
                         % (draws, gate["max_draws_avg"], gate["max_draws_max"])))
    if vram > gate["max_vram_bytes"]:
        findings.append(("FAIL", "vram_est=%d/%d bytes over scene gate"
                         % (vram, gate["max_vram_bytes"])))
    if slice_name and ship > gate["max_ship_glb_total_dakghar_slice"]:
        findings.append(("FAIL", "ship=%d/%d bytes over %s slice cap"
                         % (ship, gate["max_ship_glb_total_dakghar_slice"], slice_name)))
    totals = dict(tris=tris, draws=draws, vram=vram, ship=ship)
    return findings, totals


def main(argv=None):
    parser = argparse.ArgumentParser(prog="validate_manifest.py")
    parser.add_argument("manifest")
    parser.add_argument("--slice", dest="slice_name", default=None)
    args = parser.parse_args(argv)
    try:
        with open(args.manifest, encoding="utf-8") as fh:
            manifest = json.load(fh)
    except (OSError, ValueError) as exc:
        print("FAIL manifest unreadable: %s" % exc)
        return 2
    findings, totals = validate(manifest, args.manifest, args.slice_name)
    for severity, message in sorted(findings, key=lambda f: f[0] != "FAIL"):
        print("%s %s" % (severity, message))
    failed = any(s == "FAIL" for s, _ in findings)
    gate = SCENE_GATE
    print("RESULT %s tris=%d/%d draws=%d/%d vram_mb=%.1f/%d ship_mb=%.2f/%d"
          % ("fail" if failed else "pass", totals["tris"], gate["max_tris_visible"],
             totals["draws"], gate["max_draws_max"],
             totals["vram"] / (1024 * 1024), gate["max_vram_bytes"] // (1024 * 1024),
             totals["ship"] / 1_000_000,
             gate["max_ship_glb_total_dakghar_slice"] // 1_000_000))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
