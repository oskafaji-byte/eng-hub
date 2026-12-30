import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {onRequest as upload} from '../functions/api/r2-upload.js'
const src=readFileSync('functions/api/accounts.js','utf8').replace(/^import .*$/gm,'').replace('export async function onRequest','async function onRequest')
test('staff operations protect peers, check credentials, randomize resets and revoke sessions',async()=>{
 const id='aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa'
 const user={id:'actor',email:'test@example.invalid',app_metadata:{enghub_role:'admin'}}
 let role='admin',deletes=0,revoked=0
 const admin={getUserById:async()=>({data:{user:{id,app_metadata:{enghub_role:role}}}}),
 deleteUser:async()=>{deletes++;return {}},updateUserById:async(_,a)=>{assert(a.app_metadata.enghub_reset_until>Date.now());return {}}}
 const auth={admin,getUser:async()=>({data:{user}}),signInWithPassword:async({password})=>({data:{user,session:password==='mock'}}),signOut:async()=>{}}
 const db={auth,from:()=>({insert:async()=>({})}),rpc:async()=>{revoked++;return {}}}
 const handler=Function('createClient','serviceFetch',src+';return onRequest')(()=>db,fetch)
 const run=(currentPassword,action='deleteStaff')=>handler({env:{SUPABASE_URL:'https://example.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake'},request:new Request('https://example.invalid/api/accounts',{method:'POST',headers:{Authorization:'Bearer mock'},body:JSON.stringify({action,id,currentPassword})})})
 assert.equal((await run('mock')).status,404)
 role='teacher'
 assert.equal((await run('bad')).status,403)
 assert.equal(deletes,0)
 assert.equal((await run('mock')).status,200)
 assert.equal(deletes,1)
 role='chapter_representative'
 assert.equal((await run(null,'resetStaffPassword')).status,400)
 assert.equal((await run('bad','resetStaffPassword')).status,403)
 const reset=async()=> (await run('mock','resetStaffPassword')).json()
 assert.notEqual((await reset()).temporary,(await reset()).temporary)
 assert.equal(revoked,2)
})
test('file gate rejects missing authorization and invalid files before storage',async()=>{
 const run=(name,data)=>upload({data,env:{R2_PUBLIC_BASE_URL:'https://example.invalid',MATERIALS_BUCKET:{}},request:new Request('https://example.invalid/api/r2-upload',{method:'POST',body:'bad',headers:{'Content-Length':'3','X-Material-Path':name}})})
 assert.equal((await run('1-a-x.pdf',{})).status,403)
 for(const name of ['1-a-x.exe','1-a-x.pdf'])assert.equal((await run(name,{verifiedFileAdmin:'test'})).status,400)
})

import {matchesLecture,verifyLarge} from '../server/lecture-format.js'
test('file signature and size must match before linking a lecture',async()=>{
 const bytes=new TextEncoder().encode('%PDF-1.7')
 const size=50000000
 const bucket={get:async(k,o)=>{assert.equal(o.range.length,1024);return {size,arrayBuffer:async()=>bytes.buffer}}}
 assert.equal(await verifyLarge(bucket,'test.pdf',size),true)
 assert.equal(await verifyLarge(bucket,'test.pdf',size+1),false)
 assert.equal(await verifyLarge(bucket,'test.png',size),false)
 assert.equal(await verifyLarge({get:async()=>null},'test.pdf',size),false)
 assert.equal(matchesLecture('test.docx',Uint8Array.of(80,75,3,4)),true)
 assert.equal(matchesLecture('test.txt',Uint8Array.of(77,90)),false)
})
