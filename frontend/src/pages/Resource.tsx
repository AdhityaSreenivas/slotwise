import { motion } from 'motion/react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAvailability, useResource } from '../api/hooks';
import type { Slot } from '../api/schemas';
import BookingSheet from '../components/BookingSheet';
import SlotGrid from '../components/SlotGrid';
import { Button, Empty, Problem, Skeleton, Title } from '../components/ui';
import { campusInstant, dateKey, dayLabel } from '../lib/time';
import { duration, outExpo, spring } from '../styles/motion';

export default function ResourcePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const resource = useResource(id);
  const days = Array.from({ length: 7 }, (_, i) => dateKey(Date.now(), i));
  const [[index, direction], setDay] = useState<[number, number]>([0, 0]);
  const [picked, setPicked] = useState<Slot | null>(null);
  const [lost, setLost] = useState<string | null>(null);
  const day = days[index]!;
  const availability = useAvailability(id, day);

  const go = (next: number) => {
    if (next >= 0 && next < days.length) setDay([next, Math.sign(next - index)]);
  };

  if (resource.isError)
    return (
      <Empty text="We could not load this.">
        <Problem error={resource.error} />
        <Button onClick={() => void resource.refetch()}>Retry</Button>
      </Empty>
    );

  return (
    <>
      <Link to="/app" className="inline-block min-h-11 py-2 font-semibold text-electric">
        Back to all
      </Link>
      {resource.data ? (
        <>
          <Title>{resource.data.name}</Title>
          <p className="-mt-3 mb-4 text-muted">{resource.data.location}</p>
        </>
      ) : (
        <Skeleton className="mb-4 h-16" />
      )}
      <div role="group" aria-label="Day" className="mb-4 flex gap-1 overflow-x-auto p-1">
        {days.map((value, i) => {
          const [weekday, date] = dayLabel(campusInstant(value, '12:00')).split(', ');
          return (
            <button
              key={value}
              type="button"
              aria-pressed={i === index}
              onClick={() => go(i)}
              className={`relative min-h-14 min-w-16 flex-1 rounded-xl text-sm ${i === index ? 'text-white' : 'bg-card'}`}
            >
              {i === index && (
                <motion.span
                  layoutId="day"
                  transition={spring}
                  className="absolute inset-0 rounded-xl bg-electric"
                />
              )}
              <span className="relative block font-semibold">{i === 0 ? 'Today' : weekday}</span>
              <span className="relative block font-mono text-xs">{date}</span>
            </button>
          );
        })}
      </div>
      <motion.div
        key={day}
        initial={{ opacity: 0, x: direction * 8 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: duration.ui, ease: outExpo }}
        onPanEnd={(event, info) => {
          if ((event as PointerEvent).pointerType !== 'touch') return;
          if (Math.abs(info.offset.x) > 60 && Math.abs(info.offset.x) > 2 * Math.abs(info.offset.y))
            go(index + (info.offset.x < 0 ? 1 : -1));
        }}
        style={{ touchAction: 'pan-y' }}
      >
        {availability.data ? (
          <SlotGrid
            slots={availability.data.slots}
            lost={lost}
            onPick={(s) => (s.status === 'mine' ? navigate('/me') : setPicked(s))}
          />
        ) : availability.isError ? (
          <Empty text="Times did not load.">
            <Button onClick={() => void availability.refetch()}>Retry</Button>
          </Empty>
        ) : (
          <Skeleton className="h-64" />
        )}
      </motion.div>
      {picked && resource.data && (
        <BookingSheet
          resource={resource.data}
          slot={picked}
          onLost={setLost}
          onClose={() => setPicked(null)}
        />
      )}
    </>
  );
}
