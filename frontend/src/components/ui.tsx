import { Check, WarningCircle, X } from '@phosphor-icons/react';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react';
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { messageFor } from '../api/client';
import { duration, outExpo, spring } from '../styles/motion';
import { useRipple } from './Ripple';

const looks = {
  primary: 'bg-volt text-void',
  quiet: 'border-2 border-electric text-electric bg-card',
  ghost: 'bg-haze text-ink',
  danger: 'bg-danger text-white',
  dark: 'bg-void text-white',
};
export type Look = keyof typeof looks;

export const buttonClass = (look: Look = 'primary') =>
  `btn relative isolate inline-flex min-h-12 items-center justify-center overflow-hidden rounded-full px-6 font-semibold transition-transform active:scale-[0.96] disabled:opacity-50 ${looks[look]}`;

export const Rolling = ({ children }: { children: ReactNode }) => (
  <>
    <span className="btn-label">{children}</span>
    <span className="btn-label" aria-hidden>
      {children}
    </span>
  </>
);

export function Button({
  look = 'primary',
  pending,
  className = '',
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { look?: Look; pending?: boolean }) {
  const { ripple, onPointerDown } = useRipple();
  return (
    <button
      type="button"
      {...rest}
      onPointerDown={onPointerDown}
      disabled={disabled || pending}
      aria-busy={pending}
      className={`${buttonClass(look)} ${className}`}
    >
      {ripple}
      <span className={pending ? 'opacity-0' : ''}>
        <Rolling>{children}</Rolling>
      </span>
      {pending && (
        <span aria-hidden className="dots absolute">
          <i />
          <i />
          <i />
        </span>
      )}
    </button>
  );
}

export function Field({
  label,
  check,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string; check?: boolean }) {
  return (
    <label className="field">
      <input placeholder=" " {...rest} />
      <span>{label}</span>
      {check && (
        <Check
          aria-hidden
          weight="bold"
          size={22}
          className="ok rounded-full bg-aqua p-1 text-void"
        />
      )}
    </label>
  );
}

export function Problem({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="shake flex items-start gap-2 text-sm font-semibold text-danger">
      <WarningCircle size={20} weight="fill" aria-hidden className="shrink-0" />
      {messageFor(error)}
    </p>
  );
}

export const Skeleton = ({ className = 'h-24' }: { className?: string }) => (
  <div aria-hidden className={`skeleton ${className}`} />
);

export const Empty = ({ text, children }: { text: string; children?: ReactNode }) => (
  <div className="flex flex-col items-center rounded-card bg-haze px-6 py-10 text-center">
    <svg viewBox="0 0 120 70" className="mb-5 w-36" aria-hidden>
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${30 + i * 30} ${20 + (i % 2) * 15})`}>
          <path
            d="M0 -14 L26 0 L0 14 L-26 0 Z"
            className={['fill-volt', 'fill-card', 'fill-aqua'][i]}
          />
          <path d="M-26 0 L0 14 V24 L-26 10 Z" className="fill-electric" />
          <path d="M26 0 L0 14 V24 L26 10 Z" className="fill-night" />
        </g>
      ))}
    </svg>
    <p className="display mb-4 text-xl">{text}</p>
    {children}
  </div>
);

export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={`rounded-card border border-line bg-card p-5 ${className}`}>{children}</div>
);

export const Title = ({ children }: { children: ReactNode }) => (
  <h1 className="mb-6 text-4xl md:text-7xl">{children}</h1>
);

/** A row of choices with one pill that slides to the chosen one. */
export function Pills<T extends string>({
  label,
  id,
  value,
  options,
  onChange,
}: {
  label: string;
  id: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (next: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex max-w-full rounded-full bg-haze p-1"
    >
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`relative min-h-11 rounded-full px-5 font-semibold ${value === key ? 'text-white' : ''}`}
        >
          {value === key && (
            <motion.span
              layoutId={id}
              transition={spring}
              className="absolute inset-0 rounded-full bg-electric"
            />
          )}
          <span className="relative">{text}</span>
        </button>
      ))}
    </div>
  );
}

const note = {
  text: '',
  timer: 0,
  listeners: new Set<() => void>(),
  set(text: string) {
    this.text = text;
    this.listeners.forEach((l) => l());
  },
};
export function toast(text: string) {
  note.set(text);
  clearTimeout(note.timer);
  note.timer = window.setTimeout(() => note.set(''), 4000);
}
const watch = (l: () => void) => {
  note.listeners.add(l);
  return () => note.listeners.delete(l);
};
export function Toasts() {
  const text = useSyncExternalStore(watch, () => note.text);
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-24 z-40 flex justify-center md:bottom-8"
    >
      <AnimatePresence>
        {text && (
          <motion.p
            key={text}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: duration.ui, ease: outExpo }}
            className="rounded-full bg-void px-6 py-3 font-semibold text-white shadow-float"
          >
            {text}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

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

/** A modal: bottom sheet with a drag handle on phones, side panel on wide screens, or a dialog. */
export function Sheet({
  title,
  onClose,
  children,
  confirm = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  confirm?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const reduce = useReducedMotion();
  const wide = useMedia('(min-width: 768px)');
  const drag = useDragControls();
  const kind = confirm ? 'confirm' : wide ? 'side' : 'bottom';
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.showModal();
    return () => opener?.focus();
  }, []);
  const from = {
    confirm: { scale: 0.92, opacity: 0 },
    side: { x: '100%' },
    bottom: { y: '100%' },
  }[kind];
  const place = {
    confirm: 'inset-x-4 top-1/2 mx-auto max-w-md rounded-card',
    side: 'inset-y-3 right-3 w-[440px] rounded-[28px]',
    bottom: 'inset-x-0 bottom-0 max-h-[92dvh] rounded-t-[28px]',
  }[kind];
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-transparent p-0 backdrop:bg-void/70"
    >
      <motion.div
        initial={reduce ? { opacity: 0 } : from}
        animate={{ x: 0, y: confirm ? '-50%' : 0, scale: 1, opacity: 1 }}
        style={confirm ? { y: '-50%' } : undefined}
        transition={reduce ? { duration: 0.15 } : spring}
        drag={kind === 'bottom' ? 'y' : false}
        dragListener={false}
        dragControls={drag}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.8 }}
        onDragEnd={(_, info) => (info.offset.y > 110 || info.velocity.y > 600) && onClose()}
        className={`absolute overflow-x-hidden overflow-y-auto bg-card p-6 text-ink ${place}`}
      >
        {kind === 'bottom' && (
          <div
            aria-hidden
            onPointerDown={(e) => drag.start(e)}
            className="-mt-6 mb-1 flex h-9 cursor-grab touch-none items-center justify-center"
          >
            <span className="h-1.5 w-12 rounded-full bg-off" />
          </div>
        )}
        <div className="relative z-10 mb-4 flex items-start justify-between gap-3">
          <h2 className="pt-2 text-2xl">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-haze transition-transform active:scale-90"
          >
            <X size={20} weight="bold" aria-hidden />
          </button>
        </div>
        {children}
      </motion.div>
    </dialog>
  );
}
