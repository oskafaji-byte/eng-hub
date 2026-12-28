import { useEffect,useState } from 'react'
import {supabase} from '../lib/supabase'

type Status={active:number;inactive:number;staff:number;weeklyStaff:number;admins:number;verified:number;unknown:number;sessions:number;short:number;checked:string}
export function ProtectionStatus({ar}:{ar:boolean}){
 const [open,setOpen]=useState(false),[revision,refresh]=useState(0)
 const [data,set]=useState<Status|null>(null),[failed,fail]=useState(false)
 const t=(a:string,b:string)=>ar?a:b
 useEffect(()=>{
  if(!open||!supabase)return
  let live=true
  set(null);fail(false)
  void Promise.resolve(supabase.rpc('enghub_security_status')).then(({data,error})=>{
   if(live){if(error||!data)fail(true);else set(data)}
  }).catch(()=>{if(live)fail(true)})
  return ()=>{live=false}
 },[open,revision])
 return <details onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary>{t('حالة الحماية ونشاط الأسبوع','Protection and weekly activity')}</summary>
  <button className="btn" onClick={()=>refresh(x=>x+1)}>{t('تحديث','Refresh')}</button>
  {!data?<p role="status">{failed?t('تعذّر الفحص','Check failed'):t('جارٍ الفحص…','Checking…')}</p>:<>
   <small>{t('وقت الفحص','Checked')} · {new Date(data.checked).toLocaleString(ar?'ar-IQ':'en',{timeZone:'Asia/Baghdad'})} · {t('بغداد','Baghdad')}</small>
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
   {data.unknown>0&&<p>{t('راجع الحسابات غير المصنّفة في Supabase قبل أي إجراء. وجود سجل جلسة لا يثبت استخدامها حالياً.','Review unclassified accounts in Supabase before taking action. Session records do not prove current use.')}</p>}
  </>}
 </details>
}
