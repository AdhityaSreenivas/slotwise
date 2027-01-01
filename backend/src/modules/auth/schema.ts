import { z } from 'zod';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'));

export const registerBody = z.strictObject({
  name: z.string().trim().min(1, 'Enter your name').max(80),
  // name+1@ and name+2@ reach one mailbox, so they would be a free second account.
  email: email.refine((value) => !value.includes('+'), 'Use your plain campus address, without +'),
  password: z
    .string()
    .min(8, 'Use at least 8 characters')
    // bcrypt ignores everything after 72 bytes, so a longer password would be a false promise.
    .refine((value) => Buffer.byteLength(value) <= 72, 'Use at most 72 characters'),
});
export type RegisterInput = z.output<typeof registerBody>;

export const verifyBody = z.strictObject({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6 digits'),
});

export const loginBody = z.strictObject({ email, password: z.string().min(1).max(200) });
export type LoginInput = z.output<typeof loginBody>;
