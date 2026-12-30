import {hit as pulseHit} from '../lib/pulse'
import {DiscussionSearch} from './DiscussionSearch';
import {reactSanad} from './SanadCompanion'
import {periodKey} from '../lib/period'
import {CatchUp,Commute} from './StudyCompanion'
import {tone} from '../lib/studySound'
import {dayPlan,readiness} from '../lib/dayPlan'
import {Clips} from './Clips'
import { karbalaZone, karbalaDay as day } from '../lib/karbalaTime';
import {useEffect,useRef,useState} from 'react';
import { CalendarDays, Search, Calculator, X } from 'lucide-react';
import type {Lang, Material, Subject, Announcement, PlatformSettings, UserProfile} from '../types';
import {readStudyChoice,studyPracticeKeys,readStudyData,saveStudyData,studyReviewFlag,studyFile,type StudyReviewFlag,type StudyWeek} from '../lib/study';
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


type Props={barRef?:(node:HTMLDivElement|null)=>void;simple?:boolean;go?:(tab:"courses"|"announcements")=>void;visible:boolean;lang:Lang;user:UserProfile;subjects:Subject[];materials:Material[];notices:Announcement[];settings:PlatformSettings;
  onOpen:(id:string,page?:number)=>void; onStudy:(stage:number,id:string)=>void;onSaved:(id:string)=>void};
type Tab='day'|'library'|'review'|'tools';
export function StudentDesk(props:Props){
  const {lang,user,visible}=props;
  const t=(a:string,b:string)=>lang==='ar'?a:b;
  const dialog=useRef<HTMLDialogElement>(null);
  const [requested,requestSubject]=useState<Subject>()
  const [tab,setTab]=useState<Tab>('day');
  const [timerRequest,timer]=useState<{minutes:number}>()
  useEffect(()=>{
    const open=(e:Event)=>{
      const {target,n,section}=(e as CustomEvent).detail;
      requestSubject(e instanceof CustomEvent?e.detail.subject:undefined);show(target);
      if(['catchup','cards','mistakes'].includes(section))requestAnimationFrame(()=>{
        const el=dialog.current?.querySelector<HTMLElement>('[data-'+section+']');
        if(el instanceof HTMLDetailsElement)el.open=true;
        el?.scrollIntoView({block:'nearest'});
      });
      if(n)timer({minutes:n});
    }
    window.addEventListener('sanad-desk',open)
    return ()=>window.removeEventListener('sanad-desk',open)
  },[])
  const [active,setActive]=useState(false);
  const [packing,setPacking]=useState(false);
  const tabs={day:t('يومي','My day'),library:t('البحث والمفضلة','Search & favorites'),review:t('حقيبة الامتحان','Exam pack'),tools:t('أدوات الطالب','Student tools')};
  function show(next:Tab){
    pulseHit(next);tone();setTab(next);setActive(true);if(!dialog.current?.open)dialog.current?.showModal();dialog.current?.scrollTo(0,0);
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
    {visible&&props.simple?<div ref={props.barRef} className="desk-line study-shortcuts"><button className="btn" onClick={()=>props.go?.("courses")}>{t("محاضراتي","Lectures")}</button><button className="btn btn-primary" onClick={()=>show("day")}>{tabs.day}</button><button className="btn" onClick={()=>show("review")}>{t("امتحاناتي","Exams")}</button><button className="btn" onClick={()=>props.go?.("announcements")}>{t("تبليغاتي","Notices")}</button><PageGuide openTab={show} page="desk" lang={lang} iconOnly={false} buttonLabel={t("ساعدني يا سَنَد","Help me, Sanad")}/></div>:visible&&<div ref={props.barRef} className="desk-line study-shortcuts">
      <button className="btn btn-primary" data-sanad="day" onClick={()=>show('day')}><CalendarDays size={16}/>{tabs.day}</button>
      <button className="btn" data-sanad="library" onClick={()=>show('library')}><Search size={16}/>{tabs.library}</button>
      <button className="btn" data-sanad="review" onClick={()=>show('review')}>{tabs.review}</button>
      <button className="btn" data-sanad="tools" onClick={()=>show('tools')}><Calculator size={16}/>{tabs.tools}</button>

    </div>}
    <dialog className="desk" aria-label={tabs[tab]} ref={dialog} onClose={e=>{if(e.target===e.currentTarget&&!e.currentTarget.open)setActive(false)}}>
      <header className="desk-bar"><strong>{tabs[tab]}</strong><div className="desk-line"><PageGuide openTab={show} page="desk" topic={tab==="day"?"desk":tab} lang={lang}/><button className="btn" aria-label={t('إغلاق','Close')} onClick={()=>dialog.current?.close()}><X size={16}/></button></div></header>
      <div className="desk-body">
        <div className="desk-line">{(Object.keys(tabs) as Tab[]).map(k=><button className="btn" key={k} aria-pressed={tab===k} onClick={()=>{pulseHit(k);tone();setActive(true);setTab(k);dialog.current?.scrollTo(0,0)}}>{tabs[k]}</button>)}</div>
        <div hidden={tab!=='tools'}><PersonalBackup lang={lang} user={user.id} files={props.materials}/><StudentTools request={timerRequest} user={user.id} lang={lang} admin={user.role==='admin'} files={props.materials}/></div>
        {(active||packing)&&<Workspace requested={requested} key={user.id} {...props} reviewTab={()=>{setTab('review');dialog.current?.scrollTo(0,0)}} tab={tab} close={()=>dialog.current?.close()} packing={packing} busy={setPacking}/>}
      </div>
    </dialog>
  </>;
}
function Workspace({requested,user,lang,settings,subjects,materials,notices,onOpen,onStudy,onSaved,tab,close,packing,busy,reviewTab}:Props & {requested?:Subject;tab:Tab;close:()=>void;packing:boolean;busy:(v:boolean)=>void;reviewTab:()=>void}){
  const t=(a:string,b:string)=>lang==='ar'?a:b;
  const today=day(Date.now());
  const base=periodKey('enghub-study:')+user.id+':';
  const [stage,setStage]=useState(()=>readStudyData(base+'desk-stage',readStudyData(base+'stage',user.stage)));
  const [date,setDate]=useState(today);
  const [subject,setSubject]=useState('');
  const [query,setQuery]=useState('');
  useEffect(()=>{if(requested&&tab==='review'){setStage(requested.stage);setSubject(requested.id)}},[requested])
  const [filter,setFilter]=useState('all');
  const [result,setResult]=useState('');
  const [minutes,setMinutes]=useState(10);
  const [localOnly,setLocalOnly]=useState(()=>readStudyData(base+'local-only',false));
  const favKey=base+'favorites';
  const [fav,setFav]=useState(()=>readStudyData<string[]>(favKey,[]));
  const [failed,setFailed]=useState(false);
  const [skipped,setSkipped]=useState<string[]>([])
  const [budget,setBudget]=useState(()=>readStudyData<number>(base+'budget',60))
  const [done,setDone]=useState(()=>readStudyData<Record<string,{url:string;time:number}>>(base+'finished',{}))
  const complete=(m:Material)=>done[m.id]?.url===m.fileUrl
  function toggle(m:Material){
    const next={...done}
    if(complete(m))delete next[m.id]
    else next[m.id]={url:m.fileUrl,time:Date.now()}
    if(!complete(m)){pulseHit('done',1,undefined,stage);reactSanad('done')}praiseFor(complete(m)?"":m.id);setDone(next);setFailed(!saveStudyData(base+'finished',next));tone(complete(m)?'choose':'finish')
  }
  const [sanad,level]=useState(()=>readStudyData<string>(base+'sanad','normal'))
  const [praise,praiseFor]=useState('')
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
  const normalizeSearch=(text:string)=>text.toLowerCase().replace(/[ً-ْـ]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
  const words=normalizeSearch(search).split(/\s+/).filter(Boolean)
  const includes=(...parts:unknown[])=>{
    if(!words.length)return true
    const text=normalizeSearch(parts.join(' '))
    return words.every(word=>text.includes(word))
  }
  const questionHits=tab==='library' && words.length && filter==='all'
    ? week.guides.filter(g=>byFile.has(g.material_id)&&includes(g.question.prompt)) : []
  const announcements=notices.filter(n=>n.stage===null||n.stage===stage);
  const exams=week.lessons.filter(l=>l.exam_date&&l.exam_date>=today&&(!selected||findTimetableSubject(l,list)?.id===selected)).sort((a,b)=>a.exam_date!.localeCompare(b.exam_date!));
  const matches=files.filter(m=>{
    if(tab==='day')return day(m.createdAt)===date;
    if(tab!=='library')return true;
    const s=byId.get(m.subjectId)!;
    if(filter==='fav'&&!fav.includes(m.id)||filter==='read'&&readReadingProgress(user.id,m.id)?.url!==m.fileUrl||filter==='notes'&&!notes(m).length)return false;
    return includes(m.title,m.description,s.nameAr,s.nameEn,s.code,...m.tags,m.aiSummary,...notes(m).map(([,n])=>n.text));
  });
  useEffect(()=>{
    if(tab!=='library'||search.length<2)return
    const timer=setTimeout(()=>pulseHit(matches.length?'hit':'miss',1,undefined,stage),850)
    return ()=>clearTimeout(timer)
  },[tab,search,matches.length,stage])
  if(tab==='tools')return null;
  const mistakes=week.guides.filter(g=>byFile.has(g.material_id)&&studyReviewFlag(key,g,flags[g.id]).missed);
  const stats=tab!=='day'?[]:list.map(s=>{
    const group=files.filter(m=>m.subjectId===s.id)
    const lectures=group.filter(m=>m.category==='lecture'||m.category==='lab')
    const pending=lectures.filter(m=>!complete(m)).reverse()
    const cards=week.guides.filter(g=>byFile.get(g.material_id)?.subjectId===s.id&&g.question.answer!==null)
    const history=readStudyData<Record<string,{level:number;due:number}>>(key+':recall:'+s.id,{})
    const known=cards.filter(g=>history[g.id+':'+g.revision]?.level>=2).length
    const attempts=cards.filter(g=>Number.isInteger(readStudyChoice(studyPracticeKeys(key,g))))
    const correct=attempts.filter(g=>readStudyChoice(studyPracticeKeys(key,g))===g.question.answer).length
    const missed=mistakes.filter(g=>byFile.get(g.material_id)?.subjectId===s.id).length
    return {s,id:s.id,exam:exams.find(e=>findTimetableSubject(e,list)?.id===s.id)?.exam_date||undefined,
      missed,correct,attempted:attempts.length,left:pending.length,next:pending[0],total:lectures.length,review:cards.some(g=>!(history[g.id+':'+g.revision]?.due>Date.now())),
      score:readiness(lectures.length,lectures.length-pending.length,cards.length+attempts.length,known+correct,missed)}
  })
  const plan=dayPlan(stats.filter(x=>!skipped.includes(x.id)),budget)
  const urgent=stats.filter(x=>x.exam&&Date.parse(x.exam)-Date.parse(today)<=3*86400000).sort((a,b)=>a.exam!.localeCompare(b.exam!))[0]
  const practice=stats.find(x=>x.missed>=2)
  const coach=plan[0] && stats.find(x=>x.id===plan[0].id);
  const recent=(offset:number)=>files.filter(m=>complete(m)&&done[m.id].time>Date.now()-(offset+7)*86400000&&done[m.id].time<=Date.now()-offset*86400000).length
  const focusLog=readStudyData<number[]>(base+'focus-minutes',[])
  const focus=(start:number)=>focusLog.filter(n=>Date.now()-n<(start+7)*86400000&&Date.now()-n>=start*86400000).length
  const fmtDuration=(n:number)=>Math.floor(n/60)+' '+t('س','h')+' '+n%60+' '+t('د','min')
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
      <select className="select" aria-label={t('المرحلة','Stage')} disabled={packing} value={stage} onChange={e=>{setStage(+e.target.value);setSkipped([]);saveStudyData(base+'desk-stage',+e.target.value);setSubject('');setResult('')}}>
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
      <input className="input desk-search" autoFocus type="search" data-sanad-field="search" placeholder={t('مادة، ملف، ملخص، ملاحظة أو تبليغ…','Subject, file, summary, note or notice…')} value={query} onChange={e=>setQuery(e.target.value)}/>
      {search.length>=2&&filter==='all'&&!localOnly&&<>
        {!selected&&list.filter(s=>includes(name(s))).map(s=><button className="btn" key={s.id} onClick={()=>{setSubject(s.id);setQuery('')}}>{name(s)}</button>)}
        {questionHits.length>0&&<details><summary>{t('أسئلة مطابقة','Matching questions')} · {questionHits.length}</summary>
          {questionHits.map(g=><button key={g.id} className="btn" onClick={()=>study(g.lesson_id)}>{g.question.prompt}</button>)}
        </details>}
        <DiscussionSearch key={JSON.stringify([stage,selected,user.id,search])} {...{user,stage,search,lang}} subject={selected||''}/>
      </>}
      <div className="desk-line">{Object.entries({all:t('الكل','All'),fav:t('المفضلة','Favorites'),read:t('سبق فتحها','Opened'),notes:t('ملاحظاتي','Notes')}).map(([k,v])=><button key={k} className="btn" aria-pressed={filter===k} onClick={()=>setFilter(k)}>{v}</button>)}</div>
    </>:<>
      <div className="desk-bar"><small>{sync?t('آخر تحديث للجدول','Schedule updated')+' · '+new Date(sync).toLocaleString(lang,{timeZone:karbalaZone}):t('افتح مسار الدراسة لتحميل الجدول والأسئلة','Open Study plan to load classes and questions')}</small>
        <button className="btn" onClick={()=>study('')}>{t('مسار الدراسة','Study plan')}</button></div>
      {exams.slice(0,3).map(l=><div key={l.id} className="desk-summary">{findTimetableSubject(l,list)?name(findTimetableSubject(l,list)!):l.subject} · {l.exam_date} · {Math.round((Date.parse(l.exam_date!)-Date.parse(today))/86400000)} {t('يوم للامتحان','days until exam')}</div>)}
    </>}
    {tab==='day'&&<>
      <CatchUp key={key} base={key} files={files} notices={announcements} lang={lang} launch={launch}/>
      <section className="desk-summary plan-panel">
        <label> {t('سَنَد','Sanad')} <select className="select" value={sanad} onChange={e=>{level(e.target.value);setFailed(!saveStudyData(base+'sanad',e.target.value))}}>
        <option value="off">{t('إيقاف','Off')}</option><option value="normal">{t('مختصر','Brief')}</option><option value="friendly">{t('تفاعلي','Friendly')}</option></select></label>
        {sanad!=='off'&&(urgent||practice)&&<div className="desk-line">
          {urgent&&<button className="btn" onClick={()=>{setSubject(urgent.id);reviewTab()}}>{t('سَنَد • نراجع للامتحان؟ ','Sanad • Exam review ')}{name(urgent.s)} · {urgent.exam}</button>}
          {practice&&<button className="btn" onClick={()=>{setSubject(practice.id);reviewTab();requestAnimationFrame(()=>document.querySelector('[data-mistakes]')?.scrollIntoView({block:'center'}))}}>{t('خل نراجع أخطاء ','Review mistakes • ')}{name(practice.s)} ({practice.missed})</button>}
        </div>}
        {sanad!=='off'&&plan.length>0&&<p>{sanad==='friendly'&&t('لا تتوتر، نرتّبهن وحدة وحدة. ','One step at a time. ')}{t('اضغط اسم المادة حتى تراجعها.','Select the subject name to review it.')}</p>}
        <div className="desk-bar"><strong>{t('ماذا أدرس اليوم؟','What should I study today?')}</strong>
          <div className="desk-line">{[15,30,60,90,120].map(n=><button key={n} className="btn" aria-pressed={budget===n} onClick={()=>{setBudget(n);saveStudyData(base+'budget',n);tone()}}>{n} {t('د','min')}</button>)}</div>
        </div>
        {!!skipped.length&&<button className="btn" onClick={()=>setSkipped([])}>{t('إعادة المواد المؤجلة','Restore skipped subjects')}</button>}
        {!skipped.length&&!plan.length&&<p>{t('لا توجد محاضرات متراكمة أو مراجعات مستحقة في البيانات المحمّلة.','No backlog or reviews due in loaded data.')}</p>}
        {sanad!=='off'&&coach&&<div className="desk-line">
          <strong>{t('سَنَد يقترح','Sanad suggests')} · {name(coach.s)} · {plan[0].minutes} {t('د','min')}</strong>
          <small>{coach.exam?t('امتحان','Exam')+' '+coach.exam:coach.missed?t('أخطاء للمراجعة','Mistakes to review')+' '+coach.missed:t('محاضرات متبقية','Pending lectures')+' '+coach.left}</small>
          <button className="btn" onClick={()=>{if(coach.missed||!coach.next){setSubject(coach.id);reviewTab()}else launch(coach.next.id)}}>{t('ابدأ اقتراح سَنَد','Start suggestion')}</button>
        </div>}
        {plan.map(p=>{
          const x=stats.find(v=>v.id===p.id)!
          return <div className="desk-row" key={p.id}>
            <button disabled={packing} onClick={()=>{setSubject(p.id);setResult('');reviewTab();tone()}}><b>{name(x.s)} · {p.minutes} {t('د','min')}</b><small>{p.exam&&p.exam+' · '}{t('متبقي','Left')} {p.left} · {t('أخطاء','Mistakes')} {p.missed} · {t('راجع','Review')}</small></button>
            {x.next&&<button className="btn" onClick={()=>launch(x.next.id)}>{t('ابدأ','Start')} · {x.next.title}</button>}
            <button className="btn" onClick={()=>setSkipped([...skipped,p.id])}>{t('لاحقاً','Later')}</button>
          </div>
        })}
        <details><summary>{t('استعدادي والتراكم · تقرير الأسبوع','Readiness & backlog · weekly report')}</summary>
          {[0,7].map(offset=><div className="desk-row" key={offset}>
            <b>{offset?t('الأسبوع السابق','Previous week'):t('آخر ٧ أيام','Last 7 days')}</b>
            <span>{t('تركيز','Focus')} · {fmtDuration(focus(offset))}</span>
            <span>{t('ملفات منجزة','Files completed')} · {recent(offset)}</span>
          </div>)}
          <small>{t('تقدير من إنجاز المحاضرات والمختبرات وصحة الإجابات وتذكّر البطاقات مرتين مع احتساب الأخطاء. ليس توقعاً للدرجة.','Based on lectures and labs completed, correct answers, twice-recalled cards and outstanding mistakes. Not a grade prediction.')}</small>
          {stats.map(x=><div key={x.id} className="desk-row"><button onClick={()=>{setSubject(x.id);reviewTab()}}>{name(x.s)} · {x.left}/{x.total} {t('متبقي','left')} · {x.missed} {t('أخطاء','mistakes')} · {x.correct}/{x.attempted} {t('صحيح','correct')}</button>{x.score!==null&&<><progress max="100" value={x.score}/>{x.score}%</>}</div>)}
        </details>
      </section>
      <StudyAgenda key={key} base={key} lang={lang} date={date} subjects={list}/>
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
      <div className="desk-line"><strong>{t('ليلة الامتحان','Exam night')}</strong>
      {mistakes[0]&&<button className="btn" onClick={()=>study(mistakes[0].lesson_id)}>{t('أخطائي','Mistakes')} · {mistakes.length}</button>}
      {files.filter(m=>fav.includes(m.id)||notes(m).some(([,n])=>n.star)).slice(0,5).map(m=><button key={m.id} className="btn" onClick={()=>launch(m.id)}>★ {m.title}</button>)}
      </div>
      {files.length>0&&<details className="desk-summary">
        <summary>{t('مراجعة المادة','Subject review')} · {files.filter(complete).length}/{files.length} · {Math.round(files.filter(complete).length*100/files.length)}%</summary>
        {files.map(m=>{
          const questions=week.guides.filter(g=>g.material_id===m.id)
          return <div key={m.id}>
            <button className="btn" onClick={()=>launch(m.id)}>{complete(m)?'✓ ':''}{m.title}</button>
            {questions.length>0&&<button className="btn" onClick={()=>study(questions[0].lesson_id)}>{t('أسئلة','Questions')} · {questions.length}</button>}
            {m.aiSummary&&<details><summary>{t('ملخص الذكاء الاصطناعي','AI summary')}</summary><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{m.aiSummary}</p></details>}
          </div>
        })}
      </details>}
      <Commute key={selected} files={files} lang={lang}/>
      <Clips files={files} lang={lang} user={user.id} open={launch}/>
      <ReviewCards key={key+selected} base={key+':recall:'+selected} lang={lang} guides={week.guides.filter(g=>byFile.has(g.material_id))} mistakes={mistakes.map(g=>g.id)}/>
      <h3 data-mistakes>{t('دفتر أخطائي · راجع المفتاح فقد يكون خاطئاً','Mistakes · the key may be wrong')}</h3>
      {sanad==='friendly'&&mistakes.length>1&&<p>{t('شكلها هاي الأسئلة تحبك، خل نراجعهن سوا!','These questions keep coming back. Let’s review together!')}</p>}
      <details className="desk-summary"><summary>{t('خريطة نقاط الضعف حسب الملف','Weak areas by file')}</summary>{mistakes.length===0&&none}
      {files.map(m=>{const count=mistakes.filter(g=>g.material_id===m.id).length;return count>0&&<div key={m.id}><button className="btn" onClick={()=>launch(m.id)}>{m.title} · {count}</button><progress value={count} max={mistakes.length} style={{accentColor:count>1?'#b45309':'#2563eb'}}/></div>})}</details>
      {mistakes.length?mistakes.map((g,i)=><button className="btn" key={g.id} onClick={()=>study(g.lesson_id)}>{i+1} · {g.question.prompt.slice(0,55)||g.title}</button>):none}
      <div className="desk-summary"><strong>{t('أنقذني قبل الامتحان · قسّم وقت المراجعة','Exam rescue · Split review time')}</strong>
        <div className="desk-line">{[5,10,20,30,60,90].map(n=><button className="btn" key={n} aria-pressed={minutes===n} onClick={()=>setMinutes(n)}>{n} {t('د','min')}</button>)}</div>
        <p>{t('خطة بالدقائق','Plan in minutes')} · {Math.ceil(minutes*(mistakes.length ? 0.2 : 0.3))} {t('قراءة','read')} · {Math.floor(minutes*.5)} {t('حل واسترجاع','practice')} · {minutes-Math.ceil(minutes*(mistakes.length ? 0.2 : 0.3))-Math.floor(minutes*.5)} {t('تصحيح','correct')}</p>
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
          <button className="btn" aria-pressed={complete(m)} onClick={()=>toggle(m)}>{complete(m)?t('✓ تمّت','✓ Done'):t('أنجزت','Mark done')}</button>
          <button className="btn" aria-label={t('المفضلة','Favorite')+' '+m.title} aria-pressed={star} onClick={()=>{const next=star?fav.filter(id=>id!==m.id):[...fav,m.id];setFav(next);setFailed(!saveStudyData(favKey,next))}}>{star?'★':'☆'}</button></div>
        {sanad==='friendly'&&praise===m.id&&<small role="status">{t('عاشت إيدك، كمّل بهالهمّة!','Nice work, keep going!')}</small>}
        {tab!=='day'&&m.category==='lecture'&&(()=>{const prev=files.find(x=>x.subjectId===m.subjectId&&x.category==='lecture'&&x.createdAt<m.createdAt);return prev&&<button className="btn" onClick={()=>launch(prev.id)}>{t('السابقة حسب الرفع','Previous upload')} · {prev.title}</button>})()}
        {notes(m).map(([page,n])=><button key={page} className="btn" style={{borderInlineStart:'4px solid '+(n.color||'var(--border)')}} onClick={()=>launch(m.id,+page)}>{n.star?'★ ':''}{t('ص','p.')}{page} {n.text.slice(0,65)}</button>)}
      </div>
    })}
  </>;
}
