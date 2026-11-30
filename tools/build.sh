#!/usr/bin/env bash
# Build Little Town Adventures into dist/ (a folder of static files, ready for any HTTPS host).
#
#   1. Compile the Rust core to WebAssembly (wasm32-unknown-unknown, release, size-optimised).
#   2. Optionally shrink it further with wasm-opt (Binaryen) when installed.
#   3. Copy web/ (minus dev tools) to dist/ and add game.wasm.
#   4. Stamp the service worker with a content hash and the full precache list.
#   5. Pre-compress text assets (.gz, and .br when `brotli` is installed) for static servers.
#
# Usage: tools/build.sh            (release)
#        SKIP_COMPRESS=1 tools/build.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIST="$ROOT/dist"
cd "$ROOT"

echo "▸ compiling Rust core → WebAssembly"
rustup target list --installed 2>/dev/null | grep -q wasm32-unknown-unknown || rustup target add wasm32-unknown-unknown
cargo build --manifest-path game/Cargo.toml --release --target wasm32-unknown-unknown
WASM="game/target/wasm32-unknown-unknown/release/little_town.wasm"

echo "▸ assembling dist/"
rm -rf "$DIST"
mkdir -p "$DIST"
rsync -a --exclude 'dev/' --exclude '.DS_Store' --exclude 'game.wasm' web/ "$DIST/"
if command -v wasm-opt >/dev/null 2>&1; then
  wasm-opt -Oz --strip-debug "$WASM" -o "$DIST/game.wasm"
else
  cp "$WASM" "$DIST/game.wasm"
fi
# Convenience for serving web/ directly during development.
cp "$DIST/game.wasm" web/game.wasm

echo "▸ stamping service worker"
cd "$DIST"
FILES=$(find . -type f ! -name 'service-worker.js' ! -name '*.gz' ! -name '*.br' | sed 's|^\./||' | LC_ALL=C sort)
VERSION=$({ cat service-worker.js; printf '%s\n' "$FILES"; echo "$FILES" | xargs cat; } | shasum -a 256 | cut -c1-12)
PRECACHE=$(echo "$FILES" | awk 'BEGIN{printf "["} {printf "%s\"%s\"", (NR>1?",":""), $0} END{printf "]"}')
python3 - "$VERSION" "$PRECACHE" <<'PY'
import sys
import json
version, precache = sys.argv[1:]
files = set(json.loads(precache))
with open('assets/audio/environment.json') as f:
    required = {asset['file'] for asset in json.load(f)['assets'].values()}
for language in ('en', 'id'):
    with open(f'assets/localisation/{language}.json') as f:
        required.update(json.load(f)['_voice'].values())
required.update(f'assets/audio/music/{name}.mp3'
                for name in ('menu', 'town', 'home', 'bakery', 'school', 'clinic', 'silence'))
missing = sorted(required - files)
if missing:
    sys.exit('Missing offline audio assets:\n' + '\n'.join(missing))
p = 'service-worker.js'
s = open(p).read()
s = s.replace("const VERSION = 'dev';", f"const VERSION = '{version}';")
s = s.replace("/*__PRECACHE__*/[]", precache)
open(p, 'w').write(s)
PY
sed -i.bak "s/export const VERSION = '[^']*'/export const VERSION = '1.0.0+$VERSION'/" scripts/main.js && rm scripts/main.js.bak

if [ "${SKIP_COMPRESS:-0}" != "1" ]; then
  echo "▸ pre-compressing"
  find . -type f \( -name '*.js' -o -name '*.css' -o -name '*.html' -o -name '*.json' -o -name '*.txt' -o -name '*.svg' -o -name '*.wasm' -o -name '*.webmanifest' \) | while read -r f; do
    gzip -9 -k -f "$f"
    if command -v brotli >/dev/null 2>&1; then brotli -q 11 -k -f "$f"; fi
  done
fi

RAW=$(find . -type f ! -name '*.gz' ! -name '*.br' -print0 | xargs -0 cat | wc -c | tr -d ' ')
GZ=$(find . -type f -name '*.gz' -print0 | xargs -0 cat 2>/dev/null | wc -c | tr -d ' ')
echo "✓ dist/ ready  version $VERSION  files $(echo "$FILES" | wc -l | tr -d ' ')  raw ${RAW} B  gzip ${GZ} B  wasm $(wc -c < game.wasm | tr -d ' ') B"
