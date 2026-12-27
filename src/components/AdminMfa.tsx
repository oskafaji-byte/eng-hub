import {SecretInput} from './SecretInput'
import {useState} from 'react'
import {supabase} from '../lib/supabase'
import type {Lang} from '../types'

type Factor={id:string;name:string}
type Setup=Factor & {qr:string;secret:string}
export function AdminMfa({lang,factors,logout}:{lang:Lang;factors:Factor[];logout?:()=>Promise<void>}){
  const t=(a:string,b:string)=>lang==='ar'?a:b
  const [setup,setSetup]=useState<Setup>()
  const [selected,select]=useState('')
  const [code,setCode]=useState('')
  const [busy,setBusy]=useState(false)
  const [message,notify]=useState('')
  const id=setup?.id||factors.find(f=>f.id===selected)?.id||factors[0]?.id
  async function run(action:'start'|'cancel'|'verify'){
    if(!supabase||busy)return
    setBusy(true);notify('')
    try{
      const mfa=supabase.auth.mfa
      if(action==='start'){
        const {data,error}=await mfa.enroll({factorType:'totp',issuer:'Eng Hub',friendlyName:'Eng Hub '+crypto.randomUUID().slice(0,6)})
        if(error)throw error
        setSetup({id:data.id,name:'Eng Hub',qr:data.totp.qr_code,secret:data.totp.secret})
      }else if(action==='cancel'&&setup){
        const {error}=await mfa.unenroll({factorId:setup.id})
        if(error)throw error
        setSetup(undefined)
      }else if(action==='verify'&&id){
        const {error}=await mfa.challengeAndVerify({factorId:id,code})
        if(error)throw error
        setSetup(undefined)
        notify(t('تم التحقق.','Verified.'))
      }
    }catch{
      notify(action==='verify'?t('تعذّر التحقق. جرّب رمزاً جديداً وتأكد من وقت الهاتف والاتصال.','Verification failed. Check phone time and connection and try a new code.'):t('تعذّر إعداد المصادقة. تحقق من إعدادات TOTP والاتصال.','Setup failed. Check TOTP settings and connection.'))
    }finally{setCode('');setBusy(false)}
  }
  const title=t('المصادقة الثنائية للمدير','Admin two-factor authentication')
  const body=<>
    {!logout&&factors.length>0&&!setup&&<p>{t('مفعّلة. احتفظ بجهاز المصادقة في مكان آمن.','Enabled. Keep your authenticator device safe.')}</p>}
    {!logout&&!setup&&!factors.length&&<>
      <p>{t('تحتاج تطبيق مصادقة على هاتفك. احتفظ بمفتاح الإعداد في مكان آمن منفصل لاستعادة الدخول عند فقدان الهاتف. لا ترسله لأي شخص.','Use an authenticator app. Keep the setup key separately in secure storage for recovery. Never share it.')}</p>
      <button type="button" className="btn" disabled={busy} onClick={()=>void run('start')}>{t('ربط تطبيق المصادقة','Link authenticator')}</button>
    </>}
    {setup&&<><p>{t('امسح الرمز بالتطبيق ثم أدخل الأرقام الستة لتأكيد التفعيل.','Scan in your authenticator and confirm with the six digits.')}</p>
      <img width="200" style={{background:'white',padding:10}} src={setup.qr} alt="TOTP QR"/>
      <details><summary>{t('مفتاح الإعداد السري','Secret setup key')}</summary><bdi style={{overflowWrap:'anywhere'}}>{setup.secret}</bdi></details>
    </>}
    {(logout||setup)&&<form onSubmit={e=>{e.preventDefault();void run('verify')}} style={{display:'grid',gap:10,marginBlock:12}}>
      {logout&&factors.length>1&&<select aria-label={title} className="select" value={id} onChange={e=>select(e.target.value)}>{factors.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select>}
      <label>{t('رمز تطبيق المصادقة','Authenticator code')}<SecretInput ar={lang==='ar'} required className="input" dir="ltr" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)))}/></label>
      <button className="btn btn-primary" disabled={busy||!id||code.length!==6}>{t('تحقق','Verify')}</button>
      <button className="btn" type="button" disabled={busy} onClick={()=>logout?void logout():void run('cancel')}>{logout?t('تسجيل الخروج','Sign out'):t('إلغاء','Cancel')}</button>
    </form>}
    <div role="status">{busy?'…':message}</div>
  </>
  return logout?<main className="card" dir={lang==='ar'?'rtl':'ltr'} style={{maxWidth:440,margin:'10vh auto',padding:20}}><h2>{title}</h2>{body}</main>:<details className="desk-summary"><summary>{title} · {factors.length?t('مفعّلة','Enabled'):t('غير مفعّلة','Off')}</summary>{body}</details>
}
