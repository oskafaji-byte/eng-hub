import test from 'node:test'
import assert from 'node:assert/strict'
import {hit,interactions,picker} from '../src/lib/companionEngine.ts'
import {localLines} from '../src/lib/sanadLines.ts'
test('Character touch zones and optional feet',()=>{
  assert.deepEqual([[.5,.12],[.3,.48],[.5,.38],[.12,.5],[.5,.67],[.5,.91]].map(([x,y])=>hit(x,y)),['head','cheeks','eyes','arms','belly','feet'])
  assert.equal(hit(.5,.91,false),'belly')
})
test('Independent combo and drag timing',()=>{
  const a=interactions(),b=interactions()
  assert.deepEqual([0,100,300,500,700,800].map(t=>a.poke(t)),['touch','touch','dizzy','dizzy','dodge','touch'])
  assert.equal(b.poke(300),'touch')
  assert.equal(a.poke(4000),'touch')
  assert.equal(a.drag(250,120),'dizzy')
  assert.equal(a.drag(250,1000),'drag')
})
test('Distinct phrases before a repeat',()=>{
  const pick=picker()
  for(const lines of Object.values(localLines))assert.equal(new Set(lines.map(()=>pick(lines))).size,lines.length)
})