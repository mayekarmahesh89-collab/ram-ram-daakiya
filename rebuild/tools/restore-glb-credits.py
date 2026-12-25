#!/usr/bin/env python3
"""Restore/refresh GLB licence metadata + de-brand internal names (JSON only).

Drive32 w25 integrator version of w22 restore_glb_credits.py (META unchanged).

Drive30 Blender re-export (door/rim splits) stripped asset.copyright/extras
from pickup/truck/tractor; Drive31 texture pass kept them stripped and made
several Drive29 modification notes stale (texture sizes). This script rewrites
asset.copyright + asset.extras on COPIES; BIN chunk bytes are preserved
verbatim (no geometry/texture change, no scooter repaint -- already painted
out in Drive29, atlas since downscaled 512->384).

Usage:
  restore_glb_credits.py <in_dir> <out_dir>
  restore_glb_credits.py --check <dir>   # exit 1 if any of 15 incomplete/stale
Integrator: run on FINAL public/assets LAST (after any Blender re-export),
copy output over. --check is wired into npm test; bundle.mjs independently
refuses to inline a GLB whose asset.copyright/extras are missing, so the
next Blender re-export cannot silently strip notices again.

Also renames internal brand names (pickup tacoma_* -> pickup_*,
pickup_tacoma -> pickup_root, scooter nadia_vespa_* -> scooter_*,
veh_scooter_nadia_lod0 -> veh_scooter_lod0). Suffixes that drive material
classification in src/world/assets.ts (body/glass/*lights/brake/reverse/
turnsignal) are preserved; no code references the old names (grep-verified
Drive31). The required CC BY title/source in asset.copyright/extras keeps
the original work title -- that is attribution, not branding.
"""
import json, struct, sys
from pathlib import Path

CCBY = "CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/)"
CC0 = "CC0-1.0 (https://creativecommons.org/publicdomain/zero/1.0/)"

META = {
 "hero.glb": ("baloch men with turban realistic model",
   "ALVID GD (https://sketchfab.com/ALVIDGD)", CCBY, "https://sketchfab.com/ALVIDGD",
   "rigged (incl. cloth bones), rescaled, textures downscaled, pagdi recoloured, "
   "original satchel/letters added, idle/walk/run clips baked"),
 "pickup.glb": ("Toyota Tacoma TRD", "LagzDesign (https://sketchfab.com/LagzDesign)", CCBY,
   "https://sketchfab.com/3d-models/toyota-tacoma-trd-f13b2c73a13147a69a6d2a83f72b2505",
   "repainted/weathered maroon-rust, rescaled, driver door split on hinge, "
   "tyre texture downscaled; no brand badges on shipped model"),
 "truck.glb": ("RUSTY TRUCK", "randombug (https://sketchfab.com/randombug)", CCBY,
   "https://sketchfab.com/3d-models/rusty-truck-0e44906698d74142a58cd90addbba927",
   "body merged, wheels split/repivoted, driver door cut/split on hinge, rescaled, "
   "lettering bands + plate painted over, texture downscaled"),
 "tractor.glb": ("Tractor", "le0tard (https://sketchfab.com/le0tard)", CCBY,
   "https://sketchfab.com/3d-models/tractor-278fc1e0516c401eba358d3aa2e55635",
   "wheels split/repivoted, steering rim split, decimated 24759->16638 tris, "
   "colour grade, textures downscaled to 256/128"),
 "scooter.glb": ("Old Scooter", "Nadia Ribitis (https://sketchfab.com/ribitis)", CCBY,
   "https://sketchfab.com/3d-models/old-scooter-5e9b5072b2224ba982366490ad5f31d9",
   "plinth dropped, wheels/steer split, steering straightened, rescaled, "
   "plate/badge/sticker marks painted out, texture downscaled to 384"),
 "auto.glb": ("Autorikshaw - Indian Tuk Tuk",
   "bhagathartworks (https://sketchfab.com/bhagathartworks)", CCBY,
   "https://sketchfab.com/3d-models/autorikshaw-indian-tuk-tuk-5775d012693741008acff9dad410e92d",
   "wheels split/repivoted, dusty weathering, texture downscaled to 512; handlebar, steering column and grips authored in-house and added (source model had no usable handlebar); Drive95 integrator bundle-fit: simplified to 6238 tris, textures 256, EXT_meshopt_compression+KHR_mesh_quantization"),
 "willys.glb": ("Willys jeep RIGGED",
   "flossycat (https://sketchfab.com/Ahmed.Mahmoud1)", CCBY,
   "https://sketchfab.com/3d-models/willys-jeep-rigged-8630ce940c884057a82c9cd39998fd53",
   "re-axed nose -Z, rescaled, decimated, wheels split/repivoted, dusty weathering, textures downscaled to 512; Drive95 integrator bundle-fit: simplified to 12555 tris, textures 256, EXT_meshopt_compression+KHR_mesh_quantization"),
 "ttruck.glb": ("2515 truck (de-badged)",
   "danieljorge435 (https://sketchfab.com/danieljorge435)", CCBY,
   "https://sketchfab.com/3d-models/tata-2515-be4e08a68a0441f8a41619c3abd73a3a",
   "de-badged/genericised, un-rotated, rescaled, decimated, wheels split/repivoted, dusty weathering, textures downscaled to 512; Drive95 integrator bundle-fit: simplified to 13723 tris, textures 256, EXT_meshopt_compression+KHR_mesh_quantization"),
 "house-a.glb": ("Rural Brick House with Barn and Chicken Coop",
   "Vitalii.Sandula (https://sketchfab.com/Vitalii.Sandula)", CCBY,
   "https://sketchfab.com/3d-models/rural-brick-house-with-barn-and-chicken-coop-4708a315b2ff42d08c55c6f5d5ca7c21",
   "tint variant A, rescaled, textures downscaled to 512/256 atlases"),
 "dakghar.glb": ("Dakghar (Sarsonpur post office)", "Ram Ram, Daakiya! team",
   "Original work, all rights reserved", "in-house procedural model (Drive32 w24 build, w88 re-export, Drive34 rebase)",
   "sign textures rendered with Noto Sans Devanagari (SIL OFL 1.1) and DejaVu Sans (permissive); generic postal signage, no third-party model or texture assets"),
 "sedan.glb": ("Calicut 3D Pack — Kerala taxi",
   "Digiboy (https://digiboy.in)", CCBY, "https://digiboy.in",
   "mirrored to right-hand drive, re-axed to nose -Z, static parts merged, wheels/steering/door repivoted, repainted/weathered, plate/text painted out"),
 "lorry.glb": ("Calicut 3D Pack — Kerala mini truck",
   "Digiboy (https://digiboy.in)", CCBY, "https://digiboy.in",
   "mirrored to right-hand drive, re-axed to nose -Z, static parts merged, wheels/steering/door repivoted, repainted/weathered, plate/text painted out"),
 "bike.glb": ("Calicut 3D Pack — Kerala motorcycle",
   "Digiboy (https://digiboy.in)", CCBY, "https://digiboy.in",
   "mirrored to right-hand drive, re-axed to nose -Z, static parts merged, wheels/steering/door repivoted, repainted/weathered, plate/text painted out"),
 "bus.glb": ("Indian State Transport Bus", "Mint (https://mint.gg)", CC0, "https://mint.gg/free-3d-models/indian-state-transport-bus", "Haryana Roadways repaint/weathering, wheels split/repivoted, rescaled to 2.5x3.1x9.11m"),
 "thar.glb": ("Off-Road 4x4 Vehicle", "Mint (https://mint.gg)", CC0, "https://mint.gg/free-3d-models/off-road-4x4-vehicle", "rusty repaint, wheels separated/repivoted, scaled"),
 "ptruck.glb": ("Pakistani Decorated Truck", "Mint (https://mint.gg)", CC0, "https://mint.gg/free-3d-models/pakistani-decorated-truck", "dust/rust patina, wheels separated/repivoted, scaled"),
 "rpickup.glb": ("Rusty Old Pickup Truck", "Mint (https://mint.gg)", CC0, "https://mint.gg/free-3d-models/rusty-old-pickup-truck", "rusty repaint, wheels split/repivoted, rescaled, lifted +0.35m"),
 "horse.glb": ("Animated Rigged Horse With Saddle", "Ayan (https://sketchfab.com/ayanahmadbutt)", CCBY, "https://sketchfab.com/3d-models/animated-rigged-horse-with-saddle-b08743c2c4734fb98a4e0a2f5767c318", "decimated 32124->11638 tris, parts merged by material (bay coat/saddle leather/dark tack), coat lightened from near-black maroon to dusty bay, rescaled x0.41 to real metres (2.29x2.07m, saddle top 1.60m), head +Z, ground Y=0; single gallop clip retimed/weight-blended for walk/trot/canter in code; Drive95 integrator bundle-fit: simplified to 6499 tris, textures 256, EXT_meshopt_compression+KHR_mesh_quantization"),
 "cow.glb": ("Cow", "kenchoo (https://sketchfab.com/kenchoo), after Zainnaufal (https://skfb.ly/oOQCO, original deleted)", CCBY, "https://sketchfab.com/3d-models/cow-4fe2c9d43532498081a30f1794758954", "decimated 29345->9999 tris, morph targets dropped, diffuse downscaled to 512 and dust-regraded (desat/warm/cream lift), normal/occlusion maps dropped, rescaled to 1.40m tall, head +Z, ground Y=0; source clip is idle/graze only, walk leg-swing added procedurally in code; Drive95 integrator bundle-fit: simplified to 5998 tris, textures 256, EXT_meshopt_compression+KHR_mesh_quantization"),
 "dog.glb": ("Gray Wolf (Northwestern Wolf) Rigged, Animated", "Animal Animator (https://sketchfab.com/animalanimator), AnimalAnimator.com", "Attribution License (credit and link AnimalAnimator.com; CC BY 4.0 not asserted, licence screenshot owed)", "https://sketchfab.com/3d-models/gray-wolf-northwestern-wolf-rigged-animated-747ff8f2e4ca4a4c8df2ae315db97c7b", "converted to Indian street dog: decimated 271237->26400 tris, fur shells merged, diffuse downscaled to 512 and tan dusty retexture (desat/warm), normal/roughness/occlusion maps dropped, rescaled to 0.70m tall, head +Z, ground Y=0, 6 of 10 clips kept (idle/walk/trot/gallop/sniff/sit); Drive95 integrator bundle-fit: simplified to 15506 tris, textures 256, EXT_meshopt_compression+KHR_mesh_quantization"),
 "camel.glb": ("Camel (Download the original glb)", "kenchoo (https://sketchfab.com/kenchoo), after yankobe (https://skfb.ly/oOOyz, original deleted)", CCBY, "https://sketchfab.com/3d-models/camel-download-the-original-glb-05a0854fb54d4e34a100016545cc69e5", "decimated 79165->11979 tris, morph targets dropped, diffuse downscaled to 512 and sandy dust-regraded, teeth/tongue/eyes merged to one dark material, rescaled to 2.17m tall, head +Z, ground Y=0; replaces Drive94 static Mint camel; Drive95 integrator bundle-fit: simplified to 6586 tris, textures 256, EXT_meshopt_compression+KHR_mesh_quantization"),
 "cycle.glb": ("Delivery Bicycle (Canal Town and Windmill)", "3DAssets.dev", CC0,
   "https://3dassets.dev/assets/canal-town-and-windmill-delivery-bicycle-13493bc2",
   "repainted, fork/bar split to steer, crate/sack resized, rescaled, textures downscaled"),
}
for _n in ["npc-dadi.glb","npc-farmer.glb","npc-postman.glb","npc-shopkeeper.glb","npc-woman.glb"]:
    META[_n] = ("Universal Base Characters + Universal Animation Library (derivative)",
      "Quaternius (https://quaternius.itch.io/universal-base-characters)", CC0,
      "https://quaternius.itch.io/universal-base-characters",
      "clothing/hair/colours/proportions built in-house, clips retargeted/transplanted")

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

BRAND = ("tacoma", "vespa", "nadia")
def debrand(name):
    n = name.replace("pickup_tacoma", "pickup_root")
    n = n.replace("tacoma_", "pickup_").replace("_tacoma", "_pickup")
    n = n.replace("nadia_vespa_", "scooter_").replace("_nadia", "")
    n = n.replace("nadia_", "").replace("vespa_", "scooter_")
    return n

def brand_names(j):
    """name fields anywhere except asset (copyright/extras carry the
    legally required original title/source)."""
    hits = []
    def walk(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if k == "name" and isinstance(v, str) and any(b in v.lower() for b in BRAND):
                    hits.append(v)
                walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
    walk({k: v for k, v in j.items() if k != "asset"})
    return hits

def rename_brand_names(j):
    def walk(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if k == "name" and isinstance(v, str):
                    o[k] = debrand(v)
                else:
                    walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
    walk({k: v for k, v in j.items() if k != "asset"})

def check(d):
    bad = 0
    for name in sorted(META):
        p = Path(d) / name
        if not p.exists(): print("MISSING", name); bad += 1; continue
        j, _ = read_glb(p); a = j.get("asset", {}); ex = a.get("extras") or {}
        title, author, lic, source, mods = META[name]
        brands = brand_names(j)
        ok = (a.get("copyright") == f'"{title}" by {author}, {lic}'
              and ex == {"title": title, "author": author, "license": lic,
                         "source": source, "modifications": mods}
              and not brands)
        print(("OK  " if ok else "FAIL"), name,
              "" if ok else f"copyright={a.get('copyright')!r} extras={ex!r} brand_names={brands!r}")
        bad += 0 if ok else 1
    print(f"{15-bad}/15 OK")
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
        rename_brand_names(j)
        write_glb(dst / name, j, binchunk)
        print("patched", name, (dst/name).stat().st_size)
    sys.exit(1 if check(dst) else 0)
