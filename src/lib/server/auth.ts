import type { Cookies } from "@sveltejs/kit";
import { COOKIE_SECURE } from "./env";
import type { TokenPair } from "./tms-auth";

export const ACCESS_TOKEN_COOKIE = "tms_access_token";
export const REFRESH_TOKEN_COOKIE = "tms_refresh_token";

const COOKIE_OPTIONS = {
	httpOnly: true,
	path: "/",
	sameSite: "lax" as const,
	secure: COOKIE_SECURE
};

export function getAccessToken(cookies: Cookies): string | undefined {
	return cookies.get(ACCESS_TOKEN_COOKIE);
}

export function getRefreshToken(cookies: Cookies): string | undefined {
	return cookies.get(REFRESH_TOKEN_COOKIE);
}

export function hasTokens(cookies: Cookies): boolean {
	return cookies.get(ACCESS_TOKEN_COOKIE) !== undefined;
}

export function setTokenCookies(cookies: Cookies, pair: TokenPair): void {
	cookies.set(ACCESS_TOKEN_COOKIE, pair.accessToken, COOKIE_OPTIONS);
	cookies.set(REFRESH_TOKEN_COOKIE, pair.refreshToken, COOKIE_OPTIONS);
}

export function clearTokenCookies(cookies: Cookies): void {
	cookies.delete(ACCESS_TOKEN_COOKIE, { path: "/" });
	cookies.delete(REFRESH_TOKEN_COOKIE, { path: "/" });
}
