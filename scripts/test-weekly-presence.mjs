import test from 'node:test'
import assert from 'node:assert/strict'
import {expired,canTick,WEEK,markStudent,studentExpired,showExpiry,noteExpiry} from '../src/lib/studentIdle.ts'
test('student idle window uses exactly 168 hours and preserves legacy clients until checked',()=>{
 const now=1800000000000
 assert.equal(WEEK,604800000)
 assert.equal(expired(0,now),false)
 assert.equal(expired(now-WEEK+1,now),false)
 assert.equal(expired(now-WEEK,now),true)
 assert.equal(expired(now-WEEK-1,now),true)
 assert.equal(canTick(false,now,now),false)
 assert.equal(canTick(true,now-90000,now),false)
 assert.equal(canTick(true,now-100,now),true)
})
test('new invite clears expiry without affecting other data',t=>{
 const store=new Map([['saved','ok']])
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}})
 t.after(()=>{delete globalThis.localStorage})
 let now=1800000000000
 t.mock.method(Date,'now',()=>now)
 markStudent()
 now+=WEEK
 assert.ok(studentExpired())
 noteExpiry()
 assert.ok(showExpiry())
 markStudent()
 assert.equal(studentExpired(),false)
 assert.equal(showExpiry(),false)
 assert.equal(store.get('saved'),'ok')
})
