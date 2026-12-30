import {useEffect,useState} from 'react'
import {supabase} from '../lib/supabase'
type Report={checked:string;issues:string[];stale:boolean}
const labels:Record<string,string[]>={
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
 return <div style={{paddingBlock:8}} role="status">
  <strong>{ar?'الفحص اليومي · ٩:٢٠ صباحاً بتوقيت كربلاء المقدسة':'Daily check · 09:20 Holy Karbala'}</strong>
  {!report?<p>{report===null?(ar?'تعذّر جلب نتيجة الفحص':'Check unavailable'):'…'}</p>:<>
   <div>{ar?'آخر فحص':'Last check'} · {new Date(report.checked).toLocaleString(ar?'ar-IQ':'en',{timeZone:'Asia/Baghdad'})}</div>
   {report.stale&&<strong>{ar?'الفحص متأخر أو الجدولة متوقفة. راجع المهام المجدولة.':'Late or inactive check. Review scheduled jobs.'}</strong>}
   {report.issues.map(k=><div key={k}>{labels[k]?.[ar?0:1]??k}</div>)}
   {!report.issues.length&&!report.stale&&<div>{ar?'اجتازت إعدادات القراءة والكتابة والدعوات الفحص.':'Read, write and invitation settings passed.'}</div>}
  </>}
 </div>
}
