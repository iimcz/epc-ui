import type { Handle } from "@sveltejs/kit";
import { sequence } from "@sveltejs/kit/hooks";
import { PUBLIC_ROUTES } from "$lib/auth";
import { handleLocale } from "$lib/i18n";
import { ACCESS_TOKEN_COOKIE } from "$lib/server/auth";
import { getAuthMe } from "$lib/server/station-api";

// Cache the auth mode — the station doesn't change it at runtime, so a short TTL
// avoids hitting /api/auth/me on every request.
let cachedAuthMode: { mode: "None" | "Jwt"; fetchedAt: number } | null = null;
const AUTH_MODE_TTL_MS = 60_000;

async function detectAuthMode(): Promise<"None" | "Jwt"> {
	if (cachedAuthMode && Date.now() - cachedAuthMode.fetchedAt < AUTH_MODE_TTL_MS) {
		return cachedAuthMode.mode;
	}
	try {
		const me = await getAuthMe();
		const mode = me.authMode === "Jwt" ? "Jwt" : "None";
		cachedAuthMode = { mode, fetchedAt: Date.now() };
		return mode;
	} catch {
		// Station unreachable — assume None (offline); the layout will show the error.
		return "None";
	}
}

const handleAuth: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;

	// Cross-origin isolation is required for the FreeRDP WASM client's
	// SharedArrayBuffer (pthreads). Applied to every response; the app only
	// loads same-origin subresources, so require-corp is safe here. CORP is
	// needed as well: under require-corp, Chrome also demands a
	// Cross-Origin-Resource-Policy header on the pthread Worker script
	// (sdl-freerdp.js), even though it is same-origin — without it every
	// worker fails to load with an opaque error event.
	const resolveIsolated = async () => {
		const response = await resolve(event);
		response.headers.set("Cross-Origin-Opener-Policy", "same-origin");
		response.headers.set("Cross-Origin-Embedder-Policy", "require-corp");
		response.headers.set("Cross-Origin-Resource-Policy", "same-origin");
		return response;
	};

	// UI API proxy routes handle auth themselves (they forward the token).
	if (path.startsWith("/ui-api/")) {
		return resolveIsolated();
	}

	const authMode = await detectAuthMode();
	event.locals.authMode = authMode;

	// None mode: no login needed — redirect away from /login, allow everything else.
	if (authMode === "None") {
		if (path === "/login") {
			return new Response(null, { status: 302, headers: { Location: "/games" } });
		}
		return resolveIsolated();
	}

	// JWT mode: guard routes.
	const hasToken = event.cookies.get(ACCESS_TOKEN_COOKIE) !== undefined;

	if (path === "/login" && hasToken) {
		return new Response(null, { status: 302, headers: { Location: "/" } });
	}

	if (!PUBLIC_ROUTES.includes(path) && !hasToken) {
		return new Response(null, { status: 302, headers: { Location: "/login" } });
	}

	return resolveIsolated();
};

export const handle = sequence(handleAuth, handleLocale);
