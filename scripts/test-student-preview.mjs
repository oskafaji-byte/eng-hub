import test from 'node:test'
import assert from 'node:assert/strict'
import {transform} from 'esbuild'
import {readFileSync} from 'node:fs'
async function model(DEV,endpoint){
 const source=readFileSync('src/lib/studentSessionPreview.ts','utf8')
 const {code}=await transform(source,{loader:'ts',format:'esm',define:{'import.meta.env':JSON.stringify({DEV,VITE_SUPABASE_URL:endpoint,VITE_STUDENT_SESSION_PREVIEW:'1'})}})
 return import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
}
test('preview requires local app, local endpoint, dev and scoped request',async t=>{
 const store=new Map()
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}})
 globalThis.location=new URL('http://localhost:5173')
 t.after(()=>{delete globalThis.location;delete globalThis.localStorage;if(original)Object.defineProperty(globalThis,'localStorage',original)})
 const endpoint='http://127.0.0.1:54321'
 assert.equal((await model(false,endpoint)).preview,false)
 assert.equal((await model(true,'https://example.invalid')).preview,false)
 const m=await model(true,endpoint)
 assert.equal(m.preview,true)
 const ticket='a'.repeat(72)
 m.saveTicket({browser:'a',ticket})
 assert.equal(m.ticket('b'),'')
 t.mock.method(globalThis,'fetch',async(u,opts)=>new Headers(opts?.headers).get('x-study-session'))
 assert.equal(await m.sessionFetch(endpoint+'/rest/v1/subjects'),ticket)
 assert.equal(await m.sessionFetch('https://example.invalid/rest/v1/subjects'),null)
 assert.equal(await m.sessionFetch(endpoint+'/auth/v1/user'),null)
 store.set('progress:a','page 12')
 m.saveTicket({browser:'new-id',ticket},'a')
 assert.equal(m.serverBrowser('a'),'new-id')
 assert.equal(m.serverBrowser('new-id'),null)
 assert.equal(m.ticket('a'),ticket)
 assert.equal(store.get('progress:a'),'page 12')
 m.forgetTicket()
 assert.equal(m.serverBrowser('a'),null)
 assert.equal(store.get('progress:a'),'page 12')
 assert.equal(m.ticket(),'')
})
