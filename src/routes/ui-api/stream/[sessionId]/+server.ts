import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { getRequestMessage } from "$lib/server/messages";
import { getStream, pingStream, stopStream } from "$lib/server/station-api";

/**
 * Client-side proxy for stream session polling. The browser polls this endpoint
 * (same-origin, no CORS) and the SvelteKit server forwards to emulation-station
 * with the user's Bearer token.
 *
 * GET  — current session status
 * POST ?action=ping — keep-alive + status (the ping endpoint returns the full DTO)
 * POST ?action=stop — stop the session
 */
export const GET: RequestHandler = async ({ params, fetch, cookies }) => {
	const session = await getStream({ fetch, cookies }, params.sessionId);
	if (!session) {
		return json({ message: await getRequestMessage("stream.sessionMissing") }, { status: 404 });
	}
	return json(session);
};

export const POST: RequestHandler = async ({ params, fetch, cookies, url }) => {
	const action = url.searchParams.get("action");

	if (action === "ping") {
		const session = await pingStream({ fetch, cookies }, params.sessionId);
		if (!session) {
			return json({ message: await getRequestMessage("stream.sessionNotFound") }, { status: 404 });
		}
		return json(session);
	}

	if (action === "stop") {
		await stopStream({ fetch, cookies }, params.sessionId);
		return json({ stopped: true });
	}

	return json({ message: await getRequestMessage("error.unknownStreamAction") }, { status: 400 });
};
