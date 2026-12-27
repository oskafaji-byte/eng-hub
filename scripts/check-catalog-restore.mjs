// Local catalog recovery drill. No connection to the production database.
import {execFileSync} from 'node:child_process'
import {randomBytes,randomInt,createHash} from 'node:crypto'
import {homedir} from 'node:os'
import {join,dirname,basename} from 'node:path'
import {writeFileSync,unlinkSync,mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
const root=join(homedir(),'EngHub-private')
const file=join(root,readdirSync(root).filter(n=>/^EngHub-.*\.dump$/.test(n)).sort().at(-1)||'missing')
if(createHash('sha256').update(readFileSync(file)).digest('hex')!==readFileSync(file+'.sha256','utf8').split(/\s/)[0])throw Error('Archive mismatch')
const temp=mkdtempSync(join(root,'restore-check-'))
const dir=join(temp,'data')
const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^PG/i.test(k)))
Object.assign(env,{PGHOST:'127.0.0.1',PGPORT:String(randomInt(48000,62000)),PGUSER:'restore_check',PGDATABASE:'postgres',PGPASSWORD:randomBytes(32).toString('hex'),PGCONNECT_TIMEOUT:'5'})
let phase='setup',started=false
function run(name,args,input){
 phase=name
 return execFileSync(join(process.env.ENGHUB_PG_BIN||'D:/laragon/bin/postgresql/postgresql-17.0-1/bin',name+'.exe'),args,{env,windowsHide:true,stdio:name==='pg_ctl'?'ignore':'pipe',input,encoding:'utf8',maxBuffer:8388608,timeout:90000})
}
try{
 const pw=join(temp,'init')
 writeFileSync(pw,env.PGPASSWORD+'\n',{mode:0o600})
 run('initdb',['-D',dir,'-U',env.PGUSER,'-A','scram-sha-256','--pwfile='+pw,'-E','UTF8','--locale=C'])
 unlinkSync(pw)
 run('pg_ctl',['-D',dir,'-l',join(temp,'log'),'-o','-h 127.0.0.1 -p '+env.PGPORT,'-w','start'])
 started=true
 const filters=['--no-owner','--no-privileges','-n','public','-t','subjects','-t','materials','-t','eve_subjects','-t','eve_materials',file]
 const schema=run('pg_restore',['-s','-f','-',...filters]).replace(/^ALTER TABLE ONLY public\.(?:eve_)?(?:subjects|materials) ALTER COLUMN \w+ SET \(pg_attver=\d+\);\r?$/gm,'')
 run('psql',['-X','-v','ON_ERROR_STOP=1','-f','-'],schema)
 run('pg_restore',['--exit-on-error','-a','-d','postgres',...filters])
 for(const p of ['','eve_']){
   const result=run('psql',['-XAt','-v','ON_ERROR_STOP=1','-c','select (select count(*) from '+p+'subjects),count(*),count(*) filter(where s.id is null) from '+p+'materials m left join '+p+'subjects s on s.id=m.subject_id']).trim()
   if(!/^\d+\|\d+\|0$/.test(result))throw Error()
   console.log(p||'morning',result)
 }
}catch(e){
 console.error('Restore drill failed at',phase,e.code||e.status||'check',String(e.stderr||'').match(/password authentication failed|permission denied|could not open file|could not start server|invalid locale|no password supplied|does not exist|could not change permissions/i)?.[0]||'')
 process.exitCode=1
}finally{
 if(started)run('pg_ctl',['-D',dir,'-m','fast','-w','stop'])
 if(dirname(temp)===root&&basename(temp).startsWith('restore-check-'))rmSync(temp,{recursive:true,force:true,maxRetries:4})
}
