import { useState } from 'react';
import { email } from './ContactLink';
import type { Lang } from '../types';

export function PronunciationNote({
  lang,
  clip,
  line,
  title,
  close,
}: {
  lang: Lang;
  clip: string;
  line: string;
  title: string;
  close: () => void;
}) {
  const t = (ar: string, en: string) => (lang === 'ar' ? ar : en);
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');
  const subject = t('ملاحظة لفظ · سند', 'Sanad pronunciation') + ' · ' + clip;
  const body = [title, clip, line, note.trim()].join('\n');
  return (
    <div className="walk-note">
      <strong>{t('وين اللفظ يحتاج تعديل؟', 'Which word sounds wrong?')}</strong>
      <p>{line}</p>
      <textarea
        className="input"
        rows={2}
        maxLength={180}
        aria-label={t('اقتراح اللفظ', 'Pronunciation suggestion')}
        placeholder={t(
          'اكتب الكلمة وشلون تنلفظ، بدون معلومات شخصية',
          'Word and pronunciation, no personal information',
        )}
        value={note}
        onChange={(e) => {
          setNote(e.target.value);
          setStatus('');
        }}
      />
      <small>
        {t(
          'راح ينفتح بريدك. راجع الرسالة واضغط إرسال حتى توصل للإدارة من عنوانك.',
          'Review the draft in your email app and send it to the admin from your address.',
        )}
      </small>
      <div className="desk-line">
        <a
          className="btn btn-primary"
          href={
            'mailto:' +
            email +
            '?subject=' +
            encodeURIComponent(subject) +
            '&body=' +
            encodeURIComponent(body)
          }
        >
          {t('افتح مسوّدة البريد', 'Open email draft')}
        </a>
        <button
          type="button"
          className="btn"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(email + '\n' + body);
              setStatus(
                t('نسخنا العنوان والملاحظة، الصقها ببريدك.', 'Address and note copied. Paste into email.'),
              );
            } catch {
              setStatus(email + ' · ' + clip);
            }
          }}
        >
          {t('نسخ', 'Copy')}
        </button>
        <button type="button" className="btn" onClick={close}>
          {t('رجوع', 'Back')}
        </button>
      </div>
      <small role="status">{status}</small>
    </div>
  );
}

const prefix = 'enghub-guide-finished-v1:';
export function remembered(topic: string) {
  try {
    return localStorage.getItem(prefix + topic) === 'yes';
  } catch {
    return false;
  }
}
export function Completion({ topic, lang, onChange }: { topic: string; lang: Lang; onChange: () => void }) {
  const [error, setError] = useState(false);
  return (
    <div className="walk-record">
      <label>
        <input
          type="checkbox"
          checked={remembered(topic)}
          onChange={(e) => {
            try {
              if (e.target.checked) localStorage.setItem(prefix + topic, 'yes');
              else localStorage.removeItem(prefix + topic);
              setError(false);
              onChange();
            } catch {
              setError(true);
            }
          }}
        />
        {lang === 'ar'
          ? 'تذكّر إنّي كمّلت هالدرس بهذا المتصفّح'
          : 'Remember this completed lesson in this browser'}
      </label>
      {error && (
        <small role="alert">{lang === 'ar' ? 'ما گدرنا نحفظ الخيار' : 'Could not save this choice'}</small>
      )}
    </div>
  );
}
