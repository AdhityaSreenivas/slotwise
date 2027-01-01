import { useQuery } from '@tanstack/react-query';
import { animate, useReducedMotion } from 'motion/react';
import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { api } from '../api/client';
import { none, one, useResources, useWrite } from '../api/hooks';
import * as s from '../api/schemas';
import Select from '../components/Select';
import { Button, Card, Empty, Field, Problem, Skeleton, Title } from '../components/ui';
import { campusInstant, dateKey, dayLabel, time } from '../lib/time';
import { duration } from '../styles/motion';
import { useDayBookings } from './Staff';

function CountUp({ value, suffix = '' }: { value: number; suffix?: string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const run = animate(0, value, {
      duration: reduce ? 0 : duration.sheet,
      onUpdate: (v) => setShown(Math.round(v)),
    });
    return () => run.stop();
  }, [value, reduce]);
  return (
    <span className="font-mono text-4xl font-medium md:text-7xl">
      {reduce ? value : shown}
      {suffix}
    </span>
  );
}

function Stats() {
  const from = dateKey(Date.now(), -7);
  const to = dateKey(Date.now(), 7);
  const stats = useQuery({
    queryKey: ['stats', from, to],
    queryFn: () => api(`/admin/stats?from=${from}&to=${to}`, s.stats),
  });
  if (!stats.data) return <Skeleton />;
  const tiles = [
    ['Bookings', stats.data.bookings, ''],
    ['No-show rate', Math.round(stats.data.noShowRate * 100), '%'],
    ['Utilisation', Math.round(stats.data.utilisation * 100), '%'],
    ['Waitlist fills', stats.data.waitlistFills, ''],
  ] as const;
  return (
    <section aria-label="Stats">
      <p className="mb-2 text-sm text-muted">Seven days back to seven days ahead.</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([label, value, suffix], i) => (
          <div
            key={label}
            className={`rounded-card p-5 text-void ${['bg-volt', 'bg-pulse', 'bg-aqua', 'bg-sun'][i]}`}
          >
            <CountUp value={value} suffix={suffix} />
            <p className="font-semibold">{label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

const clocks = Array.from({ length: 33 }, (_, i) => {
  const m = 360 + i * 30;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 ? '30' : '00'}`;
});

function BlockTime() {
  const resources = useResources();
  const [form, setForm] = useState({
    resourceId: '',
    date: dateKey(Date.now(), 1),
    from: '09:00',
    to: '12:00',
    reason: '',
  });
  const [preview, setPreview] = useState(false);
  const resourceId = form.resourceId || resources.data?.[0]?.id || '';
  const start = campusInstant(form.date, form.from).toISOString();
  const end = campusInstant(form.date, form.to).toISOString();
  const day = useDayBookings(form.date, resourceId);
  const hit = (day.data ?? []).filter(
    (b) => b.status === 'confirmed' && b.start < end && b.end > start,
  );
  const create = useWrite(() =>
    api('/admin/blocks', z.object({ block: s.block, cancelledBookingIds: z.array(z.string()) }), {
      method: 'POST',
      body: { resourceId, start, end, reason: form.reason },
    }),
  );
  const undo = useWrite((id: string) => api(`/admin/blocks/${id}`, none, { method: 'DELETE' }));
  const set = (key: keyof typeof form) => ({
    value: key === 'resourceId' ? resourceId : form[key],
    onChange: (e: { target: { value: string } }) => {
      setForm({ ...form, [key]: e.target.value });
      setPreview(false);
      create.reset();
      undo.reset();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setPreview(true);
  };
  return (
    <Card>
      <h2 className="mb-4 text-2xl">Block a time</h2>
      <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select label="Resource" {...set('resourceId')}>
          {resources.data?.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
        <Field label="Date" type="date" required min={dateKey()} {...set('date')} />
        <Select label="From" {...set('from')}>
          {clocks.map((c) => (
            <option key={c} value={c}>
              {time(campusInstant(form.date || dateKey(), c))}
            </option>
          ))}
        </Select>
        <Select label="To" {...set('to')}>
          {clocks.map((c) => (
            <option key={c} value={c}>
              {time(campusInstant(form.date || dateKey(), c))}
            </option>
          ))}
        </Select>
        <Field label="Reason" required minLength={3} {...set('reason')} />
        <Button type="submit" look="quiet" className="self-end" disabled={!(start < end)}>
          Check what it affects
        </Button>
      </form>
      {preview && !create.data && (
        <div className="mt-4 space-y-2 rounded-card bg-sun p-5" role="status">
          <p className="font-semibold">
            {day.isPending
              ? 'Looking for bookings'
              : `${hit.length} booking${hit.length === 1 ? '' : 's'} will be cancelled`}
          </p>
          <ul>
            {hit.map((b) => (
              <li key={b.id}>
                {b.userName}, <span className="font-mono">{time(b.start)}</span>
              </li>
            ))}
          </ul>
          <Problem error={create.error} />
          <Button
            look="danger"
            disabled={!day.data}
            pending={create.isPending}
            onClick={() => create.mutate(undefined)}
          >
            Confirm block
          </Button>
        </div>
      )}
      {create.data && (
        <div className="mt-4 space-y-2" role="status">
          {undo.isSuccess ? (
            <p>Block removed. Cancelled bookings stay cancelled.</p>
          ) : (
            <>
              <p>
                Blocked. {create.data.cancelledBookingIds.length} cancelled and the people were
                told.
              </p>
              <Problem error={undo.error} />
              <Button look="quiet" onClick={() => undo.mutate(create.data.block.id)}>
                Remove this block
              </Button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}

function UserRow({ user }: { user: s.User }) {
  const [reason, setReason] = useState('');
  const clear = useWrite(() =>
    api(`/admin/users/${user.id}/clear-strikes`, one.user, { method: 'POST', body: { reason } }),
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    clear.mutate(undefined, { onSuccess: () => setReason('') });
  };
  return (
    <li className="space-y-2 border-t border-line py-3">
      <p>
        <span className="font-semibold">{user.name}</span>{' '}
        <span className="break-all text-sm text-muted">{user.email}</span>
      </p>
      <p className="text-sm">
        Strikes: <span className="font-mono">{user.strikes}</span>
        {user.suspendedUntil && ` . Paused until ${dayLabel(user.suspendedUntil)}`}
      </p>
      {(user.strikes > 0 || user.suspendedUntil) && (
        <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
          <Field
            label={`Reason to clear ${user.name}`}
            required
            minLength={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button type="submit" look="quiet" pending={clear.isPending}>
            Clear strikes
          </Button>
          <Problem error={clear.error} />
        </form>
      )}
    </li>
  );
}

function Users() {
  const [q, setQ] = useState('');
  const users = useQuery({
    queryKey: ['users', q],
    queryFn: () =>
      api(`/admin/users?q=${encodeURIComponent(q)}`, z.object({ users: z.array(s.user) })),
  });
  return (
    <Card>
      <h2 className="mb-4 text-2xl">People</h2>
      <Field label="Search by name or email" value={q} onChange={(e) => setQ(e.target.value)} />
      {users.isPending && <Skeleton className="mt-3" />}
      {users.data?.users.length === 0 && <Empty text="Nobody matches that search." />}
      <ul className="mt-3">
        {users.data?.users.map((u) => (
          <UserRow key={u.id} user={u} />
        ))}
      </ul>
    </Card>
  );
}

function Audit() {
  const audit = useQuery({
    queryKey: ['audit'],
    queryFn: () => api('/admin/audit?limit=50', z.object({ entries: z.array(s.auditEntry) })),
  });
  return (
    <Card>
      <h2 className="mb-4 text-2xl">Audit log</h2>
      {audit.isPending && <Skeleton />}
      {audit.data?.entries.length === 0 && <p className="text-muted">No staff actions yet.</p>}
      <ul>
        {audit.data?.entries.map((e) => (
          <li key={e.id} className="border-t border-line py-2 text-sm">
            <span className="font-mono">
              {dayLabel(e.createdAt)} {time(e.createdAt)}
            </span>{' '}
            {e.actorName}: {e.action.replaceAll('_', ' ')}
            {e.reason && `. ${e.reason}`}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function Admin() {
  return (
    <div className="space-y-4">
      <Title>Admin</Title>
      <Stats />
      <BlockTime />
      <Users />
      <Audit />
    </div>
  );
}
