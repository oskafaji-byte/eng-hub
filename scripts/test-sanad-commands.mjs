import test from 'node:test'
import assert from 'node:assert/strict'
import {clean,findCourses,lectureNumber,matchingLectures,minutes} from '../src/lib/sanadCommands.ts'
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