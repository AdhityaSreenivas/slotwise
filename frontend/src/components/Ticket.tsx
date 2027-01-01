import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
import type { Booking } from '../api/schemas';
import { countdown, dayLabel, time } from '../lib/time';
import { useNow } from '../lib/useNow';
import { duration, outExpo, spring } from '../styles/motion';

const states: Record<Booking['status'], string> = {
  confirmed: 'Confirmed',
  checked_in: 'Checked in',
  cancelled: 'Cancelled',
  no_show: 'Missed',
  admin_cancelled: 'Cancelled by the office',
};

export function CheckInWindow({ booking }: { booking: Booking }) {
  const now = useNow();
  const opens = Date.parse(booking.checkInOpensAt);
  const closes = Date.parse(booking.checkInClosesAt);
  if (booking.status !== 'confirmed') return null;
  if (now > closes) return <p>Check in has closed. Ask at the staff desk.</p>;
  return (
    <p>
      Check in {time(opens)} to {time(closes)}.{' '}
      <span className="font-mono">
        {now < opens
          ? `Opens in ${countdown(opens - now)}`
          : `Closes in ${countdown(closes - now)}`}
      </span>
    </p>
  );
}

export default function Ticket({
  booking,
  fresh,
  children,
}: {
  booking: Booking;
  fresh?: boolean;
  children?: ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.article
      layoutId={fresh ? 'ticket' : undefined}
      transition={spring}
      className="rounded-2xl border border-line bg-card"
    >
      <motion.div
        key={booking.status}
        initial={{ opacity: 0, rotateX: fresh ? 0 : 60 }}
        animate={{ opacity: 1, rotateX: 0 }}
        transition={{ duration: duration.ui }}
        className="space-y-2 p-4"
      >
        {fresh && (
          <svg viewBox="0 0 48 48" className="mx-auto size-16" aria-hidden>
            <circle cx="24" cy="24" r="22" className="fill-volt" />
            <motion.path
              d="M14 25l7 7 13-15"
              fill="none"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-void"
              initial={{ pathLength: reduce ? 1 : 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.4, ease: outExpo }}
            />
          </svg>
        )}
        <h3 className="text-lg">{booking.resourceName}</h3>
        <p className="font-mono">
          {dayLabel(booking.start)}, {time(booking.start)} to {time(booking.end)}
        </p>
        <p className="inline-block rounded-full bg-haze px-3 py-1 text-sm font-semibold">
          {states[booking.status]}
        </p>
        <div className="text-sm text-muted">
          <CheckInWindow booking={booking} />
        </div>
        {children}
      </motion.div>
    </motion.article>
  );
}
