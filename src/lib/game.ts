import type { GameDto } from "./api-types";

export type GameState = "Downloading" | "WaitingForDependencies" | "Ready";

/**
 * UI-friendly game model. The game package format is not finalized — fields like
 * cover images are not available from the API yet, so the UI renders placeholders.
 */
export interface Game {
	id: string;
	name: string;
	state: GameState;
	progressPercent: number | null;
	importedAt: Date;
	updatedAt: Date;
}

export function toGame(dto: GameDto): Game {
	return {
		id: dto.id,
		name: dto.name,
		state: dto.state as GameState,
		progressPercent: dto.progressPercent,
		importedAt: new Date(dto.importedAt),
		updatedAt: new Date(dto.updatedAt)
	};
}

export function toGames(dtos: GameDto[]): Game[] {
	return dtos.map(toGame);
}
