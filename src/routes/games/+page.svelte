<script lang="ts">
	import { resolve } from "$app/paths";
	import { Combobox, Portal, useListCollection } from "@skeletonlabs/skeleton-svelte";
	import type { Game } from "$lib/game";
	import { getI18n } from "$lib/i18n";

	const i18n = getI18n();

	let { data }: { data: { games: Game[] } } = $props();

	type OrderOption = { label: string; value: string };

	const orderOptions = $derived<OrderOption[]>([
		{ label: i18n.t("games.nameAsc"), value: "name-asc" },
		{ label: i18n.t("games.nameDesc"), value: "name-desc" },
		{ label: i18n.t("games.dateDesc"), value: "date-desc" },
		{ label: i18n.t("games.dateAsc"), value: "date-asc" }
	]);

	let selected = $state<string[]>(["name-asc"]);
	let search = $state("");
	const collection = $derived(
		useListCollection({
			items: orderOptions,
			itemToString: (o) => o.label,
			itemToValue: (o) => o.value
		})
	);
	const collator = $derived(new Intl.Collator(i18n.locale));
	const dateFormat = $derived(new Intl.DateTimeFormat(i18n.locale, { dateStyle: "medium" }));
	const percentFormat = $derived(new Intl.NumberFormat(i18n.locale, { style: "percent" }));

	function getSortedGames(order: string, searchTerm: string, games: Game[]): Game[] {
		const term = searchTerm.trim().toLowerCase();
		const filtered = term ? games.filter((g) => g.name.toLowerCase().includes(term)) : [...games];

		return filtered.sort((a, b) => {
			switch (order) {
				case "name-asc":
					return collator.compare(a.name, b.name);
				case "name-desc":
					return collator.compare(b.name, a.name);
				case "date-desc":
					return b.importedAt.getTime() - a.importedAt.getTime();
				case "date-asc":
					return a.importedAt.getTime() - b.importedAt.getTime();
				default:
					return 0;
			}
		});
	}

	let sortedGames = $derived(getSortedGames(selected[0] ?? "name-asc", search, data.games));

	// Deterministic hue from the game id so each placeholder has a stable, distinct color.
	function placeholderHue(id: string): number {
		let hash = 0;
		for (let i = 0; i < id.length; i++) {
			hash = (hash * 31 + id.charCodeAt(i)) & 0xffffffff;
		}
		return Math.abs(hash) % 360;
	}
</script>

<svelte:head>
	<title>{i18n.t("games.title")}</title>
</svelte:head>

<div class="container mx-auto px-4 py-6">
	<div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
		<h1 class="text-2xl font-bold">{i18n.t("games.heading")}</h1>

		<div class="flex gap-4">
			<input
				type="search"
				placeholder={i18n.t("games.search")}
				aria-label={i18n.t("games.search")}
				class="input max-w-[240px]"
				bind:value={search}
			/>

			<!-- The combobox caches the label of its selected item. -->
			{#key i18n.locale}
				<Combobox
					class="max-w-[220px]"
					placeholder={i18n.t("games.orderBy")}
					translations={{ triggerLabel: i18n.t("games.toggleSortOptions") }}
					value={selected}
					onValueChange={(e) => (selected = e.value)}
					{collection}
				>
					<Combobox.Control>
						<Combobox.Input aria-label={i18n.t("games.orderBy")} />
						<Combobox.Trigger />
					</Combobox.Control>
					<Portal>
						<Combobox.Positioner>
							<Combobox.Content>
								{#each orderOptions as option (option.value)}
									<Combobox.Item item={option}>
										<Combobox.ItemText>{option.label}</Combobox.ItemText>
										<Combobox.ItemIndicator />
									</Combobox.Item>
								{/each}
							</Combobox.Content>
						</Combobox.Positioner>
					</Portal>
				</Combobox>
			{/key}
		</div>
	</div>

	{#if sortedGames.length === 0}
		<div
			class="flex h-64 items-center justify-center rounded-lg border border-surface-300 bg-surface-100-900 text-lg opacity-60"
		>
			{i18n.t("games.empty")}
		</div>
	{:else}
		<div class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
			{#each sortedGames as game (game.id)}
				{@const hue = placeholderHue(game.id)}
				{@const ready = game.state === "Ready"}
				{#if ready}
					<a
						href={resolve(`/stream/${game.id}`)}
						data-sveltekit-preload-data="off"
						class="divide-y divide-surface-200-800 overflow-hidden card preset-filled-surface-100-900"
					>
						<header>
							<!-- Placeholder: game package format is not finalized, no cover image available yet. -->
							<div
								class="flex aspect-video w-full items-center justify-center"
								style="background: linear-gradient(135deg, hsl({hue}, 55%, 38%), hsl({(hue + 60) % 360}, 55%, 26%))"
							>
								<span class="text-4xl font-bold text-white/80">{game.name.charAt(0).toUpperCase()}</span>
							</div>
						</header>
						<article class="space-y-2 p-4">
							<h2 class="h6">{game.name}</h2>
							<p class="text-xs opacity-60">
								{i18n.t("games.added", { date: dateFormat.format(game.importedAt) })}
							</p>
						</article>
					</a>
				{:else}
					<div class="divide-y divide-surface-200-800 overflow-hidden card preset-filled-surface-100-900 opacity-70">
						<header>
							<div
								class="flex aspect-video w-full items-center justify-center"
								style="background: linear-gradient(135deg, hsl({hue}, 20%, 30%), hsl({(hue + 60) % 360}, 20%, 20%))"
							>
								<span class="text-4xl font-bold text-white/40">{game.name.charAt(0).toUpperCase()}</span>
							</div>
						</header>
						<article class="space-y-2 p-4">
							<h2 class="h6">{game.name}</h2>
							{#if game.state === "Downloading" && game.progressPercent !== null}
								<div class="h-1.5 w-full overflow-hidden rounded-full bg-surface-300-700">
									<div
										class="h-full rounded-full bg-primary-500 transition-all"
										style="width: {game.progressPercent}%"
									></div>
								</div>
								<p class="text-xs opacity-60">
									{i18n.t("games.downloading", { progress: percentFormat.format(game.progressPercent / 100) })}
								</p>
							{:else}
								<p class="text-xs opacity-60">{i18n.t(`gameState.${game.state}`)}</p>
							{/if}
						</article>
					</div>
				{/if}
			{/each}
		</div>
	{/if}
</div>
