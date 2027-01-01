import { motion } from 'motion/react';
import { useState, type FormEvent } from 'react';
import { z } from 'zod';
import { api } from '../api/client';
import { one, useAvailabilities, useResources, useWrite } from '../api/hooks';
import * as s from '../api/schemas';
import Info from '../components/Info';
import Select from '../components/Select';
import { Button, Card, Field, Problem, Sheet, Skeleton, Title } from '../components/ui';
import { dateKey, dayLabel, time } from '../lib/time';
import { useQuery } from '@tanstack/react-query';
import { duration } from '../styles/motion';

export const useDayBookings = (date: string, resourceId = '') =>
  useQuery({
    queryKey: ['admin-bookings', date, resourceId],
    queryFn: () =>
      api(
        `/admin/bookings?limit=100&date=${date}${resourceId && `&resourceId=${resourceId}`}`,
        z.object({ bookings: z.array(s.booking) }),
      ),
    select: (d) => d.bookings,
    refetchInterval: 20_000,
  });

const pill: Record<s.Booking['status'], string> = {
  confirmed: 'bg-volt',
  checked_in: 'bg-aqua',
  cancelled: 'bg-off',
  no_show: 'bg-sun',
  admin_cancelled: 'bg-off',
};
const live = (b: s.Booking) => b.status === 'confirmed' || b.status === 'checked_in';

function Detail({ booking, onClose }: { booking: s.Booking; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const checkIn = useWrite(() =>
    api(`/admin/bookings/${booking.id}/check-in`, one.booking, { method: 'POST' }),
  );
  const cancel = useWrite(() =>
    api(`/admin/bookings/${booking.id}/cancel`, one.booking, { method: 'POST', body: { reason } }),
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    cancel.mutate(undefined, { onSuccess: onClose });
  };
  return (
    <Sheet confirm title={booking.userName} onClose={onClose}>
      <div className="space-y-3">
        <p className="font-mono">
          {booking.resourceName}, {time(booking.start)} to {time(booking.end)}
        </p>
        {booking.status === 'confirmed' && (
          <>
            <Problem error={checkIn.error} />
            <Button
              className="w-full"
              pending={checkIn.isPending}
              onClick={() => checkIn.mutate(undefined, { onSuccess: onClose })}
            >
              Check in by hand
            </Button>
          </>
        )}
        {booking.status === 'checked_in' && <p>Already checked in.</p>}
        <form onSubmit={submit} className="space-y-2 border-t border-line pt-3">
          <Field
            label="Reason for cancelling"
            required
            minLength={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Problem error={cancel.error} />
          <Button type="submit" look="danger" className="w-full" pending={cancel.isPending}>
            Cancel this booking
          </Button>
        </form>
      </div>
    </Sheet>
  );
}

function WalkIn({ resources, date }: { resources: s.Resource[]; date: string }) {
  const [chosen, setChosen] = useState('');
  const [start, setStart] = useState('');
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const resourceId = chosen || resources[0]?.id || '';
  const [availability] = useAvailabilities(resourceId ? [resourceId] : [], date);
  const free = availability?.data?.slots.filter((x) => x.status === 'free') ?? [];
  const slot = free.find((x) => x.start === start) ?? free[0];
  const add = useWrite(() =>
    api('/admin/walk-ins', one.booking, {
      method: 'POST',
      body: { resourceId, start: slot!.start, end: slot!.end, name, note: note || undefined },
    }),
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    add.mutate(undefined, {
      onSuccess: () => {
        setName('');
        setNote('');
      },
    });
  };
  return (
    <Card>
      <h2 className="mb-3 text-2xl">Walk-in entry</h2>
      <p className="mb-3 text-sm text-muted">
        For people on the paper register.
        <Info label="walk-ins" more="paper">
          Add them here, so that the app and the paper never give the same slot to two people. If
          the slot is already booked in the app, the app wins.
        </Info>
      </p>
      <form onSubmit={submit} className="space-y-3">
        <Select label="Resource" value={resourceId} onChange={(e) => setChosen(e.target.value)}>
          {resources.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
        <Select
          label="Free time"
          value={slot?.start ?? ''}
          onChange={(e) => setStart(e.target.value)}
        >
          {!free.length && <option value="">No free time on this day</option>}
          {free.map((x) => (
            <option key={x.start} value={x.start}>
              {time(x.start)}
            </option>
          ))}
        </Select>
        <Field label="Name" required value={name} onChange={(e) => setName(e.target.value)} />
        <Field label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        <Problem error={add.error} />
        {add.data && <p role="status">Added for {add.data.booking.userName}.</p>}
        <Button type="submit" pending={add.isPending} disabled={!slot} className="w-full">
          Add walk-in
        </Button>
      </form>
    </Card>
  );
}

function Rotate({ resources }: { resources: s.Resource[] }) {
  const [chosen, setChosen] = useState('');
  const resourceId = chosen || resources[0]?.id || '';
  const rotate = useWrite((id: string) =>
    api(`/admin/resources/${id}/rotate-code`, z.object({ checkInCode: z.string() }), {
      method: 'POST',
    }),
  );
  return (
    <Card className="space-y-3">
      <h2 className="text-2xl">Check in code</h2>
      <p className="text-sm text-muted">
        A new code replaces the old one at once. Print it and put it up at the venue.
        <Info label="new codes" more="remote-check-in">
          Do this when the code has been shared in a chat, or when the sheet is gone. Nobody can
          look up the old code, not even staff.
        </Info>
      </p>
      <Select
        label="Venue"
        value={resourceId}
        onChange={(e) => {
          setChosen(e.target.value);
          rotate.reset();
        }}
      >
        {resources.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </Select>
      <Problem error={rotate.error} />
      <Button look="quiet" pending={rotate.isPending} onClick={() => rotate.mutate(resourceId)}>
        Make a new code
      </Button>
      {rotate.data && (
        <p
          role="status"
          aria-label={`New code ${rotate.data.checkInCode}`}
          className="flex gap-1 overflow-hidden rounded-card bg-void px-5 py-3 font-mono text-4xl font-medium text-volt"
        >
          {[...rotate.data.checkInCode].map((c, i) => (
            <motion.span
              aria-hidden
              key={`${i}${rotate.data.checkInCode}`}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              transition={{ duration: duration.ui, delay: i * 0.02 }}
            >
              {c}
            </motion.span>
          ))}
        </p>
      )}
    </Card>
  );
}

const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
const campusMinutes = (iso: string) => (Date.parse(iso) / 60_000 + 330) % 1440;

export default function Staff() {
  const [date, setDate] = useState(dateKey());
  const resources = useResources();
  const list = resources.data ?? [];
  const bookings = useDayBookings(date);
  const availability = useAvailabilities(
    list.map((r) => r.id),
    date,
  );
  const [open, setOpen] = useState<s.Booking | null>(null);
  const from = Math.min(360, ...list.map((r) => minutes(r.openTime)));
  const to = Math.max(1320, ...list.map((r) => minutes(r.closeTime)));
  const span = to - from;
  const place = (start: string, end: string) => ({
    left: `${((campusMinutes(start) - from) / span) * 100}%`,
    width: `${((Date.parse(end) - Date.parse(start)) / 60_000 / span) * 100}%`,
  });
  const hours = Array.from({ length: Math.floor(span / 120) + 1 }, (_, i) => from / 60 + i * 2);

  return (
    <>
      <Title>Staff desk</Title>
      <div className="mb-3 max-w-56">
        <Field
          label="Day"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value || dateKey())}
        />
      </div>
      <Card className="mb-4">
        <h2 className="mb-4 text-2xl">Timeline, {dayLabel(`${date}T12:00:00+05:30`)}</h2>
        {!bookings.data || !resources.data ? (
          <Skeleton className="h-48" />
        ) : (
          <div
            className="relative max-w-full overflow-x-auto"
            role="region"
            aria-label="Timeline"
            tabIndex={0}
          >
            <div className="min-w-[44rem]">
              <div className="relative ml-36 h-6 font-mono text-xs text-muted">
                {hours.map((h) => (
                  <span
                    key={h}
                    className="absolute"
                    style={{ left: `${((h * 60 - from) / span) * 100}%` }}
                  >
                    {h % 12 || 12}
                    {h < 12 ? 'a' : 'p'}
                  </span>
                ))}
              </div>
              {list.map((r, i) => (
                <div key={r.id} className="flex items-center border-t border-line">
                  <span className="w-36 shrink-0 pr-2 text-sm">{r.name}</span>
                  <div className="relative h-12 flex-1">
                    {availability[i]?.data?.slots
                      .filter((x) => x.status === 'blocked')
                      .map((x) => (
                        <span
                          key={x.start}
                          title="Blocked"
                          className="absolute inset-y-1 bg-off"
                          style={place(x.start, x.end)}
                        />
                      ))}
                    {bookings.data
                      .filter((b) => b.resourceId === r.id && live(b))
                      .map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setOpen(b)}
                          aria-label={`${b.userName}, ${r.name}, ${time(b.start)}`}
                          className={`absolute inset-y-1 min-w-11 overflow-hidden rounded-lg px-2 text-left text-xs font-semibold text-void ${b.status === 'checked_in' ? 'bg-aqua' : 'bg-volt'}`}
                          style={place(b.start, b.end)}
                        >
                          {b.userName}
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
      {bookings.data && bookings.data.length > 0 && (
        <div
          role="region"
          aria-label="Bookings table"
          tabIndex={0}
          className="mb-4 max-h-96 overflow-auto rounded-card border border-line bg-card"
        >
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="sticky top-0 z-10 bg-void text-white">
              <tr>
                {['Time', 'Who', 'Where', 'Status', 'Action'].map((h) => (
                  <th key={h} scope="col" className="px-5 py-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...bookings.data]
                .sort((a, b) => a.start.localeCompare(b.start))
                .map((b) => (
                  <tr key={b.id} className="border-t border-line hover:bg-paper">
                    <td className="px-5 py-2 font-mono font-medium">{time(b.start)}</td>
                    <td className="px-5 py-2 font-semibold">{b.userName}</td>
                    <td className="px-5 py-2">{b.resourceName}</td>
                    <td className="px-5 py-2">
                      <span
                        className={`rounded-full px-3 py-1 font-semibold text-void ${pill[b.status]}`}
                      >
                        {b.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-2">
                      {live(b) && (
                        <button
                          type="button"
                          onClick={() => setOpen(b)}
                          aria-label={`Open ${b.userName}, ${time(b.start)}`}
                          className="min-h-11 font-semibold text-electric underline underline-offset-4"
                        >
                          Open
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <WalkIn resources={list} date={date} />
        <Rotate resources={list} />
      </div>
      {open && <Detail booking={open} onClose={() => setOpen(null)} />}
    </>
  );
}
