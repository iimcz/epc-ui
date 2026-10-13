/**
 * Types matching the emulation-station HTTP API DTOs (camelCase JSON from ASP.NET Core).
 * Shared between server-side API client and client components — no server-only imports here.
 */

export interface GameDto {
	id: string;
	name: string;
	gameJson: string;
	/** "Downloading" | "WaitingForDependencies" | "Ready" (JsonStringEnumConverter). */
	state: string;
	progressPercent: number | null;
	allowedRoles: string[];
	importedAt: string;
	updatedAt: string;
}

export interface StreamOutputDto {
	id: string;
	displayName: string;
	/** Conventional keys: "host", "port". Values are reachable from the client's network. */
	connectionInfo: Record<string, string>;
	requiresPinPairing: boolean;
}

export interface StreamStatusDto {
	id: string;
	gameId: string;
	gameName: string;
	/** "Starting" | "Running" | "Stopped" | "Failed". */
	status: string;
	startedAt: string;
	outputs: StreamOutputDto[];
	emulationSupported: boolean;
}

export interface StationInfoDto {
	deviceId: string;
	dataDirectory: string;
	packageCount: number;
	kioskCount: number;
	emulationSupported: boolean;
	osDescription: string;
	authMode: string;
	userRoles: string[] | null;
}

export interface MeDto {
	authMode: string;
	roles: string[];
}
