import { useEffect,useState } from 'react'
import {supabase} from '../lib/supabase'

type Status={privateTopics:boolean;fileGuards:boolean;sessionSurges:number;active:number;inactive:number;staff:number;weeklyStaff:number;admins:number;verified:number;unknown:number;sessions:number;short:number;checked:string}
export function ProtectionStatus({ar,daily}:{ar:boolean;daily?:{stale:boolean;awaiting?:boolean;issues:string[]}|null}){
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
 const current = !!data && Date.parse(data.checked) < Date.parse('2027-01-06T18:30:00Z')
 const factors = data ? [
   [t('فحص قاعدة البيانات','Daily database checks'),daily && !daily.awaiting && !daily.stale ? !daily.issues.length : null],
   [t('مصادقة كل المدراء','All admins enrolled in MFA'),data.admins>0 && data.admins===data.verified],
   [t('غياب جلسات بلا دور','No unclassified sessions'),data.sessions===0],
   [t('طول الدعوات','Invitation length'),data.short===0],
   [t('قيود التخزين وخصوصية المرفقات','Storage guards and attachment privacy'),data.fileGuards && data.privateTopics],
   [t('فحص مكتبات npm · ٣٠ كانون الأول','npm audit · Dec 30'),current || null],
   [t('استعادة الفهرس وفحص الملفات المحلية · ٣٠ كانون الأول','Catalog restore and local file checks · Dec 30'),current || null]
 ] as const : []
 const measured=factors.filter(([,ok])=>typeof ok==='boolean')
 const passed=measured.filter(([,ok])=>ok).length
 return <details onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary>{t('حالة الحماية ونشاط الأسبوع','Protection and weekly activity')}</summary>
  <button className="btn" onClick={()=>refresh(x=>x+1)}>{t('تحديث','Refresh')}</button>
  {!data?<p role="status">{failed?t('تعذّر الفحص','Check failed'):t('جارٍ الفحص…','Checking…')}</p>:<>
   <small>{t('وقت الفحص','Checked')} · {new Date(data.checked).toLocaleString(ar?'ar-IQ':'en',{timeZone:'Asia/Baghdad'})} · {t('كربلاء المقدسة','Holy Karbala')}</small>
   {measured.length>0&&<details>
    <summary>{t('مؤشر الأمان','Security score')} · <bdi>{Math.round(100*passed/measured.length)}/100</bdi> · {measured.length}/{factors.length} {t('مقاسة','measured')}</summary>
    {factors.map(([title,ok])=><div key={title}>{title} · {ok===true?t('اجتاز','Passed'):ok===false?t('راجع','Review'):t('خارج الحساب','Unmeasured')}</div>)}
    <small>{t('وزن متساوٍ لكل بند مقاس. نتائج المكتبات والاستعادة صالحة أسبوعاً وتشمل الملفات المحلية فقط.','Equal weight per measured check. Audit and restore evidence expires in one week and covers local files only.')}</small>
   </details>}
   {data.sessionSurges>0&&<strong role="alert">{t('حسابات كادر لها جلسات جديدة من ٣ متصفحات مختلفة أو أكثر خلال ١٥ دقيقة','Staff accounts with 3 or more distinct new browser signatures in 15 minutes')} · {data.sessionSurges}</strong>}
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
