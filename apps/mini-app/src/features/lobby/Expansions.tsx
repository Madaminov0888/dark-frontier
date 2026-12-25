import { expansions } from '@dark-frontier/game-content';
import type { PackId } from '@dark-frontier/game-domain';
import { useState } from 'react';
import { picture } from '../../design/design';
import { Icon, Sheet } from '../../ui/ui';

/** The lobby's row about expansions. The host can switch each one, everybody can read about them. */
export function Expansions({
  packs,
  onChange,
}: {
  packs: readonly PackId[];
  /** Left out for people who are not the host. */
  onChange?: ((packs: PackId[]) => void) | undefined;
}) {
  const [open, setOpen] = useState(false);
  if (expansions.length === 0) return null;
  const on = expansions.filter((e) => packs.includes(e.manifest.id));
  return (
    <>
      <button
        type="button"
        className="setup expansions"
        onClick={() => {
          setOpen(true);
        }}
      >
        <span>
          <b>Expansions</b>
          <small>
            {on.length ? on.map((e) => e.manifest.displayName).join(', ') : 'Base game only'}
          </small>
        </span>
        <u>{onChange ? 'Change' : 'Look'}</u>
      </button>
      {open && (
        <Sheet
          title="Expansions"
          onClose={() => {
            setOpen(false);
          }}
        >
          <p>
            {onChange
              ? 'Mix any of them into the base game. Every one works with the others.'
              : 'The host chooses what is mixed into the base game.'}
          </p>
          <div className="packs">
            {expansions.map(({ manifest: { id, displayName, assetNamespace }, adds }) => {
              const checked = packs.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  className="pack"
                  role="checkbox"
                  aria-checked={checked}
                  aria-label={displayName}
                  disabled={!onChange}
                  onClick={() => {
                    onChange?.(checked ? packs.filter((p) => p !== id) : [...packs, id]);
                  }}
                >
                  <img src={picture(`pack-${assetNamespace}`)} alt="" />
                  <span>
                    <b>{displayName}</b>
                    <small>{adds}</small>
                  </span>
                  <i className="tick">{checked && <Icon name="check" />}</i>
                </button>
              );
            })}
          </div>
        </Sheet>
      )}
    </>
  );
}
