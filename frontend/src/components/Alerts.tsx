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
        <Link to="/app" onClick={onNavigate} className="font-semibold text-electric underline">
          See what is free
        </Link>
      </Empty>
    );
  return (
    <ul className="space-y-2">
      {notices.data.notifications.map((n) => (
        <li
          key={n.id}
          className={`rounded-card p-5 ${n.type === 'waitlist_offer' ? 'bg-sun' : 'bg-haze'}`}
        >
          <p className="display mb-1 text-xl">{n.title}</p>
          <p className="text-sm">{n.body}</p>
          <p className="font-mono text-xs">
            {dayLabel(n.createdAt)}, {time(n.createdAt)}
          </p>
          {n.link?.startsWith('/') && (
            <Link
              to={n.link}
              onClick={onNavigate}
              className="inline-block min-h-11 py-2 text-sm font-semibold text-electric underline"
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
        className="relative grid size-11 place-items-center rounded-full hover:bg-white/15"
      >
        <span key={count} className={count > 0 ? 'jiggle' : ''}>
          <Bell size={24} weight="fill" aria-hidden />
        </span>
        {count > 0 && (
          <span className="absolute top-0 right-0 h-5 min-w-5 overflow-hidden rounded-full bg-volt px-1 text-center font-mono text-xs leading-5 text-void">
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
        <Sheet title="Alerts" onClose={() => setOpen(false)}>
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
  return (
    <motion.div
      initial={{ y: '-100%', opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={spring}
      className="relative flex flex-wrap items-center gap-x-5 gap-y-3 overflow-hidden bg-sun px-5 pt-4 pb-6 text-void md:rounded-card md:px-7"
    >
      {accept.data ? (
        <>
          <p className="display flex-1 text-2xl">It is yours.</p>
          <Link to="/me" onClick={onDone} className="min-h-11 py-2 font-semibold underline">
            View booking
          </Link>
        </>
      ) : expired ? (
        <>
          <p className="flex-1 font-semibold">Offer passed to the next person.</p>
          <Button look="dark" onClick={onDone}>
            Dismiss
          </Button>
        </>
      ) : (
        <>
          <p className="min-w-52 flex-1">
            <span className="display block text-2xl">{entry.resourceName} is yours to take</span>
            {dayLabel(entry.start)}, <span className="font-mono">{time(entry.start)}</span>.{' '}
            <span className="font-mono font-medium">{countdown(left)}</span> left.
          </p>
          <Button
            look="dark"
            className="beat"
            pending={accept.isPending}
            onClick={() => accept.mutate(undefined)}
          >
            Take this slot
          </Button>
          <Problem error={accept.error} />
          <span
            aria-hidden
            className="absolute inset-x-0 bottom-0 h-2 origin-left bg-void"
            style={{
              transform: `scaleX(${Math.min(1, left / OFFER_MS)})`,
              transition: 'transform 1s linear',
            }}
          />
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
