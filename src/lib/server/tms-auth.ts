import { TMS_BACKEND_URL } from "./env";

/** Token pair returned by tms-backend's /api/auth/login and /api/auth/refresh. */
export interface TokenPair {
	accessToken: string;
	accessTokenExpiresAt: string;
	refreshToken: string;
	refreshTokenExpiresAt: string;
}

/** Exchange credentials for a token pair. Returns null on invalid credentials. */
export async function login(username: string, password: string): Promise<TokenPair | null> {
	const response = await fetch(`${TMS_BACKEND_URL}/api/auth/login`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ userName: username, password })
	});
	if (!response.ok) return null;
	return (await response.json()) as TokenPair;
}

/** Exchange a refresh token for a new token pair (rotation). Returns null if invalid/expired. */
export async function refreshTokenPair(refreshToken: string): Promise<TokenPair | null> {
	const response = await fetch(`${TMS_BACKEND_URL}/api/auth/refresh`, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ refreshToken })
	});
	if (!response.ok) return null;
	return (await response.json()) as TokenPair;
}
