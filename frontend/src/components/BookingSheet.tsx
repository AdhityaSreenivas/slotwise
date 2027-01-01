import { Check, CheckCircle } from '@phosphor-icons/react';
import { motion } from 'motion/react';
import { lazy, Suspense, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { one, useWrite } from '../api/hooks';
import type { Resource, Slot } from '../api/schemas';
import { useAuth } from '../lib/auth';
import { dayLabel, time } from '../lib/time';
import { duration, outExpo, spring, still } from '../styles/motion';
import { addToCalendar } from '../lib/calendar';
import { kinds } from '../lib/kinds';
import Info from './Info';
import { CheckInWindow } from './Ticket';
import { Button, buttonClass, Problem, Sheet } from './ui';

const LottieCheck = lazy(() => import('./LottieCheck'));

const linkButton = `${buttonClass()} w-full`;

// Shown at once, and instead of the animation with reduced motion.
const tick = (
  <span className="m-2 grid size-24 place-items-center rounded-full bg-void text-volt">
    <Check size={52} weight="bold" aria-hidden />
  </span>
);

/** The confirmed time, letter by letter like a station board. */
const Board = ({ text }: { text: string }) => (
  <p aria-label={text} className="flex justify-center gap-1 font-mono text-2xl font-medium">
    {[...text].map((c, i) =>
      c === ' ' ? (
        <span key={i} className="w-2" />
      ) : (
        <span
          key={i}
          aria-hidden
          className="flip-in flex h-13 w-9 items-center justify-center leading-none rounded-lg bg-void text-volt"
          style={{ animationDelay: `${200 + i * 45}ms` }}
        >
          {c}
        </span>
      ),
    )}
  </p>
);

export default function BookingSheet({
  resource,
  slot,
  others,
  onPick,
  onLost,
  onClose,
}: {
  resource: Resource;
  slot: Slot;
  others: Slot[];
  onPick: (slot: Slot) => void;
  onLost: (start: string) => void;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  // One key per user action: a retry after a dropped connection reuses it.
  const key = useRef(crypto.randomUUID());
  const [lost, setLost] = useState(false);
  const [copied, setCopied] = useState(false);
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
        <>
          <motion.div
            aria-hidden
            initial={{ clipPath: 'circle(0% at 50% 85%)' }}
            animate={{ clipPath: 'circle(150% at 50% 85%)' }}
            transition={{ duration: duration.sheet, ease: outExpo }}
            className="absolute inset-0 bg-aqua"
          />
          <div className="relative space-y-4 text-center text-void">
            <div className="mx-auto size-28">
              {still() ? (
                tick
              ) : (
                <Suspense fallback={tick}>
                  <LottieCheck />
                </Suspense>
              )}
            </div>
            <p className="display text-2xl">{book.data.resourceName}</p>
            <Board text={time(book.data.start)} />
            <p className="font-semibold">{dayLabel(book.data.start)}</p>
            <div className="rounded-card bg-void/10 p-4 text-sm">
              <p className="font-semibold">
                Use the 6-character code printed at the venue.
                <Info label="the check-in code" more="remote-check-in">
                  The code shows that you are really there. Without a check-in the slot goes to the
                  next person 15 minutes after the start.
                </Info>
              </p>
              <CheckInWindow booking={book.data} />
            </div>
            <Link to="/me" className={`${buttonClass('dark')} w-full`}>
              View my bookings
            </Link>
            <div className="grid grid-cols-2 gap-3">
              <Button look="ghost" className="px-3!" onClick={() => addToCalendar(book.data!)}>
                Add to calendar
              </Button>
              <Button
                look="ghost"
                className="px-3!"
                onClick={() =>
                  void navigator.clipboard.writeText(`${resource.name}, ${when}`).then(
                    () => setCopied(true),
                    () => undefined,
                  )
                }
              >
                {copied ? 'Copied' : 'Copy details'}
              </Button>
            </div>
          </div>
        </>
      ) : (
        <div className="space-y-5">
          <div className={`rounded-card p-5 ${taken ? 'hatch' : kinds[resource.type].tone}`}>
            <p className="font-semibold">{resource.name}</p>
            <p className="my-1 font-mono text-4xl font-medium tracking-tight">{time(slot.start)}</p>
            <p className="font-mono text-sm">
              {dayLabel(slot.start)}, until {time(slot.end)}
            </p>
          </div>
          {join.data ? (
            <>
              <p>
                Your position: <span className="font-mono text-2xl">{join.data.position}</span>. If
                the slot opens we tell you here, and you get 10 minutes to take it.
                <Info label="the 10 minutes" more="silent-offer">
                  The slot is held for you during that time, so nobody can be faster. If you do not
                  answer, it goes to the next person and nobody has to wait for you.
                </Info>
              </p>
              <Button className="w-full" onClick={onClose}>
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
            <>
              <p>
                No problem. Join the waitlist and we offer it to you if it opens.
                {slot.waitlistCount > 0 && ` ${slot.waitlistCount} already waiting.`}
                {lost && (
                  <Info label="who gets the slot" more="same-slot">
                    The first booking that reaches our database gets the slot, and the database
                    refuses every other one. Nobody can end up sharing it.
                  </Info>
                )}
              </p>
              <Problem error={join.error} />
              <Button className="w-full" pending={join.isPending} onClick={() => join.mutate(null)}>
                Join waitlist
              </Button>
              {lost && others.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, x: 40 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={spring}
                  className="rounded-card bg-pulse p-5 text-void"
                >
                  <p className="mb-3 font-semibold">Or take one of the next free slots:</p>
                  <div className="flex flex-wrap gap-2">
                    {others.map((s) => (
                      <button
                        key={s.start}
                        type="button"
                        onClick={() => onPick(s)}
                        className="min-h-11 rounded-full bg-void px-4 font-mono font-medium text-volt transition-transform active:scale-[0.96]"
                      >
                        {time(s.start)}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
              <Button look="ghost" className="w-full" onClick={onClose}>
                Pick another time
              </Button>
            </>
          ) : (
            <>
              <p className="flex items-center font-semibold">
                House rules
                <Info label="the house rules" more="two-courts">
                  They keep a few early birds from taking every evening slot. Booked by mistake?
                  Cancel within 5 minutes and there is never a strike.
                </Info>
              </p>
              <ul className="space-y-2 text-sm">
                {[
                  `You can hold ${rules.maxActivePerUser} bookings at a time.`,
                  `Up to ${rules.maxMinutesPerDay} minutes a day here.`,
                  `Cancelling less than ${rules.lateCancelMinutes} minutes before counts as a strike.`,
                  'Check in at the venue with the printed code, or the slot is released.',
                ].map((text) => (
                  <li key={text} className="flex gap-3">
                    <CheckCircle
                      size={20}
                      weight="fill"
                      aria-hidden
                      className="shrink-0 text-electric"
                    />
                    {text}
                  </li>
                ))}
              </ul>
              <Problem error={book.error} />
              <Button
                className="min-h-16 w-full text-xl"
                pending={book.isPending}
                onClick={() => book.mutate(null)}
              >
                Book {time(slot.start)}
              </Button>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
