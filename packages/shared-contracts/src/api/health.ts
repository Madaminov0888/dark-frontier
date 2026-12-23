import { z } from 'zod';

export const environmentSchema = z.enum(['local', 'staging', 'production']);
export type Environment = z.infer<typeof environmentSchema>;

export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  environment: environmentSchema,
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
