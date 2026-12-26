import {reactSanad} from './SanadCompanion'
import {tone} from '../lib/studySound'
import { karbalaZone } from '../lib/karbalaTime';
import {useState} from 'react';
import type {Lang} from '../types';
import {readStudyData,saveStudyData,type StudyGuide} from '../lib/study';

type RecordItem={level:number;due:number};
export function ReviewCards({guides,base,lang,mistakes=[]}:{mistakes?:string[];guides:StudyGuide[];base:string;lang:Lang}){
  const [history,setHistory]=useState(()=>readStudyData<Record<string,RecordItem>>(base,{}));
  const [failed,setFailed]=useState(false);
  const [reveal,setReveal]=useState(false);
  const t=(a:string,b:string)=>lang==='ar'?a:b;
  const key=(g:StudyGuide)=>g.id+':'+g.revision;
  const cards=guides.filter(g=>g.question.answer!==null&&g.question.choices[g.question.answer]);
  const due=cards.filter(g=>!(history[key(g)]?.due>Date.now()));
  const known=cards.filter(g=>history[key(g)]?.level>=2).length;
  const g=due.find(c=>mistakes.includes(c.id))??due[0];
  if(!cards.length)return <p data-cards>{t('ماكو أسئلة مراجعة محفوظة لهالمادة. جرّب مادة ثانية.','No saved review questions for this subject. Try another subject.')}</p>;
  function rate(ok:boolean){
    tone(ok?'finish':'alert');reactSanad(ok?'great':'again')
    const level=ok?Math.min(5,(history[key(g)]?.level||0)+1):0;
    const next={...history,[key(g)]:{level,due:Date.now()+[10/1440,1,3,7,14,30][level]*86400000}};
    setHistory(next);setFailed(!saveStudyData(base,next));setReveal(false);
  }
  return <details data-cards className="desk-summary"><summary>{t('مراجعة متباعدة','Spaced review')} · {due.length}/{cards.length}</summary>
    <p>{t('تذكّرتها مرتين متتاليتين','Recalled twice in a row')} · {known}/{cards.length}</p>
    <progress value={known} max={cards.length}/>
    {failed&&<p role="alert">{t('تعذّر الحفظ','Save failed')}</p>}
    {g?<><p dir="auto">{g.question.prompt}</p>{g.question.image&&<img style={{maxWidth:'100%'}} src={g.question.image} alt={t('السؤال','Question')}/>}
    {reveal?<><p>{t('حسب المفتاح، وقد يخطئ','According to the potentially incorrect key')} · {g.question.choices[g.question.answer!]}</p>
      <div className="desk-line"><button className="btn" onClick={()=>rate(false)}>{t('أراجع بعد 10 دقائق','Retry in 10 min')}</button>
        <button className="btn btn-primary" onClick={()=>rate(true)}>{t('تذكّرتها','Recalled')}</button></div></>:
      <button className="btn" onClick={()=>setReveal(true)}>{t('أظهر المفتاح','Reveal key')}</button>}</>:<p>{t('المراجعة القادمة','Next review')} · {new Date(Math.min(...cards.map(c=>history[key(c)].due))).toLocaleString(lang,{timeZone:karbalaZone})}</p>}
  </details>;
}
