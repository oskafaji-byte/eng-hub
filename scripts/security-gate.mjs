import {spawnSync} from 'node:child_process'
import {readFileSync,readdirSync,existsSync} from 'node:fs'
import {join,extname,basename} from 'node:path'
import {fileURLToPath} from 'node:url'

export function checkHeaders(text){
 const all=text.replaceAll('\r','').split(/^\/\*\s*$/m)[1]?.split(/^\S/m)[0]||''
 const headers=new Map(all.split('\n').filter(s=>s.includes(':')).map(line=>{
  const [key,...rest]=line.split(':')
  return [key.trim().toLowerCase(),rest.join(':').trim().toLowerCase()]
 }))
 const csp=new Map((headers.get('content-security-policy')||'').split(';').map(x=>{
  const [key,...values]=x.trim().split(/\s+/)
  return [key,values.join(' ')]
 }))
 if(!["'self'","'self' 'wasm-unsafe-eval'"].includes(csp.get('script-src'))||
    csp.get('default-src')!=="'self'"||csp.get('base-uri')!=="'none'"||
    csp.get('frame-ancestors')!=="'none'"||csp.get('object-src')!=="'none'"||
    csp.get('form-action')!=="'self'")throw Error('Restore the approved CSP restrictions')
 const age=headers.get('strict-transport-security')?.match(/^max-age=(\d+)(?:;|$)/)
 if(!age||Number(age[1])<31536000||headers.get('x-content-type-options')!=='nosniff'||
    headers.get('x-frame-options')!=='deny')throw Error('Check HSTS, framing and content type protections')
}
export function checkCors(config){
 const rules=config.rules
 if(!Array.isArray(rules)||rules.length!==1)throw Error('Review R2 CORS rules')
 const {origins,methods,headers}=rules[0].allowed
 if(origins.length!==1||origins[0]!=='https://eng-hub-dws.pages.dev'||
    !methods.includes('PUT')||methods.some(x=>!['GET','HEAD','PUT'].includes(x))||
    !headers.includes('If-None-Match')||headers.some(x=>!['Content-Type','Range','If-None-Match'].includes(x)))throw Error('Review the permitted R2 origin, methods and headers')
}
export function checkOutput(root){
 const known=['GEMINI_API_KEY','SUPABASE_SERVICE_ROLE_KEY','R2_SECRET_ACCESS_KEY','NOTICE_VAPID','LECTURE_COOKIE_SECRET','R2_UPLOAD_PASSPHRASE'].map(k=>process.env[k]).filter(v=>v&&v.length>=12)
 let count=0
 function visit(dir){
  for(const entry of readdirSync(dir,{withFileTypes:true})){
   const path=join(dir,entry.name)
   if(entry.isSymbolicLink()||/^(?:\.env(?:\.|$)|\.dev\.vars|\.git$)|\.(?:pem|key|p12|dump|sql|map)$/i.test(entry.name))throw Error('Private file type found in build output')
   if(entry.isDirectory()){visit(path);continue}
   if(!/\.(?:html?|js|mjs|cjs|json|webmanifest|css|txt|xml|svg|ya?ml)$/i.test(entry.name))continue
   count++
   const body=readFileSync(path,'utf8')
   if(known.some(value=>body.includes(value))||/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|sb_secret_[\w-]{20,}|AIza[\w-]{35}/.test(body))
    throw Error('Potential private credential in built '+extname(path)+' file. Value withheld.')
  }
 }
 if(!existsSync(join(root,'index.html')))throw Error('Missing application build')
 checkHeaders(readFileSync(join(root,'_headers'),'utf8'))
 visit(root)
 return count
}
export function gate(){
 checkHeaders(readFileSync('public/_headers','utf8'))
 checkCors(JSON.parse(readFileSync('scripts/lecture-cors.json','utf8')))
 const suites=['admin-security','invite-reveal','lecture-gate','notice-push','request-policy','staff-accounts','staff-security','student-preview','study-gateway','subject-audit','topic-files','weekly-presence','periods','security-gate']
 const args=['--test','--test-reporter=tap',...suites.map(name=>'scripts/test-'+name+'.mjs')]
 if(Number(process.versions.node.split('.')[0])===22)args.unshift('--experimental-strip-types')
 const r=spawnSync(process.execPath,args,{encoding:'utf8',timeout:120000})
 const n=Number(r.stdout?.match(/^# pass (\d+)/m)?.[1]||0)
 if(r.status!==0||n<suites.length||!/^# skipped 0$/m.test(r.stdout)||!/^# todo 0$/m.test(r.stdout)){
  const failed=suites.filter(name=>r.stdout?.includes('not ok')&&r.stdout?.includes('test-'+name+'.mjs:'))
  throw Error('Security tests failed or incomplete. Run node --test locally. '+failed.join(', '))
 }
 console.log('Security checks passed:',n,'tests, headers and R2 configuration')
}
if(process.argv[1]&&basename(process.argv[1])===basename(fileURLToPath(import.meta.url))){
 try{
  if(process.argv[2]==='--output')console.log('Checked public build text files:',checkOutput('dist'))
  else gate()
 }catch(e){
  console.error('Release blocked.',e instanceof SyntaxError||e.code?'Check security configuration and required files.':e.message)
  process.exitCode=1
 }
}
