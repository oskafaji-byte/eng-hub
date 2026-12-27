import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createReadStream,createWriteStream,existsSync,mkdirSync,readFileSync,readdirSync,renameSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {pipeline} from 'node:stream/promises';
const root=join(homedir(),'EngHub-private');
const latest=readdirSync(root).filter(x=>/^EngHub-.*\.dump$/.test(x)).sort().pop();
if(!latest)throw Error('Missing archive');
const archive=join(root,latest);
const dest=join(root,'LectureFiles');
mkdirSync(dest,{recursive:true});
async function sha(path){
 const hash=createHash('sha256');
 for await(const bytes of createReadStream(path))hash.update(bytes);
 return hash.digest('hex');
}
if(await sha(archive)!==readFileSync(archive+'.sha256','utf8').split(/\s/)[0])throw Error('Invalid archive');
const jobs=[];
for(const table of ['materials','eve_materials']){
const lines=execFileSync(join(process.env.ENGHUB_PG_BIN||'D:/laragon/bin/postgresql/postgresql-17.0-1/bin','pg_restore.exe'),['-a','-n','public','-t',table,'-f','-',archive],{encoding:'utf8',maxBuffer:128*1024*1024}).split(/\r?\n/);
const cols=lines.find(l=>l.startsWith('COPY public.'+table+' '));
const keys=cols.split('(')[1].split(')')[0].split(', ');
for(const line of lines.slice(lines.indexOf(cols)+1)){
 if(line==='\\.')break;
 const values=line.split('\t');
 const field=k=>values[keys.indexOf(k)];
 const url=field('file_url'),id=field('id');
 if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('Invalid ID');
 jobs.push({id,url,title:(table==='materials'?'صباحي · ':'مسائي · ')+field('title'),type:field('file_type')});
}
}
const report=[];
let failed=0,skipped=0;
async function save({url,id,title,type}){
 if(!url.startsWith('https://rgnxvbioukvckzzvudgi.supabase.co/storage/v1/object/public/materials/')&&!url.startsWith('https://pub-0d3df587499c4e5599e27d1c2bdc7092.r2.dev/')||type==='link'){
  skipped++;report.push({id,title,url,status:'reference'});return;
 }
 const ext=url.split('?')[0].match(/\.([A-Za-z0-9]{1,7})$/)?.[1]||'bin';
 const name=id+'-'+createHash('sha256').update(url).digest('hex').slice(0,12)+'.'+ext;
 const path=join(dest,name);
 for(let i=0;i<3;i++){
  try{
   const prev=existsSync(path+'.sha256')?readFileSync(path+'.sha256','utf8').trim():'';
   if(!prev||!existsSync(path)||await sha(path)!==prev){
    const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(240000)});
    if(res.status!==200||!res.body||res.headers.get('content-type')?.includes('text/html'))throw Error('HTTP '+res.status);
    const hash=createHash('sha256');
    let size=0;
    await pipeline(res.body,async function*(stream){for await(const chunk of stream){size+=chunk.length;hash.update(chunk);yield chunk}},createWriteStream(path+'.partial'));
    const sum=hash.digest('hex');
    if(!size||await sha(path+'.partial')!==sum)throw Error('Verification failed');
    renameSync(path+'.partial',path);writeFileSync(path+'.sha256',sum);
   }
   report.push({id,title,name,sha256:readFileSync(path+'.sha256','utf8').trim()});return;
  }catch(e){if(i===2){failed++;report.push({id,title,status:'failed'});console.log('Download error',e.cause?.code||e.message.slice(0,40))}else await new Promise(r=>setTimeout(r,1500))}
 }
}
const matches=new Map()
for(const job of jobs){
 if(job.type==='link')continue
 if(!matches.has(job.url))matches.set(job.url,[])
 matches.get(job.url).push(job)
}
const unique=jobs.filter(j=>j.type==='link'||matches.get(j.url)[0]===j)
let next=0;
await Promise.all([1,2,3].map(async()=>{while(next<unique.length&&failed<5)await save(unique[next++])}));
for(const row of [...report]){
 const job=unique.find(j=>j.id===row.id&&j.title===row.title)
 if(!job||job.type==='link')continue
 for(const alias of matches.get(job.url).slice(1)){
   report.push({...row,id:alias.id,title:alias.title})
   if(row.status==='reference')skipped++
   if(row.status==='failed')failed++
 }
}
writeFileSync(join(dest,latest+'.json'),JSON.stringify(report,null,2));
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const links=report.map(item=>{
 const label=escape(item.title);
 if(item.name)return '<li><a href="'+escape(item.name)+'">'+label+'</a></li>';
 if(item.status==='reference'&&URL.canParse(item.url)&&['youtube.com','www.youtube.com','youtu.be'].includes(new URL(item.url).hostname)&&item.url.startsWith('https://'))return '<li><a rel="noreferrer" href="'+escape(item.url)+'">'+label+' · YouTube</a></li>';
 return '<li>'+label+' · '+escape(item.status)+'</li>';
});
writeFileSync(join(dest,latest+'.html'),'<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Eng Hub</title><style>body{font:17px/2 system-ui;max-width:780px;margin:2em auto;padding:1em;background:#f6f8fc;color:#182343}ol{background:white;padding:2em 3em;border-radius:16px}li{padding:.4em;border-bottom:1px solid #eee}a{color:#3438b6}</style><h1>فهرس المحاضرات · Eng Hub</h1><p>'+escape(latest.slice(7,17))+' · توقيت كربلاء المقدسة</p><ol>'+links.join('')+'</ol></html>');
console.log({total:jobs.length,verified:report.length-skipped-failed,skipped,failed});
if(failed||report.length!==jobs.length)process.exitCode=1;
