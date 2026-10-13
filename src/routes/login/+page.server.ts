import { fail, redirect } from "@sveltejs/kit";
import { resolve } from "$app/paths";
import type { Actions, PageServerLoad } from "./$types";
import { login } from "$lib/server/tms-auth";
import { setTokenCookies, hasTokens } from "$lib/server/auth";

export const load: PageServerLoad = async ({ locals, cookies }) => {
	// Hooks already redirect in None mode and when already logged in,
	// but double-check here for direct navigations.
	if (locals.authMode === "None") {
		throw redirect(303, resolve("/games"));
	}
	if (hasTokens(cookies)) {
		throw redirect(303, resolve("/"));
	}
	return {};
};

export const actions: Actions = {
	default: async ({ request, cookies }) => {
		const data = await request.formData();
		const username = data.get("username")?.toString() ?? "";
		const password = data.get("password")?.toString() ?? "";

		if (!username || !password) {
			return fail(400, { message: "Username and password are required.", username });
		}

		const pair = await login(username, password);
		if (!pair) {
			return fail(401, { message: "Invalid username or password.", username });
		}

		setTokenCookies(cookies, pair);
		throw redirect(303, resolve("/games"));
	}
};
