import {Quotas} from './Quotas'
import { useState } from 'react'
import {supabase} from '../lib/supabase'
import {usageToday} from '../lib/usage'
import {threshold} from '../lib/pulseHealth'
type Scan={externalExamples?:{title:string;host:string}[];folders:number;empty:number;scanned:number;missing:number|null;invalid:number;external:number;r2Missing?:number;r2Bytes?:number;examples:string[]}
export function Capacity({ar,capacity,metrics,user}:{user:string;ar:boolean;capacity:Record<string,number>;metrics:Record<string,number>}){
 const t=(a:string,b:string)=>ar?a:b
 const [data,set]=useState<Scan>(),[state,status]=useState('')
 const usage=usageToday()
 const [limit,L]=useState(()=>{try{return localStorage.getItem('pulse-local-ai-budget')||''}catch{return ''}})
 async function check(){
   status('wait');set(undefined)
   try{
    const token=(await supabase?.auth.getSession())?.data.session?.access_token
    if(!token)throw Error()
    const res=await fetch('/api/catalog-health?inventory=1',{headers:{'X-EngHub-Session':token},cache:'no-store'})
    if(!res.ok)throw Error()
    set(await res.json());status('')
   }catch{status('failed')}
 }
 const meter=(name:string,value:number|undefined,max:number,unit='MB')=>{
  if(value==null)return <p>{name} · {t('غير مقاس','Not measured')}</p>
  const level=threshold(value,max)
  return <div><div className="pulseLine"><span>{name}</span><meter aria-label={name} max={max} low={max*.70} high={max*.85} optimum={0} value={value}/><b dir="ltr">{(100*value/max).toFixed(1)}%</b></div>
  <small dir="ltr">{value.toFixed(unit?1:0)} / {max} {unit}</small>
  {level>0&&<strong role="status" style={{color:'var(--danger)',marginInlineStart:8}}>⚠ {t('بلغ حد التنبيه','Alert threshold reached')} {level}%</strong>}</div>
 }
 return <section className="pulseHealth">
 <strong>{t('صحة المنصة • كل المراحل والوجبتين','Platform health • all stages and periods')}</strong>
 <div className="pulseGrid"><section>
 {meter('Supabase DB',capacity.database/1e6,500)}
 {meter('Supabase Storage',capacity.storage/1e6,1000)}
 {meter('Cloudflare R2',data?.r2Bytes==null?undefined:data.r2Bytes/1e6,10000)}
 <small>{t('تنبيه عند ٧٠ و٨٥ و٩٥٪. لقطة لحجم البيانات مقابل حدود مرجعية، وليست فاتورة شهرية. افحص الملفات لقياس R2.','Alerts at 70, 85 and 95%. Snapshot against reference thresholds, not monthly billing. Scan for R2.')}</small></section>
 <section><b>{t('طلبات الذكاء الاصطناعي','AI calls')}</b>
 <p>{t('حسب فلاتر الطلاب','Student filters')} · {metrics.aiRequest||0} · {t('فشل','Failed')} {metrics.aiReject||0} · HTTP 429 × {metrics.aiLimit||0}</p>
 <label>{t('حد تنبيه يومي اختياري لطلبات هذا المتصفح فقط','Optional daily alert for this browser only')}<input className="input" type="number" min="1" step="1" value={limit} onChange={e=>{L(e.target.value);try{localStorage.setItem('pulse-local-ai-budget',e.target.value)}catch{}}}/></label>
 {Number.isSafeInteger(+limit)&&+limit>0?meter('Gemini',usage.requests,+limit,''):<p>Gemini · {usage.requests}</p>}
 <small>{t('تُحسب طلبات المتصفح المباشرة، وقد تختلف عن حصة المشروع.','Direct browser calls only. Project quotas may differ.')}</small>
 <a className="btn" href="https://aistudio.google.com/rate-limit" target="_blank" rel="noreferrer">AI Studio ↗</a></section></div>
 <Quotas user={user} ar={ar}/>
 <button className="btn" disabled={state==='wait'} onClick={check}>{state==='wait'?t('جارٍ الفحص…','Checking…'):t('فحص الملفات وروابط التخزين','Check files and storage links')}</button>
 {state==='failed'&&<p role="alert">{t('تعذّر إكمال الفحص','Scan unavailable')}</p>}
 {data&&<div role="status"><p>{t('ملفات Supabase','Supabase files')} · {data.scanned}　{t('مجلدات فرعية','Subfolders')} · {data.folders}　{t('ملفات فارغة','Empty files')} · {data.empty}　{t('مفقود في Supabase','Missing in Supabase')} · {data.missing??'—'}　{t('مفقود أو فارغ على R2','Missing or empty on R2')} · {data.r2Missing??'—'}　{t('روابط غير صالحة','Invalid URLs')} · {data.invalid}　{t('خارج الفحص','External, unchecked')} · {data.external}</p>
 <small>{t('الشرطة تعني أن الفحص غير مكتمل. لا تُفتح روابط خارجية ولا تُحذف ملفات.','Dash means incomplete. No external links fetched or files deleted.')}</small>
 {!!data.externalExamples?.length&&<details><summary>{t('روابط خارج الفحص · أول ١٢','Unchecked links · first 12')}</summary>{data.externalExamples.map((item,i)=><p key={i} style={{overflowWrap:'anywhere'}}>{item.title} · <bdi>{item.host}</bdi></p>)}</details>}
 {data.examples?.map((title,i)=><p key={i}>{title}</p>)}</div>}
 </section>
}