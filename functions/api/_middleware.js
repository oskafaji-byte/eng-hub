import {securitySignal} from '../../server/security-signal.js'
import {writesAllowed} from '../../server/emergency.js'
import { permittedSource, serviceFetch } from '../../server/request-policy.js';
// Best-effort, per-isolate limit. Never trust caller-provided forwarding chains.
const windows = new Map()
let reportWindow=0, reports=0
const deny = status => Response.json({error:status===429?'Try later':'Session verification required'},{
  status,headers:{'Cache-Control':'no-store',...(status===429?{'Retry-After':'60'}:{})}
})
function windowFor(ip){
  const now=Date.now()
  let bucket=windows.get(ip)
  if(!bucket||bucket.until<=now){
    if(windows.size>=4096) windows.delete(windows.keys().next().value)
    bucket={until:now+60000,requests:0,failures:0,breakdown:new Map(),reference:crypto.randomUUID()}
    windows.set(ip,bucket)
  }
  return bucket
}
async function recordBurst(endpoint,key,event){
  try{
    const headers={apikey:key,'Content-Type':'application/json',Prefer:'return=minimal'}
    if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key
    const response=await serviceFetch(endpoint+'/rest/v1/enghub_admin_activity',{
      method:'POST',headers,signal:AbortSignal.timeout(5000),
      body:JSON.stringify({area:'admin_api',action:'DENIED_BURST',...event})
    })
    if(!response.ok)console.warn('Security event not recorded',response.status)
  }catch{console.warn('Security event unavailable')}
}
export async function onRequest({request,env,next,waitUntil,data}){
  if (!permittedSource(request)) return Response.json({error:'Forbidden'}, {status:403});
  const route=new URL(request.url).pathname.replace(/\/+$/,'').split('/').pop()
  if(request.method==='GET'&&['student-tools','material-order'].includes(route))return next()
  const ip=request.headers.get('CF-Connecting-IP')
  const bucket=ip?windowFor(ip):null
  if(bucket&&(++bucket.requests>120||bucket.failures>=12))return deny(429)
  const endpoint=(env.SUPABASE_URL||env.VITE_SUPABASE_URL||'').replace(/\/+$/,'')
  const key=env.SUPABASE_SERVICE_ROLE_KEY
  if(!endpoint||!key)return deny(503)
  let actor=null
  function refused(status,reason=status===401?'session':'permission'){
    if(bucket){
      const operation=['accounts','catalog-health','subjects','material-order','r2-upload','student-tools','material-summary','ai-summary-jobs'].includes(route)?route:'other'
      // Only fixed service and reason codes. Never persist headers, paths or network identifiers.
      const code=operation+':'+reason
      bucket.breakdown.set(code,(bucket.breakdown.get(code)||0)+1)
      if(!bucket.failures){
        bucket.operation=operation
        bucket.reason=reason
        bucket.actor=actor
      }
      if(bucket.operation!==operation)bucket.operation='mixed'
      if(bucket.reason!==reason)bucket.reason='mixed'
      if(bucket.actor!==actor)bucket.actor=null
    }
    if(bucket&&[5,12].includes(++bucket.failures)){
      console.warn('Repeated admin API denials',bucket.reference)
      const now=Date.now()
      if(now>=reportWindow){reportWindow=now+60000;reports=0}
      // Bound writes per isolate without suppressing every other network for 10 seconds.
      if(reports++<30){
        const breakdown=Array.from(bucket.breakdown,([code,n])=>code+':'+n).join(',')
        const record_id=['v1',bucket.reference,bucket.failures,bucket.operation,bucket.reason,breakdown].join('|')
        if (bucket.failures === 12 && env.NOTICE_VAPID) waitUntil(securitySignal(env,'DENIED_BURST'))
        waitUntil(recordBurst(endpoint,key,{record_id,...(bucket.actor?{actor:bucket.actor}:{})}))
      }
    }
    return deny(status)
  }
  const dual=['catalog-health','subjects','material-order','r2-upload'].includes(route)
  const token=dual?request.headers.get('X-EngHub-Session'):request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if(!token||token.length>16384||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token))return refused(401,token?'invalid':'missing')
  try{
    const response=await serviceFetch(endpoint+'/auth/v1/user',{headers:{apikey:key,Authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)})
    if([401,403].includes(response.status))return refused(401)
    if(!response.ok)return deny(503)
    const user=await response.json()
    // Read claims only after Supabase authenticated this exact bearer.
    const claims=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')))
    if(!user.id||claims.sub!==user.id)return refused(401)
    actor=user.id
    const meta=user.app_metadata
    if(!['admin','chapter_representative','teacher'].includes(meta?.enghub_role))return refused(403,'role')
    if(user.factors?.some(f=>f.status==='verified')&&claims.aal!=='aal2')return refused(403,'verification')
    if(dual && meta?.enghub_role!=='admin')return refused(403,'role')
    if(meta?.enghub_temporary_password===true){
      if(!(Number(meta.enghub_reset_until)>Date.now())||route!=='accounts'||request.method!=='POST'||(await request.clone().json().catch(()=>null))?.action!=='replaceTemporaryPassword')return refused(403,'temporary')
    }
  }catch{return deny(503)}
  if (route==='r2-upload' && !await writesAllowed(env)) return Response.json({error:'Uploads paused'}, {status:503})
  if(data&&dual)data.verifiedFileAdmin=actor
  const result=await next()
  if([401,403].includes(result.status))return refused(result.status)
  return result
}
