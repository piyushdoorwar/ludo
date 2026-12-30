import type { Colour } from '../rules.ts';

export type LookKey = 'wood' | 'kingdoms' | 'truck';
export interface Look {
  label: string; bg: string; fg: string; C: Record<Colour, string>;
  sound: { wave: OscillatorType; base: number; len: number; chord: number[] };
}
export const LOOKS: Record<LookKey, Look>;
export function spot(key: LookKey, mine: Colour | null, colour: Colour, progress: number, token: number): [number, number];
export function drawBoard(options: {
  key: LookKey; mine: Colour | null; names: Partial<Record<Colour, string>>; turn: Colour;
  tokens: Record<Colour, number[]>; ready?: number[]; hop?: string; ring?: boolean;
}): string;
