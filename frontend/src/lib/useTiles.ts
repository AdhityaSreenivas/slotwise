import { useEffect, useState } from 'react';
import { still } from '../styles/motion';

export type TileState = 0 | 1 | 2; // free, booked, mine
export const COLS = 6;
export const ROWS = 4;
const start = [
  0, 1, 0, 0, 2, 0, 1, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 1, 0, 2, 0,
] as TileState[];
/** 0 at the centre of the grid, growing outward. */
export const ringOf = (i: number) =>
  Math.hypot((i % COLS) - (COLS - 1) / 2, Math.floor(i / COLS) - (ROWS - 1) / 2);

/** The live grid: one random free tile is booked every 2.2 s. */
export function useTiles(running = true) {
  const [grid, setGrid] = useState<{ tiles: TileState[]; last: number }>({
    tiles: start,
    last: -1,
  });
  useEffect(() => {
    if (!running || still()) return;
    const id = setInterval(() => {
      setGrid(({ tiles }) => {
        const free = tiles.flatMap((v, i) => (v === 0 ? [i] : []));
        if (free.length < 8) return { tiles: start, last: -1 };
        const last = free[Math.floor(Math.random() * free.length)]!;
        return { tiles: tiles.map((v, i) => (i === last ? 1 : v)), last };
      });
    }, 2200);
    return () => clearInterval(id);
  }, [running]);
  return grid;
}
