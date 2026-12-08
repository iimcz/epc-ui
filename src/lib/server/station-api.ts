import type { Cookies } from "@sveltejs/kit";
import { STATION_API_URL } from "./env";
import { getAccessToken, getRefreshToken, setTokenCookies, clearTokenCookies } from "./auth";
import { refreshTokenPair } from "./tms-auth";
import { localizedError } from "./messages";
import type { GameDto, StreamStatusDto, StationInfoDto, MeDto } from "$lib/api-types";

/** Context passed to every station API call: SvelteKit's fetch + cookies. */
export interface StationContext {
	fetch: typeof globalThis.fetch;
	cookies: Cookies;
}

/**
 * Fetch wrapper for the emulation-station API. Attaches the Bearer token from cookies
 * and transparently refreshes on 401 (token expired after 15 min) via tms-backend.
 * In None auth mode no token is sent and 401 never occurs.
 */
async function stationFetch(ctx: StationContext, path: string, init?: RequestInit, isRetry = false): Promise<Response> {
	const accessToken = getAccessToken(ctx.cookies);

	let response: Response;
	try {
		response = await ctx.fetch(`${STATION_API_URL}${path}`, {
			...init,
			headers: {
				...(init?.body ? { "Content-Type": "application/json" } : {}),
				...init?.headers,
				...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
			}
		});
	} catch {
		throw await localizedError(503, "error.stationUnreachable");
	}

	if (response.status === 401 && !isRetry) {
		const refreshToken = getRefreshToken(ctx.cookies);
		if (refreshToken) {
			const pair = await refreshTokenPair(refreshToken);
			if (pair) {
				setTokenCookies(ctx.cookies, pair);
				return stationFetch(ctx, path, init, true);
			}
		}
		clearTokenCookies(ctx.cookies);
		throw await localizedError(401, "error.sessionExpired");
	}

	return response;
}

// ── Auth introspection (anonymous) ──────────────────────────────────────────

/** Anonymous — no token needed. Used by hooks to detect auth mode. */
export async function getAuthMe(): Promise<MeDto> {
	const response = await fetch(`${STATION_API_URL}/api/auth/me`);
	if (!response.ok) throw await localizedError(response.status, "error.authInfo");
	return (await response.json()) as MeDto;
}

// ── Games ───────────────────────────────────────────────────────────────────

export async function getGames(ctx: StationContext): Promise<GameDto[]> {
	const response = await stationFetch(ctx, "/api/games");
	if (!response.ok) throw await localizedError(response.status, "error.loadGames");
	return (await response.json()) as GameDto[];
}

export async function getGame(ctx: StationContext, id: string): Promise<GameDto | null> {
	const response = await stationFetch(ctx, `/api/games/${encodeURIComponent(id)}`);
	if (response.status === 404) return null;
	if (!response.ok) throw await localizedError(response.status, "error.loadGame");
	return (await response.json()) as GameDto;
}

// ── Stream sessions ─────────────────────────────────────────────────────────

export async function startStream(ctx: StationContext, gameId: string): Promise<StreamStatusDto> {
	const response = await stationFetch(ctx, "/api/stream", {
		method: "POST",
		body: JSON.stringify({ gameId })
	});
	if (response.status === 404) throw await localizedError(404, "stream.gameNotFound");
	if (response.status === 501) throw await localizedError(501, "stream.emulationUnavailable");
	if (!response.ok) throw await localizedError(response.status, "stream.startFailed");
	return (await response.json()) as StreamStatusDto;
}

export async function listStreams(ctx: StationContext, gameId?: string): Promise<StreamStatusDto[]> {
	const query = gameId ? `?gameId=${encodeURIComponent(gameId)}` : "";
	const response = await stationFetch(ctx, `/api/stream${query}`);
	if (!response.ok) throw await localizedError(response.status, "error.listSessions");
	return (await response.json()) as StreamStatusDto[];
}

export async function getStream(ctx: StationContext, sessionId: string): Promise<StreamStatusDto | null> {
	const response = await stationFetch(ctx, `/api/stream/${encodeURIComponent(sessionId)}`);
	if (response.status === 404) return null;
	if (!response.ok) throw await localizedError(response.status, "error.getSession");
	return (await response.json()) as StreamStatusDto;
}

/** Ping keeps the session alive (idle timeout) and returns the current status. */
export async function pingStream(ctx: StationContext, sessionId: string): Promise<StreamStatusDto | null> {
	const response = await stationFetch(ctx, `/api/stream/${encodeURIComponent(sessionId)}/ping`, {
		method: "POST"
	});
	if (response.status === 404) return null;
	if (!response.ok) throw await localizedError(response.status, "error.pingSession");
	return (await response.json()) as StreamStatusDto;
}

export async function stopStream(ctx: StationContext, sessionId: string): Promise<void> {
	const response = await stationFetch(ctx, `/api/stream/${encodeURIComponent(sessionId)}/stop`, {
		method: "POST"
	});
	if (response.status === 404) return; // Already gone
	if (!response.ok) throw await localizedError(response.status, "error.stopSession");
}

/**
 * Send an opaque JSON command to a session (e.g. Sunshine pairing).
 * The backend forwards the body verbatim and returns the session's response verbatim.
 * Returns the parsed response, or null if the session is gone (404).
 */
export async function sendStreamCommand(ctx: StationContext, sessionId: string, command: unknown): Promise<unknown> {
	const body = typeof command === "string" ? command : JSON.stringify(command);
	const response = await stationFetch(ctx, `/api/stream/${encodeURIComponent(sessionId)}/command`, {
		method: "POST",
		body
	});
	if (response.status === 404) return null;
	if (!response.ok) throw await localizedError(response.status, "error.sendCommand");
	return await response.json();
}

// ── Station info ────────────────────────────────────────────────────────────

export async function getStationInfo(ctx: StationContext): Promise<StationInfoDto> {
	const response = await stationFetch(ctx, "/api/station/info");
	if (!response.ok) throw await localizedError(response.status, "error.stationInfo");
	return (await response.json()) as StationInfoDto;
}
