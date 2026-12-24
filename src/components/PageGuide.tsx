import {ClarityPractice} from './ImageClarity'
import type {Topic} from './GuideTraining'
import {useState} from 'react'
import type { Lang } from '../types';
import { GuideDialog } from './GuideDialog';

import {guides,type GuidePage} from '../lib/platformGuides';
export function PageGuide({ lang, page, iconOnly, topic, welcome, buttonLabel:custom,openTab }: { openTab?:(tab:"day"|"review"|"tools"|"library")=>void; buttonLabel?:string; topic?:Topic; welcome?:boolean; lang: Lang; page: GuidePage; iconOnly?: boolean }) {
  const guide = guides[page];
  const buttonLabel = welcome?(lang==='ar'?'إي، علّمني':'Show me'):page === 'program' ? (lang === 'ar' ? 'دليل البرنامج' : 'Program guide') : undefined;
  return <GuideDialog openTab={openTab} welcome={welcome} topic={topic??page} lang={lang} title={guide.title[lang]} buttonLabel={custom??buttonLabel} iconOnly={iconOnly}>
    <section>
      <p>{lang==='ar'?'تحب تشوف مثال؟ اضغط «اسمع وشوف»، أو اختار «جرّب وياي» وجرّب الزر المضيء. تگدر توقف وتعيد وتغيّر السرعة وتكتم الصوت من نوتة الشريط الرئيسي. كل الأمثلة وهمية.':'Choose Watch & listen for a demo, or Try with me to practise using the highlighted control. Pause, replay, adjust speed or mute from the main bar music note. All examples use sample data.'}</p>
      {page==="lecture"&&<ClarityPractice lang={lang}/>}
      <ol>{guide.steps.map(step => <li key={step.en}>{step[lang]}</li>)}</ol>
    </section>
  </GuideDialog>;
}

export function WelcomeTour({lang,user}:{lang:Lang;user:string}){
  const key='enghub-tour-invite:'+user
  const [hidden,hide]=useState(()=>{try{return localStorage.getItem(key)==='dismissed'}catch{return false}})
  const t=(a:string,b:string)=>lang==='ar'?a:b
  if(hidden)return null
  return <aside className="walk-welcome">
    <strong>{t('هلا بيك! تحب نجرب أول محاضرة سوا؟','Welcome! Want to try opening your first lecture?')}</strong>
    <PageGuide page="program" lang={lang} iconOnly={false} welcome/>
    <button type="button" className="btn" onClick={()=>hide(true)}>{t('بعدين','Later')}</button>
    <button type="button" className="btn" onClick={()=>{hide(true);try{localStorage.setItem(key,'dismissed')}catch{}}}>{t('أعرف أستخدمه','I know my way around')}</button>
  </aside>
}
