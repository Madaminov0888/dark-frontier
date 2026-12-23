import { library } from '@dark-frontier/game-content';
import { weaponRange, type PlayerView, type Role } from '@dark-frontier/game-domain';
import type { MemberView, Person } from '@dark-frontier/shared-contracts';
import { face, gearNote, picture } from '../../design/design';
import { Avatar } from '../../ui/people';
import { useScreen } from '../../ui/screen';
import { Icon, Pips } from '../../ui/ui';
import { cardName, roleName } from './words';

/** Roles that are usually nobody else's business. */
export const HIDDEN: readonly (Role | null)[] = ['deputy', 'outlaw', 'renegade'];

/** The place at the bottom edge: face, health, role and roomy gear cards. */
export function Mine({
  player: p,
  secret,
  person,
  onSelf,
  onRole,
}: {
  player: PlayerView;
  /** Nobody else knows this role. */
  secret: boolean;
  /** Who sits here, when somebody else watches. */
  person: MemberView | Person | null;
  onSelf: () => void;
  onRole: () => void;
}) {
  const { wide } = useScreen();
  const weapon = p.gear.find((c) => weaponRange(c.effect) !== undefined);
  const others = p.gear.filter((c) => c !== weapon);
  const { name, range } = library.startingWeapon;
  const rows = [
    weapon
      ? {
          key: weapon.id,
          art: weapon.effect,
          name: cardName(weapon.effect),
          note: gearNote(weapon.effect),
        }
      : { key: -1, art: 'weapon_2', name, note: `Range ${String(range)}` },
    ...others.map((c) => ({
      key: c.id,
      art: c.effect,
      name: cardName(c.effect),
      note: gearNote(c.effect),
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
      <ul className="rig">
        {rows.map((row) => (
          <li key={row.key}>
            <button type="button" title={row.note} onClick={onSelf}>
              <img src={picture(`card-${row.art}`)} alt="" />
              <span>
                <b>{row.name}</b>
                <small>{row.note}</small>
              </span>
            </button>
          </li>
        ))}
        {others.length === 0 && <li className="none">No passives yet</li>}
      </ul>
    </div>
  );
}
