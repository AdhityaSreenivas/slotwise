import { z } from 'zod';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'));

export const registerBody = z.strictObject({
  name: z.string().trim().min(1, 'Enter your name').max(80),
  email,
  password: z
    .string()
    .min(8, 'Use at least 8 characters')
    // bcrypt ignores everything after 72 bytes, so a longer password would be a false promise.
    .refine((value) => Buffer.byteLength(value) <= 72, 'Use at most 72 characters'),
});
export type RegisterInput = z.output<typeof registerBody>;

export const loginBody = z.strictObject({ email, password: z.string().min(1).max(200) });
export type LoginInput = z.output<typeof loginBody>;
