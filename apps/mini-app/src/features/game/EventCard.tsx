import { library } from '@dark-frontier/game-content';
import type { EventEffect } from '@dark-frontier/game-domain';
import { useEffect, useState } from 'react';
import { picture } from '../../design/design';
import { Sheet } from '../../ui/ui';

/** The same length as the animation of `.newevent` in beta.css. */
const SHOW_MS = 3_200;

/** The event that counts now, always on the table. A new one shows itself large first. */
export function EventTag({ event, onOpen }: { event: EventEffect; onOpen: () => void }) {
  const { name, text } = library.events[event];
  const [fresh, setFresh] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => {
      setFresh(false);
    }, SHOW_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  return (
    <>
      <button
        className="event"
        type="button"
        aria-label={`Event: ${name}. ${text}`}
        onClick={onOpen}
      >
        <img src={picture(`event-${event}`)} alt="" />
        <span>
          <b>{name}</b>
          <small>{text}</small>
        </span>
      </button>
      {fresh && (
        <div className="newevent" aria-hidden="true">
          <img src={picture(`event-${event}`)} alt="" />
          <b>{name}</b>
          <p>{text}</p>
        </div>
      )}
    </>
  );
}

export function EventSheet({
  event,
  left,
  onClose,
}: {
  event: EventEffect;
  /** Events that are still to come. */
  left: number;
  onClose: () => void;
}) {
  const { name, text } = library.events[event];
  return (
    <Sheet title={name} onClose={onClose}>
      <img className="event-art" src={picture(`event-${event}`)} alt="" />
      <p>{text}</p>
      <p className="hint">
        {left === 0
          ? 'This is the last event. It stays until the end.'
          : `It counts for everyone until the next event. ${left === 1 ? '1 event is' : `${String(left)} events are`} still to come.`}
      </p>
    </Sheet>
  );
}
