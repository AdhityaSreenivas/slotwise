import { describe, expect, it } from 'vitest';
import type { Mail } from '../src/lib/mailer.js';
import { Notification } from '../src/modules/notifications/model.js';
import { sendPendingEmails } from '../src/modules/notifications/service.js';
import { at, book, client, makeResource, makeUser } from './helpers.js';

interface Page {
  notifications: { id: string; type: string; read: boolean }[];
  unreadCount: number;
}

describe('notifications', () => {
  it('lists, filters and marks as read, for the owner only', async () => {
    const api = client();
    const user = await makeUser();
    const court = await makeResource();
    const { id: bookingId } = await book(user, court, 1, '17:00');
    await book(user, court, 2, '17:00');
    const list = async (query = '') => (await api.get(`/notifications${query}`, user)).body as Page;

    const all = await list();
    expect(all.unreadCount).toBe(2);
    expect(all.notifications[1]).toMatchObject({
      type: 'booking_confirmed',
      title: 'Badminton Court 1 is booked',
      read: false,
      createdAt: at(0, '09:00'),
      link: `/bookings/${bookingId}`,
    });

    const { id } = all.notifications[0]!;
    expect((await api.post(`/notifications/${id}/read`, await makeUser())).status).toBe(404);
    expect((await api.post(`/notifications/${id}/read`, user)).status).toBe(204);
    const unread = await list('?unread=true');
    expect([unread.unreadCount, unread.notifications.length]).toEqual([1, 1]);
    expect((await api.post('/notifications/read-all', user)).status).toBe(204);
    expect((await list()).unreadCount).toBe(0);
  });
});

describe('emails', () => {
  it('sends each pending email once, and one failure does not stop the rest', async () => {
    const user = await makeUser();
    const base = {
      userId: user._id,
      type: 'reminder' as const,
      body: 'Soon',
      createdAt: new Date(),
    };
    await Notification.create([
      { ...base, title: 'fails', emailPending: true },
      { ...base, title: 'works', emailPending: true },
      { ...base, title: 'not for email' },
    ]);
    const sent: Mail[] = [];
    const send = (mail: Mail) => {
      if (mail.subject === 'fails') return Promise.reject(new Error('smtp down'));
      sent.push(mail);
      return Promise.resolve();
    };
    await Promise.all([sendPendingEmails(send), sendPendingEmails(send)]);
    expect(sent).toEqual([{ to: user.user.email, subject: 'works', text: 'Soon' }]);
    expect(await sendPendingEmails(send)).toBe(0);
  });
});
