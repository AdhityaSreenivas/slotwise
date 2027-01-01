import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { still } from '../styles/motion';
import { useRipple } from './Ripple';
import { buttonClass, Rolling } from './ui';

/** Leans toward a mouse within 90 px. On touch it ripples instead. */
export default function Magnetic({ to, children }: { to: string; children: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const { ripple, onPointerDown } = useRipple();
  useEffect(() => {
    if (still() || !matchMedia('(hover: hover)').matches) return;
    const move = (e: PointerEvent) => {
      const el = ref.current!;
      const box = el.getBoundingClientRect();
      const [px = 0, py = 0] = el.style.translate.split(' ').map(parseFloat);
      const dx = e.clientX - (box.left - px + box.width / 2);
      const dy = e.clientY - (box.top - py + box.height / 2);
      const near = Math.abs(dx) < box.width / 2 + 90 && Math.abs(dy) < box.height / 2 + 90;
      el.style.translate = near ? `${dx * 0.35}px ${dy * 0.35}px` : '0px 0px';
    };
    addEventListener('pointermove', move, { passive: true });
    return () => removeEventListener('pointermove', move);
  }, []);
  return (
    <Link
      ref={ref}
      to={to}
      onPointerDown={onPointerDown}
      className={`${buttonClass()} min-h-16 px-8 text-xl transition-[translate,scale] duration-200`}
    >
      {ripple}
      <span>
        <Rolling>{children}</Rolling>
      </span>
    </Link>
  );
}
