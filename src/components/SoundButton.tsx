import { Music } from 'lucide-react';
import { toggleAppSound, useAppSound } from '../lib/studySound';
import type { Lang } from '../types';
export function SoundButton({ lang }: { lang: Lang }) {
  const on = useAppSound();
  const title = lang === 'ar' ? (on ? 'كتم الصوت' : 'تشغيل الصوت') : on ? 'Mute sound' : 'Enable sound';
  return (
    <button
      type="button"
      data-sanad="sound" className="btn btn-icon app-sound"
      title={title}
      aria-label={title}
      aria-pressed={on}
      onClick={toggleAppSound}
    >
      <Music size={18} aria-hidden="true" />
    </button>
  );
}
