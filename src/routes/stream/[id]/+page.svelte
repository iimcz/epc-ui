<script lang="ts">
	import { enhance } from "$app/forms";
	import { beforeNavigate, goto } from "$app/navigation";
	import { resolve } from "$app/paths";
	import { Dialog, Portal } from "@skeletonlabs/skeleton-svelte";
	import XIcon from "@lucide/svelte/icons/x";
	import type { Game } from "$lib/game";

	let { data: game, form }: { data: Game; form: { message?: string } | undefined } = $props();

	// Save file list (placeholder data)
	const saveFiles = [
		{ id: 1, name: "Save 1", date: "2026-08-10 14:32" },
		{ id: 2, name: "Save 2", date: "2026-08-09 20:15" }
	];

	// Save modal state
	let showSaveModal = $state(false);
	let newSaveName = $state("");

	// Overwrite confirmation modal state
	let showOverwriteModal = $state(false);
	let pendingSaveId = $state<number | null>(null);

	function handleNavigateAway() {
		showSaveModal = true;
	}

	beforeNavigate(({ to }) => {
		if (to?.route?.id === `/stream/${game.id}`) return;
		handleNavigateAway();
	});

	function handleNewSave() {
		// TODO: Create new save file
		goto(resolve("/games"));
	}

	function handleOverwrite(id: number) {
		pendingSaveId = id;
		showOverwriteModal = true;
	}

	function confirmOverwrite() {
		// TODO: Overwrite save file
		goto(resolve("/games"));
	}

	function handleQuit() {
		// TODO: Quit without saving
		goto(resolve("/games"));
	}
</script>

<svelte:head>
	<title>{game.name} — Stream — Emulation Station</title>
</svelte:head>

<div class="container mx-auto max-w-4xl px-4 py-6">
	<button
		type="button"
		class="mb-6 inline-block cursor-pointer text-sm opacity-60 hover:opacity-100"
		onclick={handleNavigateAway}
	>
		← Back to Game Library
	</button>

	<h1 class="mb-2 text-3xl font-bold">{game.name}</h1>

	<div class="mb-8 overflow-hidden rounded-lg border border-surface-300">
		<!-- Placeholder for the remote stream iframe -->
		<img src="/fff.png" alt="Stream preview" class="aspect-video w-full object-cover" />
	</div>

	<div class="grid gap-8 md:grid-cols-2">
		<div>
			<h2 class="mb-3 text-xl font-semibold">Connecting via Moonlight</h2>
			<ol class="list-inside list-decimal space-y-2 text-sm">
				<li>Ensure Moonlight is installed on your device.</li>
				<li>
					Add a new PC with the server address: <code class="bg-surface-100-800 rounded px-2 py-0.5"
						>{import.meta.env.VITE_SUNSHINE_SERVER ?? "localhost"}</code
					>
				</li>
				<li>Select the server and choose this game from the library.</li>
				<li>Enter the PIN shown below when prompted by Moonlight.</li>
			</ol>
		</div>

		<div>
			<h2 class="mb-3 text-xl font-semibold">Enter PIN</h2>
			<form method="POST" use:enhance>
				<div class="mb-3 flex gap-2">
					<input
						type="text"
						name="pin"
						placeholder="Enter PIN"
						class="input flex-1"
						required
						pattern={"\\d{4,6}"}
						title="Enter a 4-6 digit PIN"
					/>
					<button type="submit" class="btn cursor-pointer preset-filled">Submit</button>
				</div>

				{#if form?.message}
					<div class="rounded border border-error-400 bg-error-300-700 px-4 py-2 text-sm text-error-50">
						{form.message}
					</div>
				{/if}
			</form>
		</div>
	</div>
</div>

<!-- Save Game Modal -->
<Dialog open={showSaveModal} onOpenChange={(e) => (showSaveModal = e.open)}>
	<Portal>
		<Dialog.Backdrop class="fixed inset-0 z-50 bg-surface-50-950/50" />
		<Dialog.Positioner class="fixed inset-0 z-50 flex items-center justify-center p-4">
			<Dialog.Content class="w-full max-w-xl space-y-4 card bg-surface-100-900 p-6 shadow-xl">
				<header class="flex items-center justify-between">
					<Dialog.Title class="flex items-center gap-2 text-xl font-bold">
						<svg
							xmlns="http://www.w3.org/2000/svg"
							class="size-6"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
							<polyline points="17 21 17 13 7 13 7 21" />
							<polyline points="7 3 7 8 15 8" />
						</svg>
						Save Progress
					</Dialog.Title>
					<Dialog.CloseTrigger class="btn-icon cursor-pointer hover:preset-tonal">
						<XIcon class="size-4" />
					</Dialog.CloseTrigger>
				</header>

				<Dialog.Description class="text-sm opacity-70">
					{game.name} — Choose a save slot or create a new one.
				</Dialog.Description>

				<div>
					<h3 class="mb-2 text-sm font-semibold tracking-wide uppercase opacity-60">Save Files</h3>
					{#if saveFiles.length > 0}
						<div class="mb-4 space-y-2">
							{#each saveFiles as save (save.id)}
								<button
									type="button"
									class="flex w-full cursor-pointer items-center justify-between rounded-lg border border-surface-300 bg-surface-100-900 px-4 py-3 text-left hover:preset-tonal"
									onclick={() => handleOverwrite(save.id)}
								>
									<div>
										<div class="font-medium">{save.name}</div>
										<div class="text-xs opacity-60">{save.date}</div>
									</div>
									<svg
										xmlns="http://www.w3.org/2000/svg"
										class="size-4 opacity-40"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
									>
										<polyline points="9 18 15 12 9 6" />
									</svg>
								</button>
							{/each}
						</div>
					{:else}
						<p class="mb-4 text-sm opacity-60">No save files yet.</p>
					{/if}

					<div class="flex gap-2">
						<input type="text" placeholder="New save name" class="input flex-1" bind:value={newSaveName} />
						<button type="button" class="btn cursor-pointer preset-filled" onclick={handleNewSave}> Save </button>
					</div>
				</div>

				<footer class="flex justify-end gap-3">
					<Dialog.CloseTrigger class="btn preset-tonal">Cancel</Dialog.CloseTrigger>
					<button type="button" class="btn cursor-pointer preset-filled-error-700-300" onclick={handleQuit}>
						Quit Without Saving
					</button>
				</footer>
			</Dialog.Content>
		</Dialog.Positioner>
	</Portal>
</Dialog>

<!-- Overwrite Confirmation Modal -->
<Dialog open={showOverwriteModal} onOpenChange={(e) => (showOverwriteModal = e.open)}>
	<Portal>
		<Dialog.Backdrop class="fixed inset-0 z-50 bg-surface-50-950/50" />
		<Dialog.Positioner class="fixed inset-0 z-50 flex items-center justify-center p-4">
			<Dialog.Content class="w-full max-w-md space-y-4 card bg-surface-100-900 p-6 shadow-xl">
				<header class="flex items-center justify-between">
					<Dialog.Title class="text-xl font-bold">Overwrite Save?</Dialog.Title>
					<Dialog.CloseTrigger class="btn-icon cursor-pointer hover:preset-tonal">
						<XIcon class="size-4" />
					</Dialog.CloseTrigger>
				</header>

				<Dialog.Description class="text-sm opacity-70">
					{#if pendingSaveId}
						The existing save file will be replaced. This action cannot be undone.
					{/if}
				</Dialog.Description>

				<footer class="flex justify-end gap-3">
					<Dialog.CloseTrigger class="btn cursor-pointer preset-tonal">Cancel</Dialog.CloseTrigger>
					<button type="button" class="btn cursor-pointer preset-filled-error-700-300" onclick={confirmOverwrite}>
						Overwrite
					</button>
				</footer>
			</Dialog.Content>
		</Dialog.Positioner>
	</Portal>
</Dialog>
