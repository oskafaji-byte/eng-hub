import {serverBrowser} from '../lib/studentSessionPreview'
import {useState} from 'react';
import {supabase} from '../lib/supabase';
import {scopeName} from '../lib/period';
import type {UserProfile,Lang} from '../types';

type Room={id:string;title:string;description:string;subject:string};
export function DiscussionSearch({user,stage,subject,search,lang}:{user:UserProfile;stage:number;subject:string;search:string;lang:Lang}){
 const [rooms,set]=useState<Room[]>();
 const [busy,wait]=useState(false);
 const [failed,fail]=useState(false);
 const t=(a:string,b:string)=>lang==='ar'?a:b;
 async function find(){
  wait(true);fail(false);
  try{
   if(!supabase)throw Error();
   const {data,error}=await supabase.rpc(scopeName('enghub_topics'),{
    device:user.cloudAccount?null:serverBrowser(user.id),level_id:stage,op:'list',args:{room:null,offset:0}
   });
   if(error||!Array.isArray(data?.rooms))throw Error();
   set(data.rooms.filter((r:Room)=>(!subject||r.subject===subject)&&
    [r.title,r.description].join(' ').toLowerCase().includes(search)));
  }catch{fail(true)}finally{wait(false)}
 }
 return <div>
  <button type="button" className="btn" disabled={busy} onClick={find}>{busy?'…':t('بحث بعناوين المناقشات ووصفها','Search discussion titles and descriptions')}</button>
  <span role="status">{failed?t('تعذّر تحميل المناقشات','Could not load discussions'):rooms?' · '+rooms.length:''}</span>
  {rooms?.map(r=><details key={r.id}><summary>{r.title}</summary>{r.description}</details>)}
 </div>
}
