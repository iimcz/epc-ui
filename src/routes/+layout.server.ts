import type { LayoutServerLoad } from "./$types";
import { LOGGED_IN_COOKIE_NAME } from "$lib/auth";

export const load: LayoutServerLoad = ({ cookies }) => {
	return {
		isLoggedIn: cookies.get(LOGGED_IN_COOKIE_NAME) !== undefined
	};
};
