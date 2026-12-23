import { classic } from './classic';
import type { Mode } from './mode';

/** The classic game, but whoever is out keeps playing as a ghost for their old side. */
export const restlessDead: Mode = {
  ...classic,
  id: 'restless_dead',
  players: [4, 5, 6, 7, 8],
  ghosts: true,
};
