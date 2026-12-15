import { useState } from 'react';
import { readStudyData, saveStudyData } from '../lib/study';
import type { Lang } from '../types';

type Mark = { text: string; star: boolean; color: string; deleted?: boolean };
type Notes = Record<string, Mark>;
export function notesKey(user: string, id: string, url: string) {
  return JSON.stringify(['enghub-notes', user, id, url]);
}
export function readNotes(id: string) {
  return readStudyData<Notes>(id, {});
}
export function ReaderNotes({id, page, go, lang}: {id:string; page:number; go:(n:number)=>void; lang:Lang}) {
  const [notes,setNotes] = useState(()=>readNotes(id));
  const [failed,setFailed] = useState(false);
  const t = (a:string,b:string)=>lang==='ar'?a:b;
  const mark = notes[page] ?? {text:'',star:false,color:''};
  function change(p:string, patch:Partial<Mark>) {
    const next = {...readNotes(id),[p]:{...(notes[p] ?? mark), ...patch}};
    if(!next[p].text && !next[p].star && !next[p].color) delete next[p];
    setNotes(next);
    setFailed(!saveStudyData(id,next));
  }
  const edit = (patch:Partial<Mark>)=>change(String(page),patch);
  return <details className="desk-notes">
    <summary>{mark.star?'★ ':'✎ '}{t('ملاحظاتي وعلاماتي','Notes & bookmarks')} · {page} {mark.text && !mark.deleted?'●':''}</summary>
    {!mark.deleted && <>
      <div className="desk-line">
        <button type="button" className="btn" aria-pressed={mark.star} onClick={()=>edit({star:!mark.star})}>{mark.star?'★':'☆'} {t('مهم للامتحان','Exam bookmark')}</button>
        <select className="select" aria-label={t('لون الملاحظة','Note color')} value={mark.color} onChange={e=>edit({color:e.target.value})}>
          <option value="">{t('بدون لون','No color')}</option><option value="#e5ab12">{t('قانون','Formula')}</option>
          <option value="#16a085">{t('مثال','Example')}</option><option value="#dc476c">{t('للمراجعة','Review')}</option>
        </select>
        {notes[page] && <button type="button" className="btn" onClick={()=>edit({deleted:true})}>{t('نقل للسلة','Move to trash')}</button>}
      </div>
      <textarea className="input" dir="auto" maxLength={3000} style={{width:'100%',borderInlineStart:'5px solid '+(mark.color||'var(--border)')}} value={mark.text}
        placeholder={t('ملاحظة خاصة بهذه الصفحة، تُحفظ تلقائياً في هذا المتصفح','Private page note, auto-saved in this browser')} onChange={e=>edit({text:e.target.value})}/>
    </>}
    {failed && <p role="alert">{t('تعذّر الحفظ. انسخ ملاحظتك قبل الخروج.','Save failed. Copy your note before leaving.')}</p>}
    {Object.entries(notes).map(([p,n])=><div key={p} className="desk-line">
      <button type="button" className="btn" style={{borderInlineStart:'4px solid '+(n.color||'var(--border)')}} onClick={()=>go(+p)}>{n.deleted?t('السلة','Trash'):n.star?'★':''} · {p} {n.text.slice(0,35)}</button>
      {n.deleted && <button type="button" className="btn" onClick={()=>change(p,{deleted:false})}>{t('استرجاع','Restore')}</button>}
    </div>)}
  </details>
}
