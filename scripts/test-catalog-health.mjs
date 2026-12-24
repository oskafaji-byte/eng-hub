import assert from 'node:assert/strict'
import {analyze} from '../server/catalog-health.js'
const host='https://example.org'
const row={title:'A',file_url:host+'/storage/v1/object/public/materials/a%20b',file_size_kb:3}
const rows=[row,row,{...row,file_url:row.file_url+'z'}]
const objects=[{name:'a b',id:'1'},{name:'extra',id:'2'},{name:'folder',id:null}]
assert.deepEqual(analyze(rows,objects,host,true),{shared:1,possible:1,scanned:2,unlinked:1,missing:1})
assert.equal(analyze(rows,objects,host,false).missing,null)
