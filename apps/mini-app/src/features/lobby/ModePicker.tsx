import { canDuel, modeTexts, playerLimits } from '@dark-frontier/game-content';
import { modeIds, type ModeId, type PackId } from '@dark-frontier/game-domain';
import { useState } from 'react';
import { picture } from '../../design/design';
import { Button, Icon, Sheet } from '../../ui/ui';

/** What is different from the classic game, one point per line. */
export function ModeRules({ mode }: { mode: ModeId }) {
  return (
    <ul className="mode-rules">
      {modeTexts[mode].rules.map((rule) => (
        <li key={rule}>{rule}</li>
      ))}
    </ul>
  );
}

/** The lobby's row about the way to play. Everybody can read about every mode, the host chooses. */
export function ModePicker({
  mode,
  packs,
  players,
  duel,
  onChange,
}: {
  mode: ModeId;
  packs: readonly PackId[];
  /** People and computers at the table now. */
  players: number;
  /** Only the modes that work with 2 are on offer. */
  duel: boolean;
  /** Left out for people who are not the host. */
  onChange?: ((mode: ModeId) => void) | undefined;
}) {
  /** The mode being read, or `null` for the list. */
  const [page, setPage] = useState<ModeId | 'list' | null>(null);
  const close = () => {
    setPage(null);
  };
  const reading = page === 'list' ? null : page;
  const fits = (id: ModeId) => players <= playerLimits(packs, id).max;
  return (
    <>
      <button
        type="button"
        className="setup expansions"
        onClick={() => {
          setPage('list');
        }}
      >
        <span>
          <b>Mode: {modeTexts[mode].name}</b>
          <small>{modeTexts[mode].short}</small>
        </span>
        <u>{onChange ? 'Change' : 'Look'}</u>
      </button>
      {page === 'list' && (
        <Sheet title="Game mode" onClose={close}>
          <div className="packs">
            {modeIds
              .filter((id) => !duel || canDuel(id))
              .map((id) => (
                <button
                  key={id}
                  type="button"
                  className="pack"
                  aria-pressed={id === mode}
                  aria-label={modeTexts[id].name}
                  onClick={() => {
                    setPage(id);
                  }}
                >
                  <img src={picture(`mode-${id}`)} alt="" />
                  <span>
                    <b>{modeTexts[id].name}</b>
                    <small>{modeTexts[id].short}</small>
                  </span>
                  <i className="tick">{id === mode && <Icon name="check" />}</i>
                </button>
              ))}
          </div>
        </Sheet>
      )}
      {reading && (
        <Sheet title={modeTexts[reading].name} onClose={close}>
          <img className="mode-cover" src={picture(`mode-${reading}`)} alt="" />
          <ModeRules mode={reading} />
          <p className="hint">
            {duel
              ? 'For a duel of 2 players'
              : `${String(playerLimits(packs, reading).min)} to ${String(playerLimits(packs, reading).max)} players`}
          </p>
          <div className="stack mode-acts">
            {onChange && reading !== mode && (
              <Button
                className="main"
                disabled={!fits(reading)}
                onClick={() => {
                  onChange(reading);
                  close();
                }}
              >
                {fits(reading) ? 'Play this' : 'Too many players here'}
              </Button>
            )}
            <Button
              onClick={() => {
                setPage('list');
              }}
            >
              All modes
            </Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
