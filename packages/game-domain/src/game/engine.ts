import {
  DUEL_PLAYERS,
  fitsDuel,
  isGear,
  weaponRange,
  type Card,
  type CardEffect,
  type CharacterEffect,
  type GameRules,
} from '../content/effects';
import { isDark, modeOf, modes } from '../modes';
import { SIDES } from '../modes/mode';
import { RuleError, type GameAction, type RuleErrorCode } from './actions';
import type { GameEvent } from './events';
import { answersFor, canMend, hasGear, hauntable, moveFor } from './rules';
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
      alive: true,
      sheriffAttacks: 0,
      shotsFired: 0,
      drewBlood: false,
      haunted: false,
    };
  });
  const leader = players.find((p) => p.role === mode.leader);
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
    pending: null,
    nextPendingId: 1,
    result: null,
  };
  for (const p of players) p.hand = state.deck.splice(-(p.hp + (duel && p.seat !== first ? 1 : 0)));
  const run = new Run(state, random);
  run.emit({ type: 'started' });
  run.startTurn(first);
  return run.finish();
}

/** Applies one player's action. Throws `RuleError` and leaves `state` alone when it is illegal. */
export function applyAction(
  state: GameState,
  seat: number,
  action: GameAction,
  random: Random,
): Step {
  const run = new Run(structuredClone(state), random);
  run.apply(seat, action);
  return run.finish();
}

/** Puts a player out who gives up. In a duel that decides it. */
export function concede(state: GameState, seat: number, random: Random): Step {
  const run = new Run(structuredClone(state), random);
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
    if (!s.result && !s.pending)
      for (const p of living(s))
        if (p.character === 'draw_when_empty' && p.hand.length === 0) this.drawCards(p, 1);
    return { state: s, events: this.events };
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
    const cards: Card[] = [];
    for (let i = 0; i < (p.character === 'double_fate' ? 2 : 1); i++) {
      const id = this.topOfDeck();
      if (id === undefined) break;
      this.s.discard.push(id);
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

  startTurn(seat: number): void {
    const { s } = this;
    const p = playerAt(s, seat);
    s.turn = seat;
    s.phase = 'draw';
    s.shotsThisTurn = 0;
    p.haunted = false;
    this.emit({ type: 'turn', seat });
    this.openTurn(p, TURN_STEPS[0]);
  }

  /** Everything that can happen before the player draws. A wait carries on with the step after it. */
  private openTurn(p: PlayerState, from: TurnStep | null): void {
    const { s } = this;
    if (from === null) return;
    for (const step of TURN_STEPS.slice(TURN_STEPS.indexOf(from))) {
      if (step === 'night') {
        const bitten = isDark(s) && !p.drewBlood;
        p.drewBlood = false;
        if (!bitten) continue;
        this.emit({ type: 'night', seat: p.seat });
        if (this.loseHealth(p, 1, 'dynamite')) return;
      } else if (hasGear(s, p, step)) {
        s.pending = { kind: 'check', id: s.nextPendingId++, target: p.seat, test: step };
        return;
      }
    }
  }

  /** Health lost to nobody's card. Returns whether the turn now waits for a last card. */
  private loseHealth(p: PlayerState, lost: number, next: TurnStep | null): boolean {
    const { s } = this;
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
      case 'barrel': {
        const stopped = this.testFate(p, 'barrel', (c) => c.suit === 'H');
        this.face({ ...w, needed: w.needed - Number(stopped), tries: w.tries - 1 });
      }
    }
  }

  private checkDynamite(p: PlayerState): void {
    const { s } = this;
    const safe = this.testFate(p, 'dynamite', (c) => !(c.suit === 'S' && c.rank <= 9));
    const card = this.dropGear(p, 'dynamite');
    if (safe) {
      const to = must(seatsAfter(s, p.seat)[0]);
      playerAt(s, to).gear.push(card.id);
      this.emit({ type: 'dynamitePassed', from: p.seat, to, card });
    } else {
      s.discard.push(card.id);
      if (this.loseHealth(p, 3, 'jail')) return;
    }
    this.openTurn(p, 'jail');
  }

  private checkJail(p: PlayerState): void {
    const free = this.testFate(p, 'jail', (c) => c.suit === 'H');
    this.s.discard.push(this.dropGear(p, 'jail').id);
    if (free) return;
    this.emit({ type: 'skipped', seat: p.seat });
    this.nextTurn();
  }

  /** Ghosts sitting between this player and the next one move first. */
  private nextTurn(): void {
    const { s } = this;
    const next = must(seatsAfter(s, s.turn)[0]);
    const ghosts: number[] = [];
    if (modeOf(s).ghosts)
      for (let seat = this.leftOf(s.turn); seat !== next; seat = this.leftOf(seat))
        ghosts.push(seat);
    // The turn is over, even though the next one has not started.
    s.phase = 'draw';
    this.nextGhost(ghosts, next);
  }

  private leftOf(seat: number): number {
    return (seat + 1) % this.s.players.length;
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
    if (p.character === 'draw_on_damage') this.drawCards(p, amount);
    if (p.character === 'steal_from_attacker' && source !== null && source !== p.seat)
      for (let i = 0; i < amount; i++) this.takeRandom(p, playerAt(this.s, source));
  }

  private heal(p: PlayerState, amount: number): void {
    const gained = Math.min(amount, p.maxHp - p.hp);
    p.hp += gained;
    if (gained > 0) this.emit({ type: 'healed', seat: p.seat, amount: gained });
  }

  /** One point of damage from another player's card, or from a duel the player started and lost. */
  private hurt(p: PlayerState, source: number, savedBy: number | null): void {
    p.hp -= 1;
    this.emit({ type: 'hit', seat: p.seat, source, amount: 1 });
    if (source !== p.seat) playerAt(this.s, source).drewBlood = true;
    if (savedBy !== null) {
      const card = this.leaveHand(p, savedBy);
      this.s.discard.push(savedBy);
      this.emit({ type: 'answered', seat: p.seat, card, safe: false });
      this.heal(p, 1);
    }
    if (p.hp > 0) this.afterHit(p, 1, source);
    // Nobody is rewarded when a player falls to their own duel.
    else this.eliminate(p, source === p.seat ? null : source);
  }

  private eliminate(p: PlayerState, killer: number | null): void {
    const { s } = this;
    p.alive = false;
    p.hp = 0;
    this.emit({ type: 'out', seat: p.seat, role: p.role, killer });

    const left = [...p.hand, ...p.gear];
    p.hand = [];
    p.gear = [];
    const heir = living(s).find((o) => o.character === 'inherit_cards');
    if (heir) {
      heir.hand.push(...left);
      if (left.length)
        this.emit({ type: 'inherited', seat: heir.seat, from: p.seat, count: left.length });
    } else {
      s.discard.push(...left);
    }

    const mode = modeOf(s);
    const side = mode.winner(s);
    if (side) {
      this.end(side);
      return;
    }
    const { draws, penalty } = mode.payout(s, p, killer === null ? null : playerAt(s, killer));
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
    // The last loner wins alone. Every other side wins together, with its players who are out.
    const won = (p: PlayerState) => SIDES[side].includes(p.role) && (side !== 'loner' || p.alive);
    this.s.pending = null;
    this.s.result = {
      side,
      winners: this.s.players.filter(won).map((p) => p.seat),
    };
    this.emit({ type: 'ended', side });
  }

  // Waiting for other players

  /** Moves an attack to its next target. */
  private nextTarget(attack: AttackKind, source: number, queue: number[]): void {
    const { s } = this;
    s.pending = null;
    const rest = [...queue];
    while (!s.result) {
      const target = rest.shift();
      if (target === undefined) return;
      const p = playerAt(s, target);
      if (!p.alive) continue;
      this.emit({ type: 'attacked', source, target, attack });
      const twice = attack === 'shot' && playerAt(s, source).character === 'double_dodge_needed';
      const barrels = Number(p.character === 'built_in_barrel') + Number(hasGear(s, p, 'barrel'));
      this.face({
        attack,
        source,
        target,
        needed: twice ? 2 : 1,
        queue: rest,
        tries: attack === 'mass_shot_discard' ? 0 : barrels,
      });
      return;
    }
  }

  /** Barrels are checked before the player has to answer. */
  private face(a: Omit<BarrelCheck, 'kind' | 'id' | 'test'>): void {
    const { s } = this;
    const { attack, source, target, needed, queue, tries } = a;
    if (needed <= 0) {
      this.nextTarget(attack, source, queue);
      return;
    }
    const wait = { id: s.nextPendingId++, attack, source, target, needed, queue };
    s.pending =
      tries > 0 ? { kind: 'check', test: 'barrel', ...wait, tries } : { kind: 'attack', ...wait };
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
      case 'pick': {
        const w = s.pending;
        if (w?.id !== action.pending || w.target !== seat) throw new RuleError('out_of_date');
        if (action.type === 'pick') this.pick(p, action.card);
        else if (action.type === 'check') this.check(p);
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
        this.drawPhase(p, action);
        return;
      case 'play':
        if (s.phase !== 'play') no('wrong_phase');
        this.play(p, action);
        return;
      case 'endTurn':
        if (s.phase !== 'play') no('wrong_phase');
        if (p.hand.length > p.hp) s.phase = 'discard';
        else this.nextTurn();
        return;
      case 'discard': {
        if (s.phase !== 'discard') no('wrong_phase');
        const card = this.leaveHand(p, action.card);
        s.discard.push(card.id);
        this.emit({ type: 'discarded', seat, cards: [card] });
        if (p.hand.length <= p.hp) this.nextTurn();
      }
    }
  }

  private drawPhase(p: PlayerState, action: Extract<GameAction, { type: 'draw' }>): void {
    const { s } = this;
    if (p.character === 'choose_two_of_three' && action.from === 'deck') {
      const cards: number[] = [];
      for (let i = 0; i < 3; i++) {
        const id = this.topOfDeck();
        if (id !== undefined) cards.push(id);
      }
      if (cards.length === 3) {
        s.pending = { kind: 'keep', id: s.nextPendingId++, target: p.seat, cards };
        return;
      }
      s.deck.push(...cards.reverse());
    }

    let fromDeck = 2;
    if (action.from === 'discard') {
      const id = p.character === 'draw_from_discard' ? s.discard.pop() : undefined;
      if (id === undefined) throw new RuleError('cannot_play');
      p.hand.push(id);
      this.emit({ type: 'drew', seat: p.seat, cards: [this.card(id)], from: 'discard' });
      fromDeck = 1;
    } else if (action.from === 'player') {
      const from = action.seat === undefined ? undefined : s.players[action.seat];
      if (p.character !== 'draw_from_player') throw new RuleError('cannot_play');
      if (!from?.alive || from.seat === p.seat || from.hand.length === 0)
        throw new RuleError('bad_target');
      this.takeRandom(p, from);
      fromDeck = 1;
    }
    this.drawCards(p, fromDeck);

    if (p.character === 'reveal_second_draw') {
      const card = this.card(must(p.hand.at(-1)));
      const extra = card.suit === 'H' || card.suit === 'D';
      this.emit({ type: 'revealed', seat: p.seat, card, extra });
      if (extra) this.drawCards(p, 1);
    }
    this.endDraw(p);
  }

  /** The normal draw is done. */
  private endDraw(p: PlayerState): void {
    const { s } = this;
    const extra = modeOf(s).extraDraw(p.role, s.players.length);
    if (extra > 0) this.drawCards(p, extra);
    s.phase = 'play';
  }

  private play(p: PlayerState, action: Extract<GameAction, { type: 'play' }>): void {
    const { s } = this;
    if (!p.hand.includes(action.card)) throw new RuleError('not_your_card');
    const move = moveFor(s, p, action.card);
    if (move.blocked) throw new RuleError('cannot_play');
    let target: PlayerState | undefined;
    if (move.targets) {
      if (action.target === undefined || action.target === p.seat)
        throw new RuleError('bad_target');
      if (!move.targets.includes(action.target)) throw new RuleError('out_of_range');
      target = playerAt(s, action.target);
    } else if (action.target !== undefined) {
      throw new RuleError('bad_target');
    }

    const { effect } = this.card(action.card);
    const { pick } = action;
    if (effect === 'steal_near' || effect === 'force_discard') {
      const ok = pick === 'hand' ? target?.hand.length : target?.gear.includes(pick ?? -1);
      if (!ok) throw new RuleError('bad_target');
    }

    const card = this.leaveHand(p, action.card);
    const hostile = effect !== 'jail' && target?.role === 'sheriff';
    if (hostile || effect === 'mass_shot' || effect === 'mass_shot_discard') p.sheriffAttacks++;

    if (isGear(effect)) {
      const owner = target ?? p;
      if (weaponRange(effect) !== undefined) {
        const old = owner.gear.filter((id) => weaponRange(this.card(id).effect) !== undefined);
        owner.gear = owner.gear.filter((id) => !old.includes(id));
        s.discard.push(...old);
      }
      owner.gear.push(card.id);
      this.emit({ type: 'equipped', seat: p.seat, card, target: owner.seat });
      return;
    }

    s.discard.push(card.id);
    this.emit({ type: 'played', seat: p.seat, card, ...(target && { target: target.seat }) });
    switch (effect) {
      // A dodge only gets here for the character who may play it as a shot.
      case 'shot':
      case 'dodge':
        s.shotsThisTurn++;
        p.shotsFired++;
        this.nextTarget('shot', p.seat, [must(target).seat]);
        return;
      case 'mass_shot':
      case 'mass_shot_discard':
        this.nextTarget(effect, p.seat, seatsAfter(s, p.seat));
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
        this.heal(p, 1);
        return;
      case 'mass_heal':
        for (const o of living(s)) this.heal(o, 1);
        return;
      case 'draw_two':
        this.drawCards(p, 2);
        return;
      case 'draw_three':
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
      case 'force_discard':
        this.takeOrRemove(p, must(target), must(pick), effect);
        return;
      default:
        throw new Error(`No rule for ${effect}`);
    }
  }

  private takeOrRemove(
    p: PlayerState,
    from: PlayerState,
    pick: number | 'hand',
    effect: 'steal_near' | 'force_discard',
  ): void {
    if (pick === 'hand' && effect === 'steal_near') {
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
    if (effect === 'steal_near') {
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
    this.endDraw(p);
  }

  /** Answers an attack, a duel or a last hit. `id` is null when the player lets it happen. */
  private answer(p: PlayerState, id: number | null): void {
    const { s } = this;
    const w = s.pending;
    if (!w || w.kind === 'draft' || w.kind === 'keep' || w.kind === 'check' || w.kind === 'haunt')
      throw new RuleError('cannot_answer');
    if (id !== null && !answersFor(s, p).includes(id)) throw new RuleError('cannot_answer');
    const heals = id !== null && this.card(id).effect === 'heal';

    if (w.kind === 'dying') {
      if (id === null) {
        s.pending = null;
        this.eliminate(p, null);
        this.resume();
        return;
      }
      const card = this.leaveHand(p, id);
      s.discard.push(id);
      this.emit({ type: 'answered', seat: p.seat, card, safe: false });
      this.heal(p, 1);
      this.stillDying(p, w.lost, w.next);
      return;
    }

    if (id === null || heals) {
      s.pending = null;
      this.hurt(p, w.source, id);
      if (w.kind === 'attack' && !s.result) this.nextTarget(w.attack, w.source, w.queue);
      this.resume();
      return;
    }

    const card = this.leaveHand(p, id);
    s.discard.push(id);
    const next = s.nextPendingId++;
    if (w.kind === 'duel') {
      this.emit({ type: 'answered', seat: p.seat, card, safe: true });
      s.pending = { ...w, id: next, target: w.other, other: p.seat };
      return;
    }
    const needed = w.needed - 1;
    this.emit({ type: 'answered', seat: p.seat, card, safe: needed === 0 });
    if (needed > 0) s.pending = { ...w, id: next, needed };
    else this.nextTarget(w.attack, w.source, w.queue);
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
    this.openTurn(p, next);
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
    else if (!s.pending && s.phase === 'discard' && s.turn === p.seat && p.hand.length <= p.hp)
      this.nextTurn();
  }
}
