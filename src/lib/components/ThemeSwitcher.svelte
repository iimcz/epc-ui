<script lang="ts">
	import { Moon, Sun } from "@lucide/svelte";

	let { theme = $bindable() }: { theme: string } = $props();
</script>

<button
	class="btn cursor-pointer py-2 hover:preset-tonal"
	onclick={() => (theme = theme === "dark" ? "light" : "dark")}
>
	{#if theme === "dark"}
		<Moon class="size-5" />
	{:else}
		<Sun class="size-5" />
	{/if}
	{theme === "dark" ? "Dark" : "Light"} Mode
</button>
