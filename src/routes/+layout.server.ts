import type { LayoutServerLoad } from "./$types";
import { hasTokens } from "$lib/server/auth";
import { getStationInfo } from "$lib/server/station-api";
import type { StationInfoDto } from "$lib/api-types";

export const load: LayoutServerLoad = async ({ fetch, cookies, locals }) => {
	const authMode = locals.authMode;
	const isLoggedIn = authMode === "None" || hasTokens(cookies);

	// Station info is best-effort — the station may be unreachable.
	let stationInfo: StationInfoDto | null = null;
	try {
		stationInfo = await getStationInfo({ fetch, cookies });
	} catch {
		// Station unreachable — the pages will surface the error.
	}

	return {
		authMode,
		isLoggedIn,
		stationInfo
	};
};
