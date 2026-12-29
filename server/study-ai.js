import {permittedSource,serviceFetch} from './request-policy.js'
const windows=new Map()
export async function studyAi({request,env},staff=false){
  const fail=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})
  if(request.method!=='POST'||!permittedSource(request)||request.headers.get('Origin')!==new URL(request.url).origin)return fail(403)
  const size=Number(request.headers.get('Content-Length'))
  if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type'))||!(size>0&&size<=68000000))return fail(413)
  if(!env.AI_SUMMARY_WORKER)return fail(503)
  const ip=request.headers.get('CF-Connecting-IP')||'shared'
  const now=Date.now()
  let bucket=windows.get(ip)
  if(!bucket||bucket.until<=now){
    if(windows.size>=4096)windows.delete(windows.keys().next().value)
    bucket={until:now+60000,n:0};windows.set(ip,bucket)
  }
  if(++bucket.n>12)return fail(429)
  try{
    if(!staff){
      const id=request.headers.get('X-Study-Device')
      if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))return fail(401)
      const key=env.SUPABASE_SERVICE_ROLE_KEY
      if(!key)return fail(503)
      const url=new URL('/rest/v1/enghub_presence',env.SUPABASE_URL||env.VITE_SUPABASE_URL)
      if(Date.now()>=Date.parse('2027-01-01T06:00:00Z')||env.STUDENT_SESSION_PREVIEW==='1'){
        url.pathname='/rest/v1/rpc/enghub_verify_student'
        const proof=request.headers.get('X-Study-Session')
        if(!proof)return fail(401)
        const checked=await serviceFetch(url,{method:'POST',headers:{apikey:key,...(key.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+key}),'content-type':'application/json','x-study-session':proof},body:JSON.stringify({device:id}),signal:AbortSignal.timeout(8000)})
        if(!checked.ok||await checked.json()!==true)return fail(403)
      }
      url.pathname='/rest/v1/enghub_presence'
      url.search=new URLSearchParams({select:'last_seen',identity:'eq.browser:'+id,last_seen:'gt.'+new Date(Date.now()-604800000).toISOString(),limit:'1'})
      const check=await serviceFetch(url,{headers:{apikey:key,Authorization:'Bearer '+key},signal:AbortSignal.timeout(8000)})
      if(!check.ok)return fail(503)
      if(!(await check.json())?.[0]?.last_seen)return fail(403)
    }
    return await env.AI_SUMMARY_WORKER.fetch('https://eng-hub-ai-summary.internal/study',{method:'POST',body:request.body})
  }catch{return fail(503)}
}
