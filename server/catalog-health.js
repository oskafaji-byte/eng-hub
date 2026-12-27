export function analyze(rows,objects,endpoint,complete){
 const links=new Set(),groups=new Map(),refs=new Set(),names=new Set()
 const root=new URL('/storage/v1/object/public/materials/',endpoint).href
 let shared=0,possible=0
 for(const item of objects)if(item.id)names.add(item.name)
 for(const row of rows){
  if(!row.file_url)continue
  const link=row.file_url
  if(links.has(link)){shared++;continue}
  links.add(link)
  if(row.title && row.file_size_kb>0){
   const key=JSON.stringify([row.title.trim().toLowerCase(),row.file_size_kb])
   if(groups.has(key))possible++
   groups.set(key,true)
  }
  try{
   const url=new URL(link)
   if(url.href.startsWith(root)){
    const name=decodeURIComponent(url.href.slice(root.length).split(/[?#]/)[0])
    if(name)refs.add(name)
   }
  }catch{}
 }
 return {shared,possible,scanned:names.size,unlinked:[...names].filter(n=>!refs.has(n)).length,
 missing:complete?[...refs].filter(n=>!names.has(n)).length:null}
}

// Bounded breadth-first listing. Only storage-returned names are used as prefixes.
export async function scanTree(bucket, budget=24){
 const folders=[''],objects=[],visited=new Set()
 let pages=0
 for(const prefix of folders){
  if(visited.has(prefix))continue
  visited.add(prefix)
  for(let offset=0;;offset+=500){
   if(++pages>budget)return {objects,complete:false,folders:visited.size-1}
   const {data,error}=await bucket.list(prefix,{limit:500,offset,sortBy:{column:'name',order:'asc'}})
   if(error||!Array.isArray(data))throw Error('Incomplete inventory')
   for(const item of data){
    if(!item.name||item.name.includes('/')||['.','..'].includes(item.name))return {objects,complete:false,folders:visited.size-1}
    const name=prefix?prefix+'/'+item.name:item.name
    if(item.id)objects.push({id:item.id,name,size:item.metadata?.size})
    else folders.push(name)
   }
   if(data.length<500)break
  }
 }
 return {objects,complete:true,folders:visited.size-1}
}
export function storageIssues(rows,objects,endpoint,complete){
 const root=new URL('/storage/v1/object/public/materials/',endpoint).href
 const found=new Map(objects.map(item=>[item.name,item.size]))
 const affected=new Set()
 let invalid=0,empty=0
 const examples=[]
 for(const row of rows){
  if(!row.file_url?.startsWith(root))continue
  let name
  try{name=decodeURIComponent(row.file_url.slice(root.length).split(/[?#]/)[0])}catch{name=''}
  if(affected.has(name))continue
  if(!name)invalid++
  else if(found.has(name)){
    if(found.get(name)!==0&&found.get(name)!=='0')continue
    empty++
  }else if(!complete)continue
  affected.add(name)
  if(examples.length<8)examples.push(String(row.title||'—').slice(0,100))
 }
 return {examples,empty,invalid}
}
