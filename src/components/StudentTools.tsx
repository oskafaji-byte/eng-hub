import {periodKey} from '../lib/period'
import {Engineering} from './Engineering'
import {tone} from '../lib/studySound'
import {readStudyData,saveStudyData} from '../lib/study'
import {useEffect,useState} from 'react';
import type { Lang,Material } from '../types';

export function StudentTools({request,lang,admin,files,user}:{request?:{minutes:number};user:string;lang:Lang;admin:boolean;files:Material[]}) {
  const [term,setTerm]=useState('');
  const [backlog,setBacklog]=useState(['','','']);
  const [usage,setUsage]=useState('');
  const terms=['Electrocardiogram · تخطيط القلب · ECG','Electrode · قطب كهربائي','Transducer · محوّل طاقة','Impedance · الممانعة · Ω','Sampling rate · معدل أخذ العينات · Hz','Biosensor · مستشعر حيوي','Amplifier · مضخم','Oxygen saturation · تشبع الأكسجين','Force · القوة · F = ma','Pressure · الضغط · P = F/A','Density · الكثافة · ρ = m/V','Stress · الإجهاد','Strain · الانفعال','Torque · عزم الدوران','Momentum · الزخم · p = mv','Acceleration · التسارع','Velocity · السرعة المتجهة','Voltage · فرق الجهد','Current · التيار الكهربائي','Resistance · المقاومة','Capacitance · السعة الكهربائية','Inductance · المحاثة','Frequency · التردد · f = 1/T','Power · القدرة','Derivative · المشتقة','Integral · التكامل','Differential equation · معادلة تفاضلية','Viscosity · اللزوجة','Thermal conductivity · الموصلية الحرارية'];
  const t=(a:string,b:string)=>lang==='ar'?a:b;
  const [rows,setRows]=useState([['','']]);
  const [grade,setGrade]=useState(['','','']);
  const [hours,setHours]=useState(['','']);
  const [unit,setUnit]=useState(0);
  const [amount,setAmount]=useState('');
  const [start,setStart]=useState(0)
  const [end,setEnd]=useState(0)
  useEffect(()=>{
    if(!start)return
    const id=window.setInterval(()=>{
      const ts=Date.now()
      if(ts-start<60000)return
      const key=periodKey('enghub-study:')+user+':focus-minutes'
      const log=readStudyData<number[]>(key,[]).filter(n=>ts-n<14*86400000)
      for(let n=start+60000;n<=Math.min(ts,end);n+=60000)log.push(n)
      saveStudyData(key,log)
      if(ts>=end){setStart(0);tone('finish')}else setStart(log.at(-1)||start)
    },1000)
    return ()=>clearInterval(id)
  },[start,end])
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
   if(!request)return
   const ts=Date.now()
   if(end<=ts){setStart(ts);setNow(ts);setEnd(ts+request.minutes*60000);tone()}
   document.getElementById('focusTimer')?.scrollIntoView({block:'center'})
  },[request])
  const seconds=Math.max(0,Math.ceil((end-now)/1000));
  const units:[string,number,number][]=[['mmHg → kPa',.133322387,0],['mV → V',.001,0],['µF → F',.000001,0],['bpm → Hz',1/60,0],['mL/min → L/h',.06,0],['km → m',1000,0],['m → ft',1/0.3048,0],['kg → lb',1/0.45359237,0],['bar → Pa',100000,0],['MPa → psi',145.037738,0],['kWh → J',3600000,0],['°C → °F',1.8,32],['°F → °C',5/9,-32*5/9],['rad → °',180/Math.PI,0]];
  useEffect(()=>{
    if(!end||now>=end) return;
    const timer=setInterval(()=>setNow(Date.now()),500);
    return ()=>clearInterval(timer);
  },[end,now>=end]);
  const field=(label:string,value:string,set:(v:string)=>void)=><label key={label}>{label}<input className="input" type="number" step="any" value={value} onChange={e=>set(e.target.value)}/></label>;
  const valid=(a:string[])=>a.every(v=>v!==''&&+v>=0&&Number.isFinite(+v));
  const weights=rows.reduce((s,r)=>s+Number(r[1]),0);
  const [earned,target,left]=grade.map(Number);
  const fmt=(n:number)=>Number.isFinite(n)?n.toLocaleString(lang,{maximumFractionDigits:5}):'—';
  return <>
    <Engineering lang={lang} user={user}/>
    <details className="desk-summary"><summary>{t('قاموس هندسي وطبي','Engineering & medical glossary')}</summary>
      <input className="input" placeholder={t('مصطلح عربي أو إنكليزي','Arabic or English term')} value={term} onChange={e=>setTerm(e.target.value)}/>
      {terms.filter(v=>v.toLowerCase().includes(term.trim().toLowerCase())).map(v=><p key={v} dir="ltr">{v}</p>)}
    </details>
    {admin&&<details className="desk-summary"><summary>{t('إدارة التخزين · تقديرات','Storage overview · estimates')}</summary>
      <p>{t('إجمالي أحجام الملفات المسجلة','Sum of listed file sizes')} · {fmt(files.reduce((n,m)=>n+m.fileSizeKb,0)/1024)} MB</p>
      <button className="btn" onClick={async()=>{try{
        const {usage,quota}=await navigator.storage.estimate();
        setUsage(fmt((usage||0)/1048576)+' / '+fmt((quota||0)/1048576)+' MB');
      }catch{setUsage('—')}}}>{t('استخدام هذا المتصفح','Browser usage')}</button> {usage}
      <h3>{t('ملفات تشترك بالرابط نفسه','Files sharing a URL')}</h3>
      {files.filter((m,i)=>m.fileUrl&&files.findIndex(f=>f.fileUrl===m.fileUrl)!==i).map(m=><p key={m.id}>{m.title} · {files.find(f=>f.fileUrl===m.fileUrl)?.title}</p>)}
    </details>}
    <details className="desk-summary"><summary>{t('حاسبة التراكم','Backlog calculator')}</summary>
      <div className="desk-line">{[t('عدد المحاضرات','Lectures'),t('دقائق لكل محاضرة','Minutes each'),t('دقائق يومياً','Minutes per day')].map((l,i)=>field(l,backlog[i],v=>setBacklog(backlog.map((x,j)=>i===j?v:x))))}</div>
      {valid(backlog)&&Number.isInteger(+backlog[0])&&+backlog[1]>0&&+backlog[2]>0&&<p>{fmt(+backlog[0]*+backlog[1]/60)} {t('ساعة','hours')} · {Math.ceil(+backlog[0]*+backlog[1]/+backlog[2])} {t('يوم','days')}</p>}
    </details>
    <h3 id="focusTimer">{t('مؤقت التركيز','Focus timer')}</h3>
    <div className="desk-line">{[5,10,20,25,60].map(n=><button key={n} className="btn" onClick={()=>{const ts=Date.now();setStart(ts);setNow(ts);setEnd(ts+60000*n);tone()}}>{n} {t('د','min')}</button>)}
    {!!end && <><strong dir="ltr">{seconds?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):t('انتهى الوقت','Time up')}</strong><button className="btn" onClick={()=>{setStart(0);setEnd(0)}}>{t('إيقاف','Stop')}</button></>}</div>
    <details className="desk-summary"><summary>{t('المعدل والنجاح والغياب','Grades, pass target & absence')}</summary>
    <h3>{t('المعدل الموزون · فصلي أو تراكمي','Weighted average · term or cumulative')}</h3>
    {rows.map((r,i)=><div className="desk-line" key={i}>{[t('الدرجة أو المعدل','Grade or average'),t('الوحدات','Credits')].map((label,j)=>field(label,r[j],v=>setRows(rows.map((a,k)=>i===k?a.map((x,l)=>l===j?v:x):a))))}
    {rows.length>1&&<button className="btn" onClick={()=>setRows(rows.filter((_,k)=>k!==i))}>{t('حذف','Remove')}</button>}</div>)}
    <button className="btn" onClick={()=>setRows([...rows,['','']])}>+ {t('مادة أو فصل','Course or term')}</button> <strong>{rows.every(r=>valid(r)&&+r[1]>0)?fmt(rows.reduce((s,r)=>s+(+r[0])*(+r[1]),0)/weights):'—'}</strong>
    <h3>{t('المطلوب للنجاح بالنقاط','Points needed to pass')}</h3>
    <div className="desk-line">{[t('المكتسب','Earned'),t('هدف النجاح','Target'),t('المتاح المتبقي','Available')].map((l,i)=>field(l,grade[i],v=>setGrade(grade.map((x,j)=>j===i?v:x))))}
    <strong>{valid(grade)?target-earned>left?t('يتجاوز المتاح','Out of reach'):fmt(Math.max(0,target-earned)):'—'}</strong></div>
    <h3>{t('نسبة الغياب','Absence rate')}</h3>
    <div className="desk-line">{[t('ساعات الغياب','Missed hours'),t('إجمالي الساعات','Total hours')].map((l,i)=>field(l,hours[i],v=>setHours(hours.map((x,j)=>j===i?v:x))))}
    <strong>{valid(hours)&&+hours[1]>0&&+hours[0]<=+hours[1]?fmt(+hours[0]*100/+hours[1])+'%':'—'}</strong></div>
    </details>
    <details className="desk-summary"><summary>{t('تحويل الوحدات','Unit conversion')}</summary>
    <div className="desk-line">{field(t('القيمة','Value'),amount,setAmount)}<select className="select" dir="ltr" aria-label={t('الوحدات','Units')} value={unit} onChange={e=>setUnit(+e.target.value)}>{units.map(([name],i)=><option key={name} value={i}>{name}</option>)}</select>
    <strong dir="ltr">{amount!==''?Number((+amount*units[unit][1]+units[unit][2]).toPrecision(8)).toLocaleString(lang,{maximumSignificantDigits:8}):'—'}</strong></div>
    </details>
    <p>{t('النتائج تقديرية حسب مدخلاتك. راجع ضوابط قسمك.','Estimates based on your inputs. Check department rules.')}</p>
  </>;
}
