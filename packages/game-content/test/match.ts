import {
  actingSeat,
  applyAction,
  chooseBotAction,
  chooseBotRescue,
  createGame,
  eventFor,
  eventPowers,
  gameActionSchema,
  gameViewSchema,
  goodsEffectSchema,
  isRailcar,
  must,
  nuggetsLeft,
  tokensLeft,
  timeoutAction,
  viewEventSchema,
  viewFor,
  type GameAction,
  type GameState,
  type ModeId,
  type PackId,
} from '@dark-frontier/game-domain';
import { expect, it } from 'vitest';
import { expansions, playerLimits, rulesFor } from '../src/index';

/** Small seeded generator, so a failing match can be replayed from its number. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Every card is in exactly one place. */
export function checkCards(s: GameState): void {
  const w = s.pending;
  // A robbed card still lies in front of its owner.
  const held =
    w && 'cards' in w && !(w.kind === 'toss' && w.why === 'train_robbery') ? w.cards : [];
  const all = [
    ...s.deck,
    ...s.discard,
    ...(s.train ? [...s.train.cars, ...s.train.yard] : []),
    ...held,
    ...s.players.flatMap((p) => [...p.hand, ...p.gear]),
  ];
  if (all.length !== s.cards.length || new Set(all).size !== all.length)
    throw new Error('Cards were lost or copied');
}

function check(s: GameState): void {
  const w = s.pending;
  checkCards(s);
  const cars = (ids: number[]) => ids.some((id) => isRailcar(must(s.cards[id]).effect));
  if (cars(s.deck) || cars(s.discard) || s.players.some((p) => cars(p.hand)))
    throw new Error('A railcar is where it cannot be');
  const owned = s.players.flatMap((p) => p.goods);
  if (s.packs.includes('gold-rush') && s.market.length + owned.length + (s.bargain ? 1 : 0) !== 24)
    throw new Error('Goods were lost or copied');
  if (s.players.some((p) => p.nuggets < 0) || nuggetsLeft(s) < 0)
    throw new Error('The nuggets do not add up');
  const loads = Object.entries(s.loads);
  if (
    tokensLeft(s) < 0 ||
    s.players.some((p) => p.tokens < 0 || p.tokens > 4) ||
    loads.some(([id, n]) => n < 1 || n > 4 || !s.players.some((p) => p.gear.includes(Number(id))))
  )
    throw new Error('The load tokens do not add up');
  for (const p of s.players)
    if (
      p.ghost
        ? p.hp !== 0
        : p.alive
          ? p.hp > p.maxHp || (p.hp < 1 && w?.kind !== 'dying')
          : p.hand.length + p.gear.length
    )
      throw new Error(`Seat ${String(p.seat)} is in an impossible state`);
}

/** Whether a player has an ability, their own or one they borrowed for the turn. */
const able = (s: GameState, seat: number, what: string): boolean => {
  const p = s.players[seat];
  return (
    s.event !== 'hangover' &&
    p !== undefined &&
    [p.character, ...p.borrowed].some((ability) => ability === what)
  );
};

/**
 * The shortest walk round the table, worked out without the engine's own distance code. Gear and
 * characters are read by name, so this also catches a card that has the wrong effect.
 */
function walk(s: GameState, from: number, to: number): number {
  const count = (seat: number, what: string) => {
    const p = s.players[seat];
    const silent = s.event === 'lasso' || (seat !== s.turn && able(s, s.turn, 'silence_gear'));
    const kinds =
      what === 'mustang'
        ? ['mustang', 'hideout', 'observation_car']
        : ['scope', 'binoculars', 'observation_car'];
    const worn = p?.gear.filter((id) => kinds.includes(s.cards[id]?.effect ?? '')).length ?? 0;
    return (silent ? 0 : worn) + (able(s, seat, `built_in_${what}`) ? 1 : 0);
  };
  if (s.tower && from === s.turn) return 1;
  const far =
    s.event !== 'lasso' &&
    !(from !== s.turn && able(s, s.turn, 'silence_gear')) &&
    s.players[from]?.gear.some((id) => s.cards[id]?.effect === 'lumber_flatcar')
      ? 1
      : 0;
  const steps = [1, -1].map((way) => {
    let seat = from;
    let taken = 0;
    do {
      const n = s.order.length;
      seat = s.order[(s.order.indexOf(seat) + way + n) % n] ?? 0;
      if (s.players[seat]?.alive) taken++;
    } while (seat !== to);
    return s.event === 'ambush' ? 1 : taken;
  });
  return Math.max(1, Math.min(...steps) + count(to, 'mustang') + far - count(from, 'scope'));
}

/** How far the weapon in front of a player shoots. Without one it is 1. */
function weapon(s: GameState, seat: number): number {
  if (s.event === 'lasso') return 1;
  const ranges: Record<string, number> = {
    weapon_2: 2,
    weapon_3: 3,
    weapon_4: 4,
    weapon_5: 5,
    double_barrel: 1,
    buntline: 2,
    thunderer: 3,
    big_fifty: 5,
    dragoon: 3,
  };
  return Math.max(
    1,
    ...(s.players[seat]?.gear ?? []).map((id) => ranges[s.cards[id]?.effect ?? ''] ?? 1),
  );
}

/** Every card and started ability seen in the matches. */
const used = new Set<string>();
export const shots = { all: 0, atMustang: 0, byMustang: 0 };
function checkShot(s: GameState, seat: number, action: GameAction): void {
  if (action.type !== 'play' || action.target === undefined) return;
  const effect = s.cards[action.card]?.effect;
  if (effect !== 'shot' && effect !== 'dodge') return;
  const wears = (who: number) =>
    s.players[who]?.gear.some((id) => s.cards[id]?.effect === 'mustang') ?? false;
  shots.all++;
  if (wears(action.target)) shots.atMustang++;
  if (wears(seat)) shots.byMustang++;
  if (walk(s, seat, action.target) > weapon(s, seat)) throw new Error('A shot went too far');
}

const isDiamond = (s: GameState, card: number) =>
  s.event !== 'blessing' && s.event !== 'curse' && s.cards[card]?.suit === 'D';

/** Every player who may be shot is close enough, and nobody close enough is left out. */
function checkTargets(s: GameState, seat: number): void {
  for (const move of viewFor(s, seat).moves) {
    if (
      s.cards[move.card]?.effect !== 'shot' ||
      move.blocked === 'shot_limit' ||
      move.blocked === 'event'
    )
      continue;
    const near = s.players
      .filter(
        (p) => p.alive && !p.ghost && p.seat !== seat && walk(s, seat, p.seat) <= weapon(s, seat),
      )
      .filter(
        (p) =>
          !isDiamond(s, move.card) ||
          !(able(s, p.seat, 'ignore_diamonds') || p.goods.includes('calumet')),
      )
      .filter((p) => (s.cards[move.card]?.rank ?? 0) < 11 || !able(s, p.seat, 'ignore_high'))
      .filter(
        (p) =>
          p.hand.length > 0 ||
          s.event === 'lasso' ||
          able(s, seat, 'silence_gear') ||
          !p.gear.some((id) => s.cards[id]?.effect === 'private_car'),
      )
      .map((p) => p.seat);
    expect(move.targets).toEqual(near);
  }
}

interface Options {
  sleepy?: boolean;
  packs?: readonly PackId[];
  mode?: ModeId;
}

/** Plays a whole match with computer players, checking every step. */
export function match(
  players: number,
  seed: number,
  { sleepy = false, packs = [], mode = 'classic' }: Options = {},
) {
  const random = seeded(seed);
  let { state } = createGame(rulesFor(packs, mode, players), players, random);
  let steps = 0;
  for (let seat = actingSeat(state); seat !== null; seat = actingSeat(state)) {
    if (++steps > 4000) throw new Error('The match never ends');
    const view = viewFor(state, seat);
    const late = sleepy && random() < 0.3 ? timeoutAction(state, random)?.action : null;
    let actor = seat;
    let action = late ?? chooseBotAction(view, random);
    if (action?.type === 'pass')
      for (const { seat: other } of state.players) {
        const rescue = chooseBotRescue(viewFor(state, other));
        if (rescue) [actor, action] = [other, rescue];
      }
    if (!action) throw new Error('Nobody can move');
    checkShot(state, seat, action);
    checkTargets(state, seat);
    const step = applyAction(state, actor, gameActionSchema.parse(action), random);
    state = step.state;
    check(state);
    for (const { type, ...event } of step.events) {
      if (
        (type === 'boarded' || type === 'played' || type === 'equipped' || type === 'saved') &&
        'card' in event &&
        event.card
      )
        used.add(event.card.effect);
      if (type === 'bought' && 'goods' in event) used.add(`goods ${event.goods}`);
      if (type === 'event' && 'event' in event) used.add(event.event);
      if (type === 'ability' && 'ability' in event) used.add(event.ability);
    }
    if (steps % 25 === 0) {
      gameViewSchema.parse(viewFor(state, seat));
      gameViewSchema.parse(viewFor(state, null));
      for (const event of step.events) viewEventSchema.parse(eventFor(event, 0));
    }
  }
  return { side: state.result?.side };
}

/** Matches in one mode with every expansion alone, and with all of them together. */
export function playExpansions(mode: ModeId): void {
  const ids = expansions.map((e) => e.manifest.id);
  const mixes: PackId[][] = [...ids.map((id) => [id]), ...(ids.length > 1 ? [ids] : [])];
  it.each(mixes.map((packs) => [packs.join(' + '), packs] as const))(
    'finish with %s',
    (_, packs) => {
      const { min, max } = playerLimits(packs, mode);
      for (let players = min; players <= max; players++)
        for (let i = 0; i < 12; i++)
          expect(match(players, i, { sleepy: i % 4 === 0, packs, mode }).side).toBeDefined();
    },
    30_000,
  );
}

/** Expects that every card, event and started ability came up in the matches so far. */
export function expectAllSeen(): void {
  // These only answer something.
  const answers: string[] = [
    'dodge',
    'dodge_draw',
    'backfire',
    'escape',
    'duck',
    'crate',
    'tumbleweed',
    'evaded',
  ];
  const unseen = expansions
    .flatMap((e): string[] => [
      ...e.deck.map((card) => card.effect),
      ...(e.railcars ?? []),
      ...(e.events ? [...e.events.cards, e.events.last, ...eventPowers] : []),
    ])
    .concat(goodsEffectSchema.options.map((effect) => `goods ${effect}`))
    .filter((effect) => !used.has(effect) && !answers.includes(effect));
  expect([...new Set(unseen)]).toEqual([]);
}
