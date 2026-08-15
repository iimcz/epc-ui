<script lang="ts">
	import { resolve } from "$app/paths";
	import { LOGGED_IN_COOKIE_NAME } from "$lib/auth";
	import LogInIcon from "@lucide/svelte/icons/log-in";
	import LogOutIcon from "@lucide/svelte/icons/log-out";

	let { isLoggedIn }: { isLoggedIn: boolean } = $props();

	function handleLogout() {
		document.cookie = `${LOGGED_IN_COOKIE_NAME}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
		window.location.href = resolve("/");
	}
</script>

{#if isLoggedIn}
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
