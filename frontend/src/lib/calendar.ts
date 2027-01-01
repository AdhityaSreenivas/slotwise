import type { Booking } from '../api/schemas';

const stamp = (iso: string) => iso.replace(/[-:]|\.\d{3}/g, '');
const safe = (text: string) => text.replace(/([\\,;])/g, '\\$1');

/** Downloads one booking as a calendar file. */
export function addToCalendar(b: Booking) {
  const text = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Slotwise//EN',
    'BEGIN:VEVENT',
    `UID:${b.id}@slotwise`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(b.start)}`,
    `DTEND:${stamp(b.end)}`,
    `SUMMARY:${safe(b.resourceName)}`,
    'DESCRIPTION:Check in with the code printed at the venue.',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
  link.download = 'slotwise.ics';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
