import { Check, Lock, Plus } from '@phosphor-icons/react';
import { useState, type KeyboardEvent } from 'react';
import type { Slot } from '../api/schemas';
import { time } from '../lib/time';

const looks: Record<Slot['status'], string> = {
  free: 'bg-tide text-deep border-tide',
  booked: 'hatch text-night border-haze',
  mine: 'bg-sapphire/20 text-sapphire-ink border-sapphire border-2',
  blocked: 'bg-off text-muted border-off',
  past: 'bg-card text-ink border-haze opacity-40',
};
const words: Record<Slot['status'], string> = {
  free: 'Free',
  booked: 'Booked',
  mine: 'Yours',
  blocked: 'Blocked',
  past: 'Past',
};

export default function SlotGrid({
  slots,
  lost,
  onPick,
}: {
  slots: Slot[];
  lost: string | null;
  onPick: (slot: Slot) => void;
}) {
  const firstOpen = Math.max(
    0,
    slots.findIndex((s) => s.status === 'free'),
  );
  const [cursor, setCursor] = useState<number | null>(null);
  const active = cursor ?? firstOpen;

  const move = (event: KeyboardEvent<HTMLUListElement>) => {
    const cells = [...event.currentTarget.querySelectorAll('button')];
    const columns = cells.filter((c) => c.offsetTop === cells[0]?.offsetTop).length || 1;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = Math.min(cells.length - 1, Math.max(0, active + step));
    setCursor(next);
    cells[next]?.focus();
  };

  return (
    <ul
      aria-label="Time slots. Use arrow keys to move."
      onKeyDown={move}
      className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2"
    >
      {slots.map((s, i) => {
        const can = s.status === 'free' || s.status === 'booked' || s.status === 'mine';
        return (
          <li key={s.start}>
            <button
              type="button"
              tabIndex={i === active ? 0 : -1}
              aria-disabled={!can}
              aria-label={`${time(s.start)}, ${words[s.status]}`}
              data-status={s.status}
              onFocus={() => setCursor(i)}
              onClick={() => can && onPick(s)}
              className={`flex min-h-16 w-full flex-col items-center justify-center rounded-xl border p-1 transition-transform active:scale-[0.97] ${looks[s.status]} ${lost === s.start ? 'shake hatch-in' : ''}`}
            >
              <span className="font-mono text-sm font-medium">{time(s.start)}</span>
              <span className="flex items-center gap-1 text-xs font-semibold">
                {s.status === 'free' && <Plus aria-hidden />}
                {s.status === 'mine' && <Check aria-hidden />}
                {s.status === 'blocked' && <Lock aria-hidden />}
                {words[s.status]}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
