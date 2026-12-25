import type { CardEffect, CharacterEffect } from '@dark-frontier/game-domain';

/** The three plain scripts in this folder come from the design threads and set these globals. */
export interface CardPainter {
  init(assets: Record<string, { path: string }>, pick: (id: CardEffect) => string): Promise<void>;
  add(character: CharacterEffect, path: string): Promise<void>;
  addCard(id: CardEffect, path: string): Promise<void>;
  readonly backUrl: string;
  /** A hand card with a few words. `pip` is the value then the suit, such as `10H`. */
  url(id: CardEffect, pip: string): string;
  /** The same card with its full rules text. */
  whole(id: CardEffect, pip: string, plain?: boolean): string;
  person(id: CharacterEffect): string;
  /** A small canvas for the table. The back when `id` is empty. */
  small(id?: CardEffect, pip?: string): HTMLCanvasElement;
  /** The same, large enough for the table on wide screens. */
  large(id?: CardEffect, pip?: string): HTMLCanvasElement;
}

export interface SoundSettings {
  music: number;
  effects: number;
  muted: boolean;
}
export interface SoundPlayer {
  init(options: { base: string }): void;
  music(name: 'town' | 'table' | null): void;
  fx(name: string, delay?: number): void;
  warm(): void;
  set(settings: Partial<SoundSettings>): void;
  readonly settings: SoundSettings;
}

declare global {
  interface Window {
    DATA: unknown;
    Cards: CardPainter;
    Sound: SoundPlayer;
  }
}
