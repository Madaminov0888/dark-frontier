import type { Card } from '../content/effects';
import { weaponRange } from '../content/effects';
import type { GameAction } from '../game/actions';
import { must, type Random } from '../game/state';
import { weakestCard, type GameView, type PlayerView } from '../game/view';

/**
 * A simple computer player. It sees exactly what a person in that seat would see, so it cannot
 * cheat. It returns `null` when the game is not waiting for it.
 */
export function chooseBotAction(view: GameView, random: Random): GameAction | null {
  if (view.result) return null;
  const w = view.pending;
  if (w) return w.target === view.you ? respond(view, random) : null;
  if (view.turn !== view.you) return null;
  const me = must(view.players[must(view.you)]);

  if (view.phase === 'draw') return drawFrom(view, me, random);
  if (view.phase === 'discard') return { type: 'discard', card: weakestCard(view) };
  return takeTurn(view, me, random) ?? { type: 'endTurn' };
}

function drawFrom(view: GameView, me: PlayerView, random: Random): GameAction {
  if (me.character === 'draw_from_player') {
    const from = enemies(view, me, random).find((p) => p.handCount > 0);
    if (from) return { type: 'draw', from: 'player', seat: from.seat };
  }
  const top = view.discardTop?.effect;
  if (me.character === 'draw_from_discard' && top && top !== 'shot' && top !== 'jail')
    return { type: 'draw', from: 'discard' };
  return { type: 'draw', from: 'deck' };
}

/** Living players this one would rather be rid of, most wanted first. */
function enemies(view: GameView, me: PlayerView, random: Random): PlayerView[] {
  const others = view.players.filter((p) => p.alive && p.seat !== me.seat);
  const score = (p: PlayerView): number => {
    const law = p.role === 'sheriff';
    if (p.role !== null && p.role === me.role && p.role !== 'loner') return -1;
    const hostile = p.sheriffAttacks;
    switch (me.role) {
      case 'outlaw':
        return law ? 6 : hostile ? 0.4 - hostile : 2;
      case 'deputy':
        return law ? -1 : 0.5 + hostile * 3;
      case 'renegade':
        if (law) return others.length === 1 ? 9 : -1;
        return 2 + p.hp * 0.4;
      case 'red':
      case 'blue':
      case 'legend':
      case 'posse':
        return Math.max(3 - p.hp * 0.3, 0.5);
      case 'loner':
        return 1 + p.hp * 0.2;
      default:
        return 0.8 + hostile * 3;
    }
  };
  return others
    .map((p) => ({
      p,
      value: score(p) + (score(p) > 0 ? random() * 1.5 + (p.hp === 1 ? 1 : 0) : 0),
    }))
    .filter(({ value }) => value > 0)
    .sort((a, b) => b.value - a.value)
    .map(({ p }) => p);
}

function takeTurn(view: GameView, me: PlayerView, random: Random): GameAction | null {
  const foes = enemies(view, me, random);
  const others = view.players.filter((p) => p.alive && p.seat !== me.seat);
  const friends = others.filter((p) => p.role !== null && p.role === me.role && p.role !== 'loner');
  const reach = Math.max(1, ...me.gear.map((c) => weaponRange(c.effect) ?? 0));
  const shots = view.hand.filter((c) => c.effect === 'shot').length;
  let best: { value: number; action: GameAction } | null = null;
  const offer = (value: number, action: GameAction) => {
    if (value > 0 && (!best || value > best.value)) best = { value, action };
  };

  for (const card of view.hand) {
    const move = view.moves.find((m) => m.card === card.id);
    if (!move || move.blocked) continue;
    const target = foes.find((p) => move.targets?.includes(p.seat));
    const at = (p: PlayerView | undefined, value: number) => {
      if (p) offer(value, { type: 'play', card: card.id, target: p.seat });
    };
    const play = (value: number) => {
      offer(value, { type: 'play', card: card.id });
    };

    switch (card.effect) {
      case 'draw_two':
      case 'draw_three':
        play(20);
        break;
      case 'shared_draft':
        play(12);
        break;
      case 'mustang':
      case 'scope':
      case 'barrel':
        play(16);
        break;
      case 'weapon_rapid':
        play(reach === 1 && shots > 1 && !hasRapid(me) ? 15 : 0);
        break;
      case 'weapon_2':
      case 'weapon_3':
      case 'weapon_4':
      case 'weapon_5':
        play((weaponRange(card.effect) ?? 0) > reach && !(hasRapid(me) && shots > 1) ? 15 : 0);
        break;
      case 'heal':
        play(me.hp <= 2 || view.hand.length > me.hp ? 14 : 4);
        break;
      case 'mass_heal':
        play(me.hp < me.maxHp ? 9 : 0);
        break;
      case 'jail':
        at(target, 11);
        break;
      case 'dynamite':
        play(me.role === 'sheriff' ? 0 : 3);
        break;
      case 'steal_near':
      case 'force_discard': {
        if (!target) break;
        const gear = [...target.gear].filter((c) => c.effect !== 'jail' && c.effect !== 'dynamite');
        const pick = gear[0] && (target.handCount === 0 || random() < 0.6) ? gear[0].id : 'hand';
        if (pick !== 'hand' || target.handCount > 0)
          offer(13, { type: 'play', card: card.id, target: target.seat, pick });
        break;
      }
      case 'mass_shot':
      case 'mass_shot_discard': {
        const sheriff = others.find((p) => p.role === 'sheriff');
        const wary = me.role === 'deputy' || me.role === 'renegade';
        const badForUs = friends.length * 2 >= others.length || friends.some((p) => p.hp <= 1);
        play((wary && sheriff && sheriff.hp <= 2 && others.length > 1) || badForUs ? 0 : 10);
        break;
      }
      case 'duel':
        at(target, shots >= 1 || me.hp > 2 ? 8 : 0);
        break;
      case 'shot':
      case 'dodge':
        // Keeps a card back for defence when the character could use either one.
        at(target, card.effect === 'shot' || view.hand.length > 2 ? 7 : 0);
        break;
    }
  }
  const chosen = best as { action: GameAction } | null;
  if (chosen) return chosen.action;

  if (view.canMend && (me.hp <= 1 || view.hand.length > me.hp)) {
    const [a, b] = [...view.hand].sort((x, y) => spare(x) - spare(y));
    if (a && b) return { type: 'mend', cards: [a.id, b.id] };
  }
  return null;
}

const hasRapid = (p: PlayerView) => p.gear.some((c) => c.effect === 'weapon_rapid');
const spare = (c: Card) => (c.effect === 'dodge' ? 3 : c.effect === 'heal' ? 4 : 1);

function respond(view: GameView, random: Random): GameAction {
  const w = must(view.pending);
  if (w.kind === 'check') return { type: 'check', pending: w.id };
  if (w.kind === 'haunt') return haunt(view, random);
  const me = must(view.players[must(view.you)]);
  if (w.kind === 'draft' || w.kind === 'keep') {
    const ranked = [...w.cards].sort((a, b) => draftValue(b, me) - draftValue(a, me));
    // A draft takes the best card. The other wait asks which card to give up.
    return {
      type: 'pick',
      pending: w.id,
      card: must(w.kind === 'draft' ? ranked[0] : ranked.at(-1)).id,
    };
  }

  const cards = view.hand.filter((c) => view.answers.includes(c.id));
  const heals = cards.filter((c) => c.effect === 'heal');
  const stops = cards.filter((c) => c.effect !== 'heal');
  const enough = stops.length >= w.needed;
  const willing = me.hp <= 2 || random() < 0.85;
  if (stops[0] && enough && willing) return { type: 'answer', pending: w.id, card: stops[0].id };
  if (me.hp <= 1 && heals[0]) return { type: 'answer', pending: w.id, card: heals[0].id };
  const [a, b] = view.hand;
  if (me.hp <= 1 && view.canMend && a && b) return { type: 'mend', cards: [a.id, b.id] };
  return { type: 'pass', pending: w.id };
}

/** A ghost hurts whoever it wanted out most, or helps a friend who is close to falling. */
function haunt(view: GameView, random: Random): GameAction {
  const { id } = must(view.pending);
  const me = must(view.players[must(view.you)]);
  const { gift, loss } = view.haunt ?? { gift: [], loss: [] };
  const friend = view.players.find((p) => gift.includes(p.seat) && isFriend(me, p));
  if (friend && (friend.hp <= 2 || random() < 0.4))
    return { type: 'haunt', pending: id, seat: friend.seat, gift: true };
  const foe = enemies(view, me, random).find((p) => loss.includes(p.seat));
  if (foe) return { type: 'haunt', pending: id, seat: foe.seat, gift: false };
  return friend
    ? { type: 'haunt', pending: id, seat: friend.seat, gift: true }
    : { type: 'pass', pending: id };
}

/** On the same side, as far as this player can know. */
function isFriend(me: PlayerView, p: PlayerView): boolean {
  if (p.role === null || p.role === 'loner') return false;
  return p.role === me.role || (me.role === 'deputy' && p.role === 'sheriff');
}

function draftValue(card: Card, me: PlayerView): number {
  if (me.gear.some((c) => c.effect === card.effect)) return 0;
  const value: Partial<Record<Card['effect'], number>> = {
    draw_three: 10,
    heal: me.hp < me.maxHp ? 9 : 6,
    draw_two: 8,
    barrel: 7,
    mustang: 7,
    steal_near: 6,
    mass_shot: 6,
    dodge: 6,
    force_discard: 5,
    shot: 5,
  };
  return value[card.effect] ?? 4;
}
