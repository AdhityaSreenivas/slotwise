import {
  Bell,
  CalendarCheck,
  ClipboardText,
  GearSix,
  SquaresFour,
  UserCircle,
  WifiSlash,
} from '@phosphor-icons/react';
import { useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import { Suspense, useSyncExternalStore, type ReactNode } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { network } from '../api/client';
import type { User } from '../api/schemas';
import { useAuth } from '../lib/auth';
import { dayLabel } from '../lib/time';
import { duration, enter, spring } from '../styles/motion';
import { Button, Skeleton } from './ui';

const subscribe = (listener: () => void) => {
  network.listeners.add(listener);
  return () => network.listeners.delete(listener);
};

export function Guard({ role, children }: { role?: 'staff' | 'admin'; children: ReactNode }) {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  if (loading) return <Skeleton className="h-40" />;
  if (!user) return <Navigate to="/login" replace state={{ from: pathname }} />;
  const allowed = !role || user.role === 'admin' || user.role === role;
  return allowed ? children : <Navigate to="/app" replace />;
}

const items = (role: User['role'] | undefined) => [
  { to: '/app', label: 'Browse', Icon: SquaresFour },
  { to: '/me', label: 'My bookings', Icon: CalendarCheck },
  { to: '/alerts', label: 'Alerts', Icon: Bell },
  { to: '/profile', label: 'Profile', Icon: UserCircle },
  ...(role === 'staff' || role === 'admin'
    ? [{ to: '/staff', label: 'Staff', Icon: ClipboardText }]
    : []),
  ...(role === 'admin' ? [{ to: '/admin', label: 'Admin', Icon: GearSix }] : []),
];

export default function Layout({ header, banner }: { header?: ReactNode; banner?: ReactNode }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const client = useQueryClient();
  const offline = useSyncExternalStore(subscribe, () => network.down);
  const suspended = user?.suspendedUntil && user.suspendedUntil > new Date().toISOString();

  return (
    <div className="md:pl-48">
      <a href="#main" className="sr-only focus:not-sr-only">
        Skip to content
      </a>
      <header className="flex items-center justify-between gap-3 border-b border-line bg-card px-4 py-2">
        <Link
          to="/"
          className="flex min-h-11 items-center font-display text-xl font-extrabold text-electric"
        >
          Slotwise
        </Link>
        <div className="flex items-center gap-2">
          {user ? (
            header
          ) : (
            <Link
              to="/login"
              className="flex min-h-11 items-center px-3 font-semibold text-electric"
            >
              Sign in
            </Link>
          )}
        </div>
      </header>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card md:inset-y-0 md:right-auto md:w-48 md:border-t-0 md:border-r"
      >
        <ul className="flex justify-around md:flex-col md:justify-start md:gap-1 md:p-3 md:pt-16">
          {items(user?.role).map(({ to, label, Icon }) => (
            <li key={to} className="min-w-0 flex-1 md:flex-none">
              <NavLink
                to={to}
                className={({ isActive }) =>
                  `relative flex min-h-14 flex-col items-center justify-center gap-1 text-center text-[11px] leading-tight md:min-h-11 md:flex-row md:justify-start md:gap-3 md:rounded-xl md:px-3 md:text-base ${
                    isActive ? 'font-semibold text-electric' : 'text-muted'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="nav"
                        transition={spring}
                        className="absolute inset-x-2 top-0 h-1 rounded-full bg-electric md:inset-y-2 md:right-auto md:left-0 md:h-auto md:w-1"
                      />
                    )}
                    <Icon size={22} aria-hidden weight={isActive ? 'fill' : 'regular'} />
                    {label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      {banner}
      {offline && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 bg-night px-4 py-2 text-white"
        >
          <WifiSlash size={20} aria-hidden />
          <span className="flex-1">You seem to be offline.</span>
          <Button onClick={() => void client.invalidateQueries()}>Retry</Button>
        </div>
      )}
      {suspended && (
        <p role="status" className="bg-sun px-4 py-2 font-semibold text-void">
          Booking is paused on your account until {dayLabel(user.suspendedUntil!)}.
        </p>
      )}
      <motion.main
        id="main"
        key={pathname}
        {...enter}
        transition={{ duration: duration.ui }}
        className="mx-auto max-w-5xl p-4 pb-28 md:p-8"
      >
        <Suspense fallback={<Skeleton className="h-40" />}>
          <Outlet />
        </Suspense>
      </motion.main>
    </div>
  );
}
