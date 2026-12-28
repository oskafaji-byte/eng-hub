import {useState,useEffect} from 'react'
import type {Lang,UserProfile} from '../types'
import {enabled,stopPush,subscribe} from '../lib/noticePush'
export function NoticePush({user,lang}:{user:UserProfile;lang:Lang}){
 const [active,set]=useState(enabled)
 const [busy,wait]=useState(false)
 const [error,fail]=useState(false)
 const ar=lang==='ar'
 useEffect(()=>{
   if(enabled())void navigator.serviceWorker?.getRegistration().then(reg=>reg?.pushManager?.getSubscription()).then(sub=>set(Boolean(sub)&&enabled())).catch(()=>fail(true))
 },[])
 if(!('PushManager' in window)||!navigator.serviceWorker)return <small>{ar?'جرّب تثبيت التطبيق أو تحديث المتصفح':'Try installing the app or updating your browser'}</small>
 return <div style={{display:'grid',gap:4}}>
  <button type="button" className="btn" disabled={busy} aria-pressed={active} onClick={async()=>{
   wait(true);fail(false)
   try{if(active)await stopPush();else await subscribe(user);set(!active)}
   catch{fail(true)}finally{wait(false)}
  }}>{busy?'…':active?(ar?'إيقاف إشعارات الخلفية':'Disable background alerts'):(ar?'تفعيل إشعارات الخلفية':'Enable background alerts')}</button>
  <small>{ar?'لوجبتك ومرحلتك، بدون نص التبليغ. نخزن عنوان الإشعار الخاص بالمتصفح حتى ٩٠ يوم. أعد التفعيل بعد تبديل الدراسة.':'For your shift and stage. No notice text. Browser push address stored for up to 90 days. Re-enable after switching shifts.'}</small>
  {error&&<small role="alert">{ar?'تعذّر التأكيد. تحقق من الاتصال وإذن الإشعارات وأعد المحاولة.':'Could not confirm. Check network and notification permission, then retry.'}</small>}
 </div>
}
