// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
import type { MessageKey } from "$lib/i18n";

declare global {
	namespace App {
		interface Error {
			message: string;
			messageKey?: MessageKey;
		}
		interface Locals {
			/** Auth mode reported by the station: "None" (loginless) or "Jwt". */
			authMode: "None" | "Jwt";
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
