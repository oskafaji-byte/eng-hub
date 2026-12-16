import test from 'node:test'
import assert from 'node:assert/strict'
import {onRequest} from '../functions/api/_middleware.js'
import {detectActivity} from '../src/lib/securityActivity.ts'
import {sessionLevel} from '../src/lib/sessionLevel.ts'

test('Admin controls, synthetic sessions only',async t=>{
  const env={SUPABASE_URL:'https://auth.invalid',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_mock'}
  const logged=[]
  const user={id:'mock',app_metadata:{enghub_role:'admin'},factors:[{status:'verified'}]}
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if(url===env.SUPABASE_URL+'/auth/v1/user')return Response.json(user)
    assert.equal(url,env.SUPABASE_URL+'/rest/v1/enghub_admin_activity')
    logged.push(JSON.parse(options.body))
    return new Response(null,{status:201})
  })
  const token=aal=>'header.'+Buffer.from(JSON.stringify({sub:'mock',aal})).toString('base64url')+'.mock'
  const next=async()=>new Response(null,{status:204})
  const calls=[]
  async function run(route,level,ip='192.0.2.1',method='POST'){
    const headers={'CF-Connecting-IP':ip}
    if(level)headers.Authorization='Bearer '+token(level)
    if(route==='subjects'&&level)headers['X-EngHub-Session']=token(level)
    const request=new Request('https://example.invalid/api/'+route,{headers,method})
    return (await onRequest({env,request,next,waitUntil:p=>calls.push(p)})).status
  }
  assert.equal(sessionLevel(token('aal2')),'aal2')
  assert.equal(sessionLevel('bad'),null)
  assert.equal(await run('accounts','aal1'),403)
  assert.equal(await run('accounts','aal2'),204)
  assert.equal(await run('subjects','aal2'),204)
  assert.equal(await run('material-order',null,'192.0.2.1','GET'),204)
  user.app_metadata.enghub_temporary_password=true
  assert.equal(await run('accounts','aal2'),403)
  user.app_metadata.enghub_temporary_password=false
  user.app_metadata.enghub_role='student'
  assert.equal(await run('subjects','aal2'),403)
  for(let i=0;i<12;i++)assert.equal(await run('accounts',null,'192.0.2.2'),401)
  assert.equal(await run('accounts',null,'192.0.2.2'),429)
  await Promise.all(calls)
  assert.equal(logged.length,1)
  assert.equal(detectActivity(logged)[0].kind,'denied')
  assert.deepEqual(Object.keys(logged[0]).sort(),['action','area','record_id'])
})
