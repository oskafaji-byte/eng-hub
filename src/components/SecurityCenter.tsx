import {SecurityPush} from './SecurityPush'
import {PlatformSafety} from './PlatformSafety'
import {useDaily,DailyProtection} from './DailyProtection'
import {ProtectionStatus} from './ProtectionStatus'
import { useState, type ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';
import { SecurityAlerts } from './SecurityAlerts';
import { MySessions } from './MySessions';
import type { Lang } from '../types';
import './securityCenter.css';

export type Review = { count: number; urgent?: number; state: 'loading' | 'failed' | 'ready' };
const initial: Review = { count: 0, state: 'loading' };

export function SecurityCenter({ user, lang, admin, courses, openAdmin, children }: {
  user: string; lang: Lang; admin: boolean; courses: boolean; openAdmin: () => void; children?: ReactNode;
}) {
  const [alerts, report] = useState(initial);
  const [sessions, devices] = useState(initial);
  const [expanded, expand] = useState(false);
  const [account, choose] = useState(false);
  const t = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const daily=useDaily(admin,user)
  const warning=daily===null||daily?.stale||!!daily?.issues.length
  const failed = [alerts, sessions].some(item => item.state === 'failed');
  const pending = [alerts, sessions].some(item => item.state === 'loading');
  const status = alerts.urgent ? t('أولوية عالية', 'High priority')
    : warning ? t('راجع الفحص اليومي','Review daily check')
    : failed ? t('تعذّر التحديث', 'Update failed')
    : alerts.count || sessions.count ? t('يحتاج مراجعة', 'Review needed')
    : pending ? t('جاري التحقق', 'Checking')
    : t('لا توجد مراجعات معلّقة', 'Nothing pending');
  const badge = (item: Review) => item.state === 'failed' ? '!' : item.state === 'loading' ? '…' : item.count;
  return <div className={admin ? 'admin-grid' : undefined}>
    <section className={admin ? 'desk-summary security-center' : undefined} data-expanded={expanded}>
      {admin && <button type="button" className="security-heading" aria-expanded={expanded}
        onClick={() => { if (!expanded) choose(!warning && !alerts.count && alerts.state === 'ready' && (!!sessions.count || sessions.state === 'failed')); expand(!expanded); }}>
        <ShieldCheck size={18}/>{t('مركز الأمان والحماية', 'Security center')}
        <span role="status" className="security-state" data-level={alerts.urgent ? 'high' : warning || failed || alerts.count || sessions.count ? 'review' : pending ? 'loading' : 'clear'}>{status}</span>
        <span aria-hidden="true">{expanded ? '▴' : '▾'}</span>
      </button>}
      {admin && expanded && <div className="security-tabs">
        <button type="button" className="btn" aria-pressed={!account} onClick={() => choose(false)}>{t('أمان المنصة','Platform security')} · {badge(alerts)}</button>
        <button type="button" className="btn" aria-pressed={account} onClick={() => choose(true)}>{t('أمان حسابي','My account')} · {badge(sessions)}</button>
      </div>}
      <div hidden={admin && (!expanded || account)}>
        {admin&&expanded&&!account&&<><DailyProtection report={daily} ar={lang==="ar"}/><SecurityPush ar={lang==="ar"}/><PlatformSafety ar={lang==="ar"}/></>}
        {admin&&expanded&&!account&&<ProtectionStatus daily={daily} ar={lang==="ar"}/>}
        <SecurityAlerts lang={lang} account={user} admin={admin} report={report}
          openAdmin={() => { choose(false); expand(true); openAdmin(); }}/>
      </div>
      <div hidden={admin ? !expanded || !account : !courses}>
        <MySessions user={user} lang={lang} embedded={admin} report={devices}/>
      </div>
    </section>
    {children}
  </div>;
}
