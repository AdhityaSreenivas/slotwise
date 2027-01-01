import { describe, expect, it } from 'vitest';
import { book, client, codeOf, makeResource, makeUser, travelTo } from './helpers.js';

const setup = async () => {
  const user = await makeUser();
  const booking = await book(user, await makeResource(), 0, '17:00');
  const api = client();
  const checkIn = (code = 'ABC234', by = user) =>
    api.post(`/bookings/${booking.id}/check-in`, by, { code });
  return { checkIn };
};

describe('check-in', () => {
  it('works from 10 minutes before until 15 minutes after the start', async () => {
    const { checkIn } = await setup();
    travelTo(0, '16:49');
    const early = await checkIn();
    expect([early.status, codeOf(early)]).toEqual([409, 'CHECKIN_NOT_OPEN']);
    travelTo(0, '16:50');
    const ok = await checkIn(' abc234 '); // Typed on a phone.
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ booking: { status: 'checked_in' } });
    expect((await checkIn()).status).toBe(200);
  });

  it('refuses a wrong code and keeps the booking open for the right one', async () => {
    const { checkIn } = await setup();
    travelTo(0, '17:14');
    const wrong = await checkIn('XXXXXX');
    expect([wrong.status, codeOf(wrong)]).toEqual([400, 'CHECKIN_CODE_INVALID']);
    expect((await checkIn()).status).toBe(200);
  });

  it('closes 15 minutes after the start', async () => {
    const { checkIn } = await setup();
    travelTo(0, '17:15');
    const late = await checkIn();
    expect([late.status, codeOf(late)]).toEqual([409, 'CHECKIN_CLOSED']);
  });

  it('is only for the owner', async () => {
    const { checkIn } = await setup();
    travelTo(0, '17:00');
    expect((await checkIn('ABC234', await makeUser())).status).toBe(403);
  });
});
