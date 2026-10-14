// Minimal type declarations for @novnc/novnc (the package ships no TypeScript types).
// Covers only the API surface used by VncViewer.svelte.
declare module "@novnc/novnc" {
	export interface RFBOptions {
		/** Disable keyboard/mouse input (view-only console). */
		viewOnly?: boolean;
		/** Allow multiple simultaneous clients (otherwise the first client locks the session). */
		shared?: boolean;
		/** Auto-reconnect on disconnect. */
		reconnect?: boolean;
		/** Delay between reconnect attempts (ms). */
		reconnectDelay?: number;
		/** WebSocket subprotocols to negotiate. */
		wsProtocols?: string[];
		/** Credentials for VNC auth (unused — QEMU VNC has no password). */
		credentials?: { password?: string; username?: string };
	}

	export interface RFBDisconnectEvent extends CustomEvent {
		detail: { clean: boolean };
	}

	export interface RFBSecurityFailureEvent extends CustomEvent {
		detail: { reason?: string; status?: number };
	}

	export default class RFB extends EventTarget {
		constructor(target: HTMLElement, urlOrChannel: string | WebSocket, options?: RFBOptions);
		disconnect(): void;
		readonly viewOnly: boolean;
		addEventListener(type: "connect", listener: () => void): void;
		addEventListener(type: "disconnect", listener: (e: RFBDisconnectEvent) => void): void;
		addEventListener(type: "securityfailure", listener: (e: RFBSecurityFailureEvent) => void): void;
		addEventListener(type: string, listener: (e: Event) => void): void;
	}
}
