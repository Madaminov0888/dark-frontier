import { useState } from 'react';
import { recall, remember } from '../../net/storage';
import { Switch, TopBar } from '../../ui/ui';

const STILL = 'still';
export function applyStill(): void {
  document.documentElement.classList.toggle('still', recall(STILL) === '1');
}

const LEVELS = [
  ['music', 'Music'],
  ['effects', 'Effects'],
] as const;

/** Also used as a sheet during a match. */
export function SettingsList() {
  const [sound, setSound] = useState(() => window.Sound.settings);
  const [still, setStill] = useState(() => recall(STILL) === '1');
  const change = (next: Partial<typeof sound>) => {
    window.Sound.set(next);
    setSound(window.Sound.settings);
  };
  return (
    <div className="opts">
      <div>
        <span>
          <b>Sound</b>
          <small>Music and effects</small>
        </span>
        <Switch
          label="Sound"
          checked={!sound.muted}
          onChange={(on) => {
            change({ muted: !on });
          }}
        />
      </div>
      {LEVELS.map(([key, label]) => (
        <label key={key} className="level">
          <b>{label}</b>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            disabled={sound.muted}
            value={sound[key]}
            onChange={(event) => {
              change({ [key]: Number(event.target.value) });
            }}
          />
        </label>
      ))}
      <div>
        <span>
          <b>Still pictures</b>
          <small>Turns off dust, card flights and shakes</small>
        </span>
        <Switch
          label="Still pictures"
          checked={still}
          onChange={(on) => {
            remember(STILL, on ? '1' : null);
            setStill(on);
            applyStill();
          }}
        />
      </div>
    </div>
  );
}

export function Settings({ onBack }: { onBack: () => void }) {
  return (
    <section className="screen">
      <TopBar title="Settings" onBack={onBack} />
      <div className="scroll grow">
        <SettingsList />
      </div>
    </section>
  );
}
