import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,verify} from 'node:crypto'
import {authorization,allowed,valid,publicKey} from '../server/notice-push.js'
import {onRequest} from '../functions/api/notice-send.js'
const pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
const env={NOTICE_VAPID:JSON.stringify(pair.privateKey.export({format:'jwk'})),SUPABASE_URL:'https://mock.invalid',SUPABASE_SERVICE_ROLE_KEY:'fixture'}
const origin='https://fcm.googleapis.com'
const dest=origin+'/fcm/send/'+'a'.repeat(64)
test('Fixed providers and same origin only',()=>{
 assert(allowed(dest))
 for(const x of ['https://example.org','https://fcm.googleapis.com.example.org','http://fcm.googleapis.com','https://fcm.googleapis.com:1234'])assert(!allowed(dest.replace(origin,x)))
 assert(!valid(new Request('https://example.org',{method:'POST',headers:{Origin:'https://other.example'}})))
})
test('VAPID signature and provider audience',async()=>{
 const auth=await authorization(env,origin)
 const [a,b,c]=auth.split('t=')[1].split(',')[0].split('.')
 assert.equal(JSON.parse(Buffer.from(b,'base64url')).aud,origin)
 assert.equal(Buffer.from(publicKey(env),'base64url').length,65)
 assert(verify('sha256',Buffer.from(a+'.'+b),{key:pair.publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(c,'base64url')))
})
test('Only send empty alerts to valid destinations, drop expired devices',async()=>{
 const old=global.fetch, calls=[]
 try{
 global.fetch=async(url,opts)=>{
 calls.push({url,opts})
 if(url.endsWith('notice_batch'))return Response.json([{device:1,dest},{device:2,dest:'https://example.org'}])
 return new Response(null,{status:url===dest?410:204})
 }
 const request=new Request('https://example.org/api/notice-send',{method:'POST',headers:{Origin:'https://example.org','Content-Type':'application/json','Content-Length':'80'},body:JSON.stringify({shift:'morning',item:crypto.randomUUID()})})
 assert.equal((await onRequest({env,request})).status,200)
 assert.equal(calls.length,3)
 assert.equal(calls[1].url,dest)
 assert.equal(calls[1].opts.body,undefined)
 assert.equal(calls[1].opts.redirect,'manual')
 assert.equal(calls[2].opts.method,'DELETE')
 }finally{global.fetch=old}
})
