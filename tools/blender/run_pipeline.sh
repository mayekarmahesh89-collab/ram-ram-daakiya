#!/usr/bin/env bash
# One-asset pipeline: validate+export -> safe optimize -> ship re-gate -> manifest gate.
# Usage: tools/blender/run_pipeline.sh assets_src/landmark/dakghar.blend
# drive24/w19.md section 9 as corrected by drive25/w19.md (safe optimize flags).
set -euo pipefail
cd "$(dirname "$0")/../.."

if [[ $# -ne 1 ]]; then
  echo "usage: $0 assets_src/<class>/<name>.blend" >&2
  exit 2
fi
BLEND="$1"
NAME="$(basename "$BLEND" .blend)"

# Blender resolution order (exact, drive24 section 0): $BLENDER_BIN, portable
# build (survives VM replacement), PATH. apt presence today proves nothing.
PORTABLE="$HOME/workspace/goals/ram-ram-daakiya-feel-pass/hidden_files/hero-v3-fix/blender-4.0.2-linux-x64/blender"
if [[ -n "${BLENDER_BIN:-}" && -x "${BLENDER_BIN}" ]]; then
  :
elif [[ -x "$PORTABLE" ]]; then
  BLENDER_BIN="$PORTABLE"
elif command -v blender >/dev/null 2>&1; then
  BLENDER_BIN="$(command -v blender)"
else
  echo "ERROR: Blender 4.0.2 not found. Set BLENDER_BIN or restore portable build. apt install does NOT survive VM replacement." >&2
  exit 3
fi

mkdir -p assets_out assets_ship
"$BLENDER_BIN" --background --factory-startup --python tools/blender/export_asset.py -- \
  --blend "$BLEND" --out-dir assets_out --manifest assets_ship/manifest.json

GLTF_TRANSFORM="${GLTF_TRANSFORM:-$HOME/workspace/tools/gltf-transform/node_modules/.bin/gltf-transform}"
if [[ ! -x "$GLTF_TRANSFORM" ]] && command -v gltf-transform >/dev/null 2>&1; then
  GLTF_TRANSFORM="$(command -v gltf-transform)"
fi
if [[ ! -x "$GLTF_TRANSFORM" ]]; then
  echo "ERROR: gltf-transform 4.5.1 not found at $GLTF_TRANSFORM (set GLTF_TRANSFORM)." >&2
  exit 3
fi

# SAFE optimize flags (drive25/w19.md P0): bare `optimize` defaults
# flatten/join/prune/palette/instance/simplify ON, which DELETES all skt_*
# socket empties and prunes TEXCOORD_1 (UV1). Every destructive step is OFF;
# only compression runs. --compress quantize by default: meshopt needs
# MeshoptDecoder in the runtime loader (not present in rebuild/src as of
# 2026-12-20); set RRD_COMPRESS=meshopt only once the loader ships it.
# KTX2 stays off: toktx absent, --texture-compress ktx2 untested on a
# textured asset; do not fake it.
COMPRESS="${RRD_COMPRESS:-quantize}"
case "$COMPRESS" in quantize|meshopt|false) ;; *)
  echo "ERROR: RRD_COMPRESS=$COMPRESS, want quantize|meshopt|false" >&2; exit 2;;
esac
"$GLTF_TRANSFORM" optimize \
  "assets_out/${NAME}.glb" "assets_ship/${NAME}.glb" \
  --compress "$COMPRESS" --texture-compress false \
  --prune false --prune-attributes false --prune-solid-textures false \
  --flatten false --join false --join-meshes false --join-named false \
  --instance false --palette false --simplify false \
  --resample false --weld false --sparse false

# Post-optimize gate on the SHIP glb (C-GLB-NODES + C-GLB-SIZE); FAIL deletes
# the ship GLB. Also rewrites manifest sha/bytes/sockets from the ship file.
python3 tools/blender/finalize_ship.py \
  --ship "assets_ship/${NAME}.glb" \
  --report "assets_out/${NAME}.validate-report.json" \
  --manifest assets_ship/manifest.json

python3 tools/blender/validate_manifest.py assets_ship/manifest.json
