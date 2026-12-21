import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { Lang } from '../types';
type Session = { sid: string; started: string; last_seen: string; device: string; is_current: boolean };
export function MySessions({ lang, user }: { lang: Lang; user: string }) {
  const t = (a: string, b: string) => (lang === 'ar' ? a : b);
  const key = 'enghub-session-review:' + user;
  const [seen, mark] = useState(() => {
    try {
      return Number(localStorage.getItem(key)) || 0;
    } catch {
      return 0;
    }
  });
  const [rows, set] = useState<Session[]>([]);
  const [error, fail] = useState(false);
  const [busy, lock] = useState(false);
  const [confirm, ask] = useState('');
  const load = useCallback(async () => {
    if (!supabase) return;
    try {
      const { data, error } = await supabase.rpc('enghub_my_sessions');
      if (error || !Array.isArray(data)) throw Error();
      set(data);
      fail(false);
    } catch {
      fail(true);
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 180000);
    return () => clearInterval(timer);
  }, [load]);
  const fresh = (s: Session) => !s.is_current && Date.parse(s.started) > seen;
  const count = rows.filter(fresh).length;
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
    <details className="desk-summary">
      <summary>
        {t('أجهزتي وجلساتي', 'My devices & sessions')} · {rows.length}{' '}
        {count > 0 && (
          <strong role="status" style={{ color: 'var(--danger)' }}>
            {t('جلسات أخرى للمراجعة', 'Other sessions to review')} · {count}
          </strong>
        )}{' '}
        {error && t('تعذّر التحديث', 'Update failed')}
      </summary>
      <p>
        {t(
          'لكل تسجيل دخول جلسة. نفس الجهاز ممكن يظهر أكثر من مرة. إنهاء الجلسة يمنع تجديدها وقد يبقى رمز الدخول صالحاً لحين انتهاء مدته.',
          'Each login creates a session. Devices may repeat. Ending a session stops renewal. Existing access tokens may remain valid until expiry.',
        )}
      </p>
      {rows.map((s) => (
        <div className="desk-row" key={s.sid}>
          <span>
            {fresh(s) ? '● ' : ''}
            {s.device} · {new Date(s.started).toLocaleString(lang)}{' '}
            {s.is_current && t('· الحالية', '· Current')}
            <small>
              {t('آخر تجديد أو دخول', 'Last refresh or login')} · {new Date(s.last_seen).toLocaleString(lang)}
            </small>
          </span>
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
              <button className="btn" disabled={busy} onClick={() => ask(s.sid)}>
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
