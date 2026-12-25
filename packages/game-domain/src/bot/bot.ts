import type { Card, CardEffect, CharacterEffect } from '../content/effects';
import { canLoot } from '../game/rules';
import {
  isBlue,
  isBurden,
  isCharged,
  isDelayed,
  shotRange,
  stopsShot,
  weaponRange,
} from '../content/effects';
import { CRACK_FEE, goods } from '../content/goods';
import type { GameAction } from '../game/actions';
import { must, type Random } from '../game/state';
import { PREY } from '../modes/classic';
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
  return takeTurn(view, me, random) ?? ordered(view, me) ?? { type: 'endTurn' };
}

/** The first gear that a card may take from a player, or a hand card. */
function lootOf(view: GameView, card: number, target: PlayerView): number | 'hand' {
  const effect = view.hand.find((c) => c.id === card)?.effect;
  return target.gear.find((c) => !effect || canLoot(effect, c.effect))?.id ?? 'hand';
}

/** Plays the card that an event demands, even when it is no use. */
function ordered(view: GameView, me: PlayerView): GameAction | null {
  const move = view.moves.find((m) => m.card === view.mustPlay && !m.blocked);
  if (!move) return null;
  // Rather somebody else than oneself, if there is a choice.
  const seat = move.targets?.find((t) => t !== me.seat) ?? move.targets?.[0];
  const target = seat === undefined ? undefined : view.players[seat];
  const cost = move.cost > 0 ? move.from.find((id) => id !== move.card) : undefined;
  return {
    type: 'play',
    card: move.card,
    ...(target && { target: target.seat }),
    ...(target && move.loot && { pick: lootOf(view, move.card, target) }),
    ...(cost !== undefined && { cost }),
  };
}

function drawFrom(view: GameView, me: PlayerView, random: Random): GameAction {
  const offers = view.powers.filter((p) => !p.blocked).map((p) => p.ability);
  if (offers.includes('hard_liquor') && (me.hp <= 1 || (me.hp <= 2 && view.hand.length >= 3)))
    return { type: 'ability', ability: 'hard_liquor', cards: [] };
  if (offers.includes('blood_brothers') && me.hp >= 3) {
    const power = view.powers.find((p) => p.ability === 'blood_brothers');
    const friend = view.players.find(
      (p) => p.hp <= 1 && power?.targets?.includes(p.seat) && isFriend(me, p),
    );
    if (friend)
      return { type: 'ability', ability: 'blood_brothers', cards: [], target: friend.seat };
  }
  if (offers.includes('shoot_for_cards') && random() < 0.35) {
    const power = view.powers.find((p) => p.ability === 'shoot_for_cards');
    const foe = enemies(view, me, random).find((p) => power?.targets?.includes(p.seat));
    if (foe) return { type: 'ability', ability: 'shoot_for_cards', cards: [], target: foe.seat };
  }
  if (offers.includes('lady_rose') && random() < 0.25) {
    const power = view.powers.find((p) => p.ability === 'lady_rose');
    const foe = enemies(view, me, random).find((p) => power?.targets?.includes(p.seat));
    if (foe) return { type: 'ability', ability: 'lady_rose', cards: [], target: foe.seat };
  }
  if (view.event === 'peyote') return { type: 'guess', red: random() < 0.5 };
  if (can(me, 'draw_from_gear')) {
    const from = enemies(view, me, random).find((p) => p.gear.some((c) => worthTaking(c)));
    const card = from?.gear.find((c) => worthTaking(c));
    if (from && card && random() < 0.5)
      return { type: 'draw', from: 'gear', seat: from.seat, card: card.id };
  }
  if (can(me, 'draw_from_player')) {
    const from = enemies(view, me, random).find((p) => p.handCount > 0);
    if (from) return { type: 'draw', from: 'player', seat: from.seat };
  }
  const top = view.discardTop?.effect;
  if (can(me, 'draw_from_discard') && top && top !== 'shot' && top !== 'jail')
    return { type: 'draw', from: 'discard' };
  return { type: 'draw', from: 'deck' };
}

/** Whether a player has an ability now. */
const can = (p: PlayerView, ability: CharacterEffect) => p.abilities.includes(ability);
const worthTaking = ({ effect }: Card) =>
  effect !== 'jail' && effect !== 'dynamite' && effect !== 'weapon_2';

/** Living players this one would rather be rid of, most wanted first. */
function enemies(view: GameView, me: PlayerView, random: Random): PlayerView[] {
  const others = view.players.filter((p) => p.alive && p.seat !== me.seat);
  const score = (p: PlayerView): number => {
    const law = p.role === 'sheriff';
    if (view.show === 'wild_west_show') return 1 + p.hp * 0.2;
    if (view.mode === 'classic' && view.players.length === 3)
      return p.role !== null && PREY[me.role ?? 'outlaw'] === p.role ? 5 : 1;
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
  const tokens = me.tokens + me.loads.reduce((sum, n) => sum + n, 0);
  const shots = view.hand.filter((c) => c.effect === 'shot').length;
  let best: { value: number; action: GameAction } | null = null;
  const offer = (value: number, action: GameAction) => {
    if (value > 0 && (!best || value > best.value)) best = { value, action };
  };

  for (const move of view.moves) {
    const card = [...view.hand, ...me.gear].find((c) => c.id === move.card);
    if (!card || move.blocked) continue;
    const worn = me.gear.includes(card);
    const type = worn ? 'use' : 'play';
    const spareCard = [...view.hand]
      .filter((c) => move.from.includes(c.id))
      .sort((x, y) => keepValue(x, me) - keepValue(y, me))[0];
    const pay = move.cost > 0 && spareCard ? { cost: spareCard.id } : {};
    // Paying with a good card is rarely worth it.
    const price = move.cost > 0 && spareCard ? keepValue(spareCard, me) : 0;
    const target = foes.find((p) => move.targets?.includes(p.seat));
    const at = (p: PlayerView | undefined, value: number) => {
      if (p) offer(value - price, { type, card: card.id, target: p.seat, ...pay });
    };
    const friend = friends[0];
    const kept = move.spare && !worn && friend ? { spare: friend.seat } : {};
    const play = (value: number) => {
      offer(value - price, { type, card: card.id, ...pay, ...kept });
    };
    if (worn && isCharged(card.effect)) {
      // The last tokens stay on weapons and on what stops shots.
      const spare = tokens - move.tokens;
      if (card.effect === 'beer_keg') play(me.maxHp - me.hp > 1 || spare > 1 ? 9 : 0);
      if (card.effect === 'ace_up_sleeve') play(spare > 1 ? 8 : 0);
      if (card.effect === 'bandolier') play(shots > 0 && view.shotLimit ? 8 : 0);
      if (card.effect === 'lock_pick') at(target, 8);
      if (card.effect === 'whip') {
        const rich = foes.find((p) => move.targets?.includes(p.seat) && p.gear.some(worthTaking));
        const pick = rich?.gear.find(worthTaking)?.id;
        if (rich && pick !== undefined) offer(8, { type, card: card.id, target: rich.seat, pick });
      }
      if (card.effect === 'bell_tower')
        play(shots > 0 && !view.shotLimit && !foes.some((p) => p.inReach) ? 6 : 0);
      continue;
    }
    // Tokens make most cards better, so they are spent as soon as there are some.
    const { boost } = move;
    if (boost && target && (card.effect === 'shot' || card.effect === 'flintlock')) {
      offer(card.effect === 'shot' ? 7.5 : 9, {
        type: 'play',
        card: card.id,
        target: target.seat,
        boost: 1,
      });
      continue;
    }
    if (boost?.seats && target) {
      const also = foes
        .filter((p) => p !== target && move.targets?.includes(p.seat))
        .slice(0, boost.max)
        .map((p) => p.seat);
      offer(10, {
        type: 'play',
        card: card.id,
        target: target.seat,
        ...(also.length > 0 && { also }),
      });
      continue;
    }
    // Gear that works on a later turn is always worth laying down.
    if (!worn && isDelayed(card.effect)) {
      play(15);
      continue;
    }
    const effect = move.as ?? card.effect;
    if (shotRange(effect) !== undefined) {
      at(target, 9);
      continue;
    }

    switch (effect) {
      case 'map':
      case 'refund':
      case 'strongbox':
      case 'quickdraw_holster':
      case 'water_canteen':
      case 'bulletproof_vest':
      case 'false_alarm':
        play(15);
        break;
      case 'dragoon':
        play(reach <= 3 && !hasRapid(me) && !me.gear.includes(card) ? 15 : 0);
        break;
      case 'cactus':
        play(me.hp < me.maxHp ? (me.hp <= 2 ? 14 : 5) : 0);
        break;
      case 'full_steam':
        play(6);
        break;
      case 'next_stop':
        play(18);
        break;
      case 'water_tower':
        play(16);
        break;
      case 'most_wanted':
        play(friends.length * 2 >= others.length ? 0 : 8);
        break;
      case 'train_robbery':
        at(target, 7.5);
        break;
      case 'switch': {
        const mine = me.gear.find((c) => move.from.includes(c.id));
        const rich = foes.find(
          (p) => move.targets?.includes(p.seat) && p.gear.some((c) => canLoot(effect, c.effect)),
        );
        const theirs = rich?.gear.find((c) => canLoot(effect, c.effect));
        if (mine && rich && theirs && theirs.effect !== mine.effect && random() < 0.5)
          offer(6, {
            type: 'play',
            card: card.id,
            target: rich.seat,
            pick: theirs.id,
            cost: mine.id,
          });
        break;
      }
      case 'baggage_car':
        if (me.hp <= 2 && move.targets?.includes(me.seat)) at(me, 14);
        else if (me.hp > 2) at(target, 7);
        break;
      case 'cattle_truck':
        play(9);
        break;
      case 'circus_wagon':
        play(friends.length * 2 >= others.length ? 0 : 9);
        break;
      case 'express_car':
        play(view.hand.length <= 1 ? 6 : 0);
        break;
      case 'lounge_car':
      case 'mail_car':
        at(friends.find((p) => move.targets?.includes(p.seat)) ?? target, 12);
        break;
      case 'coal_hopper':
      case 'passenger_car': {
        const gear = target?.gear.find(
          (c) => worthTaking(c) && canLoot(effect, c.effect) && !isBurden(c.effect),
        );
        const pick = gear?.id ?? (effect === 'passenger_car' && target?.handCount ? 'hand' : null);
        if (target && pick !== null) offer(12, { type, card: card.id, target: target.seat, pick });
        break;
      }
      case 'arrow':
        at(target, 9);
        break;
      case 'little_nip':
        offer(me.maxHp > me.hp ? 11 : 0, {
          type: 'play',
          card: card.id,
          ...(boost && me.maxHp - me.hp > 1 && { boost: 1 }),
        });
        break;
      case 'caravan':
        offer(20, { type: 'play', card: card.id, ...(boost && { boost: 1 }) });
        break;
      case 'reloading':
        play(tokens < 4 ? 10 : 5);
        break;
      case 'rust':
        play(8);
        break;
      case 'scout': {
        const rich = foes.find((p) => move.targets?.includes(p.seat) && p.gear.some(worthTaking));
        const pick = rich?.gear.find(worthTaking)?.id;
        if (rich && pick !== undefined)
          offer(12, {
            type: 'play',
            card: card.id,
            target: rich.seat,
            pick,
            ...(boost && { boost: 1 }),
          });
        break;
      }
      case 'ace_up_sleeve':
      case 'bandolier':
      case 'beer_keg':
      case 'bell_tower':
      case 'crate':
      case 'lock_pick':
      case 'tumbleweed':
      case 'whip':
        play(15);
        break;
      case 'bomb':
        at(target, 11);
        break;
      case 'big_fifty':
      case 'buntline':
      case 'double_barrel':
      case 'thunderer':
        play((weaponRange(card.effect) ?? 0) >= reach && !hasRapid(me) ? 15 : 0);
        break;
      case 'draw_two':
      case 'draw_three':
      case 'pony_express':
        play(20);
        break;
      case 'shared_draft':
        play(12);
        break;
      case 'mustang':
      case 'scope':
      case 'hideout':
      case 'binoculars':
      case 'barrel':
        play(16);
        break;
      case 'weapon_rapid':
        play(reach === 1 && shots > 1 && !hasRapid(me) ? 15 : 0);
        break;
      case 'shotgun':
      case 'sawed_off':
      case 'lemat':
        play(reach === 1 && !me.gear.some((c) => weaponRange(c.effect)) ? 14 : 0);
        break;
      case 'last_call':
        play(me.hp <= 2 || view.hand.length > me.hp ? 14 : 4);
        break;
      case 'aim':
      case 'fanning':
        at(target, 11);
        break;
      case 'bandidos':
      case 'poker':
      case 'tornado':
        play(friends.length * 2 >= others.length ? 0 : 9);
        break;
      case 'bounty':
      case 'bounty_poster':
      case 'misfire':
      case 'rattlesnake':
        at(target, 10);
        break;
      case 'ghost': {
        // Somebody on the same side, as far as the open roles tell.
        const friend = view.players.find((p) => move.targets?.includes(p.seat) && isFriend(me, p));
        at(friend, 10);
        break;
      }
      case 'weapon_2':
      case 'weapon_3':
      case 'weapon_4':
      case 'weapon_5':
        play((weaponRange(card.effect) ?? 0) > reach && !(hasRapid(me) && shots > 1) ? 15 : 0);
        break;
      case 'heal':
        play(me.hp <= 2 || view.hand.length > me.hp ? 14 : 4);
        break;
      case 'whisky':
      case 'canteen':
        play(me.maxHp - me.hp >= (card.effect === 'whisky' ? 2 : 1) ? 12 : 0);
        break;
      case 'tequila':
        if (move.targets?.includes(me.seat)) at(me, 10);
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
      case 'force_discard':
      case 'rag_time':
      case 'conestoga':
      case 'can_can': {
        if (!target) break;
        const gear = target.gear.filter((c) => !isBurden(c.effect));
        const pick = gear[0] && (target.handCount === 0 || random() < 0.6) ? gear[0].id : 'hand';
        if (pick !== 'hand' || target.handCount > 0)
          offer(13 - price, { type, card: card.id, target: target.seat, pick, ...pay });
        break;
      }
      case 'howitzer':
      case 'brawl':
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
  for (const { ability, from, cards, targets, blocked, loot } of view.powers) {
    if (blocked) continue;
    const paid = view.hand
      .filter((c) => from.includes(c.id))
      .sort((x, y) => keepValue(x, me) - keepValue(y, me))
      .slice(0, cards);
    const price = paid.reduce((sum, c) => sum + keepValue(c, me), 0);
    const use = (value: number, target?: number, pick?: number | 'hand', name?: CardEffect) => {
      offer(value - price, {
        type: 'ability',
        ability,
        cards: paid.map((c) => c.id),
        ...(target !== undefined && { target }),
        ...(pick !== undefined && { pick }),
        ...(name && { name }),
      });
    };
    if (ability === 'bleed_to_draw') use(me.hp >= 4 && view.hand.length < 3 ? 5 : 0);
    if (ability === 'gear_for_cards') use(10);
    if (ability === 'quickdraw_holster') use(20);
    if (ability === 'water_canteen') use(me.hp <= 2 ? 12 : 6);
    if (ability === 'card_for_tokens') use(view.hand.length > me.hp ? 7 : 0);
    if (ability === 'take_token') {
      const foe = foes.find((p) => targets?.includes(p.seat));
      if (foe) use(12, foe.seat);
    }
    if (ability === 'pay_shot') {
      const foe = foes.find((p) => targets?.includes(p.seat));
      if (foe) use(9, foe.seat);
    }
    if (ability === 'buy_card' || ability === 'gold_pan') use(me.nuggets > 1 ? 8 : 3);
    if (ability === 'double_advance') use(random() < 0.6 ? 3 : 0);
    if (ability === 'buy_top') use(5);
    if (ability === 'buy_shot') {
      const foe = foes.find((p) => targets?.includes(p.seat));
      if (foe) use(9, foe.seat);
    }
    if (ability === 'shot_hits_all' && friends.length * 2 < others.length) use(11);
    const foe = foes.find((p) => targets?.includes(p.seat));
    if (ability === 'dorothy_rage' && foe) use(6, foe.seat, undefined, 'shot');
    if (ability === 'swap_hand' && foe && foe.handCount > 1) use(9, foe.seat);
    if (ability === 'repeat_card' && view.echo) {
      const { effect } = view.echo;
      if (loot && foe) use(8, foe.seat, foe.handCount > 0 ? 'hand' : foe.gear[0]?.id);
      else if (targets) {
        if (foe && effect !== 'tequila') use(8, foe.seat);
      } else if (effect === 'draw_two' || effect === 'draw_three') use(18);
      else if (effect === 'heal' || effect === 'whisky') use(9);
    }
    if (
      ability === 'clubs_shoot' ||
      ((ability === 'lemat' || ability === 'showdown') && view.hand.length > 2)
    ) {
      if (foe) use(ability === 'clubs_shoot' ? 9 : 6, foe.seat);
    }
    if (ability === 'sniper' && shots > 2) {
      if (foe) use(12, foe.seat);
    }
    if (ability === 'ricochet' && shots > 1) {
      const rich = foes.find((p) => targets?.includes(p.seat) && p.gear.some(worthTaking));
      const gear = rich?.gear.find(worthTaking);
      if (rich && gear) use(8, rich.seat, gear.id);
    }
    if (ability === 'two_for_shot') {
      if (foe && view.hand.length > 2) use(9, foe.seat);
    }
  }
  for (const fare of view.fares) {
    const car = view.train?.cars[fare.car];
    if (fare.blocked || !car) continue;
    const mine = [...view.hand, ...me.gear]
      .filter((c) => fare.from.includes(c.id))
      .sort((x, y) => keepValue(x, me) - keepValue(y, me))
      .slice(0, fare.cards);
    const price = mine.reduce((sum, c) => sum + Math.max(1, keepValue(c, me)), 0);
    const hurts = fare.station === 'tombrock' && fare.cards === 0 ? 3 : 0;
    // One that does harm goes to an enemy, and the one that keeps a ghost goes to a friend.
    const who =
      car.effect === 'ghost_car'
        ? (friends.find((p) => fare.targets?.includes(p.seat)) ??
          (fare.targets?.includes(me.seat) ? me : view.players[fare.targets?.[0] ?? -1]))
        : foes.find((p) => fare.targets?.includes(p.seat));
    const target = who?.seat ?? fare.targets?.[0];
    if (fare.targets && target === undefined) continue;
    offer(view.train?.owes ? 100 - price - hurts : 7 - price - hurts, {
      type: 'board',
      car: fare.car,
      cards: mine.map((c) => c.id),
      ...(fare.targets && target !== undefined && { target }),
    });
  }
  if (view.canAdvance && random() < 0.4) offer(2, { type: 'advance' });
  for (const { slot, goods: effect, price, ways, blocked } of view.offers) {
    if (blocked) continue;
    const buy = (value: number, as: CardEffect | null = null, who?: PlayerView) => {
      const way = ways.find((w) => w.as === as);
      if (!way || (way.targets && !(who && way.targets.includes(who.seat)))) return;
      offer(value - price * 0.5, {
        type: 'buy',
        slot,
        ...(as && { as }),
        ...(way.targets && who && { target: who.seat }),
        ...(way.loot && who && { pick: who.handCount > 0 ? 'hand' : must(who.gear[0]).id }),
      });
    };
    const wayTo = (as: CardEffect | null) =>
      foes.find((p) => ways.find((w) => w.as === as)?.targets?.includes(p.seat));
    const missing = me.maxHp - me.hp;
    switch (effect) {
      case 'shot_glass':
        buy(missing > 0 ? 9 : 0, null, me);
        break;
      case 'bottle':
        if (me.hp <= 2) buy(12, 'heal');
        buy(8, 'shot', wayTo('shot'));
        break;
      case 'pardner':
        buy(7, 'force_discard', wayTo('force_discard'));
        break;
      case 'rhum':
        buy(missing >= 2 ? 11 : 0);
        break;
      case 'wanted':
        buy(6, null, wayTo(null));
        break;
      case 'gold_rush':
        buy(20);
        break;
      default:
        buy(13);
    }
  }
  // Nuggets to spare are best spent on what the others bought.
  if (view.offers.length > 0)
    for (const foe of foes)
      for (const effect of foe.goods) {
        const price = goods[effect].cost + CRACK_FEE;
        if (effect !== 'wanted' && me.nuggets >= price + 2)
          offer(7, { type: 'crack', seat: foe.seat, goods: effect });
      }
  if (view.canSell && me.hp === me.maxHp) {
    const beer = view.hand.find((c) => c.effect === 'heal');
    if (beer && view.hand.length > view.handLimit) offer(6, { type: 'sell', card: beer.id });
  }
  const chosen = best as { action: GameAction } | null;
  if (chosen) return chosen.action;

  if (view.canMend && (me.hp <= 1 || view.hand.length > me.hp)) {
    const [a, b] = [...view.hand].sort((x, y) => spare(x) - spare(y));
    if (a && b) return { type: 'mend', cards: [a.id, b.id] };
  }
  return null;
}

/** What a hand card is worth to keep, from 0 for one that cannot be used. */
function keepValue({ effect }: Card, me: PlayerView): number {
  if (me.gear.some((c) => c.effect === effect)) return 0;
  if (stopsShot(effect)) return 4;
  if (effect === 'saved' || effect === 'escape') return 4;
  return effect === 'heal' || effect === 'last_call' ? 5 : effect === 'shot' ? 2 : 3;
}

/**
 * Whether to keep somebody from losing health. Asked of players the game is not waiting for, right
 * before the one it waits for lets something happen.
 */
export function chooseBotRescue(view: GameView): GameAction | null {
  const { pending: w, you, saves } = view;
  const [card] = saves;
  if (!w || you === null || card === undefined) return null;
  const me = must(view.players[you]);
  const target = must(view.players[w.target]);
  if (target.hp > w.damage || (target !== me && !isFriend(me, target))) return null;
  return { type: 'save', pending: w.id, card, from: 'deck' };
}

const hasRapid = (p: PlayerView) => p.gear.some((c) => c.effect === 'weapon_rapid');
const spare = (c: Card) => (c.effect === 'dodge' ? 3 : c.effect === 'heal' ? 4 : 1);

function respond(view: GameView, random: Random): GameAction {
  const w = must(view.pending);
  if (w.kind === 'check') return { type: 'check', pending: w.id };
  if (w.kind === 'haunt') return haunt(view, random);
  const me = must(view.players[must(view.you)]);
  const danger = w.kind === 'attack' || w.kind === 'duel' || w.kind === 'dying';
  if (danger && view.canPatch && me.hp <= w.damage) return { type: 'patch' };
  if (w.kind === 'toss') {
    const [escape] = view.answers;
    if (escape !== undefined) return { type: 'answer', pending: w.id, card: escape };
    const dull = [...view.hand].sort((x, y) => keepValue(x, me) - keepValue(y, me));
    const price = dull.slice(0, w.count).reduce((sum, c) => sum + keepValue(c, me), 0);
    const keeps =
      (w.by === 'train_robbery' && me.hp > 2 && random() < 0.5) ||
      (w.by === 'full_steam' && me.hp <= 2) ||
      (w.by === 'sip_along'
        ? me.hp > 2 && price > 3
        : w.by === 'bandidos' && me.hp > 2 && price > 6);
    return keeps
      ? { type: 'pass', pending: w.id }
      : { type: 'toss', pending: w.id, cards: dull.slice(0, w.count).map((c) => c.id) };
  }
  if (w.kind === 'choose' && w.by !== null) {
    const foe = enemies(view, me, random).find((p) => w.seats.includes(p.seat));
    return { type: 'choose', pending: w.id, seat: foe?.seat ?? must(w.seats[0]) };
  }
  if (w.kind === 'choose') {
    const seats = w.seats.filter((seat) => view.players[seat]?.character !== 'copy_character');
    const pool = seats.length ? seats : w.seats;
    return {
      type: 'choose',
      pending: w.id,
      seat: must(pool[Math.floor(random() * pool.length)]),
    };
  }
  if (w.kind === 'strike') {
    const foe = enemies(view, me, random).some((p) => p.seat === w.victim);
    const [shot] = view.answers;
    return foe && shot !== undefined
      ? { type: 'answer', pending: w.id, card: shot }
      : { type: 'pass', pending: w.id };
  }
  if (w.kind === 'strip') {
    const victim = must(view.players[must(w.victim)]);
    if (victim === me) {
      const gear = me.gear.filter((c) => isBlue(c.effect));
      const least = gear.find((c) => !worthTaking(c)) ?? gear[0];
      return { type: 'strip', pending: w.id, pick: must(least).id };
    }
    const gear = victim.gear.find(worthTaking);
    const pick = gear?.id ?? (victim.handCount > 0 ? 'hand' : must(victim.gear[0]).id);
    return { type: 'strip', pending: w.id, pick };
  }
  if (w.kind === 'swap') {
    const dull = view.hand.filter((c) => keepValue(c, me) < 3).map((c) => c.id);
    return { type: 'swap', pending: w.id, cards: dull };
  }
  if (w.kind === 'keep' && w.by === 'map') {
    const dull = w.cards.find((c) => draftValue(c, me) < 5);
    return dull && random() < 0.7
      ? { type: 'pick', pending: w.id, card: dull.id }
      : { type: 'pass', pending: w.id };
  }
  if (w.kind === 'draft' || w.kind === 'keep') {
    const ranked = [...w.cards].sort((a, b) => draftValue(b, me) - draftValue(a, me));
    // A draft takes the best card. The other wait asks which card to give up.
    return {
      type: 'pick',
      pending: w.id,
      card: must(w.kind === 'draft' ? ranked[0] : ranked.at(-1)).id,
    };
  }

  // Gear first, then real dodges, then anything else that one character may throw.
  const cards = [...me.gear, ...view.hand].filter((c) => view.answers.includes(c.id));
  const any =
    can(me, 'anything_dodges') &&
    w.kind !== 'duel' &&
    w.kind !== 'dying' &&
    w.attack !== 'mass_shot_discard';
  const bounce = cards.find((c) => c.effect === 'ricochet_shot');
  if (bounce && w.needed === 1 && enemies(view, me, random).some((p) => p.inReach))
    return { type: 'answer', pending: w.id, card: bounce.id };
  const heals = any ? [] : cards.filter((c) => c.effect === 'heal');
  const stops = cards
    .filter((c) => !heals.includes(c))
    .sort((x, y) => Number(stopsShot(y.effect)) - Number(stopsShot(x.effect)));
  const enough = stops.length >= w.needed;
  const willing = me.hp <= w.damage + 1 || w.kind === 'roulette' || random() < 0.85;
  if (stops[0] && enough && willing) {
    const back = view.keeps.includes(stops[0].id);
    return { type: 'answer', pending: w.id, card: stops[0].id, ...(back && { boost: 1 }) };
  }
  const rescue = chooseBotRescue(view);
  if (rescue) return rescue;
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
