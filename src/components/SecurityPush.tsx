import {useState,useEffect} from 'react'
import {securityEnabled,enableSecurity,disableSecurity} from '../lib/securityPush'

export function SecurityPush({ar}:{ar:boolean}){
  const [on,setOn]=useState(false)
  const [busy,setBusy]=useState(true)
  const [error,setError]=useState(false)
  const supported='PushManager' in window && !!navigator.serviceWorker && 'Notification' in window
  useEffect(()=>{
    if(!supported)return
    securityEnabled().then(setOn).catch(()=>setError(true)).finally(()=>setBusy(false))
  },[supported])
  if(!supported)return <small>{ar?'إشعارات الخلفية غير متاحة بهذا المتصفح':'Push unavailable in this browser'}</small>
  async function toggle(){
    setBusy(true)
    setError(false)
    try{
      await (on?disableSecurity():enableSecurity())
      setOn(!on)
    }catch{setError(true)}finally{setBusy(false)}
  }
  return <div>
    <button className="btn" disabled={busy} aria-pressed={on} onClick={toggle}>
      {on?(ar?'إيقاف التنبيهات الأمنية':'Disable security alerts'):(ar?'تفعيل التنبيهات الأمنية':'Enable security alerts')}
    </button>
    <p>{ar?'تنبيه عام لهذا الجهاز عند الطوارئ وحذف مادة وتكرار الرفض أو النشاط الكثيف. الاشتراك مرتبط بالجلسة حتى ٩٠ يوماً.':'Generic device alerts for emergencies, subject deletion, repeated denials or traffic spikes. Session-bound for up to 90 days.'}</p>
    {error&&<small role="alert">{ar?'راجع إذن الإشعارات واتصال الجهاز وأعد المحاولة.':'Check permission and connectivity, then retry.'}</small>}
  </div>
}
