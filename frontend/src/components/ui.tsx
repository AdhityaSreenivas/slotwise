import { WarningCircle, X } from '@phosphor-icons/react';
import { motion, useReducedMotion } from 'motion/react';
import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { messageFor } from '../api/client';
import { duration, spring } from '../styles/motion';

const looks = {
  primary: 'bg-tide text-deep hover:bg-tide/90',
  quiet: 'border border-haze bg-card text-ink hover:bg-mist',
  danger: 'bg-danger text-white',
};

export function Button({
  look = 'primary',
  pending,
  className = '',
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof looks; pending?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || pending}
      aria-busy={pending}
      className={`relative min-h-11 rounded-xl px-4 font-semibold transition-transform active:scale-[0.97] disabled:opacity-60 ${looks[look]} ${className}`}
    >
      <span className={pending ? 'opacity-0' : ''}>{children}</span>
      {pending && (
        <span
          aria-hidden
          className="absolute inset-0 m-auto size-5 animate-spin rounded-full border-2 border-current border-r-transparent"
        />
      )}
    </button>
  );
}

export function Field({
  label,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <input
        {...rest}
        className="mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-haze bg-card px-3 text-base font-normal text-ink"
      />
    </label>
  );
}

export function Problem({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="shake flex items-start gap-2 text-sm font-semibold text-danger">
      <WarningCircle size={20} aria-hidden className="shrink-0" />
      {messageFor(error)}
    </p>
  );
}

export const Skeleton = ({ className = 'h-24' }: { className?: string }) => (
  <div aria-hidden className={`skeleton ${className}`} />
);

export const Empty = ({ text, children }: { text: string; children?: ReactNode }) => (
  <div className="rounded-2xl border border-dashed border-haze p-6 text-center">
    <p className="mb-3 text-muted">{text}</p>
    {children}
  </div>
);

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={`rounded-2xl border border-haze bg-card p-4 ${className}`}>{children}</div>
);

export const Title = ({ children }: { children: ReactNode }) => (
  <h1 className="mb-4 text-[28px] leading-tight">{children}</h1>
);

export function useMedia(query: string) {
  const [match, setMatch] = useState(() => globalThis.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const list = matchMedia(query);
    const update = () => setMatch(list.matches);
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return match;
}

/** A modal panel: bottom sheet on phones, optionally a right drawer on wide screens. */
export function Sheet({
  title,
  onClose,
  children,
  drawer = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  drawer?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const reduce = useReducedMotion();
  const side = useMedia('(min-width: 768px)') && drawer;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.showModal();
    return () => opener?.focus();
  }, []);
  const from = reduce ? { opacity: 0 } : side ? { x: '100%' } : { y: '100%' };
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-transparent p-0 backdrop:bg-night/60"
    >
      <motion.div
        initial={from}
        animate={{ x: 0, y: 0, opacity: 1 }}
        transition={reduce ? { duration: duration.tap } : spring}
        className={`absolute overflow-y-auto border-haze bg-card p-5 text-ink ${
          side
            ? 'inset-y-0 right-0 w-96 border-l'
            : 'inset-x-0 bottom-0 mx-auto max-h-[90dvh] max-w-lg rounded-t-3xl border-t'
        }`}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-xl">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-mist"
          >
            <X size={20} aria-hidden />
          </button>
        </div>
        {children}
      </motion.div>
    </dialog>
  );
}
