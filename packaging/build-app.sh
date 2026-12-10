#!/bin/sh
# Build the SvelteKit app and stage a self-contained production tree into $1.
#
# Usage: build-app.sh <dest-dir>
#
# The staged tree contains everything the service needs at runtime:
#   build/        adapter-node output (server bundle + static assets)
#   server.js     production entry (HTTP handler + RDP WebSocket proxy)
#   package.json
#   node_modules/ production dependencies only (dev deps pruned)
#
# Environment:
#   SKIP_NPM_CI=1       reuse the existing node_modules instead of running
#                       `npm ci` (for offline/reproducible builds: run `npm ci`
#                       once on a networked machine, then copy node_modules in
#                       and build with SKIP_NPM_CI=1)
#   SKIP_FREERDP_WASM=1 skip the Docker/BuildKit FreeRDP WASM build and use a
#                       pre-built static/rdp-wasm/ (for offline/reproducible
#                       builds: run `npm run build:freerdp-wasm` once on a
#                       Docker-capable machine, then copy static/rdp-wasm in)
set -eu

SRC_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
DEST=${1:?"usage: build-app.sh <dest-dir>"}

cd "$SRC_DIR"

if [ "${SKIP_NPM_CI:-0}" != "1" ]; then
	npm ci
fi

# FreeRDP WASM client (static/rdp-wasm, gitignored). Mandatory: the package
# is incomplete without it — the RDP viewer loads /rdp-wasm/sdl-freerdp.js.
if [ "${SKIP_FREERDP_WASM:-0}" != "1" ]; then
	npm run build:freerdp-wasm
fi
for f in sdl-freerdp.js sdl-freerdp.wasm audin_emscripten_worklet.js; do
	if [ ! -s "static/rdp-wasm/$f" ]; then
		echo "build-app.sh: missing static/rdp-wasm/$f — run \`npm run build:freerdp-wasm\`" >&2
		echo "build-app.sh: (or copy a pre-built static/rdp-wasm and set SKIP_FREERDP_WASM=1)" >&2
		exit 1
	fi
done

npm run build
npm prune --omit=dev

# adapter-node serves build/client/ as the static root, so the WASM client
# lands in build/client/rdp-wasm/ — assert it is really there before staging.
for f in sdl-freerdp.js sdl-freerdp.wasm audin_emscripten_worklet.js; do
	if [ ! -s "build/client/rdp-wasm/$f" ]; then
		echo "build-app.sh: build/client/rdp-wasm/$f missing after vite build" >&2
		exit 1
	fi
done

mkdir -p "$DEST"
rm -rf "$DEST/build" "$DEST/node_modules" "$DEST/server.js" "$DEST/package.json"
cp -a build server.js package.json node_modules "$DEST/"

echo "Staged production app into $DEST"
