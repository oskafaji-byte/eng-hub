import {useEffect, useState, type FormEvent} from 'react'
import {supabase} from '../lib/supabase'
import {requestAccounts} from './AccountManagement'
import {SecretInput} from './SecretInput'

type Item = {id:string; source:string; title:string; deleted:string}
type Snapshot = {until:string|null; items:Item[]}
type Choice = {operation:'pause'|'resume'|'restore'; label:string; item?:string}

export function PlatformSafety({ar}:{ar:boolean}) {
  const t = (arabic:string, english:string) => ar ? arabic : english
  const [snapshot,setSnapshot] = useState<Snapshot>()
  const [choice,select] = useState<Choice>()
  const [revision,reload] = useState(0)
  const [busy,setBusy] = useState(false)
  const [error,failed] = useState(false)
  const [message,show] = useState('')
  const date = (value:string) => new Date(value).toLocaleString(ar?'ar-IQ':'en',{timeZone:'Asia/Baghdad'})

  useEffect(()=>{
    const controller = new AbortController()
    async function refresh(){
      try {
        const result = await supabase?.rpc('enghub_safety_dashboard').abortSignal(controller.signal)
        if(controller.signal.aborted)return
        if(!result || result.error || !Array.isArray(result.data?.items))throw Error()
        setSnapshot(result.data)
        failed(false)
      } catch {
        if(!controller.signal.aborted)failed(true)
      }
    }
    void refresh()
    return ()=>controller.abort()
  },[revision])

  useEffect(()=>{
    if(!snapshot?.until)return
    const timer = setTimeout(()=>reload(n=>n+1),Math.max(10000,Date.parse(snapshot.until)-Date.now()+1000))
    return ()=>clearTimeout(timer)
  },[snapshot?.until])

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(!choice||busy)return
    const currentPassword = new FormData(event.currentTarget).get('proof')
    event.currentTarget.reset()
    setBusy(true)
    show('')
    try {
      const response = await requestAccounts('POST',{action:'platformSafety',operation:choice.operation,item:choice.item,currentPassword})
      if(!response?.ok)throw Error()
      select(undefined)
      show(t('تم التنفيذ. حدّث المحتوى لعرض التغييرات.','Done. Refresh content to see changes.'))
    } catch {
      show(t('تعذّر التنفيذ. راجع كلمة المرور وحالة الطوارئ وتعارض البيانات.','Check your password, emergency state and possible record conflicts.'))
    } finally {
      setBusy(false)
      reload(n=>n+1)
    }
  }

  const pause = snapshot?.until?t('تجديد ٣٠ دقيقة','Renew 30 min'):t('تفعيل الطوارئ ٣٠ دقيقة','Pause for 30 min')
  function button(action:Choice){
    return <button type="button" className="btn" disabled={busy} onClick={()=>{select(action);show('')}}>{action.label}</button>
  }
  return <section>
    <button className="btn" disabled={busy} onClick={()=>reload(n=>n+1)}>{t('تحديث حالة الطوارئ والسلة','Refresh emergency and trash')}</button>
    {error?<p role="alert">{t('تعذّر جلب الحالة','Status unavailable')}</p>:snapshot&&<>
      <p>{snapshot.until?t('الطوارئ حتى ','Paused until ')+date(snapshot.until):t('الطوارئ غير مفعّلة','Emergency off')}</p>
      <small>{t('تتوقف جلسات الطلبة الجديدة ورفع الملفات وتغييرات المحتوى. تستمر القراءة وإدارة الأمان.','Pauses new student sessions, uploads and content edits. Reading and security controls stay available.')}</small>
      <div className="pulseRow">
        {button({operation:'pause',label:pause})}
        {snapshot.until&&button({operation:'resume',label:t('إنهاء الطوارئ','Resume')})}
      </div>
      <details>
        <summary>{t('استرجاع المحذوفات خلال ٣٠ يوماً','Recover within 30 days')} · {snapshot.items.length}</summary>
        {snapshot.items.map(row=>{
          const kind = row.source.endsWith('subjects')?t('مادة','Course'):row.source.endsWith('announcements')?t('تبليغ','Notice'):t('حصة','Class')
          const period = row.source.startsWith('eve_')?t('مسائي','Evening'):t('صباحي','Morning')
          return <div key={row.id} className="pulseRow">
            {date(row.deleted)}
            {button({operation:'restore',item:row.id,label:[t('استرجاع','Restore'),kind,period,row.title].join(' · ')})}
          </div>
        })}
      </details>
      {choice&&<form key={choice.item||choice.operation} onSubmit={submit}>
        <strong>{choice.label}</strong>
        <label>{t('كلمة مرور الأدمن الحالية','Your current admin password')}
          <SecretInput ar={ar} name="proof" className="input" autoComplete="current-password" required />
        </label>
        <button className="btn" disabled={busy}>{t('تأكيد','Confirm')}</button>
        <button className="btn" type="button" disabled={busy} onClick={()=>select(undefined)}>{t('إلغاء','Cancel')}</button>
      </form>}
    </>}
    <div role="status">{message}</div>
  </section>
}
