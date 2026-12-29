import {serverBrowser} from './studentSessionPreview'
import {period} from './period'
import {supabase} from './supabase'
import type {UserProfile} from '../types'
const flag='notice-push-v1'
export function enabled(){
 try{const [shift,until]=String(localStorage.getItem(flag)).split(':');return shift===period&&Number(until)>Date.now()}catch{return false}
}
export async function device(body:object,token?:string){
 const r=await fetch('/notice-device',{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
 headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),keepalive:true,signal:AbortSignal.timeout(8000)})
 if(!r.ok)throw Error('Push unavailable')
 return r.json()
}
export async function stopPush(){
 try{localStorage.removeItem(flag)}catch{/* continue with provider */}
 const reg=await navigator.serviceWorker.getRegistration()
 const sub=await reg?.pushManager?.getSubscription()
 if(!sub)return
 const remove=device({action:'remove',dest:sub.endpoint}).then(()=>true,()=>false)
 const revoked=await sub.unsubscribe().catch(()=>false)
 if(!revoked&&!await remove)throw Error('Retry removal')
}
export async function leavePush(){
 try{if(!localStorage.getItem(flag))return}catch{return}
 await Promise.race([stopPush().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,1800))])
}
export async function subscribe(user:UserProfile){
 const reg=await navigator.serviceWorker.getRegistration()
 if(!reg?.active)throw Error()
 const {key}=await device({action:'key'})
 const applicationServerKey=Uint8Array.from(atob(key.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
 const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey})
 try{
   const student=user.role==='student'
   const token=student?undefined:(await supabase?.auth.getSession())?.data.session?.access_token
   await device({action:'add',dest:sub.endpoint,shift:period,grade:user.stage,browser:student?serverBrowser(user.id):undefined},token)
   localStorage.setItem(flag,period+':'+(Date.now()+90*86400000))
 }catch(e){await sub.unsubscribe().catch(()=>false);throw e}
}
