export function lectureUrl(raw:string){
 const base=import.meta.env?.VITE_R2_PUBLIC_BASE_URL?.replace(/\/+$/,'')
 if(!base||!raw?.startsWith(base+'/'))return raw
 const url=new URL(raw)
 const dest=new URL('/lecture',location.origin)
 dest.searchParams.set('file',url.pathname.slice(1))
 dest.hash=url.hash
 return dest.href
}
