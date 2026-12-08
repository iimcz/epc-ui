<script lang="ts">
	import { resolve } from "$app/paths";
	import { getI18n } from "$lib/i18n";

	const i18n = getI18n();
</script>

<svelte:head>
	<title>{i18n.t("home.title")}</title>
</svelte:head>

<div class="container mx-auto flex min-h-[60vh] flex-col items-center justify-center px-4 py-12 text-center">
	<h1 class="mb-4 text-4xl font-bold md:text-5xl">{i18n.t("app.name")}</h1>
	<p class="mb-8 max-w-2xl text-lg opacity-80">
		{i18n.t("home.description")}
	</p>
	<a href={resolve("/games")} class="btn preset-filled-primary-500 px-8 py-3 text-lg font-semibold">
		{i18n.t("home.browse")}
	</a>
</div>
