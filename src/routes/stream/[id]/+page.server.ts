import { error, fail, isHttpError } from "@sveltejs/kit";
import type { Actions, PageServerLoad } from "./$types";
import { getGame, listStreams, startStream, stopStream, sendStreamCommand } from "$lib/server/station-api";
import { toGame } from "$lib/game";
import { toStreamSession } from "$lib/stream";

export const load: PageServerLoad = async ({ params, fetch, cookies }) => {
	const dto = await getGame({ fetch, cookies }, params.id);
	if (!dto) {
		throw error(404, "Game not found");
	}
	const game = toGame(dto);

	// Read-only: find an existing active session (e.g. after a page refresh).
	// Never start a session in load — starting emulation is a side effect that must
	// be user-initiated via the start action below. This keeps load safe for
	// SvelteKit's hover/touch route preloading.
	let session = null;
	if (game.state === "Ready") {
		const sessions = await listStreams({ fetch, cookies }, params.id);
		const active = sessions.find((s) => s.status === "Starting" || s.status === "Running");
		if (active) {
			session = toStreamSession(active);
		}
	}

	return { game, session };
};

export const actions: Actions = {
	start: async ({ params, fetch, cookies }) => {
		try {
			const dto = await getGame({ fetch, cookies }, params.id);
			if (!dto) {
				return fail(404, { message: "Game not found." });
			}
			const game = toGame(dto);
			if (game.state !== "Ready") {
				return fail(409, { message: `Game is not ready (state: ${game.state}).` });
			}

			const started = await startStream({ fetch, cookies }, params.id);
			return { startedSession: toStreamSession(started) };
		} catch (e) {
			// The API client throws HttpError for non-OK responses (501 = emulation
			// not supported, 409 = package not ready, 503 = station unreachable).
			if (isHttpError(e)) {
				return fail(e.status, { message: e.body.message });
			}
			throw e;
		}
	},

	pair: async ({ request, fetch, cookies }) => {
		const data = await request.formData();
		const sessionId = data.get("sessionId")?.toString();
		const pin = data.get("pin")?.toString();

		if (!sessionId || !pin) {
			return fail(400, { message: "Session and PIN are required." });
		}

		// Forward the pairing PIN to Sunshine inside the session VM.
		const response = await sendStreamCommand({ fetch, cookies }, sessionId, { type: "pair", pin });
		if (response === null) {
			return fail(404, { message: "Session not found — it may have ended." });
		}

		// The backend returns the session's response verbatim. A synthesized error
		// from the backend has the shape { error: { code, message } }.
		if (typeof response === "object" && response !== null && "error" in response) {
			const err = (response as { error: { message?: string } }).error;
			return fail(502, { message: err.message ?? "Pairing failed." });
		}

		return { message: "PIN submitted." };
	},

	stop: async ({ request, fetch, cookies }) => {
		const data = await request.formData();
		const sessionId = data.get("sessionId")?.toString();
		if (!sessionId) {
			return fail(400, { message: "Session ID is required." });
		}
		await stopStream({ fetch, cookies }, sessionId);
		return { stopped: true };
	}
};
