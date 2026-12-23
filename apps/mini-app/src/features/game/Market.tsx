import { library } from '@dark-frontier/game-content';
import {
  CRACK_FEE,
  goods,
  type CardEffect,
  type GameView,
  type GoodsEffect,
} from '@dark-frontier/game-domain';
import { picture } from '../../design/design';
import { Button, Sheet } from '../../ui/ui';
import { cardName, type NameOf } from './words';

/** One way to use goods that are being bought. */
export interface Buying {
  slot: number;
  as: CardEffect | null;
}

export function Nuggets({ count }: { count: number }) {
  return (
    <span className="gold" aria-label={count === 1 ? '1 nugget' : `${String(count)} nuggets`}>
      <i aria-hidden="true" />
      {count}
    </span>
  );
}

/** The goods on offer, always on the table. */
export function MarketTag({ view, onOpen }: { view: GameView; onOpen: () => void }) {
  const mine = view.you === null ? null : view.players[view.you];
  const open = view.offers.some((o) => !o.blocked);
  return (
    <button
      id="market"
      type="button"
      className={open ? 'open' : ''}
      aria-label={`Goods on offer: ${view.market.map((g) => library.goods[g].name).join(', ')}`}
      onClick={onOpen}
    >
      {[...view.market, ...(view.bargain ? [view.bargain] : [])].map((effect, slot) => (
        <span key={slot}>
          <img src={picture(`goods-${effect}`)} alt="" />
          <b>{library.goods[effect].name}</b>
          <Nuggets count={slot < view.market.length ? goods[effect].cost : 0} />
        </span>
      ))}
      {mine && (
        <em>
          You have <Nuggets count={mine.nuggets} />
        </em>
      )}
    </button>
  );
}

const WHY: Partial<Record<NonNullable<GameView['offers'][number]['blocked']>, string>> = {
  no_nuggets: 'Too expensive for now.',
  duplicate: 'You already have one.',
  full_health: 'You are at full health.',
  no_target: 'It would do nothing now.',
  event: 'A ghost can’t buy.',
};

export function MarketSheet({
  view,
  name,
  onBuy,
  onCrack,
  onClose,
}: {
  view: GameView;
  name: NameOf;
  onBuy: (way: Buying, needsTarget: boolean) => void;
  onCrack: (seat: number, goods: GoodsEffect) => void;
  onClose: () => void;
}) {
  const me = view.you === null ? null : view.players[view.you];
  const shopping = view.offers.length > 0;
  const list = [
    ...view.market.map((effect, slot) => ({ effect, slot })),
    ...(view.bargain ? [{ effect: view.bargain, slot: 3 }] : []),
  ];
  const others = view.players.flatMap((p) =>
    p.alive && p.seat !== view.you ? p.goods.map((effect) => ({ seat: p.seat, effect })) : [],
  );
  return (
    <Sheet title="The counter" onClose={onClose}>
      <p>
        {me && (
          <>
            You have <Nuggets count={me.nuggets} />.{' '}
          </>
        )}
        Each health you cost another player earns 1. In your turn you can also discard{' '}
        {cardName('heal')} for 1.
      </p>
      <ul className="list goods">
        {list.map(({ effect, slot }) => {
          const offer = view.offers.find((o) => o.slot === slot);
          return (
            <li key={slot}>
              <img src={picture(`goods-${effect}`)} alt="" />
              <span>
                <b>
                  {library.goods[effect].name}{' '}
                  <Nuggets count={offer?.price ?? (slot < 3 ? goods[effect].cost : 0)} />
                </b>
                <small>
                  {goods[effect].stays ? 'You keep it. ' : 'Used at once. '}
                  {library.goods[effect].text}
                </small>
                {offer?.blocked && <em>{WHY[offer.blocked]}</em>}
                {offer && !offer.blocked && (
                  <span className="ways">
                    {offer.ways.map((way) => (
                      <Button
                        key={way.as}
                        className="sm"
                        onClick={() => {
                          onBuy({ slot, as: way.as }, way.targets !== null);
                        }}
                      >
                        {way.as ? cardName(way.as) : 'Buy'}
                      </Button>
                    ))}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {!shopping && <p className="hint">You can buy in your own turn, after you draw.</p>}
      {others.length > 0 && (
        <>
          <h3>What the others bought</h3>
          <ul className="list">
            {others.map(({ seat, effect }) => {
              const price = goods[effect].cost + CRACK_FEE;
              return (
                <li key={`${String(seat)}${effect}`}>
                  <img src={picture(`goods-${effect}`)} alt="" />
                  <span>
                    <b>
                      {name(seat)}: {library.goods[effect].name}
                    </b>
                    <small>{library.goods[effect].text}</small>
                  </span>
                  {shopping && (
                    <Button
                      className="sm"
                      disabled={!me || me.nuggets < price}
                      aria-label={`Pay ${String(price)} to discard it`}
                      onClick={() => {
                        onCrack(seat, effect);
                      }}
                    >
                      Discard for {price}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Sheet>
  );
}
