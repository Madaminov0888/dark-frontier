import {
  CARS,
  isRailcar,
  MIN_STATIONS,
  stationSchema,
  type Engine,
  type Station,
} from '../content/train';
import {
  baseAbilities,
  drawsOne,
  extraCost,
  boostOf,
  isCharged,
  chargeCost,
  takesGear,
  LOAD,
  MAX_LOAD,
  isBlue,
  isBurden,
  isDelayed,
  DUEL_PLAYERS,
  fitsDuel,
  isGear,
  lootKind,
  shotRange,
  stopsShot,
  weaponRange,
  type Card,
  type CardEffect,
  type CharacterEffect,
  type GameRules,
} from '../content/effects';
import { CRACK_FEE, goods, ON_OFFER, type GoodsEffect } from '../content/goods';
import { eventFitsDuel, type EventDeck, type EventEffect } from '../content/events';
import { isDark, modeOf, modes } from '../modes';
import { SIDES } from '../modes/mode';
import { RuleError, type GameAction, type RuleErrorCode } from './actions';
import type { FateTest, GameEvent } from './events';
import {
  alarmsFor,
  answersFor,
  bounceFor,
  canCallOff,
  canMend,
  countsAs,
  distance,
  drawsPerTurn,
  extraDraw,
  handLimit,
  has,
  hasGear,
  hasEscapes,
  hauntable,
  healPower,
  healsHit,
  isImmune,
  isOn,
  isRed,
  canPatch,
  nuggetsLeft,
  offersFor,
  owns,
  PATCH_PRICE,
  payers,
  canAdvance,
  canLoot,
  copiedBy,
  effectOf,
  faresFor,
  maySpare,
  passTargets,
  PREACH_PRICE,
  tokensLeft,
  tokensOf,
  boostFor,
  orderedCard,
  moveFor,
  type Move,
  powersFor,
  savesFor,
  strikesFor,
  suitOf,
  wears,
} from './rules';
import {
  cardOf,
  living,
  must,
  playerAt,
  seatsAfter,
  shuffle,
  TURN_STEPS,
  type AttackKind,
  type Force,
  type GameState,
  type Pending,
  type PlayerState,
  type Random,
  type Side,
  type Task,
  type Toss,
  type TossReason,
  type TrainState,
  type TurnStep,
} from './state';

export interface Step {
  state: GameState;
  events: GameEvent[];
}

/**
 * Deals roles, characters and hands, then opens the first turn. In a duel whoever goes second holds 1
 * more card. `opener` is the seat that starts, if it is not left to the roles or to chance.
 */
export function createGame(
  rules: GameRules,
  playerCount: number,
  random: Random,
  opener?: number,
): Step {
  const mode = modes[rules.mode];
  if (
    !mode.players.includes(playerCount) ||
    playerCount < rules.minPlayers ||
    playerCount > rules.maxPlayers
  )
    throw new RuleError('bad_player_count');

  const duel = playerCount === DUEL_PLAYERS;
  const fits = ({ effect }: { effect: CardEffect | CharacterEffect }) => !duel || fitsDuel(effect);
  const cards: Card[] = rules.deck.filter(fits).map((card, id) => ({ ...card, id }));
  const deck = cards.map(({ id }) => id);
  const railcars = (rules.railcars ?? [])
    .filter((effect) => fits({ effect }))
    .map((effect, i): Card => ({ id: deck.length + i, effect, suit: 'S', rank: 2 }));
  cards.push(...railcars);
  const cast = shuffle(rules.characters.filter(fits), random);
  const roles = mode.deal(playerCount, random);
  if (opener !== undefined && mode.leader) {
    roles[roles.indexOf(mode.leader)] = must(roles[opener], 'opener');
    roles[opener] = mode.leader;
  }
  const players = roles.map((role, seat): PlayerState => {
    const { effect, health } = must(cast[seat], 'character');
    const hp = health + mode.extraHealth(role, playerCount);
    return {
      seat,
      role,
      character: effect,
      hp,
      maxHp: hp,
      hand: [],
      gear: [],
      fresh: [],
      borrowed: [],
      owed: 0,
      alive: true,
      sheriffAttacks: 0,
      shotsFired: 0,
      drewBlood: false,
      haunted: false,
      ghost: false,
      bound: false,
      skips: 'no',
      nuggets: 0,
      goods: [],
      tokens: effect === 'four_tokens' && rules.packs.includes('armed-dangerous') ? MAX_LOAD : 0,
      struck: false,
    };
  });
  const leader = players.find((p) => p.role === (mode.leader ?? null)) ?? mode.starter?.(players);
  const first = leader?.seat ?? opener ?? Math.floor(random() * playerCount);
  const decks = rules.events ?? [];
  const state: GameState = {
    contentId: rules.contentId,
    contentVersion: rules.contentVersion,
    mode: mode.id,
    packs: [...rules.packs],
    cards,
    players,
    order: players.map((p) => p.seat),
    deck: shuffle(deck, random),
    discard: [],
    turn: first,
    first,
    round: 1,
    phase: 'draw',
    shotsThisTurn: 0,
    played: 0,
    echo: null,
    used: {},
    events: stackEvents(
      decks.filter((d) => d.when !== 'coach'),
      duel,
      random,
    ),
    event: null,
    shows: stackEvents(
      decks.filter((d) => d.when === 'coach'),
      duel,
      random,
    ),
    show: null,
    market: rules.packs.includes('gold-rush') ? stackGoods(random) : [],
    bargain: null,
    train:
      railcars.length > 0
        ? newTrain(
            railcars.map((c) => c.id),
            playerCount,
            random() < 0.5 ? 'ironhorse' : 'leland',
            random,
          )
        : null,
    loads: {},
    extraShots: 0,
    tower: false,
    eventRound: 0,
    fallen: [],
    returned: false,
    encore: false,
    mustPlay: null,
    pending: null,
    later: [],
    marked: [],
    nextPendingId: 1,
    result: null,
  };
  for (const p of players) {
    const dealt = Math.min(p.hp, mode.handCap(p.role), p.character === 'big_body' ? 5 : Infinity);
    p.hand = state.deck.splice(-(dealt + (duel && p.seat !== first ? 1 : 0)));
  }
  const run = new Run(state, random);
  run.emit({ type: 'started' });
  for (const p of players) if (p.character === 'two_faces') run.learn(p);
  run.startTurn(first);
  return run.finish();
}

/** A new line with one station for each player, and all railcars shuffled. */
function newTrain(
  railcars: readonly number[],
  players: number,
  engine: Engine,
  random: Random,
): TrainState {
  const all = shuffle(railcars, random);
  return {
    stations: shuffle(stationSchema.options, random).slice(0, Math.max(MIN_STATIONS, players)),
    at: 0,
    engine,
    cars: all.slice(0, CARS),
    yard: all.slice(CARS),
    round: 0,
    moved: false,
    owes: false,
    taken: 0,
    free: false,
  };
}

/** With more than one deck, 12 cards of all of them count, and one of the final cards. */
const MIXED_EVENTS = 12;
function stackEvents(decks: readonly EventDeck[], duel: boolean, random: Random): EventEffect[] {
  if (decks.length === 0) return [];
  const cards = decks.flatMap((d) => d.cards).filter((e) => !duel || eventFitsDuel(e));
  const last = must(decks[Math.floor(random() * decks.length)]).last;
  const count = decks.length > 1 ? MIXED_EVENTS : cards.length;
  const end = !duel || eventFitsDuel(last) ? [last] : [];
  return [...shuffle(cards, random).slice(0, count), ...end];
}

const stackGoods = (random: Random): GoodsEffect[] =>
  shuffle(
    (Object.keys(goods) as GoodsEffect[]).flatMap((effect) =>
      Array.from({ length: goods[effect].copies }, () => effect),
    ),
    random,
  );

/** The cards never change during a match, so every state shares them. */
const copy = ({ cards, ...rest }: GameState): GameState => ({ ...structuredClone(rest), cards });

/** Applies one player's action. Throws `RuleError` and leaves `state` alone when it is illegal. */
export function applyAction(
  state: GameState,
  seat: number,
  action: GameAction,
  random: Random,
): Step {
  const run = new Run(copy(state), random);
  run.apply(seat, action);
  return run.finish();
}

type Pick = number | 'hand' | undefined;

/** Cards that hit everybody, and so the sheriff too. */
const HITS_ALL: ReadonlySet<CardEffect> = new Set([
  'mass_shot',
  'mass_shot_discard',
  'howitzer',
  'brawl',
]);
/** Puts a player out who gives up. In a duel that decides it. */
export function concede(state: GameState, seat: number, random: Random): Step {
  const run = new Run(copy(state), random);
  run.concede(seat);
  return run.finish();
}

/** One attack on one or more players. */
interface Attack extends Force {
  attack: AttackKind;
  source: number;
  queue: number[];
  card: number | null;
  /** It takes two dodges to stop it. */
  twice?: boolean;
}
const seatOrNone = (p: PlayerState | undefined) => p?.seat ?? -1;
/** What tokens were paid for, and who is left out. */
interface More {
  boost: number;
  also: readonly number[];
  spare?: number | undefined;
}
type Stopped = { [K in 'attack' | 'source' | 'card' | 'bang' | 'back']?: Attack[K] } & {
  attack: AttackKind;
  source: number;
  card: number | null;
};
/** Reasons to throw something away that a player may refuse. */
const OPTIONAL: ReadonlySet<TossReason> = new Set([
  'bandidos',
  'sip_along',
  'tokens_for_card',
  'train_robbery',
  'full_steam',
]);
type BarrelCheck = Extract<Pending, { test: 'barrel' }>;

/** The same attack on everybody who has not faced it yet. */
function chain({ attack, source, queue, card, bang }: Attack): Attack {
  return { attack, source, queue, card, ...(bang && { bang }) };
}
const dyingNow = (s: GameState): boolean => s.pending?.kind === 'dying';

/** One transition. Methods change `s`, which is a private copy until `finish`. */
class Run {
  private readonly events: GameEvent[] = [];

  constructor(
    private readonly s: GameState,
    private readonly random: Random,
  ) {}

  emit(event: GameEvent): void {
    this.events.push(event);
  }

  /** Does what had to wait until nobody was asked anything. */
  private settle(): void {
    const { s } = this;
    while (!s.result && !s.pending) {
      this.tidy();
      const lost = s.players.find(
        (p) => p.bound && !hasGear(s, p, 'ghost') && !hasGear(s, p, 'ghost_car'),
      );
      if (lost) {
        this.fade(lost);
        continue;
      }
      const task = s.later.shift();
      if (!task) return;
      this.run(task);
    }
  }

  /**
   * Railcars are never part of the deck or a hand. A discarded one goes behind the others, and one
   * that somebody takes lies in front of them.
   */
  private tidy(): void {
    const { s } = this;
    if (!s.train) return;
    const isCar = (id: number) => isRailcar(this.card(id).effect);
    for (const p of s.players) {
      const cars = p.hand.filter(isCar);
      if (cars.length === 0) continue;
      p.hand = p.hand.filter((id) => !isCar(id));
      for (const id of cars)
        (this.card(id).effect === 'ghost_car' && p.role === modeOf(s).leader
          ? s.discard
          : p.gear
        ).push(id);
    }
    s.train.yard.push(...s.discard.filter(isCar));
    s.discard = s.discard.filter((id) => !isCar(id));
    while (s.train.cars.length < CARS && s.train.yard.length > 0)
      s.train.cars.push(must(s.train.yard.shift()));
  }

  private get armed(): boolean {
    return this.s.packs.includes('armed-dangerous');
  }

  /** Tokens go to the character first, then to the loaded gear that has the fewest. */
  private load(p: PlayerState, count: number): void {
    const { s } = this;
    if (!this.armed || !p.alive) return;
    let got = 0;
    for (let i = Math.min(count, tokensLeft(s)); i > 0; i--) {
      const card = payers(s, p)
        .reverse()
        .find((id) => (s.loads[id] ?? 0) < MAX_LOAD);
      if (p.tokens < MAX_LOAD) p.tokens++;
      else if (card !== undefined) s.loads[card] = (s.loads[card] ?? 0) + 1;
      else break;
      got++;
    }
    if (got > 0) this.emit({ type: 'tokens', seat: p.seat, count: got });
  }

  /** The character pays first, then the card that is being used, then the fullest gear. */
  private unload(p: PlayerState, count: number, used?: number): void {
    const { s } = this;
    if (count === 0) return;
    if (tokensOf(s, p) < count) throw new RuleError('cannot_play');
    this.emit({ type: 'tokens', seat: p.seat, count: -count });
    for (let i = 0; i < count; i++) {
      if (p.tokens > 0) {
        p.tokens--;
        continue;
      }
      const all = payers(s, p);
      const id = must(used !== undefined && all.includes(used) ? used : all[0]);
      s.loads[id] = (s.loads[id] ?? 0) - 1;
      if (s.loads[id] === 0) this.emptied(p, id);
    }
  }

  private emptied(p: PlayerState, id: number): void {
    p.gear = p.gear.filter((g) => g !== id);
    this.s.discard.push(id);
    this.emit({ type: 'spent', seat: p.seat, card: this.card(id) });
  }

  /** Puts a card that was just played back into the hand. */
  private keep(p: PlayerState, id: number): void {
    const { s } = this;
    if (!p.alive || !s.discard.includes(id)) return;
    s.discard = s.discard.filter((c) => c !== id);
    p.hand.push(id);
    this.emit({ type: 'kept', seat: p.seat, card: this.card(id) });
  }

  // The train

  /** Moves the train on. Returns whether that was the end of the line. */
  private advance(seat: number | null): boolean {
    const { s } = this;
    const train = must(s.train);
    train.at++;
    this.emit({ type: 'train', seat, at: train.at });
    if (train.at < train.stations.length) return false;
    this.terminus(1);
    return true;
  }

  /** The locomotive does its work so many times, then a new train starts on a new line. */
  private terminus(times: number): void {
    const { s } = this;
    this.tidy();
    const train = must(s.train);
    const { engine } = train;
    this.emit({ type: 'terminus', engine });
    const fresh = newTrain(
      [...train.cars, ...train.yard],
      s.players.length,
      engine === 'ironhorse' ? 'leland' : 'ironhorse',
      this.random,
    );
    s.train = { ...train, ...fresh, round: s.round, moved: train.moved, taken: train.taken };
    s.train.free = train.free;
    for (const p of living(s)) {
      if (has(s, p, 'draw_at_terminus')) this.drawCards(p, 2);
      if (has(s, p, 'swap_at_terminus') && p.hand.length > 0)
        s.later.push({ do: 'swap', seat: p.seat });
    }
    for (let i = 0; i < times; i++) s.later.push({ do: 'engine', engine });
  }

  private startEngine(engine: Engine): void {
    const { s } = this;
    const p = playerAt(s, s.turn);
    if (engine === 'leland') this.openDraft(p);
    else {
      const queue = [...(p.alive ? [p.seat] : []), ...seatsAfter(s, p.seat)];
      this.nextTarget({ attack: 'train', source: p.seat, queue, card: null });
    }
  }

  /** Pays at the station and takes the railcar there. */
  private board(p: PlayerState, action: Extract<GameAction, { type: 'board' }>): void {
    const { s } = this;
    const train = must(s.train);
    const fare = faresFor(s, p).find((f) => f.car === action.car);
    const { cards: ids, target: seat } = action;
    if (!fare || fare.blocked) throw new RuleError('cannot_play');
    if (ids.length !== fare.cards || new Set(ids).size !== ids.length)
      throw new RuleError('cannot_play');
    if (!ids.every((id) => fare.from.includes(id))) throw new RuleError('not_your_card');
    if (fare.targets ? !fare.targets.includes(seat ?? -1) : seat !== undefined)
      throw new RuleError('bad_target');

    const free = train.free || (train.taken === 0 && has(s, p, 'free_ride'));
    if (train.free) train.free = false;
    else train.taken++;
    train.owes = false;
    const [id] = train.cars.splice(fare.car, 1);
    if (ids.length > 0) {
      const paid = ids.map((c) =>
        p.gear.includes(c) ? this.leaveGear(p, c) : this.leaveHand(p, c),
      );
      s.discard.push(...ids);
      this.emit({ type: 'discarded', seat: p.seat, cards: paid });
    }
    this.hitch(p, must(id), seat === undefined ? p : playerAt(s, seat), fare.station);
    if (fare.station === 'tombrock' && !free) this.loseHealth(p, 1, null);
  }

  private leaveGear(p: PlayerState, id: number): Card {
    p.gear = p.gear.filter((g) => g !== id);
    return this.card(id);
  }

  /** A railcar comes to lie in front of somebody. One of them keeps players who are out. */
  private hitch(by: PlayerState, id: number, owner: PlayerState, station: Station | null): void {
    const card = this.card(id);
    owner.gear.push(id);
    this.emit({ type: 'boarded', seat: by.seat, card, station, target: owner.seat });
    if (card.effect === 'ghost_car' && !owner.alive) this.haul(owner);
  }

  private haul(p: PlayerState): void {
    p.alive = true;
    p.ghost = true;
    p.bound = true;
    p.hp = 0;
    this.emit({ type: 'returned', seat: p.seat, ghost: true });
  }

  /** Two gear cards change places. What cannot lie in its new place is discarded. */
  private trade(p: PlayerState, other: PlayerState, mine: number, theirs: number): void {
    const { s } = this;
    const gave = this.leaveGear(p, mine);
    const got = this.leaveGear(other, theirs);
    this.emit({ type: 'traded', seat: p.seat, other: other.seat, gave, got });
    for (const [owner, card] of [
      [p, got],
      [other, gave],
    ] as const) {
      const isWeapon = weaponRange(card.effect) !== undefined;
      const old = owner.gear.filter((g) => {
        const { effect } = this.card(g);
        return effect === card.effect || (isWeapon && weaponRange(effect) !== undefined);
      });
      for (const g of old) this.leaveGear(owner, g);
      s.discard.push(...old);
      owner.gear.push(card.id);
    }
  }

  /** Cards that some gear and one character bring at the very end of a turn. */
  private lastDraw(p: PlayerState): void {
    const { s } = this;
    if (!p.alive || p.ghost) return;
    const count = Number(has(s, p, 'draw_at_end')) + Number(wears(s, p, 'strongbox'));
    if (count > 0) this.drawCards(p, count);
  }

  private run(task: Task): void {
    if (task.do === 'draw') {
      const p = playerAt(this.s, task.seat);
      if (p.alive) this.drawCards(p, 1);
      return;
    }
    if (task.do === 'swap') {
      const p = playerAt(this.s, task.seat);
      if (p.alive && p.hand.length > 0)
        this.s.pending = { kind: 'swap', id: this.s.nextPendingId++, target: p.seat };
      return;
    }
    if (task.do === 'strike') {
      const p = playerAt(this.s, task.seat);
      const { victim } = task;
      if (p.alive && !p.struck && strikesFor(this.s, p, playerAt(this.s, victim)).length > 0)
        this.s.pending = { kind: 'strike', id: this.s.nextPendingId++, target: p.seat, victim };
      return;
    }
    if (task.do === 'engine') {
      this.startEngine(task.engine);
      return;
    }
    if (task.do === 'open') {
      const p = playerAt(this.s, task.seat);
      if (this.s.turn === p.seat && p.alive && this.s.phase === 'draw') this.openTurn(p, task.from);
      return;
    }
    if (task.do === 'toss') {
      this.nextToss(task);
      return;
    }
    if (task.do === 'end') {
      const p = playerAt(this.s, task.seat);
      if (this.s.turn === p.seat && p.alive) this.finishTurn(p);
      return;
    }
    const { source, target, card, bang, damage } = task;
    if (!playerAt(this.s, target).alive || !playerAt(this.s, source).alive) return;
    if (playerAt(this.s, target).role === 'sheriff' && !task.passed)
      playerAt(this.s, source).sheriffAttacks++;
    this.nextTarget({
      attack: 'shot',
      source,
      queue: [target],
      card,
      bang: bang ?? false,
      ...(damage !== undefined && { damage }),
    });
  }

  /** A ghost without the card that kept them here is out again. Nobody is rewarded for it. */
  private fade(p: PlayerState): void {
    const { s } = this;
    p.alive = false;
    p.ghost = false;
    p.bound = false;
    s.discard.push(...p.hand, ...p.gear);
    p.hand = [];
    p.gear = [];
    p.owed = 0;
    this.emit({ type: 'faded', seat: p.seat });
    if (s.turn === p.seat) this.nextTurn();
  }

  finish(): Step {
    const { s } = this;
    this.settle();
    if (!s.result)
      for (const p of living(s)) {
        // Cards for a reaction come once it is over, so they cannot help with the same shot.
        if (p.owed > 0 && !this.isReacting(p)) {
          this.drawCards(p, p.owed);
          p.owed = 0;
        }
        if (!s.pending && has(s, p, 'draw_when_empty') && p.hand.length === 0) this.drawCards(p, 1);
      }
    this.tidy();
    // Tokens stay behind when a card leaves the table.
    const worn = new Set(s.players.flatMap((p) => p.gear));
    s.loads = Object.fromEntries(Object.entries(s.loads).filter(([id]) => worn.has(Number(id))));
    return { state: s, events: this.events };
  }

  private isReacting({ seat }: PlayerState): boolean {
    const w = this.s.pending;
    return (
      ((w?.kind === 'attack' || w?.kind === 'roulette' || w?.kind === 'toss') &&
        w.target === seat) ||
      (w?.kind === 'duel' && (w.target === seat || w.other === seat))
    );
  }

  // Cards

  private card(id: number): Card {
    return cardOf(this.s, id);
  }

  private topOfDeck(): number | undefined {
    const { s } = this;
    if (s.deck.length === 0) this.tidy();
    if (s.deck.length === 0 && s.discard.length > 0) {
      s.deck = shuffle(s.discard, this.random);
      s.discard = [];
      this.emit({ type: 'reshuffled' });
    }
    return s.deck.pop();
  }

  /** The next card of a normal draw. One event takes it from the discard pile. */
  private nextDraw(): number | undefined {
    return isOn(this.s, 'abandoned_mine') && this.s.discard.length > 0
      ? this.s.discard.pop()
      : this.topOfDeck();
  }

  private drawNormally(p: PlayerState, count: number): void {
    if (!isOn(this.s, 'abandoned_mine')) {
      this.drawCards(p, count);
      return;
    }
    for (let i = 0; i < count; i++) {
      const from = this.s.discard.length > 0 ? 'discard' : 'deck';
      const id = this.nextDraw();
      if (id === undefined) return;
      p.hand.push(id);
      this.emit({ type: 'drew', seat: p.seat, cards: [this.card(id)], from });
    }
  }

  private drawCards(p: PlayerState, count: number, from: 'deck' | 'reward' = 'deck'): void {
    const drawn: number[] = [];
    for (let i = 0; i < count; i++) {
      const id = this.topOfDeck();
      if (id === undefined) break;
      drawn.push(id);
    }
    p.hand.push(...drawn);
    if (drawn.length)
      this.emit({ type: 'drew', seat: p.seat, cards: drawn.map((id) => this.card(id)), from });
  }

  private leaveHand(p: PlayerState, id: number): Card {
    const i = p.hand.indexOf(id);
    if (i < 0) throw new RuleError('not_your_card');
    p.hand.splice(i, 1);
    return this.card(id);
  }

  private takeRandom(p: PlayerState, from: PlayerState): void {
    const id = from.hand[Math.floor(this.random() * from.hand.length)];
    if (id === undefined) return;
    const card = this.leaveHand(from, id);
    p.hand.push(id);
    this.emit({ type: 'took', seat: p.seat, from: from.seat, card, hidden: true });
  }

  private testFate(p: PlayerState, test: FateTest, isGood: (card: Card) => boolean): boolean {
    const good = this.turnOver(p, test, isGood);
    // A second try for a token is always worth it.
    const weed = p.gear.find((id) => this.card(id).effect === 'tumbleweed');
    if (good || weed === undefined || !wears(this.s, p, 'tumbleweed')) return good;
    this.emit({ type: 'played', seat: p.seat, card: this.card(weed) });
    this.unload(p, chargeCost('tumbleweed'), weed);
    return this.turnOver(p, test, isGood);
  }

  private turnOver(p: PlayerState, test: FateTest, isGood: (card: Card) => boolean): boolean {
    const { s } = this;
    const cards: Card[] = [];
    const tries = 1 + Number(has(s, p, 'double_fate')) + Number(owns(p, 'horseshoe'));
    for (let i = 0; i < tries; i++) {
      const id = this.topOfDeck();
      if (id === undefined) break;
      s.discard.push(id);
      cards.push(this.card(id));
    }
    // With two cards the player chooses, and the helpful one is always the better choice.
    const good = cards.some(isGood);
    this.emit({ type: 'fate', seat: p.seat, test, cards, good });
    const keeper = living(s).find((o) => has(s, o, 'take_fate'));
    for (const card of cards) {
      if (!keeper || keeper.hand.length >= 6) break;
      s.discard = s.discard.filter((id) => id !== card.id);
      keeper.hand.push(card.id);
      this.emit({ type: 'drew', seat: keeper.seat, cards: [card], from: 'discard' });
    }
    return good;
  }

  private dropGear(p: PlayerState, effect: CardEffect): Card {
    const id = must(p.gear.find((g) => this.card(g).effect === effect));
    p.gear = p.gear.filter((g) => g !== id);
    return this.card(id);
  }

  // Turns

  startTurn(seat: number, encore = false): void {
    const { s } = this;
    const p = playerAt(s, seat);
    s.turn = seat;
    s.phase = 'draw';
    s.shotsThisTurn = 0;
    s.used = {};
    s.played = 0;
    s.echo = null;
    p.skips = 'no';
    s.marked = [];
    if (s.bargain) s.market.push(s.bargain);
    s.bargain = null;
    s.extraShots = 0;
    s.tower = false;
    if (s.train) Object.assign(s.train, { moved: false, owes: false, taken: 0, free: false });
    for (const o of s.players) o.fresh = [];
    p.haunted = false;
    p.struck = false;
    s.encore = encore;
    s.mustPlay = null;
    this.emit({ type: 'turn', seat });
    if (!p.alive) this.comeBack(p);
    this.openTurn(p, TURN_STEPS[0]);
  }

  /** Events let somebody who is out take a turn, as a ghost or for good. */
  private comeBack(p: PlayerState): void {
    const { s } = this;
    p.alive = true;
    if (isOn(s, 'bone_orchard')) {
      p.hp = 1;
      // Somebody's old role, so that nobody knows which side they are on now.
      const other = this.oneOf([p, ...s.players.filter((o) => !o.alive)]);
      if (s.mode === 'classic') [p.role, other.role] = [other.role, p.role];
      this.emit({ type: 'returned', seat: p.seat, ghost: false });
      return;
    }
    p.ghost = !isOn(s, 'dead_man');
    this.emit({ type: 'returned', seat: p.seat, ghost: p.ghost });
    if (p.ghost) return;
    s.returned = true;
    p.hp = Math.min(2, p.maxHp);
    this.drawCards(p, 2);
  }

  private oneOf<T>(items: readonly T[]): T {
    return must(items[Math.floor(this.random() * items.length)]);
  }

  /** Two abilities of the base game, picked at random. */
  learn(p: PlayerState): void {
    const { s } = this;
    const duel = s.players.length === DUEL_PLAYERS;
    const pool = baseAbilities.filter((a) => !duel || fitsDuel(a));
    p.borrowed = shuffle(pool, this.random).slice(0, 2);
    this.emit({ type: 'learned', seat: p.seat, abilities: p.borrowed });
  }

  /** Turns over the next of the events that wait for a card. */
  private nextShow(p: PlayerState): void {
    const { s } = this;
    const show = s.shows.shift();
    if (!show) return;
    s.show = show;
    this.emit({ type: 'event', event: show });
    if (show !== 'helena_zontero') return;
    if (!this.testFate(p, 'helena_zontero', (c) => isRed(suitOf(s, c.id)))) return;
    const hidden = living(s).filter((o) => o.role !== modeOf(s).leader && !o.ghost);
    const roles = shuffle(
      hidden.map((o) => o.role),
      this.random,
    );
    hidden.forEach((o, i) => (o.role = must(roles[i])));
    this.emit({ type: 'roles' });
  }

  /** Turns over the next event card once in every round after the first. */
  private reveal(p: PlayerState): void {
    const { s } = this;
    if (s.encore || s.round < 2 || s.eventRound >= s.round) return;
    const event = s.events.shift();
    if (!event) return;
    s.event = event;
    s.eventRound = s.round;
    this.emit({ type: 'event', event });
    if (event === 'doctor') {
      const all = living(s).filter((o) => !o.ghost);
      const least = Math.min(...all.map((o) => o.hp));
      for (const o of all) if (o.hp === least) this.heal(o, 1);
    } else if (event === 'daltons') {
      this.nextDalton([p.seat, ...seatsAfter(s, p.seat)]);
    } else if (event === 'russian_roulette') {
      s.pending = { kind: 'roulette', id: s.nextPendingId++, target: p.seat };
    }
  }

  /** Everybody with blue gear chooses one card of it to lose. */
  private nextDalton(queue: number[]): void {
    const { s } = this;
    s.pending = null;
    const rest = [...queue];
    for (let seat = rest.shift(); seat !== undefined; seat = rest.shift()) {
      if (!playerAt(s, seat).gear.some((id) => isBlue(this.card(id).effect))) continue;
      const id = s.nextPendingId++;
      s.pending = { kind: 'strip', id, target: seat, victim: seat, queue: rest, card: null };
      return;
    }
  }

  /** Everything that can happen before the player draws. A wait carries on with the step after it. */
  private openTurn(p: PlayerState, from: TurnStep | null): void {
    const { s } = this;
    if (from === null) return;
    for (const step of TURN_STEPS.slice(TURN_STEPS.indexOf(from))) {
      if (step === 'reveal') {
        this.reveal(p);
        if (s.pending) return;
      } else if (step === 'train') {
        // It moves by itself at the start of every round.
        if (!s.train || s.train.round >= s.round) continue;
        s.train.round = s.round;
        if (!this.advance(null)) continue;
        s.later.push({ do: 'open', seat: p.seat, from: 'event' });
        return;
      } else if (step === 'map') {
        if (!wears(s, p, 'map') || s.deck.length < 2) continue;
        const cards = [must(s.deck.pop()), must(s.deck.pop())];
        s.pending = { kind: 'keep', id: s.nextPendingId++, target: p.seat, cards, why: 'map' };
        return;
      } else if (step === 'event') {
        if (p.ghost) continue;
        if (isOn(s, 'high_noon') && this.loseHealth(p, 1, 'borrow')) return;
        if (isOn(s, 'darling_valentine') && p.hand.length > 0) {
          const old = p.hand.map((id) => this.card(id));
          s.discard.push(...p.hand);
          p.hand = [];
          this.emit({ type: 'swapped', seat: p.seat, cards: old });
          this.drawCards(p, old.length);
        }
        if (isOn(s, 'fistful_of_cards') && p.hand.length > 0) {
          const queue = p.hand.map(() => p.seat);
          this.nextTarget({ attack: 'barrage', source: p.seat, queue, card: null });
          return;
        }
      } else if (step === 'borrow') {
        if (p.character !== 'copy_character' || isOn(s, 'hangover')) continue;
        const seats = living(s)
          .filter((o) => o !== p)
          .map((o) => o.seat);
        const id = s.nextPendingId++;
        s.pending = { kind: 'choose', id, target: p.seat, seats, why: 'borrow' };
        return;
      } else if (step === 'night') {
        const bitten = isDark(s) && !p.drewBlood;
        p.drewBlood = false;
        if (!bitten) continue;
        this.emit({ type: 'night', seat: p.seat });
        if (this.loseHealth(p, 1, 'dynamite')) return;
      } else if (step === 'tribute') {
        if (!has(s, p, 'tribute')) return;
        const queue = seatsAfter(s, p.seat).filter(
          (seat) => playerAt(s, seat).hand.length > p.hand.length,
        );
        this.nextToss({ why: 'tribute', source: p.seat, queue, card: null, cards: [] });
      } else if (step === 'dining_car' && (p.ghost || p.hp >= p.maxHp)) {
        continue;
      } else if (wears(s, p, step)) {
        s.pending = { kind: 'check', id: s.nextPendingId++, target: p.seat, test: step };
        return;
      }
    }
  }

  /** Health lost to nobody's card. Returns whether the turn now waits for a last card. */
  private loseHealth(p: PlayerState, lost: number, next: TurnStep | null): boolean {
    const { s } = this;
    if (p.ghost) return false;
    p.hp -= lost;
    this.emit({ type: 'hit', seat: p.seat, source: null, amount: lost });
    if (p.hp <= 0) {
      s.pending = {
        kind: 'dying',
        id: s.nextPendingId++,
        target: p.seat,
        lost,
        next,
        source: null,
      };
      return true;
    }
    this.afterHit(p, lost, null);
    return false;
  }

  /** The player taps the deck. What was waiting for the card goes on. */
  private check(p: PlayerState): void {
    const { s } = this;
    const w = s.pending;
    if (w?.kind !== 'check') throw new RuleError('cannot_answer');
    s.pending = null;
    switch (w.test) {
      case 'dynamite':
        this.checkDynamite(p);
        return;
      case 'jail':
        this.checkJail(p);
        return;
      case 'bomb':
        this.checkBomb(p);
        return;
      case 'rattlesnake':
        if (
          this.testFate(p, 'rattlesnake', (c) => suitOf(s, c.id) !== 'S') ||
          !this.loseHealth(p, 1, 'misfire')
        )
          this.openTurn(p, 'misfire');
        return;
      case 'misfire':
        this.checkMisfire(p);
        return;
      case 'dining_car':
        if (this.testFate(p, 'dining_car', (c) => suitOf(s, c.id) === 'H')) this.heal(p, 1);
        this.openTurn(p, 'map');
        return;
      case 'vendetta':
        if (this.testFate(p, 'vendetta', (c) => suitOf(s, c.id) === 'H'))
          this.startTurn(p.seat, true);
        else this.nextTurn();
        return;
      case 'red_again':
        if (this.testFate(p, 'red_again', (c) => isRed(suitOf(s, c.id))))
          this.startTurn(p.seat, true);
        else this.nextTurn();
        return;
      case 'barrel': {
        const stopped = this.testFate(p, 'barrel', (c) => suitOf(s, c.id) === 'H');
        this.face({ ...w, needed: w.needed - Number(stopped), tries: w.tries - 1 });
      }
    }
  }

  private checkDynamite(p: PlayerState): void {
    const { s } = this;
    const safe = this.testFate(p, 'dynamite', (c) => !(suitOf(s, c.id) === 'S' && c.rank <= 9));
    const card = this.dropGear(p, 'dynamite');
    if (safe) {
      // It skips players who already have one. Without anybody else it comes back.
      const to =
        seatsAfter(s, p.seat).find((seat) => !hasGear(s, playerAt(s, seat), 'dynamite')) ?? p.seat;
      playerAt(s, to).gear.push(card.id);
      this.emit({ type: 'dynamitePassed', from: p.seat, to, card });
    } else {
      s.discard.push(card.id);
      if (this.loseHealth(p, 3, 'bomb')) return;
    }
    this.openTurn(p, 'bomb');
  }

  /** Red sends the bomb on. Black burns 2 of its tokens, and without any it goes off. */
  private checkBomb(p: PlayerState): void {
    const { s } = this;
    const id = must(p.gear.find((g) => this.card(g).effect === 'bomb'));
    if (this.testFate(p, 'bomb', (c) => isRed(suitOf(s, c.id)))) {
      const to = seatsAfter(s, p.seat).find((seat) => !hasGear(s, playerAt(s, seat), 'bomb'));
      if (to !== undefined) {
        p.gear = p.gear.filter((g) => g !== id);
        playerAt(s, to).gear.push(id);
        this.emit({ type: 'bombPassed', from: p.seat, to, card: this.card(id) });
      }
    } else {
      s.loads[id] = Math.max(0, (s.loads[id] ?? 0) - 2);
      if (s.loads[id] === 0) {
        this.emptied(p, id);
        if (this.loseHealth(p, 2, 'jail')) return;
      }
    }
    this.openTurn(p, 'jail');
  }

  /** Spades cost the weapon and 1 health, and the card stays. Anything else gets rid of it. */
  private checkMisfire(p: PlayerState): void {
    const { s } = this;
    if (this.testFate(p, 'misfire', (c) => suitOf(s, c.id) !== 'S'))
      s.discard.push(this.dropGear(p, 'misfire').id);
    else {
      const weapon = p.gear.find((g) => weaponRange(this.card(g).effect) !== undefined);
      if (weapon !== undefined) {
        s.discard.push(weapon);
        this.emit({ type: 'discarded', seat: p.seat, cards: [this.leaveGear(p, weapon)] });
      }
      if (this.loseHealth(p, 1, 'dining_car')) return;
    }
    this.openTurn(p, 'dining_car');
  }

  private checkJail(p: PlayerState): void {
    const { s } = this;
    const free = this.testFate(p, 'jail', (c) => suitOf(s, c.id) === 'H');
    s.discard.push(this.dropGear(p, 'jail').id);
    if (free) {
      this.openTurn(p, 'rattlesnake');
      return;
    }
    this.emit({ type: 'skipped', seat: p.seat });
    this.nextTurn();
  }

  /** Ghosts sitting between this player and the next one move first. */
  private nextTurn(): void {
    const { s } = this;
    this.lastDraw(playerAt(s, s.turn));
    let next = this.leftOf(s.turn);
    const ghosts: number[] = [];
    for (;;) {
      const p = playerAt(s, next);
      if (!this.takesTurn(next)) {
        if (modeOf(s).ghosts) ghosts.push(next);
      } else if (p.alive && p.skips === 'next') {
        p.skips = 'done';
        this.emit({ type: 'skipped', seat: next });
      } else break;
      next = this.leftOf(next);
    }
    // The turn is over, even though the next one has not started.
    s.phase = 'draw';
    this.nextGhost(ghosts, next);
  }

  /** The seat whose turn comes after this one. One event turns the order round. */
  private leftOf(seat: number): number {
    const { order } = this.s;
    const n = order.length;
    return must(order[(order.indexOf(seat) + (isOn(this.s, 'gold_fever') ? n - 1 : 1)) % n]);
  }

  private takesTurn(seat: number): boolean {
    const { s } = this;
    if (playerAt(s, seat).alive || isOn(s, 'ghost_town') || isOn(s, 'bone_orchard')) return true;
    return isOn(s, 'dead_man') && !s.returned && s.fallen[0] === seat;
  }

  /** The player is done, unless an event gives them another turn. */
  private finishTurn(p: PlayerState): void {
    const { s } = this;
    if (isOn(s, 'miss_susanna') && !p.ghost && s.played < 3 && !s.used.miss_susanna) {
      s.used.miss_susanna = 1;
      s.later.push({ do: 'end', seat: p.seat });
      this.loseHealth(p, 1, null);
      return;
    }
    if (p.bound) {
      if (p.hand.length > 0) {
        const cards = p.hand.map((id) => this.card(id));
        s.discard.push(...p.hand);
        p.hand = [];
        this.emit({ type: 'discarded', seat: p.seat, cards });
      }
    } else if (p.ghost) {
      s.discard.push(...p.hand, ...p.gear);
      p.hand = [];
      p.gear = [];
      this.dropGoods(p);
      p.alive = false;
      p.ghost = false;
    } else if (isOn(s, 'vendetta') && !s.encore) {
      s.phase = 'draw';
      s.pending = { kind: 'check', id: s.nextPendingId++, target: p.seat, test: 'vendetta' };
      return;
    } else if (has(s, p, 'red_again') && !s.encore) {
      s.phase = 'draw';
      s.pending = { kind: 'check', id: s.nextPendingId++, target: p.seat, test: 'red_again' };
      return;
    }
    this.nextTurn();
  }

  private nextGhost(ghosts: number[], next: number): void {
    const { s } = this;
    const [target, ...queue] = ghosts;
    s.pending = null;
    if (target !== undefined && hauntable(s).gift.length > 0) {
      s.pending = { kind: 'haunt', id: s.nextPendingId++, target, queue, next };
      return;
    }
    for (let seat = s.turn; seat !== next;) {
      seat = this.leftOf(seat);
      if (seat === s.first) s.round++;
    }
    this.startTurn(next);
  }

  private haunt(ghost: number, seat: number, gift: boolean): void {
    const { s } = this;
    const w = s.pending;
    if (w?.kind !== 'haunt') throw new RuleError('cannot_answer');
    if (!hauntable(s)[gift ? 'gift' : 'loss'].includes(seat)) throw new RuleError('bad_target');
    const p = playerAt(s, seat);
    p.haunted = true;
    if (gift) {
      this.emit({ type: 'haunted', seat: ghost, target: seat, card: null });
      this.drawCards(p, 1);
    } else {
      const card = this.leaveHand(p, must(p.hand[Math.floor(this.random() * p.hand.length)]));
      s.discard.push(card.id);
      this.emit({ type: 'haunted', seat: ghost, target: seat, card });
    }
    this.nextGhost(w.queue, w.next);
  }

  // Health

  private afterHit(p: PlayerState, amount: number, source: number | null): void {
    const { s } = this;
    if (has(s, p, 'draw_on_damage')) this.drawCards(p, amount);
    if (owns(p, 'boots')) this.drawCards(p, amount);
    if (has(s, p, 'nugget_on_damage')) this.earn(p, amount);
    if (owns(p, 'lucky_charm')) this.earn(p, amount);
    if (
      has(s, p, 'shoot_back') &&
      source !== null &&
      source !== p.seat &&
      this.testFate(p, 'shoot_back', (c) => isRed(suitOf(s, c.id)))
    )
      s.later.push({ do: 'shoot', source: p.seat, target: source, card: null });
    if (has(s, p, 'steal_from_attacker') && source !== null && source !== p.seat)
      for (let i = 0; i < amount; i++) this.takeRandom(p, playerAt(s, source));
  }

  /** Nuggets come from one pile that can run out. Without the expansion there are none. */
  private earn(p: PlayerState, count: number): void {
    if (!this.s.packs.includes('gold-rush') || !p.alive) return;
    const got = Math.min(count, nuggetsLeft(this.s));
    p.nuggets += got;
    if (got > 0) this.emit({ type: 'nuggets', seat: p.seat, count: got });
  }

  private pay(p: PlayerState, count: number): void {
    if (count === 0) return;
    if (p.nuggets < count) throw new RuleError('cannot_play');
    p.nuggets -= count;
    this.emit({ type: 'nuggets', seat: p.seat, count: -count });
  }

  /** What a player bought goes back under the pile. */
  private dropGoods(p: PlayerState): void {
    this.s.market.push(...p.goods);
    p.goods = [];
    p.nuggets = 0;
    p.tokens = 0;
  }

  private heal(p: PlayerState, amount: number): void {
    if (p.ghost) return;
    const gained = Math.min(amount, p.maxHp - p.hp);
    p.hp += gained;
    if (gained > 0) this.emit({ type: 'healed', seat: p.seat, amount: gained });
  }

  /** One point of damage from another player's card, or from a duel the player started and lost. */
  private hurt(p: PlayerState, source: number, savedBy: number | null, damage = 1): void {
    if (p.ghost) return;
    p.hp -= damage;
    this.emit({ type: 'hit', seat: p.seat, source, amount: damage });
    if (source !== p.seat) {
      playerAt(this.s, source).drewBlood = true;
      this.earn(playerAt(this.s, source), damage);
      this.collect(p, source);
    }
    if (savedBy !== null) {
      const card = this.leaveHand(p, savedBy);
      this.s.discard.push(savedBy);
      this.emit({ type: 'answered', seat: p.seat, card, safe: false });
      this.reacted(p);
      this.heal(p, healPower(this.s, p));
      this.poured();
    }
    if (p.hp > 0) this.afterHit(p, damage, source);
    else if (damage > 1) this.dying(p, damage, source);
    // Nobody is rewarded when a player falls to their own duel.
    else this.eliminate(p, source === p.seat ? null : source);
  }

  /** Whoever hurts a player with a poster first gets the money, and the poster is gone. */
  private collect(p: PlayerState, source: number): void {
    const hunter = playerAt(this.s, source);
    if (source === p.seat || !hunter.alive || !wears(this.s, p, 'bounty_poster')) return;
    const card = this.dropGear(p, 'bounty_poster');
    this.s.discard.push(card.id);
    this.emit({ type: 'spent', seat: p.seat, card });
    this.drawCards(hunter, 2, 'reward');
  }

  /** Asks for a last card when more than one of them could be needed. */
  private dying(p: PlayerState, lost: number, source: number): void {
    const { s } = this;
    s.pending = {
      kind: 'dying',
      id: s.nextPendingId++,
      target: p.seat,
      lost,
      next: null,
      source,
    };
  }

  /** One character draws a card for every card they use from their hand on somebody else's turn. */
  private reacted(p: PlayerState): void {
    if (p.seat !== this.s.turn && has(this.s, p, 'draw_off_turn')) p.owed++;
  }

  private eliminate(p: PlayerState, killer: number | null, gaveUp = false): void {
    const { s } = this;
    if (
      !gaveUp &&
      has(s, p, 'cheat_death') &&
      this.testFate(p, 'cheat_death', (c) => suitOf(s, c.id) !== 'S')
    ) {
      this.heal(p, 1 - p.hp);
      this.drawCards(p, 1);
      return;
    }
    p.alive = false;
    p.hp = 0;
    if (!s.fallen.includes(p.seat)) s.fallen.push(p.seat);
    this.emit({ type: 'out', seat: p.seat, role: p.role, killer });

    const ride = gaveUp ? undefined : p.gear.find((id) => this.card(id).effect === 'ghost_car');
    const left = [...p.hand, ...p.gear].filter((id) => id !== ride);
    p.hand = [];
    p.gear = [];
    p.owed = 0;
    const hunted = owns(p, 'wanted');
    this.dropGoods(p);
    const heir = living(s).find((o) => has(s, o, 'inherit_cards'));
    if (heir) {
      heir.hand.push(...left);
      if (left.length)
        this.emit({ type: 'inherited', seat: heir.seat, from: p.seat, count: left.length });
    } else {
      s.discard.push(...left);
    }

    const mode = modeOf(s);
    const by = killer === null ? null : playerAt(s, killer);
    // Somebody who is only back for a turn does not count for winning.
    const back = s.players.filter((o) => o.ghost);
    for (const o of back) o.alive = false;
    const left1 = living(s);
    const side = isOn(s, 'wild_west_show')
      ? left1.length === 1
        ? 'last'
        : null
      : mode.winner(s, p, by);
    for (const o of back) o.alive = true;
    if (side) {
      if (ride !== undefined) s.discard.push(ride);
      this.end(side);
      return;
    }
    if (ride !== undefined) {
      p.gear = [ride];
      this.haul(p);
    }
    for (const o of living(s)) {
      if (has(s, o, 'heal_when_out')) this.heal(o, 2);
      if (has(s, o, 'draw_when_out')) this.drawCards(o, 2);
    }
    const { draws, penalty } = mode.payout(s, p, by);
    for (const { seat, count } of draws) this.drawCards(playerAt(s, seat), count, 'reward');
    if (hunted && by?.alive && by !== p) {
      this.drawCards(by, 2, 'reward');
      this.earn(by, 1);
    }
    if (penalty !== null) {
      const k = playerAt(s, penalty);
      s.discard.push(...k.hand, ...k.gear);
      k.hand = [];
      k.gear = [];
      this.emit({ type: 'penalty', seat: k.seat });
    }
  }

  private end(side: Side): void {
    // Loners and renegades win alone. Every other side wins together, with its players who are out.
    const won = (p: PlayerState) =>
      (side === 'last' && p.alive && !p.ghost) ||
      (SIDES[side].includes(p.role) &&
        ((side !== 'loner' && side !== 'renegade') || (p.alive && !p.ghost)));
    this.s.pending = null;
    this.s.result = {
      side,
      winners: this.s.players.filter(won).map((p) => p.seat),
    };
    this.emit({ type: 'ended', side });
  }

  // Waiting for other players

  /** Moves an attack to its next target. */
  private nextTarget({ queue, twice = false, ...rules }: Attack): void {
    const { s } = this;
    const { attack, card } = rules;
    s.pending = null;
    const rest = [...queue];
    while (!s.result) {
      const target = rest.shift();
      if (target === undefined) {
        const p = playerAt(s, s.turn);
        if (attack === 'barrage' && p.alive) this.openTurn(p, 'borrow');
        return;
      }
      const p = playerAt(s, target);
      if (!p.alive || p.ghost || isImmune(s, p, card)) continue;
      if (attack === 'mass_shot_discard' && wears(s, p, 'prisoner_car')) continue;
      const source = attack === 'train' ? target : rules.source;
      const a = { ...rules, source };
      this.emit({ type: 'attacked', source, target, attack });
      const barrels = Number(has(s, p, 'built_in_barrel')) + Number(wears(s, p, 'barrel'));
      this.face({
        ...a,
        target,
        needed: twice ? 2 : 1,
        queue: rest,
        tries: attack === 'mass_shot_discard' || a.sure || a.bare ? 0 : barrels,
      });
      return;
    }
  }

  /** Barrels are checked before the player has to answer. */
  private face(a: Omit<BarrelCheck, 'kind' | 'id' | 'test'>): void {
    const { s } = this;
    const { attack, source, target, needed, queue, card, damage, sure, bang, bare, back, tries } =
      a;
    if (a.needed <= 0) {
      this.stopped(a);
      this.nextTarget(chain(a));
      return;
    }
    const wait = {
      id: s.nextPendingId++,
      ...{ attack, source, target, needed, queue, card },
      ...(damage !== undefined && { damage }),
      ...(sure && { sure }),
      ...(bang && { bang }),
      ...(bare && { bare }),
      ...(back && { back }),
    };
    s.pending =
      tries > 0 ? { kind: 'check', test: 'barrel', ...wait, tries } : { kind: 'attack', ...wait };
  }

  /** A target got away without losing health. */
  private stopped({ attack, source, card, bang, back }: Stopped): void {
    const p = playerAt(this.s, source);
    if (bang && has(this.s, p, 'draw_when_dodged')) this.drawCards(p, 1);
    const price = card === null ? 0 : (boostOf(this.card(card).effect)?.cost ?? 0);
    if (back && card !== null && tokensOf(this.s, p) >= price) {
      this.unload(p, price);
      this.keep(p, card);
    }
    if (attack === 'shot' && has(this.s, p, 'draw_when_stopped')) this.drawCards(p, 1);
  }

  // Throwing cards away in turn

  private nextToss({ why, source, queue, card, cards }: Toss): void {
    const { s } = this;
    const rest = [...queue];
    for (let target = rest.shift(); target !== undefined; target = rest.shift()) {
      const p = playerAt(s, target);
      if (!p.alive || (target !== source && isImmune(s, p, card))) continue;
      if (why === 'bandidos' && p.ghost) continue;
      if (why === 'sip_along' && p.hp >= p.maxHp) continue;
      if (why === 'full_steam' || (why === 'train_robbery' && p.gear.includes(cards[0] ?? -1))) {
        const id = s.nextPendingId++;
        s.pending = { kind: 'toss', id, target, count: 0, why, source, queue: rest, card, cards };
        return;
      }
      if (why === 'train_robbery') continue;
      if (why === 'tokens_for_card') {
        if (tokensOf(s, p) < PREACH_PRICE) continue;
        const id = s.nextPendingId++;
        s.pending = { kind: 'toss', id, target, count: 0, why, source, queue: rest, card, cards };
        return;
      }
      if (p.hand.length > 0) {
        s.pending = {
          kind: 'toss',
          id: s.nextPendingId++,
          target,
          count: why === 'bandidos' ? Math.min(2, p.hand.length) : 1,
          why,
          source,
          queue: rest,
          card,
          cards,
        };
        return;
      }
      if (why === 'tornado') this.drawCards(p, 2);
      if (why !== 'bandidos') continue;
      s.later.unshift({ do: 'toss', why, source, queue: rest, card, cards });
      this.wound(p, source);
      return;
    }
    if (why !== 'poker') return;
    // With an ace among the cards nobody gets anything.
    if (cards.some((id) => this.card(id).rank === 14) || !playerAt(s, source).alive)
      s.discard.push(...cards);
    else this.nextDraft(cards, [source, source]);
  }

  /** `cards` is null when the player would rather take what comes instead. */
  private toss(p: PlayerState, cards: number[] | null): void {
    const { s } = this;
    const w = s.pending;
    if (w?.kind !== 'toss') throw new RuleError('cannot_answer');
    const { why, source } = w;
    if (cards === null && !OPTIONAL.has(why)) throw new RuleError('cannot_answer');
    if (cards && (cards.length !== w.count || new Set(cards).size !== cards.length))
      throw new RuleError('cannot_answer');
    s.pending = null;
    if (why === 'full_steam') {
      this.terminus(cards ? 2 : 0);
      return;
    }
    if (why === 'train_robbery') {
      const id = must(w.cards[0]);
      if (cards) {
        s.discard.push(id);
        this.emit({ type: 'removed', seat: source, from: p.seat, card: this.leaveGear(p, id) });
      } else this.nextTarget({ attack: 'shot', source, queue: [p.seat], card: w.card, bang: true });
      return;
    }
    const pot = [...w.cards];
    if (cards && why === 'tokens_for_card') {
      this.unload(p, PREACH_PRICE);
      this.drawCards(p, 1);
    } else if (cards) {
      const thrown = cards.map((id) => this.leaveHand(p, id));
      if (why === 'tribute' || why === 'mail_car') {
        playerAt(s, source).hand.push(...cards);
        for (const card of thrown) this.emit({ type: 'gave', seat: p.seat, to: source, card });
      } else {
        (why === 'poker' ? pot : s.discard).push(...cards);
        this.emit({ type: 'discarded', seat: p.seat, cards: thrown });
      }
      if (why === 'tornado') this.drawCards(p, 2);
      if (why === 'card_for_nugget') this.earn(p, 1);
      if (why === 'sip_along') this.heal(p, 1);
    }
    s.later.unshift({ do: 'toss', why, source, queue: w.queue, card: w.card, cards: pot });
    if (cards === null && why === 'bandidos') this.wound(p, source);
  }

  /** 1 health lost to a card that is no attack. A last card can still help. */
  private wound(p: PlayerState, source: number): void {
    if (p.ghost) return;
    p.hp -= 1;
    this.emit({ type: 'hit', seat: p.seat, source, amount: 1 });
    playerAt(this.s, source).drewBlood = true;
    this.earn(playerAt(this.s, source), 1);
    this.collect(p, source);
    if (p.hp > 0) this.afterHit(p, 1, source);
    else this.dying(p, 1, source);
  }

  /** Somebody keeps the player in danger from losing 1 health. */
  private save(p: PlayerState, action: Extract<GameAction, { type: 'save' }>): void {
    const { s } = this;
    const w = s.pending;
    if (!w || w.id !== action.pending) throw new RuleError('out_of_date');
    if (!savesFor(s, p).includes(action.card)) throw new RuleError('cannot_answer');
    const target = playerAt(s, w.target);
    const card = this.leaveHand(p, action.card);
    s.discard.push(card.id);
    this.reacted(p);
    this.emit({ type: 'saved', seat: p.seat, target: target.seat, card });
    let safe = true;
    if (w.kind === 'dying') {
      this.heal(target, 1);
      safe = target.hp > 0;
      this.stillDying(target, w);
    } else {
      const left = w.kind === 'attack' ? (w.damage ?? 1) - 1 : 0;
      if (w.kind === 'attack' && left > 0)
        s.pending = { ...w, id: s.nextPendingId++, damage: left };
      else {
        s.pending = null;
        if (w.kind === 'attack') this.nextTarget(chain(w));
      }
    }
    if (!safe) return;
    if (action.from === 'hand' && target !== p)
      for (let i = 0; i < 2; i++) this.takeRandom(p, target);
    else this.drawCards(p, 2);
  }

  private nextDraft(cards: number[], queue: number[]): void {
    const [target, ...rest] = queue;
    this.s.pending = null;
    if (target === undefined || cards.length === 0) {
      this.s.discard.push(...cards);
      return;
    }
    const only = cards.length === 1 ? cards[0] : undefined;
    if (only !== undefined) this.takeFromDraft(playerAt(this.s, target), only);
    else
      this.s.pending = {
        kind: 'draft',
        id: this.s.nextPendingId++,
        target,
        cards,
        queue: rest,
      };
  }

  private takeFromDraft(p: PlayerState, id: number): void {
    p.hand.push(id);
    this.emit({ type: 'drew', seat: p.seat, cards: [this.card(id)], from: 'draft' });
  }

  /** After an answer that may have put the player whose turn it is out of the game. */
  private resume(): void {
    if (!this.s.result && !playerAt(this.s, this.s.turn).alive) this.nextTurn();
  }

  concede(seat: number): void {
    const p = playerAt(this.s, seat);
    if (this.s.result || !p.alive) throw new RuleError('game_over');
    this.s.pending = null;
    this.eliminate(p, null, true);
    this.resume();
  }

  // Actions

  apply(seat: number, action: GameAction): void {
    const { s } = this;
    const no = (code: RuleErrorCode): never => {
      throw new RuleError(code);
    };
    if (s.result) no('game_over');
    const p = s.players[seat];
    if (!p) throw new RuleError('not_your_turn');
    if (!p.alive) {
      const w = s.pending;
      if (action.type !== 'haunt' && action.type !== 'pass') throw new RuleError('not_your_turn');
      if (w?.id !== action.pending || w.target !== seat) throw new RuleError('out_of_date');
      if (w.kind !== 'haunt') throw new RuleError('cannot_answer');
      if (action.type === 'pass') this.nextGhost(w.queue, w.next);
      else this.haunt(seat, action.seat, action.gift);
      return;
    }

    switch (action.type) {
      case 'mend':
        this.mend(p, action.cards);
        return;
      case 'save':
        this.save(p, action);
        return;
      case 'patch':
        if (!canPatch(s, p)) no('cannot_play');
        this.pay(p, PATCH_PRICE);
        this.mended(p);
        return;
      case 'answer':
      case 'pass':
      case 'check':
      case 'choose':
      case 'strip':
      case 'swap':
      case 'toss':
      case 'pick': {
        const w = s.pending;
        if (w?.id !== action.pending || w.target !== seat) throw new RuleError('out_of_date');
        if (action.type === 'pass' && s.pending?.kind === 'keep') this.unfold(p, null);
        else if (action.type === 'pick') this.pick(p, action.card);
        else if (action.type === 'check') this.check(p);
        else if (action.type === 'choose') this.choose(p, action.seat);
        else if (action.type === 'toss') this.toss(p, action.cards);
        else if (action.type === 'swap') this.swap(p, action.cards);
        else if (action.type === 'strip') this.strip(p, action.pick);
        else if (action.type === 'answer') this.answer(p, action.card, action.boost === 1);
        else this.answer(p, null);
        return;
      }
      default:
    }

    if (s.turn !== seat) no('not_your_turn');
    if (s.pending) no('waiting');
    if (
      s.train?.owes &&
      s.phase === 'play' &&
      action.type !== 'board' &&
      faresFor(s, p).some((f) => !f.blocked)
    )
      no('must_board');
    switch (action.type) {
      case 'draw':
        if (s.phase !== 'draw') no('wrong_phase');
        if (isOn(s, 'peyote')) no('cannot_play');
        this.drawPhase(p, action);
        return;
      case 'play':
        if (s.phase !== 'play') no('wrong_phase');
        this.play(p, action);
        return;
      case 'buy':
        if (s.phase !== 'play') no('wrong_phase');
        this.buy(p, action);
        return;
      case 'sell': {
        if (s.phase !== 'play') no('wrong_phase');
        if (!s.packs.includes('gold-rush') || nuggetsLeft(s) === 0) no('cannot_play');
        if (!p.hand.includes(action.card)) no('not_your_card');
        if (this.card(action.card).effect !== 'heal') no('cannot_play');
        const card = this.leaveHand(p, action.card);
        s.discard.push(card.id);
        this.emit({ type: 'discarded', seat, cards: [card] });
        this.earn(p, 1);
        return;
      }
      case 'crack': {
        if (s.phase !== 'play') no('wrong_phase');
        const owner = s.players[action.seat];
        if (!owner?.alive || owner === p || !owns(owner, action.goods))
          throw new RuleError('bad_target');
        this.pay(p, goods[action.goods].cost + CRACK_FEE);
        owner.goods = owner.goods.filter((g) => g !== action.goods);
        s.market.push(action.goods);
        this.emit({ type: 'cracked', seat, from: owner.seat, goods: action.goods });
        return;
      }
      case 'advance':
        if (s.phase !== 'play') no('wrong_phase');
        if (!s.train || !canAdvance(s, p)) throw new RuleError('cannot_play');
        s.train.moved = true;
        if (!this.advance(seat)) s.train.owes = true;
        return;
      case 'board':
        if (s.phase !== 'play') no('wrong_phase');
        this.board(p, action);
        return;
      case 'use':
        if (s.phase !== 'play') no('wrong_phase');
        this.use(p, action);
        return;
      case 'ability':
        if (s.phase === 'discard') no('wrong_phase');
        this.useAbility(p, action);
        return;
      case 'guess':
        if (s.phase !== 'draw') no('wrong_phase');
        if (!isOn(s, 'peyote')) no('cannot_play');
        this.guess(p, action.red);
        return;
      case 'endTurn':
        if (s.phase !== 'play') no('wrong_phase');
        if (orderedCard(s, p) !== null) no('must_play');
        if (p.hand.length > handLimit(s, p) && !p.ghost) s.phase = 'discard';
        else this.finishTurn(p);
        return;
      case 'discard': {
        if (s.phase !== 'discard') no('wrong_phase');
        const card = this.leaveHand(p, action.card);
        this.load(p, 1);
        const heir = living(s).find((o) => o !== p && has(s, o, 'take_excess'));
        this.emit({ type: 'discarded', seat, cards: [card] });
        if (heir) {
          heir.hand.push(card.id);
          this.emit({ type: 'took', seat: heir.seat, from: seat, card, hidden: false });
        } else (isOn(s, 'abandoned_mine') ? s.deck : s.discard).push(card.id);
        if (p.hand.length <= handLimit(s, p)) this.finishTurn(p);
      }
    }
  }

  private drawPhase(p: PlayerState, action: Extract<GameAction, { type: 'draw' }>): void {
    const { s } = this;
    if (has(s, p, 'choose_two_of_three') && action.from === 'deck' && drawsPerTurn(s, p) === 2) {
      const cards: number[] = [];
      for (let i = 0; i < 3; i++) {
        const id = this.nextDraw();
        if (id !== undefined) cards.push(id);
      }
      if (cards.length === 3) {
        s.pending = { kind: 'keep', id: s.nextPendingId++, target: p.seat, cards };
        return;
      }
      s.deck.push(...cards.reverse());
    }

    let fromDeck = drawsPerTurn(s, p);
    if (action.from === 'discard') {
      const id = has(s, p, 'draw_from_discard') ? s.discard.pop() : undefined;
      if (id === undefined) throw new RuleError('cannot_play');
      p.hand.push(id);
      this.emit({ type: 'drew', seat: p.seat, cards: [this.card(id)], from: 'discard' });
      fromDeck--;
    } else if (action.from === 'player') {
      const from = action.seat === undefined ? undefined : s.players[action.seat];
      if (!has(s, p, 'draw_from_player')) throw new RuleError('cannot_play');
      if (!from?.alive || from.seat === p.seat || from.hand.length === 0)
        throw new RuleError('bad_target');
      this.takeRandom(p, from);
      this.provoke(from, p);
      fromDeck--;
    } else if (action.from === 'gear') {
      const from = action.seat === undefined ? undefined : s.players[action.seat];
      const { card } = action;
      if (!has(s, p, 'draw_from_gear')) throw new RuleError('cannot_play');
      if (!from?.alive || card === undefined || !from.gear.includes(card))
        throw new RuleError('bad_target');
      this.takeOrRemove(p, from, card, 'take');
      fromDeck = 0;
    }
    const second = fromDeck > 0 && drawsPerTurn(s, p) > 1;
    this.drawNormally(p, fromDeck);
    if (second) this.order(p, must(p.hand.at(-1)));

    if (has(s, p, 'reveal_second_draw') && second) {
      const card = this.card(must(p.hand.at(-1)));
      const suit = suitOf(s, card.id);
      const extra = suit === 'H' || suit === 'D';
      this.emit({ type: 'revealed', seat: p.seat, card, extra });
      if (extra) this.drawCards(p, 1);
    }
    this.endDraw(p);
  }

  /** One event makes the second card public, and it has to be played this turn. */
  private order(p: PlayerState, id: number): void {
    if (!isOn(this.s, 'law_of_the_west')) return;
    this.s.mustPlay = id;
    this.emit({ type: 'ordered', seat: p.seat, card: this.card(id) });
  }

  /** Guesses the colour of the top card. A right guess keeps it and allows another. */
  private guess(p: PlayerState, red: boolean): void {
    const { s } = this;
    const id = this.topOfDeck();
    if (id !== undefined) {
      const good = isRed(suitOf(s, id)) === red;
      (good ? p.hand : s.discard).push(id);
      this.emit({ type: 'guessed', seat: p.seat, card: this.card(id), good });
      if (good) return;
    }
    this.endDraw(p);
  }

  private swap(p: PlayerState, cards: number[]): void {
    const { s } = this;
    if (s.pending?.kind !== 'swap') throw new RuleError('cannot_answer');
    if (new Set(cards).size !== cards.length) throw new RuleError('not_your_card');
    const out = cards.map((id) => this.leaveHand(p, id));
    s.pending = null;
    if (out.length === 0) return;
    s.discard.push(...cards);
    this.emit({ type: 'swapped', seat: p.seat, cards: out });
    this.drawCards(p, out.length);
  }

  /** The normal draw is done. */
  private endDraw(p: PlayerState): void {
    const { s } = this;
    const extra = extraDraw(s, p);
    if (extra > 0) this.drawCards(p, extra);
    s.phase = 'play';
    if (has(s, p, 'card_for_nugget') && s.packs.includes('gold-rush'))
      s.later.push({
        do: 'toss',
        why: 'card_for_nugget',
        source: p.seat,
        queue: [p.seat],
        card: null,
        cards: [],
      });
    if (isOn(s, 'ranch') && p.hand.length > 0)
      s.pending = { kind: 'swap', id: s.nextPendingId++, target: p.seat };
  }

  /** Checks a card and its target. Used for hand cards and for gear laid down earlier. */
  private aimed(
    p: PlayerState,
    { card, target: seat, pick }: { card: number; target?: number | undefined; pick?: Pick },
  ): { move: Move; target: PlayerState | undefined } {
    const { s } = this;
    const move = moveFor(s, p, card);
    if (move.blocked) throw new RuleError('cannot_play');
    if (!move.targets) {
      if (seat !== undefined) throw new RuleError('bad_target');
      return { move, target: undefined };
    }
    if (seat === undefined) throw new RuleError('bad_target');
    if (!move.targets.includes(seat))
      throw new RuleError(seat === p.seat ? 'bad_target' : 'out_of_range');
    const target = playerAt(s, seat);
    if (move.loot) {
      const effect = effectOf(s, card);
      const ok =
        pick === 'hand'
          ? target.hand.length && !takesGear(effect)
          : pick !== undefined &&
            target.gear.includes(pick) &&
            canLoot(effect, this.card(pick).effect);
      if (!ok) throw new RuleError('bad_target');
    }
    return { move, target };
  }

  private play(p: PlayerState, action: Extract<GameAction, { type: 'play' }>): void {
    const { s } = this;
    if (!p.hand.includes(action.card)) throw new RuleError('not_your_card');
    const { move, target } = this.aimed(p, action);
    const paid = action.cost;
    if ((paid === undefined) !== (move.cost === 0) || paid === action.card)
      throw new RuleError('cannot_play');
    if (paid !== undefined && !move.from.includes(paid)) throw new RuleError('not_your_card');

    const { boost = 0, also = [] } = action;
    const more = boost + also.length;
    if (more > 0) {
      const offer = move.boost;
      if (!offer || more > offer.max || (offer.seats ? boost : also.length) > 0)
        throw new RuleError('cannot_play');
      const all = [action.target, ...also];
      if (new Set(all).size !== all.length || also.some((seat) => !move.targets?.includes(seat)))
        throw new RuleError('bad_target');
      // Flintlock pays when it comes back, and only then.
      this.lastWeapon = this.weaponOf(p);
      if (effectOf(s, action.card) !== 'flintlock')
        this.unload(p, more * offer.cost, this.weaponId(p));
    }
    const spare = action.spare;
    const { effect } = this.card(action.card);
    if (
      spare !== undefined &&
      (!maySpare(s, p, effect) ||
        spare === seatOrNone(target) ||
        !living(s).some((o) => o.seat === spare))
    )
      throw new RuleError('bad_target');
    s.tower = false;
    s.played++;
    if (paid !== undefined && effect !== 'switch') {
      const extra = this.leaveHand(p, paid);
      s.discard.push(paid);
      this.emit({ type: 'discarded', seat: p.seat, cards: [extra] });
    }
    this.lay(p, this.leaveHand(p, action.card), target, action.pick, paid, { boost, also, spare });
  }

  /** A card leaves a hand to be used: gear is put down, anything else does what it does. */
  private lay(
    p: PlayerState,
    card: Card,
    target: PlayerState | undefined,
    pick: Pick,
    paid?: number,
    more?: More,
  ): void {
    const { s } = this;
    const { effect } = card;
    if (isGear(effect)) {
      const owner = target ?? p;
      if (weaponRange(effect) !== undefined) {
        const old = owner.gear.filter((id) => weaponRange(this.card(id).effect) !== undefined);
        owner.gear = owner.gear.filter((id) => !old.includes(id));
        s.discard.push(...old);
      }
      owner.gear.push(card.id);
      if (isDelayed(effect)) owner.fresh.push(card.id);
      if (isCharged(effect)) s.loads[card.id] = Math.min(LOAD, tokensLeft(s));
      if (effect === 'ghost') {
        owner.alive = true;
        owner.ghost = true;
        owner.bound = true;
        owner.hp = 0;
        this.emit({ type: 'returned', seat: owner.seat, ghost: true });
      }
      this.emit({ type: 'equipped', seat: p.seat, card, target: owner.seat });
      if (isBlue(effect)) this.load(p, 1);
      // Every token is taken, so the card cannot stay.
      if (s.loads[card.id] === 0) this.emptied(owner, card.id);
      const queue = seatsAfter(s, p.seat).filter((seat) =>
        has(s, playerAt(s, seat), 'tokens_for_card'),
      );
      if (this.armed && queue.length > 0 && !isDelayed(effect)) {
        const why = 'tokens_for_card';
        s.later.push({ do: 'toss', why, source: p.seat, queue, card: null, cards: [] });
      }
      return;
    }

    const copied = copiedBy(s, card.id);
    s.discard.push(card.id);
    if (p.seat === s.turn)
      s.echo =
        extraCost(effect) > 0 ||
        effect === 'money_bag' ||
        effect === 'evaded' ||
        effect === 'train_robbery' ||
        effect === 'shot' ||
        effect === 'dodge' ||
        effect === 'fanning'
          ? null
          : card.id;
    this.emit({ type: 'played', seat: p.seat, card, ...(target && { target: target.seat }) });
    this.resolve(p, copied === null ? card : this.card(copied), target, pick, paid, more);
  }

  /** Goods are used at once, or lie in front of a player from now on. */
  private buy(p: PlayerState, action: Extract<GameAction, { type: 'buy' }>): void {
    const { s } = this;
    const offer = offersFor(s, p).find((o) => o.slot === action.slot);
    if (!offer || offer.blocked) throw new RuleError('cannot_play');
    const way = offer.ways.find((w) => w.as === (action.as ?? null));
    if (!way) throw new RuleError('cannot_play');
    if (way.targets ? !way.targets.includes(action.target ?? -1) : action.target !== undefined)
      throw new RuleError('bad_target');
    const target = action.target === undefined ? p : playerAt(s, action.target);
    const { pick } = action;
    if (way.loot && !(pick === 'hand' ? target.hand.length > 0 : target.gear.includes(pick ?? -1)))
      throw new RuleError('bad_target');

    const { goods: effect, price, slot } = offer;
    this.pay(p, price);
    if (slot < ON_OFFER) {
      if (has(s, p, 'cheaper_goods')) s.used.cheaper_goods = 1;
      const [next] = s.market.splice(ON_OFFER, 1);
      s.market.splice(slot, 1, ...(next ? [next] : []));
    } else s.bargain = null;
    this.emit({ type: 'bought', seat: p.seat, goods: effect, target: action.target ?? null });
    if (goods[effect].stays) {
      target.goods.push(effect);
      return;
    }
    s.market.push(effect);
    if (target.role === 'sheriff' && target !== p && effect !== 'shot_glass') p.sheriffAttacks++;
    switch (effect) {
      case 'shot_glass':
        this.heal(target, 1);
        return;
      case 'rhum': {
        const cards = [1, 2, 3, 4]
          .map(() => this.topOfDeck())
          .filter((id) => id !== undefined)
          .map((id) => this.card(id));
        s.discard.push(...cards.map((c) => c.id));
        this.emit({ type: 'fate', seat: p.seat, test: 'rhum', cards, good: true });
        this.heal(p, new Set(cards.map((c) => suitOf(s, c.id))).size);
        return;
      }
      case 'union_pacific':
        this.drawCards(p, 4);
        return;
      case 'gold_rush':
        this.heal(p, p.maxHp - p.hp);
        this.startTurn(p.seat, true);
        return;
      default:
    }
    switch (way.as) {
      case 'heal':
        this.heal(p, 1);
        return;
      case 'shot':
        p.shotsFired++;
        this.nextTarget({ attack: 'shot', source: p.seat, queue: [target.seat], card: null });
        return;
      case 'duel':
        this.challenge(p, target, null);
        return;
      case 'shared_draft':
        this.openDraft(p);
        return;
      default:
        this.trick(p, target, must(way.as), must(pick));
    }
  }

  private challenge(p: PlayerState, { seat }: PlayerState, card: number | null): void {
    const { s } = this;
    this.emit({ type: 'attacked', source: p.seat, target: seat, attack: 'duel' });
    const id = s.nextPendingId++;
    s.pending = {
      kind: 'duel',
      id,
      source: p.seat,
      target: seat,
      other: p.seat,
      card,
      opening: true,
    };
  }

  /** One card for everybody, face up. */
  private openDraft(p: PlayerState, spare?: number): void {
    const seats = [...(p.alive ? [p.seat] : []), ...seatsAfter(this.s, p.seat)].filter(
      (seat) => seat !== spare,
    );
    const cards = seats.map(() => this.topOfDeck()).filter((id) => id !== undefined);
    this.emit({ type: 'draft', cards: cards.map((id) => this.card(id)) });
    this.nextDraft(cards, seats);
  }

  /** Somebody drank a Beer. */
  private poured(): void {
    for (const o of living(this.s)) if (has(this.s, o, 'draw_on_beer')) this.drawCards(o, 1);
  }

  /** Uses up gear that was laid down on an earlier turn. */
  private use(p: PlayerState, action: Extract<GameAction, { type: 'use' }>): void {
    if (!p.gear.includes(action.card)) throw new RuleError('not_your_card');
    const { target } = this.aimed(p, action);
    const card = this.card(action.card);
    this.s.tower = false;
    if (isCharged(card.effect)) {
      this.s.played++;
      this.emit({ type: 'played', seat: p.seat, card, ...(target && { target: target.seat }) });
      this.unload(p, chargeCost(card.effect), card.id);
      this.discharge(p, card.effect, target, action.pick);
      return;
    }
    p.gear = p.gear.filter((id) => id !== card.id);
    this.s.played++;
    this.s.discard.push(card.id);
    this.emit({ type: 'played', seat: p.seat, card, ...(target && { target: target.seat }) });
    this.resolve(p, card, target, action.pick);
  }

  /** What loaded gear does each time it is used. */
  private discharge(
    p: PlayerState,
    effect: CardEffect,
    target: PlayerState | undefined,
    pick: Pick,
  ): void {
    const { s } = this;
    switch (effect) {
      case 'ace_up_sleeve':
        this.drawCards(p, 1);
        return;
      case 'bandolier':
        s.extraShots++;
        return;
      case 'beer_keg':
        this.heal(p, 1);
        return;
      case 'bell_tower':
        s.tower = true;
        return;
      case 'lock_pick':
        this.takeOrRemove(p, must(target), 'hand', 'take');
        return;
      case 'whip':
        this.trick(p, must(target), effect, must(pick));
        return;
      default:
        throw new Error(`No use for ${effect}`);
    }
  }

  /** What a card does once it is on the discard pile. */
  private resolve(
    p: PlayerState,
    card: Card,
    target: PlayerState | undefined,
    pick: Pick,
    paid?: number,
    { boost, also, spare }: More = { boost: 0, also: [] },
  ): void {
    const { s } = this;
    const { effect } = card;
    /** Everybody else in turn, without the one who is left out. */
    const rest = seatsAfter(s, p.seat).filter((seat) => seat !== spare);
    if (
      (target?.role === 'sheriff' &&
        effect !== 'tequila' &&
        effect !== 'ghost' &&
        effect !== 'fanning') ||
      HITS_ALL.has(effect) ||
      also.some((seat) => playerAt(s, seat).role === 'sheriff')
    )
      p.sheriffAttacks++;
    if (drawsOne(effect)) this.drawCards(p, 1);
    const shoot = (seat: number) => {
      p.shotsFired++;
      this.nextTarget({ attack: 'shot', source: p.seat, queue: [seat], card: card.id });
    };
    if (shotRange(effect) !== undefined) {
      if (boost > 0 || also.length > 0) {
        p.shotsFired++;
        this.nextTarget({
          attack: 'shot',
          source: p.seat,
          queue: [must(target).seat, ...also],
          card: card.id,
          back: boost > 0,
        });
        return;
      }
      if (effect === 'knife_revolver') {
        p.shotsFired++;
        const queue = [must(target).seat];
        this.nextTarget({ attack: 'shot', source: p.seat, queue, card: card.id, back: true });
        return;
      }
      shoot(must(target).seat);
      return;
    }
    switch (effect) {
      // A dodge only gets here for the character who may play it as a shot.
      case 'shot':
      case 'dodge':
        s.shotsThisTurn++;
        this.bang(p, must(target), card.id, boost > 0 ? this.loaded(p) : {});
        if (boost > 0 && this.weaponOf(p) === 'thunderer') this.keep(p, card.id);
        return;
      case 'aim':
        s.shotsThisTurn++;
        this.bang(p, must(target), must(paid), { damage: 2 });
        return;
      case 'fanning': {
        s.shotsThisTurn++;
        const { seat } = must(target);
        const seats = living(s)
          .filter((o) => o !== p && o.seat !== seat && !o.ghost && distance(s, seat, o.seat) === 1)
          .map((o) => o.seat);
        const shot = { do: 'shoot', source: p.seat, card: card.id } as const;
        p.shotsFired++;
        s.later.push({ ...shot, target: seat });
        const [only] = seats;
        if (only !== undefined && seats.length === 1) s.later.push({ ...shot, target: only });
        if (seats.length > 1) {
          const id = s.nextPendingId++;
          s.pending = { kind: 'choose', id, target: p.seat, seats, why: 'fanning' };
        }
        return;
      }
      case 'arrow':
        this.nextTarget({
          attack: 'mass_shot_discard',
          source: p.seat,
          queue: [must(target).seat, ...also],
          card: card.id,
        });
        return;
      case 'little_nip':
        this.heal(p, 1 + boost);
        return;
      case 'caravan':
        this.drawCards(p, 2 + boost);
        return;
      case 'reloading':
        this.load(p, 3);
        return;
      case 'rust':
        for (const seat of rest) this.tap(playerAt(s, seat), p);
        return;
      case 'scout':
        this.trick(p, must(target), effect, must(pick));
        if (boost > 0) this.drawCards(p, 1);
        return;
      case 'bandidos':
      case 'poker': {
        const queue = rest;
        this.nextToss({ why: effect, source: p.seat, queue, card: card.id, cards: [] });
        return;
      }
      case 'tornado': {
        const queue = [p.seat, ...rest];
        this.nextToss({ why: effect, source: p.seat, queue, card: card.id, cards: [] });
        return;
      }
      case 'howitzer':
        this.shootAll(p, 'mass_shot', card.id);
        return;
      case 'mass_shot':
      case 'mass_shot_discard':
        this.nextTarget({ attack: effect, source: p.seat, queue: rest, card: card.id });
        return;
      case 'most_wanted': {
        const all = rest.map((seat) => playerAt(s, seat)).filter((o) => !o.ghost);
        const most = Math.max(...all.map((o) => o.hp));
        const queue = all.filter((o) => o.hp === most).map((o) => o.seat);
        this.nextTarget({ attack: 'mass_shot', source: p.seat, queue, card: card.id });
        return;
      }
      case 'cactus':
        this.heal(p, p.hp === 1 ? 2 : 1);
        return;
      case 'next_stop':
        this.drawCards(p, 1);
        this.advance(p.seat);
        return;
      case 'full_steam':
        this.nextToss({ why: effect, source: p.seat, queue: [p.seat], card: card.id, cards: [] });
        return;
      case 'water_tower':
        must(s.train).free = true;
        return;
      case 'switch':
        this.trade(p, must(target), must(paid), Number(must(pick)));
        return;
      case 'train_robbery': {
        s.shotsThisTurn++;
        p.shotsFired++;
        const { seat, gear } = must(target);
        for (const id of gear)
          s.later.push({
            do: 'toss',
            why: effect,
            source: p.seat,
            queue: [seat],
            card: card.id,
            cards: [id],
          });
        return;
      }
      case 'baggage_car':
        if (target && target !== p) shoot(target.seat);
        else {
          this.heal(p, healPower(s, p));
          this.poured();
          this.cheers(p);
        }
        return;
      case 'cattle_truck': {
        this.tidy();
        const cards = s.discard.splice(-3).reverse();
        if (cards.length > 0) this.nextDraft(cards, [p.seat]);
        return;
      }
      case 'circus_wagon':
        this.nextToss({ why: effect, source: p.seat, queue: rest, card: null, cards: [] });
        return;
      case 'coal_hopper':
        this.trick(p, must(target), effect, must(pick));
        this.drawCards(p, 1);
        return;
      case 'express_car': {
        const old = p.hand.map((id) => this.card(id));
        s.discard.push(...p.hand);
        p.hand = [];
        if (old.length > 0) this.emit({ type: 'discarded', seat: p.seat, cards: old });
        this.startTurn(p.seat, true);
        return;
      }
      case 'lounge_car': {
        const train = must(s.train);
        // One is theirs and one goes to the other player. The one that only does harm is not theirs.
        let [own, other] = [train.yard.shift(), train.yard.shift()];
        const harms = (id: number | undefined) =>
          id !== undefined && isBurden(this.card(id).effect);
        if (harms(own)) [own, other] = [other, own];
        if (own !== undefined) this.hitch(p, own, p, null);
        if (other !== undefined) {
          const to = must(target);
          if (this.card(other).effect === 'ghost_car' && to.role === modeOf(s).leader)
            train.yard.push(other);
          else this.hitch(p, other, to, null);
        }
        return;
      }
      case 'mail_car':
        this.drawCards(p, 3);
        this.nextToss({
          why: effect,
          source: must(target).seat,
          queue: [p.seat],
          card: null,
          cards: [],
        });
        return;
      case 'passenger_car':
        this.trick(p, must(target), effect, must(pick));
        return;
      case 'duel':
        this.challenge(p, must(target), card.id);
        return;
      case 'heal':
        this.heal(p, healPower(s, p));
        this.poured();
        this.cheers(p);
        return;
      case 'last_call':
      case 'canteen':
        this.heal(p, 1);
        return;
      case 'whisky':
        this.heal(p, 2);
        return;
      case 'tequila':
        this.heal(must(target), 1);
        return;
      case 'mass_heal':
        for (const o of living(s)) if (o.seat !== spare) this.heal(o, 1);
        return;
      case 'draw_two':
        this.drawCards(p, 2);
        this.nextShow(p);
        return;
      case 'draw_three':
        this.drawCards(p, 3);
        this.nextShow(p);
        return;
      case 'pony_express':
        this.drawCards(p, 3);
        return;
      case 'shared_draft': {
        this.openDraft(p, spare);
        return;
      }
      case 'steal_near':
      case 'rag_time':
      case 'force_discard': {
        const victim = must(target);
        // Everybody with a hand is asked, so nobody can tell who could have answered.
        if ((hasEscapes(s) && victim.hand.length > 0) || canCallOff(s, victim, effect))
          s.pending = {
            kind: 'attack',
            id: s.nextPendingId++,
            attack: 'trick',
            source: p.seat,
            target: victim.seat,
            needed: 1,
            queue: [],
            card: card.id,
            pick: must(pick),
          };
        else this.trick(p, victim, effect, must(pick));
        return;
      }
      case 'conestoga':
      case 'can_can':
        this.trick(p, must(target), effect, must(pick));
        return;
      case 'brawl':
        this.nextStrip(p.seat, rest, card.id);
        return;
      default:
        throw new Error(`No rule for ${effect}`);
    }
  }

  /** One token moves from one player to another, if there is one. */
  private tap(from: PlayerState, to: PlayerState): void {
    if (tokensOf(this.s, from) === 0) return;
    this.unload(from, 1);
    this.load(to, 1);
  }

  private weaponId(p: PlayerState): number | undefined {
    return p.gear.find((g) => weaponRange(this.card(g).effect) !== undefined);
  }
  private weaponOf(p: PlayerState): CardEffect | undefined {
    const id = this.weaponId(p);
    return id === undefined ? this.lastWeapon : this.card(id).effect;
  }
  /** A weapon can pay with its last token and still do its work. */
  private lastWeapon: CardEffect | undefined;

  /** What a token makes of a shot with this weapon. */
  private loaded(p: PlayerState): Force {
    return this.weaponOf(p) === 'big_fifty'
      ? { bare: true }
      : this.weaponOf(p) === 'thunderer'
        ? {}
        : { sure: true };
  }

  private trick(
    p: PlayerState,
    from: PlayerState,
    effect: CardEffect,
    pick: number | 'hand',
  ): void {
    // The cards may be gone by now, spent on something else.
    if (pick === 'hand' ? from.hand.length > 0 : from.gear.includes(pick))
      this.takeOrRemove(p, from, pick, must(lootKind(effect)));
  }

  /** Somebody played a dodge. One character may shoot at them for it. */
  private dodged({ seat: victim }: PlayerState): void {
    const { s } = this;
    for (const seat of seatsAfter(s, victim))
      if (seat !== s.turn && has(s, playerAt(s, seat), 'punish_dodge'))
        s.later.push({ do: 'strike', seat, victim });
  }

  /** A dodge and the card that goes with it send a BANG! on. It counts as a shot of `p` from now on. */
  private bounce(p: PlayerState, id: number, w: Extract<Pending, { kind: 'attack' }>): void {
    const { s } = this;
    const { dodge, seats } = must(bounceFor(s, p));
    this.discardAnswer(p, dodge);
    const card = this.leaveHand(p, id);
    s.discard.push(id);
    this.reacted(p);
    this.emit({ type: 'played', seat: p.seat, card });
    s.pending = null;
    this.stopped(w);
    this.dodged(p);
    const { damage } = w;
    const shot = {
      do: 'shoot',
      source: p.seat,
      card: w.card,
      bang: true,
      ...(damage !== undefined && { damage }),
    } as const;
    const target = must(seats[0]);
    if (seats.length === 1) s.later.unshift({ ...shot, target });
    else
      s.pending = {
        kind: 'choose',
        id: s.nextPendingId++,
        target: p.seat,
        seats,
        why: 'ricochet_shot',
        shot: { ...shot, target },
      };
  }

  /** A shot with a real shot card, or with one that is played like it. */
  private bang(p: PlayerState, target: PlayerState, card: number | null, force: Force = {}): void {
    const { s } = this;
    p.shotsFired++;
    const sure =
      has(s, p, 'sure_shot') && !this.testFate(p, 'sure_shot', (c) => suitOf(s, c.id) !== 'S');
    const desperate = has(s, p, 'cornered') && p.hp === 2;
    const close = wears(s, p, 'sawed_off') && distance(s, p.seat, target.seat) === 1;
    this.nextTarget({
      attack: 'shot',
      source: p.seat,
      queue: [target.seat],
      card,
      twice: !desperate && (close || has(s, p, 'double_dodge_needed')),
      bang: true,
      sure,
      ...(desperate && { damage: 2 }),
      ...force,
    });
  }

  private shootAll(p: PlayerState, attack: AttackKind, card: number): void {
    this.nextTarget({ attack, source: p.seat, queue: seatsAfter(this.s, p.seat), card });
  }

  /** One character may join in when somebody else drinks. */
  private cheers(p: PlayerState): void {
    const { s } = this;
    const queue = seatsAfter(s, p.seat).filter((seat) => has(s, playerAt(s, seat), 'sip_along'));
    if (queue.length > 0)
      s.later.push({ do: 'toss', why: 'sip_along', source: p.seat, queue, card: null, cards: [] });
  }

  /** One character shoots at whoever takes or removes a card of theirs. */
  private provoke(owner: PlayerState, by: PlayerState): void {
    if (owner !== by && wears(this.s, owner, 'refund'))
      this.s.later.push({ do: 'draw', seat: owner.seat });
    if (owner !== by && has(this.s, owner, 'shoot_takers'))
      this.s.later.push({ do: 'shoot', source: owner.seat, target: by.seat, card: null });
  }

  /** Asks what the next player loses. Without a real choice it happens at once. */
  private nextStrip(chooser: number, queue: number[], card: number): void {
    const { s } = this;
    s.pending = null;
    const rest = [...queue];
    for (let seat = rest.shift(); seat !== undefined; seat = rest.shift()) {
      const victim = playerAt(s, seat);
      if (isImmune(s, victim, card)) continue;
      if (victim.gear.length > 0) {
        s.pending = {
          kind: 'strip',
          id: s.nextPendingId++,
          target: chooser,
          victim: seat,
          queue: rest,
          card,
        };
        return;
      }
      if (victim.hand.length > 0) this.takeOrRemove(playerAt(s, chooser), victim, 'hand', 'remove');
    }
  }

  private strip(p: PlayerState, pick: number | 'hand'): void {
    const { s } = this;
    const w = s.pending;
    if (w?.kind !== 'strip') throw new RuleError('cannot_answer');
    if (w.card === null && (pick === 'hand' || !isBlue(this.card(pick).effect)))
      throw new RuleError('bad_target');
    const victim = playerAt(s, w.victim);
    if (pick === 'hand' ? victim.hand.length === 0 : !victim.gear.includes(pick))
      throw new RuleError('bad_target');
    this.takeOrRemove(p, victim, pick, 'remove');
    if (w.card !== null) {
      this.nextStrip(p.seat, w.queue, w.card);
      return;
    }
    this.nextDalton(w.queue);
    if (!s.pending) this.openTurn(playerAt(s, s.turn), 'event');
  }

  private choose(p: PlayerState, seat: number): void {
    const { s } = this;
    const w = s.pending;
    if (w?.kind !== 'choose' || !w.seats.includes(seat)) throw new RuleError('cannot_answer');
    s.pending = null;
    if (w.why === 'fanning') {
      const shot = must(s.later.at(-1));
      if (shot.do === 'shoot') s.later.push({ ...shot, target: seat });
      return;
    }
    if (w.why === 'pass_shot' || w.why === 'ricochet_shot') {
      s.later.unshift({ ...w.shot, target: seat });
      return;
    }
    if (w.why === 'dorothy_rage') {
      this.forced(p, playerAt(s, w.victim), w.card, seat);
      return;
    }
    const { character } = playerAt(s, seat);
    p.borrowed = [character];
    this.emit({ type: 'borrowed', seat: p.seat, from: seat, ability: character });
    this.openTurn(p, 'night');
  }

  /** Somebody has to play a card that `chooser` named, against whom they say. */
  private forced(chooser: PlayerState, p: PlayerState, id: number, seat?: number): void {
    const { s } = this;
    const target = seat === undefined ? undefined : playerAt(s, seat);
    const { shotsThisTurn } = s;
    const { sheriffAttacks } = p;
    const loot = lootKind(this.card(id).effect) !== null && target;
    this.lay(
      p,
      this.leaveHand(p, id),
      target,
      loot ? (loot.hand.length > 0 ? 'hand' : loot.gear[0]) : undefined,
    );
    // It says nothing about the side of the player who had no choice.
    if (p.sheriffAttacks > sheriffAttacks) chooser.sheriffAttacks++;
    p.sheriffAttacks = sheriffAttacks;
    s.shotsThisTurn = shotsThisTurn;
  }

  private rage(p: PlayerState, victim: PlayerState, name: CardEffect): void {
    const { s } = this;
    const id = victim.hand.find((c) => this.card(c).effect === name);
    const move = id === undefined ? null : moveFor(s, victim, id);
    const seats = move?.targets;
    if (
      id === undefined ||
      !move ||
      move.cost > 0 ||
      (move.blocked !== null && move.blocked !== 'shot_limit') ||
      seats?.length === 0
    ) {
      this.emit({
        type: 'showed',
        seat: victim.seat,
        cards: victim.hand.map((c) => this.card(c)),
      });
      return;
    }
    if (!seats || seats.length === 1) this.forced(p, victim, id, seats?.[0]);
    else
      s.pending = {
        kind: 'choose',
        id: s.nextPendingId++,
        target: p.seat,
        seats,
        why: 'dorothy_rage',
        victim: victim.seat,
        card: id,
      };
  }

  private useAbility(p: PlayerState, action: Extract<GameAction, { type: 'ability' }>): void {
    const { s } = this;
    const { ability, cards: ids } = action;
    const power = powersFor(s, p).find((o) => o.ability === ability);
    if (!power || power.blocked) throw new RuleError('cannot_play');
    if (ids.length !== power.cards || new Set(ids).size !== ids.length)
      throw new RuleError('cannot_play');
    if (!ids.every((id) => power.from.includes(id))) throw new RuleError('not_your_card');
    if (power.targets ? !power.targets.includes(action.target ?? -1) : action.target !== undefined)
      throw new RuleError('bad_target');
    const { pick } = action;
    if ((ability === 'dorothy_rage') !== (action.name !== undefined))
      throw new RuleError('cannot_play');
    if (power.loot) {
      const from = playerAt(s, action.target ?? -1);
      const ok =
        pick === 'hand'
          ? ability === 'repeat_card' && from.hand.length > 0
          : from.gear.includes(pick ?? -1);
      if (!ok) throw new RuleError('bad_target');
    }

    s.used[ability] = (s.used[ability] ?? 0) + 1;
    if (ability === 'swap_hand') {
      this.emit({ type: 'ability', seat: p.seat, ability, cards: [] });
      const other = playerAt(s, must(action.target));
      const card = this.leaveHand(p, must(ids[0]));
      for (let i = 0; i < 2; i++) this.takeRandom(p, other);
      other.hand.push(card.id);
      this.emit({ type: 'gave', seat: p.seat, to: other.seat, card });
      this.provoke(other, p);
      return;
    }
    this.pay(p, power.price);
    this.unload(p, power.tokens);
    if (action.target !== undefined) s.tower = false;
    const cards = ids.map((id) => this.leaveHand(p, id));
    s.discard.push(...ids);
    this.emit({ type: 'ability', seat: p.seat, ability, cards });
    switch (ability) {
      case 'pay_shot': {
        const target = playerAt(s, must(action.target));
        if (target.role === 'sheriff') p.sheriffAttacks++;
        this.bang(p, target, null);
        return;
      }
      case 'double_advance':
        this.advance(p.seat);
        return;
      case 'card_for_tokens':
        this.load(p, 2);
        return;
      case 'take_token':
        this.tap(playerAt(s, must(action.target)), p);
        return;
      case 'four_tokens': {
        const id = must(payers(s, p).at(-1));
        p.tokens--;
        s.loads[id] = (s.loads[id] ?? 0) + 1;
        return;
      }
      case 'buy_card':
      case 'gold_pan':
      case 'quickdraw_holster':
        this.drawCards(p, 1);
        return;
      case 'water_canteen': {
        const card = this.dropGear(p, 'water_canteen');
        s.discard.push(card.id);
        this.emit({ type: 'spent', seat: p.seat, card });
        this.heal(p, 1);
        return;
      }
      case 'buy_top': {
        const [found] = s.market.splice(ON_OFFER, 1);
        s.bargain = must(found);
        this.emit({ type: 'found', seat: p.seat, goods: s.bargain });
        return;
      }
      case 'buy_shot': {
        const target = playerAt(s, must(action.target));
        if (target.role === 'sheriff') p.sheriffAttacks++;
        this.bang(p, target, null);
        return;
      }
      case 'two_faces':
        this.learn(p);
        return;
      case 'dorothy_rage':
        this.rage(p, playerAt(s, must(action.target)), must(action.name));
        return;
      case 'lady_rose': {
        const other = playerAt(s, must(action.target));
        const [a, b] = [s.order.indexOf(p.seat), s.order.indexOf(other.seat)];
        s.order[a] = other.seat;
        s.order[b] = p.seat;
        other.skips = 'next';
        this.emit({ type: 'moved', seat: p.seat, other: other.seat });
        return;
      }
      case 'repeat_card': {
        const card = this.card(must(s.echo));
        s.echo = null;
        const target = action.target === undefined ? undefined : playerAt(s, action.target);
        this.resolve(p, card, target, pick);
        return;
      }
      case 'bleed_to_draw':
        p.hp -= 1;
        this.emit({ type: 'hit', seat: p.seat, source: null, amount: 1 });
        this.afterHit(p, 1, null);
        this.drawCards(p, 2);
        return;
      case 'gear_for_cards':
        this.drawCards(p, 2);
        return;
      case 'two_for_shot': {
        const target = playerAt(s, must(action.target));
        if (target.role === 'sheriff') p.sheriffAttacks++;
        p.shotsFired++;
        // Diamonds alone do nothing to a player they cannot touch.
        const card = ids.find((id) => !isImmune(s, target, id)) ?? must(ids[0]);
        this.nextTarget({ attack: 'shot', source: p.seat, queue: [target.seat], card });
        return;
      }
      case 'showdown':
      case 'lemat':
      case 'clubs_shoot': {
        const target = playerAt(s, must(action.target));
        if (target.role === 'sheriff') p.sheriffAttacks++;
        if (ability !== 'clubs_shoot') s.shotsThisTurn++;
        this.bang(p, target, must(ids[0]));
        return;
      }
      case 'shot_hits_all':
        p.sheriffAttacks++;
        this.shootAll(p, 'mass_shot', must(ids[0]));
        return;
      case 'shoot_for_cards': {
        const target = playerAt(s, must(action.target));
        if (target.role === 'sheriff') p.sheriffAttacks++;
        p.shotsFired++;
        s.marked.push(target.seat);
        const queue = [target.seat];
        this.nextTarget({ attack: 'shot', source: p.seat, queue, card: null, bang: true });
        return;
      }
      case 'blood_brothers':
        p.hp -= 1;
        this.emit({ type: 'hit', seat: p.seat, source: null, amount: 1 });
        this.afterHit(p, 1, null);
        this.heal(playerAt(s, must(action.target)), 1);
        return;
      case 'hard_liquor':
        this.heal(p, 1);
        s.phase = 'play';
        return;
      case 'sniper': {
        const target = playerAt(s, must(action.target));
        if (target.role === 'sheriff') p.sheriffAttacks++;
        p.shotsFired++;
        s.shotsThisTurn++;
        const queue = [target.seat];
        const card = must(ids[0]);
        this.nextTarget({ attack: 'shot', source: p.seat, queue, card, twice: true, bang: true });
        return;
      }
      case 'ricochet': {
        const target = playerAt(s, must(action.target));
        if (target.role === 'sheriff') p.sheriffAttacks++;
        this.emit({ type: 'attacked', source: p.seat, target: target.seat, attack: 'ricochet' });
        s.pending = {
          kind: 'attack',
          id: s.nextPendingId++,
          attack: 'ricochet',
          source: p.seat,
          target: target.seat,
          needed: 1,
          queue: [],
          card: must(ids[0]),
          gear: must(typeof pick === 'number' ? pick : undefined),
        };
        return;
      }
      default:
        throw new Error(`No rule for ${ability}`);
    }
  }

  private takeOrRemove(
    p: PlayerState,
    from: PlayerState,
    pick: number | 'hand',
    how: 'take' | 'remove',
  ): void {
    this.provoke(from, p);
    if (pick === 'hand' && how === 'take') {
      this.takeRandom(p, from);
      return;
    }
    let id: number;
    if (pick === 'hand') {
      id = must(from.hand[Math.floor(this.random() * from.hand.length)]);
      this.leaveHand(from, id);
    } else {
      id = pick;
      from.gear = from.gear.filter((g) => g !== id);
    }
    const card = this.card(id);
    if (how === 'take') {
      p.hand.push(id);
      this.emit({ type: 'took', seat: p.seat, from: from.seat, card, hidden: false });
    } else {
      this.s.discard.push(id);
      this.emit({ type: 'removed', seat: p.seat, from: from.seat, card });
    }
  }

  private pick(p: PlayerState, id: number): void {
    const { s } = this;
    const w = s.pending;
    if (w?.kind === 'keep' && w.why === 'map') {
      this.unfold(p, id);
      return;
    }
    if ((w?.kind !== 'draft' && w?.kind !== 'keep') || !w.cards.includes(id))
      throw new RuleError('cannot_answer');
    const others = w.cards.filter((c) => c !== id);
    if (w.kind === 'draft') {
      this.takeFromDraft(p, id);
      this.nextDraft(others, w.queue);
      return;
    }
    // The picked card goes back on top of the deck.
    s.pending = null;
    s.deck.push(id);
    p.hand.push(...others);
    this.emit({
      type: 'drew',
      seat: p.seat,
      cards: others.map((c) => this.card(c)),
      from: 'deck',
    });
    this.order(p, must(others[1]));
    this.endDraw(p);
  }

  /** The map shows the next two cards. One of them may be thrown away. */
  private unfold(p: PlayerState, id: number | null): void {
    const { s } = this;
    const w = s.pending;
    if (w?.kind !== 'keep' || w.why !== 'map') throw new RuleError('cannot_answer');
    if (id !== null && !w.cards.includes(id)) throw new RuleError('cannot_answer');
    s.pending = null;
    s.deck.push(...w.cards.filter((c) => c !== id).reverse());
    if (id !== null) {
      s.discard.push(id);
      this.emit({ type: 'discarded', seat: p.seat, cards: [this.card(id)] });
    }
    this.openTurn(p, 'tribute');
  }

  /** Answers an attack, a duel or a last hit. `id` is null when the player lets it happen. */
  private answer(p: PlayerState, id: number | null, boost = false): void {
    const { s } = this;
    const w = s.pending;
    if (w?.kind === 'swap' && id === null) {
      s.pending = null;
      return;
    }
    if (
      w?.kind !== 'attack' &&
      w?.kind !== 'duel' &&
      w?.kind !== 'dying' &&
      w?.kind !== 'roulette' &&
      w?.kind !== 'strike' &&
      w?.kind !== 'toss'
    )
      throw new RuleError('cannot_answer');
    if (id !== null && !answersFor(s, p).includes(id)) throw new RuleError('cannot_answer');
    const heals = id !== null && healsHit(s, p, id);
    if (boost && (id === null || this.card(id).effect !== 'duck' || !boostFor(s, p, id)))
      throw new RuleError('cannot_answer');

    if (w.kind === 'dying') {
      if (id === null) {
        s.pending = null;
        this.eliminate(p, w.source === p.seat ? null : w.source);
        this.resume();
        const turn = playerAt(s, s.turn);
        if (!s.result && !this.s.pending && (p !== turn || p.alive) && turn.alive)
          this.openTurn(turn, w.next);
        return;
      }
      const card = this.leaveHand(p, id);
      s.discard.push(id);
      this.emit({ type: 'answered', seat: p.seat, card, safe: false });
      this.reacted(p);
      this.heal(p, healPower(s, p));
      this.poured();
      this.stillDying(p, w);
      return;
    }

    if (w.kind === 'toss') {
      if (id === null) this.toss(p, null);
      else {
        this.discardAnswer(p, id);
        s.pending = null;
        s.later.unshift({ ...w, do: 'toss' });
      }
      return;
    }

    if (w.kind === 'roulette') {
      this.roulette(p, id);
      return;
    }

    if (w.kind === 'strike') {
      s.pending = null;
      if (id === null) return;
      const victim = playerAt(s, w.victim);
      const card = this.leaveHand(p, id);
      s.discard.push(id);
      p.struck = true;
      this.reacted(p);
      if (victim.role === 'sheriff') p.sheriffAttacks++;
      this.emit({ type: 'played', seat: p.seat, card, target: victim.seat });
      this.bang(p, victim, id);
      return;
    }

    if (id === null && w.kind === 'attack' && w.gear !== undefined) {
      s.pending = null;
      if (p.gear.includes(w.gear)) this.takeOrRemove(playerAt(s, w.source), p, w.gear, 'remove');
      return;
    }

    if (id === null && w.kind === 'attack' && w.attack === 'trick') {
      s.pending = null;
      const { effect } = this.card(must(w.card));
      this.trick(playerAt(s, w.source), p, effect, must(w.pick));
      return;
    }

    if (id === null || heals) {
      s.pending = null;
      const shot = w.kind === 'attack' && w.attack === 'shot';
      const bounty = shot && w.bang === true && wears(s, p, 'bounty');
      this.hurt(p, w.source, id, w.kind === 'attack' ? w.damage : 1);
      const source = playerAt(s, w.source);
      if (!s.result && source.alive) {
        if (bounty) this.drawCards(source, 1);
        if (shot && p.alive && wears(s, source, 'shotgun')) {
          const queue = [p.seat];
          const { seat } = source;
          s.later.push({ do: 'toss', why: 'shotgun', source: seat, queue, card: null, cards: [] });
        }
      }
      if (w.kind === 'attack' && !s.result && !dyingNow(s)) this.nextTarget(chain(w));
      this.resume();
      return;
    }

    const onward = passTargets(s, p);
    const { effect: thrown } = this.card(id);
    const worn = p.gear.includes(id);
    if (thrown === 'ricochet_shot' && w.kind === 'attack' && bounceFor(s, p)) {
      this.bounce(p, id, w);
      return;
    }
    // Called off, or the vest took the last bullet of a duel. Nobody is hurt.
    if (
      alarmsFor(s, p).includes(id) ||
      (worn && w.kind === 'duel' && thrown === 'bulletproof_vest')
    ) {
      s.pending = null;
      this.emit({ type: 'answered', seat: p.seat, card: this.spend(p, id), safe: true });
      return;
    }
    // Own gear in the way of a shot, by way of a railcar.
    const shield =
      worn &&
      (w.kind !== 'attack' ||
        !stopsShot(thrown) ||
        p.fresh.includes(id) ||
        tokensOf(s, p) < chargeCost(thrown));
    if (
      shield &&
      !(
        w.kind === 'attack' &&
        wears(s, p, 'caboose') &&
        thrown !== 'caboose' &&
        w.attack !== 'mass_shot_discard'
      )
    )
      s.used.sleeper_car = 1;
    const passed =
      !worn && w.kind === 'attack' && onward.length > 0 && !countsAs(s, p, thrown, 'dodge');
    const card = this.spend(p, id, shield);
    if (passed) {
      this.emit({ type: 'answered', seat: p.seat, card, safe: true });
      s.pending = null;
      const { source, card: bullet } = w;
      const shot = { do: 'shoot', source, card: bullet, bang: true, passed: true } as const;
      const [only] = onward;
      if (only !== undefined && onward.length === 1) s.later.unshift({ ...shot, target: only });
      else
        s.pending = {
          kind: 'choose',
          id: s.nextPendingId++,
          target: p.seat,
          seats: onward,
          why: 'pass_shot',
          shot: { ...shot, target: p.seat },
        };
      return;
    }
    if (boost) {
      this.unload(p, must(boostOf(card.effect)).cost);
      this.keep(p, id);
    }
    const next = s.nextPendingId++;
    if (w.kind === 'duel' && !shield && !countsAs(s, p, card.effect, 'shot')) {
      // The challenge itself was dodged.
      this.emit({ type: 'answered', seat: p.seat, card, safe: true });
      s.pending = null;
      return;
    }
    if (w.kind === 'duel') {
      this.emit({ type: 'answered', seat: p.seat, card, safe: true });
      s.pending = { ...w, id: next, target: w.other, other: p.seat, opening: false };
      return;
    }
    const needed = w.needed - 1;
    this.emit({ type: 'answered', seat: p.seat, card, safe: needed === 0 });
    if (!worn && w.attack !== 'mass_shot_discard' && (w.attack !== 'trick' || thrown === 'dodge'))
      this.dodged(p);
    // Only as a dodge. Another card that one character throws in the way does nothing else.
    if (stopsShot(card.effect) && drawsOne(card.effect)) this.drawCards(p, 1);
    if (card.effect === 'backfire' && w.source !== p.seat)
      s.later.push({ do: 'shoot', source: p.seat, target: w.source, card: card.id });
    if (needed > 0) s.pending = { ...w, id: next, needed };
    else {
      this.stopped(w);
      if (card.effect === 'evaded' && w.card !== null) this.keep(p, w.card);
      this.nextTarget(chain(w));
    }
  }

  /** Uses up a card to answer, from the hand or from the table. Loaded gear pays instead, unless `whole`. */
  private spend(p: PlayerState, id: number, whole = false): Card {
    const card = this.card(id);
    if (!p.gear.includes(id)) {
      this.leaveHand(p, id);
      this.reacted(p);
    } else if (isCharged(card.effect) && !whole) {
      this.unload(p, chargeCost(card.effect), id);
      return card;
    } else p.gear = p.gear.filter((g) => g !== id);
    this.s.discard.push(id);
    return card;
  }

  /** Throws away a hand card that keeps the player out of something. */
  private discardAnswer(p: PlayerState, id: number): void {
    const card = this.leaveHand(p, id);
    this.s.discard.push(id);
    this.reacted(p);
    this.emit({ type: 'answered', seat: p.seat, card, safe: true });
  }

  private roulette(p: PlayerState, id: number | null): void {
    const { s } = this;
    if (id === null) {
      s.pending = null;
      if (!this.loseHealth(p, 2, 'event')) this.openTurn(playerAt(s, s.turn), 'event');
      return;
    }
    const card = this.spend(p, id);
    this.emit({ type: 'answered', seat: p.seat, card, safe: true });
    const target = must(seatsAfter(s, p.seat)[0]);
    s.pending = { kind: 'roulette', id: s.nextPendingId++, target };
  }

  /** A new wait after each card, so the timer starts again. */
  private stillDying(p: PlayerState, w: Extract<Pending, { kind: 'dying' }>): void {
    const { s } = this;
    if (p.hp <= 0) {
      s.pending = { ...w, id: s.nextPendingId++ };
      return;
    }
    s.pending = null;
    this.afterHit(p, w.lost, w.source);
    this.openTurn(playerAt(s, s.turn), w.next);
  }

  private mend(p: PlayerState, [a, b]: [number, number]): void {
    const { s } = this;
    if (!canMend(s, p) || a === b) throw new RuleError('cannot_play');
    const cards = [this.leaveHand(p, a), this.leaveHand(p, b)];
    s.discard.push(a, b);
    this.emit({ type: 'mended', seat: p.seat, cards });
    this.mended(p);
  }

  /** 1 health at any time, maybe the one that keeps the player in. */
  private mended(p: PlayerState): void {
    const { s } = this;
    this.heal(p, 1);
    if (s.pending?.kind === 'dying' && s.pending.target === p.seat) this.stillDying(p, s.pending);
    else if (
      !s.pending &&
      s.phase === 'discard' &&
      s.turn === p.seat &&
      p.hand.length <= handLimit(s, p)
    )
      this.finishTurn(p);
  }
}
