import {watchActivity} from './pulseActivity'
import {deviceClass} from './pulseVisits'
import {COURSE_STAGE_STORAGE_KEY} from './courseStage'
import {period} from './period'
export const labels:Record<string,string[]>={
courses:['المواد','Courses'],announcements:['التبليغات','Notices'],planning:['الجدول','Timetable'],rooms:['القاعات','Rooms'],chat:['الدردشة','Chat'],offline:['المحفوظات','Offline'],study:['مسار الدراسة','Study plan'],day:['يومي','My day'],library:['البحث والمفضلة','Search'],review:['حقيبة الامتحان','Exam pack'],tools:['أدوات الطالب','Tools'],sanad:['سَنَد','Sanad'],lecture:['فتح الملفات','Files'],summary:['عرض الملخص','Summary views'],quiz:['الاختبار المباشر','Live quiz'],discussion:['مناقشة المحاضرة','Discussion']}
type RecordHit=(k:string,v?:number,id?:string,grade?:number)=>void
let record:RecordHit=()=>{}
export function hit(k:string,v=1,id?:string,grade?:number){record(k,v,id,grade)}
export function pulseSession(stage:number,local:(k:string,id?:string)=>void,send:boolean){
 const device=deviceClass(navigator)
 send=send&&!navigator.webdriver&&!import.meta.env.DEV
 const pending=new Map<number,Map<string,{k:string,v:number,id?:string}>>()
 function selectedStage(){
   try{const n=Number(sessionStorage.getItem(COURSE_STAGE_STORAGE_KEY));if(Number.isInteger(n)&&n>=1&&n<=6)return n}catch{}
   return stage
 }
 let current='',since=0,enabled=true
 function flush(){
   if(!send||!pending.size||!navigator.onLine)return
   for(const [stage,group] of pending){
   const entries=[...group.values()]
   for(let offset=0;offset<entries.length;offset+=48){
   const items=entries.slice(offset,offset+48)
   void fetch('/pulse',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({version:2,stage,period,device,items})}).catch(()=>{})
   }
   }
   pending.clear()
 }
 record=(k,v=1,id,grade=selectedStage())=>{
   if(Object.hasOwn(labels,k)){
     if(current&&performance.now()-since<4000&&current!==k&&document.visibilityState==='visible')count('quick_'+current,1)
     current=k;since=performance.now()
     local(k,id)
   }
   count(k,v,id,grade)
 }
 function count(k:string,v:number,id?:string,grade=selectedStage()){
   if(!send)return
   const key=k+(id||'')
   const batch=pending.get(grade)??new Map<string,{k:string,v:number,id?:string}>()
   pending.set(grade,batch)
   batch.set(key,{k,id,v:Math.min((['ms','pageMs','activeSec'].includes(k)||k.endsWith('Ms'))?600000:100,(batch.get(key)?.v||0)+v)})
   if(batch.size>=40)flush()
 }
 const stop=send?watchActivity(period,selectedStage,count):undefined
 const timer=setInterval(flush,45000)
 const hide=()=>{if(document.hidden)flush()}
 const error=(e:Event)=>{if(e.target instanceof HTMLImageElement&&e.target.closest('[role=dialog],.modal-overlay'))hit('broken')}
 document.addEventListener('visibilitychange',hide)
 window.addEventListener('pagehide',flush)
 window.addEventListener('error',error,true)
 queueMicrotask(()=>{if(enabled){const ms=Math.round((performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined)?.domInteractive||0);if(ms>0&&ms<60000){hit('page');hit('pageMs',ms)}}})
 return ()=>{enabled=false;stop?.();record=()=>{};flush();clearInterval(timer);document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',flush);window.removeEventListener('error',error,true)}
}