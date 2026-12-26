import {period} from './period'
export const labels:Record<string,string[]>={
courses:['المواد','Courses'],announcements:['التبليغات','Notices'],planning:['الجدول','Timetable'],rooms:['القاعات','Rooms'],chat:['الدردشة','Chat'],offline:['المحفوظات','Offline'],study:['مسار الدراسة','Study plan'],day:['يومي','My day'],library:['البحث والمفضلة','Search'],review:['حقيبة الامتحان','Exam pack'],tools:['أدوات الطالب','Tools'],sanad:['سَنَد','Sanad'],lecture:['فتح الملفات','Files'],summary:['عرض الملخص','Summary views'],quiz:['الاختبار المباشر','Live quiz'],discussion:['مناقشة المحاضرة','Discussion']}
type RecordHit=(k:string,v?:number,id?:string)=>void
let record:RecordHit=()=>{}
export function hit(k:string,v=1,id?:string){record(k,v,id)}
export function pulseSession(stage:number,local:(k:string,id?:string)=>void,send:boolean){
 const ua=navigator.userAgent
 const device=/iPhone|iPad|iPod/.test(ua)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1?'iOS':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':'Other'
 const pending=new Map<string,{k:string,v:number,id?:string}>()
 let current='',since=0,enabled=true
 function flush(){
   if(!send||!pending.size||!navigator.onLine)return
   const items=[...pending.values()]
   pending.clear()
   void fetch('/pulse',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({stage,period,device,items})}).catch(()=>{})
 }
 record=(k,v=1,id)=>{
   if(Object.hasOwn(labels,k)){
     if(current&&performance.now()-since<4000&&current!==k&&document.visibilityState==='visible')count('quick_'+current,1)
     current=k;since=performance.now()
     local(k,id)
   }
   count(k,v,id)
 }
 function count(k:string,v:number,id?:string){
   if(!send)return
   const key=k+(id||'')
   pending.set(key,{k,id,v:Math.min(['ms','pageMs'].includes(k)?600000:100,(pending.get(key)?.v||0)+v)})
   if(pending.size>=40)flush()
 }
 const timer=setInterval(flush,45000)
 const hide=()=>{if(document.hidden)flush()}
 const error=(e:Event)=>{if(e.target instanceof HTMLImageElement&&e.target.closest('[role=dialog],.modal-overlay'))hit('broken')}
 document.addEventListener('visibilitychange',hide)
 window.addEventListener('pagehide',flush)
 window.addEventListener('error',error,true)
 queueMicrotask(()=>{if(enabled){const ms=Math.round((performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined)?.domInteractive||0);if(ms>0&&ms<60000){hit('page');hit('pageMs',ms)}}})
 return ()=>{enabled=false;record=()=>{};flush();clearInterval(timer);document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',flush);window.removeEventListener('error',error,true)}
}