import { useState } from 'react';
import { usageToday } from '../lib/usage';
import { karbalaZone } from '../lib/karbalaTime';
import { supabase } from '../lib/supabase';
import type { Lang } from '../types';

type Row = {
  changes?: Record<string, [unknown, unknown]>;
  actor_role?:string|null
  study_period?:string|null
  operation_id?:string|null
  outcome?:string|null
  entry: number;
  area: string;
  action: string;
  actor: string | null;
  record_id: string | null;
  happened_at: string;
};
export function AdminActivity({
  lang,
  storage,
}: {
  lang: Lang;
  storage: { usedMb: string; totalMb: number; combined:boolean; filesCount:number };
}) {
  const t = (a: string, b: string) => (lang === 'ar' ? a : b);
  const [rows, setRows] = useState<Row[]>([]);
  const [status, setStatus] = useState('');
  const [usage, setUsage] = useState(usageToday);
  const [space, setSpace] = useState('');
  const [loading, setLoading] = useState(false);
  const [offset, setOffset] = useState(0);
  async function load(start: number) {
    setLoading(true);
    setStatus('');
    setUsage(usageToday());
    try {
      const { usage, quota } = await navigator.storage.estimate();
      setSpace([usage, quota].map((n) => (n ? (n / 1048576).toFixed(1) : '—')).join(' / ') + ' MB');
    } catch {
      setSpace('—');
    }
    try {
      if (!supabase) throw Error();
      const { data, error } = await supabase
        .from('enghub_admin_activity')
        .select('entry,area,action,actor,record_id,changes,happened_at,actor_role,study_period,operation_id,outcome')
        .order('entry', { ascending: false })
        .range(start, start + 49);
      if (error) throw error;
      setRows(data);
      setOffset(start);
      if (!data.length) setStatus(t('لا توجد عمليات هنا.', 'No entries here.'));
    } catch {
      setStatus(
        t(
          'السجل غير متاح. تحقق من الاتصال وصلاحية المدير وتطبيق تحديث السجل.',
          'Activity unavailable. Check connectivity, admin permissions and the activity migration.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }
  const percent = (100 * Number(storage.usedMb)) / storage.totalMb;
  return (
    <>
      {percent >= 80 && (
        <p role="alert">
          {t('تنبيه · تقدير تخزين الملفات', 'Warning · estimated file storage')} {percent.toFixed(1)}%
        </p>
      )}
      <details
        className="desk-summary"
        onToggle={(e) => {
          if (e.currentTarget.open) void load(0);
        }}
      >
        <summary>{t('الاستهلاك وسجل الإدارة', 'Usage & admin activity')}</summary>
        <p>
          {t(
            'تقدير تخزين الملفات حسب الفهرس · التنبيه عند ٨٠٪',
            'Indexed file storage estimate · warning at 80%',
          )}{' '}
          · {storage.combined ? t('الدراستان بدون تكرار','Both periods, unique files') : t('الدراسة الحالية فقط','Current period only')} · {storage.filesCount} {t('ملف','files')} · {storage.usedMb} / {storage.totalMb} MB
        </p>
        <p>
          {t('طلبات Gemini المباشرة اليوم من هذا المتصفح', 'Direct Gemini calls today from this browser')} ·{' '}
          {usage.requests} · {t('فشل', 'Failed')} {usage.failed}
        </p>
        <p>
          {t('وحدات الاستخدام المبلّغ عنها', 'Reported tokens')} · {usage.tokens} ({usage.reported}{' '}
          {t('استجابة', 'responses')})
        </p>
        <p>
          {t('تخزين الموقع في المتصفح · مستخدم / متاح إجمالاً', 'Browser site storage · used / quota')} ·{' '}
          <bdi>{space}</bdi>
        </p>
        <div className="desk-line">
          <button className="btn" disabled={loading} onClick={() => void load(0)}>
            {t('تحديث', 'Refresh')}
          </button>
          <button className="btn" disabled={loading || !offset} onClick={() => void load(offset - 50)}>
            {t('أحدث', 'Newer')}
          </button>
          <button
            className="btn"
            disabled={loading || rows.length < 50}
            onClick={() => void load(offset + 50)}
          >
            {t('أقدم', 'Older')}
          </button>
        </div>
        <p role="status">{loading ? '…' : status}</p>
        {rows.map((row) => (
          <div className="desk-row" key={row.entry}>
            <strong>
              {row.area} ·{' '}
              {row.action === 'DENIED_BURST'
                ? t('طلبات مرفوضة', 'Denied requests')
                : row.action === 'INSERT'
                  ? t('إضافة', 'Added')
                  : row.action === 'UPDATE'
                    ? t('تعديل', 'Updated')
                    : row.action==='DELETE'?t('حذف','Deleted')
                    : row.action==='REVEAL'?t('عرض رمز دعوة','Invitation viewed')
                    : row.action==='RESET'?t('إعادة تعيين كلمة المرور','Password reset')
                    : row.action==='CREATED'?t('إنشاء حساب','Account created')
                    : row.action.endsWith('_ACCEPTED')?t('قُبل الطلب','Accepted')+' · '+row.action.split('_')[0]
                    : row.action.endsWith('_REQUEST')?t('طلب عملية','Requested')+' · '+row.action.split('_')[0]
                    : row.action.includes('FAILED')||row.action.endsWith('_ERROR')?t('فشل','Failed')+' · '+row.action
                    : row.action}
            </strong>
            {row.outcome&&<small>{[row.actor_role,row.study_period,row.outcome].map(value=>lang==='ar'?({
              admin:'مدير',teacher:'أستاذ',chapter_representative:'ممثل',unknown:'غير محدد',morning:'صباحي',evening:'مسائي',shared:'مشترك',requested:'طُلبت',accepted:'تمت',failed:'فشلت',denied:'رُفضت'
            } as Record<string,string>)[value||'']||value:value).join(' · ')}</small>}
            {row.operation_id&&<small style={{overflowWrap:'anywhere'}}>{t('مرجع العملية','Operation')} · {row.operation_id}</small>}
            {row.changes &&
              Object.entries(row.changes).filter(([key])=>key!=="operation"||!row.operation_id).map(([k, [a, b]]) => (
                <small key={k}>
                  {k} · {t('قبل', 'Before')} {JSON.stringify(a)} · {t('بعد', 'After')} {JSON.stringify(b)}
                </small>
              ))}
            <time>{new Date(row.happened_at).toLocaleString(lang, { timeZone: karbalaZone })}</time>
            <small style={{ overflowWrap: 'anywhere' }}>
              {t('السجل', 'Record')} {row.record_id || '—'} · {t('الحساب', 'Account')}{' '}
              {row.actor || t('غير محدد', 'Unspecified')}
            </small>
          </div>
        ))}
      </details>
    </>
  );
}
