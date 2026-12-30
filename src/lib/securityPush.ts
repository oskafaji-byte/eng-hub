import {supabase} from './supabase'
import {device} from './noticePush'

const scope = '/security-alerts/'
async function registration(){
  const reg = await navigator.serviceWorker.getRegistration(scope)
  return reg?.scope === new URL(scope,location.origin).href ? reg : undefined
}
async function update(dest:string,operation:string){
  const result = await supabase?.rpc('enghub_security_device',{dest,operation})
  if(!result || result.error) throw Error('Registration unavailable')
  return result.data===true
}
export async function securityEnabled(){
  const sub = await (await registration())?.pushManager.getSubscription()
  return sub ? update(sub.endpoint,'status') : false
}
export async function enableSecurity(){
  if(await Notification.requestPermission()!=='granted') throw Error('Permission')
  const reg = await navigator.serviceWorker.register('/security-worker.js',{scope})
  const worker = reg.installing || reg.waiting
  if(!reg.active && worker) await new Promise<void>((resolve,reject)=>{
    const timer = setTimeout(reject,10000)
    worker.onstatechange=()=>{
      if(worker.state==='activated'){clearTimeout(timer);resolve()}
    }
  })
  const {key}=await device({action:'key'})
  const applicationServerKey=Uint8Array.from(atob(key.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
  const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey})
  if(!await update(sub.endpoint,'add')) throw Error('Registration rejected')
}
export async function disableSecurity(){
  if(!navigator.serviceWorker)return
  const sub=await (await registration())?.pushManager.getSubscription()
  if(!sub)return
  const removed=update(sub.endpoint,'remove').catch(()=>false)
  if(!await sub.unsubscribe() && !await removed)throw Error('Retry removal')
}
