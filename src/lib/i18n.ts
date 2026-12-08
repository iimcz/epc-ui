import { defineI18n } from "sveltekit-i18n/kit";
import cs from "./messages/cs.json";
import en from "./messages/en.json";

export type MessageKey = keyof typeof en;

export const localeCookie = "station_locale";

export const {
	handle: handleLocale,
	load: loadLocale,
	use: useI18n,
	get: getI18n
} = defineI18n(
	{ translations: { cs, en }, fallbackLocale: "en" },
	{ preferredLocale: (event) => event.cookies?.get(localeCookie) }
);
