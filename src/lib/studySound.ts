let context: AudioContext | undefined;
export function soundsEnabled() {
  try {
    return localStorage.getItem('enghub-study-tones') === 'yes';
  } catch {
    return false;
  }
}
export function tone(kind: 'choose' | 'finish' | 'alert' = 'choose') {
  if (!soundsEnabled()) return;
  try {
    const ac = (context ??= new AudioContext());
    if (ac.state === 'suspended') void ac.resume().catch(() => {});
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
