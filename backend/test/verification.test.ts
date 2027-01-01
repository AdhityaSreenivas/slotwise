import { describe, expect, it } from 'vitest';
import type { Mail } from '../src/lib/mailer.js';
import { User } from '../src/modules/auth/model.js';
import { mailEmailCode, newEmailCode } from '../src/modules/auth/verification.js';
import { at, client, codeOf, makeResource, makeUser, travelTo } from './helpers.js';

const pending = async () => {
  const { code, emailCode } = newEmailCode(new Date());
  return { code, user: await makeUser('student', { emailCode }) };
};
const wrong = (code: string) => (code === '000000' ? '111111' : '000000');

describe('email confirmation', () => {
  it('blocks booking and the waitlist until the code is entered', async () => {
    const api = client();
    const { code, user } = await pending();
    const resource = await makeResource();
    const body = { resourceId: resource.id as string, start: at(1, '17:00'), end: at(1, '18:00') };
    for (const path of ['/bookings', '/waitlist']) {
      const res = await api.post(path, user, body);
      expect([res.status, codeOf(res)]).toEqual([403, 'EMAIL_NOT_VERIFIED']);
    }
    const verified = await api.post('/auth/verify-email', user, { code });
    expect(verified.body).toMatchObject({ user: { emailVerified: true } });
    expect((await api.post('/auth/verify-email', user, { code })).status).toBe(200);
    expect((await api.post('/bookings', user, body)).status).toBe(201);
  });

  it('allows five tries, then the right code no longer helps', async () => {
    const api = client();
    const { code, user } = await pending();
    for (let i = 0; i < 5; i += 1) {
      const res = await api.post('/auth/verify-email', user, { code: wrong(code) });
      expect([res.status, codeOf(res)]).toEqual([400, 'EMAIL_CODE_INVALID']);
    }
    expect((await api.post('/auth/verify-email', user, { code })).status).toBe(400);
  });

  it('refuses a code after 15 minutes, and sends a new one at most once a minute', async () => {
    const api = client();
    const { code, user } = await pending();
    expect(codeOf(await api.post('/auth/resend-code', user))).toBe('RATE_LIMITED');
    travelTo(0, '09:16');
    expect((await api.post('/auth/verify-email', user, { code })).status).toBe(400);
    expect((await api.post('/auth/resend-code', user)).status).toBe(204);
    const stored = await User.findById(user.id);
    expect(stored?.emailCode?.hash).not.toBe(user.user.emailCode?.hash);
    expect(stored?.emailCode?.triesLeft).toBe(5);
  });

  it('mails the code, and a mail server that is down does not break the sign-up', async () => {
    const sent: Mail[] = [];
    await mailEmailCode('a@campus.test', '012345', (mail) => Promise.resolve(void sent.push(mail)));
    expect(sent).toMatchObject([{ to: 'a@campus.test' }]);
    expect(sent[0]!.text).toContain('012345');
    await mailEmailCode('a@campus.test', '012345', () => Promise.reject(new Error('down')));
  });

  it('stores only a hash and never shows the code', async () => {
    const { code, user } = await pending();
    const stored = await User.findById(user.id).lean();
    expect(JSON.stringify(stored)).not.toContain(code);
    const me = await client().get('/auth/me', user);
    expect(me.body).toMatchObject({ user: { emailVerified: false } });
    expect(me.body).not.toHaveProperty('user.emailCode');
  });
});
