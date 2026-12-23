import test from 'node:test'
import assert from 'node:assert/strict'
import {wordSuggestion} from '../src/lib/sanadWords.ts'
test('Offline suggestions only replace the current word',()=>{
  const suggest=s=>wordSuggestion(s,s.length,['الرياضيات','biology'])?.value
  assert.equal(suggest('وين الرياضايات'),'الرياضيات')
  assert.equal(suggest('الريا'),'الرياضيات')
  assert.equal(suggest('bio'),'biology')
  assert.equal(suggest('lectuer'),'lecture')
  for(const s of ['https://bio','a@bio','bio ','123bio','الرياضيات','constructor'])assert.equal(suggest(s),undefined)
  assert.equal(wordSuggestion('biology',3,['biology']),undefined)
})
