import { library, rulesFor } from '@dark-frontier/game-content';
import {
  extraCost,
  PREY,
  stopsShot,
  weaponRange,
  type Card,
  type CardEffect,
  type GameView,
  type PlayerView,
} from '@dark-frontier/game-domain';
import type { LoggedEvent, MemberView } from '@dark-frontier/shared-contracts';
import { picture, pipText } from '../../design/design';
import { Button, Sheet } from '../../ui/ui';
import { ModeRules } from '../lobby/ModePicker';
import { Tokens } from './Tokens';
import { VerdictText } from './VerdictText';
import { cardName, describe, distanceWhy, presence, roleName, type NameOf, verdict } from './words';

const { characters, cards, roles, startingWeapon } = library;

function CharacterCard({ player }: { player: PlayerView }) {
  const { name, text } = characters[player.character];
  return (
    <div className="cc">
      <img src={window.Cards.person(player.character)} alt={`${name}. ${text}`} draggable={false} />
    </div>
  );
}

function GearList({ player }: { player: PlayerView }) {
  const armed = player.gear.some((c) => weaponRange(c.effect) !== undefined);
  return (
    <>
      <h3>Gear in play</h3>
      <ul className="list">
        {!armed && (
          <li>
            <img src={picture('card-weapon_2')} alt="" />
            <span>
              <b>{startingWeapon.name}</b>
              <small>Weapon, range 1. Everyone starts with one.</small>
            </span>
          </li>
        )}
        {player.gear.map((c, i) => (
          <li key={c.id}>
            <img src={picture(`card-${c.effect}`)} alt="" />
            <span>
              <b>{cardName(c.effect)}</b>
              {(player.loads[i] ?? 0) > 0 && <Tokens count={player.loads[i] ?? 0} />}
              <small>
                {player.fresh.includes(c.id) && 'Not ready until the next turn. '}
                {cards[c.effect].text}
              </small>
            </span>
          </li>
        ))}
        {player.goods.map((effect) => (
          <li key={effect}>
            <img src={picture(`goods-${effect}`)} alt="" />
            <span>
              <b>{library.goods[effect].name}</b>
              <small>{library.goods[effect].text}</small>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function CardList({ cards: list }: { cards: readonly Card[] }) {
  return (
    <ul className="list">
      {list.map((c) => (
        <li key={c.id}>
          <img src={picture(`card-${c.effect}`)} alt="" />
          <span>
            <b>
              {cardName(c.effect)} {pipText(c)}
            </b>
            <small>{cards[c.effect].text}</small>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Cards that one player can make another one play. */
export function NameSheet({
  view,
  name,
  onPick,
  onClose,
}: {
  view: GameView;
  name: string;
  onPick: (effect: CardEffect) => void;
  onClose: () => void;
}) {
  const known = [...new Set(rulesFor(view.packs, view.mode).deck.map((c) => c.effect))].filter(
    (effect) =>
      !stopsShot(effect) &&
      extraCost(effect) === 0 &&
      effect !== 'escape' &&
      effect !== 'saved' &&
      effect !== 'ghost',
  );
  return (
    <Sheet title={`What must ${name} play?`} onClose={onClose}>
      <p>If they do not have it, or it does nothing now, everyone sees their hand.</p>
      <div className="names">
        {known.map((effect) => (
          <button
            key={effect}
            type="button"
            onClick={() => {
              onPick(effect);
            }}
          >
            <img src={picture(`card-${effect}`)} alt="" />
            <b>{cardName(effect)}</b>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

function AwayNote({ member: m }: { member: MemberView | undefined }) {
  const state = presence(m);
  if (state === 'here' || m?.bot) return null;
  return (
    <p className="state">
      {state === 'computer' ? (
        <b>The computer plays this hand for now.</b>
      ) : (
        <>
          <b>Away.</b>{' '}
          {m?.missed ? 'They missed the last turn. After one more they lose the seat.' : ''}
        </>
      )}
    </p>
  );
}

export function PlayerSheet({
  player: p,
  title,
  you,
  reach,
  member,
  onClose,
}: {
  player: PlayerView;
  title: string;
  you: boolean;
  /** How far the viewer's weapon shoots. */
  reach: number;
  /** `undefined` when that person has left the room. */
  member: MemberView | undefined;
  onClose: () => void;
}) {
  const role =
    p.role === null
      ? 'Role hidden.'
      : p.role === 'sheriff' || p.role === 'legend'
        ? `The ${roleName(p.role)}. This role is public.`
        : p.role === 'loner'
          ? 'Rides alone.'
          : `Role: ${roleName(p.role)}.`;
  return (
    <Sheet title={title} onClose={onClose}>
      {p.alive && !you && <AwayNote member={member} />}
      <CharacterCard player={p} />
      {p.borrowed.map((ability) => (
        <p key={ability} className="state">
          <b>
            {p.character === 'two_faces' ? 'Can do what' : 'Borrowed from'}{' '}
            {characters[ability].name}
            {p.character === 'two_faces' ? ' can.' : '.'}
          </b>{' '}
          {characters[ability].text}
        </p>
      ))}
      {!you && (
        <p>
          {role}{' '}
          {p.alive && `Holds ${String(p.handCount)} ${p.handCount === 1 ? 'card' : 'cards'}.`}
        </p>
      )}
      {p.distance !== null && (
        <ul className="reach">
          <li className={p.inReach ? 'yes' : ''}>
            <b>{p.inReach ? 'You can shoot them.' : 'You can’t shoot them.'}</b> Distance{' '}
            {p.distance} ({distanceWhy(p)}), and your weapon reaches {reach}.
          </li>
          <li className={p.reachesYou ? 'yes' : ''}>
            <b>{p.reachesYou ? 'They can shoot you.' : 'They can’t shoot you.'}</b> You are at
            distance {p.back} from them.
          </li>
        </ul>
      )}
      {p.open && p.open.length > 0 && (
        <>
          <h3>Hand</h3>
          <CardList cards={p.open} />
        </>
      )}
      <GearList player={p} />
    </Sheet>
  );
}

export function RoleSheet({
  view,
  player,
  secret,
  name,
  opening = false,
  onClose,
}: {
  view: GameView;
  player: PlayerView;
  /** Nobody else knows this role. */
  secret: boolean;
  name: NameOf;
  /** The match has just been dealt, and this comes up by itself. */
  opening?: boolean;
  onClose: () => void;
}) {
  if (!player.role) return null;
  const duel = view.players.length === 2;
  // Three players without a sheriff hunt each other in a ring.
  const prey = view.mode === 'classic' && view.players.length === 3 ? PREY[player.role] : undefined;
  const sheriff = view.players.find((p) => p.role === 'sheriff' && p !== player);
  const own = picture(`role-${player.role}`);
  return (
    <Sheet title="Your role" className="role-sheet" onClose={onClose}>
      <div className="big">
        <img src={own || picture(`mode-${view.mode}`)} alt="" />
      </div>
      <h3>{roles[player.role].name}</h3>
      <p>
        {duel
          ? 'This is a duel. Be the last one standing.'
          : prey
            ? `Take out the ${roles[prey].name} yourself and you win at once. If somebody else does it, be the last one standing. Everyone can see every role.`
            : roles[player.role].text}
      </p>
      {opening && sheriff && (
        <p>
          {name(sheriff.seat)} is the {roles.sheriff.name}.
        </p>
      )}
      {secret && <p className="hint">Only you can see this.</p>}
      {view.mode !== 'classic' && <ModeRules mode={view.mode} />}
      {opening && (
        <div className="stack">
          <Button className="main" onClick={onClose}>
            Got it
          </Button>
        </div>
      )}
    </Sheet>
  );
}

/** What to take or remove. A hand card is always picked at random. */
export function LootSheet({
  player,
  name,
  verb,
  onPick,
  onClose,
}: {
  player: PlayerView;
  name: string;
  verb: 'Take' | 'Remove';
  onPick: (pick: 'hand' | number) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={`${verb} from ${name}`} onClose={onClose}>
      <ul className="list">
        {player.handCount > 0 && (
          <li>
            <img src={window.Cards.backUrl} alt="" />
            <span>
              <b>A hand card</b>
              <small>Picked at random</small>
            </span>
            <Button
              className="sm"
              onClick={() => {
                onPick('hand');
              }}
            >
              {verb}
            </Button>
          </li>
        )}
        {player.gear.map((c) => (
          <li key={c.id}>
            <img src={picture(`card-${c.effect}`)} alt="" />
            <span>
              <b>{cardName(c.effect)}</b>
              <small>{cards[c.effect].text}</small>
            </span>
            <Button
              className="sm"
              aria-label={`${verb} ${cardName(c.effect)}`}
              onClick={() => {
                onPick(c.id);
              }}
            >
              {verb}
            </Button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

export function LogSheet({
  log,
  you,
  name,
  onClose,
}: {
  log: LoggedEvent[];
  you: number | null;
  name: NameOf;
  onClose: () => void;
}) {
  const lines = log.flatMap(({ seq, round, event }) => {
    const text = describe(event, you, name);
    return text === null ? [] : [{ seq, round, text, end: verdict(event) }];
  });
  return (
    <Sheet title="What happened" onClose={onClose}>
      <ul className="log">
        {lines.reverse().map((line) => (
          <li key={line.seq}>
            <small>Round {line.round}</small>
            <span>
              {line.text} {line.end && <VerdictText verdict={line.end} />}
            </span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
