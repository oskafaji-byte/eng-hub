import {valid,uuid,allowed,publicKey,db,reply} from '../server/notice-push.js'
import {serviceFetch} from '../server/request-policy.js'
const limits=new Map()
export async function onRequest({env,request}){
 if(!valid(request))return reply(403)
 const ip=request.headers.get('CF-Connecting-IP')||'local'
 if(limits.size>4096)limits.clear()
 const bucket=limits.get(ip)
 if(!bucket||bucket.end<Date.now())limits.set(ip,{n:1,end:Date.now()+60000})
 else if(++bucket.n>100)return reply(429)
 try{
   const {action,dest,shift,grade,browser}=await request.json()
   if(action==='key')return reply(200,{key:publicKey(env)})
   if(!allowed(dest))return reply(400)
   if(action==='remove'){
     await db(env,'rpc/notice_remove',{dest})
     return reply(200)
   }
   if(action!=='add'||!['morning','evening'].includes(shift)||!Number.isInteger(grade)||grade<1||grade>6)return reply(400)
   let member
   if(uuid(browser))member='browser:'+browser
   else{
     const token=request.headers.get('Authorization')
     if(!token)return reply(401)
     const r=await serviceFetch((env.SUPABASE_URL||env.VITE_SUPABASE_URL).replace(/\/+$/,'')+'/auth/v1/user',
       {headers:{Authorization:token,apikey:env.SUPABASE_SERVICE_ROLE_KEY},signal:AbortSignal.timeout(5000)})
     if(!r.ok)return reply(401)
     const user=await r.json()
     if(!uuid(user.id)||!['admin','teacher','chapter_representative'].includes(user.app_metadata?.enghub_role))return reply(403)
     member='account:'+user.id
   }
   return reply(await db(env,'rpc/notice_register',{dest,shift,grade,member})?200:403)
 }catch{return reply(503)}
}
