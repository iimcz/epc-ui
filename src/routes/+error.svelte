<script lang="ts">
	import { resolve } from "$app/paths";
	import { page } from "$app/state";
	import { getI18n } from "$lib/i18n";

	const i18n = getI18n();
	const messageKey = $derived(page.error?.messageKey ?? (page.status === 404 ? "error.notFound" : "error.unexpected"));
</script>

<svelte:head>
	<title>{i18n.t("error.title", { status: page.status })}</title>
</svelte:head>

<div class="container mx-auto flex flex-col items-center gap-4 px-4 py-12 text-center">
	<h1 class="text-2xl font-bold">{i18n.t(messageKey)}</h1>
	<a href={resolve("/")} class="btn preset-filled-primary-500">{i18n.t("error.backHome")}</a>
</div>
