import type { PageServerLoad } from "./$types";
import { getGames } from "$lib/server/station-api";
import { toGames } from "$lib/game";

export const load: PageServerLoad = async ({ fetch, cookies }) => {
	const dtos = await getGames({ fetch, cookies });
	return { games: toGames(dtos) };
};
