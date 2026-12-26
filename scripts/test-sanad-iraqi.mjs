import assert from 'node:assert/strict'
import test from 'node:test'
import {understood} from '../src/lib/sanadIraqi.ts'
import {localAnswer} from '../src/lib/sanadKnowledge.ts'
test('Iraqi requests, navigation and clarifications',()=>{
 const a=q=>localAnswer(q,'ar')
 assert.equal(understood('حباب وصلني على الرياضايات'),'وديني الرياضيات')
 assert.equal(understood('يمته امتحاني؟'),'اقرب امتحان')
 assert.equal(a('عيني شون اگدر اعرف مقعدي؟').target,'planning')
 assert.match(a('يمعود وين الگي قانون نيوتن الثاني؟').text,/ma/)
 assert.match(a('اشرحلي الفرق بين الاجهاد والانفعال').text,/باسكال/)
 assert.equal(a('قانون كيرشوف').choices.length,2)
 assert.match(a('شون ابدل الوجبة').text,/تبديل/)
 assert.match(a('شون انصب التطبيق').text,/تثبيت/)
 assert.match(a('وين الكه اختصاراتي').text,/النجمة/)
 assert.match(a('شلون احسب الكثافة').text,/m\/V/)
 assert.match(a('قانون الانفعال').text,/ΔL/)
 assert.match(a('عيني شلون اطفي الصوت').text,/النوتة/)
})
