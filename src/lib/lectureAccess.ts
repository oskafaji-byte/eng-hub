import {useEffect} from 'react'
import {supabase} from './supabase'
import {ticket} from './studentSessionPreview'

export function clearLecture(){
 return fetch('/lecture',{method:'POST',redirect:'error',keepalive:true,headers:{'X-Study-Logout':'1'}}).catch(()=>null)
}
export function useLectureAccess(id?:string,staff?:boolean){
 useEffect(()=>{
  if(!id||!supabase)return
  let stopped=false,busy=false
  const controller=new AbortController()
  const refresh=async()=>{
   if(stopped||busy||document.hidden||!navigator.onLine)return
   busy=true
   try{
    const headers:Record<string,string>={apikey:import.meta.env.VITE_SUPABASE_ANON_KEY}
    if(staff){
     const token=(await supabase?.auth.getSession())?.data.session?.access_token
     if(!token)return
     headers.Authorization='Bearer '+token
    }else{
     const proof=ticket(id)
     if(!proof)return
     headers['X-Study-Session']=proof
    }
    await fetch('/lecture',{method:'POST',headers,redirect:'error',cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8000)])})
   }catch{/* Offline copies stay available. */}finally{busy=false}
  }
  void refresh()
  const interval=setInterval(refresh,180000)
  window.addEventListener('online',refresh)
  document.addEventListener('visibilitychange',refresh)
  return ()=>{stopped=true;controller.abort();clearInterval(interval);window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',refresh)}
 },[id,staff])
}
