import { useRef } from 'react';

/** Six boxes for the printed venue code, with auto advance and paste. */
export default function CodeInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (code: string) => void;
}) {
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const fill = (from: number, text: string) => {
    const clean = text.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const chars = Array.from({ length: 6 }, (_, i) => value[i]?.trim() ?? '');
    if (!clean) chars[from] = '';
    [...clean].slice(0, 6 - from).forEach((c, i) => (chars[from + i] = c));
    onChange(
      chars
        .map((c) => c || ' ')
        .join('')
        .trimEnd(),
    );
    if (clean) boxes.current[Math.min(5, from + clean.length)]?.focus();
  };
  return (
    <div role="group" aria-label="Check in code" className="flex gap-1">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <input
          key={i}
          ref={(el) => {
            boxes.current[i] = el;
          }}
          aria-label={`Character ${i + 1}`}
          autoComplete="off"
          autoCapitalize="characters"
          value={value[i]?.trim() ?? ''}
          onFocus={(e) => e.target.select()}
          onChange={(e) => fill(i, e.target.value)}
          onPaste={(e) => {
            e.preventDefault();
            fill(0, e.clipboardData.getData('text'));
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !value[i]?.trim()) boxes.current[i - 1]?.focus();
          }}
          className="h-12 w-full min-w-0 rounded-lg border border-line bg-card text-center font-mono text-xl"
        />
      ))}
    </div>
  );
}
