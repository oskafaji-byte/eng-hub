import {elevated, securitySignal} from '../server/security-signal.js'
import {permittedSource,serviceFetch} from '../server/request-policy.js'
const cutoff=Date.parse('2027-01-01T06:00:00Z')
const baseHeaders={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer'}
const empty=status=>new Response(null,{status,headers:baseHeaders})
const codec=new TextEncoder()
const keyFor=env=>crypto.subtle.importKey('raw',codec.encode(env.LECTURE_COOKIE_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
const cookie=(value,seconds)=>new Response(null,{status:204,headers:{...baseHeaders,'Set-Cookie':'__Secure-study='+value+'; Path=/lecture; HttpOnly; Secure; SameSite=Strict; Max-Age='+seconds}})
async function authorize(request,env){
 if(!permittedSource(request)||request.headers.get('Origin')!==new URL(request.url).origin)return empty(403)
 if(request.headers.get('X-Study-Logout')==='1')return cookie('',0)
 if(!env.LECTURE_COOKIE_SECRET)return empty(503)
 const jwt=request.headers.get('Authorization'),ticket=request.headers.get('X-Study-Session')
 if(!jwt&&!ticket)return empty(403)
 const headers={apikey:env.VITE_SUPABASE_ANON_KEY||request.headers.get('apikey'),'Content-Type':'application/json'}
 if(jwt)headers.Authorization=jwt
 else headers['x-study-session']=ticket
 const response=await serviceFetch((env.SUPABASE_URL||env.VITE_SUPABASE_URL).replace(/\/+$/,'')+'/rest/v1/rpc/enghub_file_session',
  {method:'POST',headers,body:'{}',signal:AbortSignal.timeout(5000)})
 if(!response.ok||await response.json()!==true)return empty(403)
 const exp=String(Math.min(Date.now()+300000,Date.now()<cutoff?cutoff:Infinity))
 const sig=await crypto.subtle.sign('HMAC',await keyFor(env),codec.encode(exp))
 return cookie(exp+'.'+btoa(String.fromCharCode(...new Uint8Array(sig))),300)
}
async function verified(request,env){
 if(Date.now()<cutoff)return true
 const part=request.headers.get('Cookie')?.match(/(?:^|;\s*)__Secure-study=(\d{13})\.([A-Za-z0-9+/]{43}=)(?:;|$)/)
 if(!part||Number(part[1])<=Date.now()||!env.LECTURE_COOKIE_SECRET)return false
 return crypto.subtle.verify('HMAC',await keyFor(env),Uint8Array.from(atob(part[2]),v=>v.charCodeAt(0)),codec.encode(part[1]))
}
export async function onRequest({request,env,waitUntil}){
 try{
  if(request.method==='POST')return await authorize(request,env)
  if(!['GET','HEAD'].includes(request.method))return empty(405)
  if(!await verified(request,env))return empty(403)
  const name=new URL(request.url).searchParams.get('file')||''
  if(!/^[a-z0-9_-][a-z0-9_.-]{0,230}\.(pdf|docx?|dotx|pptx?|xlsx?|odt|odp|ods|txt|md|csv|png|jpe?g|gif|webp|avif|bmp|heic|heif|tiff?)$/i.test(name)||name.includes('..'))return empty(400)
  const bucket=env.MATERIALS_BUCKET
  const head=await bucket.head(name)
  if(!head)return empty(404)
  const size=head.size
  const range=request.headers.get('Range')
  let start=0,end=size-1
  if(range){
   const parts=range.match(/^bytes=(\d*)-(\d*)$/)
   if(!parts||(!parts[1]&&!parts[2]))return empty(416)
   start=parts[1]?Number(parts[1]):Math.max(0,size-Number(parts[2]))
   if(parts[1]&&parts[2])end=Math.min(end,Number(parts[2]))
   if(start>end)return new Response(null,{status:416,headers:{...baseHeaders,'Content-Range':'bytes */'+size}})
  }
  const length=end-start+1
  const mime={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',avif:'image/avif'}[name.split('.').pop().toLowerCase()]
  const headers={...baseHeaders,'Content-Type':mime||'application/octet-stream','Content-Disposition':(mime?'inline':'attachment')+'; filename="'+name+'"',
   'Content-Length':String(length),'Accept-Ranges':'bytes','Content-Security-Policy':"default-src 'none'; frame-ancestors 'self'",ETag:head.httpEtag}
  if(range)headers['Content-Range']='bytes '+start+'-'+end+'/'+size
  const obj=request.method==='HEAD'?null:await bucket.get(name,{range:{offset:start,length},onlyIf:{etagMatches:head.etag}})
  if(request.method!=='HEAD'&&!obj?.body)return empty(409)
  if (request.method==='GET' && start===0 && elevated('FILE_SURGE',request.headers.get('CF-Connecting-IP'),name))
    waitUntil?.(securitySignal(env,'FILE_SURGE'))
  return new Response(obj?.body??null,{status:range?206:200,headers})
 }catch{return empty(503)}
}
