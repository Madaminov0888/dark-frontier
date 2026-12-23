import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

const PATHS = {
  back: <path d="M15 4 7 12l8 8" />,
  help: (
    <path d="M9 9a3 3 0 1 1 4.500 2.600C12.500 12.300 12 13 12 14.500M12 18.500h.01M12 2.500a9.500 9.500 0 1 0 0 19 9.500 9.500 0 0 0 0-19" />
  ),
  cards: <path d="M4 7l9-3 6 14-9 3ZM8 9l3 8" />,
  gear: (
    <>
      <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
      <circle cx="16" cy="7" r="3" />
      <circle cx="8" cy="17" r="3" />
    </>
  ),
  chat: <path d="M3 5h18v11H11l-5 5v-5H3Z" />,
  log: <path d="M5 6h14M5 12h14M5 18h9" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="4" />,
  copy: <path d="M9 9h11v12H9ZM5 15H4V3h11v2" />,
  star: (
    <path d="m12 2 3 7 7 .6-5.400 4.700 1.700 7.200L12 17.500 5.700 21.500l1.700-7.200L2 9.600 9 9Z" />
  ),
  book: <path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1ZM12 6v14" />,
  check: <path d="m4 13 5 6L20 5" />,
  x: <path d="m5 5 14 14M19 5 5 19" />,
  eye: (
    <>
      <path d="M2 12c5-8 15-8 20 0-5 8-15 8-20 0Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  cpu: <path d="M6 6h12v12H6ZM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />,
  lock: <path d="M5 11h14v10H5ZM8 11V7a4 4 0 0 1 8 0v4" />,
  heal: <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z" />,
  sound: <path d="M4 9h4l5-4v14l-5-4H4ZM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11" />,
  mute: <path d="M4 9h4l5-4v14l-5-4H4ZM17 9.500l5 5M22 9.500l-5 5" />,
};
export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

export function Button({ className = '', ...rest }: ButtonProps) {
  return <button type="button" className={`btn ${className}`} {...rest} />;
}

export function IconButton({
  icon,
  label,
  ...rest
}: ButtonProps & { icon: IconName; label: string }) {
  return (
    <button type="button" className="ib" aria-label={label} {...rest}>
      <Icon name={icon} />
    </button>
  );
}

export function Pips({ value, of }: { value: number; of: number }) {
  return (
    <span className="pips" role="img" aria-label={`${String(value)} of ${String(of)} health`}>
      {Array.from({ length: of }, (_, i) => (
        <i key={i} className={i < value ? 'on' : ''} />
      ))}
    </span>
  );
}

export function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      className="swb"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => {
        onChange(!checked);
      }}
    >
      <i className="sw" />
    </button>
  );
}

/** A panel from the bottom of the screen. Without `onClose` the person has to choose something. */
export function Sheet({
  title,
  className = '',
  onClose,
  children,
}: {
  title: string;
  className?: string;
  onClose?: (() => void) | undefined;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (before instanceof HTMLElement && before.isConnected)
        before.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div
      className="veil"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div
        ref={box}
        className={`sheet ${className}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <header>
          <h2>{title}</h2>
          {onClose && <IconButton icon="x" label="Close" onClick={onClose} />}
        </header>
        {children}
      </div>
    </div>
  );
}

export function TopBar({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <header className="top">
      <IconButton icon="back" label="Back" onClick={onBack} />
      <h1>{title}</h1>
    </header>
  );
}

/** A full-screen message for loading and trouble. */
export function Notice({
  title,
  text,
  picture,
  children,
}: {
  title: string;
  text?: string;
  picture?: string;
  children?: ReactNode;
}) {
  return (
    <div className="full" role="alertdialog" aria-label={title}>
      <div className="empty-state">
        {picture && <img src={picture} alt="" />}
        <h2>{title}</h2>
        {text && <p>{text}</p>}
        {children}
      </div>
    </div>
  );
}
