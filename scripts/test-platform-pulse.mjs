import test from 'node:test'
import assert from 'node:assert/strict'
import {onRequest} from '../functions/pulse.js'
test('Pulse accepts anonymous counters only and discards unlisted properties',async t=>{
 let sent
 t.mock.method(globalThis,'fetch',async(url,options)=>{sent=options.body;return new Response(null,{status:204})})
 const send=(items,origin='https://example.invalid')=>{
 const body=JSON.stringify({period:'morning',stage:2,device:'Android',user:'private',items})
 return onRequest({env:{SUPABASE_URL:'https://example.invalid',SUPABASE_SERVICE_ROLE_KEY:'test'},request:new Request('https://example.invalid/pulse',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','Content-Length':String(body.length)},body})})}
 assert.equal((await send([{k:'chat',v:1,text:'private'}])).status,204)
 assert.ok(!sent.includes('private'))
 assert.equal((await send([{k:'speed_chat',v:1},{k:'summaryYes',v:1},{k:'finishedQuiz',v:1}])).status,204)
 assert.equal((await send([{k:'speed_unknown',v:1}])).status,400)
 assert.equal((await send([{k:'text',v:1}])).status,400)
 assert.equal((await send([{k:'chat',v:1}],'https://other.invalid')).status,403)
 assert.equal((await send([{k:'lecture',id:'private',v:1}])).status,400)
})
