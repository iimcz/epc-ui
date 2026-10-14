<script lang="ts">
	import { onMount, onDestroy } from "svelte";
	import RFB from "@novnc/novnc";

	let { host, port }: { host: string; port: string } = $props();

	// noVNC's RFB constructor takes a target container and creates its own <canvas>
	// inside it — don't pass a <canvas>, or you get two nested canvases.
	let container: HTMLDivElement;
	let rfb: RFB | null = null;
	let connected = $state(false);
	let error = $state<string | null>(null);

	onMount(() => {
		// QEMU's WebSocket VNC only accepts the root path — /websockify (the websockify
		// proxy convention) returns 404.
		rfb = new RFB(container, `ws://${host}:${port}`, {
			viewOnly: true, // console view only — no keyboard/mouse input
			shared: true, // allow multiple viewers (e.g. two tabs)
			wsProtocols: ["binary"], // QEMU's WebSocket VNC requires the 'binary' subprotocol
			reconnect: true,
			reconnectDelay: 2000
		});

		rfb.addEventListener("connect", () => {
			connected = true;
			error = null;
		});

		rfb.addEventListener("disconnect", (e) => {
			connected = false;
			if (!e.detail.clean) {
				error = "Connection lost.";
			}
		});

		rfb.addEventListener("securityfailure", (e) => {
			error = `Security failure: ${e.detail.reason ?? "unknown"}`;
		});
	});

	onDestroy(() => {
		rfb?.disconnect();
		rfb = null;
	});
</script>

<div class="relative aspect-video w-full overflow-hidden bg-black">
	<div bind:this={container} class="vnc-container h-full w-full"></div>
	{#if !connected}
		<div class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface-100-900 text-center">
			{#if error}
				<p class="text-sm text-error-500">{error}</p>
				<p class="text-xs opacity-40">The console view reconnects automatically.</p>
			{:else}
				<p class="text-sm opacity-60">Connecting to console…</p>
			{/if}
		</div>
	{/if}
</div>

<style>
	/* noVNC creates a <canvas> inside the container — stretch it to fill. */
	.vnc-container :global(canvas) {
		width: 100%;
		height: 100%;
	}
</style>
