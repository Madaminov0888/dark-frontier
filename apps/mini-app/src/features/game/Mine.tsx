import { library } from '@dark-frontier/game-content';
import {
  isCharged,
  isDelayed,
  weaponRange,
  type Card,
  type PlayerView,
  type Role,
} from '@dark-frontier/game-domain';
import type { MemberView, Person } from '@dark-frontier/shared-contracts';
import { face, gearNote, picture } from '../../design/design';
import { Avatar } from '../../ui/people';
import { useScreen } from '../../ui/screen';
import { Icon, Pips } from '../../ui/ui';
import { Nuggets } from './Market';
import { Tokens } from './Tokens';
import { cardName, roleName } from './words';

interface Row {
  key: number;
  art: string;
  name: string;
  note: string;
  /** Used up on a later turn. */
  later?: boolean;
  ready?: boolean;
  /** Tokens on it. */
  load?: number;
}
/** Roles that are usually nobody else's business. */
export const HIDDEN: readonly (Role | null)[] = ['deputy', 'outlaw', 'renegade'];

/** The place at the bottom edge: face, health, role and roomy gear cards. */
export function Mine({
  player: p,
  gold,
  armed,
  secret,
  person,
  selected,
  live,
  onSelf,
  onGear,
  onRole,
}: {
  player: PlayerView;
  /** Whether nuggets are in the game. */
  gold: boolean;
  /** Whether load tokens are. */
  armed: boolean;
  /** Nobody else knows this role. */
  secret: boolean;
  /** Who sits here, when somebody else watches. */
  person: MemberView | Person | null;
  selected: number[];
  /** Cards that can be used right now, from the hand or from here. */
  live: number[];
  onSelf: () => void;
  /** A tap on gear that is used up when its time comes. */
  onGear: (card: number) => void;
  onRole: () => void;
}) {
  const { wide } = useScreen();
  const weapon = p.gear.find((c) => weaponRange(c.effect) !== undefined);
  const others = p.gear.filter((c) => c !== weapon);
  const total = p.gear.length + p.goods.length + (weapon ? 0 : 1);
  const { name, range } = library.startingWeapon;
  const loadOf = (c: Card) => (isCharged(c.effect) ? (p.loads[p.gear.indexOf(c)] ?? 0) : 0);
  const rows: Row[] = [
    weapon
      ? {
          key: weapon.id,
          art: weapon.effect,
          name: cardName(weapon.effect),
          note: gearNote(weapon.effect),
          load: loadOf(weapon),
        }
      : { key: -1, art: 'weapon_2', name, note: `Range ${String(range)}` },
    ...others.map((c) => ({
      key: c.id,
      art: c.effect,
      name: cardName(c.effect),
      note: p.fresh.includes(c.id) ? 'From your next turn' : gearNote(c.effect),
      later: isDelayed(c.effect),
      load: loadOf(c),
      ready: live.includes(c.id) && !p.fresh.includes(c.id),
    })),
  ];
  return (
    <div id="mine">
      <button
        type="button"
        className="mf"
        aria-label={person ? person.name : 'Your character'}
        onClick={onSelf}
      >
        <img src={wide ? window.Cards.person(p.character) : face(p.character)} alt="" />
      </button>
      <div>
        <b>
          {person ? (
            <>
              <Avatar person={person} bot={'bot' in person && person.bot} />
              {person.name}
            </>
          ) : (
            library.characters[p.character].name
          )}
        </b>
        <Pips value={p.hp} of={p.maxHp} />
        {gold && <Nuggets count={p.nuggets} />}
        {armed && <Tokens count={p.tokens} />}
      </div>
      {(!person || p.role === 'sheriff' || p.role === 'legend') && (
        <button
          type="button"
          className={`role ${p.role === 'red' || p.role === 'blue' ? `sash-${p.role}` : ''}`}
          aria-label={person && p.role ? roleName(p.role) : 'Your role'}
          onClick={person ? onSelf : onRole}
        >
          <Icon name={secret ? 'lock' : 'star'} />
          <small>{p.role && (person || !secret) ? roleName(p.role) : 'Role'}</small>
        </button>
      )}
      <ul className={`rig ${total > (wide ? 2 : 4) ? 'many' : ''}`}>
        {rows.map((row) => (
          <li
            key={row.key}
            className={`${row.later ? 'later' : ''} ${row.ready ? 'ready' : ''} ${selected.includes(row.key) ? 'on' : ''}`}
          >
            <button
              type="button"
              title={row.note}
              aria-pressed={row.ready ? selected.includes(row.key) : undefined}
              onClick={
                row.ready
                  ? () => {
                      onGear(row.key);
                    }
                  : onSelf
              }
            >
              <img src={picture(`card-${row.art}`)} alt="" />
              <span>
                <b>{row.name}</b>
                <small>{row.note}</small>
              </span>
              {row.load ? <Tokens count={row.load} /> : null}
            </button>
          </li>
        ))}
        {p.goods.map((effect) => (
          <li key={effect} className="goods">
            <button type="button" title={library.goods[effect].text} onClick={onSelf}>
              <img src={picture(`goods-${effect}`)} alt="" />
              <span>
                <b>{library.goods[effect].name}</b>
                <small>{library.goods[effect].short}</small>
              </span>
            </button>
          </li>
        ))}
        {others.length + p.goods.length === 0 && <li className="none">No passives yet</li>}
      </ul>
    </div>
  );
}
