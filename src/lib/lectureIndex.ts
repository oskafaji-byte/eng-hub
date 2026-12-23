import {useEffect, useState} from 'react';
import {period} from './period';
import {supabase} from './supabase';
import type {Material} from '../types';

type Index = {user:string; files:number; kb:number; linked:Set<string>};
export function useLectureIndex(user:string | undefined, materials:Material[], adminPage:boolean) {
  const [index,setIndex]=useState<Index>();
  useEffect(()=>{
    const client=supabase;
    if(!client || !user) { setIndex(undefined); return; }
    let version=0;
    async function refresh(){
      const request=++version;
      const {data,error}=await client!.rpc('enghub_link_stats',{evening:period==='evening'});
      if(request!==version)return;
      setIndex(error || !Array.isArray(data?.linked) ? undefined : {
        user:user!,files:data.files,kb:data.kb,linked:new Set<string>(data.linked)
      });
    }
    void refresh();
    window.addEventListener('enghub-links',refresh);
    window.addEventListener('focus',refresh);
    return ()=>{version++;window.removeEventListener('enghub-links',refresh);window.removeEventListener('focus',refresh)};
  },[user,materials,adminPage]);
  return index?.user===user?index:undefined;
}
