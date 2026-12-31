import {useEffect,useState} from 'react'
import {supabase} from '../lib/supabase'
type Report={checked:string;issues:string[];stale:boolean;transition?:boolean;awaiting?:boolean;history?:{run_id:number;checked:string;issues:string[]}[]}
const labels:Record<string,string[]>={
 gate:['راجع حماية جلسات القراءة والملفات','Review reading and file session checks'],
 seats:['راجع حماية البحث عن المقاعد','Review seat lookup protection'],
 grants:['راجع صلاحيات المشغلات والمراجع','Check trigger and reference grants'],
 objects:['راجع الجداول والدوال الجديدة في المخطط العام','Review new public tables and routines'],
 reads:['راجع سياسات قراءة الجداول','Review table read policies'],
 writes:['راجع صلاحيات الكتابة العامة','Review anonymous writes'],
 invites:['راجع صلاحيات رموز الدعوة','Review invitation permissions'],
 schedule:['راجع جدولة انتهاء الدعوات','Check invitation expiry schedule'],
 capacity:['لا توجد دعوة متاحة للدخول','No usable invitation remains'],
 expired:['راجع تعطيل الدعوات المنتهية','Check expired invitations']
}
export function useDaily(admin:boolean,user:string){
 const [report,set]=useState<Report|null>()
 useEffect(()=>{
  if(!admin||!supabase)return
  const db=supabase
  let live=true
  const read=async()=>{
   if(document.hidden)return
   try{
    const {data,error}=await db.rpc('enghub_daily_protection').abortSignal(AbortSignal.timeout(9000))
    if(live)set(error||!Array.isArray(data?.issues)?null:data)
   }catch{if(live)set(null)}
  }
  set(undefined)
  void read()
  const interval=setInterval(read,3600000)
  document.addEventListener('visibilitychange',read)
  return ()=>{live=false;clearInterval(interval);document.removeEventListener('visibilitychange',read)}
 },[admin,user])
 return admin?report:undefined
}
export function DailyProtection({report,ar}:{report?:Report|null;ar:boolean}){
 const total = Object.keys(labels).length
 const score = report && report.history && !report.awaiting && !report.stale && report.issues.every(k => k in labels)
   ? Math.round(100 * (total - report.issues.length) / total) : null
 return <div style={{paddingBlock:8}} role="status">
  <strong>{ar?'الفحص اليومي · ٩:٢٠ صباحاً بتوقيت كربلاء المقدسة':'Daily check · 09:20 Holy Karbala'}</strong>
  {!report?<p>{report===null?(ar?'تعذّر جلب نتيجة الفحص':'Check unavailable'):'…'}</p>:<>
   <div>{ar?'آخر فحص':'Last check'} · {new Date(report.checked).toLocaleString(ar?'ar-IQ':'en',{timeZone:'Asia/Baghdad'})}</div>
   {report.awaiting && <p>{report.transition?(ar?'تفعيل حماية القراءة والمقاعد يوم الجمعة ١ كانون الثاني ٢٠٢٧ الساعة ٩ صباحاً بتوقيت كربلاء المقدسة.':'Reading and seat protection starts on 1 January 2027 at 9 AM Karbala time.'):(ar?'بانتظار أول فحص بعد الانتقال.':'Waiting for the first post-transition check.')}</p>}
   {score !== null && <p>{ar?'مؤشر فحوصات قاعدة البيانات':'Database check score'} <bdi>{score}/100</bdi> · {total-report.issues.length}/{total} {ar?'اجتازت الفحص بوزن متساوٍ':'equally weighted checks passed'}</p>}
   <small>{ar?'الحسابات والملفات والمكتبات والاستعادة خارج هذه الدرجة.':'Accounts, files, dependencies and recovery are outside this score.'}</small>
   {report.history?.length ? <details>
    <summary>{ar?'سجل الفحص · آخر ٣٠ نتيجة خلال ٣٠ يوماً':'History · latest 30 runs within 30 days'}</summary>
    <ol>{report.history.map(run => <li key={run.run_id}>
      {new Date(run.checked).toLocaleString(ar?'ar-IQ':'en',{timeZone:'Asia/Baghdad'})} · {run.issues.map(k=>labels[k]?.[ar?0:1]??k).join(' · ') || (ar?'بلا ملاحظات':'Clear')}
    </li>)}</ol>
   </details> : null}
   {report.stale&&<strong>{ar?'الفحص متأخر أو الجدولة متوقفة. راجع المهام المجدولة.':'Late or inactive check. Review scheduled jobs.'}</strong>}
   {report.issues.map(k=><div key={k}>{labels[k]?.[ar?0:1]??k}</div>)}
   {!report.awaiting&&!report.issues.length&&!report.stale&&<div>{ar?'اجتازت إعدادات القراءة والكتابة والدعوات الفحص.':'Read, write and invitation settings passed.'}</div>}
  </>}
 </div>
}
