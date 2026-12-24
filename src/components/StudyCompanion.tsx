import { useEffect, useState, useRef } from 'react';
import { readStudyData, saveStudyData } from '../lib/study';
import type { Lang, Material, Announcement } from '../types';

export function CatchUp({
  base,
  lang,
  files,
  notices,
  launch,
}: {
  base: string;
  lang: Lang;
  files: Material[];
  notices: Announcement[];
  launch: (id: string) => void;
}) {
  const t = (a: string, b: string) => (lang === 'ar' ? a : b);
  const key = base + ':caught-up';
  const [snapshot, save] = useState(() =>
    readStudyData<{ at: number; items: Record<string, number> }>(key, { at: 0, items: {} }),
  );
  const since = snapshot.at;
  // Local change detection without storing document contents or URLs.
  function revision(value: unknown) {
    let code = 0;
    const text = JSON.stringify(value);
    for (let i = 0; i < text.length; i++) code = (Math.imul(31, code) + text.charCodeAt(i)) | 0;
    return code;
  }
  const items: Record<string, number> = {};
  const [error, fail] = useState(false);
  const now = Date.now();
  const recent = files.filter((f) => {
    const id = 'm:' + f.id;
    items[id] = revision([
      f.title,
      f.description,
      f.fileUrl.split('?')[0],
      f.fileSizeKb,
      f.category,
      f.tags,
      f.aiSummary,
    ]);
    return snapshot.items?.[id] !== items[id];
  });
  const news = notices.filter((f) => {
    const id = 'n:' + f.id;
    items[id] = revision([f.title, f.body, f.priority, f.isPinned, f.expiresAt]);
    return snapshot.items?.[id] !== items[id];
  });
  return (
    <details data-catchup="" className="desk-summary">
      <summary>
        {t('شنو فاتني؟', 'What did I miss?')} · {recent.length + news.length}
      </summary>
      <small>
        {since
          ? t('إضافات وتعديلات بعد آخر مراجعة على هذا الجهاز', 'Added or updated since last review here') +
            ' · ' +
            new Date(since).toLocaleString(lang)
          : t(
              'أول مراجعة تعرض كل الإضافات المتاحة للمرحلة.',
              'First review shows available additions for this stage.',
            )}
      </small>
      {news.map((n) => (
        <details key={n.id}>
          <summary>{n.title}</summary>
          {n.body}
        </details>
      ))}
      {recent.map((m) => (
        <button key={m.id} className="btn" onClick={() => launch(m.id)}>
          {m.title}
        </button>
      ))}
      <button
        className="btn"
        onClick={() => {
          if (saveStudyData(key, { at: now, items })) {
            save({ at: now, items });
            fail(false);
          } else fail(true);
        }}
      >
        {t('راجعت الإضافات', 'Mark additions reviewed')}
      </button>
      {error && <p role="alert">{t('تعذّر الحفظ', 'Save failed')}</p>}
    </details>
  );
}

export function Commute({ files, lang }: { files: Material[]; lang: Lang }) {
  const t = (a: string, b: string) => (lang === 'ar' ? a : b);
  const [playing, set] = useState('');
  const [error, fail] = useState(false);
  const current = useRef<SpeechSynthesisUtterance | null>(null);
  function stop() {
    if (!current.current) return;
    current.current = null;
    window.speechSynthesis.cancel();
    set('');
  }
  useEffect(() => () => stop(), []);
  const summaries = files.filter((m) => m.aiSummary?.trim());
  function start(m: Material) {
    stop();
    fail(false);
    const parts = m.aiSummary!.replace(/[*#]/g, '').match(/.{1,160}(?:\s|$)|.{1,160}/gu) || [];
    const locale = /[ء-ي]/.test(m.aiSummary!) ? 'ar' : 'en';
    const voice = window.speechSynthesis
      ?.getVoices()
      .find((v) => v.localService && v.lang.startsWith(locale));
    if (!voice) {
      fail(true);
      return;
    }
    set(m.id);
    function next() {
      const part = parts.shift();
      if (!part) {
        current.current = null;
        set('');
        return;
      }
      const u = new SpeechSynthesisUtterance(part);
      current.current = u;
      u.voice = voice!;
      u.lang = voice!.lang;
      u.onend = () => {
        if (current.current === u) next();
      };
      u.onerror = () => {
        if (current.current === u) {
          fail(true);
          stop();
        }
      };
      window.speechSynthesis.speak(u);
    }
    next();
  }
  return (
    <details
      className="desk-summary"
      onToggle={(e) => {
        if (!e.currentTarget.open) stop();
        else window.speechSynthesis?.getVoices();
      }}
    >
      <summary>
        {t('وضع المشوار', 'Commute mode')} · {summaries.length}
      </summary>
      {!summaries.length && (
        <p>{t('افتح محاضرة إلها ملخّص محفوظ حتى تسمعه هنا.', 'Saved lecture summaries will appear here.')}</p>
      )}
      {summaries.map((m) => (
        <button className="btn" key={m.id} onClick={() => (playing === m.id ? stop() : start(m))}>
          {playing === m.id ? t('إيقاف', 'Stop') : t('استمع', 'Listen')} · {m.title}
        </button>
      ))}
      {error && (
        <p role="alert">
          {t(
            'تعذّر التشغيل. تأكد من توفر صوت محلي بلغة الملخص.',
            'Playback unavailable. Check for a local voice in the summary language.',
          )}
        </p>
      )}
    </details>
  );
}
