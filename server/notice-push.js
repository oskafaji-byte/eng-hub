import {serviceFetch,permittedSource} from './request-policy.js'
export const reply=(status,data={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
export const uuid=x=>typeof x==='string'&&/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(x)
export function valid(request){
 return request.method==='POST'&&permittedSource(request)&&request.headers.get('Origin')===new URL(request.url).origin&&
 request.headers.get('Content-Type')==='application/json'&&Number(request.headers.get('Content-Length'))>0&&Number(request.headers.get('Content-Length'))<=2048
}
export function allowed(dest){
 return typeof dest==='string'&&dest.length<=1024&&/^https:\/\/(?:fcm\.googleapis\.com\/(?:fcm|wp)\/send|updates\.push\.services\.mozilla\.com\/wpush\/v[12]|web\.push\.apple\.com)\/[A-Za-z0-9_:\-]{32,950}$/.test(dest)
}
export async function db(env,path,body,method='POST'){
 const key=env.SUPABASE_SERVICE_ROLE_KEY
 const headers={apikey:key,'Content-Type':'application/json'}
 if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key
 const r=await serviceFetch((env.SUPABASE_URL||env.VITE_SUPABASE_URL).replace(/\/+$/,'')+'/rest/v1/'+path,
 {method,headers,body:JSON.stringify(body),signal:AbortSignal.timeout(6500)})
 if(!r.ok)throw Error('storage')
 return method==='POST'?r.json():null
}
const encode=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
const ascii=s=>new TextEncoder().encode(s)
export function publicKey(env){
 const {x,y}=JSON.parse(env.NOTICE_VAPID)
 const bytes=atob((x+'=').replaceAll('-','+').replaceAll('_','/'))+atob((y+'=').replaceAll('-','+').replaceAll('_','/'))
 return encode([4,...Array.from(bytes,c=>c.charCodeAt(0))])
}
// RFC 8292, empty payload. No content or account data goes to the push provider.
export async function authorization(env,aud){
 const key=await crypto.subtle.importKey('jwk',JSON.parse(env.NOTICE_VAPID),{name:'ECDSA',namedCurve:'P-256'},false,['sign'])
 const jwt=encode(ascii(JSON.stringify({typ:'JWT',alg:'ES256'})))+'.'+encode(ascii(JSON.stringify({aud,exp:Math.floor(Date.now()/1000)+3600,sub:'https://eng-hub-dws.pages.dev/'})))
 const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,ascii(jwt))
 return 'vapid t='+jwt+'.'+encode(sig)+', k='+publicKey(env)
}
