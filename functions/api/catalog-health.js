import {inventory} from '../../server/pulse-inventory.js'
import {createClient} from '@supabase/supabase-js'
import {serviceFetch} from '../../server/request-policy.js'
import {analyze} from '../../server/catalog-health.js'

// Authenticated admin only via /api middleware. Never return object names or URLs.
export async function onRequestGet({env,request}){
 const headers={'Cache-Control':'private, no-store'}
 try{
  const endpoint=env.SUPABASE_URL||env.VITE_SUPABASE_URL
  const db=createClient(endpoint,env.SUPABASE_SERVICE_ROLE_KEY,{global:{fetch:serviceFetch},auth:{persistSession:false,autoRefreshToken:false}})
  const catalogs=await Promise.all(['materials','eve_materials'].map(async table=>{
   const {data,error,count}=await db.from(table).select('file_url,title,file_size_kb',{count:'exact'}).limit(1000)
   if(error||count!==data?.length)throw Error()
   return data
  }))
  const objects=[]
  let complete=false
  for(let offset=0;offset<1000;offset+=100){
   const {data,error}=await db.storage.from('materials').list('',{limit:100,offset,sortBy:{column:'name',order:'asc'}})
   if(error||!data)throw Error()
   objects.push(...data)
   if(data.length<100){complete=true;break}
  }
  const extra=request&&new URL(request.url).searchParams.get('inventory')==='1'?await inventory(catalogs.flat(),env):{}
  return Response.json({...extra,...analyze(catalogs.flat(),objects,endpoint,complete),counts:catalogs.map(rows=>rows.length)},{headers})
 }catch{return Response.json({error:'Incomplete catalog'},{status:503,headers})}
}
