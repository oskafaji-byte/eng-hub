import {passage} from './sanadPassage';
import type {Material} from '../types';
import {getOfflineCachedBlobUrl} from './offlineCache';
import {loadPdfLibrary} from './pdfMetadata';

export async function searchSaved(files:Material[],terms:string[],signal:AbortSignal,progress:(title:string)=>void){
 const pdf=await loadPdfLibrary();
 const hits:{file:Material;page:number;quote:string;score:number}[]=[];
 let skipped=0,blank=0;
 for(const file of files){
  if(signal.aborted)break;
  progress(file.title);
  const url=await getOfflineCachedBlobUrl(file.fileUrl);
  if(!url){skipped++;continue}
  try{
   if(signal.aborted)break;
   const task=pdf.getDocument({url});
   const stop=()=>{void task.destroy().catch(()=>{})};
   signal.addEventListener('abort',stop,{once:true});
   try{
    const doc=await task.promise;
    for(let page=1;page<=doc.numPages&&!signal.aborted;page++){
     const p=await doc.getPage(page);
     try{
      const text=(await p.getTextContent()).items.map(i=>'str' in i?i.str:'').join(' ');
      if(!text.trim()){blank++;continue}
      const hit=passage(text,terms);
      if(hit){
       hits.push({...hit,file,page});
       hits.sort((a,b)=>b.score-a.score);
       hits.splice(3);
      }
     }finally{p.cleanup()}
    }
   }finally{
    signal.removeEventListener('abort',stop);
    if(!signal.aborted)await task.destroy();
   }
  }catch{skipped++}
  finally{URL.revokeObjectURL(url)}
 }
 return {hits,skipped,blank};
}
