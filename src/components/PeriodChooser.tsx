import {leavePush} from '../lib/noticePush'
import {BrandMark} from './BrandMark';
import {PlatformName} from './PlatformName';
import { useState } from 'react';
import { Sun, Moon, ArrowLeftRight } from 'lucide-react';
import { period, clearPeriod, type Period } from '../lib/period';
import type { Lang } from '../types';
import './period.css';

export function SwitchPeriod({ lang }: { lang: Lang }) {
  const ar = lang === 'ar';
  const current = period === 'morning' ? (ar ? 'صباحي' : 'Morning') : ar ? 'مسائي' : 'Evening';
  const label = current + ' · ' + (ar ? 'تبديل الدراسة' : 'Switch period');
  return (
    <button
      type="button"
      className="btn period-switch"
      title={label}
      aria-label={label}
      onClick={async () => {
        await leavePush();
        clearPeriod();
        location.reload();
      }}
    >
      <ArrowLeftRight size={16} />
      {label}
    </button>
  );
}

export function PeriodChooser({ enter }: { enter: (p: Period) => Promise<void> }) {
  const [busy, set] = useState(false);
  const [failed, fail] = useState(false);
  const [ar, arabic] = useState(() => {
    try {
      return localStorage.getItem('enghub_lang') !== 'en';
    } catch {
      return true;
    }
  });
  const t = (a: string, b: string) => (ar ? a : b);
  return (
    <main className="period-start" dir={ar ? 'rtl' : 'ltr'} lang={ar ? 'ar' : 'en'}>
      <section>
        <div className="period-brand">
          <BrandMark size={36}/><PlatformName lang={ar?'ar':'en'} name={t('أُوتُوا الْعِلْمَ','Ootul Ilm')}/>
          <button
            onClick={() => {
              arabic(!ar);
              try {
                localStorage.setItem('enghub_lang', ar ? 'en' : 'ar');
              } catch {}
            }}
          >
            {ar ? 'EN' : 'عربي'}
          </button>
        </div>
        <h1>{t('اختار نوع الدراسة', 'Choose your study period')}</h1>
        <p>
          {t(
            'كل دراسة إلها محاضراتها وجدولها وتبليغاتها ودردشتها.',
            'Lectures, timetables, notices and chats are separate for each period.',
          )}
        </p>
        <div className="period-choices">
          {(['morning', 'evening'] as const).map((p) => (
            <button
              key={p}
              disabled={busy}
              onClick={async () => {
                set(true);
                try {
                  await enter(p);
                } catch {
                  fail(true);
                }
              }}
            >
              {p === 'morning' ? <Sun /> : <Moon />}
              {p === 'morning' ? t('الدراسة الصباحية', 'Morning') : t('الدراسة المسائية', 'Evening')}
            </button>
          ))}
        </div>
        {failed ? (
          <button onClick={() => location.reload()}>
            {t('تعذّر الفتح، أعد المحاولة', 'Could not open. Retry')}
          </button>
        ) : (
          <small role="status">
            {busy
              ? t('جاري الفتح…', 'Opening…')
              : t(
                  'اختيارك يبقى على هذا المتصفح حتى بعد الإغلاق. للتغيير اضغط «تبديل الدراسة».',
                  'This browser remembers your choice after closing. Use Switch period to change it.',
                )}
          </small>
        )}
      </section>
    </main>
  );
}
