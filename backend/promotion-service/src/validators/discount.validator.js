import { z } from 'zod';

export const discountSchema = z.strictObject({
  code: z.string().trim().min(1).max(40).toUpperCase(),
  subtotal: z.number().positive().max(1_000_000_000).multipleOf(0.01)
});
