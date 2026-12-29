import {lectureUrl} from '../lib/lectureRoute'
import {supabase} from '../lib/supabase';
import {period} from '../lib/period';
import { karbalaZone } from '../lib/karbalaTime';
import {useRef,useState} from 'react';
import type {AppState} from '../lib/store';
import type {Lang,Material,MaterialDeletionResult} from '../types';
import {historyFor,trashedAt} from '../lib/recovery';
import {describePart,verifyParts,type BackupIndex} from '../lib/backupCheck';

type Action=(id:string)=>Promise<MaterialDeletionResult>;
type Directory={keys:()=>AsyncIterable<string>;getFileHandle:(name:string,options?:{create:boolean})=>Promise<{getFile:()=>Promise<File>;createWritable:()=>Promise<WritableStream>}>};
const pick=(window as Window & {showDirectoryPicker?:(options:{mode:string})=>Promise<Directory>}).showDirectoryPicker;
function trusted(m:Material){
  try{
    const url=new URL(m.fileUrl);
    return url.protocol==='https:'&&!url.username&&!url.password&&(
      [import.meta.env.VITE_R2_PUBLIC_BASE_URL,import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_URL+'/storage/v1/object/public/materials']
        .some(base=>base&&url.href.startsWith(base.replace(/\/+$/,'')+'/')));
  }catch{return false}
}
export function RecoveryCenter({lang,state,user,restore,purge}:{lang:Lang;state:AppState;user:string;restore:Action;purge:Action}){
  const t=(a:string,b:string)=>lang==='ar'?a:b;
  const [busy,setBusy]=useState(false);
  const [health,report]=useState('');
  const [checkingHealth,checking]=useState(false);
  async function checkHealth(){
   checking(true);report('');
   try{
    const token=(await supabase?.auth.getSession())?.data.session?.access_token;
    if(!token)throw Error();
    const start=performance.now();
    const res=await fetch('/api/catalog-health',{headers:{'X-EngHub-Session':token},cache:'no-store'});
    if(!res.ok)throw Error();
    const d=await res.json();
    report([
     t('زمن الفحص','Check time')+' '+Math.round(performance.now()-start)+' ms',
     t('عدد السجلات محلي / سحابي','Local / cloud rows')+' '+state.materials.length+' / '+d.counts[period==='evening'?1:0],
     t('روابط مشتركة إضافية','Additional shared references')+' '+d.shared,
     t('تشابه الاسم والحجم','Similar title and size')+' '+d.possible,
     t('ملفات Supabase المفحوصة','Supabase files checked')+' '+d.scanned,
     t('بلا رابط ظاهر بالفهرسين','No visible catalog reference')+' '+d.unlinked,
     d.missing===null?t('فحص جزئي','Partial scan'):t('روابط غائبة عن القائمة','References absent from listing')+' '+d.missing,
     t('مؤشرات للمراجعة فقط، جرد R2 في نبض المنصة. لا تحذف بناءً عليها.','Estimates only. See Platform pulse for R2 inventory. Do not use for deletion.')
    ].join(' · '));
   }catch{report(t('تعذّر إكمال الفحص. تحقّق من الاتصال والجلسة.','Check incomplete. Verify connectivity and session.'))}
   finally{checking(false)}
  }
  const [status,setStatus]=useState('');
  const [issues,setIssues]=useState<string[]>([]);
  const [archives,setArchives]=useState<{folder:Directory;names:string[]}>();
  const abort=useRef<AbortController|null>(null);
  async function choose(){
    if(!pick)return;
    setArchives(undefined);setIssues([]);setBusy(true);setStatus('');
    try{
      const folder=await pick.call(window,{mode:'read'});
      const names:string[]=[];
      for await(const name of folder.keys())if(/^[a-f0-9-]{36}-check\.json$/.test(name))names.push(name);
      if(!names.length)setStatus(t('لا يوجد ملف تحقق. اختر مجلد نسخة جديدة.','No verification file. Select a newer backup folder.'));
      else setArchives({folder,names});
    }catch{setStatus(t('لم يتم اختيار مجلد قابل للقراءة','No readable folder selected'))}
    finally{setBusy(false)}
  }
  async function check(name:string){
    if(!archives)return;
    const controller=new AbortController();
    abort.current=controller;
    setBusy(true);setIssues([]);setStatus('');
    try{
      const read=async (file:string)=>(await archives.folder.getFileHandle(file)).getFile();
      const manifest=await read(name);
      if(manifest.size>32*1024*1024)throw Error();
      const index:BackupIndex=JSON.parse(await manifest.text());
      const result=await verifyParts(index,name.slice(0,36),read,controller.signal,(n,total)=>setStatus(n+' / '+total));
      const bad=result.missing.length+result.changed.length;
      setIssues([...result.missing.map(n=>t('مفقود أو غير مقروء','Missing or unreadable')+' · '+n),...result.changed.map(n=>t('متغيّر','Changed')+' · '+n)]);
      setStatus((index.stopped||index.failed||bad?t('نسخة ناقصة أو متغيّرة','Incomplete or changed backup'):t('تطابق محتوى الملفات المفحوصة','Checked files match'))+
        ' · '+t('مطابق مع الفهرس','Matching including catalog')+' '+(index.parts.length-bad)+' / '+index.parts.length+
        ' · '+t('مستثنى أثناء النسخ','Skipped during backup')+' '+index.skipped+' · '+t('تعذّر نسخه','Not copied')+' '+index.failed);
    }catch{setStatus(controller.signal.aborted?t('توقف الفحص','Verification stopped'):t('تعذّر قراءة ملف التحقق','Cannot read verification file'))}
    finally{setBusy(false);abort.current=null}
  }
  const trash=state.materials.filter(trashedAt);
  const actions={trash:t('نقل للسلة','Trashed'),restore:t('استرجاع','Restored'),purge:t('حذف نهائي','Deleted permanently')};
  async function act(m:Material,permanent:boolean){
    if(permanent&&!confirm(t('حذف نهائي لا يمكن التراجع عنه؟ ','Permanently delete? ')+m.title))return;
    setBusy(true);
    try{
      const result=await (permanent?purge:restore)(m.id);
      setStatus(result.deleted?(permanent?actions.purge:actions.restore):result.error||t('لم يتم التغيير','No changes'));
    }finally{setBusy(false)}
  }
  const catalog=()=>new Blob([JSON.stringify({at:new Date().toISOString(),settings:state.settings,subjects:state.subjects,materials:state.materials,announcements:state.announcements},null,2)],{type:'application/json'});
  function exportCatalog(){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(catalog());link.download='EngHub-catalog.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  async function scan(backup:boolean){
    const controller=new AbortController();
    abort.current=controller;
    setBusy(true);setIssues([]);setStatus('');
    const failures:string[]=[];
    const token=crypto.randomUUID();
    const parts:BackupIndex['parts']=[];
    let ok=0,skipped=0;
    try{
      const folder=backup&&pick?await pick.call(window,{mode:'readwrite'}):null;
      async function write(name:string,body:ReadableStream){
        if(!folder)return;
        const handle=await folder.getFileHandle(token+'-'+name,{create:true});
        await body.pipeTo(await handle.createWritable(),{signal:controller.signal});
        parts.push(await describePart(token+'-'+name,await handle.getFile(),controller.signal));
      }
      if(folder)await write('catalog.json',catalog().stream());
      for(const m of state.materials){
        if(controller.signal.aborted)break;
        if(!trusted(m)||m.fileType==='link'){skipped++;continue}
        try{
          const response=await fetch(lectureUrl(m.fileUrl),{method:folder?'GET':'HEAD',credentials:'same-origin',redirect:'error',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(folder?300000:15000)])});
          if(!response.ok||response.headers.get('content-type')?.includes('text/html'))throw Error();
          if(folder){
            if(!response.body)throw Error();
            const ext=m.fileUrl.split('?')[0].match(/\.([a-z0-9]{1,7})$/i)?.[1]||'bin';
            await write(m.id.replace(/[^a-z0-9_-]/gi,'_')+'.'+ext,response.body);
          }
          ok++;
        }catch{if(!controller.signal.aborted)failures.push(m.title)}
        setStatus((ok+skipped+failures.length)+' / '+state.materials.length);
      }
      if(folder){
        const index:BackupIndex={format:'enghub-files-1',parts,failed:failures.length,skipped,stopped:controller.signal.aborted,total:state.materials.length};
        const name=token+'-check.json';
        const handle=await folder.getFileHandle(name,{create:true});
        await new Blob([JSON.stringify(index)]).stream().pipeTo(await handle.createWritable());
        setArchives({folder,names:[name]});
      }
      setIssues(failures);
      setStatus((controller.signal.aborted?t('توقف','Stopped'):t('اكتمل','Finished'))+' · '+t('نجح','OK')+' '+ok+' · '+t('تعذّر','Failed')+' '+failures.length+' · '+t('مستثنى','Skipped')+' '+skipped);
    }catch{setStatus(t('أُلغي الاختيار أو تعذّر الوصول للمجلد','Cancelled or folder unavailable'))}
    finally{setBusy(false);abort.current=null}
  }
  return <details className="desk-summary"><summary>{t('حماية الملفات وصحة المنصة','File recovery & health')} · {trash.length}</summary>
    <p role="status">{status}</p>
    <button type="button" className="btn" disabled={busy||checkingHealth} onClick={checkHealth}>{checkingHealth?"…":t("فحص التخزين والمزامنة","Storage and sync check")}</button><p role="status">{health}</p>
    <h3>{t('سلة المحاضرات','Lecture trash')}</h3>
    <small>{t('الاسترجاع متاح. الحذف النهائي يدوي بعد ٣٠ يوماً من النقل للسلة.','Restore anytime. Manual permanent deletion is available after 30 days.')}</small>
    {trash.map(m=><div key={m.id} className="desk-row">
      <strong>{m.title}</strong><small>{new Date(trashedAt(m)).toLocaleString(lang,{timeZone:karbalaZone})}</small>
      <button className="btn" disabled={busy} onClick={()=>void act(m,false)}>{actions.restore}</button>
      <button className="btn" disabled={busy||Date.now()-trashedAt(m)<30*86400000} onClick={()=>void act(m,true)}>{actions.purge}</button>
    </div>)}
    <details><summary>{t('آخر 100 عملية للسلة بهذا المتصفح','Last 100 trash actions on this browser')}</summary>
      {historyFor(user).map((x,i)=><p key={i}>{actions[x.action]} · {x.title} · {new Date(x.time).toLocaleString(lang,{timeZone:karbalaZone})}</p>)}
    </details>
    <p>{t('الحجم المسجّل شاملاً السلة','Listed size including trash')} · {(state.materials.reduce((a,m)=>a+(m.fileSizeKb||0),0)/1024).toFixed(1)} MB</p>
    <p>{t('الفحص والنسخ يشملان الملفات المستضافة المدعومة فقط. تعذّر الفحص قد يكون بسبب قيود الخادم. النسخ يستهلك بيانات الإنترنت. احفظ المجلد بمكان خاص.','Only supported hosted files are checked or copied. Server restrictions can prevent checks. Backups use bandwidth. Keep the folder private.')}</p>
    <div className="desk-line">
      <button className="btn" disabled={busy} onClick={()=>void scan(false)}>{t('فحص الملفات','Check files')}</button>
      <button className="btn" onClick={exportCatalog}>{t('تنزيل الفهرس','Download catalog')}</button>
      {pick&&<button className="btn" disabled={busy} onClick={()=>void scan(true)}>{t('نسخ الفهرس والملفات لمجلد','Back up catalog and files to folder')}</button>}
      {pick&&<button className="btn" disabled={busy} onClick={()=>void choose()}>{t('فحص نسخة محلية','Verify local backup')}</button>}
      {busy&&abort.current&&<button className="btn" onClick={()=>abort.current?.abort()}>{t('إيقاف','Stop')}</button>}
    </div>
    {archives&&<div className="desk-line">{archives.names.map(name=><button className="btn" disabled={busy} key={name} onClick={()=>void check(name)}>{t('تحقق من النسخة','Check backup')} · {name.slice(0,8)}</button>)}</div>}
    {issues.map((title,i)=><p key={i} style={{overflowWrap:'anywhere'}}>{title}</p>)}
  </details>
}
