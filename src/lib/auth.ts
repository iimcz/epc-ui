export const PUBLIC_ROUTES = ["/", "/login"];

// Token cookie names live in $lib/server/auth.ts (server-only, httpOnly cookies).
// In None auth mode no cookies are used — the station's /api/auth/me tells the UI.
