import assert from 'node:assert/strict'
import {analyze,scanTree,storageIssues} from '../server/catalog-health.js'
const host='https://example.org'
const row={title:'A',file_url:host+'/storage/v1/object/public/materials/a%20b',file_size_kb:3}
const rows=[row,row,{...row,file_url:row.file_url+'z'}]
const objects=[{name:'a b',id:'1'},{name:'extra',id:'2'},{name:'folder',id:null}]
assert.deepEqual(analyze(rows,objects,host,true),{shared:1,possible:1,scanned:2,unlinked:1,missing:1})
assert.equal(analyze(rows,objects,host,false).missing,null)

const tree={list:async dir=>({data:dir?[{id:'2',name:'a b',metadata:{size:0}}]:[{name:'week',id:null}]})}
const full=await scanTree(tree)
const links=[{...row,file_url:row.file_url.replace('/a%20b','/week/a%20b')},{...row,title:'Missing',file_url:row.file_url+'z'}]
assert.equal(full.complete,true)
assert.equal(analyze(links,full.objects,host,true).missing,1)
assert.deepEqual(storageIssues(links,full.objects,host,true),{empty:1,invalid:0,examples:['A','Missing']})
const partial=await scanTree(tree,1)
assert.equal(partial.complete,false)
assert.deepEqual(storageIssues(links,partial.objects,host,false).examples,[])
assert.equal(analyze(links,partial.objects,host,false).missing,null)
const paged=await scanTree({list:async(_,opts)=>({data:opts.offset?[{id:'501',name:'last'}]:Array.from({length:500},(_,i)=>({id:String(i+1),name:String(i)}))})})
assert.equal(paged.objects.length,501)
