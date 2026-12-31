import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './test/global-setup.ts',
    setupFiles: './test/setup.ts',
    hookTimeout: 60_000,
    testTimeout: 30_000,
    maxWorkers: 4,
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'test-secret-that-is-at-least-32-characters',
      CRON_SECRET: 'test-cron-secret-123',
      ALLOWED_EMAIL_DOMAINS: 'campus.test',
      FRONTEND_ORIGINS: 'https://slotwise.example',
      MONGODB_URI: 'mongodb://set-by-test-setup',
      LOG_LEVEL: 'silent',
      SMTP_URL: '',
    },
  },
});
