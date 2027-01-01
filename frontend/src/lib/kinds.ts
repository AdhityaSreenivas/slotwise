import { Cube, Presentation, Printer, Racquet, TennisBall, WaveSine } from '@phosphor-icons/react';
import type { Resource } from '../api/schemas';

/** Each kind of resource owns one colour and icon everywhere. */
export const kinds = {
  court: { label: 'Sports', Icon: Racquet, tone: 'bg-volt text-void' },
  equipment: { label: 'Labs', Icon: Cube, tone: 'bg-aqua text-void' },
  room: { label: 'Rooms', Icon: Presentation, tone: 'bg-sun text-void' },
} as const;

export const iconFor = ({ name, type }: Pick<Resource, 'name' | 'type'>) => {
  if (/tennis/i.test(name)) return TennisBall;
  if (/print/i.test(name)) return Printer;
  if (/scope/i.test(name)) return WaveSine;
  return kinds[type].Icon;
};
