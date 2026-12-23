import { library } from '@dark-frontier/game-content';
import type { Card, GameAction, GameView } from '@dark-frontier/game-domain';
import type { ReactNode } from 'react';
import { Button } from '../../ui/ui';
import { cardName, type NameOf } from './words';

type Move = GameView['moves'][number];

const BLOCKED: Record<NonNullable<Move['blocked']>, string> = {
  shot_limit: `You already played ${cardName('shot')} this turn.`,
  no_target: 'No one is close enough.',
  full_health: 'You are at full health.',
  two_left: 'It does nothing with 2 players left.',
  response_only: 'Keep this for when you are shot.',
  duplicate: 'You already have one in play.',
};
const CHECKS: Record<'barrel' | 'jail' | 'dynamite', string> = {
  barrel: 'A heart stops the shot.',
  jail: 'A heart sets you free. Anything else skips this turn.',
  dynamite: 'A spade from 2 to 9 costs 3 health.',
};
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
  trade: number[] | null;
  onTrade: (trade: number[] | null) => void;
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
  onAction,
  onResults,
}: Parameters<typeof ActBar>[0]): ReactNode {
  const { pending: w } = view;
  const me = view.you === null ? null : view.players[view.you];
  const about = card && (
    <>
      <b>{sentence(cardName(card.effect))}</b> {library.cards[card.effect].text}
    </>
  );

  const aiming =
    card?.effect === 'shot' ||
    (card?.effect === 'dodge' && me?.character === 'swap_shot_and_dodge');

  if (view.result)
    return (
      <>
        <p>The game is over.</p>
        <Button className="main" onClick={onResults}>
          See the result
        </Button>
      </>
    );

  if (w && asked) {
    const holds = [
      ...new Set(
        view.hand.filter((c) => view.answers.includes(c.id)).map((c) => cardName(c.effect)),
      ),
    ];
    const who = w.source === null ? '' : name(w.source);
    const lead =
      w.kind === 'dying'
        ? 'You are about to go out.'
        : w.kind === 'duel'
          ? `${cardName('duel')} with ${who}. Your turn to shoot.`
          : w.attack === 'mass_shot_discard'
            ? `${sentence(cardName('mass_shot_discard'))} Shoot back.`
            : `${who} shoots at you.`;
    const need = w.needed > 1 ? ` It takes ${String(w.needed)} to stop this.` : '';
    return (
      <>
        {seconds !== null && (
          <i className="ct big" aria-hidden="true">
            {seconds}
          </i>
        )}
        <p>
          <b>{me && me.hp <= 1 && w.kind !== 'dying' ? 'This one would take you out.' : lead}</b>
          {need}{' '}
          {holds.length > 0
            ? `Tap ${holds.join(' or ')} to play it, or take the hit.`
            : 'Nothing to play, but the others can’t tell.'}
        </p>
        <Button
          className="main"
          onClick={() => {
            onAction({ type: 'pass', pending: w.id });
          }}
        >
          End turn
        </Button>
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
              ? `${sentence(cardName(w.test))} Tap the deck to check.`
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
            (w.kind === 'keep'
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
          {w.kind === 'keep' ? 'Put back' : 'Take'}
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
          {name(w.target)} checks {sentence(cardName(w.test))}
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
            : 'has 5 seconds to answer.'}
      </p>
    );
  if (!myTurn) return <p>{name(view.turn)} is thinking.</p>;

  if (view.phase === 'draw')
    return (
      <>
        <p>
          {me.character === 'draw_from_player'
            ? `Draw ${String(view.draws)} cards, or tap a player to take your first card from them.`
            : `Start by drawing ${String(view.draws)} cards.`}
        </p>
        <Button
          className="main"
          onClick={() => {
            onAction({ type: 'draw', from: 'deck' });
          }}
        >
          Draw {view.draws}
        </Button>
        {me.character === 'draw_from_discard' && view.discardTop && (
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

  if (card && move)
    return (
      <>
        <p>{about}</p>
        {move.blocked ? (
          <em>
            {BLOCKED[move.blocked]}
            {move.blocked === 'no_target' &&
              aiming &&
              ` Your weapon reaches ${String(view.reach)}.`}
          </em>
        ) : move.targets ? (
          <em>
            Tap a player who is lit up{aiming && `. Your weapon reaches ${String(view.reach)}`}
          </em>
        ) : (
          <Button
            className="main"
            onClick={() => {
              onAction({ type: 'play', card: card.id });
            }}
          >
            Play
          </Button>
        )}
      </>
    );
  return (
    <>
      <p>
        {view.dark && !me.drewBlood
          ? 'It is night. Cost somebody health before your next turn, or lose 1 yourself.'
          : 'Tap a card to read it.'}
      </p>
      <Button
        className="main"
        onClick={() => {
          onAction({ type: 'endTurn' });
        }}
      >
        End turn
      </Button>
    </>
  );
}
