import { fail, isHttpError } from "@sveltejs/kit";
import type { Actions, PageServerLoad } from "./$types";
import { localizedError } from "$lib/server/messages";
import { getGame, listStreams, startStream, stopStream, sendStreamCommand } from "$lib/server/station-api";
import { toGame } from "$lib/game";
import { toStreamSession } from "$lib/stream";

export const load: PageServerLoad = async ({ params, fetch, cookies }) => {
	const dto = await getGame({ fetch, cookies }, params.id);
	if (!dto) {
		throw await localizedError(404, "stream.gameNotFound");
	}
	const game = toGame(dto);

	// Read-only: find an existing active session (e.g. after a page refresh).
	// The page invokes the start action after navigation. Hover/touch preloads stay read-only.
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
				return fail(404, { messageKey: "stream.gameNotFound" });
			}
			const game = toGame(dto);
			if (game.state !== "Ready") {
				return fail(409, { messageKey: "stream.gameNotReady", gameState: game.state });
			}

			const started = await startStream({ fetch, cookies }, params.id);
			return { startedSession: toStreamSession(started) };
		} catch (e) {
			if (isHttpError(e)) {
				return fail(e.status, { messageKey: e.body.messageKey ?? "stream.startFailed" });
			}
			throw e;
		}
	},

	pair: async ({ request, fetch, cookies }) => {
		const data = await request.formData();
		const sessionId = data.get("sessionId")?.toString();
		const pin = data.get("pin")?.toString();

		if (!sessionId || !pin) {
			return fail(400, { messageKey: "stream.pinRequired" });
		}

		// Forward the pairing PIN to Sunshine inside the session VM.
		const response = await sendStreamCommand({ fetch, cookies }, sessionId, { type: "pair", pin });
		if (response === null) {
			return fail(404, { messageKey: "stream.sessionNotFound" });
		}

		if (typeof response === "object" && "error" in response) {
			const err = response.error;
			const unsupported = typeof err === "object" && err !== null && "code" in err && err.code === "unknown_command";
			return fail(502, { messageKey: unsupported ? "stream.pairUnsupported" : "stream.pairFailed" });
		}

		return { messageKey: "stream.pinSubmitted" };
	},

	stop: async ({ request, fetch, cookies }) => {
		const data = await request.formData();
		const sessionId = data.get("sessionId")?.toString();
		if (!sessionId) {
			return fail(400, { messageKey: "stream.sessionRequired" });
		}
		await stopStream({ fetch, cookies }, sessionId);
		return { stopped: true };
	}
};
