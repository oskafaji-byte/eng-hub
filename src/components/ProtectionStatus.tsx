import { useEffect,useState } from 'react'
import {supabase} from '../lib/supabase'

type Status={active:number;inactive:number;staff:number;weeklyStaff:number;admins:number;verified:number;unknown:number;sessions:number;short:number;checked:string}
export function ProtectionStatus({ar}:{ar:boolean}){
 const [open,setOpen]=useState(false),[revision,refresh]=useState(0)
 const [invites,summary]=useState<{failed:number;blocked:number;peak:number}|null>(null)
 const [data,set]=useState<Status|null>(null),[failed,fail]=useState(false)
 const t=(a:string,b:string)=>ar?a:b
 useEffect(()=>{
  if(!open||!supabase)return
  let live=true
  set(null);fail(false);summary(null)
  void Promise.resolve(supabase.rpc('enghub_invite_health')).then(({data,error})=>{
    if(live&&!error&&data)summary(data)
  }).catch(()=>{})
  void Promise.resolve(supabase.rpc('enghub_security_status')).then(({data,error})=>{
   if(live){if(error||!data)fail(true);else set(data)}
  }).catch(()=>{if(live)fail(true)})
  return ()=>{live=false}
 },[open,revision])
 return <details onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary>{t('حالة الحماية ونشاط الأسبوع','Protection and weekly activity')}</summary>
  <button className="btn" onClick={()=>refresh(x=>x+1)}>{t('تحديث','Refresh')}</button>
  {!data?<p role="status">{failed?t('تعذّر الفحص','Check failed'):t('جارٍ الفحص…','Checking…')}</p>:<>
   <small>{t('وقت الفحص','Checked')} · {new Date(data.checked).toLocaleString(ar?'ar-IQ':'en',{timeZone:'Asia/Baghdad'})} · {t('كربلاء المقدسة','Holy Karbala')}</small>
   <div className="pulseStats">{[
    [t('متصفحات طلبة نشطة','Active student browsers'),data.active],
    [t('خاملة منذ أسبوع','Idle for a week'),data.inactive],
    [t('الكادر النشط من الكل','Active staff / total'),data.weeklyStaff+' / '+data.staff],
    [t('أدمن بمصادقة ثنائية','Admins with MFA'),data.verified+' / '+data.admins],
    [t('حسابات بلا دور','Accounts without a role'),data.unknown],
    [t('جلساتها بسجل تجديد غير ملغى','Their sessions with unrevoked refresh records'),data.sessions],
    [t('رموز فعّالة حتى ٨ خانات','Enabled codes up to 8 characters'),data.short],
   ].map(([label,value])=><div key={label}>{label}<b dir="ltr">{value}</b></div>)}</div>
   <p>{t('آخر ١٦٨ ساعة. كل متصفح طالب يُحسب منفصلاً. قد تتضمن السجلات القديمة اتصالاً بالخلفية. الخروج للخاملين من الطلبة فقط.','Rolling 168 hours. Each student browser counts separately. Earlier records may include background activity. Only idle students are signed out.')}</p>
   {invites?<div role="status">
    <strong>{t('دعوات الطلبة · آخر ٢٤ ساعة','Student invitations · last 24 hours')}</strong>
    <p>{t('محاولات فاشلة','Failed attempts')} {invites.failed} · {t('طلبات موقوفة بحد الشبكة','Network throttles')} {invites.blocked}</p>
    {(invites.peak>=10||invites.blocked>0)&&<p style={{color:'var(--danger)'}}>{t('بلغت شبكة حد المحاولات بدقيقة. راجع توقيت توزيع الرموز، فقد يشترك الطلبة بشبكة واحدة.','A network reached the one-minute limit. Check code distribution timing. Students may share a network.')}</p>}
   </div>:<small>{t('إحصاءات الدعوة غير متاحة حالياً','Invitation metrics currently unavailable')}</small>}
   {data.unknown>0&&<p>{t('راجع الحسابات غير المصنّفة في Supabase قبل أي إجراء. وجود سجل جلسة لا يثبت استخدامها حالياً.','Review unclassified accounts in Supabase before taking action. Session records do not prove current use.')}</p>}
  </>}
 </details>
}
