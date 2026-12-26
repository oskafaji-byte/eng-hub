import {passage} from './sanadPassage';
import type {Material,Subject} from '../types';
import {readStudyData,type StudyWeek} from './study';
import {periodKey} from './period';
import {readTutorHistory,tutorHistoryKey} from './tutorHistory';
import {notesKey,readNotes} from '../components/ReaderNotes';

export const sources={
 title:['عنوان المحاضرة','Lecture title'],
 pdf:['نص المحاضرة','Lecture text'],
 summary:['ملخّص الذكاء الاصطناعي','AI summary'],
 tutor:['سؤال وجواب سابق للذكاء الاصطناعي','Previous AI Q&A'],
 note:['ملاحظتي','My note'],
 formula:['دفتر القوانين','Formula notebook'],
 clip:['مقتطفي','My excerpt'],
 card:['بطاقتي','My flashcard'],
 study:['سؤال مراجعة حسب مفتاح الإجابة','Review question and answer key']
};
type Kind=keyof typeof sources;
export type Hit={file:Material;page?:number;related?:boolean;kind:Kind;quote:string;score:number};
type Clip={page:number;question:string;text:string;color:string};

export function ranked(pool:Hit[]){
 const sorted=pool.sort((a,b)=>b.score-a.score||Number(b.kind==='pdf')-Number(a.kind==='pdf'));
 const first=new Map<Kind,Hit>();
 for(const h of sorted)if(!first.has(h.kind))first.set(h.kind,h);
 return [...new Set([...first.values(),...sorted])].sort((a,b)=>Number(!!a.related)-Number(!!b.related)).slice(0,10);
}

export async function personalHits(user:string,files:Material[],subjects:Subject[],terms:string[],signal:AbortSignal){
 const stages=new Map(subjects.map(s=>[s.id,s.stage]));
 const weeks=new Map<number,StudyWeek['guides']>();
 const hits:Hit[]=[];
 let last=performance.now();
 for(const file of files){
  if(performance.now()-last>20){
   await new Promise(resolve=>setTimeout(resolve,0));
   last=performance.now();
  }
  if(signal.aborted)break;
  const stage=stages.get(file.subjectId);
  if(stage===undefined)continue;
  function add(kind:Kind,text:unknown,n?:number){
   if(!text||typeof text!=='string')return;
   const match=passage(text,terms);
   if(!match)return;
   const page=file.fileType==='pdf'&&n&&Number.isSafeInteger(n)&&n>0?n:undefined;
   hits.push({file,kind,page,...match});
   if(hits.length>60)hits.splice(0,hits.length,...ranked(hits));
  }
  add('summary',file.aiSummary);
  add('title',file.title);
  const id=notesKey(user,file.id,file.fileUrl);
  for(const [page,note] of Object.entries(readNotes(id)))if(!note?.deleted)add('note',note?.text,+page);
  const clips=readStudyData<Clip[]>(id+':clips',[]);
  if(Array.isArray(clips))for(const clip of clips){
   if(typeof clip?.text!=='string')continue;
   add(clip.color==='#75dbbf'?'formula':clip.question?'card':'clip',
    clip.question?clip.question+' — '+clip.text:clip.text,clip.page);
  }
  for(const turn of readTutorHistory(tutorHistoryKey(user,file.id))){
   add('tutor',turn.question+' — '+turn.answer);
  }
  if(!weeks.has(stage)){
   const week=readStudyData<StudyWeek|null>(periodKey('enghub-study:')+user+':'+stage+':week',null);
   weeks.set(stage,Array.isArray(week?.guides)?week.guides:[]);
  }
  for(const g of weeks.get(stage)??[]){
   if(g?.material_id!==file.id||g.source_url!==file.fileUrl)continue;
   const q=g.question;
   if(!q?.prompt||q.answer===null||!q.choices?.[q.answer])continue;
   add('study',q.prompt+' — '+q.choices[q.answer],g.source_page);
  }
 }
 return ranked(hits);
}
