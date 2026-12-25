import { lanternRegulars } from './lantern-regulars';
import { dodgeCity } from './dodge-city';
import { fistfulOfCards, highNoon } from './events';
import { valleyOfShadows } from './valley-of-shadows';
import { wildWestShow } from './wild-west-show';
import { goldRush } from './gold-rush';
import { armedDangerous } from './armed-dangerous';
import { trainRobbery } from './train-robbery';
import { whateverBruh } from './whatever-bruh';
import type { Expansion } from './types';

export type { Expansion } from './types';

/** Every finished expansion, in the order the lobby shows them. */
export const expansions: readonly Expansion[] = [
  dodgeCity,
  highNoon,
  fistfulOfCards,
  wildWestShow,
  goldRush,
  valleyOfShadows,
  armedDangerous,
  trainRobbery,
  lanternRegulars,
  whateverBruh,
];
