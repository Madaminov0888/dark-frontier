import type { ChatLine, Person, RoomView } from '@dark-frontier/shared-contracts';
import { useEffect, useState } from 'react';
import { Icon, Sheet } from './ui';

const TINTS = 5;
const NEWS_MS = 2_600;
const STACKED = 3;

/** A round Telegram photo, or the first letter of the name. Characters keep their square portraits. */
export function Avatar({
  person: { name, photo },
  size = '',
  bot = false,
}: {
  person: Pick<Person, 'name' | 'photo'>;
  size?: '' | 'mid' | 'big';
  bot?: boolean;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  const tint = ((name.codePointAt(0) ?? 0) + name.length) % TINTS;
  const picture = photo !== null && photo !== broken;
  return (
    <span className={`av ${size} ${bot ? 'cpu' : `tint-${String(tint)}`}`} aria-hidden="true">
      {bot ? (
        <Icon name="cpu" />
      ) : picture ? (
        <img
          src={photo}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => {
            setBroken(photo);
          }}
        />
      ) : (
        String.fromCodePoint(name.codePointAt(0) ?? 63)
      )}
    </span>
  );
}

export function AvatarStack({ people }: { people: Person[] }) {
  return (
    <span className="avs">
      {people.slice(-STACKED).map((person) => (
        <Avatar key={person.id} person={person} />
      ))}
    </span>
  );
}

/** One short notice at a time when somebody comes, goes or becomes the host. */
export function News({ room, raised }: { room: RoomView; raised: boolean }) {
  const [seen, setSeen] = useState(room.chat.at(-1)?.id ?? 0);
  const next = room.chat.find((line) => line.id > seen && line.about);
  const id = next?.id;
  useEffect(() => {
    if (id === undefined) return;
    const timer = setTimeout(() => {
      setSeen(id);
    }, NEWS_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [id]);
  if (!next?.about) return null;
  return (
    <div key={next.id} className={`news ${raised ? 'up' : ''}`} role="status">
      <Avatar person={next.about} />
      <p>{sentence(next, room.you)}</p>
    </div>
  );
}

const TO_YOU: Record<string, string> = {
  'is the host now.': 'are the host now.',
  'missed a turn.': 'missed a turn. Miss the next one and you lose your seat.',
};

function sentence({ about, text }: ChatLine, you: string) {
  if (!about) return text;
  const what = text.slice(about.name.length + 1);
  const own = about.id === you;
  return (
    <>
      <b>{own ? 'You' : about.name}</b> {(own && TO_YOU[what]) || what}
    </>
  );
}

export function WatchersSheet({ people, onClose }: { people: Person[]; onClose: () => void }) {
  return (
    <Sheet title="Watching" onClose={onClose}>
      <ul className="list">
        {people.map((person) => (
          <li key={person.id}>
            <Avatar person={person} size="mid" />
            <span>
              <b>{person.name}</b>
              <small>Sees the table, not the hands or hidden roles</small>
            </span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
