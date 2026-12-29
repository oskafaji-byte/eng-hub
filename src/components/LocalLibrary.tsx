import {lectureUrl} from '../lib/lectureRoute'
import {useEffect,useRef,useState} from 'react';
import type {Lang,Material} from '../types';
import {PdfReadingPreview} from './PdfReadingPreview';
import {notesKey} from './ReaderNotes';
import {readReadingProgress} from '../lib/readingProgress';
import {getOfflineCachedBlobUrl} from '../lib/offlineCache';
import {loadPdfLibrary} from '../lib/pdfMetadata';

const ignore=()=>{};
function ComparePage({m,user,lang,localOnly}:{m:Material;user:string;lang:Lang;localOnly:boolean}){
  const [missing,setMissing]=useState(false);
  const [url,setUrl]=useState('');
  const p=readReadingProgress(user,m.id);
  useEffect(()=>{
    let active=true,blob='';
    void getOfflineCachedBlobUrl(m.fileUrl).then(value=>{
      if(value)blob=value;
      if(active&&localOnly&&!blob)setMissing(true);
      else if(active)setUrl(blob||lectureUrl(m.fileUrl));
      else if(blob)URL.revokeObjectURL(blob);
    }).catch(()=>{if(active)setMissing(true)});
    return ()=>{active=false;if(blob)URL.revokeObjectURL(blob)};
  },[m.fileUrl,localOnly]);
  if(missing)return <p>{lang==='ar'?'الملف غير متاح أوفلاين':'File unavailable offline'}</p>;
  return url?<PdfReadingPreview noteId={notesKey(user,m.id,m.fileUrl)} url={url} title={m.title} initialPage={p?.url===m.fileUrl?p.page||1:1} lang={lang} onRead={ignore} onDocument={ignore}/>:null;
}
export function LocalLibrary({files,user,lang,open,localOnly}:{files:Material[];user:string;lang:Lang;open:(id:string,p:number)=>void;localOnly:boolean}){
  const t=(a:string,b:string)=>lang==='ar'?a:b;
  const [pair,setPair]=useState(['','']);
  const [online,setOnline]=useState(false)
  const [changes,setChanges]=useState<string[]>([])
  const [term,setTerm]=useState('');
  const [hits,setHits]=useState<{id:string;page:number}[]>([]);
  const [status,setStatus]=useState('');
  const [running,setRunning]=useState(false);
  const stop=useRef(false);
  const pdfs=files.filter(m=>m.fileType==='pdf');
  useEffect(()=>()=>{stop.current=true},[]);
  async function search(){
    setChanges([]);stop.current=false;setHits([]);setRunning(true);
    let scanned=0,skipped=0;
    try{
      const lib=await loadPdfLibrary();
      for(const m of pdfs){
        if(stop.current)break;
        const cached=await getOfflineCachedBlobUrl(m.fileUrl).catch(()=>null)
        const url=cached||(!localOnly&&online&&/^https?:/.test(m.fileUrl)?lectureUrl(m.fileUrl):'')
        setStatus(m.title)
        if(!url){skipped++;continue}
        if(stop.current){if(cached)URL.revokeObjectURL(cached);break}
        const task=lib.getDocument({url});
        try{
          const doc=await task.promise;
          const key=JSON.stringify(['enghub-pages',user,m.id])
          const hashes:string[]=[]
          for(let page=1;page<=doc.numPages&&!stop.current;page++){
            const p=await doc.getPage(page);
            const text=(await p.getTextContent()).items.map(i=>'str' in i?i.str:'').join(' ');
            if(crypto.subtle){
              const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
              hashes.push(Array.from(new Uint8Array(hash)).map(n=>n.toString(16).padStart(2,'0')).join(''))
            }
            if(text.toLowerCase().includes(term.trim().toLowerCase()))setHits(h=>[...h,{id:m.id,page}]);
            p.cleanup();
          }
          if(!stop.current){
            scanned++
            if(hashes.length)try{
              const old:string[]=JSON.parse(localStorage.getItem(key)||'[]')
              const changed=Array.from({length:Math.max(old.length,hashes.length)},(_,i)=>i).filter(i=>old.length&&hashes[i]!==old[i])
              if(changed.length)setChanges(rows=>[...rows,m.title+' · '+changed.map(i=>i+1).join(', ')])
              localStorage.setItem(key,JSON.stringify(hashes))
            }catch{setChanges(rows=>[...rows,t('تعذّر حفظ المقارنة','Comparison unavailable')])}
          }
        }catch{skipped++}
        finally{if(cached)URL.revokeObjectURL(cached);await task.destroy()}
      }
      setStatus((stop.current?t('توقف','Stopped'):t('ملفات مفحوصة','Scanned'))+' '+scanned+' · '+t('غير محفوظة أو متعذرة','Unavailable')+' '+skipped);
    }catch{setStatus(t('تعذّر البحث','Search failed'))}finally{setRunning(false)}
  }
  if(!pdfs.length)return null;
  return <details className="desk-summary"><summary>{t('بحث داخل PDF ومقارنة ملفين','Search PDFs and compare files')}</summary>
    {!localOnly&&<label><input type="checkbox" checked={online} disabled={running} onChange={e=>setOnline(e.target.checked)}/>{t('شمول الملفات غير المحفوظة · يستهلك بيانات','Include uncached files · uses data')}</label>}
    <div className="desk-line"><input className="input" placeholder={t('نص داخل PDF','PDF text')} disabled={running} value={term} onChange={e=>{setTerm(e.target.value);setHits([]);setStatus('')}}/>
    <button className="btn" disabled={!term.trim()} onClick={()=>{if(running)stop.current=true;else void search()}}>{running?t('إيقاف','Stop'):t('بحث','Search')}</button></div>
    <p role="status">{running?t('جارٍ البحث…','Searching…')+status:status} · {hits.length}</p>
    {!!changes.length&&<p>{t('صفحات تغيّر نصها منذ الفحص السابق','Page text changed since last scan')} · {changes.join(' / ')}</p>}
    {hits.map(h=><button key={h.id+':'+h.page} className="btn" onClick={()=>open(h.id,h.page)}>{pdfs.find(m=>m.id===h.id)?.title} · {h.page}</button>)}
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,300px),1fr))',gap:8}}>
      {pair.map((id,i)=>{
        const m=pdfs.find(f=>f.id===id);
        return <div key={i} style={{minWidth:0}}>
          <select className="select" value={id} aria-label={t('ملف','File')+' '+(i+1)} onChange={e=>setPair(pair.map((v,j)=>i===j?e.target.value:v))}>
            <option value="">{t('اختر ملفاً','Choose PDF')} {i+1}</option>
            {pdfs.filter(f=>f.id!==pair[1-i]).map(f=><option key={f.id} value={f.id}>{f.title}</option>)}
          </select>
          {m&&<ComparePage key={m.id} m={m} user={user} lang={lang} localOnly={localOnly}/>}
        </div>
      })}
    </div>
  </details>;
}
