import { z } from 'zod';

try {
  // Loads backend/.env when it exists. Real environment variables win.
  process.loadEnvFile();
} catch {
  // No .env file, which is normal on a host such as Render.
}

const list = (value: string) =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const envSchema = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  CRON_SECRET: z.string().min(16),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(1),
  FRONTEND_ORIGINS: z.string().default('').transform(list),
  ALLOWED_EMAIL_DOMAINS: z
    .string()
    .default('campus.test')
    .transform((value) => list(value.toLowerCase())),
  SMTP_URL: z.string().default(''),
  VERIFY_EMAIL: z.enum(['true', 'false']).default('false'),
  EMAIL_FROM: z.string().default('Slotwise <no-reply@campus.test>'),
  LOG_LEVEL: z.string().default('info'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  // Name the variables only: the values may be secrets.
  const names = [...new Set(parsed.error.issues.map((issue) => issue.path.join('.')))];
  throw new Error(`Missing or invalid environment variables: ${names.join(', ')}`);
}
const env = parsed.data;
if (env.VERIFY_EMAIL === 'true' && !env.SMTP_URL) {
  throw new Error('VERIFY_EMAIL needs SMTP_URL, or nobody could finish signing up');
}

export const config = {
  env: env.NODE_ENV,
  port: env.PORT,
  mongoUri: env.MONGODB_URI,
  jwtSecret: env.JWT_SECRET,
  jwtExpiresIn: '7d',
  cronSecret: env.CRON_SECRET,
  trustProxyHops: env.TRUST_PROXY_HOPS,
  corsOrigins: [
    ...env.FRONTEND_ORIGINS.map((origin) => origin.replace(/\/$/, '')),
    'http://localhost:5173',
  ],
  allowedEmailDomains: env.ALLOWED_EMAIL_DOMAINS,
  smtpUrl: env.SMTP_URL,
  emailFrom: env.EMAIL_FROM,
  verifyEmail: env.VERIFY_EMAIL === 'true',
  logLevel: env.LOG_LEVEL,
  bodyLimit: '50kb',
  bcryptCost: 10,
  rateLimits: {
    // Only failures count for login: a whole hostel can share one public address.
    loginPerAccount: { windowMs: 15 * 60_000, limit: 10 },
    loginPerIp: { windowMs: 15 * 60_000, limit: 50 },
    registerPerIp: { windowMs: 15 * 60_000, limit: 20 },
    writes: { windowMs: 60_000, limit: 60 },
  },
  sweepIntervalMs: 60_000,
} as const;

/** Defaults for rules that each resource can override. */
export const defaultRules = {
  maxAdvanceDays: 7,
  maxActivePerUser: 2,
  maxMinutesPerDay: 120,
  lateCancelMinutes: 60,
};

/** Campus-wide rules. */
export const policy = {
  checkInOpensBeforeMinutes: 10,
  checkInClosesAfterMinutes: 15,
  strikeWindowDays: 30,
  strikesToSuspend: 3,
  suspensionDays: 7,
  cancelGraceMinutes: 5,
  offerMinutes: 10,
  reminderBeforeMinutes: 30,
  maxBlockDays: 31,
  emailCodeMinutes: 15,
  emailCodeTries: 5,
  emailCodeResendSeconds: 60,
} as const;
