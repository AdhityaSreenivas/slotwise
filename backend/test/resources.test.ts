import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { at, client, codeOf, makeResource } from './helpers.js';

interface Slot {
  start: string;
  end: string;
  status: string;
  waitlistCount: number;
}

describe('resources', () => {
  it('lists, filters and pages without a login, and never shows the check-in code', async () => {
    const api = client();
    const court = await makeResource();
    await makeResource({ name: 'Room 101', type: 'room', rules: { maxActivePerUser: 5 } });
    const courts = await api.get('/resources?type=court');
    expect(courts.body).toEqual({
      resources: [
        {
          id: court.id as string,
          name: 'Badminton Court 1',
          type: 'court',
          location: 'Sports Complex',
          slotMinutes: 60,
          openTime: '06:00',
          closeTime: '22:00',
          isActive: true,
          rules: {
            maxAdvanceDays: 7,
            maxActivePerUser: 2,
            maxMinutesPerDay: 120,
            lateCancelMinutes: 60,
          },
        },
      ],
      nextCursor: null,
    });
    const first = await api.get('/resources?limit=1');
    const { resources, nextCursor } = first.body as { resources: object[]; nextCursor: string };
    expect(resources).toMatchObject([{ name: 'Room 101', rules: { maxActivePerUser: 5 } }]);
    const second = await api.get(`/resources?limit=1&cursor=${nextCursor}`);
    expect(second.body).toMatchObject({
      resources: [{ id: court.id as string }],
      nextCursor: null,
    });
  });

  it('answers 404 for an unknown id and 400 for bad input', async () => {
    const api = client();
    const { id } = (await makeResource()) as { id: string };
    const unknown = await api.get(`/resources/${new mongoose.Types.ObjectId().toHexString()}`);
    expect([unknown.status, codeOf(unknown)]).toEqual([404, 'NOT_FOUND']);
    for (const path of [
      '/resources/not-an-id',
      '/resources?type=pool',
      '/resources?colour=red',
      `/resources/${id}/availability`,
      `/resources/${id}/availability?date=2027-02-30`,
    ]) {
      const res = await api.get(path);
      expect([path, res.status, codeOf(res)]).toEqual([path, 400, 'VALIDATION']);
    }
  });

  it('lays out the slots of a campus day and marks the past', async () => {
    const court = await makeResource();
    const res = await client().get(`/resources/${court.id}/availability?date=2027-01-05`);
    const { slots } = res.body as { slots: Slot[] };
    expect(slots).toHaveLength(16);
    expect(slots[0]).toEqual({
      start: at(0, '06:00'),
      end: at(0, '07:00'),
      status: 'past',
      waitlistCount: 0,
    });
    // It is 09:00: that slot has begun, so the first one to book is 10:00.
    expect(slots.find((slot) => slot.status === 'free')?.start).toBe(at(0, '10:00'));
  });

  it('shows a closed resource as blocked', async () => {
    const court = await makeResource({ isActive: false });
    const res = await client().get(`/resources/${court.id}/availability?date=2027-01-06`);
    const { slots } = res.body as { slots: Slot[] };
    expect(new Set(slots.map((slot) => slot.status))).toEqual(new Set(['blocked']));
  });
});
