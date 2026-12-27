import {useState} from 'react'
import {threshold} from '../lib/pulseHealth'
const services=[
 ['Gemini','طلبات يومية','requests/day','https://aistudio.google.com/rate-limit'],
 ['Supabase','نقل البيانات الشهري GB','monthly egress GB','https://supabase.com/dashboard'],
 ['Cloudflare Workers','طلبات يومية','requests/day','https://dash.cloudflare.com/'],
 ['R2 A','عمليات شهرية','operations/month','https://dash.cloudflare.com/'],
 ['R2 B','عمليات شهرية','operations/month','https://dash.cloudflare.com/']
] as const
type Snapshot={used:number;limit:number;time:number}
type Saved=Record<string,Snapshot>
export function Quotas({user,ar}:{user:string;ar:boolean}){
 const key='pulse-manual-v1:'+user
 const t=(a:string,b:string)=>ar?a:b
 const [values,set]=useState<Saved>(()=>{
  try{
   const parsed=JSON.parse(localStorage.getItem(key)||'{}')
   return Object.fromEntries(services.flatMap(([name])=>{
    const r=parsed[name]
    return Number.isFinite(r?.used)&&r.used>=0&&Number.isFinite(r.limit)&&r.limit>0&&Number.isFinite(r.time)?[[name,r]]:[]
   }))
  }catch{return {}}
 })
 const [id,select]=useState(0),[error,fail]=useState(false)
 const [name,a,b,url]=services[id],current=values[name]
 function save(next:Saved){
  try{localStorage.setItem(key,JSON.stringify(next));set(next);fail(false)}catch{fail(true)}
 }
 const levels=services.map(([k])=>values[k]?threshold(values[k].used,values[k].limit):0)
 return <details className="quotaSheet"><summary>{t('حصص الخدمات · قراءات يدوية','Service quotas · manual readings')} {Math.max(...levels)>0&&<b>⚠ {Math.max(...levels)}%</b>}</summary>
 <p>{t('انقل المستخدم والحد من لوحة الخدمة لنفس الفترة. تنحفظ آخر قراءة لهذا الحساب على هذا المتصفح فقط. حدّثها عند تغيّر الاستهلاك أو تجدد الحصة.','Copy usage and limit for the same period. Only the last reading is saved for this account in this browser. Update after changes or resets.')}</p>
 <div className="pulseRow"><select className="select" aria-label={t('الخدمة','Service')} value={id} onChange={e=>select(+e.target.value)}>{services.map(([k],i)=><option key={k} value={i}>{k}</option>)}</select>
 <a className="btn" target="_blank" rel="noreferrer" href={url}>{t('لوحة الخدمة','Provider dashboard')} ↗</a>{t(a,b)}</div>
 <form className="pulseRow" key={name+current?.time} onSubmit={e=>{
  e.preventDefault()
  const data=new FormData(e.currentTarget),used=Number(data.get('used')),limit=Number(data.get('limit'))
  if(Number.isFinite(used)&&Number.isFinite(limit)&&used>=0&&limit>0)save({...values,[name]:{used,limit,time:Date.now()}})
 }}>
 <label>{t('المستهلك','Used')}<input className="input" type="number" name="used" required min="0" step="any" defaultValue={current?.used}/></label>
 <label>{t('الحد','Limit')}<input className="input" type="number" name="limit" required min="0.000001" step="any" defaultValue={current?.limit}/></label>
 <button className="btn btn-primary">{t('حفظ القراءة','Save reading')}</button>
 {current&&<button type="button" className="btn" onClick={()=>{const copy={...values};delete copy[name];save(copy)}}>{t('مسح القراءة','Clear reading')}</button>}</form>
 {error&&<p role="alert">{t('تعذّر حفظ القراءة محلياً','Unable to save locally')}</p>}
 <div aria-live="polite">{services.map(([k],i)=>{
 const v=values[k]
 if(!v)return null
 return <div key={k}><div className="pulseLine"><span>{k}</span><meter aria-label={k} max={v.limit} value={v.used} low={v.limit*.7} high={v.limit*.85} optimum={0}/><b dir="ltr">{(v.used/v.limit*100).toFixed(1)}%</b></div>
 <small>{new Date(v.time).toLocaleString(ar?'ar-IQ':'en-GB')} · <bdi>{v.used} / {v.limit}</bdi></small> {levels[i]>0&&<strong>⚠ {levels[i]}%</strong>}</div>
 })}</div></details>
}