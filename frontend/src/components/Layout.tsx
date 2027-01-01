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
import { Suspense, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { network } from '../api/client';
import type { User } from '../api/schemas';
import { useAuth } from '../lib/auth';
import { dayLabel } from '../lib/time';
import { duration, enter, spring } from '../styles/motion';
import { Button, Skeleton, Toasts, useMedia } from './ui';
import VerifyEmail from './VerifyEmail';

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

function Item({ to, label, Icon, wide }: ReturnType<typeof items>[number] & { wide: boolean }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        wide
          ? `relative flex min-h-11 items-center rounded-full px-4 font-semibold ${isActive ? 'text-void' : 'text-white'}`
          : `relative flex h-16 flex-col items-center justify-center gap-0.5 text-center text-xs leading-tight ${isActive ? 'font-semibold text-ink' : 'text-muted'}`
      }
    >
      {({ isActive }) =>
        wide ? (
          <>
            {isActive && (
              <motion.span
                layoutId="nav"
                transition={spring}
                className="absolute inset-0 rounded-full bg-pulse"
              />
            )}
            <span className="relative">{label}</span>
          </>
        ) : (
          <>
            <span className="relative grid h-8 w-14 place-items-center">
              {isActive && (
                <motion.span
                  layoutId="tab"
                  transition={spring}
                  className="absolute inset-0 rounded-full bg-pulse"
                />
              )}
              <motion.span
                className="relative"
                animate={{ scale: isActive ? [0.8, 1.15, 1] : 1 }}
                transition={{ duration: duration.sheet }}
              >
                <Icon size={22} aria-hidden weight={isActive ? 'fill' : 'regular'} />
              </motion.span>
            </span>
            {label}
          </>
        )
      }
    </NavLink>
  );
}

export default function Layout({ header, banner }: { header?: ReactNode; banner?: ReactNode }) {
  const { user } = useAuth();
  const { pathname, hash } = useLocation();
  // A page opened from the footer should start at its top.
  useEffect(() => {
    if (!hash) scrollTo(0, 0);
  }, [pathname, hash]);
  const client = useQueryClient();
  const wide = useMedia('(min-width: 768px)');
  const offline = useSyncExternalStore(subscribe, () => network.down);
  const suspended = user?.suspendedUntil && user.suspendedUntil > new Date().toISOString();
  const account = user ? (
    header
  ) : (
    <Link
      to="/login"
      className="flex min-h-11 items-center rounded-full bg-volt px-5 font-semibold text-void"
    >
      Sign in
    </Link>
  );
  const logo = (
    <Link to="/" className="display flex min-h-11 items-center px-3 text-2xl">
      Slotwise
    </Link>
  );
  const links = items(user?.role).map((item) => (
    <li key={item.to} className="min-w-0 max-md:flex-1">
      <Item {...item} wide={wide} />
    </li>
  ));

  return (
    <div className="min-h-svh md:pt-24">
      <a href="#main" className="sr-only focus:not-sr-only">
        Skip to content
      </a>
      {wide ? (
        <header className="fixed inset-x-0 top-4 z-30 mx-auto flex w-max max-w-[calc(100%-32px)] items-center gap-2 rounded-full bg-void/85 p-2 text-white shadow-float backdrop-blur-md">
          {logo}
          <nav aria-label="Main">
            <ul className="flex">{links}</ul>
          </nav>
          {account}
        </header>
      ) : (
        <>
          <header className="flex items-center justify-between bg-void px-2 py-2 text-white">
            {logo}
            {account}
          </header>
          <nav
            aria-label="Main"
            className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card pb-[env(safe-area-inset-bottom)]"
          >
            <ul className="flex">{links}</ul>
          </nav>
        </>
      )}
      <div className="mx-auto max-w-6xl md:px-8">
        {banner}
        {offline && (
          <motion.div
            role="alert"
            initial={{ y: '-100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={spring}
            className="flex flex-wrap items-center gap-3 bg-coral px-5 py-3 text-void md:rounded-card"
          >
            <WifiSlash size={24} weight="bold" aria-hidden />
            <span className="flex-1 font-semibold">We lost the connection.</span>
            <Button look="dark" onClick={() => void client.invalidateQueries()}>
              Retry
            </Button>
          </motion.div>
        )}
        {user && !user.emailVerified && <VerifyEmail email={user.email} />}
        {suspended && (
          <p role="status" className="bg-sun px-5 py-3 font-semibold text-void md:rounded-card">
            Booking is paused on your account until {dayLabel(user.suspendedUntil!)}.
          </p>
        )}
      </div>
      <motion.main
        id="main"
        key={pathname}
        {...enter}
        className="mx-auto max-w-6xl min-h-[60svh] px-5 pt-8 pb-16 md:px-8"
      >
        <Suspense fallback={<Skeleton className="h-40" />}>
          <Outlet />
        </Suspense>
      </motion.main>
      <footer className="border-t border-line pb-28 md:pb-6">
        <nav
          aria-label="More"
          className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-5 pt-4 text-sm font-semibold md:px-8"
        >
          {[
            ['/about', 'About Slotwise'],
            ['/edge-cases', 'What could go wrong?'],
          ].map(([to, label]) => (
            <Link
              key={to}
              to={to!}
              className="flex min-h-11 items-center underline underline-offset-4"
            >
              {label}
            </Link>
          ))}
        </nav>
      </footer>
      <Toasts />
    </div>
  );
}
