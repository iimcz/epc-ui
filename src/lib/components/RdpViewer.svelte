<script lang="ts">
	import { onMount, onDestroy } from "svelte";
	import Maximize from "@lucide/svelte/icons/maximize";
	import Minimize from "@lucide/svelte/icons/minimize";

	// Reconnect is delegated to the parent via `onreconnect`: it remounts this
	// component ({#key} in the stream page), which is the path that reliably
	// establishes a fresh WebSocket — an in-place retry of connect() did not.
	let { sessionId, onreconnect }: { sessionId: string; onreconnect: () => void } = $props();

	// Minimal shape of the Emscripten module object the sdl-freerdp glue expects.
	// The full client (FreeRDP SDL3 CLI compiled to WASM, built by
	// `npm run build:freerdp-wasm` into static/rdp-wasm/) is a classic script that
	// picks up a pre-defined global `Module` — there is no wasm-bindgen API.
	type EmscriptenModule = {
		canvas?: HTMLCanvasElement;
		locateFile?: (path: string, prefix?: string) => string;
		websocket?: {
			url?: string;
			on?: (event: "open" | "close" | "error" | "message", callback: (param: unknown) => void) => void;
		};
		onRuntimeInitialized?: () => void;
		callMain?: (args: string[]) => unknown;
	};

	// Served from static/rdp-wasm/ by `npm run build:freerdp-wasm` (gitignored).
	const WASM_SCRIPT_URL = "/rdp-wasm/sdl-freerdp.js";
	const WASM_SCRIPT_DIR = "/rdp-wasm/";
	const RECONNECT_DELAY_MS = 2000;
	const CONNECT_TIMEOUT_MS = 10000;

	// The glue source is fetched once per component instance (browser-cached)
	// and executed inside a fresh function scope per attempt — see loadModule.
	let glueSourcePromise: Promise<string> | null = null;
	function loadGlueSource(): Promise<string> {
		glueSourcePromise ??= fetch(WASM_SCRIPT_URL).then((res) => {
			if (!res.ok) throw new Error("RDP client not built — run `npm run build:freerdp-wasm`");
			return res.text();
		});
		return glueSourcePromise;
	}

	// CLI args for the sdl-freerdp client. The /v: dial target is a placeholder —
	// the bridge at the WebSocket URL below is authoritative for the real target.
	// /sec:tls = TLS security: the station's RDP listener requires SSL, and a
	// client that doesn't offer TLS gets SSL_REQUIRED_BY_SERVER. (/sec:rdp,
	// standard RDP security, no longer exists in FreeRDP 3 — it only produced
	// "Unsupported command line syntax" warnings.) /cert:ignore accepts the
	// server's self-signed certificate. No CredSSP/NLA, so the guest shows an
	// in-session login screen (same model as before). Do NOT pass /u:/p: here,
	// not even empty: any pre-set credentials are sent in the logon Info PDU and
	// the server drops the session ~2s after logon (observed as BIO_read retries
	// exceeded with no ERRINFO). With no credentials at all the login stays
	// in-band on the remote screen; if the client ever raises an SDL credential
	// dialog instead, the dialog.close(0) glue shim answers it immediately so
	// the tab can't freeze (see RDP-issues.md issue 5). /size: is the FreeRDP 3
	// syntax — /w and /h were dropped in v3 (they only produced "Unsupported
	// command line syntax" warnings and left the desktop size 0x0, which is
	// where the 'width: NaNpx' console errors came from).
	const RDP_ARGS = ["/v:127.0.0.1:3389", "/sec:tls", "/cert:ignore", "/u:", "/p:", "/size:1280x720"];

	let wrapper: HTMLDivElement;
	let canvas: HTMLCanvasElement;
	let module: EmscriptenModule | null = null;
	let connected = $state(false);
	let hasConnected = false;
	let error = $state<string | null>(null);
	let attempts = $state(0);
	let isFullscreen = $state(false);
	let destroyed = false;
	let attemptEnded = false;
	let attemptInFlight = false;
	let retryTimer: ReturnType<typeof setTimeout> | null = null;
	let connectWatchdog: ReturnType<typeof setTimeout> | null = null;
	let resizeObserver: ResizeObserver | null = null;
	let glueGuard: MutationObserver | null = null;

	function wsUrl() {
		const proto = location.protocol === "https:" ? "wss://" : "ws://";
		return `${proto}${location.host}/api/stream/${sessionId}/ws/rdp`;
	}

	// Starts the glue with a fresh Module. The runtime exits when the client
	// exits (EXIT_RUNTIME=1), so every attempt needs a fresh Module — an exited
	// one can't be restarted. The glue is a classic script whose top-level
	// class/let bindings land in the page's global lexical environment, so
	// injecting its <script src> tag a second time (viewer remount on a VNC/RDP
	// switch, or a reconnect) throws "redeclaration of let ...". Instead the
	// source is fetched once and executed inside a fresh function scope per
	// attempt: the bindings stay local and re-execution is always safe.
	function loadModule(): Promise<EmscriptenModule> {
		return loadGlueSource().then(
			(source) =>
				new Promise<EmscriptenModule>((resolve, reject) => {
					const m: EmscriptenModule = {
						canvas,
						// Emscripten's browser socket layer connects every POSIX socket to
						// this exact WebSocket URL (binary subprotocol) instead of ws://host:port/.
						websocket: { url: wsUrl() },
						// Executed inline, document.currentScript.src is empty — resolve
						// the wasm and audio worklet relative to the glue's own directory.
						locateFile: (path) => (path.startsWith("/") ? path : `${WASM_SCRIPT_DIR}${path}`),
						onRuntimeInitialized: () => resolve(m)
					};
					(window as unknown as { Module: EmscriptenModule }).Module = m;
					// The pthread pool spawns `new Worker(_scriptName)` with _scriptName
					// taken from document.currentScript.src — point it back at the real
					// glue URL. The build is pinned (emsdk 6.0.12 + FREERDP_COMMIT in
					// docker/freerdp-wasm.Dockerfile); if the minified anchor ever changes,
					// fail loudly instead of spawning a broken worker.
					const scriptAnchor = "_scriptName=globalThis.document?.currentScript?.src";
					if (!source.includes(scriptAnchor)) {
						reject(new Error("sdl-freerdp.js build changed — update the _scriptName shim in RdpViewer.svelte"));
						return;
					}
					const scriptUrl = `${location.origin}${WASM_SCRIPT_URL}`;
					let wrapped = source.replace(scriptAnchor, `_scriptName=${JSON.stringify(scriptUrl)}`);
					// SDL dialogs (message boxes, credential prompts) are HTML <dialog>
					// elements the wasm waits on by polling dialog.open/returnValue in an
					// _emscripten_sleep loop. When a dialog appears (e.g. after an empty
					// login is rejected and the server drops the connection) that loop
					// livelocks the tab ("Script terminated by timeout"). Answer every
					// dialog immediately with the default (first) button instead of
					// showing it — the viewer's own overlay/reconnect UI reports failures.
					const dialogAnchor = "dialog.showModal()";
					if (!wrapped.includes(dialogAnchor)) {
						reject(new Error("sdl-freerdp.js build changed — update the showModal shim in RdpViewer.svelte"));
						return;
					}
					wrapped = wrapped.replace(dialogAnchor, "dialog.close(0)");
					// Track every WebSocket the glue's socket layer creates so a retry can
					// close the previous attempt's socket — a still-open old connection makes
					// the RDP server kick the NEW one (ERRINFO_DISCONNECTED_BY_OTHER_CONNECTION).
					const socketAnchor = 'ws.binaryType="arraybuffer"';
					if (!wrapped.includes(socketAnchor)) {
						reject(new Error("sdl-freerdp.js build changed — update the socket-tracking shim in RdpViewer.svelte"));
						return;
					}
					wrapped = wrapped.replace(
						socketAnchor,
						'ws.binaryType="arraybuffer";(globalThis.__rdpSockets??=new Set()).add(ws)'
					);
					const script = document.createElement("script");
					// The pre-declared `var Module` makes the glue's own
					// `var Module = typeof Module != "undefined" ? Module : {}` pick up
					// this attempt's Module object instead of creating a fresh one.
					script.textContent = `(() => {\nvar Module = globalThis.Module;\n${wrapped}\n})();\n//# sourceURL=${WASM_SCRIPT_URL}`;
					script.onerror = () => reject(new Error("Failed to execute the RDP client script"));
					document.head.appendChild(script);
					script.remove();
				})
		);
	}

	// Closes every WebSocket the glue created in previous attempts. The RDP server
	// allows a single session per bridge: if the old socket is still open when the
	// new attempt connects, the server disconnects the NEW one
	// (ERRINFO_DISCONNECTED_BY_OTHER_CONNECTION) and the two instances keep
	// kicking each other in a loop.
	function closeStaleSockets() {
		const set = (globalThis as unknown as { __rdpSockets?: Set<WebSocket> }).__rdpSockets;
		if (!set) return;
		for (const ws of set) {
			try {
				ws.close();
			} catch {
				// already closed
			}
		}
		set.clear();
	}

	// The wasm client speaks plain RDP bytes over the WebSocket — the bridge at
	// /api/stream/{id}/ws/rdp is a websockify-style forwarder, no RDCleanPath.
	async function connect() {
		if (destroyed || attemptInFlight) return;
		attemptInFlight = true;
		attempts += 1;
		attemptEnded = false;
		closeStaleSockets();
		try {
			module = await loadModule();
			module.websocket?.on?.("open", () => {
				if (connectWatchdog) {
					clearTimeout(connectWatchdog);
					connectWatchdog = null;
				}
				connected = true;
				hasConnected = true;
				error = null;
				fitCanvas();
			});
			module.websocket?.on?.("close", () => handleEnd("WebSocket closed"));
			module.websocket?.on?.("error", () => handleEnd("WebSocket error"));
			// Watchdog: if the WebSocket never opens (bridge not up yet), still end
			// the attempt so the retry loop keeps opening fresh connections instead
			// of hanging on the first one forever.
			connectWatchdog = setTimeout(() => handleEnd("WebSocket connect timeout"), CONNECT_TIMEOUT_MS);
			// With ASYNCIFY, callMain does NOT block — it returns a Promise that
			// settles when the RDP session ends. The attempt stays in flight until
			// that settles; treating the call as synchronous would end the attempt
			// immediately and spawn a second client that kicks the first one off
			// the server (ERRINFO_DISCONNECTED_BY_OTHER_CONNECTION).
			const result = module.callMain?.(RDP_ARGS);
			if (result instanceof Promise) {
				result.then(
					() => handleEnd("session ended"),
					(e: unknown) => handleEnd(e instanceof Error ? e.message : String(e))
				);
			} else {
				handleEnd("session ended");
			}
		} catch (e) {
			handleEnd(e instanceof Error ? e.message : String(e));
		}
	}

	function handleEnd(reason: string) {
		attemptInFlight = false;
		if (destroyed || attemptEnded) return;
		attemptEnded = true;
		if (connectWatchdog) {
			clearTimeout(connectWatchdog);
			connectWatchdog = null;
		}
		connected = false;
		// Don't alarm the user while the bridge simply isn't up yet on the first tries.
		if (hasConnected) error = `Connection lost (${reason}).`;
		scheduleReconnect();
	}

	function scheduleReconnect() {
		if (destroyed || retryTimer) return;
		console.warn(`[RdpViewer] attempt ${attempts} failed, remounting viewer in ${RECONNECT_DELAY_MS / 1000}s`);
		retryTimer = setTimeout(() => {
			retryTimer = null;
			onreconnect();
		}, RECONNECT_DELAY_MS);
	}

	// ── Scaling ─────────────────────────────────────────────────────────────────
	// SDL renders at the remote desktop's native size; the canvas is letterboxed
	// into the container with CSS. In fullscreen the wrapper is screen-sized and
	// the canvas is fitted the same way.

	function fitCanvas() {
		if (!wrapper || !canvas || !canvas.width || !canvas.height) return;
		const cw = wrapper.clientWidth;
		const ch = wrapper.clientHeight;
		if (!cw || !ch) return;
		const scale = Math.min(cw / canvas.width, ch / canvas.height);
		if (!Number.isFinite(scale) || scale <= 0) return;
		// Idempotent sets: the glueGuard observer below watches canvas style
		// changes, and re-setting the same value would retrigger it forever.
		const w = `${Math.floor(canvas.width * scale)}px`;
		const h = `${Math.floor(canvas.height * scale)}px`;
		if (canvas.style.width !== w) canvas.style.width = w;
		if (canvas.style.height !== h) canvas.style.height = h;
	}

	// The wasm client's emscripten backend hijacks the page when it fullscreens
	// its dummy window during startup display detection — before and regardless
	// of the actual requestFullscreen() call we stub out: SDL3's "fill document
	// background" moves every <body> child into a hidden div and pins the canvas
	// at top:0/left:0 with position:fixed, and Emscripten's resize-for-fullscreen
	// sets document.body.style.backgroundColor ||= "black" plus screen-sized
	// canvas styles. That is the "whole site turns black" takeover. Undo any of
	// it the moment it happens.
	type FillDiv = HTMLElement & {
		SDL3_canvas?: HTMLCanvasElement & {
			SDL3_original_position?: string;
			SDL3_original_top?: string;
			SDL3_original_left?: string;
		};
		SDL3_canvas_parent?: Node;
		SDL3_canvas_nextsib?: Node | null;
	};
	function undoGluePageHijack() {
		const fill = document.getElementById("SDL3_fill_document_background_elements") as FillDiv | null;
		if (fill) {
			const c = fill.SDL3_canvas;
			if (c && fill.SDL3_canvas_parent) {
				if (fill.SDL3_canvas_nextsib) fill.SDL3_canvas_parent.insertBefore(c, fill.SDL3_canvas_nextsib);
				else fill.SDL3_canvas_parent.appendChild(c);
				const pos = c.SDL3_original_position ?? "";
				const top = c.SDL3_original_top ?? "";
				const left = c.SDL3_original_left ?? "";
				if (c.style.position !== pos) c.style.position = pos;
				if (c.style.top !== top) c.style.top = top;
				if (c.style.left !== left) c.style.left = left;
			}
			while (fill.firstChild) document.body.insertBefore(fill.firstChild, fill);
			fill.remove();
		}
		if (document.body.style.backgroundColor) document.body.style.backgroundColor = "";
		fitCanvas();
	}

	function onFullscreenChange(e: Event) {
		// Registered in onMount, i.e. before the glue installs its own
		// fullscreenchange listener when the wasm client requests fullscreen.
		// Block it: the glue's handler treats `canvas.parentNode` as its own
		// fullscreen container and, on fullscreen exit, would rip the wrapper
		// out of the DOM, and on enter resize the canvas backing store.
		e.stopImmediatePropagation();
		// The wasm client must never own fullscreen (see onMount) — if it
		// somehow does, exit immediately so the page isn't blacked out.
		if (document.fullscreenElement === canvas) {
			void document.exitFullscreen();
			return;
		}
		isFullscreen = document.fullscreenElement === wrapper;
		fitCanvas();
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
		// On the emscripten backend the SDL client's display detection creates a
		// dummy window and calls SDL_SetWindowFullscreen on it, which ends up as
		// `canvas.requestFullscreen()` at startup. In a real browser that
		// succeeds and the canvas becomes the fullscreen element — the browser
		// paints it black across the whole viewport, taking over the site; when
		// denied, the rejection propagates into callMain and kills the attempt.
		// Stub it out: the console stays embedded in the page and the wrapper's
		// fullscreen button is the only fullscreen path.
		canvas.requestFullscreen = () => Promise.resolve();
		// Register before connect(): the glue installs its own fullscreenchange
		// listener during callMain, and ours must run first to block it.
		document.addEventListener("fullscreenchange", onFullscreenChange);
		// Don't let a hidden/reloaded tab's socket linger and kick the live one.
		window.addEventListener("pagehide", closeStaleSockets);
		glueGuard = new MutationObserver(undoGluePageHijack);
		glueGuard.observe(document.body, { childList: true, attributes: true, attributeFilter: ["style"] });
		glueGuard.observe(canvas, { attributes: true, attributeFilter: ["style"] });
		resizeObserver = new ResizeObserver(fitCanvas);
		resizeObserver.observe(wrapper);
		connect();
	});

	onDestroy(() => {
		destroyed = true;
		document.removeEventListener("fullscreenchange", onFullscreenChange);
		window.removeEventListener("pagehide", closeStaleSockets);
		if (retryTimer) clearTimeout(retryTimer);
		if (connectWatchdog) clearTimeout(connectWatchdog);
		closeStaleSockets();
		resizeObserver?.disconnect();
		glueGuard?.disconnect();
		// The wasm runtime has no clean shutdown hook exported — abandon it; the
		// WebSocket closes with the page/module teardown.
		module = null;
		delete (window as unknown as { Module?: EmscriptenModule }).Module;
	});
</script>

<div bind:this={wrapper} class="relative aspect-video w-full overflow-hidden bg-black">
	<!-- SDL3 renders into this canvas (also set as Module.canvas). -->
	<canvas
		bind:this={canvas}
		id="canvas"
		class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 outline-none"
	></canvas>
	<button
		type="button"
		class="absolute top-2 right-2 z-10 btn-icon cursor-pointer preset-tonal-surface opacity-70 hover:opacity-100"
		title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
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
			{#if error}
				<p class="text-sm text-error-500">{error}</p>
				<p class="text-xs opacity-40">Reconnecting automatically (attempt {attempts})…</p>
			{:else}
				<p class="text-sm opacity-60">Connecting to console…</p>
			{/if}
		</div>
	{/if}
</div>

<style>
	/* In fullscreen the browser sizes the element to the screen — drop the
	   16:9 constraint so the console can fill it. */
	div:fullscreen {
		aspect-ratio: auto;
	}
</style>
