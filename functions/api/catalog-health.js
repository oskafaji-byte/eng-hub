import {inventory} from '../../server/pulse-inventory.js'
import {createClient} from '@supabase/supabase-js'
import {serviceFetch} from '../../server/request-policy.js'
import {analyze,scanTree,storageIssues} from '../../server/catalog-health.js'

// Authenticated admin only via /api middleware. Never return object names or URLs.
export async function onRequestGet({env,request}){
 const headers={'Cache-Control':'private, no-store'}
 try{
  const endpoint=env.SUPABASE_URL||env.VITE_SUPABASE_URL
  const db=createClient(endpoint,env.SUPABASE_SERVICE_ROLE_KEY,{global:{fetch:serviceFetch},auth:{persistSession:false,autoRefreshToken:false}})
  const catalogs=await Promise.all(['materials','eve_materials'].map(async table=>{
   const rows=[]
   for(let offset=0;offset<5000;offset+=500){
    const {data,error,count}=await db.from(table).select('file_url,title,file_size_kb',{count:'exact'}).order('id').range(offset,offset+499)
    if(error||!data)throw Error()
    rows.push(...data)
    if(count===rows.length)return rows
    if(!data.length)break
   }
   throw Error('Incomplete catalog')
  }))
  const {objects,complete,folders}=await scanTree(db.storage.from('materials'))
  const problems=storageIssues(catalogs.flat(),objects,endpoint,complete)
  const extra=request&&new URL(request.url).searchParams.get('inventory')==='1'?await inventory(catalogs.flat(),env):{}
  return Response.json({...extra,folders,empty:problems.empty,invalid:(extra.invalid||0)+problems.invalid,examples:[...problems.examples,...(extra.examples||[])],...analyze(catalogs.flat(),objects,endpoint,complete),counts:catalogs.map(rows=>rows.length)},{headers})
 }catch{return Response.json({error:'Incomplete catalog'},{status:503,headers})}
}
