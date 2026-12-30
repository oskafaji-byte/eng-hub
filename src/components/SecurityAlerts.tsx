import type { Review } from './SecurityCenter';
import { useEffect, useState } from 'react';
import { ShieldAlert, ShieldCheck, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { karbalaDay, karbalaZone } from '../lib/karbalaTime';
import { groupAlerts, type AuditEvent } from '../lib/securityActivity';
import type { Lang } from '../types';

export function SecurityAlerts({
  lang,
  account,
  admin,
  openAdmin,
  report,
}: {
  lang: Lang;
  account: string;
  admin: boolean;
  report: (value: Review) => void;
  openAdmin: () => void;
}) {
  const t = (ar: string, en: string) => (lang === 'ar' ? ar : en);
  const reasons: Record<string, string> = {
    session: t('جلسة مرفوضة أو منتهية', 'Session rejected or expired'),
    missing: t('بيانات الجلسة مفقودة', 'Missing session'),
    invalid: t('صيغة الجلسة غير صالحة', 'Malformed session'),
    role: t('صلاحية المدير مطلوبة', 'Admin role required'),
    permission: t('العملية غير مسموحة', 'Operation forbidden'),
    verification: t('التحقق غير مكتمل', 'Incomplete verification'),
    temporary: t('قيود كلمة المرور المؤقتة', 'Temporary password restrictions'),
    mixed: t('أسباب متعددة', 'Multiple reasons'),
  };
  const levels = {
    high: t('عالية', 'High'),
    medium: t('متوسطة', 'Medium'),
    low: t('منخفضة', 'Low'),
    unknown: t('غير مصنفة', 'Unrated'),
  };
  const key = 'enghub-security-reviewed:' + account;
  const [seen, setSeen] = useState(() => {
    try {
      return Number(localStorage.getItem(key)) || 0;
    } catch {
      return 0;
    }
  });
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [state, setState] = useState<'loading' | 'failed' | 'ready'>('loading');
  const [revision, reload] = useState(0);
  const [saved, setSaved] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    let busy = false;
    async function refresh() {
      if (!supabase) {
        setState('failed');
        return;
      }
      if (busy || document.hidden) return;
      busy = true;
      try {
        const { data, error } = await supabase
          .from('enghub_admin_activity')
          .select('entry,actor,area,action,happened_at,record_id')
          .order('entry', { ascending: false })
          .limit(100)
          .abortSignal(controller.signal);
        if (controller.signal.aborted) return;
        if (error) throw error;
        setEvents(data);
        setState('ready');
      } catch {
        if (!controller.signal.aborted) setState('failed');
      } finally {
        busy = false;
      }
    }
    void refresh();
    const timer = setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [revision]);
  const todayEvents = events.filter((row) => karbalaDay(row.happened_at) === karbalaDay(Date.now()));
  const daily = groupAlerts(todayEvents, 0).flat();
  const groups = groupAlerts(events, seen);
  const alerts = groups.flat();
  const unread = groups.filter(([a]) => a.row.entry > seen).length;
  const urgent = groups.filter(([a]) => a.level === 'high' && a.row.entry > seen).length;
  useEffect(() => report({ count: unread, urgent, state }), [report, unread, urgent, state]);
  const latest = Math.max(0, ...alerts.map((a) => a.row.entry));
  const [onlyNew, setOnlyNew] = useState(false);
  const advice = (reason?: string) => {
    switch (reason) {
      case 'missing':
        return t(
          'ما وصل رمز الجلسة المطلوب. راجع توقيت فتح التطبيق وسجل الطلبات. ما نكدر نحدد إذا المصدر برنامج آلي أو مستخدم.',
          'Required session token absent. Compare app startup with request logs. Automation cannot be confirmed.',
        );
      case 'session':
        return t('راجع انتهاء الجلسة وتجديدها.', 'Check session expiry and renewal.');
      case 'temporary':
      case 'verification':
        return t('راجع إكمال خطوات التحقق بالحساب.', 'Check completion of account verification.');
      case 'role':
      case 'permission':
        return t(
          'طابق الخدمة مع صلاحيات الحساب وسجل الإدارة.',
          'Compare account permissions with the service and activity log.',
        );
      case 'invalid':
        return t('راجع صيغة الجلسة وإصدار التطبيق.', 'Check session format and app version.');
      default:
        return t(
          'قارن وقت الرفض بسجل الدخول والخدمات.',
          'Compare rejection time with sign-in and service logs.',
        );
    }
  };
  const date = (row: AuditEvent) => new Date(row.happened_at).toLocaleString(lang, { timeZone: karbalaZone });
  if (!admin)
    return unread || state === 'failed' ? (
      <button
        type="button"
        className="btn"
        style={{ color: 'var(--danger)', marginBottom: 10 }}
        onClick={openAdmin}
      >
        <ShieldAlert size={18} />
        <span role="status">
          {state === 'failed'
            ? t('تعذّر تحديث الأمان', 'Security refresh failed')
            : t('مجموعات أمنية جديدة', 'New security groups') + ' · ' + unread}
          {!!urgent && ' · ' + t('عالية', 'High') + ' ' + urgent}
        </span>
      </button>
    ) : null;
  const Icon = unread || state === 'failed' ? ShieldAlert : ShieldCheck;
  return (
    <details className="desk-summary" open>
      <summary>
        <Icon size={18} style={{ verticalAlign: 'middle' }} /> {t('الأمان والتنبيهات', 'Security & alerts')} ·{' '}
        {state === 'failed' ? t('الرصد متوقف', 'Monitoring unavailable') : state === 'loading' ? '…' : unread}
      </summary>
      {state === 'ready' && (
        <details>
          <summary>
            {t('تقرير اليوم', 'Today’s report')} · {karbalaDay(Date.now())}
          </summary>
          <p>{t('ضمن آخر ١٠٠ سجل فقط بتوقيت العراق', 'Within the latest 100 records · Iraq time')}</p>
          <p>
            {t('طلبات مرفوضة على الأقل', 'Minimum denials')} ·{' '}
            {daily.reduce((n, a) => n + (a.kind === 'denied' ? a.count : 0), 0)} ·{' '}
            {t('أولوية عالية', 'High priority')} · {daily.filter((a) => a.level === 'high').length} ·{' '}
            {t('عمليات أخرى مسجلة', 'Other recorded actions')} ·{' '}
            {todayEvents.filter((r) => r.action !== 'DENIED_BURST').length}
          </p>
        </details>
      )}
      {!!urgent && (
        <p role="alert" style={{ color: 'var(--danger)' }}>
          {t('تنبيهات جديدة بأولوية عالية', 'New high-priority alerts')} · {urgent}
        </p>
      )}
      <p>
        {t(
          'آخر 100 عملية مسجّلة. المؤشرات تحتاج مراجعة ولا تثبت وقوع اختراق. قد يعود الحساب لعملية مشروعة أو جلسة مستخدمة من شخص آخر.',
          'Latest 100 logged actions. Indicators require review and do not prove a breach or identify an individual.',
        )}
      </p>
      <div className="desk-line">
        <button
          type="button"
          className="btn"
          onClick={() => {
            setState('loading');
            reload((n) => n + 1);
          }}
        >
          <RefreshCw size={16} />
          {t('تحديث', 'Refresh')}
        </button>
        {!!unread && (
          <button
            disabled={state !== 'ready'}
            type="button"
            className="btn"
            onClick={() => {
              try {
                localStorage.setItem(key, String(latest));
                setSeen(latest);
                setOnlyNew(false);
                setSaved(true);
              } catch {
                setSaved(false);
              }
            }}
          >
            {t('راجعت الكل على هذا الجهاز', 'Mark all reviewed here')}
          </button>
        )}
      </div>
      {!saved && <p role="alert">{t('تعذّر حفظ المراجعة محلياً.', 'Could not save review locally.')}</p>}
      {state === 'failed' && (
        <p role="alert">
          {t(
            'تعذّر تحديث سجل الإدارة. البيانات المعروضة قديمة. تحقق من الاتصال وصلاحية الجلسة.',
            'Activity update failed. Displayed data may be stale. Check connectivity and session.',
          )}
        </p>
      )}
      {state === 'ready' && !alerts.length && (
        <p>{t('ماكو مؤشرات مطابقة ضمن العمليات المعروضة.', 'No matching indicators in this sample.')}</p>
      )}
      {!!alerts.length && (
        <>
          <p>
            {t(
              'التجميع حسب اليوم والسبب والخدمة والأولوية وحالة المراجعة والحساب المتاح. التشابه ما يعني نفس المصدر. العدد يخص المجموعات الجديدة.',
              'Grouped by day, cause, service, priority, review status and available account. Similar events may have different sources. The badge counts new groups.',
            )}
          </p>
          {!!unread && (
            <label>
              <input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} />{' '}
              {t('الجديد فقط', 'New only')}
            </label>
          )}
        </>
      )}
      {groups.map((group) => {
        const { row, kind, level, details, priorDenial } = group[0];
        const fresh = row.entry > seen;
        if (onlyNew && unread && !fresh) return null;
        const denied = kind === 'denied';
        const total = group.reduce((sum, a) => sum + a.count, 0);
        const name = kind === 'behavior'
          ? row.action === 'FILE_SURGE' ? t('طلب ٢٠ ملفاً مختلفاً من شبكة خلال ٥ دقائق','20 distinct file requests from a network in 5 min')
          : row.action === 'INVITE_SURGE' ? t('١٠ محاولات دعوة مرفوضة من شبكة خلال ٥ دقائق','10 declined invitations from a network in 5 min')
          : t('٣٠ طلب دخول مقبول خلال ٥ دقائق','30 successful admission requests in 5 min')
          : denied
          ? t('رفض طلبات', 'Requests denied')
          : kind === 'burst'
            ? t('حذف متكرر خلال ٥ دقائق', 'Repeated deletes in 5 min')
            : kind === 'subject'
              ? t('حذف مادة', 'Subject deleted')
              : t('تغيير إعدادات', 'Settings change');
        return (
          <article
            key={row.entry}
            style={{ paddingBlock: 12, borderBottom: '1px solid #8884', overflowWrap: 'anywhere' }}
          >
            <strong style={{ color: level === 'high' ? 'var(--danger)' : undefined }}>
              {fresh ? '● ' : ''}
              {levels[level]} · {name}{' '}
              {denied &&
                ' · ' +
                  (details
                    ? reasons[details.reason] || details.reason
                    : t('سجل قديم بلا تفاصيل', 'Legacy entry without details'))}
            </strong>
            <div>
              {denied && (
                <>
                  {t('دفعات', 'Bursts')} {group.length} ·{' '}
                  {t('طلبات مرفوضة على الأقل', 'Minimum denied requests')} {total} ·{' '}
                </>
              )}
              {t('آخر حدث', 'Latest')} <time>{date(row)}</time>
            </div>
            {priorDenial && (
              <div>
                {t(
                  'سبق الحدث رفض متكرر للحساب نفسه خلال ١٠ دقائق.',
                  'Repeated denials for this account in the previous 10 minutes.',
                )}
              </div>
            )}
            <div>
              {kind === 'behavior' ? t('راجع توقيت المحاضرة وتوزيع الرموز. قد يشترك الطلبة بنفس الشبكة.','Check class times and code distribution. Students may share a network.') : denied
                ? advice(details?.reason)
                : t(
                    'إذا ما تعرف العملية، راجع سجل الإدارة وألغِ جلسات الحساب المتأثر وغيّر كلمة مروره من جهاز موثوق.',
                    'If unexpected, review activity, revoke affected sessions and change the password from a trusted device.',
                  )}
            </div>
            <details open={level === 'high' && fresh}>
              <summary style={{ cursor: 'pointer' }}>
                {t('تفاصيل السجلات', 'Event details')} ({group.length})
              </summary>
              {group.map((a) => (
                <div key={a.row.entry} style={{ paddingBlock: 6 }}>
                  <bdi>#{a.row.snapshotEntry ?? a.row.entry}</bdi> · {date(a.row)} ·{' '}
                  <bdi>
                    {a.row.area} / {a.row.action}
                  </bdi>
                  {denied && (
                    <div>
                      {t('الحد الأدنى للطلبات خلال دقيقة', 'Minimum in one minute')} {a.count} ·{' '}
                      {a.details?.operation === 'mixed'
                        ? t('خدمات متعددة', 'Multiple services')
                        : a.details?.operation}
                    </div>
                  )}
                  {a.details?.breakdown.map((p) => (
                    <div key={p.service + p.cause}>
                      <bdi>{p.service}</bdi> · {reasons[p.cause] || p.cause} × {p.total}
                    </div>
                  ))}
                  <small>
                    {t('الحساب', 'Account')} {a.row.actor || t('غير محدد', 'Unknown')} ·{' '}
                    {t('المرجع', 'Reference')} <bdi>{a.details?.id || a.row.record_id || '—'}</bdi>
                  </small>
                </div>
              ))}
            </details>
          </article>
        );
      })}
    </details>
  );
}
