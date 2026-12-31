import { Bell } from '@phosphor-icons/react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { none, one, useNotifications, useWaitlist, useWrite } from '../api/hooks';
import type { Entry } from '../api/schemas';
import { useAuth } from '../lib/auth';
import { countdown, dayLabel, time } from '../lib/time';
import { useNow } from '../lib/useNow';
import { duration, spring } from '../styles/motion';
import { Button, Empty, Problem, Sheet, Skeleton } from './ui';

export function NoticeList({ onNavigate }: { onNavigate?: () => void }) {
  const notices = useNotifications();
  const read = useWrite((id: string) => api(`/notifications/${id}/read`, none, { method: 'POST' }));
  const sent = useRef(new Set<string>());
  // Items on screen count as read.
  useEffect(() => {
    for (const n of notices.data?.notifications ?? []) {
      if (n.read || sent.current.has(n.id)) continue;
      sent.current.add(n.id);
      read.mutate(n.id);
    }
  }, [notices.data, read]);

  if (notices.isPending) return <Skeleton />;
  if (!notices.data?.notifications.length)
    return (
      <Empty text="No alerts yet.">
        <Link to="/app" onClick={onNavigate} className="font-semibold text-tide-ink underline">
          See what is free
        </Link>
      </Empty>
    );
  return (
    <ul className="space-y-2">
      {notices.data.notifications.map((n) => (
        <li key={n.id} className="rounded-xl border border-haze p-3">
          <p className="font-semibold">{n.title}</p>
          <p className="text-sm">{n.body}</p>
          <p className="font-mono text-xs text-muted">
            {dayLabel(n.createdAt)}, {time(n.createdAt)}
          </p>
          {n.link?.startsWith('/') && (
            <Link
              to={n.link}
              onClick={onNavigate}
              className="inline-block min-h-11 py-2 text-sm font-semibold text-tide-ink underline"
            >
              Open
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

export function BellButton() {
  const count = useNotifications().data?.unreadCount ?? 0;
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={`Notifications, ${count} unread`}
        onClick={() => setOpen(true)}
        className="relative grid size-11 place-items-center rounded-full hover:bg-mist"
      >
        <Bell size={24} aria-hidden />
        {count > 0 && (
          <span className="absolute top-0 right-0 h-5 min-w-5 overflow-hidden rounded-full bg-violet px-1 text-center font-mono text-xs leading-5 text-white">
            <motion.span
              key={count}
              className="block"
              initial={{ y: 12 }}
              animate={{ y: 0 }}
              transition={{ duration: duration.ui }}
            >
              {count}
            </motion.span>
          </span>
        )}
      </button>
      {open && (
        <Sheet title="Alerts" drawer onClose={() => setOpen(false)}>
          <NoticeList onNavigate={() => setOpen(false)} />
        </Sheet>
      )}
    </>
  );
}

const OFFER_MS = 10 * 60_000;

function Offer({ entry, onDone }: { entry: Entry; onDone: () => void }) {
  const now = useNow();
  const left = Date.parse(entry.offerExpiresAt ?? '') - now;
  const expired = entry.status === 'expired' || left <= 0;
  const key = useRef(crypto.randomUUID());
  const accept = useWrite(() =>
    api(`/waitlist/${entry.id}/accept`, one.booking, {
      method: 'POST',
      idempotencyKey: key.current,
    }),
  );
  const length = 2 * Math.PI * 18;
  return (
    <motion.div
      initial={{ y: '-100%', opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={spring}
      className="flex flex-wrap items-center gap-3 bg-amber px-4 py-3 text-night"
    >
      {accept.data ? (
        <>
          <p className="flex-1 font-semibold">It is yours. {entry.resourceName} is booked.</p>
          <Link to="/me" onClick={onDone} className="min-h-11 py-2 font-semibold underline">
            View booking
          </Link>
        </>
      ) : expired ? (
        <>
          <p className="flex-1 font-semibold">Offer passed to the next person.</p>
          <Button look="quiet" onClick={onDone}>
            Dismiss
          </Button>
        </>
      ) : (
        <>
          <svg viewBox="0 0 40 40" className="size-10 -rotate-90" aria-hidden>
            <circle
              cx="20"
              cy="20"
              r="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
              strokeDasharray={length}
              strokeDashoffset={length * (1 - Math.min(1, left / OFFER_MS))}
              style={{ transition: 'stroke-dashoffset 1s linear' }}
            />
          </svg>
          <p className="min-w-40 flex-1">
            <span className="font-semibold">
              {entry.resourceName} is open, {dayLabel(entry.start)} {time(entry.start)}.
            </span>{' '}
            <span className="font-mono">{countdown(left)}</span> left.
          </p>
          <Button pending={accept.isPending} onClick={() => accept.mutate(undefined)}>
            Take this slot
          </Button>
          <Problem error={accept.error} />
        </>
      )}
    </motion.div>
  );
}

export function OfferBanner() {
  const { user } = useAuth();
  const list = useWaitlist();
  const [seen, setSeen] = useState<string[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const offered = list.data?.find((e) => e.status === 'offered');
  if (offered && !seen.includes(offered.id)) setSeen([...seen, offered.id]);
  // Keep showing an offer this session saw, so it can say what happened to it.
  const entry = list.data?.find((e) => seen.includes(e.id) && !dismissed.includes(e.id));
  return (
    <div aria-live="polite">
      <AnimatePresence>
        {user && entry && (
          <Offer
            key={entry.id}
            entry={entry}
            onDone={() => setDismissed([...dismissed, entry.id])}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
