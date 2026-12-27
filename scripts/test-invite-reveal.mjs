import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const source=readFileSync('functions/api/accounts.js','utf8').replace(/^import .*$/gm,'').replace('export async function onRequest','async function onRequest')
test('invite reveal checks role and same user, closes verifier and audits without secrets',async()=>{
  const id='11111111-1111-4111-8111-111111111111'
  let reads=0,closed=0,actor='staff',role='admin',audit
  const user=()=>({id:'staff',email:'test@example.invalid',app_metadata:{enghub_role:role}})
  const auth={getUser:async()=>({data:{user:user()}}),signInWithPassword:async({password})=>({data:{session:password==='dummy',user:{...user(),id:actor}}}),signOut:async()=>{closed++}}
  const db={auth,from:table=>table==='invite_codes'?{select:()=>({eq:()=>({single:async()=>{reads++;return {data:{code:'FAKE'}}}})})}:{insert:async row=>{audit=row;return {}}}}
  const handler=Function('createClient','serviceFetch',source+';return onRequest')(()=>db,fetch)
  const run=password=>handler({env:{SUPABASE_URL:'https://example.invalid',SUPABASE_SERVICE_ROLE_KEY:'dummy'},request:new Request('https://example.invalid/api/accounts',{method:'POST',headers:{Authorization:'Bearer dummy'},body:JSON.stringify({action:'revealInvite',id,password})})})
  role='teacher';assert.equal((await run('dummy')).status,403)
  role='admin';assert.equal((await run('wrong')).status,403)
  actor='other';assert.equal((await run('dummy')).status,403);assert.equal(reads,0)
  actor='staff';const result=await run('dummy')
  assert.equal(result.headers.get('cache-control'),'no-store')
  assert.deepEqual(await result.json(),{code:'FAKE'})
  assert.equal(closed,2)
  assert.deepEqual(audit,{actor:'staff',area:'invite_codes',action:'REVEAL',record_id:id})
})
