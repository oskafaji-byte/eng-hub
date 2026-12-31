// Local catalog recovery drill. No connection to the production database.
import {createReadStream} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {randomBytes,randomInt,createHash} from 'node:crypto'
import {homedir} from 'node:os'
import {join,dirname,basename} from 'node:path'
import {writeFileSync,unlinkSync,mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
const root=join(homedir(),'EngHub-private')
const file=join(root,readdirSync(root).filter(n=>/^EngHub-.*\.dump$/.test(n)).sort().at(-1)||'missing')
if(createHash('sha256').update(readFileSync(file)).digest('hex')!==readFileSync(file+'.sha256','utf8').split(/\s/)[0])throw Error('Archive mismatch')
if(process.argv.includes('--verify-files')){
 const folder=join(root,'LectureFiles')
 const entries=JSON.parse(readFileSync(join(folder,basename(file)+'.json'),'utf8'))
 let verified=0,references=0
 for(const entry of entries){
   if(entry.status==='reference'){references++;continue}
   if(!entry.name||!/^[a-z0-9-]+[.][a-z0-9]+$/i.test(entry.name)||!entry.sha256)throw Error('Invalid file manifest')
   const hash=createHash('sha256')
   try{for await(const chunk of createReadStream(join(folder,entry.name)))hash.update(chunk)}
   catch{throw Error('Unreadable file')}
   if(hash.digest('hex')!==entry.sha256)throw Error('File checksum mismatch')
   verified++
 }
 console.log('Verified local files:',verified,'External references:',references)
}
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
 if(process.argv.includes('--transition')){
   const load=p=>readFileSync(new URL(p,import.meta.url),'utf8')
   const test=[load('session-fixture.sql'),load('cutover-fixture.sql'),load('../supabase/migrations/20261223120000_invite_throttle.sql'),load('../supabase/migrations/20261229184000_student_transition.sql'),load('../supabase/migrations/20261229184600_invite_health.sql'),load('../supabase/migrations/20261229191500_daily_protection.sql'),'grant truncate,trigger,references on table public.platform_settings, public.announcements, public.subjects, public.materials, public.study_guides, public.weekly_classes, public.room_layouts, public.eve_platform_settings, public.eve_announcements, public.eve_subjects, public.eve_materials, public.eve_study_guides, public.eve_weekly_classes, public.eve_room_layouts to anon;',load('../supabase/migrations/20261229192500_guest_minimum.sql'),load('../supabase/migrations/20261230210000_protection_history.sql'),"create schema storage; create table storage.objects(bucket_id text); create table public.enghub_admin_activity(actor uuid,area text,action text,record_id text);",load('../supabase/migrations/20261230220000_emergency_recovery.sql'),load('emergency-assert.sql'),load('security-device-fixture.sql'),load('../supabase/migrations/20261230230000_security_devices.sql'),load('security-device-assert.sql'),load('seat-fixture.sql'),load('../supabase/migrations/20261231060000_cutover_review.sql'),load('cutover-assert.sql')].join('\n')
   for(const date of ['2099-01-01','2001-01-01']){
     try{run('psql',['-X','-v','ON_ERROR_STOP=1','-f','-'],test.replaceAll('2027-01-01',date))}catch(e){console.error(e.stderr.split('\n').slice(0,3));throw e}
   }
   console.log('Transition before/after passed')
 }
 if(process.argv.includes('--student-session')){
  const test=['session-fixture.sql','student-session.local.sql','session-assertions.sql'].map(p=>readFileSync(new URL(p,import.meta.url),'utf8')).join('\n')
  try{run('psql',['-X','-v','ON_ERROR_STOP=1','-f','-'],test)}catch(err){console.error(String(err.stderr).split('\n')[0].slice(0,150));throw err}
  console.log('Local student session checks passed')
 }
 if(process.argv.includes('--check-signup')){
   const ddl=readFileSync(new URL('../supabase/migrations/20261227212000_require_staff_role.sql',import.meta.url),'utf8')
   run('psql',['-X','-v','ON_ERROR_STOP=1','-f','-'],"begin;\ncreate schema auth;\ncreate role anon;\ncreate role authenticated;\ncreate table auth.users(id int primary key,raw_app_meta_data jsonb,raw_user_meta_data jsonb);\ninsert into auth.users values(0,null,null);\n"+ddl+"\nupdate auth.users set raw_user_meta_data='{}' where id=0;\ninsert into auth.users values(1,'{\"enghub_role\":\"admin\"}',null),(2,'{\"enghub_role\":\"teacher\"}',null),(3,'{}',null);\nupdate auth.users set raw_app_meta_data='{\"enghub_role\":\"chapter_representative\"}' where id=3;\nset constraints all immediate;\ndo $$begin\n begin\n  insert into auth.users values(4,null,'{\"enghub_role\":\"admin\"}');\n  raise exception 'Unexpected acceptance';\n exception when check_violation then null;\n end;\n begin\n  insert into auth.users values(5,'{\"enghub_role\":\"guest\"}',null);\n  raise exception 'Unexpected acceptance';\n exception when check_violation then null;\n end;\n if (select count(*) from auth.users)<>4 then raise exception 'Roster mismatch';end if;\nend$$;\nrollback;")
   console.log('signup checks passed')
 }
 const full=process.argv.includes('--app-data')
 const listing=run('pg_restore',['-l',file]).split(/\r?\n/)
 if(process.argv.includes('--service-data')){
   const services=['auth','storage','enghub_learning','enghub_pairs','enghub_login']
   const selected=listing.filter(line=>/^\d+; \d+ \d+ (SCHEMA -|TABLE|TYPE|SEQUENCE|TABLE DATA|SEQUENCE SET) (auth|storage|enghub_learning|enghub_pairs|enghub_login) /.test(line))
   const manifest=join(temp,'services.list')
   writeFileSync(manifest,selected.join('\n')+'\n')
   const args=['--no-owner','--no-privileges','-L',manifest,file]
   const ddl=run('pg_restore',['-s','-f','-',...args]).replace(/^ALTER TABLE ONLY \w+\.\w+ ALTER COLUMN "?\w+"? SET \(pg_attver=\d+\);\r?$/gm,'')
   try{run('psql',['-X','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-f','-'],ddl)}catch(e){
    const m=String(e.stderr).match(/stdin>:(\d+):.*?([0-9][A-Z0-9]{4}):/)
    if(m)console.error('Service schema line / SQLSTATE',m[1],m[2])
    throw e
   }
   run('pg_restore',['--exit-on-error','-a','-d','postgres',...args])
   for(const schema of services){
     const expected=selected.filter(l=>l.includes(' TABLE DATA '+schema+' ')).length
     const result=run('psql',['-XAt','-v','ON_ERROR_STOP=1','-c',"select count(*) from pg_tables where schemaname='"+schema+"'"]).trim()
     if(!expected||Number(result)!==expected)throw Error('Service inventory mismatch')
     console.log('Restored tables',schema,expected)
   }
   const orphans=run('psql',['-XAt','-v','ON_ERROR_STOP=1','-c','select (select count(*) from auth.identities i left join auth.users u on u.id=i.user_id where u.id is null)+(select count(*) from storage.objects o left join storage.buckets b on o.bucket_id=b.id where b.id is null)']).trim()
   if(orphans!=='0')throw Error('Unlinked service metadata')
   console.log('Service reference checks passed')
 }
 const tables=listing.flatMap(line=>line.match(/^\d+; \d+ \d+ TABLE DATA public ([a-z_][a-z0-9_]*) /)?.slice(1)??[])
 if(full&&(!tables.length||tables.length!==listing.filter(line=>line.includes(' TABLE DATA public ')).length))throw Error('Unexpected archive')
 const filters=full?['--no-owner','--no-privileges','-n','public',...tables.flatMap(name=>['-t',name]),file]:['--no-owner','--no-privileges','-n','public','-t','subjects','-t','materials','-t','eve_subjects','-t','eve_materials',file]
 if(full){
  const validator=listing.find(line=>line.includes(' FUNCTION public enghub_valid_study_question(jsonb) '))
  if(!validator)throw Error('Validator missing')
  const list=join(temp,'validator.list')
  writeFileSync(list,validator+'\n')
  run('pg_restore',['--no-owner','--no-privileges','--exit-on-error','-L',list,'-d','postgres',file])
 }
 const schema=run('pg_restore',['-s','-f','-',...filters]).replace(/^ALTER TABLE ONLY public\.[a-z_0-9]+ ALTER COLUMN "?\w+"? SET \(pg_attver=\d+\);\r?$/gm,'')
 try{run('psql',['-X','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-f','-'],schema)}catch(err){
   const match=String(err.stderr).match(/stdin>:(\d+):.*?([0-9][A-Z0-9]{4}):/)
   if(match)console.error('Schema line / SQLSTATE',match[1],match[2])
   throw err
 }
 run('pg_restore',['--exit-on-error','-a','-d','postgres',...filters])
 if(full){
   const restored=run('psql',['-XAt','-v','ON_ERROR_STOP=1','-c',"select count(*) from pg_tables where schemaname='public'"]).trim()
   if(+restored!==tables.length)throw Error('Table inventory mismatch')
   console.log('Application tables restored:',restored)
 }
 for(const p of ['','eve_']){
   const result=run('psql',['-XAt','-v','ON_ERROR_STOP=1','-c','select (select count(*) from '+p+'subjects),count(*),count(*) filter(where s.id is null) from '+p+'materials m left join '+p+'subjects s on s.id=m.subject_id']).trim()
   if(!/^\d+\|\d+\|0$/.test(result))throw Error()
   console.log(p||'morning',result)
 }
}catch(e){
 console.error('Restore drill failed at',phase,e.code||e.status||'check',String(e.stderr||'').match(/syntax error|unknown parameter|unrecognized configuration parameter|not supported|password authentication failed|permission denied|could not open file|could not start server|invalid locale|no password supplied|does not exist|could not change permissions/i)?.[0]||'')
 process.exitCode=1
}finally{
 if(started)run('pg_ctl',['-D',dir,'-m','fast','-w','stop'])
 if(dirname(temp)===root&&basename(temp).startsWith('restore-check-'))rmSync(temp,{recursive:true,force:true,maxRetries:4})
}
