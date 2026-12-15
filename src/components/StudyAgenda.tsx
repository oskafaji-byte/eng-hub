import {useState} from 'react';
import type {Lang,Subject} from '../types';
import {readStudyData,saveStudyData} from '../lib/study';
import {examCalendarFile} from '../lib/examCalendar';
import {timetableSubjectTitle} from '../lib/timetableSubjects';

type Task={id:string;title:string;date:string;start:string;end:string;done:boolean;deleted?:boolean};
export function StudyAgenda({base,lang,date,subjects}:{base:string;lang:Lang;date:string;subjects:Subject[]}){
  const t=(a:string,b:string)=>lang==='ar'?a:b;
  const key=base+':agenda';
  const [tasks,setTasks]=useState(()=>readStudyData<Task[]>(key,[]));
  const [msg,setMsg]=useState('');
  const [editing,setEditing]=useState<Task>();
  const [trash,setTrash]=useState(false);
  const list=tasks.filter(x=>trash?x.deleted:!x.deleted&&x.date===date).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
  function save(task:Task){
    const next=[...tasks.filter(x=>x.id!==task.id),task];
    if(!saveStudyData(key,next)){setMsg(t('تعذّر الحفظ','Save failed'));return}
    setMsg('');setTasks(next);setEditing(undefined);
  }
  function calendar(task:Task){
    const blob=examCalendarFile({id:task.id,subject:task.title,exam_date:task.date,starts_at:task.start,ends_at:task.end,room:''},task.title);
    if(!blob)return;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='study-'+task.date+'.ics';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  const start=Date.parse(date)-6*86400000;
  const week=tasks.filter(x=>!x.deleted&&Date.parse(x.date)>=start&&x.date<=date);
  return <details className="desk-summary">
    <summary>{t('جلساتي وواجباتي','Sessions & tasks')} · {list.length}</summary>
    <p>{t('حصاد ٧ أيام حتى التاريخ المختار · منجز','Seven days ending on selected date · completed')} {week.filter(x=>x.done).length}/{week.length}</p>
    <div className="desk-line">
      <button className="btn" onClick={()=>{setEditing({id:crypto.randomUUID(),title:'',date,start:'16:00',end:'17:00',done:false});setTrash(false)}}>+ {t('جلسة أو واجب','Session or task')}</button>
      <button className="btn" aria-pressed={trash} onClick={()=>{setTrash(!trash);setEditing(undefined)}}>{t('السلة','Trash')}</button>
    </div>
    {editing&&<form onSubmit={e=>{
      e.preventDefault();
      if(!editing.title.trim()||editing.start>=editing.end){setMsg(t('اكتب العنوان وحدد نهاية بعد البداية','Enter a title and an end time after the start'));return}
      save({...editing,title:editing.title.trim()});
    }}>
      <input className="input" list="desk-subjects" placeholder={t('عنوان الجلسة أو الواجب','Session or task title')} required maxLength={120} value={editing.title} onChange={e=>setEditing({...editing,title:e.target.value})}/>
      <datalist id="desk-subjects">{subjects.map(s=><option key={s.id} value={timetableSubjectTitle(s,lang)}/>)}</datalist>
      <div className="desk-line">{(['date','start','end'] as const).map((field,i)=><label key={field}>{[t('التاريخ','Date'),t('من · كربلاء المقدسة','From · Karbala'),t('إلى','To')][i]}<input required className="input" type={i?'time':'date'} value={editing[field]} onChange={e=>setEditing({...editing,[field]:e.target.value})}/></label>)}</div>
      <button className="btn btn-primary">{t('حفظ','Save')}</button>
      <button type="button" className="btn" onClick={()=>setEditing(undefined)}>{t('إلغاء','Cancel')}</button>
    </form>}
    <p role="status">{msg}</p>
    {list.map(x=><div key={x.id} className="desk-row">
      <bdi>{x.title}</bdi> <small dir="ltr">{x.date} · {x.start} – {x.end}</small>
      {trash?<button className="btn" onClick={()=>save({...x,deleted:false})}>{t('استرجاع','Restore')}</button>:<>
        <button className="btn" aria-pressed={x.done} onClick={()=>save({...x,done:!x.done})}>{x.done?t('تم ✓','Done ✓'):t('حدّد كمنجز','Mark done')}</button>
        <button className="btn" onClick={()=>setEditing(x)}>{t('تعديل','Edit')}</button>
        <button className="btn" onClick={()=>calendar(x)}>{t('تقويم','Calendar')}</button>
        <button className="btn" onClick={async()=>{
          const text=x.title+' · '+x.date+' · '+x.start+' – '+x.end+t(' بتوقيت كربلاء المقدسة',' Karbala time');
          try{await navigator.clipboard.writeText(text);setMsg(t('انسخنا الموعد. الصقه في الدردشة لدعوة زملائك.','Copied. Paste in chat to invite classmates.'))}catch{setMsg(text)}
        }}>{t('نسخ الدعوة','Copy invitation')}</button>
        <button className="btn" onClick={()=>save({...x,deleted:true})}>{t('للسلة','Trash')}</button>
      </>}
    </div>)}
  </details>
}
