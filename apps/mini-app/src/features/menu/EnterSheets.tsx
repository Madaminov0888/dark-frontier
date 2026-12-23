import { MAX_NAME_LENGTH } from '@dark-frontier/shared-contracts';
import { useState } from 'react';
import { Button, Sheet } from '../../ui/ui';

/** Asked only outside Telegram, where nothing says who the person is. */
export function NameSheet({
  onName,
  onClose,
}: {
  onName: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  return (
    <Sheet title="What do they call you?" onClose={onClose}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim()) onName(name.trim());
        }}
      >
        <input
          aria-label="Your name"
          autoFocus
          autoComplete="nickname"
          maxLength={MAX_NAME_LENGTH}
          placeholder="Your name"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
        <Button type="submit" className="main" disabled={!name.trim()}>
          Continue
        </Button>
      </form>
    </Sheet>
  );
}

export function CodeSheet({
  error,
  onCode,
  onClose,
}: {
  error: string;
  onCode: (code: string) => void;
  onClose: () => void;
}) {
  const [code, setCode] = useState('');
  return (
    <Sheet title="Join a room" onClose={onClose}>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (code.length === 4) onCode(code);
        }}
      >
        <input
          className="code-input"
          aria-label="Room code"
          autoFocus
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={4}
          placeholder="4 letters"
          value={code}
          onChange={(event) => {
            setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''));
          }}
        />
        <p className="err" role="alert">
          {error}
        </p>
        <Button type="submit" className="main" disabled={code.length !== 4}>
          Join
        </Button>
      </form>
    </Sheet>
  );
}
