import type { GameState } from '../game/state';
import { bloodFeud } from './blood-feud';
import { classic } from './classic';
import { lastStanding } from './last-standing';
import type { Mode, ModeId } from './mode';
import { mostWanted } from './most-wanted';
import { restlessDead } from './restless-dead';

export { PREY } from './classic';
export { modeIds, type Mode, type ModeId } from './mode';

export const modes: Record<ModeId, Mode> = {
  classic,
  blood_feud: bloodFeud,
  last_standing: lastStanding,
  most_wanted: mostWanted,
  restless_dead: restlessDead,
};
export const modeOf = (s: GameState): Mode => modes[s.mode];

/** Whether the night costs health in this round. */
export function isDark(s: GameState): boolean {
  const { lastDaylight } = modeOf(s);
  return lastDaylight !== null && s.round > lastDaylight;
}
