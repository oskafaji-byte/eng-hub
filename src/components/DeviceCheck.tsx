import {lazy,Suspense,useEffect,useRef,useState} from 'react'
import {MonitorCheck} from 'lucide-react'
import {loadPdfLibrary} from '../lib/pdfMetadata'
import {SanadFigure} from './SanadFigure'
import type {Lang} from '../types'

const Model=lazy(()=>import('./SanadModel').catch(()=>({default:SanadFigure})))

async function preview(signal:AbortSignal){
  const [pdf,res]=await Promise.all([loadPdfLibrary(),fetch('/sample-lecture.pdf',{signal})])
  if(!res.ok || signal.aborted) throw Error()
  const task=pdf.getDocument({data:await res.arrayBuffer()})
  const cancel=()=>{void task.destroy().catch(()=>{})}
  signal.addEventListener('abort',cancel,{once:true})
  try{
    const page=await (await task.promise).getPage(1)
    const viewport=page.getViewport({scale:0.35})
    const canvas=document.createElement('canvas')
    canvas.width=viewport.width
    canvas.height=viewport.height
    await page.render({canvas,viewport}).promise
  } finally {
    signal.removeEventListener('abort',cancel)
    if(!signal.aborted) await task.destroy()
  }
}

async function storage(){
  const id='device-check-'+Date.now()+'-'+Math.random()
  try{
    localStorage.setItem(id,'ok')
    if(localStorage.getItem(id)!=='ok') throw Error()
  } finally {localStorage.removeItem(id)}
  const cache=await caches.open(id)
  try{
    await cache.put('/device-check',new Response('ok'))
    if(await (await cache.match('/device-check'))?.text()!=='ok') throw Error()
  } finally {await caches.delete(id)}
}

export function DeviceCheck({lang}:{lang:Lang}){
  const t=(a:string,b:string)=>lang==='ar'?a:b
  const [run,start]=useState(0)
  const [rows,set]=useState<Record<string,string>>({})
  const [sound,heard]=useState('')
  const [errors,count]=useState(0)
  const audio=useRef<AudioContext|null>(null)
  useEffect(()=>{
    const error=()=>count(n=>n+1)
    window.addEventListener('error',error)
    window.addEventListener('unhandledrejection',error)
    return ()=>{
      window.removeEventListener('error',error)
      window.removeEventListener('unhandledrejection',error)
      void audio.current?.close().catch(()=>{})
    }
  },[])
  useEffect(()=>{
    if(!run)return
    const controller=new AbortController()
    const {signal}=controller
    let live=true
    const timer=setTimeout(()=>controller.abort(),15000)
    const test=async(key:string,fn:()=>Promise<string>,fail:string)=>{
      let result=fail
      try{
        result=await Promise.race([fn(),new Promise<never>((_,reject)=>signal.addEventListener('abort',()=>reject(Error()),{once:true}))])
      }catch{/* Show actionable hints only. */}
      if(live)set(prev=>({...prev,[key]:result}))
    }
    void Promise.all([
      test('network',async()=>{
        const time=performance.now()
        const res=await fetch('/device-check',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/octet-stream'},body:new Uint8Array(1024).fill(42),signal})
        if(!res.ok || await res.text()!=='ok') throw Error()
        return t('نجح إرسال ١ كيلوبايت خلال ','1 KiB round trip in ')+Math.round(performance.now()-time)+' ms'
      },t('راجع الإنترنت وأعد الفحص','Check connection and retry')),
      test('storage',async()=>{
        await storage()
        return navigator.serviceWorker?.controller?t('نجحت الكتابة والقراءة وخدمة الأوفلاين نشطة','Read/write OK, offline worker active'):t('نجح التخزين، أعد فتح التطبيق لتفعيل الأوفلاين','Storage OK, reopen to activate offline mode')
      },t('تحقق من المساحة والسماح بتخزين بيانات الموقع','Check free space and site storage access')),
      test('pdf',async()=>{await preview(signal);return t('عُرضت صفحة تجريبية بنجاح','Sample page rendered')},t('جرّب باتصال مستقر وحدّث المتصفح','Retry online and update your browser'))
    ]).finally(()=>clearTimeout(timer))
    return ()=>{live=false;clearTimeout(timer);controller.abort()}
  },[run,lang])
  async function beep(){
    try{
      const ctx=audio.current??new AudioContext()
      audio.current=ctx
      await Promise.race([ctx.resume(),new Promise<never>((_,reject)=>setTimeout(()=>reject(Error()),2500))])
      const osc=ctx.createOscillator(),gain=ctx.createGain()
      gain.gain.value=0.05
      gain.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.4)
      osc.connect(gain).connect(ctx.destination)
      osc.start()
      osc.stop(ctx.currentTime+0.4)
      heard(t('سمعت النغمة؟ إذا لا، راجع مستوى الصوت.','No tone? Check volume.'))
    }catch{heard(t('راجع إذن تشغيل الصوت','Check audio playback permission'))}
  }
  const busy=run>0&&Object.keys(rows).length<3
  const waiting=t('جاري الفحص…','Checking…')
  return <div style={{padding:'0.75rem',lineHeight:1.65}}>
    <button type="button" className="btn" disabled={busy} onClick={()=>{set({});start(n=>n+1)}}><MonitorCheck size={17}/>{busy?waiting:run?t('إعادة الفحص','Run again'):t('فحص جهازي','Check my device')}</button>
    {run>0&&<div aria-live="polite" style={{display:'grid',gap:8,marginTop:8}}>
      <small>{t('النتائج محلية. نفحص اتصالاً تجريبياً، مو صلاحيات رفع المحاضرات أو توفر كل الملفات أوفلاين.','Local results. The probe does not check lecture upload rights or availability of all offline files.')}</small>
      {[[t('الاتصال','Connection'),rows.network],[t('التخزين','Storage'),rows.storage],['PDF',rows.pdf],
      [t('الإشعارات','Notifications'),!('Notification' in window)||!('PushManager' in window)?t('جرّب التثبيت على الشاشة الرئيسية ومتصفحاً حديثاً','Try installing on Home Screen and updating the browser'):Notification.permission==='granted'?t('الإذن متاح، وصول الإشعار يحتاج تجربة','Allowed, delivery untested'):t('فعّل الإذن من إعدادات الموقع عند الحاجة','Enable in site settings if needed')],
      [t('أخطاء منذ فتح الدليل','Errors since opening guide'),String(errors)]].map(([key,value])=><div key={key} style={{borderBottom:'1px solid currentColor',paddingBlock:4}}><strong>{key}</strong> · {value??waiting}</div>)}
      <div><button className="btn" type="button" onClick={beep}>{t('جرّب الصوت','Test sound')}</button> {sound}</div>
      <div style={{display:'flex',alignItems:'center',gap:10}}>
        <span className="sanadPreview" style={{width:65,height:65,flexShrink:0,position:'relative'}}><Suspense fallback={<SanadFigure/>}><Model mood="win" pulse={run}/></Suspense></span>
        {matchMedia('(prefers-reduced-motion: reduce)').matches?t('تقليل الحركة مفعّل على جهازك','Reduced motion enabled'):t('شوف سَنَد يتحرّك؟ إذا يعلق، جرّب تحديث المتصفح.','Check Sanad’s motion. If frozen, try updating the browser.')}
      </div>
    </div>}
  </div>
}
