import { ArrowUpRight } from '@phosphor-icons/react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAvailabilities, useResources } from '../api/hooks';
import type { Resource } from '../api/schemas';
import { Button, Empty, Pills, Problem, Skeleton, Title } from '../components/ui';
import { iconFor, kinds } from '../lib/kinds';
import { dateKey, time } from '../lib/time';
import { duration, outExpo } from '../styles/motion';

const filters = (Object.keys(kinds) as Resource['type'][]).map((k) => [k, kinds[k].label] as const);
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
      <Title>What do you want to play with?</Title>
      <div className="mb-6">
        <Pills label="Type" id="chip" value={kind} options={filters} onChange={setKind} />
      </div>
      {resources.isError && !resources.data && (
        <Empty text="The list did not load.">
          <Problem error={resources.error} />
          <Button onClick={() => void resources.refetch()}>Retry</Button>
        </Empty>
      )}
      {resources.data && !list.length && (
        <Empty text="Nothing of this type yet.">
          <Button onClick={() => setKind('court')}>Show sports</Button>
        </Empty>
      )}
      <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {resources.isPending &&
          [0, 1, 2].map((i) => (
            <li key={i}>
              <Skeleton className="h-80" />
            </li>
          ))}
        {list.map((r, i) => {
          const free = days[i]?.data?.slots.filter((s) => s.status === 'free');
          const Icon = iconFor(r);
          return (
            <motion.li
              key={r.id}
              initial={first ? { opacity: 0, y: 24 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: duration.sheet, ease: outExpo, delay: i * 0.04 }}
            >
              <Link
                to={`/r/${r.id}`}
                className="group block overflow-hidden rounded-card bg-card shadow-float transition-transform duration-200 hover:-translate-y-1 active:scale-[0.96]"
              >
                <div
                  className={`relative flex h-36 items-end justify-between overflow-hidden p-5 sm:h-48 ${kinds[r.type].tone}`}
                >
                  <ArrowUpRight size={28} weight="bold" aria-hidden />
                  <Icon
                    aria-hidden
                    weight="duotone"
                    className="absolute -top-3 -right-4 size-40 transition-transform duration-200 group-hover:rotate-8 group-active:rotate-8 sm:size-52"
                  />
                </div>
                <div className="p-5">
                  <h2 className="text-2xl">{r.name}</h2>
                  <p className="mt-1 text-sm text-muted">{r.location}</p>
                  {free ? (
                    <p className="mt-4 flex items-baseline justify-between gap-2 font-mono text-sm">
                      <span className="text-base font-medium">
                        {free.length > 0 && <i aria-hidden className="live-dot mr-2 text-pulse" />}
                        {free.length} free today
                      </span>
                      <span>{free[0] ? `next ${time(free[0].start)}` : 'try another day'}</span>
                    </p>
                  ) : (
                    <Skeleton className="mt-4 h-6" />
                  )}
                </div>
              </Link>
            </motion.li>
          );
        })}
      </ul>
    </>
  );
}
