import {useEffect,useRef,useState} from 'react';
import { CalendarDays, Search, Calculator, X } from 'lucide-react';
import type {Lang, Material, Subject, Announcement, PlatformSettings, UserProfile} from '../types';
import {readStudyData,saveStudyData,studyReviewFlag,studyFile,type StudyReviewFlag,type StudyWeek} from '../lib/study';
import {findTimetableSubject,timetableSubjectTitle} from '../lib/timetableSubjects';
import {readReadingProgress} from '../lib/readingProgress';
import {saveStudyPackFile} from '../lib/studyPack';
import {notesKey,readNotes} from './ReaderNotes';
import {StudentTools} from './StudentTools';
import {PersonalBackup} from './PersonalBackup';
import {StudyAgenda} from './StudyAgenda';
import {ReviewCards} from './ReviewCards';
import {LocalLibrary} from './LocalLibrary';
import {PageGuide} from './PageGuide';
import './desk.css';

const baghdad=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Baghdad',year:'numeric',month:'2-digit',day:'2-digit'});
function day(value:string|number){
  const d=new Date(value);
  return Number.isFinite(+d)?baghdad.format(d):'';
}
type Props={visible:boolean;lang:Lang;user:UserProfile;subjects:Subject[];materials:Material[];notices:Announcement[];settings:PlatformSettings;
  onOpen:(id:string,page?:number)=>void; onStudy:(stage:number,id:string)=>void;onSaved:(id:string)=>void};
type Tab='day'|'library'|'review'|'tools';
export function StudentDesk(props:Props){
  const {lang,user,visible}=props;
  const t=(a:string,b:string)=>lang==='ar'?a:b;
  const dialog=useRef<HTMLDialogElement>(null);
  const [tab,setTab]=useState<Tab>('day');
  const [active,setActive]=useState(false);
  const [packing,setPacking]=useState(false);
  const tabs={day:t('يومي','My day'),library:t('البحث والمفضلة','Search & favorites'),review:t('حقيبة الامتحان','Exam pack'),tools:t('أدوات الطالب','Student tools')};
  function show(next:Tab){
    setTab(next);setActive(true);dialog.current?.showModal();
  }
  useEffect(()=>{
    function shortcut(e:KeyboardEvent){
      if(!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='k'||document.querySelector('dialog[open], [aria-modal=true], .modal-overlay'))return;
      e.preventDefault();show('library');
    }
    window.addEventListener('keydown',shortcut);
    return ()=>window.removeEventListener('keydown',shortcut);
  },[]);
  return <>
    {visible&&<div className="desk-line">
      <button className="btn btn-primary" onClick={()=>show('day')}><CalendarDays size={16}/>{tabs.day}</button>
      <button className="btn" onClick={()=>show('library')}><Search size={16}/>{tabs.library}</button>
      <button className="btn" onClick={()=>show('review')}>{tabs.review}</button>
      <button className="btn" onClick={()=>show('tools')}><Calculator size={16}/>{tabs.tools}</button>
    </div>}
    <dialog className="desk" aria-label={tabs[tab]} ref={dialog} onClose={()=>setActive(false)}>
      <header className="desk-bar"><strong>{tabs[tab]}</strong><div className="desk-line"><PageGuide page="desk" lang={lang}/><button className="btn" aria-label={t('إغلاق','Close')} onClick={()=>dialog.current?.close()}><X size={16}/></button></div></header>
      <div className="desk-body">
        <div className="desk-line">{(Object.keys(tabs) as Tab[]).map(k=><button className="btn" key={k} aria-pressed={tab===k} onClick={()=>setTab(k)}>{tabs[k]}</button>)}</div>
        <div hidden={tab!=='tools'}><PersonalBackup lang={lang} user={user.id} files={props.materials}/><StudentTools lang={lang} admin={user.role==='admin'} files={props.materials}/></div>
        {(active||packing)&&<Workspace key={user.id} {...props} reviewTab={()=>setTab('review')} tab={tab} close={()=>dialog.current?.close()} packing={packing} busy={setPacking}/>}
      </div>
    </dialog>
  </>;
}
function Workspace({user,lang,settings,subjects,materials,notices,onOpen,onStudy,onSaved,tab,close,packing,busy,reviewTab}:Props & {tab:Tab;close:()=>void;packing:boolean;busy:(v:boolean)=>void;reviewTab:()=>void}){
  const t=(a:string,b:string)=>lang==='ar'?a:b;
  const today=day(Date.now());
  const base='enghub-study:'+user.id+':';
  const [stage,setStage]=useState(()=>readStudyData(base+'desk-stage',readStudyData(base+'stage',user.stage)));
  const [date,setDate]=useState(today);
  const [subject,setSubject]=useState('');
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState('all');
  const [result,setResult]=useState('');
  const [minutes,setMinutes]=useState(10);
  const [localOnly,setLocalOnly]=useState(()=>readStudyData(base+'local-only',false));
  const favKey=base+'favorites';
  const [fav,setFav]=useState(()=>readStudyData<string[]>(favKey,[]));
  const [failed,setFailed]=useState(false);
  if(tab==='tools')return null;
  const key=base+stage;
  const week=readStudyData<StudyWeek>(key+':week',{lessons:[],guides:[]});
  const sync=readStudyData<number>(key+':last-schedule-sync',0);
  const flags=readStudyData<Record<string,StudyReviewFlag>>(key+':review-list',{});
  const list=subjects.filter(s=>s.stage===stage);
  const name=(s:Subject)=>timetableSubjectTitle(s,lang);
  const byId=new Map(list.map(s=>[s.id,s]));
  const selected=tab==='review'?subject||list[0]?.id:tab==='library'?subject:'';
  const files=materials.filter(m=>byId.has(m.subjectId)&&(!selected||m.subjectId===selected)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const byFile=new Map(files.map(m=>[m.id,m]));
  const notes=(m:Material)=>Object.entries(readNotes(notesKey(user.id,m.id,m.fileUrl))).filter(([,n])=>!n.deleted);
  const search=query.trim().toLowerCase();
  const includes=(...parts:unknown[])=>parts.join(' ').toLowerCase().includes(search);
  const announcements=notices.filter(n=>n.stage===null||n.stage===stage);
  const exams=week.lessons.filter(l=>l.exam_date&&l.exam_date>=today&&(!selected||findTimetableSubject(l,list)?.id===selected)).sort((a,b)=>a.exam_date!.localeCompare(b.exam_date!));
  const matches=files.filter(m=>{
    if(tab==='day')return day(m.createdAt)===date;
    if(tab!=='library')return true;
    const s=byId.get(m.subjectId)!;
    if(filter==='fav'&&!fav.includes(m.id)||filter==='read'&&readReadingProgress(user.id,m.id)?.url!==m.fileUrl||filter==='notes'&&!notes(m).length)return false;
    return includes(m.title,m.description,s.nameAr,s.nameEn,s.code,...m.tags,m.aiSummary,...notes(m).map(([,n])=>n.text));
  });
  const mistakes=week.guides.filter(g=>byFile.has(g.material_id)&&studyReviewFlag(key,g,flags[g.id]).missed);
  const pack=files.filter(studyFile);
  function exportNotes(){
    const text=files.flatMap(m=>notes(m).map(([page,n])=>m.title+' · '+page+(n.star?' ★':'')+'\n'+n.text)).join('\n\n');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(['\uFEFF',text],{type:'text/plain;charset=utf-8'}));
    a.download='EngHub-notes-'+today+'.txt';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  const size=(kb:number)=>Number((kb/1024).toFixed(2))+' MB';
  const launch=(id:string,page?:number)=>{close();onOpen(id,page)};
  const study=(id:string)=>{close();onStudy(stage,id)};
  const none=<p>{t('ماكو نتائج ضمن هذا الاختيار.','No matching entries.')}</p>;
  async function download(){
    busy(true);
    let count=0,checked=0;
    for(const m of pack){
      try{if(await saveStudyPackFile(user.id,m)){onSaved(m.id);count++}}catch{/* report total below */}
      setResult(t('تم الحفظ','Saved')+' '+count+'/'+pack.length+' · '+t('تم الفحص','Checked')+' '+(++checked));
    }
    busy(false);
  }
  return <>
    <div className="desk-filters">
      <label>{t('المرحلة','Stage')}
      <select className="select" aria-label={t('المرحلة','Stage')} disabled={packing} value={stage} onChange={e=>{setStage(+e.target.value);saveStudyData(base+'desk-stage',+e.target.value);setSubject('');setResult('')}}>
        {[...new Set([...settings.activeStages,stage])].sort().map(n=><option key={n} value={n}>{t('المرحلة','Stage')} {n}</option>)}
      </select></label>
      {tab==='day'?<label>{t('التاريخ','Date')}<input className="input" type="date" value={date} onChange={e=>setDate(e.target.value||today)}/></label>:
        <label>{t('المادة','Subject')}<select className="select" aria-label={t('المادة','Subject')} disabled={packing} value={selected||''} onChange={e=>{setSubject(e.target.value);setResult('')}}>
          {tab==='library'&&<option value="">{t('كل المواد','All subjects')}</option>}
          {list.map(s=><option key={s.id} value={s.id}>{name(s)}</option>)}
        </select></label>}
    </div>
    {tab==='library'?<>
      <LocalLibrary key={key+subject+localOnly} user={user.id} lang={lang} files={files} open={launch} localOnly={localOnly}/>
      <div className="desk-line">
        <button className="btn" aria-pressed={localOnly} onClick={()=>{setLocalOnly(!localOnly);setFailed(!saveStudyData(base+'local-only',!localOnly))}}>{t('المقارنة دون إنترنت فقط','Compare offline only')}</button>
        <button className="btn" disabled={!files.some(m=>notes(m).length)} onClick={exportNotes}>{t('تصدير ملاحظات المواد المحددة','Export selected subject notes')}</button>
      </div>
      <input className="input desk-search" autoFocus type="search" placeholder={t('مادة، ملف، ملخص، ملاحظة أو تبليغ…','Subject, file, summary, note or notice…')} value={query} onChange={e=>setQuery(e.target.value)}/>
      <div className="desk-line">{Object.entries({all:t('الكل','All'),fav:t('المفضلة','Favorites'),read:t('سبق فتحها','Opened'),notes:t('ملاحظاتي','Notes')}).map(([k,v])=><button key={k} className="btn" aria-pressed={filter===k} onClick={()=>setFilter(k)}>{v}</button>)}</div>
    </>:<>
      <div className="desk-bar"><small>{sync?t('آخر تحديث للجدول','Schedule updated')+' · '+new Date(sync).toLocaleString(lang,{timeZone:'Asia/Baghdad'}):t('افتح مسار الدراسة لتحميل الجدول والأسئلة','Open Study plan to load classes and questions')}</small>
        <button className="btn" onClick={()=>study('')}>{t('مسار الدراسة','Study plan')}</button></div>
      {exams.slice(0,3).map(l=><div key={l.id} className="desk-summary">{findTimetableSubject(l,list)?name(findTimetableSubject(l,list)!):l.subject} · {l.exam_date} · {Math.round((Date.parse(l.exam_date!)-Date.parse(today))/86400000)} {t('يوم للامتحان','days until exam')}</div>)}
    </>}
    {tab==='day'&&<>
      <StudyAgenda key={key} base={key} lang={lang} date={date} subjects={list}/>
      {list.length>0&&<div className="desk-summary">
        <strong>{t('أولويات المراجعة','Review priorities')}</strong>
        {list.map(s=>{
          const exam=exams.find(e=>findTimetableSubject(e,list)?.id===s.id);
          const missed=mistakes.filter(g=>byFile.get(g.material_id)?.subjectId===s.id).length;
          const unread=files.filter(m=>m.subjectId===s.id&&readReadingProgress(user.id,m.id)?.url!==m.fileUrl).length;
          return {s,exam,missed,unread};
        }).filter(x=>x.exam||x.missed||x.unread).sort((a,b)=>(a.exam?.exam_date||'9999').localeCompare(b.exam?.exam_date||'9999')||b.missed-a.missed||b.unread-a.unread).slice(0,3).map(x=>
          <div key={x.s.id} className="desk-row"><b>{name(x.s)}</b>
            {x.exam&&<span>{x.exam.exam_date}</span>}
            <small>{t('مختلف عن المفتاح','Key mismatches')} {x.missed} · {t('لم يُفتح','Unopened')} {x.unread}</small>
            <button className="btn" onClick={()=>{setSubject(x.s.id);setResult('');reviewTab()}} disabled={packing}>{t('راجع','Review')}</button>
          </div>)}
      </div>}
      <h3>{t('حصص اليوم المختار حسب الجدول الحالي','Selected day · current timetable')}</h3>
      <div className="desk-line">{week.lessons.filter(l=>l.exam_date?l.exam_date===date:l.weekday===new Date(date).getUTCDay()&&(!settings.timetableDays?.length||settings.timetableDays.includes(l.weekday))).sort((a,b)=>a.starts_at.localeCompare(b.starts_at)).map(l=>{
        const s=findTimetableSubject(l,list);
        return <button key={l.id} className="btn" onClick={()=>study(l.id)}>{s?name(s):l.subject} · {l.starts_at.slice(0,5)} · {l.room}</button>
      })}</div>
      <div className="desk-summary">{t('آخر سبعة أيام · ملفات جديدة','Last seven days · new files')} <strong>{files.filter(m=>Date.parse(today)-Date.parse(day(m.createdAt))<7*86400000&&day(m.createdAt)<=today).length}</strong> · {t('أسئلة اختلفت عن المفتاح','Key mismatches')} <strong>{mistakes.length}</strong></div>
    </>}
    {(tab==='day'||(tab==='library'&&!selected&&filter==='all'&&search))&&<>
      <h3>{t('التبليغات السارية','Active notices')}</h3>
      {announcements.filter(n=>tab==='day'?day(n.createdAt)===date:includes(n.title,n.body)).map(n=><details key={n.id}><summary>{n.title}</summary><p style={{whiteSpace:'pre-wrap'}}>{n.body}</p></details>)}
    </>}
    {tab==='review'&&<>
      <ReviewCards key={key+selected} base={key+':recall:'+selected} lang={lang} guides={week.guides.filter(g=>byFile.has(g.material_id))}/>
      <h3>{t('دفتر أخطائي · راجع المفتاح فقد يكون خاطئاً','Mistakes · the key may be wrong')}</h3>
      {mistakes.length?mistakes.map((g,i)=><button className="btn" key={g.id} onClick={()=>study(g.lesson_id)}>{i+1} · {g.question.prompt.slice(0,55)||g.title}</button>):none}
      <div className="desk-summary"><strong>{t('شنو أدرس هسّه؟','What should I study?')}</strong>
        <div className="desk-line">{[5,10,20,60].map(n=><button className="btn" key={n} aria-pressed={minutes===n} onClick={()=>setMinutes(n)}>{n} {t('د','min')}</button>)}</div>
        <p>{t('خطة بالدقائق','Plan in minutes')} · {Math.ceil(minutes*.3)} {t('قراءة','read')} · {Math.floor(minutes*.5)} {t('حل واسترجاع','practice')} · {minutes-Math.ceil(minutes*.3)-Math.floor(minutes*.5)} {t('تصحيح','correct')}</p>
        {mistakes.length?<button className="btn" onClick={()=>study(mistakes[0].lesson_id)}>{t('راجع سؤالاً','Review a question')}</button>:files.length>0&&<button className="btn" onClick={()=>launch(files.find(m=>notes(m).some(([,n])=>n.star))?.id||files[0].id)}>{t('افتح ملفاً','Open a file')}</button>}
      </div>
      <button className="btn btn-primary" disabled={!pack.length||packing} onClick={()=>void download()}>{t('حفظ ملفات المادة أوفلاين','Save subject files offline')} · {pack.length} · {size(pack.reduce((s,m)=>s+m.fileSizeKb,0))}{pack.some(m=>!m.fileSizeKb)?t(' + أحجام مجهولة',' + unknown sizes'):''}</button>
      <p role="status">{result}</p>
    </>}
    <h3>{tab==='day'?t('ملفات أُضيفت بهذا اليوم','Files added that day'):t('الملفات','Files')} · {matches.length}</h3>
    {failed&&<p role="alert">{t('تعذّر حفظ التفضيلات','Could not save preferences')}</p>}
    {!matches.length&&none}
    {matches.map(m=>{
      const p=readReadingProgress(user.id,m.id);
      const star=fav.includes(m.id);
      return <div key={m.id}>
        <div className="desk-row"><button onClick={()=>launch(m.id)}><b>{m.title}</b><small>{name(byId.get(m.subjectId)!)} · {m.category==='assignment'?t('واجب · ','Assignment · '):''}{size(m.fileSizeKb)} {p?.url===m.fileUrl&&p.page?' · '+t('ص','p.')+p.page:''}</small></button>
          <button className="btn" aria-label={t('المفضلة','Favorite')+' '+m.title} aria-pressed={star} onClick={()=>{const next=star?fav.filter(id=>id!==m.id):[...fav,m.id];setFav(next);setFailed(!saveStudyData(favKey,next))}}>{star?'★':'☆'}</button></div>
        {notes(m).map(([page,n])=><button key={page} className="btn" style={{borderInlineStart:'4px solid '+(n.color||'var(--border)')}} onClick={()=>launch(m.id,+page)}>{n.star?'★ ':''}{t('ص','p.')}{page} {n.text.slice(0,65)}</button>)}
      </div>
    })}
  </>;
}
