import { MAX_CHAT_LENGTH, type RoomView } from '@dark-frontier/shared-contracts';
import { useEffect, useRef, useState } from 'react';
import type { RoomClient } from '../../net/client';
import { Button, Sheet } from '../../ui/ui';

export function ChatSheet({
  client,
  room,
  onClose,
}: {
  client: RoomClient;
  room: RoomView;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const last = room.chat.at(-1)?.id;
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [last]);

  return (
    <Sheet title="Chat" onClose={onClose}>
      <div className="chatlog" ref={log}>
        {room.chat.map((line) =>
          line.by === null ? (
            <p key={line.id} className="room-note">
              {line.text}
            </p>
          ) : (
            <p key={line.id} className={line.by === room.you ? 'mine' : ''}>
              <b>{line.by === room.you ? 'You' : line.name}</b>
              {line.text}
            </p>
          ),
        )}
      </div>
      <form
        id="cf"
        onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim()) return;
          client.send({ type: 'chat.send', text });
          setText('');
        }}
      >
        <input
          aria-label="Message"
          autoComplete="off"
          maxLength={MAX_CHAT_LENGTH}
          placeholder="Say something"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
        <Button type="submit" className="main sm">
          Send
        </Button>
      </form>
    </Sheet>
  );
}
