export const transition=Date.parse('2027-01-01T06:00:00Z')
export const production=import.meta.env?.PROD===true
const endpoint=import.meta.env?.VITE_SUPABASE_URL as string|undefined
export const preview=production||!!(import.meta.env?.DEV&&import.meta.env?.VITE_STUDENT_SESSION_PREVIEW==='1'&&endpoint&&
 ['localhost','127.0.0.1'].includes(new URL(endpoint).hostname)&&['localhost','127.0.0.1'].includes(location.hostname))
const storage=production?'enghub-session-v1':'student-preview-v1'
export function saveTicket(data:{browser:string;ticket:string},localId=data.browser){
 if(!preview||typeof data?.ticket!=='string'||data.ticket.length!==72||typeof data.browser!=='string')throw Error('Invalid session')
 localStorage.setItem(storage,JSON.stringify({localId,browser:data.browser,ticket:data.ticket}))
}
export function ticket(browser?:string):string{
 if(!preview)return ''
 try{
  const v=JSON.parse(localStorage.getItem(storage)||'null')
  return v&&(!browser||browser===v.localId)?v.ticket:''
 }catch{return ''}
}
// The old key stays local for reading progress. Only the issued identity goes to RPCs.
export function serverBrowser(localId:string){
 if(!preview||(production&&!ticket(localId)))return localId
 try{
  const v=JSON.parse(localStorage.getItem(storage)||'null')
  return v?.localId===localId&&typeof v.browser==='string'?v.browser:null
 }catch{return null}
}
export function forgetTicket(){if(preview)localStorage.removeItem(storage)}
export const sessionFetch:typeof fetch=async(input,init)=>{
 const url=new URL(input instanceof Request?input.url:String(input),location.origin)
 const token=ticket()
 if(!token||!endpoint||url.origin!==new URL(endpoint).origin||!url.pathname.startsWith('/rest/v1/'))return fetch(input,init)
 const headers=new Headers(init?.headers||(input instanceof Request?input.headers:undefined))
 headers.set('x-study-session',token)
 return fetch(input,{...init,headers,redirect:'error',cache:'no-store'})
}
