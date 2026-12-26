import test from 'node:test'
import assert from 'node:assert/strict'
import {sectionMatches} from '../src/lib/sanadSections.ts'
const ids=(q,flags={},typing=false)=>sectionMatches(q,{chat:true,filters:true,topics:true,desk:true,advanced:true,admin:false,...flags},typing).map(x=>x.id)
test('ask for clarification on ambiguous section names',()=>{
 for(const q of ['الأسئلة','اسئله','وين ألكه الأسئلة؟','وديني على الأسئلة','questions'])assert.deepEqual(ids(q),['box','cards','challenge'])
 assert.deepEqual(ids('المكتبة'),['contributions','library'])
 assert.deepEqual(ids('صندوق الأسئلة'),['box'])
 assert.deepEqual(ids('افتح أسئلة المراجعة'),['cards'])
 assert.deepEqual(ids('مجموعات'),['groups'])
 assert.ok(ids('الاسئ',{},true).includes('box'))
})
test('access flags restrict shortcuts and lecture queries stay distinct',()=>{
 assert.deepEqual(ids('الأسئلة',{filters:false,desk:false}),['challenge'])
 assert.deepEqual(ids('الأسئلة',{chat:false}),['cards','challenge'])
 assert.deepEqual(ids('المكتبة',{filters:false}),['library'])
 assert.deepEqual(ids('إدارة المنصة'),[])
 assert.deepEqual(ids('مسار الدراسة',{advanced:false}),[])
 assert.deepEqual(ids('إدارة المنصة',{admin:true}),['admin'])
 for(const q of ['بمحاضراتي الأسئلة','شنو قانون أوم','وديني للرياضيات','أسئلة محاضرة ٣'])assert.deepEqual(ids(q),[])
})
