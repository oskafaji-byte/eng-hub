import test from 'node:test'
import assert from 'node:assert/strict'
import {onRequest} from '../functions/api/_middleware.js'
import {detectActivity,assessAlert} from '../src/lib/securityActivity.ts'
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
  assert.equal(logged.length,2)
  const alerts=detectActivity([...logged].reverse())
  assert.equal(alerts.length,1)
  assert.equal(alerts[0].count,12)
  assert.equal(assessAlert(alerts[0],[]).level,'high')
  assert.equal(JSON.stringify(logged).includes('192.0.2'),false)
  for(let i=0;i<5;i++)assert.equal(await run('subjects','aal2','192.0.2.3'),403)
  await Promise.all(calls)
  assert.equal(logged[2].actor,'mock')
  assert.match(logged[2].record_id,/subjects[|]role$/)
  assert.equal(detectActivity(logged)[0].kind,'denied')
  assert.deepEqual(Object.keys(logged[0]).sort(),['action','area','record_id'])
})

test('Review priority uses verified actors and recorded times',()=>{
  const denied={entry:1,actor:'a',area:'admin_api',action:'DENIED_BURST',record_id:'v1|one|5|accounts|session',happened_at:'2026-12-19T00:00:00Z'}
  const change={...denied,entry:2,area:'platform_settings',action:'UPDATE',happened_at:'2026-12-19T00:09:00Z'}
  const priority=(...rows)=>assessAlert(detectActivity(rows)[0],rows).level
  assert.equal(priority(denied),'low')
  assert.equal(priority({...denied,record_id:'legacy'}),'unknown')
  assert.equal(priority(change,denied),'high')
  assert.equal(priority({...change,actor:'b'},denied),'medium')
  assert.equal(priority({...change,happened_at:'2026-12-19T00:11:00Z'},denied),'medium')
  assert.equal(priority({...change,actor:null},{...denied,actor:null}),'medium')
  const deletes=Array.from({length:5},(_,i)=>({...change,entry:5-i,area:'materials',action:'DELETE'}))
  assert.equal(priority(...deletes),'high')
  assert.equal(detectActivity(deletes.map(row=>({...row,actor:null}))).length,0)
})
