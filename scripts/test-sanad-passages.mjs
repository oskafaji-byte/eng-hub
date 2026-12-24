import test from 'node:test'
import assert from 'node:assert/strict'
import {passage,lectureTerms} from '../src/lib/sanadPassage.ts'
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
