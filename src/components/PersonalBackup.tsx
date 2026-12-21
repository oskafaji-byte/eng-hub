import {periodKey,period} from '../lib/period'
import { karbalaDay } from '../lib/karbalaTime';
import {useState} from 'react';
import type {Lang,Material} from '../types';
import {notesKey} from './ReaderNotes';

function validValue(key:string,raw:string){
  const data=JSON.parse(raw);
  if(key.endsWith(':clips'))return Array.isArray(data)&&data.every(c=>c&&typeof c.id==='string'&&Number.isInteger(c.page)&&c.page>0&&typeof c.text==='string'&&typeof c.question==='string'&&['#fbd466','#75dbbf','#b7b3ff'].includes(c.color)&&Number.isFinite(c.due)&&Number.isInteger(c.level)&&c.level>=0&&c.level<=5)
  if(key.endsWith(':favorites'))return Array.isArray(data)&&data.every(x=>typeof x==='string');
  if(key.endsWith(':agenda'))return Array.isArray(data)&&data.every(x=>x&&typeof x.id==='string'&&typeof x.title==='string'
    &&x.title.length<=120&&typeof x.done==='boolean'&&(x.deleted===undefined||typeof x.deleted==='boolean')
    &&typeof x.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)
    &&[x.start,x.end].every(v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v))&&x.start<x.end);
  if(key.includes(']:highlight:'))return Array.isArray(data)&&data.every(r=>r&&
    [r.x,r.y,r.width,r.height].every(n=>Number.isFinite(n)&&n>=0&&n<=100)&&
    ['#ffe000','#00db90','#fc5999'].includes(r.color));
  if(!data||typeof data!=='object'||Array.isArray(data))return false;
  return Object.entries(data).every(([p,v])=>{
    const n=v as Record<string,unknown>;
    return /^[1-9]\d{0,6}$/.test(p)&&n&&typeof n.text==='string'&&n.text.length<=3000&&
      typeof n.star==='boolean'&&typeof n.color==='string'&&/^(#[a-fA-F0-9]{6})?$/.test(n.color)&&
      (n.deleted===undefined||typeof n.deleted==='boolean');
  });
}
export function PersonalBackup({user,lang,files}:{user:string;lang:Lang;files:Material[]}){
  const t=(a:string,b:string)=>lang==='ar'?a:b;
  const [status,setStatus]=useState('');
  function allowed(){
    const keys=new Set(files.map(f=>notesKey(user,f.id,f.fileUrl)));
    return (key:string)=>key===periodKey('enghub-study:')+user+':favorites'||keys.has(key)||(key.endsWith(':clips')&&keys.has(key.slice(0,-6)))||
      [1,2,3,4,5,6].some(stage=>key===periodKey('enghub-study:')+user+':'+stage+':agenda')||
      (/\]:highlight:[1-9]\d{0,6}$/.test(key)&&keys.has(key.slice(0,key.lastIndexOf(':highlight:'))));
  }
  function backup(){
    try{
      const entries=Object.keys(localStorage).filter(allowed()).map(k=>[k,localStorage.getItem(k)]);
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,period,user,entries})],{type:'application/json'}));
      a.download='EngHub-private-'+period+'-'+karbalaDay(Date.now())+'.json';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      setStatus(t('عدد السجلات في النسخة','Records in export')+' · '+entries.length);
    }catch{setStatus(t('تعذّر التصدير','Export failed'))}
  }
  async function restore(file:File){
    const added:string[]=[];
    try{
      if(file.size>15*1024*1024)throw Error();
      const data=JSON.parse(await file.text());
      if((data.period??"morning")!==period||data.user!==user||data.version!==1||!Array.isArray(data.entries))throw Error();
      const accept=allowed();
      const pending=new Map<string,string>();
      for(const entry of data.entries){
        if(!Array.isArray(entry)||entry.length!==2)throw Error();
        const [key,raw]=entry;
        if(typeof key!=='string'||typeof raw!=='string')throw Error();
        if(!accept(key)||localStorage.getItem(key)!==null)continue;
        if(!validValue(key,raw))throw Error();
        pending.set(key,raw);
      }
      if(pending.size&&!window.confirm(t('استرجاع السجلات المفقودة فقط؟','Restore missing records only?')+' '+pending.size))return;
      for(const [key,value] of pending){localStorage.setItem(key,value);added.push(key)}
      setStatus(t('استُرجع','Restored')+' '+added.length+' · '+t('تُرك دون تغيير','Skipped')+' '+(data.entries.length-added.length));
    }catch{
      for(const key of added)localStorage.removeItem(key);
      setStatus(t('تعذّر الاسترجاع. تحقق من الحساب والملف والمساحة.','Restore failed. Check account, file and free space.'));
    }
  }
  return <details className="desk-summary"><summary>{t('نسخة احتياطية شخصية','Personal backup')}</summary>
    <p>{t('تحتوي النسخة على الجلسات والواجبات والملاحظات والتظليل والمقتطفات والبطاقات الشخصية والمفضلة وروابط الملفات. احتفظ بها بمكان خاص. الاسترجاع لنفس الحساب ولا يستبدل السجلات الموجودة.','Includes sessions, tasks, notes, highlights, excerpts, personal cards, favorites and file URLs. Keep private. Restore to the same account without overwriting existing records.')}</p>
    <button className="btn" onClick={backup}>{t('تنزيل النسخة','Download backup')}</button>
    <label>{t('استرجاع نسخة','Restore backup')}<input type="file" accept=".json" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void restore(f)}}/></label>
    <p role="status">{status}</p>
  </details>
}
