import test from 'node:test'
import assert from 'node:assert/strict'
import {deviceClass,viewTracker} from '../src/lib/pulseVisits.ts'
test('reload, rerenders and real returns',()=>{
 for(const restored of [true,false]){
  const visit=viewTracker(restored)
  assert.equal(visit('courses'),!restored)
  assert.equal(visit('courses'),false)
  assert.equal(visit('rooms'),true)
  assert.equal(visit('courses'),true)
 }
})
test('client hints, touch iPad and unclassified devices',()=>{
 const device=(userAgent,platform='',maxTouchPoints=0,hint='')=>deviceClass({userAgent,platform,maxTouchPoints,userAgentData:{platform:hint}})
 assert.equal(device('Linux','','','Android'),'Android')
 assert.equal(device('Safari','MacIntel',5),'iOS')
 assert.equal(device('iPhone'),'iOS')
 assert.equal(device('','Win32'),'Windows')
 assert.equal(device('Linux'),'Other')
})
