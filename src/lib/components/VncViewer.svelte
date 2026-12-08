<script lang="ts">
	import { onMount, onDestroy } from "svelte";
	import RFB from "@novnc/novnc";
	import Maximize from "@lucide/svelte/icons/maximize";
	import Minimize from "@lucide/svelte/icons/minimize";
	import { getI18n } from "$lib/i18n";

	const i18n = getI18n();
	let { host, port }: { host: string; port: string } = $props();

	// noVNC's RFB constructor takes a target container and creates its own <canvas>
	// inside it — don't pass a <canvas>, or you get two nested canvases.
	let wrapper: HTMLDivElement;
	let container: HTMLDivElement;
	let rfb: RFB | null = null;
	let connected = $state(false);
	let connectionError = $state<{ type: "disconnect" } | { type: "security"; reason?: string } | null>(null);
	let retryTimer: ReturnType<typeof setTimeout> | null = null;
	let attempts = $state(0);
	let isFullscreen = $state(false);
	let destroyed = false;

	const RECONNECT_DELAY_MS = 2000;

	// noVNC 1.7 removed the `reconnect` option, and a disconnected RFB instance is
	// permanently dead — so every attempt (initial or after a drop) needs a fresh
	// instance. This is what makes the viewer retry when the websocket isn't up yet.
	function connect() {
		if (destroyed) return;
		attempts += 1;
		// QEMU's WebSocket VNC only accepts the root path — /websockify (the websockify
		// proxy convention) returns 404.
		rfb = new RFB(container, `ws://${host}:${port}`, {
			viewOnly: true, // console view only — no keyboard/mouse input
			shared: true, // allow multiple viewers (e.g. two tabs)
			wsProtocols: ["binary"] // QEMU's WebSocket VNC requires the 'binary' subprotocol
		});
		// Fit the remote desktop into the container, preserving aspect ratio, whenever
		// the container or the framebuffer changes size — no scrollbars, no distortion.
		// Disabled in fullscreen, where the console should render at native size.
		rfb.scaleViewport = !isFullscreen;

		rfb.addEventListener("connect", () => {
			connected = true;
			connectionError = null;
		});

		rfb.addEventListener("disconnect", (e) => {
			connected = false;
			if (e.detail.clean) return; // we tore it down ourselves — don't retry
			connectionError = { type: "disconnect" };
			scheduleReconnect();
		});

		rfb.addEventListener("securityfailure", (e) => {
			connectionError = { type: "security", reason: e.detail.reason };
		});
	}

	function scheduleReconnect() {
		if (destroyed || retryTimer) return;
		console.warn(`[VncViewer] attempt ${attempts} failed, retrying in ${RECONNECT_DELAY_MS / 1000}s`);
		retryTimer = setTimeout(() => {
			retryTimer = null;
			rfb = null; // old instance is already disconnected and unusable
			connect();
		}, RECONNECT_DELAY_MS);
	}

	function onFullscreenChange() {
		isFullscreen = document.fullscreenElement === wrapper;
		if (rfb) rfb.scaleViewport = !isFullscreen;
	}

	async function toggleFullscreen() {
		if (document.fullscreenElement) {
			await document.exitFullscreen();
		} else {
			try {
				await wrapper.requestFullscreen();
			} catch {
				// e.g. fullscreen blocked by the browser — leave the viewer as-is
			}
		}
	}

	onMount(() => {
		connect();
		document.addEventListener("fullscreenchange", onFullscreenChange);
	});

	onDestroy(() => {
		destroyed = true;
		document.removeEventListener("fullscreenchange", onFullscreenChange);
		if (retryTimer) clearTimeout(retryTimer);
		rfb?.disconnect();
		rfb = null;
	});
</script>

<div bind:this={wrapper} class="relative aspect-video w-full overflow-hidden bg-black">
	<div bind:this={container} class="vnc-container h-full w-full"></div>
	<button
		type="button"
		class="absolute top-2 right-2 z-10 btn-icon cursor-pointer preset-tonal-surface opacity-70 hover:opacity-100"
		title={i18n.t(isFullscreen ? "console.exitFullscreen" : "console.fullscreen")}
		onclick={toggleFullscreen}
	>
		{#if isFullscreen}
			<Minimize class="size-4" />
		{:else}
			<Maximize class="size-4" />
		{/if}
	</button>
	{#if !connected}
		<div class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface-100-900 text-center">
			{#if connectionError}
				<p class="text-sm text-error-500">
					{connectionError.type === "disconnect"
						? i18n.t("console.connectionLost")
						: i18n.t("console.securityFailure", { reason: connectionError.reason ?? i18n.t("console.unknownReason") })}
				</p>
				<p class="text-xs opacity-40">{i18n.t("console.reconnecting", { count: attempts })}</p>
			{:else}
				<p class="text-sm opacity-60">{i18n.t("console.connecting")}</p>
			{/if}
		</div>
	{/if}
</div>

<style>
	/* noVNC creates a <canvas> inside the container. scaleViewport sets an inline
	   scaled size that overrides this — this rule is just the pre-scale fallback. */
	.vnc-container :global(canvas) {
		width: 100%;
		height: 100%;
	}

	/* In fullscreen the browser sizes the element to the screen — drop the
	   16:9 constraint so the console fills it. */
	div:fullscreen {
		aspect-ratio: auto;
	}
</style>
