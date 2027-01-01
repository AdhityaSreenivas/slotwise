import type { Resource } from '../api/schemas';
import badminton1 from '../assets/photos/badminton-1.webp';
import badminton2 from '../assets/photos/badminton-2.webp';
import printer from '../assets/photos/printer.webp';
import room from '../assets/photos/room.webp';
import scope from '../assets/photos/scope.webp';
import squash from '../assets/photos/squash.webp';
import tennis from '../assets/photos/tennis.webp';

export const photos = { badminton1, badminton2, printer, room, scope, squash, tennis };

const byName: [RegExp, string][] = [
  [/badminton.*2/i, badminton2],
  [/badminton/i, badminton1],
  [/tennis/i, tennis],
  [/squash/i, squash],
  [/print/i, printer],
  [/scope/i, scope],
  [/room|hall/i, room],
];
const byType = { court: badminton1, equipment: scope, room };

/** The API has no pictures, so the photo is chosen from the name, then the type. */
export const photoFor = (name: string, type: Resource['type'] = 'court') =>
  byName.find(([pattern]) => pattern.test(name))?.[1] ?? byType[type];
