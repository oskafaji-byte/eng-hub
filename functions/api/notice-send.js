import {valid,uuid,allowed,authorization,publicKey,db,reply} from '../../server/notice-push.js'
// /api middleware verifies staff session, MFA and temporary-password policy.
export async function onRequest({request,env}){
 if(!valid(request))return reply(403)
 try{
   const {shift,item}=await request.json()
   if(!uuid(item)||!['morning','evening'].includes(shift))return reply(400)
   publicKey(env)
   const rows=await db(env,'rpc/notice_batch',{shift,item})
   const tokens=new Map(),gone=[]
   for(let i=0;i<rows.length;i+=5)await Promise.allSettled(rows.slice(i,i+5).map(async({dest,device})=>{
     if(!allowed(dest))return
     const origin=new URL(dest).origin
     if(!tokens.has(origin))tokens.set(origin,authorization(env,origin))
     const r=await fetch(dest,{method:'POST',redirect:'manual',headers:{Authorization:await tokens.get(origin),TTL:'1800'},signal:AbortSignal.timeout(5000)})
     if([404,410].includes(r.status)&&Number.isSafeInteger(device))gone.push(device)
     await r.body?.cancel()
   }))
   if(gone.length)await db(env,'notice_devices?id=in.('+gone.join(',')+')',undefined,'DELETE')
   return reply(200,{more:rows.length===30})
 }catch{return reply(503)}
}
