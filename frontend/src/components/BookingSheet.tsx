import { motion } from 'motion/react';
import { useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { one, useWrite } from '../api/hooks';
import type { Resource, Slot } from '../api/schemas';
import { useAuth } from '../lib/auth';
import { dayLabel, time } from '../lib/time';
import { duration, spring } from '../styles/motion';
import Ticket from './Ticket';
import { Button, Problem, Sheet } from './ui';

const linkButton =
  'flex min-h-11 items-center justify-center rounded-xl bg-volt px-4 font-semibold text-void';

export default function BookingSheet({
  resource,
  slot,
  onLost,
  onClose,
}: {
  resource: Resource;
  slot: Slot;
  onLost: (start: string) => void;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  // One key per user action: a retry after a dropped connection reuses it.
  const key = useRef(crypto.randomUUID());
  const [lost, setLost] = useState(false);
  const range = { resourceId: resource.id, start: slot.start, end: slot.end };
  const book = useWrite(async () => {
    try {
      const made = await api('/bookings', one.booking, {
        method: 'POST',
        body: range,
        idempotencyKey: key.current,
      });
      navigator.vibrate?.(12);
      return made.booking;
    } catch (e) {
      if (e instanceof ApiError && e.code === 'SLOT_TAKEN') {
        setLost(true);
        onLost(slot.start);
      }
      throw e;
    }
  });
  const join = useWrite(
    async () => (await api('/waitlist', one.entry, { method: 'POST', body: range })).entry,
  );
  const taken = lost || slot.status === 'booked';
  const when = `${dayLabel(slot.start)}, ${time(slot.start)} to ${time(slot.end)}`;
  const { rules } = resource;

  const title = book.data
    ? 'You are booked'
    : join.data
      ? 'You are on the waitlist'
      : lost
        ? 'Someone booked this first'
        : taken
          ? 'This slot is booked'
          : resource.name;

  return (
    <Sheet title={title} onClose={onClose}>
      <p role="status" className="sr-only">
        {title}
      </p>
      {book.data ? (
        <div className="space-y-3">
          <Ticket booking={book.data} fresh />
          <Link to="/me" className={linkButton}>
            View my bookings
          </Link>
        </div>
      ) : (
        <motion.div layoutId="ticket" transition={spring} className="space-y-3">
          <p className="font-mono text-lg">{when}</p>
          {join.data ? (
            <>
              <p>
                Your position: <span className="font-mono text-xl">{join.data.position}</span>. If
                the slot opens we tell you here, and you get 10 minutes to take it.
              </p>
              <Button look="quiet" className="w-full" onClick={onClose}>
                Done
              </Button>
            </>
          ) : !user ? (
            <>
              <p>Sign in to {taken ? 'join the waitlist' : 'book this slot'}.</p>
              <Link to="/login" state={{ from: pathname }} className={linkButton}>
                Sign in
              </Link>
            </>
          ) : taken ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: duration.ui }}
              className="space-y-3"
            >
              <p>
                No problem. Join the waitlist and we offer it to you if it opens.
                {slot.waitlistCount > 0 && ` ${slot.waitlistCount} already waiting.`}
              </p>
              <Problem error={join.error} />
              <Button className="w-full" pending={join.isPending} onClick={() => join.mutate(null)}>
                Join waitlist
              </Button>
              <Button look="quiet" className="w-full" onClick={onClose}>
                Pick another time
              </Button>
            </motion.div>
          ) : (
            <>
              <ul className="list-inside list-disc text-sm text-muted">
                <li>You can hold {rules.maxActivePerUser} bookings at a time.</li>
                <li>Up to {rules.maxMinutesPerDay} minutes a day here.</li>
                <li>
                  Cancelling less than {rules.lateCancelMinutes} minutes before counts as a strike.
                </li>
                <li>Check in at the venue with the printed code, or the slot is released.</li>
              </ul>
              <Problem error={book.error} />
              <Button className="w-full" pending={book.isPending} onClick={() => book.mutate(null)}>
                Book {time(slot.start)}
              </Button>
            </>
          )}
        </motion.div>
      )}
    </Sheet>
  );
}
