import { engineSchema, stationSchema } from '../content/train';
import { packIdSchema } from '../content/packs';
import { z } from 'zod';
import {
  cardEffectSchema,
  cardSchema,
  characterEffectSchema,
  isBlue,
  isUsable,
  roleSchema,
} from '../content/effects';
import { isDark, modeIds, modeOf } from '../modes';
import { goodsEffectSchema, ON_OFFER } from '../content/goods';
import { eventEffectSchema } from '../content/events';
import { powerIdSchema, type GameAction } from './actions';
import { fateTests } from './events';
import {
  abilitiesOf,
  answersFor,
  anyBoarding,
  canAdvance,
  copiedBy,
  effectOf,
  faresFor,
  maySpare,
  boostFor,
  anyPlay,
  orderedCard,
  canMend,
  canPatch,
  offersFor,
  nuggetsLeft,
  distance,
  distanceEffects,
  distanceParts,
  drawsPerTurn,
  extraDraw,
  blockReasons,
  handLimit,
  isOn,
  hauntable,
  healsHit,
  moveFor,
  mayShootAgain,
  powersFor,
  reachOf,
  savesFor,
} from './rules';
import { cardOf, must, playerAt, shuffle, sides, type GameState, type Random } from './state';

const seat = z.int().nonnegative();
const cardId = z.int().nonnegative();

export const playerViewSchema = z.strictObject({
  seat,
  character: characterEffectSchema,
  hp: z.int(),
  maxHp: z.int(),
  handCount: z.int(),
  /** The hand itself, while an event keeps all of them open. */
  open: z.array(cardSchema).nullable(),
  gear: z.array(cardSchema),
  /** Gear cards that cannot be used before the next turn. */
  fresh: z.array(cardId),
  borrowed: z.array(characterEffectSchema),
  /** What they can do right now, unless an event takes it away. */
  abilities: z.array(characterEffectSchema),
  /** Back in the game for this one turn. */
  ghost: z.boolean(),
  alive: z.boolean(),
  nuggets: z.int(),
  goods: z.array(goodsEffectSchema),
  /** Load tokens on the character, and on each gear card in the same order. */
  tokens: z.int(),
  loads: z.array(z.int()),
  /** `null` while the role is hidden from this viewer. */
  role: roleSchema.nullable(),
  /** From the viewer, or `null` for a watcher and when either of them is out. */
  distance: z.int().nullable(),
  /** How that distance comes about. */
  parts: z
    .strictObject({
      seats: z.int(),
      further: z.array(z.enum(distanceEffects)),
      closer: z.array(z.enum(distanceEffects)),
    })
    .nullable(),
  inReach: z.boolean(),
  /** The way back, which gear can make longer or shorter, and whether their weapon reaches. */
  back: z.int().nullable(),
  reachesYou: z.boolean(),
  sheriffAttacks: z.int(),
  shotsFired: z.int(),
  /** Has cost somebody health since their last turn, so the night leaves them alone. */
  drewBlood: z.boolean(),
});
export type PlayerView = z.infer<typeof playerViewSchema>;

export const pendingViewSchema = z.strictObject({
  id: z.int(),
  kind: z.enum([
    'roulette',
    'swap',
    'attack',
    'duel',
    'strike',
    'draft',
    'keep',
    'dying',
    'check',
    'haunt',
    'choose',
    'strip',
    'toss',
  ]),
  attack: z
    .enum(['shot', 'mass_shot', 'mass_shot_discard', 'ricochet', 'barrage', 'trick', 'train'])
    .nullable(),
  /** What the target checks, or `null` for any other wait. */
  test: z.enum(fateTests).nullable(),
  source: seat.nullable(),
  target: seat,
  needed: z.int(),
  /** Health it costs when nothing stops it. */
  damage: z.int(),
  /** Nothing can stop it. */
  sure: z.boolean(),
  /** The card that caused the wait, for tricks and for throwing cards away. */
  by: z.union([cardEffectSchema, characterEffectSchema, eventEffectSchema]).nullable(),
  /** Hand cards that the target has to throw away. */
  count: z.int(),
  /** Who loses the card that the target chooses, or who can be shot at for a dodge. */
  victim: seat.nullable(),
  /** The gear card that is shot at, or `null` when it is the player. */
  gear: cardId.nullable(),
  /** Seats the target may choose. */
  seats: z.array(seat),
  /** Face-up cards of a draft, or the viewer's own three cards. Otherwise empty. */
  cards: z.array(cardSchema),
});
export type PendingView = z.infer<typeof pendingViewSchema>;

export const moveSchema = z.strictObject({
  card: cardId,
  targets: z.array(seat).nullable(),
  blocked: z.enum(blockReasons).nullable(),
  range: z.int().nullable(),
  cost: z.int(),
  /** Hand cards that can pay for it. */
  from: z.array(cardId),
  loot: z.enum(['take', 'remove']).nullable(),
  /** What tokens can add: `max` times, or as many more seats. */
  boost: z.strictObject({ cost: z.int(), max: z.int(), seats: z.boolean() }).nullable(),
  tokens: z.int(),
  /** The card it stands for, for the one that copies another. */
  as: cardEffectSchema.nullable(),
  /** Whether the viewer can leave one player out. */
  spare: z.boolean(),
});

export const fareSchema = z.strictObject({
  car: z.int(),
  station: stationSchema.nullable(),
  cards: z.int(),
  from: z.array(cardId),
  targets: z.array(seat).nullable(),
  blocked: z.enum(blockReasons).nullable(),
});

export const powerSchema = z.strictObject({
  ability: powerIdSchema,
  cards: z.int(),
  from: z.array(cardId),
  targets: z.array(seat).nullable(),
  price: z.int(),
  tokens: z.int(),
  loot: z.enum(['take', 'remove']).nullable(),
  blocked: z.enum(blockReasons).nullable(),
});

export const offerSchema = z.strictObject({
  slot: z.int(),
  goods: goodsEffectSchema,
  price: z.int(),
  ways: z.array(
    z.strictObject({
      as: cardEffectSchema.nullable(),
      targets: z.array(seat).nullable(),
      loot: z.enum(['take', 'remove']).nullable(),
    }),
  ),
  blocked: z.enum(blockReasons).nullable(),
});

/** Everything one viewer may know. Hidden cards, roles and the deck are not in it. */
export const gameViewSchema = z.strictObject({
  contentId: z.string(),
  mode: z.enum(modeIds),
  packs: z.array(packIdSchema),
  /** The viewer's seat, or `null` for somebody who only watches. */
  you: seat.nullable(),
  players: z.array(playerViewSchema),
  /** Seats in the order people sit, to the left. */
  order: z.array(seat),
  /** How far the viewer's weapon shoots. 0 for a watcher. */
  reach: z.int(),
  turn: seat,
  round: z.int(),
  /** The last round before the night costs health, or `null` in most modes. */
  lastDaylight: z.int().nullable(),
  dark: z.boolean(),
  phase: z.enum(['draw', 'play', 'discard']),
  /** The event card that counts now, and how many are still to come. */
  event: eventEffectSchema.nullable(),
  eventsLeft: z.int(),
  /** The same for the events that a card turns over. */
  show: eventEffectSchema.nullable(),
  showsLeft: z.int(),
  /** Whether the one BANG! of this turn is played. */
  shotLimit: z.boolean(),
  /** Cards played this turn. */
  played: z.int(),
  /** The card that the viewer can repeat now. */
  echo: cardSchema.nullable(),
  /** A hand card of the viewer that has to be played before the turn ends. */
  mustPlay: cardId.nullable(),
  deckCount: z.int(),
  discardCount: z.int(),
  discardTop: cardSchema.nullable(),
  hand: z.array(cardSchema),
  /** One per hand card and per gear card that can be used up, on the viewer's own turn. */
  moves: z.array(moveSchema),
  /** Abilities the viewer can start now. */
  powers: z.array(powerSchema),
  /** The train, or `null` without that expansion. */
  train: z
    .strictObject({
      stations: z.array(stationSchema),
      /** The station of the locomotive. Each railcar is one further behind. */
      at: z.int(),
      engine: engineSchema,
      cars: z.array(cardSchema),
      yardCount: z.int(),
      moved: z.boolean(),
      owes: z.boolean(),
    })
    .nullable(),
  /** What each railcar costs the viewer now, in their own turn. */
  fares: z.array(fareSchema),
  canAdvance: z.boolean(),
  /** Goods on offer, or an empty list without that expansion. */
  market: z.array(goodsEffectSchema),
  /** Goods that somebody found and may use for free. */
  bargain: goodsEffectSchema.nullable(),
  /** What the viewer can buy now. */
  offers: z.array(offerSchema),
  /** Whether a Beer is worth a nugget. The nuggets can run out. */
  canSell: z.boolean(),
  /** Whether the viewer can pay for health now. */
  canPatch: z.boolean(),
  /** Cards the viewer may keep at the end of a turn. */
  handLimit: z.int(),
  /** An answer that tokens can bring back to the hand. */
  keeps: z.array(cardId),
  /** Hand cards that answer what the game is waiting for from the viewer. */
  answers: z.array(cardId),
  /** Hand cards that keep whoever is in danger from losing 1 health. */
  saves: z.array(cardId),
  canMend: z.boolean(),
  /** Cards the viewer draws from the deck at the start of a turn, before any luck. */
  draws: z.int(),
  /** Seats the viewer's ghost may help or hurt right now. */
  haunt: z.strictObject({ gift: z.array(seat), loss: z.array(seat) }).nullable(),
  pending: pendingViewSchema.nullable(),
  result: z.strictObject({ side: z.enum(sides), winners: z.array(seat) }).nullable(),
});
export type GameView = z.infer<typeof gameViewSchema>;

export function viewFor(s: GameState, you: number | null): GameView {
  const me = you === null ? null : playerAt(s, you);
  const w = s.pending;
  const reach = me ? reachOf(s, me) : 0;
  const top = s.discard.at(-1);
  const underFire = w?.kind === 'attack' || (w?.kind === 'check' && w.test === 'barrel') ? w : null;
  const mode = modeOf(s);
  const open = mode.openRoles(s.players.length);
  const cards = (ids: number[]) => ids.map((id) => cardOf(s, id));

  return {
    contentId: s.contentId,
    mode: s.mode,
    packs: s.packs,
    you,
    players: s.players.map((p) => {
      const away = p.alive && me?.alive && p.seat !== you ? distance(s, me.seat, p.seat) : null;
      const back = away !== null && me ? distance(s, p.seat, me.seat) : null;
      return {
        seat: p.seat,
        character: p.character,
        hp: p.hp,
        maxHp: p.maxHp,
        handCount: p.hand.length,
        open: isOn(s, 'sacagaway') && p.alive ? cards(p.hand) : null,
        gear: cards(p.gear),
        fresh: p.fresh.filter((id) => p.gear.includes(id)),
        borrowed: p.borrowed,
        abilities: abilitiesOf(s, p),
        ghost: p.ghost,
        alive: p.alive,
        nuggets: p.nuggets,
        goods: p.goods,
        tokens: p.tokens,
        loads: p.gear.map((id) => s.loads[id] ?? 0),
        role:
          open || p.role === mode.leader || !p.alive || p.seat === you || s.result ? p.role : null,
        distance: away,
        parts: away !== null && me ? distanceParts(s, me.seat, p.seat) : null,
        inReach: away !== null && away <= reach,
        back,
        reachesYou: back !== null && back <= reachOf(s, p),
        sheriffAttacks: p.sheriffAttacks,
        shotsFired: p.shotsFired,
        drewBlood: p.drewBlood,
      };
    }),
    order: s.order,
    reach,
    turn: s.turn,
    round: s.round,
    lastDaylight: mode.lastDaylight,
    dark: isDark(s),
    phase: s.phase,
    event: s.event,
    eventsLeft: s.events.length,
    show: s.show,
    showsLeft: s.shows.length,
    shotLimit: !mayShootAgain(s, playerAt(s, s.turn)),
    played: s.played,
    echo: s.echo === null ? null : cardOf(s, s.echo),
    mustPlay: me && s.turn === you ? orderedCard(s, me) : null,
    deckCount: s.deck.length,
    discardCount: s.discard.length,
    discardTop: top === undefined ? null : cardOf(s, top),
    hand: cards(me?.hand ?? []),
    moves:
      me && s.turn === you && s.phase === 'play' && !w && !s.result
        ? [...me.hand, ...me.gear.filter((id) => isUsable(cardOf(s, id).effect))].map((card) => ({
            card,
            ...moveFor(s, me, card),
            as: copiedBy(s, card) === null ? null : effectOf(s, card),
            spare: maySpare(s, me, cardOf(s, card).effect),
          }))
        : [],
    powers:
      me && s.turn === you && s.phase !== 'discard' && !w && !s.result ? powersFor(s, me) : [],
    train: s.train && {
      stations: s.train.stations,
      at: s.train.at,
      engine: s.train.engine,
      cars: cards(s.train.cars),
      yardCount: s.train.yard.length,
      moved: s.train.moved,
      owes: s.train.owes,
    },
    fares: me && s.turn === you && s.phase === 'play' && !w && !s.result ? faresFor(s, me) : [],
    canAdvance:
      me !== null && s.turn === you && s.phase === 'play' && !w && !s.result && canAdvance(s, me),
    market: s.market.slice(0, ON_OFFER),
    bargain: s.bargain,
    offers:
      me && s.turn === you && s.phase === 'play' && !w && !s.result && s.market.length > 0
        ? offersFor(s, me)
        : [],
    canSell: s.packs.includes('gold-rush') && nuggetsLeft(s) > 0,
    canPatch: me !== null && canPatch(s, me),
    handLimit: me ? handLimit(s, me) : 0,
    keeps: me
      ? answersFor(s, me).filter((id) => cardOf(s, id).effect === 'duck' && boostFor(s, me, id))
      : [],
    answers: me ? answersFor(s, me) : [],
    saves: me ? savesFor(s, me) : [],
    draws: me ? drawsPerTurn(s, me) + extraDraw(s, me) : 0,
    canMend: me !== null && canMend(s, me),
    haunt: w?.kind === 'haunt' && w.target === you ? hauntable(s) : null,
    pending: w && {
      id: w.id,
      kind: w.kind,
      attack: underFire?.attack ?? null,
      test: w.kind === 'check' ? w.test : null,
      source:
        underFire?.attack === 'barrage' || underFire?.attack === 'train'
          ? null
          : (underFire?.source ?? (w.kind === 'duel' || w.kind === 'toss' ? w.source : null)),
      target: w.target,
      needed: underFire?.needed ?? 1,
      damage: underFire?.damage ?? 1,
      sure: underFire?.sure ?? false,
      by:
        w.kind === 'keep'
          ? (w.why ?? null)
          : w.kind === 'toss'
            ? w.why
            : underFire?.attack === 'trick' && underFire.card !== null
              ? cardOf(s, underFire.card).effect
              : underFire?.attack === 'mass_shot_discard' && underFire.card !== null
                ? cardOf(s, underFire.card).effect
                : w.kind === 'choose' && w.why !== 'borrow'
                  ? w.why
                  : null,
      count: w.kind === 'toss' ? w.count : 0,
      gear:
        w.kind === 'attack'
          ? (w.gear ?? null)
          : w.kind === 'toss' && w.why === 'train_robbery'
            ? (w.cards[0] ?? null)
            : null,
      victim:
        w.kind === 'strip' ||
        w.kind === 'strike' ||
        (w.kind === 'choose' && w.why === 'dorothy_rage')
          ? w.victim
          : null,
      seats: w.kind === 'choose' ? w.seats : [],
      cards: w.kind === 'draft' || (w.kind === 'keep' && w.target === you) ? cards(w.cards) : [],
    },
    result: s.result,
  };
}

/** The seat the game is waiting for, or `null` once it is over. */
export function actingSeat(s: GameState): number | null {
  if (s.result) return null;
  return s.pending?.target ?? s.turn;
}

const KEEP: Record<string, number> = {
  dodge: 9,
  dodge_draw: 9,
  heal: 8,
  whisky: 5,
  shot: 6,
  mass_shot: 7,
  duel: 5,
};

/** The least useful hand card, for a computer player's discards. */
export function weakestCard(view: GameView): number {
  const owned = new Set(view.players[must(view.you)]?.gear.map((c) => c.effect));
  const worth = (c: (typeof view.hand)[number]) =>
    owned.has(c.effect) ? 0 : (KEEP[c.effect] ?? 4);
  return must([...view.hand].sort((a, b) => worth(a) - worth(b))[0], 'hand card').id;
}

/**
 * What happens when a player's time runs out. A last hit is answered for them if they can, so a slow
 * phone never puts anyone out of the game. Cards over the limit are discarded at random, and anything
 * else simply happens.
 */
export function timeoutAction(
  s: GameState,
  random: Random,
): { seat: number; action: GameAction } | null {
  const seat = actingSeat(s);
  if (seat === null) return null;
  const p = playerAt(s, seat);
  const w = s.pending;
  if (!w) {
    if (s.phase === 'draw')
      return {
        seat,
        action:
          s.event === 'peyote' ? { type: 'guess', red: true } : { type: 'draw', from: 'deck' },
      };
    const ordered = orderedCard(s, p);
    const forced = ordered === null ? null : anyPlay(s, p, ordered);
    const ride = s.phase === 'play' && s.train?.owes ? anyBoarding(s, p) : null;
    if (ride) return { seat, action: ride };
    if (s.phase === 'play' && forced) return { seat, action: forced };
    if (s.phase === 'play') return { seat, action: { type: 'endTurn' } };
    return {
      seat,
      action: { type: 'discard', card: must(p.hand[Math.floor(random() * p.hand.length)]) },
    };
  }
  if (w.kind === 'check') return { seat, action: { type: 'check', pending: w.id } };
  if (w.kind === 'choose')
    return { seat, action: { type: 'choose', pending: w.id, seat: must(w.seats[0]) } };
  if (w.kind === 'strip') {
    const { hand, gear } = playerAt(s, w.victim);
    return {
      seat,
      action: {
        type: 'strip',
        pending: w.id,
        pick:
          w.card === null
            ? must(gear.find((id) => isBlue(cardOf(s, id).effect)))
            : hand.length > 0
              ? 'hand'
              : must(gear[0]),
      },
    };
  }
  if (w.kind === 'toss') {
    // Losing health or a chance is never decided for somebody. Cards are.
    const cards = shuffle(p.hand, random).slice(0, w.count);
    return {
      seat,
      action:
        w.why === 'sip_along' || w.why === 'tokens_for_card' || w.why === 'full_steam'
          ? { type: 'pass', pending: w.id }
          : { type: 'toss', pending: w.id, cards },
    };
  }
  if (w.kind === 'keep' && w.why) return { seat, action: { type: 'pass', pending: w.id } };
  if (w.kind === 'draft' || w.kind === 'keep')
    return { seat, action: { type: 'pick', pending: w.id, card: must(w.cards[0]) } };

  if (w.kind === 'haunt' || w.kind === 'swap' || w.kind === 'strike')
    return { seat, action: { type: 'pass', pending: w.id } };
  const risk = w.kind === 'roulette' ? 2 : w.kind === 'attack' ? (w.damage ?? 1) : 1;
  if (p.hp <= risk && !(w.kind === 'attack' && w.attack === 'trick')) {
    const answers = answersFor(s, p);
    const heals = answers.filter((id) => healsHit(s, p, id));
    const stops = answers.filter((id) => !heals.includes(id));
    const card = stops.length >= (w.kind === 'attack' ? w.needed : 1) ? stops[0] : heals[0];
    if (card !== undefined) return { seat, action: { type: 'answer', pending: w.id, card } };
  }
  return { seat, action: { type: 'pass', pending: w.id } };
}
