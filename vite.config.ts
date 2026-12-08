import tailwindcss from "@tailwindcss/vite";
import adapter from "@sveltejs/adapter-node";
import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite";

const STATION_API_URL = process.env.STATION_API_URL ?? "http://localhost:5239";

// Cross-origin isolation headers for the FreeRDP WASM client (SharedArrayBuffer
// pthreads). hooks.server.ts sets these on app responses, but static assets like
// /rdp-wasm/sdl-freerdp.js are served by Vite's static middleware BEFORE the
// SvelteKit hooks run — and under require-corp, Chrome refuses to load the
// pthread Worker script without a Cross-Origin-Resource-Policy header, even
// though it is same-origin. So set them on every response at this layer too.
function setIsolationHeaders(res: { setHeader(name: string, value: string): void }) {
	res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
	res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
	res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
}

const crossOriginIsolation = {
	name: "cross-origin-isolation",
	configureServer(server: {
		middlewares: {
			use(fn: (req: unknown, res: Parameters<typeof setIsolationHeaders>[0], next: () => void) => void): void;
		};
	}) {
		server.middlewares.use((_req, res, next) => {
			setIsolationHeaders(res);
			next();
		});
	},
	configurePreviewServer(server: {
		middlewares: {
			use(fn: (req: unknown, res: Parameters<typeof setIsolationHeaders>[0], next: () => void) => void): void;
		};
	}) {
		server.middlewares.use((_req, res, next) => {
			setIsolationHeaders(res);
			next();
		});
	}
};

export default defineConfig({
	server: {
		proxy: {
			// Same-origin WebSocket proxy for the RDP console stream in dev: the
			// browser dials /api/stream/{sessionId}/ws/rdp on the Vite server, which
			// forwards the upgrade to the station with the Bearer token from the
			// httpOnly cookie attached (production does this in server.js).
			"/api/stream": {
				target: STATION_API_URL,
				ws: true,
				changeOrigin: true,
				configure: (proxy) => {
					proxy.on("proxyReqWs", (proxyReq, req) => {
						const cookie = req.headers.cookie ?? "";
						const m = /(?:^|;\s*)tms_access_token=([^;]+)/.exec(cookie);
						if (m) proxyReq.setHeader("Authorization", `Bearer ${decodeURIComponent(m[1])}`);
					});
				}
			}
		}
	},
	plugins: [
		tailwindcss(),
		crossOriginIsolation,
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) => (filename.split(/[/\\]/).includes("node_modules") ? undefined : true)
			},
			adapter: adapter()
		})
	]
});
