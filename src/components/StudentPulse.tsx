import { createPortal } from 'react-dom'
import {viewTracker} from '../lib/pulseVisits'
import {useEffect,useRef,useState} from 'react'
import {currentMode} from '../lib/sanadStyle'
import {Star,History} from 'lucide-react'
import {pulseSession,hit,labels} from '../lib/pulse'
import {periodKey} from '../lib/period'
import {readReadingProgress} from '../lib/readingProgress'
import type {Material,Subject} from '../types'

type Pref={send:boolean;personal:boolean;recent:string[];pins:string[];counts:Record<string,number>;rated:string[];hints:boolean}
const defaults:Pref={send:true,personal:false,recent:[],pins:[],counts:{},rated:[],hints:true}
export function StudentPulse({slot,dismiss,user,stage,tab,material,asking,section,lang,files,subjects,actions,go,sanad}:{
 slot:HTMLDivElement|null; dismiss:()=>void
 user:string;stage:number;tab:string;material?:string;asking:boolean;section:string;lang:string;files:Material[];subjects:Subject[]
 actions:string[];go:(target:string,id?:string,page?:number)=>void;sanad:boolean
}){
 const key=periodKey('pulse-options:')+user
 const ar=lang==='ar',t=(a:string,b:string)=>ar?a:b,name=(k:string)=>labels[k]?.[ar?0:1]
 const [pref,update]=useState<Pref>(()=>{try{const raw=localStorage.getItem(key);return raw==='off'?{...defaults,send:false}:{...defaults,...JSON.parse(raw||'{}')}}catch{return {...defaults,send:false}}})
 const ref=useRef(pref),seen=useRef<Record<string,number>>({})
 const [suggest,choose]=useState(false)
 const [prompt,promptFor]=useState(''),[warn,W]=useState(false),[thanks,T]=useState(false)
 function save(change:Partial<Pref>){
   const p={...ref.current,...change};ref.current=p;update(p)
   try{localStorage.setItem(key,JSON.stringify(p));W(false)}catch{W(true)}
 }
 useEffect(()=>pulseSession(stage,(k,id)=>{
    const p=ref.current
    const times=seen.current[k]=(seen.current[k]||0)+1
    if(p.send&&k!=='summary'&&times===3&&!p.rated.includes(k))promptFor(old=>old||k)
    if(p.personal)save({recent:id?[id,...p.recent.filter(x=>x!==id)].slice(0,5):p.recent,counts:{...p.counts,[k]:(p.counts[k]||0)+1}})
 },pref.send),[stage,pref.send])
 const [trackView]=useState(()=>viewTracker(['reload','back_forward'].includes((performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming|undefined)?.type||'')))
 const view=tab==='planning'&&section==='rooms'?'rooms':tab
 useEffect(()=>{
   const timer=setTimeout(()=>{if(!document.hidden&&trackView(view))hit(view)},350)
   return ()=>clearTimeout(timer)
 },[view,trackView])
 const fileStage=material?subjects.find(s=>s.id===files.find(m=>m.id===material)?.subjectId)?.stage:undefined
 useEffect(()=>{if(material&&fileStage!==undefined){const t=setTimeout(()=>{if(!document.hidden)hit('lecture',1,material,fileStage)},350);return ()=>clearTimeout(t)}},[material,fileStage])
 useEffect(()=>{if(asking)hit('sanad')},[asking])

 sanad=sanad&&!['quiet','exam'].includes(currentMode(user))
 const recent=pref.recent.flatMap(id=>files.filter(m=>m.id===id))
 const last=recent[0],subject=subjects.find(s=>s.id===last?.subjectId)
 const shortcuts = pref.pins.filter(key => actions.includes(key)).slice(0, 4)
 const related=last&&/فيزي|رياض|دوائر|كهرب|math|circuit|physics|electric/i.test([subject?.nameAr,subject?.nameEn,last.title].join(' '))?'tools':'review'
 const next=actions.includes(related)?related:actions[0]
 const unseen=actions.find(k=>!pref.counts[k])
 function open(m:Material){
  dismiss()
  const read=readReadingProgress(user,m.id)
  go('lecture',m.id,read?.url===m.fileUrl?read.page:undefined)
 }
 function rate(code:string){
  choose(false);if(code)hit(code+'_'+prompt)
  save({rated:[...pref.rated,prompt]});promptFor('');T(!!code)
 }
 return <>
 {slot && createPortal(<div className="myPulse">
 <details><summary><History size={15}/> {t('الإعدادات والخصوصية','Settings & privacy')}</summary>
 <label><input type="checkbox" checked={pref.personal} onChange={e=>save(e.target.checked?{personal:true}:{personal:false,recent:[],counts:{},pins:[]})}/>
 {t('خصّص اختصاراتي واحفظ آخر ٥ ملفات على هذا الجهاز. الإلغاء يمسحها.','Personalize shortcuts and keep five recent files on this device. Disable to clear.')}</label>
 {pref.personal&&<><div className="pulseRow">{actions.map(k=><button type="button" className="btn" key={k} aria-pressed={pref.pins.includes(k)} disabled={!pref.pins.includes(k)&&pref.pins.length>=4} onClick={()=>save({pins:pref.pins.includes(k)?pref.pins.filter(x=>x!==k):[...pref.pins,k]})}><Star size={14} fill={pref.pins.includes(k)?'currentColor':'none'}/>{name(k)}</button>)}</div>
 <small>{t('ثبّت حتى ٤ اختصارات.','Pin up to four shortcuts.')}</small>
 {sanad&&<label><input type="checkbox" checked={pref.hints} onChange={e=>save({hints:e.target.checked})}/>{t('اقتراحات سَنَد الشخصية','Personal Sanad tips')}</label>}
 {recent.length>0&&<div className="pulseRow">{recent.map(m=><button key={m.id} className="btn" onClick={()=>open(m)}>{m.title}</button>)}</div>}</>}
 <label><input type="checkbox" checked={pref.send} onChange={e=>{choose(false);promptFor('');save({send:e.target.checked})}}/>{t('مشاركة عدّادات الاستخدام المجمّعة حسب المرحلة والوجبة والجهاز والملف والجلسات ووقت التفاعل بدون اسمك أو نصوصك.','Share aggregate counts by stage, period, device file, sessions and active time without names or text.')}</label>
 {pref.personal && sanad && pref.hints && <div className="pulseRow">
 {sanad&&pref.hints&&last&&next&&<button className="btn" onClick={()=>{dismiss();go(next,last.id)}}>{t('سَنَد يقترح · ','Sanad suggests · ')+name(next)}</button>}
 {sanad&&pref.hints&&unseen&&unseen!==next&&<button className="btn" onClick={()=>{dismiss();go(unseen)}}>{t('جرّب ','Try ')+name(unseen)}</button>}
 </div>}
 </details>
 {warn&&<small role="status">{t('تعذّر حفظ الإعدادات على الجهاز','Could not save settings on this device')}</small>}
 </div>, slot)}
 {tab === 'courses' && <div className="myPulse">
 {pref.personal&&shortcuts.length>0&&<div className="pulseRow">{shortcuts.map(k=><button className="btn" key={k} onClick={()=>go(k)}>{name(k)}</button>)}
</div>}
 {pref.send&&prompt&&!material&&!asking&&<div className="pulseRow">{t('استفدت من ','Was this useful? ')+name(prompt)}؟
 <button className="btn" onClick={()=>rate('up')}>{t('مفيدة','Useful')}</button><button className="btn" onClick={()=>rate('down')}>{t('تحتاج تحسين','Needs work')}</button>
 <button className="btn" aria-expanded={suggest} onClick={()=>choose(!suggest)}>{t('اقتراح','Suggest')}</button>
 {suggest&&<><button className="btn" onClick={()=>rate('simplify')}>{t('بسّط الخطوات','Simplify')}</button><button className="btn" onClick={()=>rate('speed')}>{t('سرّعها','Speed up')}</button><button className="btn" onClick={()=>rate('explain')}>{t('أضف شرح','Explain')}</button></>}<button className="btn" onClick={()=>rate('')}>{t('تخطّي','Skip')}</button></div>}
 {thanks&&<small role="status">{t('عاشت إيدك على التقييم','Thanks for rating')}</small>}
 </div>}
 </>
}
