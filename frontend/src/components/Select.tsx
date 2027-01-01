import { CaretDown } from '@phosphor-icons/react';
import type { SelectHTMLAttributes } from 'react';

export default function Select({
  label,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className="field">
      <select {...rest}>{children}</select>
      <span>{label}</span>
      <CaretDown aria-hidden weight="bold" className="pointer-events-none absolute top-5 right-4" />
    </label>
  );
}
