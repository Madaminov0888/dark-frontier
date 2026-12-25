import { z } from 'zod';

/** Expansions a room can switch on. Rules ask for one with `s.packs.includes(...)`. */
export const packIdSchema = z.enum([
  'dodge-city',
  'high-noon',
  'fistful-of-cards',
  'wild-west-show',
  'gold-rush',
  'valley-of-shadows',
  'armed-dangerous',
  'train-robbery',
  'lantern-regulars',
  'whatever-bruh',
]);
export type PackId = z.infer<typeof packIdSchema>;
