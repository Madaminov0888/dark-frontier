import {
  drawsOne,
  isDelayed,
  DUEL_PLAYERS,
  fitsDuel,
  isGear,
  shotRange,
  stopsShot,
  weaponRange,
  type Card,
  type CardEffect,
  type CharacterEffect,
  type GameRules,
} from '../content/effects';
import { eventFitsDuel, type EventDeck, type EventEffect } from '../content/events';
import { isDark, modeOf, modes } from '../modes';
import { SIDES } from '../modes/mode';
import { RuleError, type GameAction, type RuleErrorCode } from './actions';
import type { GameEvent } from './events';
import {
  answersFor,
  canMend,
  drawsPerTurn,
  extraDraw,
  handLimit,
  has,
  hasGear,
  hauntable,
  healPower,
  healsHit,
  isImmune,
  isOn,
  isRed,
  orderedCard,
  moveFor,
  type Move,
  powersFor,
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
  type GameState,
  type Pending,
  type PlayerState,
  type Random,
  type Side,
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
    };
  });
  const leader = players.find((p) => p.role === (mode.leader ?? null)) ?? mode.starter?.(players);
  const first = leader?.seat ?? opener ?? Math.floor(random() * playerCount);
  const state: GameState = {
    contentId: rules.contentId,
    contentVersion: rules.contentVersion,
    mode: mode.id,
    packs: [...rules.packs],
    cards,
    players,
    deck: shuffle(
      cards.map(({ id }) => id),
      random,
    ),
    discard: [],
    turn: first,
    first,
    round: 1,
    phase: 'draw',
    shotsThisTurn: 0,
    used: {},
    events: stackEvents(rules.events ?? [], duel, random),
    event: null,
    eventRound: 0,
    fallen: [],
    returned: false,
    encore: false,
    mustPlay: null,
    pending: null,
    nextPendingId: 1,
    result: null,
  };
  for (const p of players) {
    const dealt = Math.min(p.hp, mode.handCap(p.role));
    p.hand = state.deck.splice(-(dealt + (duel && p.seat !== first ? 1 : 0)));
  }
  const run = new Run(state, random);
  run.emit({ type: 'started' });
  run.startTurn(first);
  return run.finish();
}

/** With more than one deck, 12 cards of all of them count, and one of the final cards. */
const MIXED_EVENTS = 12;
function stackEvents(decks: readonly EventDeck[], duel: boolean, random: Random): EventEffect[] {
  if (decks.length === 0) return [];
  const cards = decks.flatMap((d) => d.cards).filter((e) => !duel || eventFitsDuel(e));
  const last = must(decks[Math.floor(random() * decks.length)]).last;
  const count = decks.length > 1 ? MIXED_EVENTS : cards.length;
  return [...shuffle(cards, random).slice(0, count), last];
}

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

type Fate = Extract<GameEvent, { type: 'fate' }>['test'];
type BarrelCheck = Extract<Pending, { test: 'barrel' }>;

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

  finish(): Step {
    const { s } = this;
    if (!s.result)
      for (const p of living(s)) {
        // Cards for a reaction come once it is over, so they cannot help with the same shot.
        if (p.owed > 0 && !this.isReacting(p)) {
          this.drawCards(p, p.owed);
          p.owed = 0;
        }
        if (!s.pending && has(s, p, 'draw_when_empty') && p.hand.length === 0) this.drawCards(p, 1);
      }
    return { state: s, events: this.events };
  }

  private isReacting({ seat }: PlayerState): boolean {
    const w = this.s.pending;
    return (
      ((w?.kind === 'attack' || w?.kind === 'roulette') && w.target === seat) ||
      (w?.kind === 'duel' && (w.target === seat || w.other === seat))
    );
  }

  // Cards

  private card(id: number): Card {
    return cardOf(this.s, id);
  }

  private topOfDeck(): number | undefined {
    const { s } = this;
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

  private testFate(p: PlayerState, test: Fate, isGood: (card: Card) => boolean): boolean {
    const { s } = this;
    const cards: Card[] = [];
    for (let i = 0; i < (has(s, p, 'double_fate') ? 2 : 1); i++) {
      const id = this.topOfDeck();
      if (id === undefined) break;
      s.discard.push(id);
      cards.push(this.card(id));
    }
    // With two cards the player chooses, and the helpful one is always the better choice.
    const good = cards.some(isGood);
    this.emit({ type: 'fate', seat: p.seat, test, cards, good });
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
    for (const o of s.players) o.fresh = [];
    p.haunted = false;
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
    p.ghost = !isOn(s, 'dead_man');
    this.emit({ type: 'returned', seat: p.seat, ghost: p.ghost });
    if (p.ghost) return;
    s.returned = true;
    p.hp = Math.min(2, p.maxHp);
    this.drawCards(p, 2);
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
      if (!playerAt(s, seat).gear.some((id) => !isDelayed(this.card(id).effect))) continue;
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
      } else if (step === 'event') {
        if (p.ghost) continue;
        if (isOn(s, 'high_noon') && this.loseHealth(p, 1, 'borrow')) return;
        if (isOn(s, 'fistful_of_cards') && p.hand.length > 0) {
          this.nextTarget(
            'barrage',
            p.seat,
            p.hand.map(() => p.seat),
            null,
          );
          return;
        }
      } else if (step === 'borrow') {
        if (p.character !== 'copy_character' || isOn(s, 'hangover')) continue;
        const seats = living(s)
          .filter((o) => o !== p)
          .map((o) => o.seat);
        s.pending = { kind: 'choose', id: s.nextPendingId++, target: p.seat, seats };
        return;
      } else if (step === 'night') {
        const bitten = isDark(s) && !p.drewBlood;
        p.drewBlood = false;
        if (!bitten) continue;
        this.emit({ type: 'night', seat: p.seat });
        if (this.loseHealth(p, 1, 'dynamite')) return;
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
      s.pending = { kind: 'dying', id: s.nextPendingId++, target: p.seat, lost, next };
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
      case 'vendetta':
        if (this.testFate(p, 'vendetta', (c) => suitOf(s, c.id) === 'H'))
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
      if (this.loseHealth(p, 3, 'jail')) return;
    }
    this.openTurn(p, 'jail');
  }

  private checkJail(p: PlayerState): void {
    const { s } = this;
    const free = this.testFate(p, 'jail', (c) => suitOf(s, c.id) === 'H');
    s.discard.push(this.dropGear(p, 'jail').id);
    if (free) return;
    this.emit({ type: 'skipped', seat: p.seat });
    this.nextTurn();
  }

  /** Ghosts sitting between this player and the next one move first. */
  private nextTurn(): void {
    const { s } = this;
    let next = this.leftOf(s.turn);
    const ghosts: number[] = [];
    while (!this.takesTurn(next)) {
      if (modeOf(s).ghosts) ghosts.push(next);
      next = this.leftOf(next);
    }
    // The turn is over, even though the next one has not started.
    s.phase = 'draw';
    this.nextGhost(ghosts, next);
  }

  /** The seat whose turn comes after this one. One event turns the order round. */
  private leftOf(seat: number): number {
    const n = this.s.players.length;
    return (seat + (isOn(this.s, 'gold_fever') ? n - 1 : 1)) % n;
  }

  private takesTurn(seat: number): boolean {
    const { s } = this;
    if (playerAt(s, seat).alive || isOn(s, 'ghost_town')) return true;
    return isOn(s, 'dead_man') && !s.returned && s.fallen[0] === seat;
  }

  /** The player is done, unless an event gives them another turn. */
  private finishTurn(p: PlayerState): void {
    const { s } = this;
    if (p.ghost) {
      s.discard.push(...p.hand, ...p.gear);
      p.hand = [];
      p.gear = [];
      p.alive = false;
      p.ghost = false;
    } else if (isOn(s, 'vendetta') && !s.encore) {
      s.phase = 'draw';
      s.pending = { kind: 'check', id: s.nextPendingId++, target: p.seat, test: 'vendetta' };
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
    if (has(s, p, 'steal_from_attacker') && source !== null && source !== p.seat)
      for (let i = 0; i < amount; i++) this.takeRandom(p, playerAt(s, source));
  }

  private heal(p: PlayerState, amount: number): void {
    if (p.ghost) return;
    const gained = Math.min(amount, p.maxHp - p.hp);
    p.hp += gained;
    if (gained > 0) this.emit({ type: 'healed', seat: p.seat, amount: gained });
  }

  /** One point of damage from another player's card, or from a duel the player started and lost. */
  private hurt(p: PlayerState, source: number, savedBy: number | null): void {
    if (p.ghost) return;
    p.hp -= 1;
    this.emit({ type: 'hit', seat: p.seat, source, amount: 1 });
    if (source !== p.seat) playerAt(this.s, source).drewBlood = true;
    if (savedBy !== null) {
      const card = this.leaveHand(p, savedBy);
      this.s.discard.push(savedBy);
      this.emit({ type: 'answered', seat: p.seat, card, safe: false });
      this.reacted(p);
      this.heal(p, healPower(this.s, p));
    }
    if (p.hp > 0) this.afterHit(p, 1, source);
    // Nobody is rewarded when a player falls to their own duel.
    else this.eliminate(p, source === p.seat ? null : source);
  }

  /** One character draws a card for every card they use from their hand on somebody else's turn. */
  private reacted(p: PlayerState): void {
    if (p.seat !== this.s.turn && has(this.s, p, 'draw_off_turn')) p.owed++;
  }

  private eliminate(p: PlayerState, killer: number | null): void {
    const { s } = this;
    p.alive = false;
    p.hp = 0;
    if (!s.fallen.includes(p.seat)) s.fallen.push(p.seat);
    this.emit({ type: 'out', seat: p.seat, role: p.role, killer });

    const left = [...p.hand, ...p.gear];
    p.hand = [];
    p.gear = [];
    p.owed = 0;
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
    const side = mode.winner(s, p, by);
    for (const o of back) o.alive = true;
    if (side) {
      this.end(side);
      return;
    }
    for (const o of living(s)) {
      if (has(s, o, 'heal_when_out')) this.heal(o, 2);
      if (has(s, o, 'draw_when_out')) this.drawCards(o, 2);
    }
    const { draws, penalty } = mode.payout(s, p, by);
    for (const { seat, count } of draws) this.drawCards(playerAt(s, seat), count, 'reward');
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
      SIDES[side].includes(p.role) &&
      ((side !== 'loner' && side !== 'renegade') || (p.alive && !p.ghost));
    this.s.pending = null;
    this.s.result = {
      side,
      winners: this.s.players.filter(won).map((p) => p.seat),
    };
    this.emit({ type: 'ended', side });
  }

  // Waiting for other players

  /** Moves an attack to its next target. */
  private nextTarget(
    attack: AttackKind,
    source: number,
    queue: number[],
    card: number | null,
    twice = false,
  ): void {
    const { s } = this;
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
      if (!p.alive || isImmune(s, p, card)) continue;
      this.emit({ type: 'attacked', source, target, attack });
      const barrels = Number(has(s, p, 'built_in_barrel')) + Number(wears(s, p, 'barrel'));
      this.face({
        attack,
        source,
        target,
        needed: twice ? 2 : 1,
        queue: rest,
        card,
        tries: attack === 'mass_shot_discard' ? 0 : barrels,
      });
      return;
    }
  }

  /** Barrels are checked before the player has to answer. */
  private face(a: Omit<BarrelCheck, 'kind' | 'id' | 'test'>): void {
    const { s } = this;
    const { attack, source, target, needed, queue, card, tries } = a;
    if (needed <= 0) {
      this.stopped(attack, source);
      this.nextTarget(attack, source, queue, card);
      return;
    }
    const wait = { id: s.nextPendingId++, attack, source, target, needed, queue, card };
    s.pending =
      tries > 0 ? { kind: 'check', test: 'barrel', ...wait, tries } : { kind: 'attack', ...wait };
  }

  /** A target got away without losing health. */
  private stopped(attack: AttackKind, source: number): void {
    const p = playerAt(this.s, source);
    if (attack === 'shot' && has(this.s, p, 'draw_when_stopped')) this.drawCards(p, 1);
  }

  private nextDraft(cards: number[], queue: number[]): void {
    const [target, ...rest] = queue;
    this.s.pending = null;
    if (target === undefined) {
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
    this.eliminate(p, null);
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
      case 'answer':
      case 'pass':
      case 'check':
      case 'choose':
      case 'strip':
      case 'swap':
      case 'pick': {
        const w = s.pending;
        if (w?.id !== action.pending || w.target !== seat) throw new RuleError('out_of_date');
        if (action.type === 'pick') this.pick(p, action.card);
        else if (action.type === 'check') this.check(p);
        else if (action.type === 'choose') this.choose(p, action.seat);
        else if (action.type === 'swap') this.swap(p, action.cards);
        else if (action.type === 'strip') this.strip(p, action.pick);
        else this.answer(p, action.type === 'answer' ? action.card : null);
        return;
      }
      default:
    }

    if (s.turn !== seat) no('not_your_turn');
    if (s.pending) no('waiting');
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
        (isOn(s, 'abandoned_mine') ? s.deck : s.discard).push(card.id);
        this.emit({ type: 'discarded', seat, cards: [card] });
        if (p.hand.length <= handLimit(s, p)) this.finishTurn(p);
      }
    }
  }

  private drawPhase(p: PlayerState, action: Extract<GameAction, { type: 'draw' }>): void {
    const { s } = this;
    if (has(s, p, 'choose_two_of_three') && action.from === 'deck' && !isOn(s, 'thirst')) {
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
      const ok = pick === 'hand' ? target.hand.length : target.gear.includes(pick ?? -1);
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
    if (paid !== undefined && !p.hand.includes(paid)) throw new RuleError('not_your_card');

    const card = this.leaveHand(p, action.card);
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
      this.emit({ type: 'equipped', seat: p.seat, card, target: owner.seat });
      return;
    }

    if (paid !== undefined) {
      const extra = this.leaveHand(p, paid);
      s.discard.push(paid);
      this.emit({ type: 'discarded', seat: p.seat, cards: [extra] });
    }
    s.discard.push(card.id);
    this.emit({ type: 'played', seat: p.seat, card, ...(target && { target: target.seat }) });
    this.resolve(p, card, target, action.pick);
  }

  /** Uses up gear that was laid down on an earlier turn. */
  private use(p: PlayerState, action: Extract<GameAction, { type: 'use' }>): void {
    if (!p.gear.includes(action.card)) throw new RuleError('not_your_card');
    const { target } = this.aimed(p, action);
    const card = this.card(action.card);
    p.gear = p.gear.filter((id) => id !== card.id);
    this.s.discard.push(card.id);
    this.emit({ type: 'played', seat: p.seat, card, ...(target && { target: target.seat }) });
    this.resolve(p, card, target, action.pick);
  }

  /** What a card does once it is on the discard pile. */
  private resolve(p: PlayerState, card: Card, target: PlayerState | undefined, pick: Pick): void {
    const { s } = this;
    const { effect } = card;
    if ((target?.role === 'sheriff' && effect !== 'tequila') || HITS_ALL.has(effect))
      p.sheriffAttacks++;
    if (drawsOne(effect)) this.drawCards(p, 1);
    const shoot = (seat: number, twice = false) => {
      p.shotsFired++;
      this.nextTarget('shot', p.seat, [seat], card.id, twice);
    };
    if (shotRange(effect) !== undefined) {
      shoot(must(target).seat);
      return;
    }
    switch (effect) {
      // A dodge only gets here for the character who may play it as a shot.
      case 'shot':
      case 'dodge':
        s.shotsThisTurn++;
        shoot(must(target).seat, has(s, p, 'double_dodge_needed'));
        return;
      case 'howitzer':
        this.nextTarget('mass_shot', p.seat, seatsAfter(s, p.seat), card.id);
        return;
      case 'mass_shot':
      case 'mass_shot_discard':
        this.nextTarget(effect, p.seat, seatsAfter(s, p.seat), card.id);
        return;
      case 'duel': {
        const { seat } = must(target);
        this.emit({ type: 'attacked', source: p.seat, target: seat, attack: 'duel' });
        s.pending = {
          kind: 'duel',
          id: s.nextPendingId++,
          source: p.seat,
          target: seat,
          other: p.seat,
        };
        return;
      }
      case 'heal':
        this.heal(p, healPower(s, p));
        return;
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
        for (const o of living(s)) this.heal(o, 1);
        return;
      case 'draw_two':
        this.drawCards(p, 2);
        return;
      case 'draw_three':
      case 'pony_express':
        this.drawCards(p, 3);
        return;
      case 'shared_draft': {
        const seats = [p.seat, ...seatsAfter(s, p.seat)];
        const cards = seats.map(() => this.topOfDeck()).filter((id) => id !== undefined);
        this.emit({ type: 'draft', cards: cards.map((id) => this.card(id)) });
        this.nextDraft(cards, seats);
        return;
      }
      case 'steal_near':
      case 'rag_time':
      case 'conestoga':
        this.takeOrRemove(p, must(target), must(pick), 'take');
        return;
      case 'force_discard':
      case 'can_can':
        this.takeOrRemove(p, must(target), must(pick), 'remove');
        return;
      case 'brawl':
        this.nextStrip(p.seat, seatsAfter(s, p.seat), card.id);
        return;
      default:
        throw new Error(`No rule for ${effect}`);
    }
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
    if (w.card === null && (pick === 'hand' || isDelayed(this.card(pick).effect)))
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
    const { character } = playerAt(s, seat);
    p.borrowed = [character];
    this.emit({ type: 'borrowed', seat: p.seat, from: seat, ability: character });
    this.openTurn(p, 'night');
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
    if (power.loot && !playerAt(s, action.target ?? -1).gear.includes(pick ?? -1))
      throw new RuleError('bad_target');

    s.used[ability] = (s.used[ability] ?? 0) + 1;
    const cards = ids.map((id) => this.leaveHand(p, id));
    s.discard.push(...ids);
    this.emit({ type: 'ability', seat: p.seat, ability, cards });
    switch (ability) {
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
        this.nextTarget('shot', p.seat, [target.seat], card);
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
        this.nextTarget('shot', p.seat, [target.seat], must(ids[0]), true);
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
          gear: must(pick),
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

  /** Answers an attack, a duel or a last hit. `id` is null when the player lets it happen. */
  private answer(p: PlayerState, id: number | null): void {
    const { s } = this;
    const w = s.pending;
    if (w?.kind === 'swap' && id === null) {
      s.pending = null;
      return;
    }
    if (w?.kind !== 'attack' && w?.kind !== 'duel' && w?.kind !== 'dying' && w?.kind !== 'roulette')
      throw new RuleError('cannot_answer');
    if (id !== null && !answersFor(s, p).includes(id)) throw new RuleError('cannot_answer');
    const heals = id !== null && healsHit(s, p, id);

    if (w.kind === 'dying') {
      if (id === null) {
        s.pending = null;
        this.eliminate(p, null);
        this.resume();
        const turn = playerAt(s, s.turn);
        if (!s.result && !this.s.pending && p !== turn && turn.alive) this.openTurn(turn, w.next);
        return;
      }
      const card = this.leaveHand(p, id);
      s.discard.push(id);
      this.emit({ type: 'answered', seat: p.seat, card, safe: false });
      this.reacted(p);
      this.heal(p, healPower(s, p));
      this.stillDying(p, w.lost, w.next);
      return;
    }

    if (w.kind === 'roulette') {
      this.roulette(p, id);
      return;
    }

    if (id === null && w.kind === 'attack' && w.gear !== undefined) {
      s.pending = null;
      if (p.gear.includes(w.gear)) this.takeOrRemove(playerAt(s, w.source), p, w.gear, 'remove');
      return;
    }

    if (id === null || heals) {
      s.pending = null;
      this.hurt(p, w.source, id);
      if (w.kind === 'attack' && !s.result) this.nextTarget(w.attack, w.source, w.queue, w.card);
      this.resume();
      return;
    }

    const worn = p.gear.includes(id);
    const card = worn ? this.card(id) : this.leaveHand(p, id);
    if (worn) p.gear = p.gear.filter((g) => g !== id);
    else this.reacted(p);
    s.discard.push(id);
    const next = s.nextPendingId++;
    if (w.kind === 'duel') {
      this.emit({ type: 'answered', seat: p.seat, card, safe: true });
      s.pending = { ...w, id: next, target: w.other, other: p.seat };
      return;
    }
    const needed = w.needed - 1;
    this.emit({ type: 'answered', seat: p.seat, card, safe: needed === 0 });
    // Only as a dodge. Another card that one character throws in the way does nothing else.
    if (stopsShot(card.effect) && drawsOne(card.effect)) this.drawCards(p, 1);
    if (needed > 0) s.pending = { ...w, id: next, needed };
    else {
      this.stopped(w.attack, w.source);
      this.nextTarget(w.attack, w.source, w.queue, w.card);
    }
  }

  private roulette(p: PlayerState, id: number | null): void {
    const { s } = this;
    if (id === null) {
      s.pending = null;
      if (!this.loseHealth(p, 2, 'event')) this.openTurn(playerAt(s, s.turn), 'event');
      return;
    }
    const worn = p.gear.includes(id);
    const card = worn ? this.card(id) : this.leaveHand(p, id);
    if (worn) p.gear = p.gear.filter((g) => g !== id);
    else this.reacted(p);
    s.discard.push(id);
    this.emit({ type: 'answered', seat: p.seat, card, safe: true });
    const target = must(seatsAfter(s, p.seat)[0]);
    s.pending = { kind: 'roulette', id: s.nextPendingId++, target };
  }

  /** A new wait after each card, so the timer starts again. */
  private stillDying(p: PlayerState, lost: number, next: TurnStep | null): void {
    const { s } = this;
    if (p.hp <= 0) {
      s.pending = { kind: 'dying', id: s.nextPendingId++, target: p.seat, lost, next };
      return;
    }
    s.pending = null;
    this.afterHit(p, lost, null);
    this.openTurn(playerAt(s, s.turn), next);
  }

  private mend(p: PlayerState, [a, b]: [number, number]): void {
    const { s } = this;
    if (!canMend(s, p) || a === b) throw new RuleError('cannot_play');
    const cards = [this.leaveHand(p, a), this.leaveHand(p, b)];
    s.discard.push(a, b);
    this.emit({ type: 'mended', seat: p.seat, cards });
    this.heal(p, 1);
    if (s.pending?.kind === 'dying' && s.pending.target === p.seat)
      this.stillDying(p, s.pending.lost, s.pending.next);
    else if (
      !s.pending &&
      s.phase === 'discard' &&
      s.turn === p.seat &&
      p.hand.length <= handLimit(s, p)
    )
      this.finishTurn(p);
  }
}
