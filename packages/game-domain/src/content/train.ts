import { z } from 'zod';
import type { CardEffect } from './effects';

/** Stops along the line. Each asks for something else from whoever takes a railcar there. */
export const stationSchema = z.enum([
  'boom_town',
  'catico',
  'creepy_creek',
  'crowns_hole',
  'deathwood',
  'dodgeville',
  'fort_wroth',
  'frisco',
  'miners_oath',
  'san_tafe',
  'tombrock',
  'yooma',
  'virginia_town',
]);
export type Station = z.infer<typeof stationSchema>;

export const engineSchema = z.enum(['ironhorse', 'leland']);
/** The locomotive has two sides. It does something at the end of the line, then it is turned over. */
export type Engine = z.infer<typeof engineSchema>;

export const railcars = [
  'baggage_car',
  'caboose',
  'cattle_truck',
  'circus_wagon',
  'coal_hopper',
  'dining_car',
  'express_car',
  'ghost_car',
  'lounge_car',
  'lumber_flatcar',
  'mail_car',
  'observation_car',
  'passenger_car',
  'prisoner_car',
  'private_car',
  'sleeper_car',
] as const satisfies readonly CardEffect[];
const RAILCARS: ReadonlySet<CardEffect> = new Set(railcars);
export const isRailcar = (effect: CardEffect): boolean => RAILCARS.has(effect);

/** Railcars behind the locomotive at the same time. */
export const CARS = 3;
/** Even a short table gets a line this long. */
export const MIN_STATIONS = 4;
