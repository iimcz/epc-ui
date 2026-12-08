<script lang="ts">
	import { resolve } from "$app/paths";
	import { goto } from "$app/navigation";
	import LogInIcon from "@lucide/svelte/icons/log-in";
	import LogOutIcon from "@lucide/svelte/icons/log-out";
	import { getI18n } from "$lib/i18n";

	const i18n = getI18n();
	let { isLoggedIn, authMode }: { isLoggedIn: boolean; authMode: "None" | "Jwt" } = $props();

	async function handleLogout() {
		// Token cookies are httpOnly — must be cleared server-side.
		await fetch("/ui-api/auth/logout", { method: "POST" });
		// Hooks will redirect to /login on the next request (JWT mode, no token).
		goto(resolve("/"));
	}
</script>

{#if authMode === "None"}
	<!-- Loginless mode — no auth UI needed -->
{:else if isLoggedIn}
	<button type="button" class="btn cursor-pointer hover:preset-tonal" onclick={handleLogout}>
		<LogOutIcon class="size-5" />
		<span class="sr-only lg:not-sr-only">{i18n.t("nav.logout")}</span>
	</button>
{:else}
	<a href={resolve("/login")} class="btn hover:preset-tonal">
		<LogInIcon class="size-5" />
		<span class="sr-only lg:not-sr-only">{i18n.t("nav.login")}</span>
	</a>
{/if}
