import {build} from 'esbuild';
import test from 'node:test';
import assert from 'node:assert/strict';

test('local sources respect user, current files, stage and period without PDF downloads',async()=>{
 const result=await build({stdin:{contents:"export {personalHits} from './src/lib/sanadSources';export {choosePeriod} from './src/lib/period'",resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm',jsx:'automatic'});
 const {personalHits,choosePeriod}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
 const store=new Map();
 globalThis.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 try{
  const file={id:'m',subjectId:'s',fileType:'pdf',fileUrl:'new',aiSummary:'voltage'};
  const find=(user='a',files=[file])=>personalHits(user,files,[{id:'s',stage:1}],['voltage'],new AbortController().signal);
  const key=JSON.stringify(['enghub-notes','a','m','new']);
  store.set(key,JSON.stringify({3:{text:'voltage'},4:{text:'voltage',deleted:true}}));
  store.set(key+':clips',JSON.stringify([{page:1,text:'voltage',question:'why'}]));
  store.set('enghub-tutor:a:m',JSON.stringify([{id:'x',question:'voltage',answer:'answer',answeredAt:2}]));
  store.set('enghub-study:a:1:week',JSON.stringify({guides:[{material_id:'m',source_url:'new',source_page:2,question:{prompt:'voltage',answer:0,choices:['answer']}}]}));
  const hits=await find();
  assert.deepEqual(hits.map(h=>h.kind),['summary','note','card','tutor','study']);
  assert.deepEqual(hits.map(h=>h.page),[undefined,3,1,undefined,2]);
  assert.deepEqual((await find('b')).map(h=>h.kind),['summary']);
  assert.equal((await find('a',[])).length,0);
  assert.equal((await find('a',[{...file,subjectId:'inactive'}])).length,0);
  choosePeriod('evening');
  assert.equal((await find()).some(h=>h.kind==='study'),false);
  assert.deepEqual((await find('a',[{...file,id:'evening-id'}])).map(h=>h.kind),['summary']);
 }finally{delete globalThis.localStorage}
});
