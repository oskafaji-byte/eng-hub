import { karbalaInstant } from './karbalaTime';
type CalendarExam = {
  id: string;
  exam_date: string | null;
  starts_at: string;
  ends_at: string;
  subject: string;
  room: string;
};

const escapeText = (text: string) => text.replaceAll('\\', '\\\\').replace(/\r\n?|\n/g, '\\n')
  .replaceAll(';', '\\;').replaceAll(',', '\\,');
const utcStamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');

function foldCalendarLine(line: string) {
  const encoder = new TextEncoder();
  const lines = [''];
  let size = 0;
  for (const char of line) {
    const length = encoder.encode(char).length;
    if (size + length > 75) {
      lines.push(' ');
      size = 1;
    }
    lines[lines.length - 1] += char;
    size += length;
  }
  return lines.join('\r\n');
}

export function examCalendarFile(exam: CalendarExam, title: string, now = new Date()) {
  if (!exam.exam_date || !/^\d{4}-\d{2}-\d{2}$/.test(exam.exam_date)) return null;
  // Exam dates and times in the planning table are expressed in Karbala time (UTC+03:00).
  const asKarbalaTime = (time: string) => {
    const clock = /^\d{2}:\d{2}(?::\d{2})?/.exec(time)?.[0];
    return karbalaInstant(`${exam.exam_date}T${clock}`);
  };
  const start = asKarbalaTime(exam.starts_at);
  const end = asKarbalaTime(exam.ends_at);
  if (!Number.isFinite(+start) || !Number.isFinite(+end) || +end <= +start) return null;

  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Eng Hub//Exam timetable//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', `UID:${escapeText(exam.id)}@eng-hub-dws.pages.dev`, `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${utcStamp(start)}`, `DTEND:${utcStamp(end)}`, `SUMMARY:${escapeText(title)}`,
    ...(exam.room.trim() ? [`LOCATION:${escapeText(exam.room)}`] : []), 'END:VEVENT', 'END:VCALENDAR'];
  return new Blob([lines.map(foldCalendarLine).join('\r\n'), '\r\n'], { type: 'text/calendar;charset=utf-8' });
}
