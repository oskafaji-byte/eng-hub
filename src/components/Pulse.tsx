import {operationScore,openingSpike} from '../lib/pulseHealth'
import {Capacity} from './Capacity'
import {useEffect,useState} from 'react'
import {Activity} from 'lucide-react'
import {supabase} from '../lib/supabase'
import {labels} from '../lib/pulse'
import './pulse.css'
type Row=[string,string,number]
export function Pulse({lang,storage,user}:{user:string;lang:string;storage:{totalMb:number;usedMb:string}}){
 const ar=lang==='ar', t=(a:string,b:string)=>ar?a:b
 const [open,set]=useState(false),[days,D]=useState(7),[scope,S]=useState('all'),[grade,G]=useState(0),[platform,P]=useState('all')
 const [recent,setRecent]=useState(false)
 const [rows,R]=useState<Row[]>([]),[status,B]=useState(''),[revision,refresh]=useState(0),[focus,F]=useState('')
 useEffect(()=>{
  if(!open||!supabase)return
  let live=true
  R([]);B('wait')
  void Promise.resolve(supabase.rpc('enghub_pulse_report',{days,scope,grade,platform:recent?'recent:'+platform:platform})).then(({data,error})=>{
   if(live){R(data||[]);B(error?'error':'')}
  }).catch(()=>{if(live)B('error')})
  return ()=>{live=false}
 },[open,days,scope,grade,platform,revision,recent])
 const group=(g:string)=>rows.filter(r=>r[0]===g)
 const map=(g:string)=>Object.fromEntries(group(g).map(r=>[r[1],+r[2]])) as Record<string,number>
 const a=map('metric'),b=map('previous'),n=(k:string)=>a[k]||0
 const name=(k:string)=>labels[k]?.[ar?0:1]??(ar?k.replace('morning','صباحي').replace('evening','مسائي'):k)
 const keys=Object.keys(labels).sort((x,y)=>n(y)-n(x))
 const total=keys.reduce((s,k)=>s+n(k),0)
 const previousTotal=keys.reduce((sum,k)=>sum+(b[k]||0),0)
 const score=operationScore(n('sync'),n('failed'),n('slow'))
 const percent=(x:number,y:number)=>y?Math.round(100*x/y)+'%':'—'
 const rate=(k:string,j:string)=>percent(n(k),n(k)+n(j))
 const notes:string[]=[]
 if(n('aiLimit'))notes.push(t('ظهرت استجابات 429. راجع حدود الطلبات في AI Studio.','HTTP 429 responses detected. Check AI Studio rate limits.'))
 if(n('miss')>=3&&n('miss')>n('hit')/2)notes.push(t('تتكرر عمليات بحث بدون نتائج. راجع أسماء المواد ومرادفاتها.','Frequent empty searches. Review course names and aliases.'))
 if(n('slow')>=3)notes.push(t('تكررت عمليات تتجاوز ٣ ثوانٍ. راجع المزامنة.','Repeated operations over 3 seconds. Review sync.'))
 if(group('errors').length)notes.push(t('ابدأ بفحص أخطاء الأجهزة على ','Check failures first on ')+group('errors')[0][1])
 for(const k of keys){
  if(n('simplify_'+k)>=3)notes.push(name(k)+t(' • طلب الطلاب تبسيط الخطوات.',' • Students requested fewer steps.'))
  if(n('down_'+k)>=3&&n('down_'+k)>n('up_'+k))notes.push(name(k)+t(' • راجع خطوات الاستخدام لكثرة التقييمات السلبية.',' • Review the workflow after negative feedback.'))
  if(n(k)>=12&&n('quick_'+k)>n(k)*.5)notes.push(name(k)+t(' • انتقال سريع متكرر. تأكد من وضوح الخطوة التالية.',' • Frequent quick switches. Check the next step.'))
  if(b[k]>=10&&n(k)<.65*b[k])notes.push(name(k)+t(' • تراجع الاستخدام. قارن الفترتين قبل تعديل الواجهة.',' • Usage declined. Compare periods before redesigning.'))
 }
 const bars=(g:string,title:string)=>{
  const data=group(g),max=data[0]?.[2]||1
  if(!data.length)return null
  if(g==='date')data.sort((x,y)=>x[1].localeCompare(y[1]))
  return <section><strong>{title}</strong>{data.map(([,k,v],i)=><div className="pulseLine" key={k+i}><span dir="auto">{name(k)}{g==='hour'?':00':''}</span><meter min={0} max={max} value={v}/><b>{v}</b></div>)}</section>
 }
 const feedback=(k:string)=>n('speed_'+k)+n('simplify_'+k)+n('explain_'+k)+n('up_'+k)+n('down_'+k)
 const picked=focus||keys.find(k=>n(k)||feedback(k))||keys[0]
 const categories=[['Load',t('تحميل الصفحة','Page load')],['Sync',t('المزامنة','Sync')],['File',t('الملفات','Files')],['Notice',t('التبليغات','Notices')],['Settings',t('الإعدادات','Settings')]]
 .map(([code,title])=>{const op='op'+code;return {title,count:n(op+'Count'),slow:n(op+'Slow'),failed:n(op+'Fail'),avg:Math.round(n(op+'Ms')/(n(op+'Count')||1))}})
 .filter(row=>row.count).sort((x,y)=>y.slow-x.slow||y.avg-x.avg)
 const stats=[
 [t('متصفحات نشطة · مجموع يومي','Active browser-days'),n('browserDay')||'—'],
 [t('بدايات الجلسات','Session starts'),n('sessionStart')||'—'],
 [t('وقت التفاعل · دقيقة','Active minutes'),n('activeSec')?(n('activeSec')/60).toFixed(1):'—'],
 [t('الفتحات','Opens'),total],[t('ملفات أُنجزت','Completion marks'),n('done')],[t('بحث وجد ملفات','Search matches'),rate('hit','miss')],
 [t('إكمال الجولات المحسومة','Resolved rounds completed'),rate('finishedQuiz','expiredQuiz')],
 [t('إجابات مقبولة','Accepted answers'),n('finishedQuiz')],[t('انتهت بلا إجابة','Expired unanswered'),n('expiredQuiz')],
 [t('الملخّص أفادني','Useful summaries'),rate('summaryYes','summaryNo')],
 [t('نعم / لا للملخّص','Summary yes / no'),n('summaryYes')+' / '+n('summaryNo')],
 [t('تنزيلات للمخزن المحلي','Downloads to local cache'),n('download')],[t('ملف مفقود','Missing files'),n('missingFile')],[t('فشل تنزيل','Download failed'),n('downloadFail')],[t('انقطاع الاتصال','Offline failures'),n('offlineFail')],[t('امتلاء الجهاز','Storage quota'),n('quotaFail')],
 [t('تصويت / انضمام','Votes / joins'),n('voted')+' / '+n('joined')],[t('دقة التمارين','Practice accuracy'),rate('win','retry')],
 [t('تصحيح بعد خطأ','Corrected retries'),rate('recovered','repeated')],[t('إجابات مفيدة','Helpful selections'),n('helpful')],
 [t('نسخ ملخص','Summary copies'),n('summaryCopy')],[t('حفظ أوفلاين','Offline saves'),n('saved')],[t('فشل حفظ','Save failures'),n('saveFail')],
 [t('خطأ تحميل','Load errors'),n('loadFail')+n('broken')],[t('أخطاء عمليات','Operation errors'),n('failed')],
 [t('جاهزية الصفحة • ms','Page start • ms'),n('page')?Math.round(n('pageMs')/n('page')):'—'],
 [t('متوسط العملية • ms','Mean operation • ms'),n('sync')?Math.round(n('ms')/n('sync')):'—'],
 [t('مساحة الملفات المقدّرة الآن','Est. file storage now'),percent(Number(storage.usedMb),storage.totalMb)]]
 return <details className="card pulse" onToggle={e=>set(e.currentTarget.open)}>
 <summary><Activity size={17}/> {t('نبض المنصة','Platform pulse')}</summary>
 {open&&<><p>{t("الفتحات مرات استخدام وليست عدد طلبة. قارن حسب إصدار النشر، فالبيانات القديمة قد تشمل إعادة تحميل الصفحة. تصنيف الجهاز تقديري.","Opens count uses, not students. Compare by build. Older data may include reloads. Device categories are estimates.")}</p><label><input type="checkbox" checked={recent} onChange={e=>setRecent(e.target.checked)}/>{t('القياسات الجديدة فقط','New measurements only')}</label><div className="pulseFilters">
 {[[days,D,[1,7,30],[t('اليوم','Today'),t('٧ أيام','7 days'),t('٣٠ يوم','30 days')],t('الفترة','Range')],
 [scope,S,['all','morning','evening'],[t('الوجبتان','Both periods'),name('morning'),name('evening')],t('الدراسة','Period')],
 [grade,G,[0,1,2,3,4,5,6],[t('كل المراحل','All stages')],t('المرحلة','Stage')],
 [platform,P,['all','iOS','Android','Windows','Other'],[t('كل الأجهزة','All devices')],t('الجهاز','Device')]].map(([value,change,opts,text,label]:any)=><select key={label} aria-label={label} className="select" value={value} onChange={e=>change(typeof value==='number'?+e.target.value:e.target.value)}>{opts.map((v:string,i:number)=><option key={v} value={v}>{text[i]??v}</option>)}</select>)}
 <button className="btn" onClick={()=>refresh(revision+1)}>{t('تحديث','Refresh')}</button></div>
 <small>{t('نشاط الطلاب المجمّع بتوقيت كربلاء. المرحلة حسب الملف أو اختيار المواد أو المرحلة الافتراضية. الأرقام فتحات تقريبية وقد تتكرر. اليوم غير مكتمل.','Aggregated student activity in Karbala time. Stage follows file, course selection or default. Events can repeat. Today is partial.')}</small>
 {!status&&group('capacity').length>0&&<Capacity user={user} ar={ar} capacity={map('capacity')} metrics={a}/>}
 {status||!group('metric').length?<p role="status">{status==='error'?t('تعذّر تحميل التقرير.','Report unavailable.'):status?t('جارٍ التحميل…','Loading…'):t('ماكو بيانات لهالاختيار بعد.','No data for this selection yet.')}</p>:<>
 {openingSpike(total,previousTotal)&&<p role="status"><strong>{t('تضاعفت الفتحات على الأقل','Opens at least doubled')}</strong> · {t('الحالية','Current')} {total} · {t('السابقة','Previous')} {previousTotal}. {t('قارن الإصدارات وساعات النشاط. الزيادة لا تعني زيادة عدد الطلبة.','Compare builds and active hours. More opens may not mean more students.')}</p>}
 <details>
 <summary>{t('أداء العمليات','Operation performance')} · {score===null?t('بيانات غير كافية أو غير متسقة','Insufficient or inconsistent data'):<b dir="ltr">{score}/100</b>}</summary>
 <p>{t('العمليات المرصودة','Tracked operations')} {n('sync')} · {t('فشلت','Failed')} {n('failed')} · {t('تجاوزت ٣ ثوانٍ','Over 3 seconds')} {n('slow')}</p>
 <small>{t('بعد ٢٠ عملية نحسب ٧٠ نقطة لنسبة النجاح و٣٠ لنسبة العمليات التي لم تتجاوز ٣ ثوانٍ. قد تكون العملية بطيئة وفاشلة معاً. المؤشر يخص العمليات المرصودة فقط.','From 20 operations, success rate contributes 70 points and the share taking at most 3 seconds contributes 30. A failed operation may also be slow. Only tracked operations count.')}</small>
 </details>
 <details><summary>{t('وقت التفاعل وتفاصيل البطء','Active time and slow operations')}</summary>
 <p>{t('المتصفح يُحسب مرة يومياً بتوقيت العراق لكل مرحلة ووجبة. تتكرر الأجهزة والأيام، فلا يمثّل المجموع طلاباً فريدين. تبدأ جلسة بعد ٣٠ دقيقة خمول. وقت التفاعل تقديري أثناء التركيز ويتوقف بعد دقيقة بلا تفاعل. الشرطة تعني غياب قياسات.','Browser counts add across Iraq days, stages and shifts, not unique students. Sessions restart after 30 idle minutes. Estimated active time counts focused use until one idle minute. A dash means no measurements.')}</p>
 {categories.length?categories.map(row=><p key={row.title}><strong>{row.title}</strong> · {row.count} {t('عملية','operations')} · {row.avg} ms · {t('أبطأ من ٣ ثوانٍ','Over 3s')} {row.slow} · {t('فشل','Failed')} {row.failed}</p>):<p>{t('بانتظار قياسات من النسخة الجديدة','Waiting for new measurements')}</p>}</details>
 <div className="pulseStats">{stats.map(([k,v])=><div key={k}>{k}<b dir="ltr">{v}</b></div>)}</div>
 <small>{t('الإكمال = إجابات مقبولة من الجولات المرصودة حتى الإجابة أو انتهاء الوقت. لا تشمل من غادر قبل حسم الجولة. فائدة الملخّص حسب تقييمات نعم ولا فقط.','Completion uses observed answers and expiries only. Early exits are excluded. Summary usefulness is based on yes/no feedback.')}</small>
 <h3>{t('أولويات التطوير','Development priorities')}</h3>
 {notes.length?notes.slice(0,5).map(x=><p key={x}>{x}</p>):<p>{total>=20?t('الأكثر فتحاً • ','Most opened • ')+name(keys[0]):t('نحتاج استخدام أكثر قبل التوصية.','More activity needed for recommendations.')}</p>}
 <div className="pulseGrid"><section><strong>{t('اختر ميزة للتفاصيل','Select a feature')}</strong>
 {keys.filter(k=>n(k)||b[k]||feedback(k)).map(k=><button className="pulseLine" key={k} aria-pressed={k===picked} onClick={()=>F(k)}><span>{name(k)}</span><meter max={Math.max(1,n(keys[0]))} value={n(k)}/><b>{n(k)}</b></button>)}</section>
 <section><strong>{name(picked)}</strong>
 <div className="pulseRing" style={{background:'conic-gradient(#5146df '+percent(n(picked),total)+',var(--border) 0)'}}><b>{percent(n(picked),total)}</b></div>
 <p>{t('حصة من الفتحات','Share of opens')}</p>
 <p>{t('الحالية / السابقة','Current / previous')} <b dir="ltr">{n(picked)} / {b[picked]??'—'}</b></p>
 <p>{t('انتقال خلال ٤ ثوانٍ','Switch within 4s')} · {n('quick_'+picked)}</p>
 <p>{t('اقتراحات • تبسيط / تسريع / شرح','Suggestions • simplify / faster / explain')} <b dir="ltr">{n('simplify_'+picked)} / {n('speed_'+picked)} / {n('explain_'+picked)}</b></p>
 <p>👍 {n('up_'+picked)}　👎 {n('down_'+picked)}</p>
 <small>{t('الانتقال السريع مؤشر للمراجعة فقط. الشرطة تعني غياب البيانات.','Quick switches are only a signal. A dash means missing data.')}</small></section>
 {bars('date',t('النشاط اليومي','Daily opens'))}{bars('hour',t('ساعات النشاط','Hours'))}{bars('stage',t('المراحل','Stages'))}{bars('period',t('الوجبات','Periods'))}{bars('device',t('الأجهزة','Devices'))}{bars('errors',t('الأخطاء حسب الجهاز','Errors by device'))}{bars('subject',t('المواد الأكثر فتحاً','Top subjects'))}{bars('lecture',t('الملفات الأكثر فتحاً','Top files'))}{bars('release',t('الفتحات حسب إصدار النشر','Opens by deployment'))}
 </div></>}
 </>}
 </details>
}