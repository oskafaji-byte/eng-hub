export type Period = 'morning' | 'evening';
export let period: Period = 'morning';
let chosen = false;
export function choosePeriod(value: Period) {
  if (chosen && period !== value) throw Error('Reload before changing study period');
  period = value;
  chosen = true;
}
export function scopeName(name: string) {
  return period === 'evening' ? 'eve_' + name : name;
}
export function periodHeaders() {
  return { 'X-EngHub-Period': period };
}
export function periodKey(name: string) {
  return period === 'evening' ? 'evening:' + name : name;
}
