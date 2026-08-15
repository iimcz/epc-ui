import type { Handle } from "@sveltejs/kit";
import { LOGGED_IN_COOKIE_NAME, PUBLIC_ROUTES } from "$lib/auth";

export const handle: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;

	if (path === "/login" && event.cookies.get(LOGGED_IN_COOKIE_NAME) !== undefined) {
		return new Response(null, { status: 302, headers: { Location: "/" } });
	}

	if (!PUBLIC_ROUTES.includes(path) && event.cookies.get(LOGGED_IN_COOKIE_NAME) === undefined) {
		return new Response(null, { status: 302, headers: { Location: "/login" } });
	}

	return resolve(event);
};
