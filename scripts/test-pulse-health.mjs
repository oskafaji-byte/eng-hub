import test from 'node:test'
import assert from 'node:assert/strict'
import {threshold,quizResult,failure} from '../src/lib/pulseHealth.ts'
import {inventory} from '../server/pulse-inventory.js'
test('health thresholds and quiz outcomes',()=>{
 assert.deepEqual([69,70,84,85,94,95,110].map(n=>threshold(n,100)),[0,70,70,85,85,95,95])
 assert.equal(quizResult(false,true,true),undefined)
 assert.equal(quizResult(true,false,false),undefined)
 assert.equal(quizResult(true,true,false),'finishedQuiz')
 assert.equal(quizResult(true,false,true),'expiredQuiz')
 assert.equal(failure(410),'missingFile')
 assert.equal(failure(403),'downloadFail')
})
test('inventory deduplicates R2 references, checks pagination and ignores external links',async()=>{
 const rows=['a','a','b','c','d','e'].map(x=>({title:x,file_url:'https://cdn.invalid/'+x}))
 rows.push({file_url:'https://other.invalid/path'},{file_url:'invalid'})
 const env={R2_PUBLIC_BASE_URL:'https://cdn.invalid',MATERIALS_BUCKET:{list:async({cursor})=>cursor?{objects:[{key:'b',size:20},{key:'c',size:0}]}:{objects:[{key:'a',size:5}],truncated:true,cursor:'2'}}}
 const result=await inventory(rows,env)
 assert.equal(result.r2Missing,3);assert.equal(result.r2Bytes,25)
 assert.equal(result.external,1);assert.equal(result.invalid,1)
 assert.equal((await inventory(rows,{})).r2Missing,undefined)
})