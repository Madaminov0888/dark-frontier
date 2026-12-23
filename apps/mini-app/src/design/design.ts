import { expansions, library } from '@dark-frontier/game-content';
import {
  isCharged,
  isDelayed,
  isGear,
  shotRange,
  stopsShot,
  weaponRange,
  type Card,
  type CardEffect,
  type CharacterEffect,
  type PackId,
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
  hideout: { mark: '+1', note: 'Others see you 1 further' },
  binoculars: { mark: '−1', note: 'You see others 1 closer' },
  canteen: { mark: '♥', note: 'Regain 1 health' },
  pony_express: { mark: '3', note: 'Draw 3 cards' },
  conestoga: { mark: '↙', note: 'Take a card' },
  can_can: { mark: '×', note: 'Discard a card' },
  howitzer: { mark: '•••', note: 'Shoots everyone' },
  bounty: { mark: '$', note: 'Hits on you pay a card' },
  rattlesnake: { mark: '♠', note: 'May cost 1 health a turn' },
  ghost: { mark: '~', note: 'Keeps a ghost here' },
  lemat: { mark: '1', note: 'Range 1, any card shoots' },
  shotgun: { mark: '1', note: 'Range 1, hits cost a card' },
  ace_up_sleeve: { mark: '2', note: '2 tokens: draw a card' },
  bandolier: { mark: '+', note: '1 token: one more shot' },
  beer_keg: { mark: '♥', note: '3 tokens: 1 health' },
  bell_tower: { mark: '1', note: '1 token: all are close' },
  bomb: { mark: '!', note: 'May deal 2 damage' },
  crate: { mark: '◆', note: '2 tokens: stop a shot' },
  lock_pick: { mark: '↙', note: '3 tokens: take a card' },
  tumbleweed: { mark: '↻', note: '1 token: check again' },
  whip: { mark: '×', note: '3 tokens: discard gear' },
  big_fifty: { mark: '5', note: 'Range 5, past gear' },
  buntline: { mark: '2', note: 'Range 2, sure shots' },
  double_barrel: { mark: '1', note: 'Range 1, sure diamonds' },
  thunderer: { mark: '3', note: 'Range 3, shots come back' },
  weapon_rapid: { mark: '1+', note: 'Range 1, no shot limit' },
};
/** The tiny tag on a gear card at the table. */
export const gearMark = (effect: CardEffect) =>
  GEAR_NOTE[effect]?.mark ??
  (stopsShot(effect)
    ? '◆'
    : shotRange(effect) !== undefined
      ? '•'
      : String(weaponRange(effect) ?? ''));
export function gearNote(effect: CardEffect): string {
  const range = shotRange(effect);
  if (stopsShot(effect) && !isCharged(effect)) return 'Stops a shot';
  if (range === 'reach') return 'Shoots in weapon range';
  if (range !== undefined && !GEAR_NOTE[effect])
    return Number.isFinite(range) ? `Shoots at distance ${String(range)}` : 'Shoots anyone';
  return GEAR_NOTE[effect]?.note ?? `Range ${String(weaponRange(effect) ?? 1)}`;
}

window.DATA = {
  characters: library.characters,
  cards: Object.fromEntries(
    Object.entries(library.cards).map(([effect, words]) => [
      effect,
      {
        ...words,
        gear: isGear(effect as CardEffect),
        later: isDelayed(effect as CardEffect),
        kind: kindOf(effect as CardEffect),
      },
    ]),
  ),
};

function kindOf(effect: CardEffect): string {
  if (weaponRange(effect) !== undefined) return 'Weapon';
  if (isDelayed(effect)) return 'Gear for a later turn';
  if (isCharged(effect)) return 'Loaded gear';
  return isGear(effect) ? 'Gear' : 'Action';
}

const FACES: Record<number, string> = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const SUITS = { S: '♠', H: '♥', D: '♦', C: '♣' } as const;
export const pip = (card: Card) => `${FACES[card.rank] ?? String(card.rank)}${card.suit}`;
/** For sentences, such as `10♥`. */
export const pipText = (card: Card) =>
  `${FACES[card.rank] ?? String(card.rank)}${SUITS[card.suit]}`;

const manifestSchema = z.object({
  assets: z.record(z.string(), z.object({ path: z.string(), expansion: z.boolean().optional() })),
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
  const early = Object.entries(assets).filter(
    ([key, asset]) => key.startsWith('card-') && !asset.expansion,
  );
  await window.Cards.init(Object.fromEntries(early), (effect) => `card-${effect}`);
  const { style } = document.documentElement;
  style.setProperty('--town', `url(${new URL(picture('town-wide'), document.baseURI).href})`);
  style.setProperty('--back', `url(${window.Cards.backUrl})`);
}

/** Portraits are large, so only the ones at the table are fetched. */
export const loadCharacter = (character: CharacterEffect) =>
  window.Cards.add(character, picture(`who-${character}`));

/** The pictures of the expansions in a match, or of every expansion for the info book. */
export const loadExpansions = (packs?: readonly PackId[]) =>
  Promise.allSettled(
    expansions
      .filter((e) => !packs || packs.includes(e.manifest.id))
      .flatMap((e) => [...new Set(e.deck.map((card) => card.effect))])
      .map((effect) => window.Cards.addCard(effect, picture(`card-${effect}`))),
  );

/** Fetches the pictures of a match's events, so that the first one is there when it is turned over. */
export function warmEvents(packs: readonly PackId[]): void {
  for (const { manifest, events } of expansions)
    if (events && packs.includes(manifest.id))
      for (const event of [...events.cards, events.last])
        new Image().src = picture(`event-${event}`);
}
