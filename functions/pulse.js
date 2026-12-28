import { permittedSource, serviceFetch } from '../server/request-policy.js'
const limits=new Map()
export async function onRequest({request,env}){
 const reply=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}})
 if(request.method!=='POST'||!permittedSource(request)||request.headers.get('Origin')!==new URL(request.url).origin)return reply(403)
 if(!request.headers.get('Content-Type')?.startsWith('application/json')||!(Number(request.headers.get('Content-Length'))>0&&Number(request.headers.get('Content-Length'))<=8192))return reply(400)
 const ip=request.headers.get('CF-Connecting-IP')||'shared'
 const now=Date.now()
 let bucket=limits.get(ip)
 if(!bucket||bucket.until<now){
   if(limits.size>=4096)limits.delete(limits.keys().next().value)
   bucket={until:now+60000,n:0};limits.set(ip,bucket)
 }
 if(++bucket.n>120)return reply(429)
 const b=await request.json().catch(()=>null)
 if(!b||!['morning','evening'].includes(b.period)||!['Android','Windows','iOS','Other'].includes(b.device)||
 !Number.isInteger(b.stage)||b.stage<1||b.stage>6||!Array.isArray(b.items)||!b.items.length||b.items.length>48)return reply(400)
 const items=[]
 for(const item of b.items){
   const {k,v,id}=item||{}
   if(typeof k!=='string'||!/^((up_|down_|quick_|reach_|simplify_|speed_|explain_)?(courses|announcements|planning|rooms|chat|offline|study|day|library|review|tools|sanad|lecture|summary|quiz|discussion)|done|hit|miss|failed|download|saved|saveFail|loadFail|broken|slow|sync|ms|page|pageMs|win|retry|recovered|repeated|helpful|joined|voted|summaryCopy|downloadFail|offlineFail|missingFile|quotaFail|finishedQuiz|expiredQuiz|summaryYes|summaryNo|aiRequest|aiReject|aiLimit|tokenUnits|browserDay|sessionStart|activeSec|op(Load|Sync|File|Notice|Settings)(Count|Ms|Slow|Fail))$/.test(k)||!Number.isInteger(v)||v<1||v>((['ms','pageMs','activeSec'].includes(k)||k.endsWith('Ms'))?600000:100))return reply(400)
   if(k==='lecture'&&(typeof id!=='string'||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)))return reply(400)
   items.push(k==='lecture'?{k,v,id}:{k,v})
 }
 const key=env.SUPABASE_SERVICE_ROLE_KEY
 if(!key)return reply(503)
 try{
 const headers={apikey:key,'Content-Type':'application/json'}
 if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key
 const result=await serviceFetch((env.SUPABASE_URL||env.VITE_SUPABASE_URL).replace(/\/+$/,'')+'/rest/v1/rpc/enghub_pulse_add',{
   method:'POST',headers,signal:AbortSignal.timeout(7000),body:JSON.stringify({batch:{period:b.period,stage:b.stage,device:b.device,build:(b.version===2?'v2-':'')+(env.CF_PAGES_COMMIT_SHA||'pulse1').slice(0,8),items}})
 })
 return reply(result.ok?204:503)
 }catch{return reply(503)}
}
