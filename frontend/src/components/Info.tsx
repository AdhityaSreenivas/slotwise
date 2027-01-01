import { Info as Icon } from '@phosphor-icons/react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

const GAP = 8;

/**
 * A small "i" that explains a step or a rule. It uses the browser's own popover, so tap, Enter,
 * Escape and a click outside all work, and it can sit on top of an open sheet.
 */
export default function Info({
  label,
  children,
  more,
}: {
  /** What it explains. Read out as "About <label>". */
  label: string;
  children: ReactNode;
  /** Id of the matching entry on the edge-cases page. */
  more?: string;
}) {
  const id = `info${useId().replace(/\W/g, '')}`;
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = box.current!;
    const close = (event: Event) => {
      if (!el.contains(event.target as Node)) el.hidePopover();
    };
    const toggled = (event: Event) => {
      if ((event as ToggleEvent).newState !== 'open') {
        removeEventListener('scroll', close, true);
        return;
      }
      const at = button.current!.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = el;
      const room = document.documentElement.clientWidth - width - 12;
      const below = at.bottom + GAP;
      el.style.left = `${Math.max(12, Math.min(at.left + at.width / 2 - width / 2, room))}px`;
      el.style.top = `${below + height > innerHeight - 12 ? Math.max(12, at.top - GAP - height) : below}px`;
      addEventListener('scroll', close, true);
    };
    el.addEventListener('toggle', toggled);
    return () => {
      el.removeEventListener('toggle', toggled);
      removeEventListener('scroll', close, true);
    };
  }, []);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={`About ${label}`}
        {...{ popovertarget: id }}
        className="-my-2.5 inline-grid size-11 shrink-0 place-items-center rounded-full align-middle transition-transform active:scale-90"
      >
        <Icon size={22} weight="bold" aria-hidden />
      </button>
      <span ref={box} id={id} {...{ popover: 'auto' }} className="info">
        {children}
        {more && (
          <Link to={`/edge-cases#${more}`} className="mt-2 block py-1 font-semibold underline">
            How we handle this
          </Link>
        )}
      </span>
    </>
  );
}
