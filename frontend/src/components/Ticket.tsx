import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import type { Booking } from '../api/schemas';
import { countdown, dayLabel, time } from '../lib/time';
import { photoFor } from '../lib/photos';
import { useNow } from '../lib/useNow';
import { duration } from '../styles/motion';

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

const stripe: Record<Booking['status'], string> = {
  confirmed: 'bg-volt',
  checked_in: 'bg-aqua',
  cancelled: 'bg-off',
  no_show: 'bg-sun',
  admin_cancelled: 'bg-pulse',
};

export default function Ticket({ booking, children }: { booking: Booking; children?: ReactNode }) {
  return (
    <article className="group relative flex h-full overflow-hidden rounded-card bg-card shadow-float">
      <span aria-hidden className={`w-3 shrink-0 ${stripe[booking.status]}`} />
      <motion.div
        key={booking.status}
        initial={{ opacity: 0, rotateX: 60 }}
        animate={{ opacity: 1, rotateX: 0 }}
        transition={{ duration: duration.ui }}
        className="min-w-0 flex-1 p-5"
      >
        <div className="-mx-5 -mt-5 mb-4 h-24 overflow-hidden">
          <img
            src={photoFor(booking.resourceName)}
            alt=""
            loading="lazy"
            width={1100}
            height={825}
            className="photo size-full object-cover"
          />
        </div>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-2xl">{booking.resourceName}</h3>
          <p
            className={`shrink-0 rounded-full px-3 py-1 text-sm font-semibold text-void ${stripe[booking.status]}`}
          >
            {states[booking.status]}
          </p>
        </div>
        <p className="mt-4 font-mono text-4xl font-medium tracking-tight">{time(booking.start)}</p>
        <p className="font-mono text-sm">
          {dayLabel(booking.start)}, until {time(booking.end)}
        </p>
        <div className="mt-3 text-sm text-muted">
          <CheckInWindow booking={booking} />
        </div>
        {children}
      </motion.div>
    </article>
  );
}
