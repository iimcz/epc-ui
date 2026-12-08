import { getRequestEvent } from "$app/server";
import { error } from "@sveltejs/kit";
import { loadLocale, type MessageKey } from "$lib/i18n";
import cs from "$lib/messages/cs.json";
import en from "$lib/messages/en.json";

export async function getRequestMessage(key: MessageKey): Promise<string> {
	const { i18n } = await loadLocale(getRequestEvent());
	return (i18n.locale === "cs" ? cs : en)[key];
}

export async function localizedError(status: number, messageKey: MessageKey): Promise<never> {
	error(status, { message: await getRequestMessage(messageKey), messageKey });
}
