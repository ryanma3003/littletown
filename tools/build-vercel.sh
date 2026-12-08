#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v rustup >/dev/null; then
  export PATH="$HOME/.cargo/bin:$PATH"
fi
if ! command -v rustup >/dev/null; then
  curl --proto '=https' --tlsv1.2 -fsSL https://sh.rustup.rs \
    | sh -s -- -y --profile minimal --no-modify-path
fi

SKIP_COMPRESS=1 bash tools/build.sh

for file in index.html game.wasm service-worker.js; do
  if [[ ! -s "dist/$file" ]]; then
    printf 'Missing or empty Vercel build output: dist/%s\n' "$file" >&2
    exit 1
  fi
done
