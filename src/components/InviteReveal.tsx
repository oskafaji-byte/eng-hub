import {SecretInput} from './SecretInput'
import {useEffect,useRef,useState} from 'react'
import {supabase} from '../lib/supabase'

export function InviteReveal({id,ar,close}:{id:string;ar:boolean;close:()=>void}){
  const [code,setCode]=useState('')
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const abort=useRef<AbortController|null>(null)
  useEffect(()=>{
    const hide=()=>{abort.current?.abort();close()}
    const timer=setTimeout(hide,code?30000:90000)
    document.addEventListener('visibilitychange',hide)
    window.addEventListener('pagehide',hide)
    return ()=>{clearTimeout(timer);abort.current?.abort();document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',hide)}
  },[code,close])
  return <form style={{display:'flex',gap:6,flexWrap:'wrap',alignItems:'center'}} onSubmit={async e=>{
    e.preventDefault()
    if(busy||code)return
    const field=e.currentTarget.elements.namedItem('confirmation') as HTMLInputElement
    const password=field.value
    field.value=''
    const ctrl=new AbortController()
    abort.current=ctrl
    setBusy(true);setMessage('')
    try{
      const token=(await supabase?.auth.getSession())?.data.session?.access_token
      if(!token)throw Error()
      const r=await fetch('/api/accounts',{method:'POST',signal:ctrl.signal,cache:'no-store',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({action:'revealInvite',id,password})})
      if(!r.ok)throw Error()
      const result=await r.json()
      if(!result.code||document.hidden||ctrl.signal.aborted)throw Error()
      setCode(result.code)
    }catch{setMessage(ar?'تعذّر التحقق. راجع كلمة المرور والجلسة.':'Check password and session.')}
    finally{setBusy(false)}
  }}>
    {code?<output dir="ltr" style={{userSelect:'all'}}>{code}</output>:<>
      <SecretInput ar={ar} className="input" style={{maxWidth:180}} name="confirmation"  autoComplete="off" required maxLength={256} aria-label={ar?'كلمة مرور الأدمن':'Admin password'} placeholder={ar?'كلمة مرور الأدمن':'Admin password'}/>
      <button disabled={busy} className="btn btn-primary">{ar?'عرض ٣٠ ثانية':'Show for 30s'}</button>
    </>}
    <button className="btn" type="button" onClick={close}>{ar?'إخفاء':'Hide'}</button>
    {message&&<small role="alert">{message}</small>}
  </form>
}
