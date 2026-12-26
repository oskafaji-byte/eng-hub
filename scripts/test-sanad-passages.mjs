import test from 'node:test'
import assert from 'node:assert/strict'
import {passage,lectureTerms,lectureRequest} from '../src/lib/sanadPassage.ts'
test('Arabic search tolerates tashkeel and returns source wording',()=>{
 const text='يصف قانون أُوم العلاقة بين الجهد والتيار.'
 assert.equal(passage(text,lectureTerms('وين ألكه قانون اوم؟'))?.quote,text)
 assert.equal(passage(text,lectureTerms('ما هو قانون نيوتن؟')),undefined)
})
test('no match for blank pages or distant words, prefer adjacent phrase',()=>{
 const terms=lectureTerms('What is heat transfer?')
 assert.equal(passage('',terms),undefined)
 assert.equal(passage('heat '+'other '.repeat(40)+'transfer',terms),undefined)
 assert.ok(passage('Heat transfer',terms).score>passage('transfer of heat',terms).score)
 assert.deepEqual(lectureTerms('شنو هو؟'),[])
})

test('lecture marker works before or after Iraqi and English questions',()=>{
 for(const q of ['بمحاضراتي وين الگه قانون أوم؟','وين ألكه قانون أوم بمحاضراتي؟','ابحث في محاضراتي عن قانون أوم'])
  assert.deepEqual(lectureTerms(lectureRequest(q)),['قانون','اوم'])
 assert.equal(lectureRequest('وديني على الرياضيات'),undefined)
 assert.deepEqual(lectureTerms(lectureRequest('Search for power in my lectures')),['power'])
})
test('bilingual search preserves source and distinguishes partial matches',()=>{
 const text="Ohm’s law applies to a resistor";
 const query=lectureTerms(lectureRequest('ابحث عن قانون أوم'));
 assert.equal(passage(text,query).quote,text)
 assert.equal(passage(text,query).related,false)
 assert.equal(passage('قانون أوم',lectureTerms("Ohm's law")).related,false)
 assert.equal(passage(text,lectureTerms('قانون أوم للمقاومة')).related,true)
 assert.equal(passage(text,lectureTerms('قانون نيوتن')),undefined)
})
