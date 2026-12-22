"""Post-optimize ship gate + manifest finalization (drive25/w19.md checklist 2).

Plain Python 3.10, NO bpy:
  python3 tools/blender/finalize_ship.py --ship assets_ship/<name>.glb \
      --report assets_out/<name>.validate-report.json \
      --manifest assets_ship/manifest.json

Re-runs C-GLB-NODES + C-GLB-SIZE on the SHIP glb (bare gltf-transform optimize
deletes skt_* empties and prunes TEXCOORD_1 -- checking only the pre-optimize
GLB is exactly how that would ship). On FAIL: deletes the ship GLB, exit 1,
manifest untouched. On pass: manifest entry glb/sha256/bytes/sockets are
rewritten from the ship file itself (socket transforms read from ship GLB,
not assets_out), exit 0.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rrd_glb import check_glb, parse_glb, socket_world_transforms  # noqa: E402


def sha256_file(path):
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main(argv=None):
    parser = argparse.ArgumentParser(prog="finalize_ship.py")
    parser.add_argument("--ship", required=True)
    parser.add_argument("--report", required=True)
    parser.add_argument("--manifest", required=True)
    args = parser.parse_args(argv)
    try:
        with open(args.report, encoding="utf-8") as fh:
            report = json.load(fh)
        with open(args.manifest, encoding="utf-8") as fh:
            manifest = json.load(fh)
    except (OSError, ValueError) as exc:
        print("FAIL finalize_ship unreadable report/manifest: %s" % exc)
        return 2
    name, cls = report["asset"], report["class"]
    if not os.path.isfile(args.ship):
        print("FAIL C-GLB-NODES ship glb missing: %s" % args.ship)
        return 1
    findings = check_glb(args.ship, cls, label=args.ship)
    if findings:
        for f in findings:
            print("%s %s [%s] %s" % (f["severity"], f["id"], f["object"], f["message"]))
        os.remove(args.ship)  # FAIL deletes ship GLB (drive25 checklist 2)
        print("RESULT fail asset=%s ship=%s deleted" % (name, args.ship))
        return 1
    entry = manifest.setdefault("assets", {}).setdefault(name, {})
    entry.update({
        "class": cls, "glb": args.ship, "sha256": sha256_file(args.ship),
        "bytes": os.path.getsize(args.ship),
        "sockets": socket_world_transforms(parse_glb(args.ship)),
        "report": args.report,
    })
    entry.setdefault("tris", report["counts"]["tris"])
    entry.setdefault("draws_est", report["counts"]["draws_est"])
    entry.setdefault("tex_bytes_est", 0)
    entry.setdefault("instances_planned", 1)
    tmp = args.manifest + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2, sort_keys=True)
        fh.write("\n")
    os.replace(tmp, args.manifest)
    print("PASS C-GLB-NODES ship sockets=%s" % sorted(entry["sockets"]))
    print("RESULT pass asset=%s class=%s ship=%s bytes=%d"
          % (name, cls, args.ship, entry["bytes"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
