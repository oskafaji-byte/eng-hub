import {useEffect,useState} from 'react'
import {ShieldAlert,ShieldCheck,RefreshCw} from 'lucide-react'
import {supabase} from '../lib/supabase'
import {karbalaZone} from '../lib/karbalaTime'
import {assessAlert,detectActivity,type AuditEvent} from '../lib/securityActivity'
import type {Lang} from '../types'

export function SecurityAlerts({lang,account,admin,openAdmin}:{lang:Lang;account:string;admin:boolean;openAdmin:()=>void}){
  const t=(ar:string,en:string)=>lang==='ar'?ar:en
  const reasons:Record<string,string>={
    session:t('جلسة مرفوضة أو منتهية','Session rejected or expired'),
    missing:t('بيانات الجلسة مفقودة','Missing session'),
    invalid:t('صيغة الجلسة غير صالحة','Malformed session'),
    role:t('صلاحية المدير مطلوبة','Admin role required'),
    permission:t('العملية غير مسموحة','Operation forbidden'),
    verification:t('التحقق غير مكتمل','Incomplete verification'),
    temporary:t('قيود كلمة المرور المؤقتة','Temporary password restrictions'),
    mixed:t('أسباب متعددة','Multiple reasons')
  }
  const levels={high:t('عالية','High'),medium:t('متوسطة','Medium'),low:t('منخفضة','Low'),unknown:t('غير مصنفة','Unrated')}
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
  const assessed=alerts.map(a=>({...a,...assessAlert(a,events)}))
  const urgent=assessed.filter(a=>a.level==='high'&&a.row.entry>seen).length
  const unread=alerts.filter(a=>a.row.entry>seen).length
  if(!admin)return unread?<button type="button" className="btn" style={{color:'var(--danger)',marginBottom:10}} onClick={openAdmin}>
    <ShieldAlert size={18}/><span role="status">{urgent?t('أولوية عالية','High priority'):t('تنبيهات أمنية للمراجعة','Security alerts to review')} · {urgent||unread}</span>
  </button>:null
  const Icon=unread||state==='failed'?ShieldAlert:ShieldCheck
  return <details className="desk-summary" open={unread>0||state==='failed'}>
    <summary><Icon size={18} style={{verticalAlign:'middle'}}/> {t('الأمان والتنبيهات','Security & alerts')} · {state==='failed'?t('الرصد متوقف','Monitoring unavailable'):state==='loading'?'…':unread}</summary>
    {!!urgent&&<p role="alert" style={{color:'var(--danger)'}}>{t('تنبيهات جديدة بأولوية عالية','New high-priority alerts')} · {urgent}</p>}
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
    {assessed.map(({row,count,kind,details,level,priorDenial})=><div key={row.entry} className="desk-row" style={{overflowWrap:'anywhere'}}>
      <strong style={{color:level==='high'?'var(--danger)':undefined}}>{t('الأولوية','Priority')} {levels[level]} · {row.entry>seen?'● ':''}{kind==='denied'?t('طلبات مرفوضة خلال دقيقة','Denied requests within a minute')+' ≥ '+count:kind==='burst'?t('حذف متكرر خلال ٥ دقائق','Deletes within 5 minutes')+' · '+count:kind==='subject'?t('حذف مادة','Subject deleted'):t('تغيير إعدادات','Settings change')}</strong>
      {kind==='denied'&&<small>{details?<>{reasons[details.reason]} · <bdi>{details.operation==='mixed'?t('خدمات متعددة','Multiple services'):details.operation}</bdi> · {level==='low'?t('تحقق من تجديد الجلسة.','Check session renewal.'):t('قارن مع سجل الدخول والصلاحيات. قد تكون الشبكة مشتركة.','Compare sign-ins and permissions. The network may be shared.')}</>:t('سجل قديم بلا تفاصيل عن سبب الرفض أو الخدمة.','Legacy event without reason or service details.')}</small>}
      {priorDenial&&<small>{t('سبق هذا الحدث رفض متكرر للحساب نفسه خلال ١٠ دقائق. راجع تسلسل العمليات.','Repeated denials for this account in the preceding 10 minutes. Review the sequence.')}</small>}
      <time>{new Date(row.happened_at).toLocaleString(lang,{timeZone:karbalaZone})}</time>
      <small>#{row.entry} · {row.area} · {row.action} · {t('السجل','Record')} {details?.id||row.record_id||'—'} · {t('الحساب','Account')} {row.actor||t('غير محدد','Unknown')}</small>
    </div>)}
  </details>
}
