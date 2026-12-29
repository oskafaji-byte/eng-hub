import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {checkHeaders,checkCors,checkOutput} from './security-gate.mjs'
const headers=readFileSync('public/_headers','utf8')
test('Required browser protections and approved R2 site',()=>{
 checkHeaders(headers)
 for(const field of ['Strict-Transport-Security','frame-ancestors','script-src','X-Content-Type-Options']){
  assert.throws(()=>checkHeaders(headers.replace(field,'missing')))
 }
 const cfg=JSON.parse(readFileSync('scripts/lecture-cors.json','utf8'))
 checkCors(cfg)
 cfg.rules[0].allowed.origins.push('*')
 assert.throws(()=>checkCors(cfg))
})
test('Block private files and redact synthetic credentials',t=>{
 const dir=mkdtempSync(join(tmpdir(),'notice-gate-'))
 t.after(()=>rmSync(dir,{recursive:true,force:true}))
 writeFileSync(join(dir,'_headers'),headers)
 const page=join(dir,'index.html')
 writeFileSync(page,'<main>OK</main>')
 assert.equal(checkOutput(dir),1)
 const fixture='sb_secret_'+'x'.repeat(30)
 writeFileSync(page,fixture)
 assert.throws(()=>checkOutput(dir),e=>e.message.includes('withheld')&&!e.message.includes(fixture))
 writeFileSync(page,'safe')
 writeFileSync(join(dir,'.env.local'),'test')
 assert.throws(()=>checkOutput(dir))
})
