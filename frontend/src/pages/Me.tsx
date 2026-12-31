import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { none, one, useMyBookings, useResources, useWaitlist, useWrite } from '../api/hooks';
import type { Booking } from '../api/schemas';
import CodeInput from '../components/CodeInput';
import Ticket from '../components/Ticket';
import { Button, Card, Empty, Problem, Sheet, Skeleton, Title } from '../components/ui';
import { z } from 'zod';
import { dayLabel, time } from '../lib/time';
import { useNow } from '../lib/useNow';

function CheckIn({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const [code, setCode] = useState('');
  const send = useWrite(() =>
    api(`/bookings/${booking.id}/check-in`, one.booking, { method: 'POST', body: { code } }),
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    send.mutate(undefined, { onSuccess: onClose });
  };
  return (
    <Sheet title="Check in" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p>Type the 6-character code printed at {booking.resourceName}.</p>
        <CodeInput value={code} onChange={setCode} />
        <Problem error={send.error} />
        <Button
          type="submit"
          className="w-full"
          pending={send.isPending}
          disabled={code.replace(/ /g, '').length < 6}
        >
          Confirm check in
        </Button>
      </form>
    </Sheet>
  );
}

function Cancel({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const resources = useResources();
  const now = useNow();
  const lead = resources.data?.find((r) => r.id === booking.resourceId)?.rules.lateCancelMinutes;
  const late = lead !== undefined && Date.parse(booking.start) - now < lead * 60_000;
  const send = useWrite(() =>
    api(
      `/bookings/${booking.id}/cancel`,
      z.object({ booking: z.object({ id: z.string() }), strikeAdded: z.boolean() }),
      { method: 'POST', body: {} },
    ),
  );
  return (
    <Sheet title="Cancel this booking?" onClose={onClose}>
      <div className="space-y-3">
        <p>
          {booking.resourceName}, {dayLabel(booking.start)} at {time(booking.start)}.
        </p>
        {late && (
          <p className="rounded-xl bg-amber p-3 font-semibold text-night">
            This counts as a strike. It is less than {lead} minutes before the start.
          </p>
        )}
        <Problem error={send.error} />
        <Button
          look="danger"
          className="w-full"
          pending={send.isPending}
          onClick={() => send.mutate(undefined, { onSuccess: onClose })}
        >
          Yes, cancel it
        </Button>
        <Button look="quiet" className="w-full" onClick={onClose}>
          Keep it
        </Button>
      </div>
    </Sheet>
  );
}

function Waiting() {
  const list = useWaitlist();
  const leave = useWrite((id: string) => api(`/waitlist/${id}`, none, { method: 'DELETE' }));
  const open = (list.data ?? []).filter((e) => e.status === 'waiting' || e.status === 'offered');
  if (!open.length) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-xl">Waitlist</h2>
      <Problem error={leave.error} />
      <ul className="space-y-3">
        {open.map((e) => (
          <li key={e.id}>
            <Card className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{e.resourceName}</p>
                <p className="font-mono text-sm">
                  {dayLabel(e.start)}, {time(e.start)}
                </p>
                <p className="text-sm text-muted">
                  {e.status === 'offered' ? 'Offered to you now' : `Position ${e.position}`}
                </p>
              </div>
              <Button look="quiet" onClick={() => leave.mutate(e.id)}>
                Leave
              </Button>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Me() {
  const [when, setWhen] = useState<'upcoming' | 'past'>('upcoming');
  const bookings = useMyBookings(when);
  const [dialog, setDialog] = useState<{ kind: 'in' | 'cancel'; booking: Booking } | null>(null);
  const now = useNow();

  return (
    <>
      <Title>My bookings</Title>
      <div role="group" aria-label="When" className="mb-4 flex gap-2">
        {(['upcoming', 'past'] as const).map((w) => (
          <Button
            key={w}
            look={when === w ? 'primary' : 'quiet'}
            aria-pressed={when === w}
            onClick={() => setWhen(w)}
          >
            {w === 'upcoming' ? 'Upcoming' : 'Past'}
          </Button>
        ))}
      </div>
      {bookings.isPending && <Skeleton className="h-40" />}
      {bookings.isError && !bookings.data && (
        <Empty text="Your bookings did not load.">
          <Button onClick={() => void bookings.refetch()}>Retry</Button>
        </Empty>
      )}
      {bookings.data?.length === 0 && (
        <Empty text={when === 'upcoming' ? 'You have nothing booked.' : 'No past bookings yet.'}>
          <Link
            to="/app"
            className="inline-block min-h-11 py-2 font-semibold text-tide-ink underline"
          >
            See what is free
          </Link>
        </Empty>
      )}
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {bookings.data?.map((b) => {
          const open = now >= Date.parse(b.checkInOpensAt) && now <= Date.parse(b.checkInClosesAt);
          return (
            <li key={b.id}>
              <Ticket booking={b}>
                {b.status === 'confirmed' && when === 'upcoming' && (
                  <div className="flex flex-wrap gap-2">
                    {open && (
                      <Button
                        className="beat"
                        onClick={() => setDialog({ kind: 'in', booking: b })}
                      >
                        Check in
                      </Button>
                    )}
                    <Button look="quiet" onClick={() => setDialog({ kind: 'cancel', booking: b })}>
                      Cancel booking
                    </Button>
                  </div>
                )}
              </Ticket>
            </li>
          );
        })}
      </ul>
      <Waiting />
      {dialog?.kind === 'in' && (
        <CheckIn booking={dialog.booking} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'cancel' && (
        <Cancel booking={dialog.booking} onClose={() => setDialog(null)} />
      )}
    </>
  );
}
