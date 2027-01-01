import { Check, Lock, Plus } from '@phosphor-icons/react';
import { useState, type KeyboardEvent } from 'react';
import { motion } from 'motion/react';
import type { Slot } from '../api/schemas';
import { time } from '../lib/time';
import { useNow } from '../lib/useNow';
import { duration, outExpo, spring } from '../styles/motion';

const looks: Record<Slot['status'], string> = {
  free: 'bg-volt text-void',
  booked: 'hatch text-ink',
  mine: 'bg-aqua text-void',
  blocked: 'bg-off text-ink',
  past: 'bg-haze text-ink',
};
const words: Record<Slot['status'], string> = {
  free: 'Free',
  booked: 'Booked',
  mine: 'Yours',
  blocked: 'Blocked',
  past: 'Past',
};
const icons = { free: Plus, mine: Check, blocked: Lock, booked: null, past: null };
const parts = [
  ['Morning', 0, 12],
  ['Afternoon', 12, 17],
  ['Evening', 17, 24],
] as const;
const hourOf = (iso: string) => ((Date.parse(iso) / 60_000 + 330) % 1440) / 60;

export default function SlotGrid({
  slots,
  lost,
  picked,
  onPick,
}: {
  slots: Slot[];
  lost: string | null;
  picked?: string;
  onPick: (slot: Slot) => void;
}) {
  const now = useNow(15_000);
  const firstOpen = Math.max(
    0,
    slots.findIndex((s) => s.status === 'free'),
  );
  const [cursor, setCursor] = useState<number | null>(null);
  const active = cursor ?? firstOpen;

  // Up and down walk the hours. Left and right jump to the slot beside this one.
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const cells = [...event.currentTarget.querySelectorAll('button')];
    const at = cells[active]?.getBoundingClientRect();
    if (!at || !/^Arrow/.test(event.key)) return;
    event.preventDefault();
    let next = active + (event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1);
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const side = event.key === 'ArrowRight' ? 1 : -1;
      const beside = cells
        .map((c, i) => ({ i, box: c.getBoundingClientRect() }))
        .filter(({ box }) => (box.left - at.left) * side > 10)
        .sort(
          (a, b) =>
            Math.abs(a.box.left - at.left) - Math.abs(b.box.left - at.left) ||
            Math.abs(a.box.top - at.top) - Math.abs(b.box.top - at.top),
        )[0];
      if (beside) next = beside.i;
    }
    next = Math.min(cells.length - 1, Math.max(0, next));
    setCursor(next);
    cells[next]?.focus();
  };

  return (
    <div
      role="group"
      aria-label="Time slots. Use arrow keys to move."
      onKeyDown={move}
      className="grid grid-cols-1 items-start gap-8 md:grid-cols-3 md:gap-6"
    >
      {parts.map(([name, from, to], column) => {
        const rows = slots
          .map((s, i) => ({ s, i }))
          .filter(({ s }) => hourOf(s.start) >= from && hourOf(s.start) < to);
        if (!rows.length) return null;
        const open = rows.filter(({ s }) => s.status === 'free').length;
        return (
          <motion.section
            key={name}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: duration.ui, ease: outExpo, delay: column * 0.02 }}
          >
            <h2 className="mb-3 flex items-baseline justify-between text-2xl">
              {name}
              <span className="font-mono text-sm font-medium tracking-normal">{open} free</span>
            </h2>
            <ul className="space-y-2">
              {rows.map(({ s, i }) => {
                const can = s.status === 'free' || s.status === 'booked' || s.status === 'mine';
                const Icon = icons[s.status];
                const start = Date.parse(s.start);
                const through = (now - start) / (Date.parse(s.end) - start);
                return (
                  <li key={s.start} className="relative">
                    <motion.button
                      type="button"
                      tabIndex={i === active ? 0 : -1}
                      aria-disabled={!can}
                      data-status={s.status}
                      onFocus={() => setCursor(i)}
                      onClick={() => can && onPick(s)}
                      whileTap={can ? { scale: 0.96 } : undefined}
                      animate={{ scale: picked === s.start ? 1.04 : 1 }}
                      transition={spring}
                      className={`grid w-full grid-cols-[5.5rem_1fr] items-center rounded-2xl text-left ${s.status === 'past' ? 'opacity-40' : ''}`}
                    >
                      <span className="font-mono text-sm font-medium">{time(s.start)}</span>{' '}
                      <span
                        className={`flex min-h-13 items-center justify-between rounded-2xl px-4 font-semibold ${looks[s.status]} ${lost === s.start ? 'lost' : ''} ${picked === s.start ? 'ring-4 ring-electric' : ''}`}
                      >
                        {words[s.status]}
                        {Icon && <Icon aria-hidden weight="bold" size={20} />}
                      </span>
                    </motion.button>
                    {through >= 0 && through < 1 && (
                      <span
                        aria-hidden
                        className="pointer-events-none absolute inset-x-0 top-0 h-full"
                        style={{ transform: `translateY(${through * 100}%)` }}
                      >
                        <span className="block h-0.5 bg-pulse" />
                        <span className="absolute -top-2.5 right-0 rounded-full bg-pulse px-2 font-mono text-xs font-medium text-void">
                          now
                        </span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </motion.section>
        );
      })}
    </div>
  );
}
