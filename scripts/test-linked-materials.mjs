import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
// Set PGLITE_PATH to a local @electric-sql/pglite installation for this isolated SQL test.
import test from 'node:test'
const require=createRequire(import.meta.url)
let engine=process.env.PGLITE_PATH
if(!engine){try{engine=require.resolve('@electric-sql/pglite')}catch{}}
test('Linked material migration', {skip:engine?false:'Set PGLITE_PATH to run the isolated database test'},async()=>{
const {PGlite}=require(engine)
const db=new PGlite()
const run=async s=>(await db.query(s)).rows[0]
await db.exec(`create role anon; create role authenticated;
create schema auth;
create table auth.users(id uuid,raw_app_meta_data jsonb);
insert into auth.users values(gen_random_uuid(),'{"enghub_role":"admin"}');
create function auth.uid() returns uuid language sql as 'select id from auth.users';
create function enghub_admin_write() returns boolean language sql as 'select true';
create function enghub_session_allowed() returns boolean language sql as 'select true';
create table subjects(id uuid default gen_random_uuid() primary key,stage int,semester int,name_ar text,code text,name_en text,color text);
create table eve_subjects(like subjects including all);
create table materials(id uuid default gen_random_uuid() primary key,subject_id uuid,category text,title text,description text,file_url text,file_type text,file_size_kb int,tags text[],ai_summary text);
create table eve_materials(like materials including all);
insert into subjects(stage,semester,name_ar) values(1,1,'Math');
insert into eve_subjects(stage,semester,name_ar) values(1,1,'Math');
insert into materials(subject_id,title,file_url,file_size_kb) select id,'A','https://example.org/a',100 from subjects;
insert into eve_materials(subject_id,title,file_url,file_size_kb) select id,'A','https://example.org/a',100 from eve_subjects;`)
await db.exec(readFileSync('supabase/migrations/20261223152000_link_period_materials.sql','utf8'))
assert.equal((await run('select enghub_link_stats(false) as s')).s.kb,100)
const save=(eve,detach,url='a',change=false)=>run(`select enghub_save_lecture(${eve},id,'https://example.org/${url}',true,${detach},jsonb_build_object('subjectId',subject_id,'title','B','tags','[]'::jsonb,'category','notes') ${change?`|| '{"fileUrl":"https://example.org/b","fileSizeKb":80,"fileType":"pdf"}'::jsonb`:''}) from ${eve?'eve_':''}materials where file_url='https://example.org/${url}'`)
await save(true,false,'a',true)
assert.equal((await run('select title from materials')).title,'B')
assert.equal((await run('select enghub_link_stats(false) as s')).s.kb,80)
await save(false,true,'b')
assert.equal((await run('select enghub_link_stats(true) as s')).s.linked.length,0)
for(const eve of [false,true]){
 const prefix=eve?'eve_':''
 await db.exec(`insert into ${prefix}materials(subject_id,title,file_url,file_size_kb) select id,'New','https://example.org/${prefix}x',10 from ${prefix}subjects`)
 const copy=()=>run(`select enghub_copy_course(${eve},id,null) as c from ${prefix}subjects`)
 assert.equal((await copy()).c.copied,1)
 assert.equal((await copy()).c.copied,0)
}
assert.equal((await run('select enghub_link_stats(true) as s')).s.linked.length,2)
await db.exec("delete from materials where title='New';update auth.users set raw_app_meta_data='{}'")
assert.equal((await run("select count(*)::int as n from eve_materials where title='New'")).n,2)
await assert.rejects(save(true,false,'b'),/denied/)
await assert.rejects(run('select enghub_link_stats(false)'),/denied/)
await db.close()
console.log('PASS backfill, shared size, replacement, unlink, bidirectional copy, duplicate skip, deletion and permissions')

})
