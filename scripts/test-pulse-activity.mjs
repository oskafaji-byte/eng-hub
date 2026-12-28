import test from 'node:test'
import assert from 'node:assert/strict'
import {visit,operation,watchActivity} from '../src/lib/pulseActivity.ts'
import {inventory} from '../server/pulse-inventory.js'
import {onRequest} from '../functions/pulse.js'
test('Iraq midnight is not necessarily a session break',()=>{
 const t=Date.parse('2026-12-27T21:00:00Z')
 assert.deepEqual(visit(t,t-1),{daily:true,session:false})
 assert.deepEqual(visit(t+1800000,t),{daily:false,session:true})
 assert.deepEqual(visit(t+1,t),{daily:false,session:false})
 assert.equal(operation('Sync'),'Sync')
 assert.equal(operation('unlisted'),undefined)
})
test('activity stops during idle and hidden tabs, cleanup removes handlers',async t=>{
 let now=1800000000000,run
 const doc=Object.assign(new EventTarget(),{hidden:false,hasFocus:()=>true})
 globalThis.document=doc; globalThis.window=new EventTarget()
 t.after(()=>{delete globalThis.document;delete globalThis.window})
 t.mock.method(Date,'now',()=>now)
 t.mock.method(globalThis,'setInterval',cb=>{run=cb;return 0})
 const calls=[]
 const stop=watchActivity('morning',()=>1,(k,n)=>calls.push([k,n]))
 await Promise.resolve()
 now+=10000;run()
 now+=61000;run()
 now+=10000;run()
 doc.hidden=true;window.dispatchEvent(new Event('keydown'));now+=10000;run()
 stop()
 assert.deepEqual(calls,[['browserDay',1],['sessionStart',1],['activeSec',10]])
})
test('external inventory omits URL credentials, paths and parameters',async()=>{
 const result=await inventory([{title:'test',file_url:'https://example.invalid/private?q=x'}],{})
 assert.deepEqual(result.externalExamples,[{title:'test',host:'example.invalid'}])
})
test('only allowed activity counters reach storage',async t=>{
 let data
 t.mock.method(globalThis,'fetch',async(url,opt)=>{data=JSON.parse(opt.body).batch;return new Response(null,{status:204})})
 async function post(k,v){
 const body=JSON.stringify({stage:2,version:2,period:'evening',device:'Android',items:[{k,v,extra:'ignore'}]})
 return (await onRequest({env:{SUPABASE_URL:'https://example.invalid',SUPABASE_SERVICE_ROLE_KEY:'test'},request:new Request('https://example.invalid/pulse',{method:'POST',headers:{Origin:'https://example.invalid','Content-Type':'application/json','Content-Length':String(body.length)},body})})).status
 }
 assert.equal(await post('opSyncMs',3001),204)
 assert.equal(data.build,'v2-pulse1')
 assert.deepEqual(data.items,[{k:'opSyncMs',v:3001}])
 assert.equal(await post('opPrivateMs',1),400)
 assert.equal(await post('browserDay',101),400)
})
