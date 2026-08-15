import type { Actions } from "./$types";
import { LOGGED_IN_COOKIE_NAME } from "$lib/auth";
import { redirect } from "@sveltejs/kit";
import { resolve } from "$app/paths";

export const actions: Actions = {
	default: async ({ cookies, request }) => {
		const data = await request.formData();
		const username = data.get("username");
		const password = data.get("password");

		// TODO: Implement actual authentication logic
		// Placeholder — always logs in
		cookies.set(LOGGED_IN_COOKIE_NAME, "true", {
			httpOnly: false,
			path: "/",
			sameSite: "lax"
		});

		throw redirect(303, resolve("/games"));
	}
};
