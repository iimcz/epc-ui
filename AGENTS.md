# Emulation Station UI — AGENTS.md

## Commands

| Command          | Purpose                                                        |
| ---------------- | -------------------------------------------------------------- |
| `npm install`    | Install deps (runs `svelte-kit sync` via `prepare`)            |
| `npm run dev`    | Start Vite dev server                                          |
| `npm run build`  | Production build (Node.js output via `@sveltejs/adapter-node`) |
| `npm run check`  | `svelte-kit sync && svelte-check` — type-check                 |
| `npm run lint`   | `prettier --check . && eslint .`                               |
| `npm run format` | `prettier --write .`                                           |

Run `check` after changes. Run `format` before committing.

## Architecture

- **SvelteKit** app, SSR, TypeScript strict mode
- **Entry**: `src/routes/+layout.svelte` (app shell, nav, theme, auth state)
- **Auth guard**: `src/hooks.server.ts` — detects the station's auth mode via `GET /api/auth/me` (anonymous, cached 60s). In `None` mode everyone is logged in and `/login` redirects to `/games`. In `Jwt` mode, missing token cookies redirect to `/login`.
- **Public routes**: `src/lib/auth.ts` — `["/", "/login"]`. Only enforced in JWT mode.
- **Server-side API client**: `src/lib/server/station-api.ts` — typed client for emulation-station's HTTP API. Attaches the Bearer token from httpOnly cookies and transparently refreshes on 401 via tms-backend (`src/lib/server/tms-auth.ts`).
- **Auth tokens**: stored in httpOnly cookies (`tms_access_token`, `tms_refresh_token`) via `src/lib/server/auth.ts`. The browser never sees the JWT.
- **UI API proxy**: `src/routes/ui-api/` — same-origin endpoints the browser polls (stream status/ping/stop, logout). The SvelteKit server forwards to emulation-station with the user's token, so no CORS is needed.
- **RDP WebSocket proxy**: the RDP console stream lives on the station at `/api/stream/{sessionId}/ws/rdp` (plain binary WebSocket to the VM's RDP listener). The browser dials the **same-origin** path; the UI server forwards the upgrade with the Bearer token from the httpOnly cookie attached. Dev: `vite.config.ts` `server.proxy` (`ws: true`, token injected in `proxyReq`). Production: `server.js` (run via `npm start`) wraps adapter-node's `handler.js` and pipes the upgrade with `ws`. SvelteKit `+server.ts` routes cannot handle upgrades — that's why this is outside `src/routes/`.
- **Game data**: loaded from `GET /api/games` in `src/routes/games/+page.server.ts`. The game package format is not finalized — cover images are not available yet, so the UI renders a deterministic gradient placeholder with the game's first letter.
- **Stream page**: `src/routes/stream/[id]/` — **load is read-only** (fetches game + checks for an existing active session). Starting emulation is a `?/start` form action (`POST /api/stream`) — never a load side effect. Game card links use `data-sveltekit-preload-data="off"` so hover/touch preloading can't trigger it. Polls `POST /api/stream/{id}/ping` every 5s (keep-alive + status), sends Sunshine pairing PINs via `POST /api/stream/{id}/command` (`?/pair`), stops on navigate-away or `?/stop`.
- **Preloading gotcha**: SvelteKit preloads route data on hover/touch by default. Never put side effects (session start, mutations) in `load` — use form actions instead. The stream page follows this rule; game card links also disable preloading as a belt-and-suspenders measure.
- **In-browser console (RDP)**: `src/lib/components/RdpViewer.svelte` — interactive RDP client using **FreeRDP's SDL3 client compiled to WASM** (`sdl-freerdp.js` + `sdl-freerdp.wasm`, built from upstream FreeRDP by `docker/freerdp-wasm.Dockerfile`). Shown on the stream page when the session is Running and the session has an `rdp` StreamOutput. The client connects to the per-session WebSocket bridge at **`/api/stream/{sessionId}/ws/rdp`** (same origin), which is a plain binary WebSocket byte-forwarder (websockify-style) — NOT RDCleanPath.
  - **WASM artifacts**: built via `npm run build:freerdp-wasm` (Docker, BuildKit) into `static/rdp-wasm/`, which is **gitignored** — never commit the blob. If the script 404s, the viewer shows "run `npm run build:freerdp-wasm`".
  - **WASM loading**: the Emscripten glue is a classic script whose top-level `class`/`let` bindings land in the page's global lexical environment — re-injecting its `<script src>` tag (viewer remount on a VNC/RDP switch, or a reconnect) throws `redeclaration of let ...`. So the component instead fetches `/rdp-wasm/sdl-freerdp.js` once and executes it per attempt inside a fresh IIFE (a `var Module = globalThis.Module` prelude makes the glue pick up the per-attempt `window.Module` with `canvas` and `websocket.url`; `_scriptName` is shimmed to the real glue URL so the pthread `Worker` and `locateFile` still resolve). It then starts the client with `Module.callMain([\"/v:127.0.0.1:3389\", \"/sec:tls\", \"/cert:ignore\", \"/size:1280x720\"])`. The `/v:` target is a placeholder; `Module.websocket.url` (`ws(s)://<origin>/api/stream/{sessionId}/ws/rdp`) is what Emscripten\'s socket layer actually dials, with the `binary` subprotocol. `/sec:tls` = TLS security — the station\'s RDP listener requires SSL (`SSL_REQUIRED_BY_SERVER` otherwise; `/sec:rdp` standard RDP security was removed in FreeRDP 3) — and `/cert:ignore` accepts the server\'s self-signed certificate. No CredSSP/NLA, so the guest shows an in-session login screen. Do NOT pass `/u:`/`/p:` (not even empty): pre-set credentials are sent in the logon Info PDU and the server drops the session ~2s after logon (RDP-issues.md issue 7); with no credentials the login stays in-band on the remote screen. The `dialog.close(0)` glue shim answers any SDL credential dialog immediately so the tab can't freeze (issue 5). The wasm client also tries to fullscreen its canvas at startup on the emscripten backend (display detection calls `SDL_SetWindowFullscreen`), which would black out the whole page — the component stubs `canvas.requestFullscreen` to a resolved promise; the wrapper\'s fullscreen button is the only fullscreen path. The component\'s own `fullscreenchange` handler (registered before the glue\'s) calls `stopImmediatePropagation()` so the glue\'s `fullscreenChange` listener — which would otherwise remove the fullscreened wrapper from the DOM on exit and resize the canvas backing store on enter — never runs; manual fullscreen is pure CSS letterboxing via `fitCanvas()`. Separately, a `MutationObserver` (`glueGuard`) undoes the SDL3/Emscripten page hijacks that run when the wasm client fullscreens its dummy window at startup — the `#SDL3_fill_document_background_elements` reparenting that pins the canvas `position:fixed` at 0,0 and hides the app, and `body.style.backgroundColor ||= "black"` — both of which happen even when the fullscreen request is denied.
  - **Cross-origin isolation**: the wasm uses pthreads (SharedArrayBuffer), so every response carries `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp` + `Cross-Origin-Resource-Policy: same-origin`. The app only loads same-origin subresources, so `require-corp` is safe. The headers are set in `src/hooks.server.ts` AND at the outer server layer (`vite.config.ts` dev/preview middleware, `server.js` production wrapper) — static assets like `/rdp-wasm/sdl-freerdp.js` are served by sirv before the SvelteKit hooks run, and under `require-corp` Chrome rejects the pthread Worker script without a CORP header even when it is same-origin (symptom: an opaque `error` event on the Worker, "worker sent an error! undefined:undefined: undefined").
  - **Reconnect**: on failure the viewer asks the stream page to remount it (`onreconnect` → `{#key rdpRemountKey}` bump) after 2s. Each mount starts a fresh `Module`. Under ASYNCIFY, `callMain` may return when FreeRDP yields to the browser. The viewer stays connected until a WebSocket close or error and retries if the client throws, rejects, or fails to open a socket within the 10s watchdog. On unmount the viewer closes the tracked sockets.
  - **Scaling**: SDL renders at the remote desktop's native size; the canvas (`id="canvas"`, also set as `Module.canvas`) is letterboxed into the container via CSS (`fitCanvas()`, re-run from a `ResizeObserver` on the wrapper and on `fullscreenchange`). Fullscreen (lucide `maximize`/`minimize` button) drops the 16:9 constraint and re-fits.
  - **Input**: fully interactive, handled by SDL itself — no custom keyboard/mouse mapping in the component.
- **VNC viewer (backup stream)**: `src/lib/components/VncViewer.svelte` (noVNC, view-only) is available as a fallback when RDP fails — the stream page shows a discreet `RDP | VNC` selector in the viewer's top-left corner when the session has both `rdp` and `vnc-view` outputs. Gotchas: (1) QEMU's WebSocket VNC only accepts the **root path** — `ws://host:port` works, `ws://host:port/websockify` returns 404. (2) noVNC needs `wsProtocols: ["binary"]` explicitly. (3) The host must be the station's reachable IP, not `localhost`. (4) noVNC's `RFB` constructor takes a **target container** and creates its own `<canvas>` — never pass a `<canvas>`. (5) noVNC 1.7 removed `reconnect` — a disconnected `RFB` is dead, the component retries with a fresh instance every 2s itself.
- **Save management**: placeholder UI only — no save endpoints exist on the backend yet.
- **Favicon**: imported as a module in `+layout.svelte` (`import favicon from "$lib/assets/favicon.svg"`), resolved by Vite.

## Environment variables (`.env`)

| Variable          | Default                 | Purpose                                          |
| ----------------- | ----------------------- | ------------------------------------------------ |
| `STATION_API_URL` | `http://localhost:5239` | emulation-station HTTP API base URL              |
| `TMS_BACKEND_URL` | `http://localhost:5238` | tms-backend base URL (login/refresh in JWT mode) |
| `COOKIE_SECURE`   | `false`                 | Set `true` in production (HTTPS)                 |

## Conventions

- **Svelte 5 runes** — forced in `vite.config.ts`. Use `$state`, `$props`, `$derived`, `$effect`. Do not use `<script context="module">`.
- **Tailwind v4** — no `tailwind.config.js`. Imports in `src/routes/layout.css` via `@import "tailwindcss"`. Uses `@reference` and `@apply` directives in component `<style>` blocks — these are harmless warnings from `svelte-check` (the CSS parser doesn't understand Tailwind's custom at-rules, but the Vite plugin processes them correctly at build time).
- **Skeleton UI** — all UI components from `@skeletonlabs/skeleton-svelte`. See https://www.skeleton.dev/llms.txt.
- **Prettier** — tabs, double quotes, no trailing commas, print width 120. Svelte files get a dedicated parse pass.
- **Navigation** — always use `resolve()` from `$app/paths` for `href` values in Svelte templates. Never hardcode `/` or relative paths in `<a>` tags. (Fetch calls to `/ui-api/` endpoints use plain string paths.)
- **`$lib` alias** — points to `src/lib/`. Server-only modules go in `src/lib/server/` (never imported by client code).
- **`app.d.ts`** — `Locals.authMode` carries the station's auth mode from hooks to load functions.
- **`.npmrc`** has `engine-strict=true` — Node.js version is locked.
