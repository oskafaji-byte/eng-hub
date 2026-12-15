import type {Material} from '../types';
import {supabase} from './supabase';
import {readStudyData,saveStudyData} from './study';

const marker='__enghub_trash_v1:';
export function trashedAt(m:Material){
  const tag=m.tags.find(v=>v.startsWith(marker)&&/^\d{13}$/.test(v.slice(marker.length)));
  return tag?Number(tag.slice(marker.length)):0;
}
export async function setTrashed(m:Material,trash:boolean){
  const tags=m.tags.filter(v=>!v.startsWith(marker));
  if(trash)tags.push(marker+Date.now());
  if(supabase){
    const {error,data}=await supabase.from('materials').update({tags}).eq('id',m.id).eq('file_url',m.fileUrl)
      .eq('tags','{'+m.tags.map(v=>JSON.stringify(v)).join(',')+'}').select('id').single();
    if(error||!data)throw error??new Error('Update not confirmed');
  }
  return tags;
}
export async function stillInTrash(m:Material){
  if(!supabase)return true;
  const {data,error}=await supabase.from('materials').select('id,tags,file_url').eq('id',m.id).single();
  if(error||!data||data.file_url!==m.fileUrl||JSON.stringify(data.tags)!==JSON.stringify(m.tags))return false;
  if(!m.fileUrl)return true;
  const {count,error:failed}=await supabase.from('materials').select('id',{head:true,count:'exact'}).eq('file_url',m.fileUrl);
  return !failed&&count===1;
}
type Entry={time:number;action:'trash'|'restore'|'purge';title:string};
export function historyFor(id:string){
  return readStudyData<Entry[]>('enghub-log:'+id,[]);
}
export function recordChange(user:string,m:Material,action:Entry['action']){
  saveStudyData('enghub-log:'+user,[{time:Date.now(),title:m.title,action},...historyFor(user)].slice(0,100));
}
