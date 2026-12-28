// Compare only configured storage inventories; never request a URL from a record.
export async function inventory(rows,env){
 const keys=new Set(),issues=[]
 const base=env.R2_PUBLIC_BASE_URL?.replace(/\/+$/,'')+'/'
 const externalExamples=[]
 let external=0
 for(const {file_url:link,title} of rows){
   try{
     const url=new URL(link)
     if(!['http:','https:'].includes(url.protocol))throw Error()
     if(env.R2_PUBLIC_BASE_URL&&url.href.startsWith(base)){
       const key=decodeURIComponent(url.href.slice(base.length).split(/[?#]/)[0])
       if(!key)throw Error()
       keys.add(key)
     }else if(!url.href.startsWith((env.SUPABASE_URL||env.VITE_SUPABASE_URL)?.replace(/\/+$/,'')+'/storage/v1/object/public/materials/')){
       external++
       if(externalExamples.length<12)externalExamples.push({title:String(title||'—').slice(0,100),host:url.hostname})
     }
   }catch{issues.push(String(title||'—').slice(0,100))}
 }
 const basic={externalExamples,invalid:issues.length,examples:issues.slice(0,8),external}
 if(!env.MATERIALS_BUCKET?.list||!env.R2_PUBLIC_BASE_URL)return basic
 try{
   const objects=new Map()
   let cursor
   for(let i=0;i<10;i++){
     const page=await env.MATERIALS_BUCKET.list({limit:1000,cursor})
     for(const obj of page.objects)objects.set(obj.key,obj.size)
     if(!page.truncated){
       const missing=[...keys].filter(k=>!objects.has(k)||!objects.get(k))
       const absent=new Set(missing)
       const titles=rows.filter(r=>{try{return r.file_url.startsWith(base)&&absent.has(decodeURIComponent(r.file_url.slice(base.length).split(/[?#]/)[0]))}catch{return false}})
       return {...basic,r2Bytes:[...objects.values()].reduce((a,b)=>a+b,0),r2Missing:missing.length,
        examples:[...basic.examples,...titles.map(x=>String(x.title||'—').slice(0,100))].slice(0,8)}
     }
     cursor=page.cursor
   }
 }catch{/* Incomplete inventory must never report zero missing. */}
 return basic
}