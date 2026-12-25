#!/usr/bin/env python3
"""Restore/refresh GLB licence metadata + de-brand internal names (JSON only).

META lives in tools/provenance.json (same table as tools/credits-gate.mjs).
This script does not keep a second copy of titles, sources, or measured
claims.

Rewrites asset.copyright + asset.extras. BIN chunk bytes are preserved
verbatim (no geometry/texture change). Also renames internal brand names
in node, material, and image name fields (tacoma/vespa/nadia plus
tex_haryana_rusty / tex_thar_*). Suffixes that drive material
classification in src/world/assets.ts (body/glass/*lights/brake/reverse/
turnsignal) are preserved. The required CC BY title/source in
asset.copyright/extras keeps the original work title — that is
attribution, not branding.

Usage:
  python tools/restore-glb-credits.py <in_dir> <out_dir>
  python tools/restore-glb-credits.py --check <dir>
"""
import json, struct, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TABLE = json.loads((ROOT / "tools" / "provenance.json").read_text(encoding="utf-8"))
META = {
    a["file"]: (a["title"], a["author"], a["license"], a["source"], a["modifications"])
    for a in TABLE["assets"]
}
REWRITES = [tuple(pair) for pair in TABLE.get("nameRewrites", [])]
BRAND = tuple(TABLE.get("brand", []))

def read_glb(path):
    d = Path(path).read_bytes()
    assert d[:4] == b"glTF", f"{path}: not GLB"
    clen, ctype = struct.unpack("<I4s", d[12:20]); assert ctype == b"JSON"
    j = json.loads(d[20:20+clen]); off = 20 + clen
    blen, btype = struct.unpack("<I4s", d[off:off+8]); assert btype == b"BIN\x00"
    return j, d[off+8:off+8+blen]

def write_glb(path, j, binchunk):
    js = json.dumps(j, separators=(",", ":")).encode()
    js += b" " * ((4 - len(js) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(binchunk)
    Path(path).write_bytes(struct.pack("<III", 0x46546C67, 2, total)
        + struct.pack("<I4s", len(js), b"JSON") + js
        + struct.pack("<I4s", len(binchunk), b"BIN\x00") + binchunk)

def debrand(name):
    n = name
    for old, new in REWRITES:
        n = n.replace(old, new)
    return n

def walk_names(j, rename=False):
    hits = []
    def walk(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if k == "name" and isinstance(v, str):
                    if any(b in v.lower() for b in BRAND):
                        hits.append(v)
                    if rename:
                        o[k] = debrand(v)
                else:
                    walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk({k: v for k, v in j.items() if k != "asset"})
    return hits

def check(d):
    bad = 0
    names = sorted(META)
    for name in names:
        p = Path(d) / name
        if not p.exists():
            print("MISSING", name); bad += 1; continue
        j, _ = read_glb(p); a = j.get("asset", {}); ex = a.get("extras") or {}
        title, author, lic, source, mods = META[name]
        brands = walk_names(j)
        ok = (a.get("copyright") == f'"{title}" by {author}, {lic}'
              and ex.get("title") == title and ex.get("author") == author
              and ex.get("license") == lic and ex.get("source") == source
              and ex.get("modifications") == mods
              and not brands)
        print(("OK  " if ok else "FAIL"), name,
              "" if ok else f"copyright={a.get('copyright')!r} extras={ex!r} brand_names={brands!r}")
        bad += 0 if ok else 1
    print(f"{len(names) - bad}/{len(names)} OK")
    return bad

if __name__ == "__main__":
    if sys.argv[1] == "--check":
        sys.exit(1 if check(sys.argv[2]) else 0)
    src, dst = Path(sys.argv[1]), Path(sys.argv[2]); dst.mkdir(parents=True, exist_ok=True)
    for name in sorted(META):
        j, binchunk = read_glb(src / name)
        title, author, lic, source, mods = META[name]
        j.setdefault("asset", {})["copyright"] = f'"{title}" by {author}, {lic}'
        j["asset"]["extras"] = {"title": title, "author": author, "license": lic,
                                "source": source, "modifications": mods}
        before = walk_names(j)
        walk_names(j, rename=True)
        write_glb(dst / name, j, binchunk)
        print("patched", name, (dst / name).stat().st_size, "renamed" if before else "")
    sys.exit(1 if check(dst) else 0)
