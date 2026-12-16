import {spawnSync} from 'node:child_process';
import {createReadStream, existsSync, mkdirSync, renameSync, writeFileSync, readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join,basename} from 'node:path';
import {homedir} from 'node:os';

const bin=process.env.ENGHUB_PG_BIN||'D:/laragon/bin/postgresql/postgresql-17.0-1/bin';
function run(tool,args,env=process.env){
  const local=join(bin,tool+(process.platform==='win32'?'.exe':''));
  const result=spawnSync(existsSync(local)?local:tool,args,{stdio:'inherit',env,windowsHide:true});
  if(result.error||result.status!==0)throw Error(tool+' failed. Check the installed PostgreSQL version and connection.');
}
async function checksum(file){
  const hash=createHash('sha256');
  for await(const chunk of createReadStream(file))hash.update(chunk);
  return hash.digest('hex');
}
async function verify(file){
  const expected=readFileSync(file+'.sha256','utf8').trim().split(/\s+/)[0];
  if(expected!==await checksum(file)) throw Error('Checksum mismatch');
  run('pg_restore',['--file',process.platform==='win32'?'NUL':'/dev/null',file]);
  console.log('Archive readable and checksum verified.');
}
async function main(){
  const [action,arg]=process.argv.slice(2);
  if(action==='verify'&&arg)return verify(resolve(arg));
  if(action!=='create')throw Error('Use create [private directory] or verify <archive>.');
  const {PGHOST,PGUSER,PGDATABASE}=process.env;
  if(!PGHOST||!PGUSER||!PGDATABASE||!/^[\w.-]+$/.test(PGDATABASE))throw Error('Set PGHOST, PGUSER and PGDATABASE first. See DATABASE_BACKUP.md.');
  const dir=resolve(arg||join(homedir(),'EngHub-private'));
  mkdirSync(dir,{recursive:true,mode:0o700});
  const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Baghdad',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date()).replace(/[ :]/g,'-');
  const file=join(dir,'EngHub-'+date+'-'+randomUUID()+'.dump');
  const draft=file+'.partial';
  const local=['localhost','127.0.0.1','::1'].includes(PGHOST);
  const env={...process.env,PGCONNECT_TIMEOUT:'15',PGSSLMODE:local?'prefer':'verify-full'};
  run('pg_dump',['--format=custom','--file',draft,'--no-password', '--lock-wait-timeout=20s'].filter(v=>v!=='--no-password'||Boolean(env.PGPASSFILE||env.PGPASSWORD)),env);
  run('pg_restore',['--file',process.platform==='win32'?'NUL':'/dev/null',draft]);
  const sum=await checksum(draft);
  renameSync(draft,file);
  writeFileSync(file+'.sha256',sum+'  '+basename(file)+'\n',{flag:'wx',mode:0o600});
  console.log('Archive created:',file);
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
