export type Period = 'morning' | 'evening';
export let period: Period = 'morning';
let chosen = false;
const selectionKey = 'enghub-study-period';

export function savedPeriod(): Period | null {
  try {
    let value: string | null;
    try {
      value = localStorage.getItem(selectionKey);
    } catch {
      value = sessionStorage.getItem(selectionKey);
    }
    if (value === null) value = sessionStorage.getItem(selectionKey);
    return value === 'morning' || value === 'evening' ? value : null;
  } catch {
    return null;
  }
}

export function clearPeriod() {
  try {
    localStorage.removeItem(selectionKey);
  } catch {
    /* Session fallback below */
  }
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
    localStorage.setItem(selectionKey, value);
    sessionStorage.removeItem(selectionKey);
    return;
  } catch {
    /* Use the current tab when persistent storage is disabled. */
  }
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
