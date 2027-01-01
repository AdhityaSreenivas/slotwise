import { useState, type PointerEvent } from 'react';
import { still } from '../styles/motion';

/** A ring that grows from the touch point. Spread `onPointerDown` and render `ripple`. */
export function useRipple() {
  const [at, setAt] = useState<{ x: number; y: number; id: number } | null>(null);
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (still()) return;
      const box = e.currentTarget.getBoundingClientRect();
      setAt({ x: e.clientX - box.left, y: e.clientY - box.top, id: e.timeStamp });
    },
    ripple: at && (
      <span key={at.id} aria-hidden className="ripple" style={{ left: at.x, top: at.y }} />
    ),
  };
}
