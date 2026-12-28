import test from 'node:test'
import assert from 'node:assert/strict'
import {onRequest} from '../functions/device-check.js'

test('Only accept the fixed same-origin device probe',async()=>{
  const origin='https://example.org'
  const probe=(source=origin,size=1024,value=42)=>onRequest({request:new Request(origin+'/device-check',{
    method:'POST',headers:{Origin:source,'Content-Type':'application/octet-stream','Content-Length':String(size)},
    body:new Uint8Array(size).fill(value)
  })})
  const ok=await probe()
  assert.equal(await ok.text(),'ok')
  assert.equal(ok.headers.get('Cache-Control'),'no-store')
  assert.equal((await probe('https://other.example')).status,403)
  assert.equal((await probe(origin,1025)).status,400)
  assert.equal((await probe(origin,1024,0)).status,400)
  assert.equal((await onRequest({request:new Request(origin)})).status,405)
})
