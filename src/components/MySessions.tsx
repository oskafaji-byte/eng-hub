import type { Review } from './SecurityCenter';
import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import type { Lang } from '../types';
function browserKey(user: string) {
  const key = 'enghub-device:' + user;
  const id = crypto.randomUUID();
  try {
    const saved = localStorage.getItem(key);
    if (saved && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(saved)) return saved;
    localStorage.setItem(key, id);
  } catch {}
  return id;
}
type Session = {
  browser: string;
  device_kind: 'desktop' | 'phone' | 'tablet' | 'unknown';
  nickname: string;
  trusted: boolean;
  last_contact: string | null;
  place: string | null;
  sid: string;
  started: string;
  last_seen: string;
  device: string;
  is_current: boolean;
};
export function MySessions({ lang, user, embedded, report }: { embedded?: boolean; report?: (value: Review) => void; lang: Lang; user: string }) {
  const t = (a: string, b: string) => (lang === 'ar' ? a : b);
  const key = 'enghub-session-review:' + user;
  const [seen, mark] = useState(() => {
    try {
      return Number(localStorage.getItem(key)) || 0;
    } catch {
      return 0;
    }
  });
  const [loaded, ready] = useState(false);
  const [rows, set] = useState<Session[]>([]);
  const [error, fail] = useState(false);
  const [busy, lock] = useState(false);
  const [confirm, ask] = useState('');
  const [browser] = useState(() => browserKey(user));
  const geoKey = 'enghub-location:' + user;
  const [locationEnabled, enable] = useState(() => {
    try {
      return localStorage.getItem(geoKey) === 'yes';
    } catch {
      return false;
    }
  });
  const [unavailable, setUnavailable] = useState(false);
  const [edit, change] = useState<Session | null>(null);
  const serial = useRef(0);
  const load = useCallback(async () => {
    const version = ++serial.current;
    if (!supabase) return;
    try {
      let place = null;
      if (locationEnabled) {
        try {
          const token = (await supabase.auth.getSession()).data.session?.access_token;
          if (!token) throw Error('Session required');
          const res = await fetch('/session-region', {
            headers: {Authorization: 'Bearer '+token},
            method: 'POST',
            cache: 'no-store',
            signal: AbortSignal.timeout(5000),
          });
          const info = res.ok ? await res.json() : null;
          if (typeof info?.place === 'string') place = info.place;
        } catch {}
      }
      if (version !== serial.current) return;
      setUnavailable(locationEnabled && !place);
      const { data, error } = await supabase.rpc('enghub_device_sessions', {
        browser_id: browser,
        approx_place: place,
      });
      if (version !== serial.current) return;
      if (error || !Array.isArray(data)) throw Error();
      set(data);
      ready(true);
      fail(false);
    } catch {
      fail(true);
    }
  }, [browser, locationEnabled]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 180000);
    return () => {
      serial.current++;
      clearInterval(timer);
    };
  }, [load]);
  const fresh = (s: Session) => !s.is_current && Date.parse(s.started) > seen;
  const count = rows.filter(fresh).length;
  useEffect(() => report?.({ count, state: error ? 'failed' : loaded ? 'ready' : 'loading' }), [count, error, loaded, report]);
  async function save() {
    if (!edit || !supabase || busy) return;
    lock(true);
    try {
      const result = await supabase.rpc('enghub_label_device', {
        target: edit.sid,
        label_text: edit.nickname.trim(),
        mark_trusted: edit.trusted,
      });
      if (result.error || !result.data) throw Error();
      change(null);
      await load();
    } catch {
      fail(true);
    } finally {
      lock(false);
    }
  }
  const kinds = {
    desktop: t('واجهة حاسبة', 'Desktop mode'),
    phone: t('هاتف', 'Phone'),
    tablet: t('جهاز لوحي', 'Tablet'),
    unknown: t('نوع غير محدد', 'Unknown type'),
  };
  async function revoke() {
    if (!supabase || !confirm || busy) return;
    lock(true);
    try {
      const { data, error } = await supabase.rpc('enghub_end_other_session', { target: confirm });
      if (error || !data) throw Error();
      set((old) => old.filter((s) => s.sid !== confirm));
      ask('');
      await load();
    } catch {
      fail(true);
    } finally {
      lock(false);
    }
  }
  return (
    <details className="desk-summary" key={String(embedded)} open={embedded || undefined}>
      <summary>
        {t('أجهزتي وجلساتي', 'My devices & sessions')} · {rows.length}{' '}
        {count > 0 && (
          <strong role="status" style={{ color: 'var(--danger)' }}>
            {t('جلسات أخرى للمراجعة', 'Other sessions to review')} · {count}
          </strong>
        )}{' '}
        {error && t('تعذّر التحديث', 'Update failed')}
      </summary>
      {embedded && <p>{t("أجهزتي وجلساتي", "My devices & sessions")} · {rows.length} {error && t("تعذّر التحديث", "Update failed")}</p>}
      <p>
        {t(
          'لكل تسجيل دخول جلسة. نفس الجهاز ممكن يظهر أكثر من مرة. إنهاء الجلسة يمنع تجديدها وقد يبقى رمز الدخول صالحاً لحين انتهاء مدته.',
          'Each login creates a session. Devices may repeat. Ending a session stops renewal. Existing access tokens may remain valid until expiry.',
        )}
      </p>
      <p>
        {t(
          'النوع والإصدار حسب معلومات المتصفح. Linux ممكن يكون أندرويد بوضع سطح المكتب. الاسم والثقة لهذا المتصفح فقط، وما يلغون التحقق أو التنبيهات.',
          'Device and version are browser estimates. Linux can mean Android in desktop mode. Names and trust apply to this browser and never bypass checks or alerts.',
        )}
      </p>
      <label>
        <input
          type="checkbox"
          checked={locationEnabled}
          onChange={(e) => {
            const on = e.target.checked;
            try {
              localStorage.setItem(geoKey, on ? 'yes' : 'no');
              enable(on);
            } catch {
              fail(true);
            }
          }}
        />{' '}
        {t(
          'عرض موقع الشبكة التقريبي لهذا المتصفح ضمن جلساتي (اختياري، بدون GPS)',
          'Show this browser’s approximate network location in my sessions (optional, no GPS)',
        )}
      </label>
      {unavailable && <small>{t('الموقع غير متاح', 'Location unavailable')}</small>}
      {rows.map((s) => (
        <div className="desk-row" key={s.sid}>
          <span>
            {fresh(s) ? '● ' : ''}
            <strong dir="auto">{s.nickname || s.device}</strong> ·{' '}
            {s.trusted ? t('موثوق', 'Trusted') : t('غير مصنّف', 'Unmarked')}{' '}
            {fresh(s) && t('· جلسة جديدة', '· New session')}
            {s.is_current && t('· الحالية', '· Current')}
            <small>
              {kinds[s.device_kind]} · {s.device} ·{' '}
              <bdi>{s.browser || t('متصفح غير محدد', 'Unknown browser')}</bdi>
            </small>
            <small>
              {t('بداية الجلسة', 'Signed in')} · {new Date(s.started).toLocaleString(lang)}
            </small>
            {s.last_contact && (
              <small>
                {t('آخر اتصال للتطبيق', 'Last app contact')} · {new Date(s.last_contact).toLocaleString(lang)}
              </small>
            )}
            {s.place && (
              <small>
                {t('موقع تقريبي', 'Approximate location')} · <bdi>{s.place}</bdi>
              </small>
            )}
            <small>
              {t('آخر تجديد أو دخول', 'Last refresh or login')} · {new Date(s.last_seen).toLocaleString(lang)}
            </small>
          </span>
          {edit?.sid === s.sid ? (
            <div className="desk-line">
              <input
                className="input"
                maxLength={40}
                aria-label={t('اسم الجهاز', 'Device name')}
                placeholder={t('مثلاً حاسبة المكتب', 'Office computer')}
                value={edit.nickname}
                onChange={(e) => change({ ...edit, nickname: e.target.value })}
              />
              <label>
                <input
                  type="checkbox"
                  checked={edit.trusted}
                  onChange={(e) => change({ ...edit, trusted: e.target.checked })}
                />{' '}
                {t('متصفح موثوق', 'Trusted browser')}
              </label>
              <button className="btn btn-primary" disabled={busy} onClick={save}>
                {t('حفظ', 'Save')}
              </button>
              <button className="btn" disabled={busy} onClick={() => change(null)}>
                {t('إلغاء', 'Cancel')}
              </button>
            </div>
          ) : (
            <button
              className="btn"
              disabled={busy}
              onClick={() => {
                ask('');
                change(s);
              }}
            >
              {t('الاسم والثقة', 'Name & trust')}
            </button>
          )}
          {!s.is_current &&
            (confirm === s.sid ? (
              <>
                <button className="btn" disabled={busy} onClick={revoke}>
                  {t('تأكيد الإنهاء', 'Confirm end')}
                </button>
                <button className="btn" disabled={busy} onClick={() => ask('')}>
                  {t('إلغاء', 'Cancel')}
                </button>
              </>
            ) : (
              <button
                className="btn"
                disabled={busy}
                onClick={() => {
                  change(null);
                  ask(s.sid);
                }}
              >
                {t('إنهاء الجلسة', 'End session')}
              </button>
            ))}
        </div>
      ))}
      <button className="btn" onClick={load}>
        {t('تحديث', 'Refresh')}
      </button>
      {!!count && (
        <button
          className="btn"
          onClick={() => {
            const last = Math.max(...rows.map((s) => Date.parse(s.started)));
            try {
              localStorage.setItem(key, String(last));
              mark(last);
            } catch {
              fail(true);
            }
          }}
        >
          {t('راجعت الجلسات هنا', 'Reviewed here')}
        </button>
      )}
    </details>
  );
}
