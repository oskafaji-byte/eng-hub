import {test} from 'node:test'
import assert from 'node:assert/strict'
import {onRequestPost} from '../functions/topic-file.js'
test('topic files require access, keep storage private and preserve original bytes',async t=>{
 const room=crypto.randomUUID()
 const form=new FormData()
 form.set('period','evening');form.set('room',room);form.set('stage','2')
 form.set('file',new Blob(['test']),'محاضرة.dwg')
 const env={SUPABASE_SERVICE_ROLE_KEY:'secret',VITE_SUPABASE_ANON_KEY:'public',SUPABASE_URL:'https://example.invalid'}
 const run=()=>onRequestPost({request:{headers:new Headers({apikey:'public','content-length':'1000'}),formData:async()=>form},env})
 let allow=false,stored,paused=true
 t.mock.method(globalThis,'fetch',async(url,options)=>{
 if(url.endsWith('enghub_emergency_active'))return Response.json(paused)
 if(url.endsWith('eve_enghub_topics')){
 assert.equal(options.headers.apikey,'public')
 const {op,args}=JSON.parse(options.body)
 assert.equal(args.room,room)
 if(op==='file_check')return Response.json(allow?true:{message:'denied'},{status:allow?200:403})
 if(op==='download')return Response.json(stored)
 assert.equal(args.file_name,'محاضرة.dwg');stored=args.file_key;return Response.json(true)
 }
 assert.ok(allow)
 assert.equal(options.headers.apikey,'secret')
 if(url.endsWith('/bucket/topic-files'))return Response.json({public:false})
 assert.ok(url.includes('topic-files/eve_'+room+'/'))
 if(options.method==='POST')assert.equal(await options.body.text(),'test')
 return new Response('test')
 })
 assert.equal((await run()).status,403)
 allow=true
 assert.equal((await run()).status,503)
 paused=false
 assert.equal((await run()).status,200)
 paused=true
 form.set('download',crypto.randomUUID())
 const file=await run()
 assert.equal(file.headers.get('Content-Disposition'),'attachment')
 assert.equal(await file.text(),'test')
})
