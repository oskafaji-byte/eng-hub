import {useEffect,useState} from 'react'
import {ShieldAlert,ShieldCheck,RefreshCw} from 'lucide-react'
import {supabase} from '../lib/supabase'
import {karbalaZone} from '../lib/karbalaTime'
import {detectActivity,type AuditEvent} from '../lib/securityActivity'
import type {Lang} from '../types'

export function SecurityAlerts({lang,account,admin,openAdmin}:{lang:Lang;account:string;admin:boolean;openAdmin:()=>void}){
  const t=(ar:string,en:string)=>lang==='ar'?ar:en
  const key='enghub-security-reviewed:'+account
  const [seen,setSeen]=useState(()=>{try{return Number(localStorage.getItem(key))||0}catch{return 0}})
  const [events,setEvents]=useState<AuditEvent[]>([])
  const [state,setState]=useState<'loading'|'failed'|'ready'>('loading')
  const [revision,reload]=useState(0)
  const [saved,setSaved]=useState(true)
  useEffect(()=>{
    const controller=new AbortController()
    let busy=false
    async function refresh(){
      if(busy||document.hidden||!supabase)return
      busy=true
      try{
        const {data,error}=await supabase.from('enghub_admin_activity')
          .select('entry,actor,area,action,happened_at,record_id').order('entry',{ascending:false}).limit(100).abortSignal(controller.signal)
        if(controller.signal.aborted)return
        if(error)throw error
        setEvents(data);setState('ready')
      }catch{if(!controller.signal.aborted)setState('failed')}
      finally{busy=false}
    }
    void refresh()
    const timer=setInterval(refresh,60000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[revision])
  const alerts=detectActivity(events)
  const unread=alerts.filter(a=>a.row.entry>seen).length
  if(!admin)return unread?<button type="button" className="btn" style={{color:'var(--danger)',marginBottom:10}} onClick={openAdmin}>
    <ShieldAlert size={18}/><span role="status">{t('تنبيهات أمنية للمراجعة','Security alerts to review')} · {unread}</span>
  </button>:null
  const Icon=unread||state==='failed'?ShieldAlert:ShieldCheck
  return <details className="desk-summary" open={unread>0||state==='failed'}>
    <summary><Icon size={18} style={{verticalAlign:'middle'}}/> {t('الأمان والتنبيهات','Security & alerts')} · {state==='failed'?t('الرصد متوقف','Monitoring unavailable'):state==='loading'?'…':unread}</summary>
    <p>{t('آخر 100 عملية مسجّلة. المؤشرات تحتاج مراجعة ولا تثبت وقوع اختراق. قد يعود الحساب لعملية مشروعة أو جلسة مستخدمة من شخص آخر.','Latest 100 logged actions. Indicators require review and do not prove a breach or identify an individual.')}</p>
    <div className="desk-line">
      <button type="button" className="btn" onClick={()=>{setState('loading');reload(n=>n+1)}}><RefreshCw size={16}/>{t('تحديث','Refresh')}</button>
      {!!unread&&<button type="button" className="btn" onClick={()=>{
        try{localStorage.setItem(key,String(alerts[0].row.entry));setSeen(alerts[0].row.entry);setSaved(true)}catch{setSaved(false)}
      }}>{t('راجعت الكل على هذا الجهاز','Mark all reviewed here')}</button>}
    </div>
    {!saved&&<p role="alert">{t('تعذّر حفظ المراجعة محلياً.','Could not save review locally.')}</p>}
    {state==='failed'&&<p role="alert">{t('تعذّر تحديث سجل الإدارة. البيانات المعروضة قديمة. تحقق من الاتصال وصلاحية الجلسة.','Activity update failed. Displayed data may be stale. Check connectivity and session.')}</p>}
    {state==='ready'&&!alerts.length&&<p>{t('ماكو مؤشرات مطابقة ضمن العمليات المعروضة.','No matching indicators in this sample.')}</p>}
    {!!alerts.length&&<p>{t('إذا ما تعرف العملية، احتفظ برقمها ووقتها، راجع سجل الإدارة، وألغِ جلسات الحساب المتأثر وغيّر كلمة مروره من جهاز موثوق.','For unexpected changes, preserve the event number and time, check admin activity, revoke affected sessions and change the password from a trusted device.')}</p>}
    {alerts.map(({row,count,kind})=><div key={row.entry} className="desk-row" style={{overflowWrap:'anywhere'}}>
      <strong>{row.entry>seen?'● ':''}{kind==='denied'?t('٥ طلبات إدارة مرفوضة خلال دقيقة','5 denied admin requests within a minute'):kind==='burst'?t('حذف متكرر خلال ٥ دقائق','Deletes within 5 minutes')+' · '+count:kind==='subject'?t('حذف مادة','Subject deleted'):t('تغيير إعدادات','Settings change')}</strong>
      <time>{new Date(row.happened_at).toLocaleString(lang,{timeZone:karbalaZone})}</time>
      <small>#{row.entry} · {row.area} · {row.action} · {t('السجل','Record')} {row.record_id||'—'} · {t('الحساب','Account')} {row.actor||t('غير محدد','Unknown')}</small>
    </div>)}
  </details>
}
