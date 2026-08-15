<script lang="ts">
	import { resolve } from "$app/paths";
</script>

<svelte:head>
	<title>Home — Emulation Station</title>
</svelte:head>

<div class="container mx-auto flex min-h-[60vh] flex-col items-center justify-center px-4 py-12 text-center">
	<h1 class="mb-4 text-4xl font-bold md:text-5xl">Emulation Station</h1>
	<p class="mb-8 max-w-2xl text-lg opacity-80">
		A remote access tool for running legacy software and archived games in a controlled environment. Provides
		researchers with a reliable way to test and document software behavior across different system configurations.
	</p>
	<a href={resolve("/games")} class="btn preset-filled-primary-500 px-8 py-3 text-lg font-semibold">
		Browse Game Library
	</a>
</div>

<p class="container mx-auto px-4 py-4 text-center text-xs opacity-40">
	Disclaimer: This text is AI-generated and is only a placeholder.
</p>
