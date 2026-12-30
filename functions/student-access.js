import {elevated, securitySignal} from '../server/security-signal.js'
import {permittedSource,serviceFetch} from '../server/request-policy.js'
export async function onRequest({request,env,waitUntil}){
 const reply=(status,body={})=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
 if(request.method!=='POST'||!permittedSource(request)||request.headers.get('Origin')!==new URL(request.url).origin)return reply(403)
 const size=Number(request.headers.get('Content-Length'))
 if(!size||size>512||request.headers.get('Content-Type')!=='application/json')return reply(400)
 const ip=request.headers.get('CF-Connecting-IP')
 if(!ip)return reply(503)
 const key=env.SUPABASE_SERVICE_ROLE_KEY
 if(!key)return reply(503)
 try{
  const {invite_code,attempt_id}=await request.json()
  if(typeof invite_code!=='string'||!invite_code.trim()||invite_code.length>64||typeof attempt_id!=='string'||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(attempt_id))return reply(400)
  const headers={apikey:key,'Content-Type':'application/json'}
  if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key
  const res=await serviceFetch((env.SUPABASE_URL||env.VITE_SUPABASE_URL).replace(/\/+$/,'')+'/rest/v1/rpc/enghub_start_student',{method:'POST',headers,
   body:JSON.stringify({invite_code,attempt_id,source_ip:ip}),signal:AbortSignal.timeout(8000)})
  if(!res.ok)return reply(503)
  const session=await res.json()
  const kind = session ? 'JOIN_SURGE' : 'INVITE_SURGE'
  if (elevated(kind,ip)) waitUntil?.(securitySignal(env,kind))
  return session?reply(200,session):reply(403)
 }catch{return reply(503)}
}
