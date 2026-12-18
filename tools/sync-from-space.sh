#!/usr/bin/env bash
# Re-sync the playable game source from the Muse space into this repo.
# The space (~/workspace/ts-spaces/haryana-delivery-game) is where the
# builder ships; this repo is the version-controlled snapshot of record.
set -euo pipefail
SRC="$HOME/workspace/ts-spaces/haryana-delivery-game"
DST="$(cd "$(dirname "$0")/.." && pwd)/game"
cp "$SRC/index.html" "$SRC/space.json" "$DST/"
rm -rf "$DST/assets"
cp -r "$SRC/assets" "$DST/assets"
echo "Synced game source into $DST"
git -C "$(dirname "$DST")" status --short
