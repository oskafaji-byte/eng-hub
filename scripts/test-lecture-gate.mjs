import test from 'node:test'
import assert from 'node:assert/strict'
import {onRequest} from '../functions/lecture.js'
import {onRequest as login} from '../functions/student-access.js'

test('Timed lecture gate issues scoped access and serves ranges',async t=>{
 const origin='https://example.org'
 const url=origin+'/lecture?file=example.pdf'
 const env={LECTURE_COOKIE_SECRET:crypto.randomUUID(),SUPABASE_URL:'https://db.invalid',
 MATERIALS_BUCKET:{head:async()=>({size:6,etag:'e',httpEtag:'"e"'}),get:async(_,o)=>({body:'sample'.slice(o.range.offset,o.range.offset+o.range.length)})}}
 const call=(headers={},method='GET')=>onRequest({env,request:new Request(url,{headers,method})})
 let now=Date.parse('2027-01-01T05:59:59Z')
 t.mock.method(Date,'now',()=>now)
 assert.equal((await call()).status,200)
 assert.equal((await onRequest({env,request:new Request(origin+'/lecture?file=bad.html')})).status,400)
 now+=1000
 assert.equal((await call()).status,403)
 let allow=false
 t.mock.method(globalThis,'fetch',async()=>Response.json(allow))
 const auth={Origin:origin,'X-Study-Session':'fixture',apikey:'test'}
 assert.equal((await call(auth,'POST')).status,403)
 allow=true
 const signed=await call(auth,'POST')
 assert.equal(signed.status,204)
 const cookie=signed.headers.get('Set-Cookie')
 assert.match(cookie,/HttpOnly; Secure; SameSite=Strict/)
 const r=await call({cookie,Range:'bytes=1-3'})
 assert.equal(r.status,206)
 assert.equal(await r.text(),'amp')
 assert.equal((await call({cookie},'HEAD')).status,200)
 now+=301000
 assert.equal((await call({cookie})).status,403)
})
test('Student login passes edge address only and never caches credentials',async t=>{
 const origin='https://example.org'
 const env={SUPABASE_URL:'https://db.invalid',SUPABASE_SERVICE_ROLE_KEY:'mock'}
 t.mock.method(globalThis,'fetch',async(_,opts)=>Response.json({ok:JSON.parse(opts.body).source_ip==='192.0.2.1'}))
 const body=JSON.stringify({invite_code:'fixture',attempt_id:crypto.randomUUID(),source_ip:'192.0.2.2'})
 const request=new Request(origin+'/student-access',{method:'POST',body,headers:{Origin:origin,'Content-Type':'application/json','Content-Length':String(body.length),'CF-Connecting-IP':'192.0.2.1'}})
 const result=await login({env,request})
 assert.equal(result.headers.get('Cache-Control'),'no-store')
 assert.equal((await result.json()).ok,true)
})
