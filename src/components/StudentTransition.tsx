import {useEffect,useState} from 'react'
import {supabase} from '../lib/supabase'
import {transition,ticket} from '../lib/studentSessionPreview'
import {rememberLogin} from '../lib/store'
import {leavePush} from '../lib/noticePush'

export function StudentTransition({ar,student}:{ar:boolean;student?:string}){
 const [visible,set]=useState(()=>Date.now()<transition)
 useEffect(()=>{
  let stopped=false, timer=0, checking=false
  async function refresh(){
   if(stopped||checking)return
   checking=true
   let now=Date.now()
   try{
    const response=await supabase?.rpc('enghub_transition_clock').abortSignal(AbortSignal.timeout(5000))
    if(response?.data&&Number.isFinite(Date.parse(response.data)))now=Date.parse(response.data)
   }catch{/* Database checks are authoritative. */}
   checking=false
   if(stopped)return
   window.clearTimeout(timer)
   set(now<transition)
   if(now>=transition){
    if(student&&!ticket(student)){
      rememberLogin(null)
      await leavePush()
      location.reload()
    }
    return
   }
   timer=window.setTimeout(refresh,Math.min(transition-now+100,1800000))
  }
  void refresh()
  window.addEventListener('pageshow',refresh)
  window.addEventListener('online',refresh)
  return ()=>{stopped=true;clearTimeout(timer);window.removeEventListener('pageshow',refresh);window.removeEventListener('online',refresh)}
 },[student])
 if(!visible)return null
 return <div role="status" dir={ar?'rtl':'ltr'} style={{flexShrink:0,background:'#312e81',color:'white',textAlign:'center',padding:'6px 10px',fontSize:14,lineHeight:1.55}}>
 {ar?'يُطلب رمز دخول فعّال الجمعة ١ يناير ٢٠٢٧، ٩ صباحاً بتوقيت كربلاء المقدسة. يُقبل رمز «2026» والرمز الجديد من الإدارة.':'An active code is required from Fri 1 Jan 2027, 9 AM Holy Karbala. Both the 2026 code and the new code are accepted.'}
 </div>
}
