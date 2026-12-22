import { createPortal } from 'react-dom';
import './copyCourse.css';
import { useState } from 'react';
import { period } from '../lib/period';
import { supabase } from '../lib/supabase';
import type { Lang, Material, Subject, UserProfile } from '../types';
import { trashedAt } from '../lib/recovery';
export function CopyCourse({
  panel,
  bar,
  user,
  subject,
  materials,
  lang,
}: {
  panel?: HTMLDivElement|null;
  bar?: HTMLDivElement | null;
  user: UserProfile;
  subject: Subject;
  materials: Material[];
  lang: Lang;
}) {
  const [open, toggle] = useState(false);
  const [mode, choose] = useState('all');
  const [selected, pick] = useState<string[]>([]);
  const [busy, wait] = useState(false);
  const [note, say] = useState('');
  if (
    !supabase ||
    !user.cloudAccount ||
    user.temporaryPassword ||
    !(
      user.role === 'admin' ||
      (['teacher', 'chapter_representative'].includes(user.role) && user.stage === subject.stage)
    )
  )
    return null;
  const items = materials.filter((m) => m.subjectId === subject.id && !trashedAt(m));
  const t = (ar: string, en: string) => (lang === 'ar' ? ar : en);
  const title =
    period === 'evening' ? t('نسخ للصباحي', 'Copy to morning') : t('نسخ للمسائي', 'Copy to evening');
  async function copy() {
    if (!supabase || busy) return;
    wait(true);
    say('');
    try {
      const { data, error } = await supabase.rpc('enghub_copy_course', {
        from_evening: period === 'evening',
        source_id: subject.id,
        selected_ids: mode === 'all' ? null : mode === 'some' ? selected : [],
      });
      if (error) {
        say(
          error.message.includes('course_conflict')
            ? t(
                'تعارض باسم المادة أو رمزها. راجع مواد الدراسة الثانية.',
                'Course conflict. Check the other catalog.',
              )
            : t('تعذّر النسخ، راجع الصلاحية وحدّث الصفحة.', 'Copy failed. Check permissions and refresh.'),
        );
        return;
      }
      say(
        [
          data.created ? t('أُنشئت المادة', 'Course created') : t('المادة موجودة', 'Existing course'),
          t('تم نسخ ', 'Copied ') + data.copied,
          t('تخطّينا المكرر ', 'Duplicates skipped ') + data.skipped,
        ].join(' · '),
      );
    } finally {
      wait(false);
    }
  }
  const button = (
    <button type="button" className="btn copyTrigger" aria-expanded={open} onClick={() => toggle(!open)}>
      {title}
    </button>
  );
  const content=open && (
        <div className="card courseCopyPanel" style={{ padding: '.6rem' }}>
          <p>
            {t(
              'تبقى المادة الأصلية. تنسخ لنفس المرحلة والفصل بنفس روابط الملفات، بدون المناقشات. اختار المحتوى واضغط نسخ.',
              'The original stays. Copy to the same stage and semester using existing file links, excluding discussions. Choose content and press Copy.',
            )}
          </p>
          <select
            disabled={busy}
            value={mode}
            onChange={(e) => {
              choose(e.target.value);
              say('');
            }}
            className="input"
          >
            <option value="all">
              {t('المادة وكل المحاضرات', 'Course and all lectures')} ({items.length})
            </option>
            <option value="some">{t('محاضرات محددة', 'Selected lectures')}</option>
            <option value="none">{t('المادة فقط', 'Course only')}</option>
          </select>
          {mode === 'some' && (
            <div className="copyLectureGrid">
              {items.map((m) => (
                <label key={m.id} title={m.title}>
                  <input
                    type="checkbox"
                    disabled={busy}
                    checked={selected.includes(m.id)}
                    onChange={(e) => {
                      pick(e.target.checked ? [...selected, m.id] : selected.filter((id) => id !== m.id));
                      say('');
                    }}
                  />{' '}
                  <bdi>{m.title}</bdi>
                </label>
              ))}
            </div>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || (mode === 'some' && !selected.length)}
            onClick={copy}
          >
            {busy ? '…' : title}
            {mode === 'some' && ' (' + selected.length + '/' + items.length + ')'}
          </button>
          <p role="status">{note}</p>
        </div>
  );
  return <>{bar?createPortal(button,bar):button}{panel&&bar?createPortal(content,panel):content}</>;
}
