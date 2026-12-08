import type { LayoutServerLoad } from "./$types";
import { hasTokens } from "$lib/server/auth";
import { getStationInfo } from "$lib/server/station-api";
import type { StationInfoDto } from "$lib/api-types";
import { loadLocale } from "$lib/i18n";

export const load: LayoutServerLoad = async (event) => {
	const { fetch, cookies, locals } = event;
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
		...(await loadLocale(event)),
		authMode,
		isLoggedIn,
		stationInfo
	};
};
