import { z } from 'zod';

export const environmentSchema = z.enum(['local', 'staging', 'production']);
export type Environment = z.infer<typeof environmentSchema>;

export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  environment: environmentSchema,
  /** With a bot only: whether its Main Mini App is set, so invite links open the game directly. */
  directLinks: z.boolean().optional(),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
