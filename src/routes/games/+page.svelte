<script lang="ts">
	import { resolve } from "$app/paths";
	import { Combobox, Portal, useListCollection } from "@skeletonlabs/skeleton-svelte";
	import type { Game } from "$lib/game";

	let { data }: { data: { games: Game[] } } = $props();

	type OrderOption = { label: string; value: string };

	const orderOptions: OrderOption[] = [
		{ label: "Name (A → Z)", value: "name-asc" },
		{ label: "Name (Z → A)", value: "name-desc" },
		{ label: "Date Added (Newest)", value: "date-desc" },
		{ label: "Date Added (Oldest)", value: "date-asc" }
	];

	let selected = $state<string[]>(["name-asc"]);
	let search = $state("");
	const collection = useListCollection({
		items: orderOptions,
		itemToString: (o: OrderOption) => o.label,
		itemToValue: (o: OrderOption) => o.value
	});

	function getSortedGames(order: string, searchTerm: string, games: Game[]): Game[] {
		const term = searchTerm.trim().toLowerCase();
		const filtered = term ? games.filter((g) => g.name.toLowerCase().includes(term)) : [...games];

		return filtered.sort((a, b) => {
			switch (order) {
				case "name-asc":
					return a.name.localeCompare(b.name);
				case "name-desc":
					return b.name.localeCompare(a.name);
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
	<title>Games — Emulation Station</title>
</svelte:head>

<div class="container mx-auto px-4 py-6">
	<div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
		<h1 class="text-2xl font-bold">Game Library</h1>

		<div class="flex gap-4">
			<input type="search" placeholder="Search games..." class="input max-w-[240px]" bind:value={search} />

			<Combobox
				class="max-w-[220px]"
				placeholder="Order by..."
				value={selected}
				onValueChange={(e) => (selected = e.value)}
				{collection}
			>
				<Combobox.Control>
					<Combobox.Input />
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
		</div>
	</div>

	{#if sortedGames.length === 0}
		<div
			class="flex h-64 items-center justify-center rounded-lg border border-surface-300 bg-surface-100-900 text-lg opacity-60"
		>
			No games found.
		</div>
	{:else}
		<div class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
			{#each sortedGames as game (game.id)}
				{@const hue = placeholderHue(game.id)}
				{@const ready = game.state === "Ready"}
				{#if ready}
					<!-- Preload off: the stream page starts a session on load — hover preloading must not trigger emulation. -->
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
								Added {game.importedAt.toLocaleDateString("en-US", {
									year: "numeric",
									month: "short",
									day: "numeric"
								})}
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
								<p class="text-xs opacity-60">Downloading… {game.progressPercent}%</p>
							{:else}
								<p class="text-xs opacity-60">{game.state}</p>
							{/if}
						</article>
					</div>
				{/if}
			{/each}
		</div>
	{/if}
</div>
