# Emulation Station — AGENTS.md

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

- **SvelteKit** app, SSR/SPA, TypeScript strict mode
- **Entry**: `src/routes/+layout.svelte` (app shell, nav, theme, auth guard)
- **Auth guard**: `src/hooks.server.ts` — redirects unauthenticated users to `/login`; blocks authenticated users from `/login`
- **Public routes**: `src/lib/auth.ts` — `["/", "/login"]`. Update this array when adding new public pages.
- **Game data**: currently hardcoded in `src/lib/games.ts` (class-based, loaded via `src/routes/stream/[id]/+page.server.ts`). Replace with API calls when backend is ready.
- **Auth**: cookie-based (`is_logged`). Login page (`src/routes/login/+page.server.ts`) is a placeholder — always succeeds. PIN forwarding on stream page is also a placeholder (`console.log`).
- **Favicon**: imported as a module in `+layout.svelte` (`import favicon from "$lib/assets/favicon.svg"`), resolved by Vite.

## Conventions

- **Svelte 5 runes** — forced in `vite.config.ts`. Use `$state`, `$props`, `$derived`, `$effect`. Do not use `<script context="module">`.
- **Tailwind v4** — no `tailwind.config.js`. Imports in `src/routes/layout.css` via `@import "tailwindcss"`. Uses `@reference` and `@apply` directives in component `<style>` blocks — these are harmless warnings from `svelte-check` (the CSS parser doesn't understand Tailwind's custom at-rules, but the Vite plugin processes them correctly at build time).
- **Skeleton UI** — all UI components from `@skeletonlabs/skeleton-svelte`. See https://www.skeleton.dev/llms.txt.
- **Prettier** — tabs, double quotes, no trailing commas, print width 120. Svelte files get a dedicated parse pass.
- **Navigation** — always use `resolve()` from `$app/paths` for `href` values in Svelte templates. Never hardcode `/` or relative paths in `<a>` tags.
- **`$lib` alias** — points to `src/lib/`.
- **`app.d.ts`** — stub interfaces (`Error`, `Locals`, `PageData`, `PageState`, `Platform`) are all commented out. Uncomment and implement as the app grows.
- **`.npmrc`** has `engine-strict=true` — Node.js version is locked.
