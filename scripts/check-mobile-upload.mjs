import {writeFileSync,unlinkSync,mkdtempSync,rmdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {createHash,timingSafeEqual} from 'node:crypto'
import {onRequest as upload} from '../functions/api/r2-upload.js'
Object.defineProperty(crypto.subtle,'timingSafeEqual',{value:timingSafeEqual})
let issuedKey=''
const env={
 R2_UPLOAD_PASSPHRASE:'fixture',R2_ACCOUNT_ID:'0'.repeat(32),R2_BUCKET_NAME:'mock',
 R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'fixture',R2_PUBLIC_BASE_URL:'https://example.invalid',
 MATERIALS_BUCKET:{get:async (key,{range})=>valid&&key===issuedKey?{size:bytes.length,arrayBuffer:async()=>bytes.slice(range.offset,range.offset+range.length)}:null}
}
import {build} from 'esbuild'
import {PDFDocument} from 'pdf-lib'
import assert from 'node:assert/strict'
const {chromium,webkit,devices}=createRequire(import.meta.url)(process.env.QA_PLAYWRIGHT||'playwright')
const pdf=await PDFDocument.create()
pdf.addPage()
const bytes=Buffer.concat([Buffer.from(await pdf.save()),Buffer.alloc(48*1024*1024,32)])
const bundle=(await build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import React from 'react'
import {createRoot} from 'react-dom/client'
import {CoursesView} from './src/components/CoursesView'
import {supabase} from './src/lib/supabase'
supabase.auth.getSession=async()=>({data:{session:{access_token:'test-only'}}})
createRoot(document.getElementById('root')).render(<CoursesView lang="ar" currentUser={{role:'admin',id:'mock',stage:1}} settings={{defaultStage:1,activeStages:[1],activeCategories:['lecture']}} subjects={[{stage:1,id:'test',nameAr:'تجربة',nameEn:'Test',semester:1,code:'QA'}]} materials={[]} offlineIds={[]} onAddMaterial={m=>window.saved=m.fileUrl} />)
`},bundle:true,write:false,loader:{'.css':'empty'},jsx:'automatic',define:{'import.meta.env':JSON.stringify({VITE_SUPABASE_URL:'https://example.invalid',VITE_SUPABASE_ANON_KEY:'mock'}),'process.env.NODE_ENV':'"production"'}})).outputFiles[0].contents
let phases=[],valid=false
const server=createServer(async(req,res)=>{
 if(req.url==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end('<html dir="rtl"><meta name="viewport" content="width=device-width"><div id="root"></div><script src="/bundle.js"></script></html>')}
 if(req.url==='/bundle.js'){res.setHeader('Content-Type','text/javascript');return res.end(bundle)}
 if(req.url==='/put'){
 assert.equal(req.headers['if-none-match'],'*')
 const h=createHash('sha256')
 for await(const b of req)h.update(b)
 valid=h.digest('hex')===createHash('sha256').update(bytes).digest('hex')
 phases.push('put');return res.end()
 }
 if(req.url==='/api/r2-upload'){
 let data='';for await(const b of req)data+=b
 const input=JSON.parse(data)
 const request=new Request('https://example.invalid/api/r2-upload',{method:'POST',headers:req.headers,body:data})
 const result=await upload({env,request,data:req.headers['x-enghub-session']==='test-only'?{verifiedFileAdmin:'test-only'}:{}})
 const response=await result.json()
 if(!result.ok){res.writeHead(result.status);return res.end('{}')}
 if(!input.action){
  const signed=new URL(response.uploadUrl)
  assert.ok(signed.searchParams.has('X-Amz-Signature'))
  assert.ok(signed.searchParams.get('X-Amz-SignedHeaders').includes('if-none-match'))
  assert.equal(signed.searchParams.get('X-Amz-Expires'),'900')
  assert.ok(signed.pathname.endsWith('/'+response.key))
  issuedKey=response.key
  response.uploadUrl='/put'
 }
 phases.push(input.action||'ticket')
 return res.end(JSON.stringify(response))
 }
 res.writeHead(404);res.end()
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
try{
 const engine=process.argv.includes('--webkit')?webkit:chromium
 const browser=await engine.launch(engine===webkit?{}:{channel:'chrome'})
 try{
 const page=await browser.newPage(devices[engine===webkit?'iPhone 13':'Pixel 5'])
 page.setDefaultTimeout(7000)
 page.on('pageerror',e=>console.log(e.message.slice(0,100)))
 const origin='http://127.0.0.1:'+server.address().port
 await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort())
 await page.goto(origin)
 const button=page.locator('button[aria-label]').filter({visible:true})
 console.log(await button.evaluateAll(bs=>bs.map(b=>b.getAttribute('aria-label')).slice(0,12)))
 await page.locator('button[aria-label*="رفع"]').first().click()
 const picker=page.locator('input[type=file]').first()
 const dir=mkdtempSync(join(tmpdir(),'lecture-'))
 const filename=join(dir,'test.pdf')
 writeFileSync(filename,bytes)
 try{
 await picker.setInputFiles(filename,{timeout:30000})
 const form=page.locator('form').filter({has:page.locator('input[type=file]')}).first()
 await form.locator('input[type=password]').fill('fixture')
 await form.locator('button[type=submit]').click()
 await page.waitForFunction(()=>!!window.saved,null,{timeout:30000})
 assert.equal(await page.evaluate(()=>window.saved),env.R2_PUBLIC_BASE_URL+'/'+issuedKey)
 assert.deepEqual(phases,['ticket','put','verify']);assert.ok(valid)
 console.log(engine.name(),bytes.length,'byte match and verified file callback')
 }finally{unlinkSync(filename);rmdirSync(dir)}
 }finally{await browser.close()}
}finally{server.close()}
