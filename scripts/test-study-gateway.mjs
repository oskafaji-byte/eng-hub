import test from 'node:test'
import assert from 'node:assert/strict'
import {study} from '../workers/ai-summary/study.js'
import {studyAi} from '../server/study-ai.js'
const request=(payload,origin='https://example.org')=>new Request('https://example.org/study-ai',{method:'POST',headers:{origin,'content-type':'application/json','content-length':'50'},body:JSON.stringify(payload)})
test('requires registered device or middleware and same origin',async()=>{
  const env={AI_SUMMARY_WORKER:{}}
  assert.equal((await studyAi({request:request({}),env})).status,401)
  assert.equal((await studyAi({request:request({},'https://other.example'),env},true)).status,403)
})
test('only text and allowed inline parts reach generator',async()=>{
  const b={parts:[{text:'exercise',extra:1}],maxOutputTokens:4096}
  const res=await study(request(b),async parts=>{
    assert.deepEqual(parts,[{text:'exercise'}])
    return Response.json({candidates:[{content:{parts:[{text:'solution'}]}}]})
  })
  assert.equal((await res.json()).candidates[0].content.parts[0].text,'solution')
  assert.equal((await study(request({...b,parts:[{fileData:{}}]}))).status,400)
  const err=await study(request(b),async()=>new Response('private upstream detail',{status:403}))
  assert.equal(err.status,502)
  assert.doesNotMatch(await err.text(),/private/)
})
