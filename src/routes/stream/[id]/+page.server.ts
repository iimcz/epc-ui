import { error } from "@sveltejs/kit";
import type { Actions, PageServerLoad } from "./$types";
import { games } from "$lib/games";

export const load: PageServerLoad = ({ params }) => {
	const game = games.find((g) => g.id === params.id);

	if (!game) {
		throw error(404, "Game not found");
	}

	return { game: { ...game } };
};

export const actions: Actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const pin = data.get("pin");

		// TODO: Forward PIN to backend
		console.log("PIN received:", pin);

		return { message: "PIN submitted successfully" };
	}
};
