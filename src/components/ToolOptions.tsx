import {createContext,useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {ticket} from '../lib/studentSessionPreview';
import type {Lang} from '../types';

const defaults={desk:true,downloads:true,topics:true,reader:true};
export const ToggleContext=createContext(defaults);
type Flags=typeof defaults;
export function useOptions(user?:string){
  const [config,setConfig]=useState<{flags:Flags;version:string}>();
  useEffect(()=>{
    setConfig(undefined);
    if(!user)return;
    const c=new AbortController();
    void (async()=>{
      const headers=new Headers({apikey:import.meta.env.VITE_SUPABASE_ANON_KEY});
      const proof=ticket(user);
      if(proof)headers.set('X-Study-Session',proof);
      else {
        const token=(await supabase?.auth.getSession())?.data.session?.access_token;
        if(token)headers.set('Authorization','Bearer '+token);
      }
      return fetch('/api/student-tools',{headers,signal:c.signal});
    })().then(async r=>{
      if(!r.ok)return;
      const value=await r.json();
      if(!c.signal.aborted&&value?.flags&&typeof value.version==='string')setConfig(value);
    }).catch(()=>{});
    return ()=>c.abort();
  },[user]);
  return {config,setConfig};
}
export function ToolOptions({lang,options}:{lang:Lang;options:ReturnType<typeof useOptions>}){
  const t=(a:string,b:string)=>lang==='ar'?a:b;
  const {config,setConfig}=options;
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const labels={desk:t('لوحة الطالب','Student desk'),downloads:t('تخصيص الدراسة والتنزيلات','Preferences and downloads'),topics:t('تصنيفات الدردشة','Chat topics'),reader:t('مساعد القراءة المحلي','Local reading assistant')};
  async function change(key:keyof Flags){
    if(!config||busy||!confirm(t('تغيير ظهور الأداة للجميع؟','Change visibility for everyone?')))return;
    setBusy(true);
    try{
      const token=(await supabase?.auth.getSession())?.data.session?.access_token;
      if(!token)throw Error();
      const r=await fetch('/api/student-tools',{method:'PUT',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({version:config.version,flags:{...config.flags,[key]:!config.flags[key]}})});
      if(!r.ok)throw Error();
      setConfig(await r.json());setMessage(t('تم الحفظ. يظهر التغيير عند تحديث الصفحة.','Saved. Changes apply on reload.'));
    }catch{setMessage(t('تعذّر الحفظ. حدّث الصفحة وتحقق من صلاحية المدير.','Could not save. Reload and check administrator access.'))}
    finally{setBusy(false)}
  }
  return <details className="desk-summary eng-options"><summary>{t('ظهور أدوات الطلاب','Student tool visibility')}</summary>
    {!config?<p>{t('الإعدادات غير متاحة حالياً','Settings unavailable')}</p>:<div className="desk-line">
      {(Object.keys(labels) as (keyof Flags)[]).map(k=><button key={k} className="btn" aria-pressed={config.flags[k]} disabled={busy} onClick={()=>void change(k)}>{labels[k]} · {config.flags[k]?t('ظاهر','Visible'):t('مخفي','Hidden')}</button>)}
    </div>}
    <span role="status">{message}</span>
  </details>
}
