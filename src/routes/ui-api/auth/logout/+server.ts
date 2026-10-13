import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { clearTokenCookies } from "$lib/server/auth";

/** Clear auth token cookies. Called by the LoginButton; the client then navigates. */
export const POST: RequestHandler = async ({ cookies }) => {
	clearTokenCookies(cookies);
	return json({ loggedOut: true });
};
