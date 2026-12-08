import type { LayoutLoad } from "./$types";
import { loadLocale } from "$lib/i18n";

export const load: LayoutLoad = async (event) => ({
	...event.data,
	...(await loadLocale(event))
});
