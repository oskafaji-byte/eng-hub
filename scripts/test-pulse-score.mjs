import test from 'node:test'
import assert from 'node:assert/strict'
import {openingSpike,operationScore} from '../src/lib/pulseHealth.ts'
test('score requires a consistent sample and weights reliability and speed',()=>{
 for(const args of [[0,0,0],[19,0,0],[20,21,0],[20,0,-1],[20,0,NaN]])assert.equal(operationScore(...args),null)
 assert.equal(operationScore(20,0,0),100)
 assert.equal(operationScore(20,20,20),0)
 assert.equal(operationScore(20,2,4),87)
})
test('spike requires a prior baseline and at least double opens',()=>{
 assert.equal(openingSpike(400,19),false)
 assert.equal(openingSpike(39,20),false)
 assert.equal(openingSpike(40,20),true)
})
