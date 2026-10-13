import type { StreamStatusDto } from "./api-types";

export type StreamStatus = "Starting" | "Running" | "Stopped" | "Failed";

export interface StreamOutput {
	id: string;
	displayName: string;
	connectionInfo: Record<string, string>;
	requiresPinPairing: boolean;
}

/** UI-friendly stream session model (dates parsed from ISO strings). */
export interface StreamSession {
	id: string;
	gameId: string;
	gameName: string;
	status: StreamStatus;
	startedAt: Date;
	outputs: StreamOutput[];
	emulationSupported: boolean;
}

export function toStreamSession(dto: StreamStatusDto): StreamSession {
	return {
		id: dto.id,
		gameId: dto.gameId,
		gameName: dto.gameName,
		status: dto.status as StreamStatus,
		startedAt: new Date(dto.startedAt),
		outputs: dto.outputs,
		emulationSupported: dto.emulationSupported
	};
}
