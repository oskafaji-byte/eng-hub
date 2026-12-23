import test from 'node:test'
import assert from 'node:assert/strict'
import {nextLine,sanadBanter,clean,findCourses,lectureNumber,matchingLectures,minutes} from '../src/lib/sanadCommands.ts'
const subjects=[{nameAr:'الرياضيات',nameEn:'Mathematics',code:'MA'},{nameAr:'علم المواد',nameEn:'Materials',code:'MS'}]
test('Iraqi commands tolerate spelling and keep ambiguous matches',()=>{
 assert.deepEqual(findCourses('وديني على مادة الرياضايات',subjects),[subjects[0]])
 assert.deepEqual(findCourses('وديني للرياضيات',subjects),[subjects[0]])
 assert.equal(findCourses('افتح الرياضيات',[...subjects,subjects[0]]).length,2)
 assert.deepEqual(findCourses('علم المواد',subjects),[subjects[1]])
 assert.equal(findCourses('مرحبا',subjects).length,0)
})
test('numbered lectures and focus durations',()=>{
 assert.equal(lectureNumber('افتح المحاضرة الثالثة'),3)
 assert.equal(lectureNumber('المحاضرة رقم ٣'),3)
 assert.equal(matchingLectures(3,[{title:'م٣ رياضيات'},{title:'م٣٠ رياضيات'}]).length,1)
 assert.equal(minutes('سوّيلي مؤقت ربع ساعة'),15)
 assert.equal(minutes('مؤقت ٢٥ دقيقة'),25)
 assert.equal(clean('باچر؟'),'باچر')
})
test('Iraqi banter varies and does not take over navigation',()=>{
 for(const line of ['دبرته لو لا','الظاهر شغلتك تعبانه ههههه','وين صرت','تجي لو اروح','أحسنت'])
  assert.ok(sanadBanter(line,0))
 assert.notEqual(sanadBanter('وين صرت',0),sanadBanter('وين صرت',1))
 assert.equal(sanadBanter('وديني للرياضيات يمعود',0),undefined)
})

test('Sanad exhausts a set before repeating and changes across cycle boundaries',()=>{
 for(const pool of [['A','B'],['A','B','C','D','E']]){
   let previous
   for(let round=0;round<12;round++){
     const batch=pool.map(()=>nextLine('test',pool))
     assert.notEqual(batch[0],previous)
     assert.equal(new Set(batch).size,pool.length)
     previous=batch.at(-1)
   }
 }
 assert.notEqual(sanadBanter('وين صرت'),sanadBanter('وين رحت يمعود'))
})
