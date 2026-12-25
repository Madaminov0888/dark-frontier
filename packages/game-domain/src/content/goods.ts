import { z } from 'zod';

/** What players buy with gold nuggets. Goods have no suit and never go into a hand. */
export const goodsEffectSchema = z.enum([
  'shot_glass',
  'bottle',
  'pardner',
  'gold_rush',
  'rhum',
  'union_pacific',
  'calumet',
  'gun_belt',
  'horseshoe',
  'pickaxe',
  'wanted',
  'gold_pan',
  'boots',
  'lucky_charm',
  'rucksack',
]);
export type GoodsEffect = z.infer<typeof goodsEffectSchema>;

/** `stays` tells goods that lie in front of a player from those that are used up at once. */
export const goods: Record<GoodsEffect, { cost: number; copies: number; stays: boolean }> = {
  shot_glass: { cost: 1, copies: 3, stays: false },
  bottle: { cost: 2, copies: 3, stays: false },
  pardner: { cost: 2, copies: 3, stays: false },
  gold_rush: { cost: 5, copies: 1, stays: false },
  rhum: { cost: 3, copies: 2, stays: false },
  union_pacific: { cost: 4, copies: 1, stays: false },
  calumet: { cost: 3, copies: 1, stays: true },
  gun_belt: { cost: 2, copies: 1, stays: true },
  horseshoe: { cost: 2, copies: 1, stays: true },
  pickaxe: { cost: 4, copies: 1, stays: true },
  wanted: { cost: 2, copies: 3, stays: true },
  gold_pan: { cost: 3, copies: 1, stays: true },
  boots: { cost: 3, copies: 1, stays: true },
  lucky_charm: { cost: 3, copies: 1, stays: true },
  rucksack: { cost: 3, copies: 1, stays: true },
};
/** Goods on offer at the same time, face up. */
export const ON_OFFER = 3;
/** All nuggets there are. */
export const NUGGETS = 30;
/** Discarding what lies in front of somebody else costs this much on top of its price. */
export const CRACK_FEE = 1;
