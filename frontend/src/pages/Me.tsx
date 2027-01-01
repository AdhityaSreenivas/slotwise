import { Trash } from '@phosphor-icons/react';
import { motion } from 'motion/react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { none, one, useMyBookings, useResources, useWaitlist, useWrite } from '../api/hooks';
import type { Booking } from '../api/schemas';
import CodeInput from '../components/CodeInput';
import Info from '../components/Info';
import Ticket from '../components/Ticket';
import {
  Button,
  buttonClass,
  Card,
  Empty,
  Problem,
  Sheet,
  Skeleton,
  Title,
  toast,
  useMedia,
} from '../components/ui';
import { spring } from '../styles/motion';
import { z } from 'zod';
import { countdown, dayLabel, time } from '../lib/time';
import { useNow } from '../lib/useNow';

/** Time left to check in. The one linear motion in the app. */
function Ring({ booking }: { booking: Booking }) {
  const now = useNow();
  const closes = Date.parse(booking.checkInClosesAt);
  const left = Math.max(0, closes - now) / (closes - Date.parse(booking.checkInOpensAt));
  const length = 2 * Math.PI * 44;
  return (
    <div className="relative mx-auto size-44">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r="44" fill="none" strokeWidth="9" className="stroke-haze" />
        <circle
          cx="50"
          cy="50"
          r="44"
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          className="stroke-electric"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - Math.min(1, left))}
          style={{ transition: 'stroke-dashoffset 1s linear' }}
        />
      </svg>
      <p className="absolute inset-0 grid place-content-center text-center">
        <span className="font-mono text-2xl font-medium">{countdown(closes - now)}</span>
        <span className="text-xs">to check in</span>
      </p>
    </div>
  );
}

/** On touch, pulling the card left opens the cancel sheet. The button does the same. */
function Swipe({ on, onOpen, children }: { on: boolean; onOpen: () => void; children: ReactNode }) {
  const touch = useMedia('(pointer: coarse)');
  if (!on || !touch) return children;
  return (
    <div className="relative h-full">
      <div
        aria-hidden
        className="absolute inset-0 flex items-center justify-end rounded-card bg-coral pr-6 text-void"
      >
        <Trash size={32} weight="fill" />
      </div>
      <motion.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: 0.5, right: 0 }}
        onDragEnd={(_, info) => info.offset.x < -120 && onOpen()}
        className="relative h-full"
      >
        {children}
      </motion.div>
    </div>
  );
}

function CheckIn({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const [code, setCode] = useState('');
  const send = useWrite(() =>
    api(`/bookings/${booking.id}/check-in`, one.booking, { method: 'POST', body: { code } }),
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    send.mutate(undefined, {
      onSuccess: () => {
        toast('You are in. Have a good one.');
        onClose();
      },
    });
  };
  return (
    <Sheet title="Check in" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Ring booking={booking} />
        <p>
          Type the 6-character code printed at {booking.resourceName}.
          <Info label="the code" more="torn-sheet">
            It shows that you are really there. If the sheet is missing, ask the staff desk: they
            can check you in by hand.
          </Info>
        </p>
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
  const justBooked = now - Date.parse(booking.createdAt) < 5 * 60_000;
  const late = !justBooked && lead !== undefined && Date.parse(booking.start) - now < lead * 60_000;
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
          <p className="rounded-card bg-sun p-5 font-semibold text-void">
            This counts as a strike. It is less than {lead} minutes before the start.
            <Info label="strikes" more="no-show">
              This late, hardly anyone else can still use the slot. Three strikes in 30 days pause
              booking for a week.
            </Info>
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
    <section className="mt-12">
      <h2 className="mb-4 flex items-center gap-1 text-4xl">
        Waitlist
        <Info label="the waitlist" more="silent-offer">
          First come, first served. When a slot frees, the person at position 1 has 10 minutes to
          take it, then it goes to the next one.
        </Info>
      </h2>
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
      <div role="group" aria-label="When" className="mb-6 flex gap-8 border-b border-line">
        {(['upcoming', 'past'] as const).map((w) => (
          <button
            key={w}
            type="button"
            aria-pressed={when === w}
            onClick={() => setWhen(w)}
            className={`relative min-h-12 text-xl font-semibold ${when === w ? '' : 'text-muted'}`}
          >
            {w === 'upcoming' ? 'Upcoming' : 'Past'}
            {when === w && (
              <motion.span
                layoutId="tab-line"
                transition={spring}
                className="absolute inset-x-0 -bottom-px h-1 rounded-full bg-pulse"
              />
            )}
          </button>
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
          <Link to="/app" className={buttonClass()}>
            See what is free
          </Link>
        </Empty>
      )}
      <ul className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {bookings.data?.map((b) => {
          const open = now >= Date.parse(b.checkInOpensAt) && now <= Date.parse(b.checkInClosesAt);
          const live = b.status === 'confirmed' && when === 'upcoming';
          const cancel = () => setDialog({ kind: 'cancel', booking: b });
          return (
            <li key={b.id}>
              <Swipe on={live} onOpen={cancel}>
                <Ticket booking={b}>
                  {live && (
                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      {open && (
                        <Button
                          className="beat"
                          onClick={() => setDialog({ kind: 'in', booking: b })}
                        >
                          Check in
                        </Button>
                      )}
                      <button
                        type="button"
                        onClick={cancel}
                        className="min-h-12 rounded-full px-4 [@media(hover:hover)]:absolute [@media(hover:hover)]:right-4 [@media(hover:hover)]:bottom-4 font-semibold text-danger transition-[opacity,scale] duration-200 hover:bg-haze focus-visible:opacity-100 active:scale-[0.96] [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
                      >
                        Cancel booking
                      </button>
                    </div>
                  )}
                </Ticket>
              </Swipe>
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
