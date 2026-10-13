import type { Handle } from "@sveltejs/kit";
import { PUBLIC_ROUTES } from "$lib/auth";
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

export const handle: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;

	// UI API proxy routes handle auth themselves (they forward the token).
	if (path.startsWith("/ui-api/")) {
		return resolve(event);
	}

	const authMode = await detectAuthMode();
	event.locals.authMode = authMode;

	// None mode: no login needed — redirect away from /login, allow everything else.
	if (authMode === "None") {
		if (path === "/login") {
			return new Response(null, { status: 302, headers: { Location: "/games" } });
		}
		return resolve(event);
	}

	// JWT mode: guard routes.
	const hasToken = event.cookies.get(ACCESS_TOKEN_COOKIE) !== undefined;

	if (path === "/login" && hasToken) {
		return new Response(null, { status: 302, headers: { Location: "/" } });
	}

	if (!PUBLIC_ROUTES.includes(path) && !hasToken) {
		return new Response(null, { status: 302, headers: { Location: "/login" } });
	}

	return resolve(event);
};
