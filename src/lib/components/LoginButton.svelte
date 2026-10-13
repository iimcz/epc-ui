<script lang="ts">
	import { resolve } from "$app/paths";
	import { goto } from "$app/navigation";
	import LogInIcon from "@lucide/svelte/icons/log-in";
	import LogOutIcon from "@lucide/svelte/icons/log-out";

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
		<span>Logout</span>
	</button>
{:else}
	<a href={resolve("/login")} class="btn hover:preset-tonal">
		<LogInIcon class="size-5" />
		<span>Login</span>
	</a>
{/if}
