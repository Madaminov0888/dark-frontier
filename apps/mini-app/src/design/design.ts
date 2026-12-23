import { basePack } from '@dark-frontier/game-content';
import {
  isGear,
  weaponRange,
  type Card,
  type CardEffect,
  type CharacterEffect,
} from '@dark-frontier/game-domain';
import { z } from 'zod';
import './cards.js';
import './sound.js';

/** Connects the painter and the sound player to the game's own words, pictures and card values. */

const GEAR_NOTE: Partial<Record<CardEffect, { mark: string; note: string }>> = {
  mustang: { mark: '+1', note: 'Others see you 1 further' },
  scope: { mark: '−1', note: 'You see others 1 closer' },
  barrel: { mark: '♥', note: 'May stop a shot' },
  jail: { mark: '×', note: 'May skip your turn' },
  dynamite: { mark: '!', note: 'May deal 3 damage' },
  weapon_rapid: { mark: '1+', note: 'Range 1, no shot limit' },
};
/** The tiny tag on a gear card at the table. */
export const gearMark = (effect: CardEffect) =>
  GEAR_NOTE[effect]?.mark ?? String(weaponRange(effect) ?? '');
export const gearNote = (effect: CardEffect) =>
  GEAR_NOTE[effect]?.note ?? `Range ${String(weaponRange(effect) ?? 1)}`;

window.DATA = {
  characters: basePack.characters,
  cards: Object.fromEntries(
    Object.entries(basePack.cards).map(([effect, words]) => [
      effect,
      { ...words, gear: isGear(effect as CardEffect), kind: kindOf(effect as CardEffect) },
    ]),
  ),
};

function kindOf(effect: CardEffect): string {
  if (weaponRange(effect) !== undefined) return 'Weapon';
  return isGear(effect) ? 'Gear' : 'Action';
}

const FACES: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const SUITS = { S: '♠', H: '♥', D: '♦', C: '♣' } as const;
export const pip = (card: Card) => `${FACES[card.rank] ?? String(card.rank)}${card.suit}`;
/** For sentences, such as `10♥`. */
export const pipText = (card: Card) =>
  `${FACES[card.rank] ?? String(card.rank)}${SUITS[card.suit]}`;

const manifestSchema = z.object({
  assets: z.record(z.string(), z.object({ path: z.string() })),
});
let assets: z.infer<typeof manifestSchema>['assets'] = {};

export const picture = (key: string): string => assets[key]?.path ?? '';
export const face = (character: CharacterEffect) => picture(`face-${character}`);

let loading: Promise<void> | null = null;
export function loadDesign(): Promise<void> {
  loading ??= load().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

async function load(): Promise<void> {
  const response = await fetch('assets-manifest.json');
  if (!response.ok) throw new Error('No asset manifest');
  assets = manifestSchema.parse(await response.json()).assets;
  const early = Object.entries(assets).filter(([key]) => key.startsWith('card-'));
  await window.Cards.init(Object.fromEntries(early), (effect) => `card-${effect}`);
  const { style } = document.documentElement;
  style.setProperty('--town', `url(${new URL(picture('town-wide'), document.baseURI).href})`);
  style.setProperty('--back', `url(${window.Cards.backUrl})`);
}

/** Portraits are large, so only the ones at the table are fetched. */
export const loadCharacter = (character: CharacterEffect) =>
  window.Cards.add(character, picture(`who-${character}`));
