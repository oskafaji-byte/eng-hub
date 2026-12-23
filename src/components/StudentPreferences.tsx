import {periodKey} from '../lib/period'
import {useEffect,useRef,useState} from 'react';
import type {Lang,Material} from '../types';
import {readStudyData,saveStudyData,studyFile} from '../lib/study';
import {changedStudyPackFiles,saveStudyPackFile} from '../lib/studyPack';

const destinations=['courses','study','offline','announcements','planning','chat'] as const;
type Place=typeof destinations[number];
type Props={lang:Lang;user:string;tab:string;go:(page:Place)=>void;files:Material[];saved:string[];onSave:(id:string)=>void};
export function StudentPreferences({lang,user,tab,go,files,saved,onSave}:Props){
  const t=(a:string,b:string)=>lang==='ar'?a:b;
  const base=periodKey('enghub-personal:')+user+':';
  const [previous]=useState(()=>readStudyData<string>(base+'last',''));
  const [mode,setMode]=useState('normal');
  const [quiet,setQuiet]=useState(()=>readStudyData(base+'quiet',false));
  const [contrast,setContrast]=useState(()=>readStudyData(base+'contrast',false));
  const [economy,setEconomy]=useState(()=>readStudyData(base+'economy',false));
  const [queue,setQueue]=useState<string[]>(()=>readStudyData(base+'queue',[]));
  const [running,setRunning]=useState(false);
  const [status,setStatus]=useState('');
  const [query,setQuery]=useState('');
  const [failures,setFailures]=useState<string[]>([]);
  const stop=useRef(false);
  const pageLabels={courses:t('المواد','Subjects'),study:t('مسار الدراسة','Study plan'),offline:t('المحفوظة','Offline'),announcements:t('التبليغات','Notices'),planning:t('الجدول','Timetable'),chat:t('الدردشة','Chat')};
  const previousPage=destinations.find(x=>x===previous&&x!==tab);
  const [updates,setUpdates]=useState(()=>changedStudyPackFiles(user,files,saved).map(x=>x.id));
  useEffect(()=>{
    if(destinations.some(x=>x===tab))saveStudyData(base+'last',tab);
  },[tab,base]);
  useEffect(()=>{
    const html=document.documentElement;
    html.classList.toggle('eng-quiet',quiet);
    html.classList.toggle('eng-contrast',contrast);
    html.classList.toggle('eng-focus',mode!=='normal');
    html.classList.toggle('eng-exam',mode==='exam');
    return ()=>html.classList.remove('eng-quiet','eng-contrast','eng-focus','eng-exam');
  },[mode,quiet,contrast]);
  const alive=useRef(true);
  useEffect(()=>{alive.current=true;return ()=>{stop.current=true;alive.current=false}},[]);
  useEffect(()=>{
    const changed=changedStudyPackFiles(user,files,saved).map(m=>m.id);
    if(changed.length)setUpdates(old=>[...new Set([...old,...changed])]);
  },[files,user,saved]);
  function updateQueue(ids:string[]){
    setQueue(ids);
    saveStudyData(base+'queue',ids);
  }
  const available=files.filter(studyFile);
  const jobs=available.filter(m=>queue.includes(m.id));
  const candidates=available.filter(m=>!queue.includes(m.id)&&m.title.toLowerCase().includes(query.trim().toLowerCase())).slice(0,12);
  async function download(){
    stop.current=false;
    setRunning(true);setFailures([]);
    let pending=jobs.map(m=>m.id),completed=0;
    for(const m of jobs){
      if(stop.current)break;
      setStatus(m.title+' · '+completed+'/'+jobs.length);
      let ok=false;
      try{ok=await saveStudyPackFile(user,m)}catch{/* keep failed files queued */}
      if(!alive.current)break;
      if(ok){
        onSave(m.id);
        pending=pending.filter(id=>id!==m.id);
        updateQueue(pending);
        setUpdates(old=>old.filter(id=>id!==m.id));
      }else setFailures(old=>[...old,m.id]);
      completed++;
    }
    setRunning(false);
    setStatus(t('المحفوظ','Saved')+' '+(jobs.length-pending.length)+' / '+jobs.length);
  }
  return <>
    {mode!=='normal'&&<div className="desk-line">
      <button className="btn btn-primary" onClick={()=>setMode('normal')}>{t('إنهاء التركيز','Exit focus')}</button>
      {(['courses','study','offline'] as const).map(k=><button key={k} className="btn" onClick={()=>go(k)}>{pageLabels[k]}</button>)}
    </div>}
    <details hidden={tab!=='courses'&&tab!=='offline'} className="desk-summary eng-options">
      <summary>{t('تخصيص الدراسة والتنزيلات','Study preferences & downloads')} {jobs.length>0&&' · '+jobs.length} {updates.length>0&&t(' · تغيّر ملف',' · File changed')}</summary>
      <div className="desk-line">
        {previousPage&&<button className="btn" onClick={()=>go(previousPage)}>{t('آخر صفحة','Last page')} · {pageLabels[previousPage]}</button>}
        <button className="btn" aria-pressed={mode==='focus'} onClick={()=>setMode('focus')}>{t('تركيز','Focus')}</button>
        <button className="btn" aria-pressed={mode==='exam'} onClick={()=>setMode('exam')}>{t('وضع الامتحان','Exam mode')}</button>
        <button className="btn" aria-pressed={quiet} onClick={()=>{saveStudyData(base+'quiet',!quiet);setQuiet(!quiet)}}>{t('تقليل الحركة','Reduce motion')}</button>
        <button className="btn" aria-pressed={contrast} onClick={()=>{saveStudyData(base+'contrast',!contrast);setContrast(!contrast)}}>{t('تباين أوضح','Higher contrast')}</button>
        <button className="btn" aria-pressed={economy} onClick={()=>{saveStudyData(base+'economy',!economy);setEconomy(!economy);window.dispatchEvent(new Event('enghub-economy'))}}>{t('إيقاف تحديث الملفات التلقائي','Pause automatic file updates')}</button>
      </div>
      <p>{t('تحديثات الملفات المحفوظة','Saved file changes')} · {files.filter(m=>updates.includes(m.id)).map(m=>m.title).join(' · ')||'—'}</p>
      <h3>{t('مركز التنزيلات','Download center')}</h3>
      <input type="search" data-sanad-field="search" className="input" value={query} placeholder={t('ابحث عن الملف لإضافته','Find a file to queue')} onChange={e=>setQuery(e.target.value)}/>
      {query.trim()&&candidates.map(m=><button className="btn" key={m.id} disabled={running} onClick={()=>updateQueue([...queue,m.id])}>+ {m.title} · {m.fileSizeKb||'?'} KB</button>)}
      {jobs.map(m=><div key={m.id} className="desk-row">{m.title} {failures.includes(m.id)&&t('· تعذّر الحفظ','· Failed')}<button className="btn" disabled={running} onClick={()=>updateQueue(queue.filter(id=>id!==m.id))}>{t('إزالة','Remove')}</button></div>)}
      <div className="desk-line"><button className="btn btn-primary" disabled={!jobs.length&&!running} onClick={()=>{if(running)stop.current=true;else void download()}}>
        {running?t('توقف بعد الملف الحالي','Stop after current file'):t('حفظ المتبقي أوفلاين','Save remaining offline')} · {(jobs.reduce((n,m)=>n+m.fileSizeKb,0)/1024).toFixed(1)} MB
      </button><span role="status">{status}</span></div>
    </details>
  </>;
}
