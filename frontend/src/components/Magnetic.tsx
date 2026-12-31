import { useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';

/** Desktop: leans toward the pointer (8 px at most). Touch: a tap ripple. */
export default function Magnetic({ to, children }: { to: string; children: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const [ripple, setRipple] = useState<{ x: number; y: number; id: number } | null>(null);
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lean = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || still()) return;
    const box = ref.current!.getBoundingClientRect();
    const pull = (d: number, half: number) => Math.max(-8, Math.min(8, (d / half) * 8));
    const x = pull(e.clientX - box.left - box.width / 2, box.width / 2);
    const y = pull(e.clientY - box.top - box.height / 2, box.height / 2);
    ref.current!.style.translate = `${x}px ${y}px`;
  };
  return (
    <Link
      ref={ref}
      to={to}
      onPointerMove={lean}
      onPointerLeave={() => (ref.current!.style.translate = '0 0')}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' || still()) return;
        const box = e.currentTarget.getBoundingClientRect();
        setRipple({ x: e.clientX - box.left, y: e.clientY - box.top, id: Date.now() });
      }}
      className="relative inline-flex min-h-14 items-center overflow-hidden rounded-2xl bg-tide px-6 text-lg font-semibold text-deep transition-[translate,scale] duration-150 active:scale-[0.97]"
    >
      {ripple && (
        <span key={ripple.id} className="ripple" style={{ left: ripple.x, top: ripple.y }} />
      )}
      <span className="relative">{children}</span>
    </Link>
  );
}
