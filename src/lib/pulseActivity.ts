export function visit(now:number,last:number){
 const day=(time:number)=>Math.floor((time+10800000)/86400000)
 return {session:!last||now-last>=1800000||last>now,daily:!last||day(now)!==day(last)}
}
export function operation(label:string){
 switch(label){
 case 'Page Load':return 'Load'
 case 'Sync':return 'Sync'
 case 'Save Settings':return 'Settings'
 case 'Post Notice':case 'Update Notice':case 'Delete Notice':case 'Resend Notice':return 'Notice'
 case 'Move to trash':case 'Restore':case 'Delete Material':case 'Save Material':case 'Update Material':return 'File'
 }
}
export function watchActivity(period:string,stage:()=>number,count:(key:string,value:number,id?:string,grade?:number)=>void){
 let lastInput=0, tickAt=0, activeSince=0
 const memory=new Map<string,number>()
 function input(){if(!document.hidden&&document.hasFocus()){const now=Date.now();if(now-lastInput>60000)activeSince=now;lastInput=now}}
 function tick(){
  const now=Date.now(),start=tickAt
  tickAt=now
  if(document.hidden||!document.hasFocus()||now-lastInput>60000||now<lastInput)return
  const grade=stage(),key='pulse-activity-v2:'+period+':'+grade
  let last=memory.get(key)||0
  try{last=Math.max(last,Number(localStorage.getItem(key))||0);localStorage.setItem(key,String(now))}catch{/* in-memory fallback */}
  memory.set(key,now)
  const state=visit(now,last)
  if(state.daily)count('browserDay',1,undefined,grade)
  if(state.session)count('sessionStart',1,undefined,grade)
  const seconds=Math.floor((now-Math.max(start,activeSince))/1000)
  if(start&&seconds>0&&seconds<=15)count('activeSec',seconds,undefined,grade)
 }
 function pause(){tick();lastInput=0;tickAt=0}
 function resume(){input();tick()}
 const events=['pointerdown','keydown','wheel','touchstart','scroll']
 for(const event of events)window.addEventListener(event,input,{passive:true,capture:true})
 window.addEventListener('focus',resume)
 window.addEventListener('blur',pause)
 document.addEventListener('visibilitychange',pause)
 const timer=setInterval(tick,10000)
 queueMicrotask(()=>{if(!stopped)resume()})
 let stopped=false
 return ()=>{stopped=true;clearInterval(timer);for(const event of events)window.removeEventListener(event,input,true)
  window.removeEventListener('focus',resume);window.removeEventListener('blur',pause);document.removeEventListener('visibilitychange',pause)}
}
