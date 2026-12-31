import type { SelectHTMLAttributes } from 'react';

export default function Select({
  label,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <select
        {...rest}
        className="mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-haze bg-card px-3 text-base font-normal text-ink"
      >
        {children}
      </select>
    </label>
  );
}
