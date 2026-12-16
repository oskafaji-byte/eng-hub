export type BackupPart = {name:string; bytes:number; hashes:string[]};
export type BackupIndex = {format:'enghub-files-1'; parts:BackupPart[]; failed:number; skipped:number; stopped:boolean; total:number};
const chunkSize=4*1024*1024;

export async function describePart(name:string,file:Blob,signal:AbortSignal):Promise<BackupPart>{
  const hashes:string[]=[];
  for(let i=0;i<file.size;i+=chunkSize){
    signal.throwIfAborted();
    const data=await file.slice(i,i+chunkSize).arrayBuffer();
    const digest=await crypto.subtle.digest('SHA-256',data);
    hashes.push(Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join(''));
  }
  if(!hashes.length)throw Error('Empty file');
  return {name,bytes:file.size,hashes};
}

export async function verifyParts(index:BackupIndex,token:string,read:(name:string)=>Promise<Blob>,signal:AbortSignal,progress:(done:number,total:number)=>void){
  if(index?.format!=='enghub-files-1'||!Array.isArray(index.parts)||!index.parts.length||
    ![index.skipped,index.failed,index.total].every(n=>Number.isSafeInteger(n)&&n>=0)||
    typeof index.stopped!=='boolean'||index.parts[0]?.name!==token+'-catalog.json'||
    (!index.stopped&&index.parts.length-1+index.skipped+index.failed!==index.total))throw Error('Invalid index');
  const names=new Set<string>();
  const missing:string[]=[],changed:string[]=[];
  for(const part of index.parts){
    signal.throwIfAborted();
    if(typeof part?.name!=='string'||!part.name.startsWith(token+'-')||!/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/.test(part.name)||
      names.has(part.name)||!Array.isArray(part.hashes)||part.hashes.length!==Math.ceil(part.bytes/chunkSize))throw Error('Invalid entry');
    names.add(part.name);
    try{
      const file=await read(part.name);
      if(file.size!==part.bytes||JSON.stringify((await describePart(part.name,file,signal)).hashes)!==JSON.stringify(part.hashes))changed.push(part.name);
    }catch{signal.throwIfAborted();missing.push(part.name)}
    progress(names.size,index.parts.length);
  }
  return {missing,changed};
}
