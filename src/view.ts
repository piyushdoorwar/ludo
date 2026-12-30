// What a room tells a phone. Ludo hides nothing, so this is nearly the whole table.
import type { Colour, Game } from './rules.ts';

export interface ViewSeat { id: string; name: string; colour: Colour; bot: boolean; away: boolean; auto: boolean }
export interface View { you: string; hostId: string | null; seats: ViewSeat[]; game: Game | null; since: number; weighted: boolean }
export interface Peek { host: string | null; players: number; playing: boolean; full: boolean; seated: boolean }
