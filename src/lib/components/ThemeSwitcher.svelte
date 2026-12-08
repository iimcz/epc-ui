<script lang="ts">
	import Moon from "@lucide/svelte/icons/moon";
	import Sun from "@lucide/svelte/icons/sun";
	import { getI18n } from "$lib/i18n";

	const i18n = getI18n();
	let { theme = $bindable() }: { theme: string } = $props();
	const label = $derived(i18n.t(theme === "dark" ? "nav.themeDark" : "nav.themeLight"));
</script>

<button
	type="button"
	class="btn cursor-pointer py-2 hover:preset-tonal"
	aria-label={label}
	onclick={() => (theme = theme === "dark" ? "light" : "dark")}
>
	{#if theme === "dark"}
		<Moon class="size-5" />
	{:else}
		<Sun class="size-5" />
	{/if}
	<span class="hidden lg:inline">{label}</span>
</button>
