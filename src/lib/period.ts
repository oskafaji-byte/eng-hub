export type Period = 'morning' | 'evening';
export let period: Period = 'morning';
let chosen = false;
const selectionKey = 'enghub-study-period';

export function savedPeriod(): Period | null {
  try {
    const value = sessionStorage.getItem(selectionKey);
    return value === 'morning' || value === 'evening' ? value : null;
  } catch {
    return null;
  }
}

export function clearPeriod() {
  try {
    sessionStorage.removeItem(selectionKey);
  } catch {
    /* Storage unavailable */
  }
}

export function choosePeriod(value: Period) {
  if (chosen && period !== value) throw Error('Reload before changing study period');
  period = value;
  chosen = true;
  try {
    sessionStorage.setItem(selectionKey, value);
  } catch {
    /* Continue without persistence */
  }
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
