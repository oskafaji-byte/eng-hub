import test from 'node:test'
import assert from 'node:assert/strict'
import {localAnswer} from '../src/lib/sanadKnowledge.ts'
const ask=q=>localAnswer(q,'ar')
test('explains circuit quantities without requiring a law name',()=>{
 assert.match(ask('عندي الفولتية والمقاومة شلون اطلع التيار؟').text,/I = V/)
 assert.match(ask('وين الكه قانون أوم').text,/2 A/)
 assert.match(ask('التوازي').text,/2 Ω/)
 assert.match(localAnswer('capacitor charge','en').text,/Q = CV/)
 assert.ok(ask('وين الكه قانون نيوتن').choices)
})
test('distinct help tasks use the right source',()=>{
 assert.match(ask('شلون اغير كلمة المرور').text,/جديدة/)
 assert.equal(ask('شلون افتح المناقشات').target,'topics')
 assert.match(ask('شلون ابدل الدراسة').text,/الجانبية/)
 assert.match(ask('شلون احفظ المحاضرة بدون نت').text,/حفظ أوفلاين/)
 assert.match(localAnswer('How to save a lecture offline?','en').text,/Save Offline/)
 assert.ok(ask('شلون اسوي هاي').choices)
})
test('navigation, greeting and live requests stay intact',()=>{
 for(const q of ['وديني للرياضيات','وين وقفت','كيف حالك','شنو عندي باجر','افتح قانون اوم'])assert.equal(ask(q),undefined)
})
