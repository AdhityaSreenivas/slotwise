import { useEffect, useState } from 'react';

const colours = ['fill-tide', 'fill-haze', 'fill-sapphire'];

/** Twelve isometric court tiles. One changes from free to booked every 2.4 s. */
export default function Tiles() {
  const [tiles, setTiles] = useState(() => [0, 1, 0, 2, 0, 0, 1, 0, 2, 0, 1, 0]);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => {
      setTiles((now) => {
        const free = now.flatMap((v, i) => (v === 0 ? [i] : []));
        if (free.length < 3) return now.map((v) => (v === 1 ? 0 : v));
        const pick = free[Math.floor(Math.random() * free.length)];
        return now.map((v, i) => (i === pick ? 1 : v));
      });
    }, 2400);
    return () => clearInterval(id);
  }, []);
  return (
    <svg
      viewBox="0 0 400 260"
      className="w-full"
      role="img"
      aria-label="A grid of courts, some free and some booked"
    >
      {tiles.map((state, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const x = 150 + (col - row) * 50;
        const y = 40 + (col + row) * 30;
        return (
          // The wave starts at the bottom left, so order by distance from that corner.
          <g key={i} transform={`translate(${x} ${y})`}>
            <g className="tile" data-wave={col + (2 - row)}>
              <path d="M0 -26 L44 0 L0 26 L-44 0 Z" className={colours[state]} />
              <path d="M-44 0 L0 26 L0 36 L-44 10 Z" className="fill-violet" />
              <path d="M44 0 L0 26 L0 36 L44 10 Z" className="fill-plum" />
              <path
                key={state}
                d="M-16 0 L0 -9 L16 0 L0 9 Z"
                className="tile-mark fill-night"
                opacity={state ? 0.35 : 0}
              />
            </g>
          </g>
        );
      })}
    </svg>
  );
}
