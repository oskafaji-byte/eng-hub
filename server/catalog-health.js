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
    if(!name.includes('/'))refs.add(name)
   }
  }catch{}
 }
 return {shared,possible,scanned:names.size,unlinked:[...names].filter(n=>!refs.has(n)).length,
 missing:complete?[...refs].filter(n=>!names.has(n)).length:null}
}
