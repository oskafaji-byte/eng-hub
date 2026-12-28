import test from 'node:test'
import assert from 'node:assert/strict'
import {onRequest} from '../functions/api/subjects.js'
import {timingSafeEqual} from 'node:crypto'
test('subject audit links outcomes, fails closed and excludes request secrets',async t=>{
 Object.defineProperty(crypto.subtle,'timingSafeEqual',{value:timingSafeEqual,configurable:true})
 t.after(()=>delete crypto.subtle.timingSafeEqual)
 const rows=[]
 let mode, writes=0
 t.mock.method(globalThis,'fetch',async (url,o)=>{
  if(String(url).endsWith('enghub_admin_activity')){
   rows.push(JSON.parse(o.body))
   return new Response(null,{status:mode===503?503:201})
  }
  assert.equal(o.headers['X-Audit-Actor'],'trusted')
  assert.equal(o.headers['X-Audit-Operation'],rows[0].changes.operation[1])
  writes++
  if(mode===0)throw Error('timeout')
  return new Response(null,{status:mode})
 })
 for(mode of [201,409,0,503]){
  rows.length=0
  const request=new Request('https://example.org',{method:'POST',headers:{Authorization:'Bearer fake-secret','X-EngHub-Period':'evening'},body:JSON.stringify({action:'delete',id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'})})
  const response=await onRequest({request,env:{SUPABASE_URL:'https://test.invalid',SUPABASE_SERVICE_ROLE_KEY:'fake-secret',R2_UPLOAD_PASSPHRASE:'fake-secret'},data:{verifiedFileAdmin:'trusted'}})
  assert.equal(response.status,mode===201?200:mode===503?503:502)
  assert.equal(rows[0].actor,'trusted')
  assert.equal(rows[0].area,'eve_subject_admin')
  assert.ok(!JSON.stringify(rows).includes('fake-secret'))
  if(mode===503)continue
  assert.equal(rows[1].action,'DELETE_'+(mode===201?'ACCEPTED':mode?'FAILED':'UNKNOWN'))
  assert.ok(rows[0].changes.operation[1])
  assert.deepEqual(rows[0].changes.operation,rows[1].changes.operation)
 }
 assert.equal(writes,3)
})
