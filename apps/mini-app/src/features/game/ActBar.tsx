import { library } from '@dark-frontier/game-content';
import type { Card, CardEffect, FateTest, GameAction, GameView } from '@dark-frontier/game-domain';
import { weaponRange } from '@dark-frontier/game-domain';
import type { ReactNode } from 'react';
import { Button } from '../../ui/ui';
import { can, cardName, eventName, powerWords, testName, type NameOf } from './words';

type Move = GameView['moves'][number];
type Power = GameView['powers'][number];

const BLOCKED: Record<NonNullable<Move['blocked']>, string> = {
  shot_limit: `You already played ${cardName('shot')} this turn.`,
  no_target: 'No one is close enough.',
  full_health: 'You are at full health.',
  two_left: 'It does nothing with 2 players left.',
  response_only: 'Keep this for when you are shot.',
  duplicate: 'You already have one in play.',
  fresh: 'You can use it from your next turn.',
  no_cost: 'You need another card to discard with it.',
  used_up: 'You used this as often as you can this turn.',
  last_health: 'You can’t give up your last health.',
  event: 'The event on the table does not allow it.',
  no_nuggets: 'You do not have enough nuggets.',
  no_echo: 'There is no brown card on the pile that it can copy.',
  holding: 'You still have cards in hand.',
  encore: 'You are already on an extra turn.',
  no_tokens: 'You do not have enough tokens.',
};
const CHECKS: Record<FateTest, string> = {
  barrel: 'A heart stops the shot.',
  jail: 'A heart sets you free. Anything else skips this turn.',
  dynamite: 'A spade from 2 to 9 costs 3 health.',
  vendetta: 'A heart gives another turn.',
  rattlesnake: 'Spades cost 1 health.',
  misfire: 'Spades cost the weapon and 1 health. Anything else gets rid of it.',
  sure_shot: 'On spades nothing can stop the shot.',
  cheat_death: 'Anything but spades keeps them in the game.',
  red_again: 'Hearts or diamonds give another turn.',
  rhum: '',
  dining_car: 'A heart brings back 1 health.',
  bomb: 'Red passes it on. Black burns 2 of its tokens.',
  shoot_back: 'Hearts or diamonds shoot back.',
  helena_zontero: 'Red deals the hidden roles again.',
};
const cards = (n: number) => (n === 1 ? '1 card' : `${String(n)} cards`);
const tokens = (n: number) => (n === 1 ? '1 token' : `${String(n)} tokens`);
/** The card that says what tokens do: the weapon for a BANG!, or the card itself. */
const strengthOf = (card: Card, gear: readonly Card[]): CardEffect =>
  card.effect === 'shot'
    ? (gear.find((c) => weaponRange(c.effect) !== undefined)?.effect ?? 'shot')
    : card.effect;
const sentence = (text: string) => (/[!?]$/.test(text) ? text : `${text}.`);

/** One line of help and the buttons that fit the moment. */
export function ActBar(props: {
  view: GameView;
  name: NameOf;
  seconds: number | null;
  asked: boolean;
  myPick: boolean;
  myCheck: boolean;
  myTurn: boolean;
  /** Whether the viewer's ghost gives a card or takes one. */
  gift: boolean;
  onGift: (gift: boolean) => void;
  /** Why this person only watches, or `null` for a player. */
  watching: string | null;
  card: Card | null;
  move: Move | null;
  /** Cards already chosen to be discarded for it. */
  paid: number;
  /** How often tokens are paid to make the card stronger. */
  boost: number;
  onBoost: (times: number) => void;
  /** Players picked so far for a card that tokens can play at several, or `null` for other cards. */
  aims: readonly number[] | null;
  /** Who is left out of a card for many, -1 for nobody yet, or `null` when nobody can be. */
  spared: number | null;
  /** The railcar that is being paid for. */
  fare: GameView['fares'][number] | null;
  onStopBoarding: () => void;
  onTrain: () => void;
  /** What is being bought and still needs a target, in words. */
  buying: string | null;
  onStopBuying: () => void;
  /** The ability being used. */
  power: Power | null;
  onPower: (ability: Power['ability'] | null) => void;
  /** Does what is planned, at a target when it needs one. */
  onGo: (target?: number) => void;
  /** Opens the choice of what somebody loses. */
  onStrip: () => void;
  trade: number[] | null;
  onTrade: (trade: number[] | null) => void;
  /** Hand cards chosen to be swapped for new ones, or `null` outside that choice. */
  swap: number[] | null;
  /** The same for cards that have to go. */
  toss: number[] | null;
  onAction: (action: GameAction) => void;
  onResults: () => void;
}) {
  const { view, trade, onTrade, onAction } = props;
  if (trade)
    return (
      <div id="act">
        <p>Choose 2 cards to trade for 1 health.</p>
        <Button
          onClick={() => {
            onTrade(null);
          }}
        >
          Back
        </Button>
        <Button
          className="main"
          disabled={trade.length !== 2}
          onClick={() => {
            const [a, b] = trade;
            if (a !== undefined && b !== undefined) onAction({ type: 'mend', cards: [a, b] });
          }}
        >
          Trade
        </Button>
      </div>
    );
  return (
    <div id="act">
      {content(props)}
      {view.canPatch && !props.card && (
        <div className="extra">
          <Button
            className="sm"
            onClick={() => {
              onAction({ type: 'patch' });
            }}
          >
            Pay 2 nuggets for 1 health
          </Button>
        </div>
      )}
      {view.canMend && !props.card && (
        <div className="extra">
          <Button
            className="sm"
            onClick={() => {
              onTrade([]);
            }}
          >
            Trade 2 cards for 1 health
          </Button>
        </div>
      )}
    </div>
  );
}

function content({
  view,
  name,
  seconds,
  asked,
  myPick,
  myCheck,
  myTurn,
  gift,
  onGift,
  watching,
  card,
  move,
  paid,
  boost,
  onBoost,
  aims,
  spared,
  fare,
  onStopBoarding,
  onTrain,
  buying,
  onStopBuying,
  power,
  onPower,
  onGo,
  onStrip,
  swap,
  toss,
  onAction,
  onResults,
}: Parameters<typeof ActBar>[0]): ReactNode {
  const { pending: w } = view;
  const me = view.you === null ? null : view.players[view.you];
  const about = card && (
    <>
      <b>{sentence(cardName(card.effect))}</b> {library.cards[card.effect].text}
      {move?.as && ` Right now it is ${sentence(cardName(move.as))}`}
    </>
  );

  /** Whether the weapon decides who can be chosen. */
  const aiming = move?.range != null && move.range === view.reach && card?.effect !== 'steal_near';

  if (view.result)
    return (
      <>
        <p>The game is over.</p>
        <Button className="main" onClick={onResults}>
          See the result
        </Button>
      </>
    );

  if (w && swap)
    return (
      <>
        <p>
          <b>{sentence(eventName('ranch'))}</b> Tap the cards you want to swap for new ones. You can
          do this once.
        </p>
        <Button
          className="main"
          onClick={() => {
            onAction(
              swap.length > 0
                ? { type: 'swap', pending: w.id, cards: swap }
                : { type: 'pass', pending: w.id },
            );
          }}
        >
          {swap.length > 0 ? `Swap ${cards(swap.length)}` : 'Keep all'}
        </Button>
      </>
    );

  if (w && toss) {
    const { title, text, skip, go } = tossWords(
      w,
      w.source === null ? '' : name(w.source),
      me?.gear.find((c) => c.id === w.gear)?.effect,
    );
    const dodge = toss.length === 1 ? view.answers.find((id) => id === toss[0]) : undefined;
    const effect = view.hand.find((c) => c.id === dodge)?.effect;
    return (
      <>
        <p>
          <b>{title}</b> {text}
          {view.answers.length > 0 && !effect && ' One of your cards can get you out of it.'}
        </p>
        {skip && (
          <Button
            onClick={() => {
              onAction({ type: 'pass', pending: w.id });
            }}
          >
            {skip}
          </Button>
        )}
        <Button
          className="main"
          disabled={toss.length !== w.count}
          onClick={() => {
            onAction({ type: 'toss', pending: w.id, cards: toss });
          }}
        >
          {go ?? (w.count > 1 ? `Discard ${String(w.count)}` : 'Discard')}
        </Button>
        {dodge !== undefined && effect && (
          <div className="extra">
            <Button
              className="sm"
              onClick={() => {
                onAction({ type: 'answer', pending: w.id, card: dodge });
              }}
            >
              Get out of it with {cardName(effect)}
            </Button>
          </div>
        )}
      </>
    );
  }

  if (w && !asked && view.saves.length > 0) {
    const target = view.players[w.target];
    const picked = card && view.saves.includes(card.id) ? card.id : null;
    return (
      <>
        <p>
          <b>{name(w.target)} may lose health.</b>{' '}
          {picked === null
            ? `Tap ${cardName('saved')} to keep them from it.`
            : 'What do you take for it?'}
        </p>
        {picked !== null &&
          (['deck', 'hand'] as const)
            .filter((from) => from === 'deck' || (target?.handCount ?? 0) > 0)
            .map((from) => (
              <Button
                key={from}
                className="main"
                onClick={() => {
                  onAction({ type: 'save', pending: w.id, card: picked, from });
                }}
              >
                {from === 'deck' ? 'Draw 2' : '2 of theirs'}
              </Button>
            ))}
      </>
    );
  }

  if (w?.kind === 'strike' && asked)
    return (
      <>
        <p>
          <b>{w.victim === null ? 'Somebody' : name(w.victim)} dodged a shot.</b> Tap a card that is
          lit to shoot at them. You can do this once a round.
        </p>
        <Button
          className="main"
          onClick={() => {
            onAction({ type: 'pass', pending: w.id });
          }}
        >
          Let it go
        </Button>
      </>
    );

  if (w && asked) {
    const holds = [
      ...new Set(
        [...view.hand, ...(me?.gear ?? [])]
          .filter((c) => view.answers.includes(c.id))
          .map((c) => cardName(c.effect)),
      ),
    ];
    const who = w.source === null ? '' : name(w.source);
    const lead =
      w.attack === 'train'
        ? 'The train shoots at everybody.'
        : w.kind === 'dying'
          ? 'You are about to go out.'
          : w.kind === 'duel'
            ? `${cardName('duel')} with ${who}. Your turn to shoot.`
            : w.attack === 'mass_shot_discard'
              ? `${sentence(cardName(w.by === 'arrow' ? 'arrow' : 'mass_shot_discard'))} Shoot back.`
              : w.kind === 'roulette'
                ? `${sentence(eventName('russian_roulette'))} Discard ${cardName('dodge')} or lose 2 health.`
                : w.attack === 'barrage'
                  ? 'A bullet for every card you hold.'
                  : w.gear !== null
                    ? `${who} shoots at your ${cardName(me?.gear.find((c) => c.id === w.gear)?.effect ?? 'shot')}.`
                    : w.attack === 'trick'
                      ? `${who} plays ${cardName(w.by as CardEffect)} on you.`
                      : `${who} shoots at you.`;
    const need = w.needed > 1 ? ` It takes ${String(w.needed)} to stop this.` : '';
    const harm = w.sure
      ? ' Nothing can stop it.'
      : w.damage > 1
        ? ` It costs ${String(w.damage)} health.`
        : '';
    return (
      <>
        {seconds !== null && (
          <i className="ct big" aria-hidden="true">
            {seconds}
          </i>
        )}
        <p>
          <b>
            {me &&
            me.hp <= (w.kind === 'roulette' ? 2 : w.damage) &&
            w.kind !== 'dying' &&
            w.attack !== 'trick' &&
            w.gear === null
              ? 'This one would take you out.'
              : lead}
          </b>
          {need}
          {harm}{' '}
          {holds.length > 0
            ? `Tap ${holds.length > 3 ? 'a card that is lit' : holds.join(' or ')} to play it, or ${w.attack === 'trick' ? 'let it happen' : 'take the hit'}.`
            : 'You have no card to stop it.'}
        </p>
        <Button
          className="main"
          onClick={() => {
            onAction({ type: 'pass', pending: w.id });
          }}
        >
          End turn
        </Button>
        {view.keeps.map((id) => (
          <div className="extra" key={id}>
            <Button
              className="sm"
              onClick={() => {
                onAction({ type: 'answer', pending: w.id, card: id, boost: 1 });
              }}
            >
              {cardName('duck')} and take it back for 2 tokens
            </Button>
          </div>
        ))}
      </>
    );
  }

  if (w?.test && myCheck)
    return (
      <>
        {seconds !== null && (
          <i className="ct big" aria-hidden="true">
            {seconds}
          </i>
        )}
        <p>
          <b>
            {w.source === null
              ? `${sentence(testName(w.test))} Tap the deck to check.`
              : `${name(w.source)} shoots at you. Tap the deck to check.`}
          </b>{' '}
          {CHECKS[w.test]}
        </p>
      </>
    );

  if (w && myPick)
    return (
      <>
        <p>
          {about ??
            (w.by === 'map'
              ? 'Your next cards. Discard one of them, or keep both.'
              : w.kind === 'keep'
                ? 'Two of these are yours. One goes back.'
                : 'Take one of these cards.')}
        </p>
        <Button
          className="main"
          disabled={!card}
          onClick={() => {
            if (card) onAction({ type: 'pick', pending: w.id, card: card.id });
          }}
        >
          {w.by === 'map' ? 'Discard' : w.kind === 'keep' ? 'Put back' : 'Take'}
        </Button>
        {w.by === 'map' && (
          <Button
            onClick={() => {
              onAction({ type: 'pass', pending: w.id });
            }}
          >
            Keep both
          </Button>
        )}
      </>
    );

  if (w?.kind === 'choose' && w.target === view.you)
    return (
      <p>
        <b>Tap a player.</b>{' '}
        {w.by === 'fanning'
          ? 'The second shot hits them.'
          : w.by === 'pass_shot' || w.by === 'ricochet_shot'
            ? 'The shot goes to them.'
            : w.by === 'dorothy_rage'
              ? 'They are the one it is played on.'
              : 'You have their ability until your next turn.'}
      </p>
    );
  if (w?.kind === 'strip' && w.target === view.you)
    return (
      <>
        <p>
          Choose what{' '}
          {w.victim === null
            ? 'they lose'
            : w.victim === view.you
              ? 'you lose'
              : `${name(w.victim)} loses`}
          .
        </p>
        <Button className="main" onClick={onStrip}>
          Choose
        </Button>
      </>
    );
  if (w && view.haunt) {
    const none = view.haunt[gift ? 'gift' : 'loss'].length === 0;
    return (
      <>
        <p>
          <b>Your ghost is up.</b>{' '}
          {none
            ? 'Nobody has a card to lose.'
            : gift
              ? 'Tap a player to give them a card.'
              : 'Tap a player to make them lose a card.'}
        </p>
        <Button
          onClick={() => {
            onAction({ type: 'pass', pending: w.id });
          }}
        >
          Skip
        </Button>
        <span className="seg extra" role="group" aria-label="What your ghost does">
          {[false, true].map((give) => (
            <button
              key={String(give)}
              type="button"
              aria-pressed={gift === give}
              onClick={() => {
                onGift(give);
              }}
            >
              {give ? 'Give a card' : 'Take a card'}
            </button>
          ))}
        </span>
      </>
    );
  }

  if (watching)
    return (
      <p>
        <b>You are watching.</b> {watching}
      </p>
    );
  if (!me?.alive)
    return (
      <p>
        {view.mode === 'restless_dead'
          ? 'You are a ghost. When the turn passes your seat, you can help or haunt somebody.'
          : 'You are out. You can watch until the end, or leave from the menu above.'}
      </p>
    );
  if (!myTurn && card) return <p>{about}</p>;
  if (w?.test)
    return (
      <p>
        <b>
          {name(w.target)} checks {sentence(testName(w.test))}
        </b>{' '}
        {w.test === 'jail' ? 'A heart opens it.' : CHECKS[w.test]}
      </p>
    );
  if (w)
    return (
      <p>
        {name(w.target)}{' '}
        {w.kind === 'haunt'
          ? 'is out, but not gone. The ghost chooses somebody.'
          : w.kind === 'draft' || w.kind === 'keep'
            ? 'is choosing a card.'
            : w.kind === 'choose' ||
                w.kind === 'strip' ||
                w.kind === 'swap' ||
                w.kind === 'toss' ||
                w.kind === 'strike'
              ? 'is choosing.'
              : 'is answering.'}
      </p>
    );
  if (!myTurn) return <p>{name(view.turn)} is thinking.</p>;

  if (power) {
    const left = power.cards - paid;
    return (
      <>
        <p>
          <b>
            {left > 0
              ? library.powers[power.ability]?.ask
              : power.targets
                ? 'Tap a player who is lit up.'
                : 'Ready?'}
          </b>{' '}
          {powerWords(power.ability).text}
          {power.ability === 'repeat_card' &&
            view.echo &&
            ` Your last card: ${sentence(cardName(view.echo.effect))}`}
        </p>
        <Button
          onClick={() => {
            onPower(null);
          }}
        >
          Back
        </Button>
        {!power.targets && (
          <Button
            className="main"
            disabled={left > 0}
            onClick={() => {
              onGo();
            }}
          >
            Do it
          </Button>
        )}
      </>
    );
  }

  if (fare) {
    const left = fare.cards - paid;
    const station = fare.station && library.stations[fare.station];
    return (
      <>
        <p>
          {fare.cards > 0 && station ? (
            <>
              <b>{station.name}.</b> Pay with {station.pay}
              {left > 0 ? '. Tap a card that fits.' : '.'}
            </>
          ) : (
            <b>This one is free.</b>
          )}
          {fare.targets && left <= 0 && ' Tap a player who is lit up to get it.'}
        </p>
        <Button onClick={onStopBoarding}>Back</Button>
        {fare.targets?.includes(me.seat) && (
          <Button
            className="main"
            disabled={left > 0}
            onClick={() => {
              onGo(me.seat);
            }}
          >
            For me
          </Button>
        )}
        {!fare.targets && (
          <Button
            className="main"
            disabled={left > 0}
            onClick={() => {
              onGo();
            }}
          >
            Take it
          </Button>
        )}
      </>
    );
  }
  if (view.train?.owes && view.phase === 'play')
    return (
      <>
        <p>
          <b>You moved the train.</b> Now you have to take a railcar.
        </p>
        <Button className="main" onClick={onTrain}>
          Choose one
        </Button>
      </>
    );

  if (view.phase === 'draw')
    return (
      <>
        <p>
          {view.event === 'peyote'
            ? 'Is the next card red or black? Guess right to keep it and guess again.'
            : can(me, 'draw_from_player')
              ? `Draw ${cards(view.draws)}, or tap a player to take your first card from them.`
              : can(me, 'draw_from_gear')
                ? `Draw ${cards(view.draws)}, or tap a player to take a gear card instead.`
                : `Start by drawing ${cards(view.draws)}.`}
        </p>
        {view.event === 'peyote' ? (
          [true, false].map((red) => (
            <Button
              key={String(red)}
              className="main"
              onClick={() => {
                onAction({ type: 'guess', red });
              }}
            >
              {red ? 'Red' : 'Black'}
            </Button>
          ))
        ) : (
          <Button
            className="main"
            onClick={() => {
              onAction({ type: 'draw', from: 'deck' });
            }}
          >
            Draw {view.draws}
          </Button>
        )}
        <Powers view={view} onPower={onPower} />
        {can(me, 'draw_from_discard') &&
          view.discardTop &&
          view.event !== 'peyote' &&
          view.event !== 'abandoned_mine' && (
            <div className="extra">
              <Button
                className="sm"
                onClick={() => {
                  onAction({ type: 'draw', from: 'discard' });
                }}
              >
                Take {cardName(view.discardTop.effect)} from the pile first
              </Button>
            </div>
          )}
      </>
    );

  if (view.phase === 'discard') {
    const over = view.hand.length - view.handLimit;
    if (!card)
      return (
        <p>
          You can keep {view.handLimit}. Discard {over} more.
        </p>
      );
    return (
      <>
        <p>
          <b>{cardName(card.effect)}</b> goes to the pile.
        </p>
        <Button
          className="main"
          onClick={() => {
            onAction({ type: 'discard', card: card.id });
          }}
        >
          Discard
        </Button>
      </>
    );
  }

  if (card && move) {
    const ofMine =
      !move.blocked &&
      paid >= move.cost &&
      move.targets?.includes(me.seat) &&
      move.targets.length > 1;
    return (
      <>
        <p>
          {about}
          {spared === -1 && ' Tap a player to leave them out.'}
          {spared !== null && spared >= 0 && ` ${name(spared)} is left out.`}
          {ofMine && ' Tap a player who is lit up, or use it on yourself.'}
        </p>
        {move.blocked ? (
          <em>
            {BLOCKED[move.blocked]}
            {move.blocked === 'no_target' &&
              aiming &&
              ` Your weapon reaches ${String(view.reach)}.`}
          </em>
        ) : move.cost > paid ? (
          <em>
            {card.effect === 'aim'
              ? `Tap the ${cardName('shot')} to play it with.`
              : card.effect === 'switch'
                ? 'Tap the gear you give away.'
                : 'Tap another card to discard with it.'}
          </em>
        ) : aims ? (
          <Button
            className="main"
            disabled={aims.length === 0}
            onClick={() => {
              onGo(aims[0]);
            }}
          >
            {aims.length > 1 ? `Play at ${String(aims.length)}` : 'Play'}
          </Button>
        ) : move.targets?.includes(me.seat) ? (
          <Button
            className="main"
            onClick={() => {
              onGo(me.seat);
            }}
          >
            Use it on me
          </Button>
        ) : move.targets ? (
          <em>
            Tap a player who is lit up{aiming && `. Your weapon reaches ${String(view.reach)}`}
          </em>
        ) : (
          <Button
            className="main"
            onClick={() => {
              onGo();
            }}
          >
            {me.gear.includes(card) ? 'Use' : 'Play'}
          </Button>
        )}
        {aims && move.boost && (
          <small className="extra">
            {aims.length > 1
              ? `This costs ${tokens((aims.length - 1) * move.boost.cost)}.`
              : `Tap 1 player for free, and up to ${String(move.boost.max)} more for 1 token each.`}
          </small>
        )}
        {!move.blocked && move.boost && !aims && (
          <>
            <small className="extra">
              Tokens: {library.boosts[strengthOf(card, me.gear)]}
              {move.boost.max > 1 && ' each time'}.
            </small>
            <span className="seg extra" role="group" aria-label="Tokens to pay">
              {Array.from({ length: move.boost.max + 1 }, (_, times) => (
                <button
                  key={times}
                  type="button"
                  aria-pressed={boost === times}
                  onClick={() => {
                    onBoost(times);
                  }}
                >
                  {times === 0 ? 'Pay none' : `Pay ${String(times * (move.boost?.cost ?? 0))}`}
                </button>
              ))}
            </span>
          </>
        )}
        {card.effect === 'heal' && view.canSell && view.hand.includes(card) && (
          <div className="extra">
            <Button
              className="sm"
              onClick={() => {
                onAction({ type: 'sell', card: card.id });
              }}
            >
              Discard for 1 nugget
            </Button>
          </div>
        )}
      </>
    );
  }
  if (buying)
    return (
      <>
        <p>
          <b>Tap a player who is lit up.</b> {buying}
        </p>
        <Button onClick={onStopBuying}>Back</Button>
      </>
    );
  const ordered = view.hand.find((c) => c.id === view.mustPlay);
  return (
    <>
      <p>
        {ordered
          ? `You have to play ${cardName(ordered.effect)} before your turn ends.`
          : me.ghost
            ? 'You are a ghost, so nothing can hurt you. Your hand goes when the turn ends.'
            : view.dark && !me.drewBlood
              ? 'It is night. Cost somebody health before your next turn, or lose 1 yourself.'
              : view.show === 'miss_susanna' && view.played < 3
                ? `Play ${cards(3 - view.played)} more, or lose 1 health.`
                : 'Tap a card to read it.'}
      </p>
      <Button
        className="main"
        disabled={ordered !== undefined}
        onClick={() => {
          onAction({ type: 'endTurn' });
        }}
      >
        End turn
      </Button>
      <Powers view={view} onPower={onPower} />
    </>
  );
}

/** What to say to somebody who has to throw cards away, and the button for not doing it. */
function tossWords(
  { by, count }: NonNullable<GameView['pending']>,
  who: string,
  gear?: CardEffect,
): { title: string; text: string; skip?: string; go?: string } {
  switch (by) {
    case 'bandidos':
      return {
        title: sentence(cardName(by)),
        text: `Discard ${cards(count)}, or lose 1 health.`,
        skip: 'Lose 1 health',
      };
    case 'poker':
      return {
        title: sentence(cardName(by)),
        text: `Discard a card. ${who} may win it, but an ace spoils the game.`,
      };
    case 'tornado':
      return { title: sentence(cardName(by)), text: 'Discard a card, then draw 2.' };
    case 'card_for_nugget':
      return {
        title: 'A card for gold.',
        text: 'Discard a hand card and get 1 nugget.',
      };
    case 'tribute':
      return {
        title: `${library.characters.tribute.name} holds fewer cards.`,
        text: `Give ${who} one of yours.`,
        go: 'Give',
      };
    case 'tokens_for_card':
      return {
        title: `${who} puts down gear.`,
        text: 'Pay 2 tokens to draw a card?',
        skip: 'No',
        go: 'Pay 2',
      };
    case 'mail_car':
      return {
        title: sentence(cardName(by)),
        text: `Give ${who} one of your cards.`,
        go: 'Give',
      };
    case 'circus_wagon':
      return { title: sentence(cardName(by)), text: 'Discard a hand card.' };
    case 'train_robbery':
      return {
        title: sentence(cardName(by)),
        text: `Hand over ${gear ? cardName(gear) : 'your gear'}, or be shot at?`,
        skip: 'Be shot at',
        go: 'Discard it',
      };
    case 'full_steam':
      return {
        title: 'The end of the line.',
        text: 'How often does the locomotive do its work?',
        skip: 'Not at all',
        go: 'Twice',
      };
    case 'sip_along':
      return {
        title: `${who} drinks.`,
        text: 'Discard a card to regain 1 health too?',
        skip: 'No',
      };
    default:
      return { title: `The ${cardName('shotgun')} hit you.`, text: 'Discard a hand card.' };
  }
}

/** Buttons for the abilities that can be used now. */
function Powers({
  view,
  onPower,
}: {
  view: GameView;
  onPower: (ability: Power['ability']) => void;
}) {
  const ready = view.powers.filter((p) => !p.blocked);
  if (ready.length === 0) return null;
  return (
    <div className="extra">
      {ready.map((p) => (
        <Button
          key={p.ability}
          className="sm"
          onClick={() => {
            onPower(p.ability);
          }}
        >
          {library.powers[p.ability]?.button}
        </Button>
      ))}
    </div>
  );
}
