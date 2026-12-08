<script lang="ts">
	import { enhance } from "$app/forms";
	import { beforeNavigate, goto } from "$app/navigation";
	import { resolve } from "$app/paths";
	import { Dialog, Portal } from "@skeletonlabs/skeleton-svelte";
	import XIcon from "@lucide/svelte/icons/x";
	import RdpViewer from "$lib/components/RdpViewer.svelte";
	import VncViewer from "$lib/components/VncViewer.svelte";
	import type { Game } from "$lib/game";
	import type { StreamSession } from "$lib/stream";
	import type { StreamStatusDto } from "$lib/api-types";

	let {
		data,
		form
	}: {
		data: { game: Game; session: StreamSession | null };
		form:
			| {
					startedSession?: StreamSession;
					message?: string;
					stopped?: boolean;
			  }
			| undefined;
	} = $props();

	// Live session state, updated by the polling loop.
	let session = $state<StreamSession | null>(data.session);
	let pollError = $state<string | null>(null);

	// Stable session ID for the polling effect. Separate from `session` (which is
	// reassigned on every poll) so the effect doesn't re-run and reset the interval.
	// Updated when a session starts (form action) or ends (404 / stop action).
	let pollSessionId = $state<string | null>(data.session?.id ?? null);

	// True while the ?/start form action is in flight (prevents double-clicks).
	let starting = $state(false);

	// Apply action results to the session state.
	$effect(() => {
		if (form?.startedSession) {
			session = form.startedSession;
			pollSessionId = form.startedSession.id;
			pollError = null;
		}
		if (form?.stopped) {
			session = null;
			pollSessionId = null;
		}
	});

	// ── Polling + keep-alive ──────────────────────────────────────────────────
	// The station's ping endpoint returns the full session DTO, so each poll both
	// refreshes the UI and resets the session's idle-timeout lease (default 300s).
	const POLL_INTERVAL_MS = 5_000;

	$effect(() => {
		const sessionId = pollSessionId;
		if (!sessionId) return;

		let sessionEnded = false;

		const poll = async () => {
			if (sessionEnded) return;
			try {
				const response = await fetch(`/ui-api/stream/${sessionId}?action=ping`, { method: "POST" });
				if (response.status === 404) {
					// Session ended (stopped, failed, or idle-expired) — stop polling
					// and show the Start button again.
					sessionEnded = true;
					pollError = "Session ended.";
					session = null;
					pollSessionId = null;
					return;
				}
				if (!response.ok) throw new Error(`HTTP ${response.status}`);
				const dto = (await response.json()) as StreamStatusDto;
				session = {
					...session!,
					status: dto.status as StreamSession["status"],
					outputs: dto.outputs,
					emulationSupported: dto.emulationSupported
				};
				pollError = null;
			} catch {
				pollError = "Lost connection to the station.";
			}
		};

		const interval = setInterval(poll, POLL_INTERVAL_MS);
		return () => clearInterval(interval);
	});

	// ── Stop session on navigate-away (best effort) ───────────────────────────
	let stopSent = false;
	async function stopSessionBestEffort() {
		if (stopSent || !session) return;
		stopSent = true;
		try {
			await fetch(`/ui-api/stream/${session.id}?action=stop`, { method: "POST", keepalive: true });
		} catch {
			// Page is unloading — the station's idle timeout will clean up.
		}
	}

	beforeNavigate(({ to }) => {
		// Don't stop when staying on the same stream page (e.g. non-JS form submission
		// to ?/pair or ?/stop — the action itself handles the session).
		if (to?.url.pathname === `/stream/${data.game.id}`) return;
		stopSessionBestEffort();
	});

	// ── Save file list (placeholder data — no save API on the backend yet) ────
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

	async function handleNewSave() {
		// TODO: Create new save file (no save API on the backend yet)
		await stopSessionBestEffort();
		goto(resolve("/games"));
	}

	function handleOverwrite(id: number) {
		pendingSaveId = id;
		showOverwriteModal = true;
	}

	async function confirmOverwrite() {
		// TODO: Overwrite save file (no save API on the backend yet)
		await stopSessionBestEffort();
		goto(resolve("/games"));
	}

	async function handleQuit() {
		await stopSessionBestEffort();
		goto(resolve("/games"));
	}

	const sunshineOutput = $derived(session?.outputs.find((o) => o.requiresPinPairing));
	const rdpOutput = $derived(session?.outputs.find((o) => o.id === "rdp"));
	const vncOutput = $derived(session?.outputs.find((o) => o.id === "vnc-view"));

	// Console stream selection: RDP is the interactive primary; VNC (view-only) is
	// the fallback when RDP fails. The selector is only shown when both exist.
	type StreamKind = "rdp" | "vnc";
	let streamSelection = $state<StreamKind>("rdp");
	// Bumped by RdpViewer's onreconnect to force a full remount — remounting is
	// the reliable way to get a fresh RDP WebSocket connection.
	let rdpRemountKey = $state(0);
	// Fall back to whichever stream exists if the selected one is missing.
	const activeStream = $derived.by((): StreamKind | null => {
		if (streamSelection === "rdp" && rdpOutput) return "rdp";
		if (vncOutput) return "vnc";
		if (rdpOutput) return "rdp";
		return null;
	});
</script>

<svelte:head>
	<title>{data.game.name} — Stream — Emulation Station</title>
</svelte:head>

<div class="container mx-auto max-w-4xl px-4 py-6">
	<button
		type="button"
		class="mb-6 inline-block cursor-pointer text-sm opacity-60 hover:opacity-100"
		onclick={handleNavigateAway}
	>
		← Back to Game Library
	</button>

	<h1 class="mb-2 text-3xl font-bold">{data.game.name}</h1>

	{#if !session}
		{#if data.game.state !== "Ready"}
			<!-- Game is not Ready — can't start a session. -->
			<div class="rounded-lg border border-surface-300 bg-surface-100-900 p-6 text-center opacity-70">
				<p class="text-lg">This game is not ready to play yet.</p>
				{#if data.game.state === "Downloading" && data.game.progressPercent !== null}
					<div class="mx-auto mt-4 h-2 max-w-md overflow-hidden rounded-full bg-surface-300-700">
						<div class="h-full rounded-full bg-primary-500" style="width: {data.game.progressPercent}%"></div>
					</div>
					<p class="mt-2 text-sm opacity-60">Downloading… {data.game.progressPercent}%</p>
				{:else}
					<p class="mt-2 text-sm opacity-60">State: {data.game.state}</p>
				{/if}
			</div>
		{:else}
			<!-- Ready but no active session — user must explicitly start one.
			     Starting emulation is a POST (form action), never a load side effect,
			     so SvelteKit's hover/touch preloading can't trigger it. -->
			<div class="rounded-lg border border-surface-300 bg-surface-100-900 p-6 text-center">
				<p class="mb-4 text-lg opacity-80">Ready to play.</p>
				<form
					method="POST"
					action="?/start"
					use:enhance={() => {
						starting = true;
						return async ({ update }) => {
							await update();
							starting = false;
						};
					}}
				>
					<button type="submit" class="btn preset-filled-primary-500 px-8 py-3 text-lg" disabled={starting}>
						{starting ? "Starting…" : "Start Session"}
					</button>
				</form>
				{#if form?.message}
					<div
						class="mx-auto mt-4 max-w-md rounded border border-error-400 bg-error-300-700 px-4 py-2 text-sm text-error-50"
					>
						{form.message}
					</div>
				{/if}
				{#if pollError}
					<p class="mt-4 text-sm text-error-500">{pollError}</p>
				{/if}
			</div>
		{/if}
	{:else}
		{@const statusColor =
			session.status === "Running"
				? "text-success-500"
				: session.status === "Starting"
					? "text-warning-500"
					: session.status === "Failed"
						? "text-error-500"
						: "opacity-60"}

		<div class="mb-4 flex items-center gap-3">
			<span class="text-sm opacity-60">Session</span>
			<code class="bg-surface-100-800 rounded px-2 py-0.5 text-xs">{session.id.slice(0, 8)}</code>
			<span class="text-sm font-medium {statusColor}">{session.status}</span>
			{#if pollError}
				<span class="text-sm text-error-500">{pollError}</span>
			{/if}
			{#if !session.emulationSupported}
				<span class="text-sm text-warning-500">Emulation not supported on this station</span>
			{/if}
		</div>

		<!-- In-browser console: RDP over the per-session WebSocket bridge at
		     /api/stream/{sessionId}/ws/rdp (plain binary bytes, websockify-style),
		     rendered by the FreeRDP WASM client (static/rdp-wasm, built via
		     `npm run build:freerdp-wasm`). The VNC stream stays available as a
		     video-only fallback via the discreet selector in the viewer's corner. -->
		<div class="relative mb-8 overflow-hidden rounded-lg border border-surface-300">
			{#if activeStream && session.status === "Running"}
				{#if activeStream === "rdp" && rdpOutput}
					{#key rdpRemountKey}
						<RdpViewer sessionId={session.id} onreconnect={() => (rdpRemountKey += 1)} />
					{/key}
				{:else if vncOutput}
					<VncViewer host={vncOutput.connectionInfo.host} port={vncOutput.connectionInfo.port} />
				{/if}
				{#if rdpOutput && vncOutput}
					<div class="absolute top-2 left-2 z-10 flex overflow-hidden rounded-md opacity-60 hover:opacity-100">
						{#each ["rdp", "vnc"] as const as kind (kind)}
							{@const streamOutput = kind === "rdp" ? rdpOutput : vncOutput}
							{#if streamOutput}
								<button
									type="button"
									class="btn-icon cursor-pointer preset-tonal-surface px-2 text-xs uppercase {streamSelection === kind
										? 'preset-filled-primary-500'
										: ''}"
									title={kind === "rdp" ? "RDP console (audio/video)" : "VNC console (video)"}
									onclick={() => (streamSelection = kind)}
								>
									{kind}
								</button>
							{/if}
						{/each}
					</div>
				{/if}
			{:else}
				<div class="flex aspect-video w-full flex-col items-center justify-center bg-surface-100-900">
					<p class="text-lg opacity-60">
						{session.status === "Starting" ? "Session starting…" : "Console view unavailable"}
					</p>
					<p class="mt-1 text-sm opacity-40">Connect via Moonlight using the details below</p>
				</div>
			{/if}
		</div>

		<div class="grid gap-8 md:grid-cols-2">
			<div>
				<h2 class="mb-3 text-xl font-semibold">Connecting via Moonlight</h2>
				<ol class="list-inside list-decimal space-y-2 text-sm">
					<li>Ensure Moonlight is installed on your device.</li>
					<li>
						Add a new PC with the server address:
						<code class="bg-surface-100-800 rounded px-2 py-0.5">
							{sunshineOutput?.connectionInfo.host ?? import.meta.env.VITE_SUNSHINE_SERVER ?? "localhost"}
						</code>
					</li>
					<li>Select the server and choose this game from the library.</li>
					<li>Enter the PIN shown below when prompted by Moonlight.</li>
				</ol>

				{#if session.outputs.length > 0}
					<div class="mt-4 space-y-2 text-sm">
						{#each session.outputs as output (output.id)}
							<div class="rounded-lg border border-surface-300 bg-surface-100-900 px-4 py-2">
								<span class="font-medium">{output.displayName}</span>
								<code class="ml-2 opacity-60">
									{output.connectionInfo.host}:{output.connectionInfo.port}
								</code>
							</div>
						{/each}
					</div>
				{/if}
			</div>

			<div>
				<h2 class="mb-3 text-xl font-semibold">Enter PIN</h2>
				<form method="POST" action="?/pair" use:enhance>
					<input type="hidden" name="sessionId" value={session.id} />
					<div class="mb-3 flex gap-2">
						<input
							type="text"
							name="pin"
							placeholder="Enter PIN"
							class="input flex-1"
							required
							pattern={"\\d{4,6}"}
							title="Enter a 4-6 digit PIN"
							disabled={session.status !== "Running"}
						/>
						<button type="submit" class="btn cursor-pointer preset-filled" disabled={session.status !== "Running"}>
							Submit
						</button>
					</div>

					{#if form?.message}
						<div class="rounded border border-success-400 bg-success-300-700 px-4 py-2 text-sm text-success-50">
							{form.message}
						</div>
					{/if}
				</form>

				{#if session.status === "Starting"}
					<p class="mt-2 text-sm opacity-60">Waiting for the session to start…</p>
				{/if}

				<div class="mt-6">
					<form method="POST" action="?/stop" use:enhance>
						<input type="hidden" name="sessionId" value={session.id} />
						<button type="submit" class="btn cursor-pointer preset-filled-error-700-300"> Stop Session </button>
					</form>
				</div>
			</div>
		</div>
	{/if}
</div>

<!-- Save Game Modal (placeholder — no save API on the backend yet) -->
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
					{data.game.name} — Choose a save slot or create a new one.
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
					<Dialog.CloseTrigger class="btn preset-tonal">Cancel</Dialog.CloseTrigger>
					<button type="button" class="btn cursor-pointer preset-filled-error-700-300" onclick={confirmOverwrite}>
						Overwrite
					</button>
				</footer>
			</Dialog.Content>
		</Dialog.Positioner>
	</Portal>
</Dialog>
