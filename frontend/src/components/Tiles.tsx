import { COLS, ringOf, useTiles } from '../lib/useTiles';

const tops = ['fill-volt', 'fill-haze', 'fill-aqua'];

/** The tile grid in SVG: used at sign in, and on the landing page when WebGL is not available. */
export default function Tiles({ className = '' }: { className?: string }) {
  const { tiles, last } = useTiles();
  return (
    <svg viewBox="0 0 600 340" className={`drift ${className}`} aria-hidden>
      {tiles.map((state, i) => {
        const col = i % COLS;
        const row = Math.floor(i / COLS);
        const lift = ((i * 7) % 5) * 5;
        return (
          <g
            key={i}
            transform={`translate(${240 + (col - row) * 54} ${44 + (col + row) * 27 - lift})`}
          >
            <g className="iso" style={{ animationDelay: `${ringOf(i) * 110}ms` }}>
              <path d="M-48 0 L0 24 V42 L-48 18 Z" className="fill-electric" />
              <path d="M48 0 L0 24 V42 L48 18 Z" className="fill-[#3d1496]" />
              <path
                d="M-5 -21.5 Q0 -24 5 -21.5 L44 -2.5 Q49 0 44 2.5 L5 21.5 Q0 24 -5 21.5 L-44 2.5 Q-49 0 -44 -2.5 Z"
                className={tops[state]}
              />
              {i === last && <circle key={last} r="7" className="iso fill-pulse" />}
            </g>
          </g>
        );
      })}
    </svg>
  );
}
