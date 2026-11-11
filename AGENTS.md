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
- **Game data**: loaded from `GET /api/games` in `src/routes/games/+page.server.ts`. The game package format is not finalized — cover images are not available yet, so the UI renders a deterministic gradient placeholder with the game's first letter.
- **Stream page**: `src/routes/stream/[id]/` — **load is read-only** (fetches game + checks for an existing active session). Starting emulation is a `?/start` form action (`POST /api/stream`) — never a load side effect. Game card links use `data-sveltekit-preload-data="off"` so hover/touch preloading can't trigger it. Polls `POST /api/stream/{id}/ping` every 5s (keep-alive + status), sends Sunshine pairing PINs via `POST /api/stream/{id}/command` (`?/pair`), stops on navigate-away or `?/stop`.
- **Preloading gotcha**: SvelteKit preloads route data on hover/touch by default. Never put side effects (session start, mutations) in `load` — use form actions instead. The stream page follows this rule; game card links also disable preloading as a belt-and-suspenders measure.
- **View-only browser console**: `src/lib/components/VncViewer.svelte` — embeds noVNC (`@novnc/novnc`) in view-only mode, connecting to the session's `vnc-view` StreamOutput WebSocket. Shown on the stream page when the session is Running. The raw VNC TCP listener on the station binds to a per-session loopback address (never exposed); only the WebSocket port is reachable from the browser. Requires QEMU 6.0+ on the station (`LocalEmulation:Qemu:EnableVncView`, default true).
  - **Reconnect**: noVNC 1.7 removed the `reconnect`/`reconnectDelay` options and a disconnected `RFB` instance is permanently unusable, so the component implements retries itself — on any unclean `disconnect` (including an initial WebSocket failure) it logs to the console and creates a fresh `RFB` after 2s, indefinitely. Don't pass `reconnect` to the constructor; it's silently ignored.
  - **Scaling**: `rfb.scaleViewport = true` fits the remote desktop into the container (aspect ratio preserved, no scrollbars) and re-fits on container/framebuffer resize. It's set to `false` while the viewer is fullscreen (native 1:1 size) via the `fullscreenchange` handler; a fullscreen button (lucide `maximize`/`minimize` icons) toggles fullscreen on the wrapper div.
  - **WebSocket URL gotchas**: (1) QEMU's WebSocket VNC only accepts the **root path** — `ws://host:port` works, `ws://host:port/websockify` returns 404 (`/websockify` is the `websockify` proxy convention, not QEMU's). (2) noVNC defaults to **no subprotocol** — pass `wsProtocols: ["binary"]` explicitly; it's the standard VNC-over-WebSocket subprotocol. (3) The host comes from `LocalEmulation:StreamHost` on the station — must be the station's reachable IP, not `localhost`, unless the browser is on the same machine. (4) noVNC's `RFB` constructor takes a **target container** (e.g. a `<div>`) and creates its own `<canvas>` inside it — never pass a `<canvas>`, or you get two nested canvases with the real one hidden.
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
