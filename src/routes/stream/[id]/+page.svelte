<script lang="ts">
	import { enhance } from "$app/forms";
	import { onMount, tick, untrack } from "svelte";
	import type { SubmitFunction } from "@sveltejs/kit";
	import { afterNavigate, beforeNavigate } from "$app/navigation";
	import { resolve } from "$app/paths";
	import RdpViewer from "$lib/components/RdpViewer.svelte";
	import type { Game, GameState } from "$lib/game";
	import type { StreamSession } from "$lib/stream";
	import type { StreamStatusDto } from "$lib/api-types";
	import { getI18n, type MessageKey } from "$lib/i18n";

	const i18n = getI18n();
	const percentFormat = $derived(new Intl.NumberFormat(i18n.locale, { style: "percent" }));

	type ActionMessage = { messageKey?: MessageKey; gameState?: GameState };

	const outputLabels = new Map<string, MessageKey>([
		["rdp", "streamOutput.rdp"],
		["sunshine", "streamOutput.sunshine"],
		["vnc-view", "streamOutput.vnc-view"]
	]);

	let {
		data,
		form
	}: {
		data: { game: Game; session: StreamSession | null };
		form: (ActionMessage & { stopped?: boolean }) | undefined;
	} = $props();

	let session = $state<StreamSession | null>(untrack(() => data.session));
	let pollSessionId = $derived(session?.id);
	let pollError = $state<MessageKey | null>(null);
	let stopped = $state(false);
	let startForm: HTMLFormElement | undefined = $state();
	let startError = $state<ActionMessage | null>(untrack(() => form ?? null));
	let openedGameId: string | undefined;
	let startAttempt: symbol | undefined;

	let VncViewer = $state<typeof import("$lib/components/VncViewer.svelte").default>();
	let viewerLoadFailed = $state(false);

	onMount(async () => {
		// noVNC uses browser globals when imported.
		try {
			VncViewer = (await import("$lib/components/VncViewer.svelte")).default;
		} catch {
			viewerLoadFailed = true;
		}
	});

	afterNavigate(async () => {
		const { id, state } = data.game;
		if (openedGameId === id) return;
		openedGameId = id;
		session = data.session;
		pollError = null;
		startError = form?.messageKey ? form : null;
		stopped = !!form?.stopped;

		if (state !== "Ready" || session || stopped || startError) return;
		await tick();
		if (openedGameId === id) startForm?.requestSubmit();
	});

	const launch: SubmitFunction<{ startedSession: StreamSession }, ActionMessage> = ({ cancel }) => {
		if (startAttempt) {
			cancel();
			return;
		}

		const attempt = Symbol();
		startAttempt = attempt;
		startError = null;
		pollError = null;
		stopped = false;

		return async ({ result, update }) => {
			const started = result.type === "success" ? result.data?.startedSession : undefined;
			if (startAttempt !== attempt) {
				if (started) await stopSessionBestEffort(started.id);
				return;
			}

			startAttempt = undefined;
			if (started) {
				session = started;
				await update({ invalidateAll: false, reset: false });
			} else {
				startError = (result.type === "failure" && result.data) || { messageKey: "stream.startFailed" };
			}
		};
	};

	$effect(() => {
		if (form?.stopped) {
			session = null;
			pollError = null;
			stopped = true;
		}
	});

	// ── Polling + keep-alive ──────────────────────────────────────────────────
	// The station's ping endpoint returns the full session DTO, so each poll both
	// refreshes the UI and resets the session's idle-timeout lease (default 300s).
	const POLL_INTERVAL_MS = 5_000;

	$effect(() => {
		const sessionId = pollSessionId;
		if (!sessionId) return;

		let cancelled = false;
		let timer: ReturnType<typeof setTimeout>;
		const poll = async () => {
			try {
				const response = await fetch(`/ui-api/stream/${sessionId}?action=ping`, { method: "POST" });
				if (cancelled) return;
				if (response.status === 404) {
					pollError = "stream.sessionEnded";
					session = null;
					return;
				}
				if (!response.ok) throw new Error(`HTTP ${response.status}`);
				const dto = (await response.json()) as StreamStatusDto;
				if (cancelled || session?.id !== sessionId) return;
				session = {
					...session,
					status: dto.status as StreamSession["status"],
					outputs: dto.outputs,
					emulationSupported: dto.emulationSupported
				};
				pollError = null;
			} catch {
				if (!cancelled) pollError = "stream.connectionLost";
			} finally {
				if (!cancelled && session?.id === sessionId) timer = setTimeout(poll, POLL_INTERVAL_MS);
			}
		};

		timer = setTimeout(poll, POLL_INTERVAL_MS);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	});

	async function stopSessionBestEffort(sessionId: string) {
		try {
			await fetch(`/ui-api/stream/${sessionId}?action=stop`, { method: "POST", keepalive: true });
		} catch {
			// The station's idle timeout also cleans up abandoned sessions.
		}
	}

	beforeNavigate(({ to }) => {
		if (to?.url.pathname === resolve("/stream/[id]", { id: data.game.id })) return;
		openedGameId = undefined;
		startAttempt = undefined;
		if (session) void stopSessionBestEffort(session.id);
	});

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
	<title>{i18n.t("stream.title", { game: data.game.name })}</title>
</svelte:head>

<div class="container mx-auto max-w-4xl px-4 py-6">
	<a href={resolve("/games")} class="mb-6 inline-block text-sm opacity-60 hover:opacity-100">
		← {i18n.t("stream.back")}
	</a>

	<h1 class="mb-2 text-3xl font-bold">{data.game.name}</h1>

	{#if !session}
		{#if data.game.state !== "Ready"}
			<!-- Game is not Ready — can't start a session. -->
			<div class="rounded-lg border border-surface-300 bg-surface-100-900 p-6 text-center opacity-70">
				<p class="text-lg">{i18n.t("stream.gameNotReady")}</p>
				{#if data.game.state === "Downloading" && data.game.progressPercent !== null}
					<div class="mx-auto mt-4 h-2 max-w-md overflow-hidden rounded-full bg-surface-300-700">
						<div class="h-full rounded-full bg-primary-500" style="width: {data.game.progressPercent}%"></div>
					</div>
					<p class="mt-2 text-sm opacity-60">
						{i18n.t("games.downloading", { progress: percentFormat.format(data.game.progressPercent / 100) })}
					</p>
				{:else}
					<p class="mt-2 text-sm opacity-60">
						{i18n.t("stream.gameState", { state: i18n.t(`gameState.${data.game.state}`) })}
					</p>
				{/if}
			</div>
		{:else}
			<form
				method="POST"
				action="?/start"
				bind:this={startForm}
				use:enhance={launch}
				class="rounded-lg border border-surface-300 bg-surface-100-900 p-6 text-center"
			>
				{#if startError || pollError || stopped}
					<p class="mb-4 text-lg" role="status">
						{i18n.t(startError?.messageKey ?? pollError ?? "stream.sessionStopped")}
						{#if startError?.gameState}
							{i18n.t("stream.gameState", { state: i18n.t(`gameState.${startError.gameState}`) })}
						{/if}
					</p>
					<button type="submit" class="btn preset-filled-primary-500">{i18n.t("stream.tryAgain")}</button>
				{:else}
					<p class="text-lg opacity-80" role="status">{i18n.t("stream.starting")}</p>
					<noscript>
						<button type="submit" class="btn preset-filled-primary-500">{i18n.t("stream.start")}</button>
					</noscript>
				{/if}
			</form>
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
			<span class="text-sm opacity-60">{i18n.t("stream.session")}</span>
			<code class="bg-surface-100-800 rounded px-2 py-0.5 text-xs">{session.id.slice(0, 8)}</code>
			<span class="text-sm font-medium {statusColor}">{i18n.t(`streamStatus.${session.status}`)}</span>
			{#if pollError}
				<span class="text-sm text-error-500">{i18n.t(pollError)}</span>
			{/if}
			{#if !session.emulationSupported}
				<span class="text-sm text-warning-500">{i18n.t("stream.emulationUnavailable")}</span>
			{/if}
		</div>

		<div class="relative mb-8 overflow-hidden rounded-lg border border-surface-300">
			{#if session.status === "Running" && activeStream === "rdp"}
				{#key rdpRemountKey}
					<RdpViewer sessionId={session.id} onreconnect={() => (rdpRemountKey += 1)} />
				{/key}
			{:else if session.status === "Running" && activeStream === "vnc" && VncViewer && vncOutput}
				<VncViewer host={vncOutput.connectionInfo.host} port={vncOutput.connectionInfo.port} />
			{:else}
				<div class="flex aspect-video w-full flex-col items-center justify-center bg-surface-100-900">
					<p class="text-lg opacity-60">
						{i18n.t(
							session.status === "Starting"
								? "stream.starting"
								: session.status === "Running" && activeStream === "vnc" && !viewerLoadFailed
									? "console.connecting"
									: "stream.consoleUnavailable"
						)}
					</p>
					<p class="mt-1 text-sm opacity-40">{i18n.t("stream.moonlightHint")}</p>
				</div>
			{/if}
			{#if session.status === "Running" && rdpOutput && vncOutput}
				<div class="absolute top-2 left-2 z-10 flex overflow-hidden rounded-md opacity-60 hover:opacity-100">
					{#each ["rdp", "vnc"] as const as kind (kind)}
						<button
							type="button"
							class="btn-icon cursor-pointer preset-tonal-surface px-2 text-xs uppercase {activeStream === kind
								? 'preset-filled-primary-500'
								: ''}"
							aria-pressed={activeStream === kind}
							title={i18n.t(kind === "rdp" ? "console.rdp" : "console.vnc")}
							onclick={() => (streamSelection = kind)}
						>
							{kind}
						</button>
					{/each}
				</div>
			{/if}
		</div>

		<div class="grid gap-8 md:grid-cols-2">
			<div>
				<h2 class="mb-3 text-xl font-semibold">{i18n.t("stream.moonlightTitle")}</h2>
				<ol class="list-inside list-decimal space-y-2 text-sm">
					<li>{i18n.t("stream.moonlightInstall")}</li>
					<li>
						{i18n.t("stream.moonlightAddress")}
						<code class="bg-surface-100-800 rounded px-2 py-0.5">
							{sunshineOutput?.connectionInfo.host ?? import.meta.env.VITE_SUNSHINE_SERVER ?? "localhost"}
						</code>
					</li>
					<li>{i18n.t("stream.moonlightGame")}</li>
					<li>{i18n.t("stream.moonlightPin")}</li>
				</ol>

				{#if session.outputs.length > 0}
					<div class="mt-4 space-y-2 text-sm">
						{#each session.outputs as output (output.id)}
							{@const label = outputLabels.get(output.id)}
							<div class="rounded-lg border border-surface-300 bg-surface-100-900 px-4 py-2">
								<span class="font-medium">{label ? i18n.t(label) : output.displayName}</span>
								<code class="ml-2 opacity-60">
									{output.connectionInfo.host}:{output.connectionInfo.port}
								</code>
							</div>
						{/each}
					</div>
				{/if}
			</div>

			<div>
				<h2 class="mb-3 text-xl font-semibold">{i18n.t("stream.enterPin")}</h2>
				<form method="POST" action="?/pair" use:enhance>
					<input type="hidden" name="sessionId" value={session.id} />
					<div class="mb-3 flex gap-2">
						<input
							type="text"
							name="pin"
							placeholder={i18n.t("stream.enterPin")}
							aria-label={i18n.t("stream.enterPin")}
							class="input flex-1"
							required
							pattern={"\\d{4,6}"}
							title={i18n.t("stream.pinFormat")}
							disabled={session.status !== "Running"}
						/>
						<button type="submit" class="btn cursor-pointer preset-filled" disabled={session.status !== "Running"}>
							{i18n.t("stream.submitPin")}
						</button>
					</div>

					{#if form?.messageKey}
						<div class="rounded border border-success-400 bg-success-300-700 px-4 py-2 text-sm text-success-50">
							{i18n.t(form.messageKey)}
						</div>
					{/if}
				</form>

				{#if session.status === "Starting"}
					<p class="mt-2 text-sm opacity-60">{i18n.t("stream.waiting")}</p>
				{/if}

				<div class="mt-6">
					<form method="POST" action="?/stop" use:enhance>
						<input type="hidden" name="sessionId" value={session.id} />
						<button type="submit" class="btn cursor-pointer preset-filled-error-700-300">
							{i18n.t("stream.stop")}
						</button>
					</form>
				</div>
			</div>
		</div>
	{/if}
</div>
