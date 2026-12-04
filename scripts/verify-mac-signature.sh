#!/usr/bin/env bash
# Fails if a packaged macOS app is not validly ad-hoc signed (a broken signature makes a
# downloaded build show "damaged and can't be opened" on Apple Silicon).
set -euo pipefail
cd "$(dirname "$0")/../apps/desktop/release"
shopt -s nullglob
apps=(mac*/OpenSonicX.app)
test "${#apps[@]}" -gt 0 || { echo "::error::no OpenSonicX.app found in apps/desktop/release"; exit 1; }
for app in "${apps[@]}"; do
  echo "== $app"
  codesign --verify --deep --strict --verbose=2 "$app"
  info="$(codesign -dv "$app" 2>&1)"
  echo "$info"
  grep -q 'Signature=adhoc' <<<"$info" || { echo "::error::$app is not ad-hoc signed"; exit 1; }
done
