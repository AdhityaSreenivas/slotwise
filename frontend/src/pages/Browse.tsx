import { motion } from 'motion/react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAvailabilities, useResources } from '../api/hooks';
import type { Resource } from '../api/schemas';
import { Button, Empty, Problem, Skeleton, Title } from '../components/ui';
import { dateKey, time } from '../lib/time';
import { duration, outExpo, spring } from '../styles/motion';

const kinds = [
  ['court', 'Courts'],
  ['equipment', 'Equipment'],
  ['room', 'Rooms'],
] as const;
let entered = false; // Cards stagger in on the first visit only.

export default function Browse() {
  const [kind, setKind] = useState<Resource['type']>('court');
  const resources = useResources();
  const list = (resources.data ?? []).filter((r) => r.type === kind && r.isActive);
  const days = useAvailabilities(
    list.map((r) => r.id),
    dateKey(),
  );
  const first = !entered;
  if (resources.data) entered = true;

  return (
    <>
      <Title>What is free</Title>
      <div role="group" aria-label="Type" className="mb-4 flex flex-wrap gap-2">
        {kinds.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
            className={`relative min-h-11 rounded-full border border-line px-4 font-semibold ${kind === value ? 'text-white' : 'bg-card'}`}
          >
            {kind === value && (
              <motion.span
                layoutId="chip"
                transition={spring}
                className="absolute inset-0 rounded-full bg-electric"
              />
            )}
            <span className="relative">{label}</span>
          </button>
        ))}
      </div>
      {resources.isError && !resources.data && (
        <Empty text="The list did not load.">
          <Problem error={resources.error} />
          <Button onClick={() => void resources.refetch()}>Retry</Button>
        </Empty>
      )}
      {resources.data && !list.length && (
        <Empty text="Nothing of this type yet.">
          <Button look="quiet" onClick={() => setKind('court')}>
            Show courts
          </Button>
        </Empty>
      )}
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {resources.isPending &&
          [0, 1, 2].map((i) => (
            <li key={i}>
              <Skeleton className="h-32" />
            </li>
          ))}
        {list.map((r, i) => {
          const free = days[i]?.data?.slots.filter((s) => s.status === 'free');
          return (
            <motion.li
              key={r.id}
              initial={first ? { opacity: 0, y: 8 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: duration.ui, ease: outExpo, delay: i * 0.04 }}
              whileTap={{ scale: 0.98 }}
            >
              <Link
                to={`/r/${r.id}`}
                className="block min-h-32 rounded-2xl border border-line bg-card p-4 hover:bg-haze"
              >
                <h2 className="text-xl">{r.name}</h2>
                <p className="text-sm text-muted">{r.location}</p>
                {free ? (
                  <p className="mt-3 text-sm">
                    <span className="font-mono text-base font-medium text-electric">
                      {free.length} free today
                    </span>
                    <br />
                    {free[0] ? (
                      <>
                        Next: <span className="font-mono">{time(free[0].start)}</span>
                      </>
                    ) : (
                      'Try another day'
                    )}
                  </p>
                ) : (
                  <Skeleton className="mt-3 h-10" />
                )}
              </Link>
            </motion.li>
          );
        })}
      </ul>
    </>
  );
}
