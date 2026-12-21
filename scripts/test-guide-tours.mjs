import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
const dir = new URL('../public/guide-v1/', import.meta.url);
const tours = JSON.parse(readFileSync(new URL('../src/components/guideTours.json', import.meta.url), 'utf8'));

test('Each narrated example has bilingual labels, different choices and valid MP3 frames', () => {
  const clips = new Set();
  for (const [name, tour] of Object.entries(tours)) {
    assert.ok(tour.steps.length >= 2);
    for (const pair of [tour.name, tour.finish, ...tour.steps.flatMap((s) => [s.target, s.other, s.line])]) {
      assert.equal(pair.length, 2);
      assert.ok(pair.every((text) => text.trim().length));
    }
    for (const [l, lang] of ['ar', 'en'].entries()) {
      for (const [i, step] of [...tour.steps, null].entries()) {
        if (step) assert.notEqual(step.target[l], step.other[l]);
        const file = lang + '-' + name + '-' + i + '.mp3';
        const data = readFileSync(new URL(file, dir));
        assert.ok(
          data.length > 2500 &&
            (data.subarray(0, 3).toString() === 'ID3' || (data.readUInt16BE(0) & 0xffe0) === 0xffe0),
          file,
        );
        clips.add(file);
      }
    }
  }
  assert.deepEqual([...clips].sort(), readdirSync(dir).sort());
});

test('Practice player is isolated from account and persistence code', () => {
  const source = readFileSync(new URL('../src/components/GuideTraining.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(
    source,
    /localStorage|sessionStorage|indexedDB|supabase|fetch\(|sendBeacon|document\.cookie|saveStudyData/,
  );
});

test('Supplemental examples have actionable bilingual paths and distinct answers', async () => {
 const {actions}=await import('../src/components/guideActions.ts')
 for(const key of ['catchup','prepare','ride','signals','devices','map','dailyAudit'])assert.ok(actions[key])
 for(const lesson of Object.values(actions)){
  assert.ok(lesson.steps.length>=2)
  for(const step of lesson.steps)for(const i of [0,1]){
   assert.ok(step.target[i] && step.line[i].includes(step.target[i]))
   assert.notEqual(step.target[i],step.other[i])
  }
 }
})

test('Every extra Arabic action and finish has a recording', async()=>{
 const {actions}=await import('../src/components/guideActions.ts')
 const map=JSON.parse(readFileSync(new URL('../src/components/guideIraq.json',import.meta.url),'utf8'))
 const paths=new Set()
 for(const [key,tour] of Object.entries(actions)){
  assert.equal(map[key].length,tour.steps.length+1)
  for(const {id,line} of map[key]){
   assert.ok(line.trim())
   const name=id+'.mp3'
   const mp3=readFileSync(new URL('../public/guide-iq/'+name,import.meta.url))
   assert.ok(mp3.length>2500 && mp3.subarray(0,3).toString()==='ID3',id)
   paths.add(name)
  }
 }
 assert.deepEqual([...paths].sort(),readdirSync(new URL('../public/guide-iq/',import.meta.url)).sort())
})

test('Each Arabic lesson keeps its narrator for shared steps, completion and feedback', async()=>{
 const {voices,replyPath}=await import('../src/components/guideVoices.ts')
 const map=JSON.parse(readFileSync(new URL('../src/components/guideIraq.json',import.meta.url),'utf8'))
 const lessons=[...Object.keys(tours).filter(k=>!['cheer','retry'].includes(k)),...Object.keys(map)]
 assert.deepEqual(Object.keys(voices).sort(),lessons.sort())
 for(const k of lessons){
  for(const clip of map[k]||[]){
   const source=clip.id.split('-')[0]
   assert.equal(voices[source]??source,voices[k],clip.id)
  }
  for(const kind of ['cheer','retry'])for(let i=0;i<5;i++){
   if(kind==='retry'&&i===2&&k!=='desk')continue
   const path=replyPath(k,kind,i).split('?')[0]
   assert.ok(path.includes(voices[k]==='rayaan'?'/guide-v1/ar-':'/guide-responses/'+voices[k]+'-'))
   assert.ok(readFileSync(new URL('../public'+path,import.meta.url)).length>2500)
  }
 }
})
