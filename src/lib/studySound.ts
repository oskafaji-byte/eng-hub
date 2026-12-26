import { useSyncExternalStore } from 'react';
let context: AudioContext | undefined;
const key = 'enghub-study-tones';
const changed = 'enghub-audio-change';
let temporary: boolean | undefined;
export function soundsEnabled() {
  if (temporary !== undefined) return temporary;
  try {
    return localStorage.getItem(key) !== 'no';
  } catch {
    return true;
  }
}
function subscribe(update: () => void) {
  const sync = (event: StorageEvent) => {
    if (event.key === key || event.key === null) {
      temporary = undefined;
      update();
    }
  };
  window.addEventListener(changed, update);
  window.addEventListener('storage', sync);
  return () => {
    window.removeEventListener(changed, update);
    window.removeEventListener('storage', sync);
  };
}
export function useAppSound() {
  return useSyncExternalStore(subscribe, soundsEnabled);
}
export function toggleAppSound() {
  const next = !soundsEnabled();
  try {
    localStorage.setItem(key, next ? 'yes' : 'no');
    temporary = undefined;
  } catch {
    temporary = next;
  }
  window.dispatchEvent(new Event(changed));
  if (next) tone('finish');
  else if (context) {
    void context.close().catch(() => {});
    context = undefined;
  }
}
export function tone(kind: 'choose' | 'finish' | 'alert' = 'choose') {
  if (!soundsEnabled()) return;
  try {
    if (context?.state === 'closed') context = undefined;
    const ac = (context ??= new AudioContext());
    if (ac.state !== 'running') void ac.resume().catch(() => {});
    const notes = kind === 'finish' ? [523, 659, 784] : kind === 'alert' ? [660, 494] : [523];
    notes.forEach((hz, i) => {
      const start = ac.currentTime + i * 0.115;
      const wave = ac.createOscillator(),
        gain = ac.createGain();
      wave.frequency.value = hz;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.035, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
      wave.connect(gain).connect(ac.destination);
      wave.start(start);
      wave.stop(start + 0.2);
    });
  } catch {
    /* visual feedback remains available */
  }
}
