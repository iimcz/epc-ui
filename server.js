// Production entry: adapter-node's SvelteKit handler plus a same-origin WebSocket
// proxy for the RDP console stream. The browser connects to
// /api/stream/{sessionId}/ws/rdp on THIS server; we forward the upgrade to the
// emulation-station's bridge (same path) with the user's Bearer token from the
// httpOnly cookie attached — the browser never talks to the station directly.
// Bytes are plain RDP both ways (websockify-style binary WebSocket).
//
// Usage: npm run build && npm start   (PORT/HOST env vars, adapter-node defaults)

import http from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { handler } from "./build/handler.js";

const STATION_API_URL = process.env.STATION_API_URL ?? "http://localhost:5239";
const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? "0.0.0.0";

const RDP_WS_PATH = /^\/api\/stream\/([^/]+)\/ws\/rdp\/?$/;
const ACCESS_TOKEN_COOKIE = "tms_access_token";

const wss = new WebSocketServer({ noServer: true });

function accessTokenFrom(req) {
	const cookie = req.headers.cookie ?? "";
	const m = new RegExp(`(?:^|;\\s*)${ACCESS_TOKEN_COOKIE}=([^;]+)`).exec(cookie);
	return m ? decodeURIComponent(m[1]) : undefined;
}

// Same cross-origin isolation headers as hooks.server.ts, but applied to every
// response: adapter-node's sirv serves static assets (/rdp-wasm/*) before the
// SvelteKit hooks run, and under require-corp the pthread Worker script
// (sdl-freerdp.js) is rejected without a Cross-Origin-Resource-Policy header.
const server = http.createServer((req, res) => {
	res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
	res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
	res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
	handler(req, res);
});

server.on("upgrade", (req, socket, head) => {
	const sessionId = RDP_WS_PATH.exec(new URL(req.url ?? "/", "http://localhost").pathname)?.[1];
	if (!sessionId) return socket.destroy();

	const token = accessTokenFrom(req);
	const upstreamUrl = `${STATION_API_URL.replace(/^http/, "ws")}/api/stream/${sessionId}/ws/rdp`;
	const upstream = new WebSocket(upstreamUrl, {
		headers: token ? { Authorization: `Bearer ${token}` } : {},
		protocols: "binary" // the station bridge speaks the binary subprotocol
	});

	// Only accept the browser side once the station accepted us, so the RDP
	// client's first bytes (X.224) are never sent into a dead socket.
	upstream.on("open", () => {
		wss.handleUpgrade(req, socket, head, (client) => {
			client.on("message", (data, isBinary) => upstream.send(data, { binary: isBinary }));
			upstream.on("message", (data, isBinary) => client.send(data, { binary: isBinary }));
			client.on("close", () => upstream.close());
			upstream.on("close", () => client.close());
			client.on("error", () => upstream.close());
			upstream.on("error", () => client.close());
		});
	});
	upstream.on("error", () => socket.destroy());
});

server.listen(PORT, HOST, () => {
	console.log(`Listening on http://${HOST}:${PORT}`);
});
