# Builds the FreeRDP SDL3 web client (sdl-freerdp) to WebAssembly.
#
# Usage (from the rdp/ directory):
#   npm run build:freerdp-wasm
# which runs:
#   docker build -f docker/freerdp-wasm.Dockerfile --output type=local,dest=static/rdp-wasm .
# (requires BuildKit, default since Docker 23; without it use
#  docker create --name fw . && docker cp fw:/out static/rdp-wasm && docker rm fw)
#
# Output lands in static/rdp-wasm/ (gitignored), served by SvelteKit at /rdp-wasm/.
# The page serving these files needs COOP/COEP headers (SharedArrayBuffer for
# pthreads) and must start the client with Module.callMain(["/v:host:port", ...]).
# The client connects over a plain WebSocket (binary subprotocol) to a
# websockify-style TCP bridge in front of the RDP server.

FROM emscripten/emsdk:6.0.12 AS builder

# emsdk 6.0.12 is what FreeRDP's CI uses for this build (scripts/emscripten.sh).
# The emscripten/emsdk image already has emcc/emcmake on PATH.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      cmake ninja-build git ca-certificates curl xz-utils python3 \
 && rm -rf /var/lib/apt/lists/*

# Pin FreeRDP to the exact commit this build was verified against.
ARG FREERDP_COMMIT=4d1556cbd2ea8f0ec3326fe927669a29bb8ac66e
WORKDIR /src
RUN git init freerdp \
 && cd freerdp \
 && git remote add origin https://github.com/FreeRDP/FreeRDP.git \
 && git fetch --depth 1 origin "${FREERDP_COMMIT}" \
 && git checkout FETCH_HEAD

WORKDIR /src/freerdp
# Upstream build script: clones/builds deps (zlib, uriparser, json-c, SDL 3.4.18,
# SDL_ttf, opus, LibreSSL 4.3.3) with emcmake, then links client/SDL/SDL3/sdl-freerdp.
RUN bash scripts/emscripten.sh

FROM scratch AS export
COPY --from=builder /src/freerdp/build-emscripten/build/freerdp/client/SDL/SDL3/sdl-freerdp.js /out/
COPY --from=builder /src/freerdp/build-emscripten/build/freerdp/client/SDL/SDL3/sdl-freerdp.wasm /out/
COPY --from=builder /src/freerdp/build-emscripten/build/freerdp/client/SDL/SDL3/audin_emscripten_worklet.js /out/
