import { env } from "$env/dynamic/private";

/** Base URL of the emulation-station HTTP API (default: local dev). */
export const STATION_API_URL = env.STATION_API_URL ?? "http://localhost:5239";

/** Base URL of tms-backend (used for login/refresh in JWT mode). */
export const TMS_BACKEND_URL = env.TMS_BACKEND_URL ?? "http://localhost:5238";

/** Set to "true" in production (HTTPS) so auth cookies are Secure. */
export const COOKIE_SECURE = env.COOKIE_SECURE === "true";
