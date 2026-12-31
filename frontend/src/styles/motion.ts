// Durations in seconds. Inside the app nothing is longer than `sheet`.
export const duration = { tap: 0.12, ui: 0.22, sheet: 0.32, reveal: 0.6, cinematic: 0.9 } as const;
export const outExpo = [0.16, 1, 0.3, 1] as const;
export const spring = { type: 'spring', stiffness: 420, damping: 34 } as const;
export const enter = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: duration.ui, ease: outExpo },
};
export const press = { whileTap: { scale: 0.97 }, transition: { duration: duration.tap } };
