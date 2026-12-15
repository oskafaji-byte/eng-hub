// Karbala uses Iraq's IANA zone. Keep the technical identifier out of labels.
export const karbalaZone = 'Asia/Baghdad';
const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: karbalaZone, calendar: 'gregory', numberingSystem: 'latn',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function karbalaInput(value: string | number) {
  const date = new Date(value);
  if (!Number.isFinite(+date)) return '';
  const p = Object.fromEntries(clock.formatToParts(date).map(part => [part.type, part.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function karbalaDay(value: string | number) {
  return karbalaInput(value).slice(0, 10);
}

// datetime-local fields represent Karbala wall time, regardless of device timezone.
export function karbalaInstant(value: string) {
  return new Date(value + '+03:00');
}
