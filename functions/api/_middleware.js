// Best-effort, per-isolate limit. Never trust caller-provided forwarding chains.
const windows = new Map()
let nextReport=0
const deny = status => Response.json({error:status===429?'Try later':'Session verification required'},{
  status,headers:{'Cache-Control':'no-store',...(status===429?{'Retry-After':'60'}:{})}
})
function windowFor(ip){
  const now=Date.now()
  let bucket=windows.get(ip)
  if(!bucket||bucket.until<=now){
    if(windows.size>=4096) windows.delete(windows.keys().next().value)
    bucket={until:now+60000,requests:0,failures:0,reference:crypto.randomUUID()}
    windows.set(ip,bucket)
  }
  return bucket
}
async function recordBurst(endpoint,key,reference){
  try{
    const headers={apikey:key,'Content-Type':'application/json',Prefer:'return=minimal'}
    if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key
    const response=await fetch(endpoint+'/rest/v1/enghub_admin_activity',{
      method:'POST',headers,signal:AbortSignal.timeout(5000),
      body:JSON.stringify({area:'admin_api',action:'DENIED_BURST',record_id:reference})
    })
    if(!response.ok)console.warn('Security event not recorded',response.status)
  }catch{console.warn('Security event unavailable')}
}
export async function onRequest({request,env,next,waitUntil}){
  const route=new URL(request.url).pathname.replace(/\/+$/,'').split('/').pop()
  if(request.method==='GET'&&['student-tools','material-order'].includes(route))return next()
  const ip=request.headers.get('CF-Connecting-IP')
  const bucket=ip?windowFor(ip):null
  if(bucket&&(++bucket.requests>120||bucket.failures>=12))return deny(429)
  const endpoint=(env.SUPABASE_URL||env.VITE_SUPABASE_URL||'').replace(/\/+$/,'')
  const key=env.SUPABASE_SERVICE_ROLE_KEY
  if(!endpoint||!key)return deny(503)
  function refused(status){
    if(bucket&&++bucket.failures===5){
      console.warn('Repeated admin API denials',bucket.reference)
      if(Date.now()>=nextReport){
        nextReport=Date.now()+10000
        waitUntil(recordBurst(endpoint,key,bucket.reference))
      }
    }
    return deny(status)
  }
  const dual=['subjects','material-order','r2-upload'].includes(route)
  const token=dual?request.headers.get('X-EngHub-Session'):request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if(!token||token.length>16384||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(token))return refused(401)
  try{
    const response=await fetch(endpoint+'/auth/v1/user',{headers:{apikey:key,Authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)})
    if([401,403].includes(response.status))return refused(401)
    if(!response.ok)return deny(503)
    const user=await response.json()
    // Read claims only after Supabase authenticated this exact bearer.
    const claims=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')))
    if(!user.id||claims.sub!==user.id)return refused(401)
    const meta=user.app_metadata
    if(user.factors?.some(f=>f.status==='verified')&&claims.aal!=='aal2')return refused(403)
    if(dual && meta?.enghub_role!=='admin')return refused(403)
    if(meta?.enghub_temporary_password===true){
      if(route!=='accounts'||request.method!=='POST'||(await request.clone().json().catch(()=>null))?.action!=='replaceTemporaryPassword')return refused(403)
    }
  }catch{return deny(503)}
  const result=await next()
  if([401,403].includes(result.status))return refused(result.status)
  return result
}
